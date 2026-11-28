"""Bookings made through MATE: list them, start a change conversation with MATE, and tell MATE how the trip was.

There is deliberately no endpoint that edits a booking directly: changes go through a MATE conversation
(POST /bookings/{ref}/conversations), which re-checks availability and price before anything is saved.
"""

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.api.customer import required_customer
from app.api.v1 import _view
from app.bookings.models import BookingEvent, BookingRecord, BookingView, TripFeedback, booking_view, phase
from app.config import get_settings
from app.conversation.container import get_booking_store, get_engine, get_store
from app.conversation.engine import EngineError
from app.conversation.state import ConversationView

router = APIRouter(prefix="/api/v1/bookings", tags=["bookings"])


class BookingList(BaseModel):
    bookings: list[BookingView]
    demo_tools: bool = Field(description="Whether demo helpers such as 'end trip now' are enabled")


class FeedbackRequest(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)


def _now() -> datetime:
    return get_engine().clock()


def _view_of(record: BookingRecord) -> BookingView:
    return booking_view(record, _now(), get_settings().amend_cutoff_hours)


async def _owned(reference: str, customer_id: str) -> BookingRecord:
    record = await get_booking_store().get(reference)
    if record is None or record.customer_id != customer_id:
        raise EngineError("booking_not_found", "Booking not found.", 404)
    return record


@router.get("", response_model=BookingList)
async def list_bookings(customer_id: str = Depends(required_customer)) -> BookingList:
    records = await get_booking_store().list_for(customer_id)
    return BookingList(bookings=[_view_of(r) for r in records], demo_tools=get_settings().demo_tools)


@router.get("/{reference}", response_model=BookingView)
async def get_booking(reference: str, customer_id: str = Depends(required_customer)) -> BookingView:
    return _view_of(await _owned(reference, customer_id))


@router.post("/{reference}/conversations", response_model=ConversationView, status_code=201)
async def change_with_mate(reference: str, customer_id: str = Depends(required_customer)) -> ConversationView:
    """Start a MATE conversation about this booking. 409 `changes_closed` once changes are no longer possible."""
    record = await _owned(reference, customer_id)
    engine, store = get_engine(), get_store()
    state = engine.new_state()
    await engine.start_amend(state, record)
    await store.save(state)
    return _view(state)


@router.post("/{reference}/feedback", response_model=BookingView)
async def trip_feedback(
    reference: str, body: FeedbackRequest, customer_id: str = Depends(required_customer)
) -> BookingView:
    """The answer to MATE's "How was your trip?". Only for finished trips."""
    record = await _owned(reference, customer_id)
    if phase(record, _now()) != "completed":
        raise EngineError("trip_not_finished", "MATE asks how the trip was once it has ended.", 409)
    now = _now()
    record.feedback = TripFeedback(rating=body.rating, comment=(body.comment or "").strip() or None, at=now)
    record.history.append(BookingEvent(at=now, kind="feedback", summary=f"Rated the trip {body.rating}/5."))
    record.updated_at = now
    await get_booking_store().save(record)
    return _view_of(record)


@router.post("/{reference}/demo/end-trip", response_model=BookingView)
async def demo_end_trip(reference: str, customer_id: str = Depends(required_customer)) -> BookingView:
    """Demo only (DEMO_TOOLS=true): treat the trip as finished so MATE asks how it went."""
    if not get_settings().demo_tools:
        raise EngineError("not_found", "Not found.", 404)
    record = await _owned(reference, customer_id)
    if record.status == "cancelled":
        raise EngineError("booking_cancelled", "This booking is cancelled.", 409)
    now = _now()
    record.demo_trip_ended = True
    record.history.append(BookingEvent(at=now, kind="trip_ended_demo", summary="Trip marked as finished (demo)."))
    record.updated_at = now
    await get_booking_store().save(record)
    return _view_of(record)
