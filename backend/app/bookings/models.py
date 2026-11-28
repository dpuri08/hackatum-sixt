"""Stored bookings and the view of them that the bookings page renders."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Literal

from pydantic import BaseModel, Field

from app.conversation.state import TripDetails
from app.integrations.models import LocationRef, Money, QuoteLine

Phase = Literal["upcoming", "in_progress", "completed", "cancelled"]


class VehicleSummary(BaseModel):
    name: str
    category: str
    image_url: str | None = None
    seats: int
    bags: int
    transmission: str
    electric: bool = False


class TripFeedback(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str | None = None
    at: datetime


class BookingEvent(BaseModel):
    at: datetime
    kind: Literal["created", "changed", "cancelled", "feedback", "trip_ended_demo"]
    summary: str


class BookingRecord(BaseModel):
    reference: str
    customer_id: str
    status: Literal["confirmed", "cancelled"] = "confirmed"
    created_at: datetime
    updated_at: datetime
    offer_id: str
    vehicle: VehicleSummary
    pickup_location: LocationRef
    return_location: LocationRef
    pickup_at: datetime
    return_at: datetime
    rental_days: int
    total: Money
    lines: list[QuoteLine] = Field(default_factory=list)
    source: str
    is_sample: bool
    trip: TripDetails  # what MATE starts from when the customer asks for a change
    history: list[BookingEvent] = Field(default_factory=list)
    feedback: TripFeedback | None = None
    demo_trip_ended: bool = False  # demo only: treat the trip as finished so MATE asks how it went


class BookingView(BaseModel):
    """A stored booking plus what the customer can do with it right now."""

    reference: str
    status: Literal["confirmed", "cancelled"]
    phase: Phase
    created_at: datetime
    updated_at: datetime
    vehicle: VehicleSummary
    pickup_location: LocationRef
    return_location: LocationRef
    pickup_at: datetime
    return_at: datetime
    rental_days: int
    total: Money
    lines: list[QuoteLine]
    is_sample: bool
    history: list[BookingEvent]
    feedback: TripFeedback | None
    can_change: bool
    change_deadline: datetime
    change_blocked_reason: str | None
    feedback_due: bool


def phase(record: BookingRecord, now: datetime) -> Phase:
    if record.status == "cancelled":
        return "cancelled"
    if record.demo_trip_ended or now >= record.return_at:
        return "completed"
    if now >= record.pickup_at:
        return "in_progress"
    return "upcoming"


def change_deadline(record: BookingRecord, cutoff_hours: float) -> datetime:
    return record.pickup_at - timedelta(hours=cutoff_hours)


def change_blocked_reason(record: BookingRecord, now: datetime, cutoff_hours: float) -> str | None:
    """Why MATE can't change or cancel this booking, or None if it can."""
    p = phase(record, now)
    if p == "cancelled":
        return "This booking is cancelled."
    if p != "upcoming":
        return "This trip has already started."
    if now >= change_deadline(record, cutoff_hours):
        return f"Changes and cancellations close {cutoff_hours:g} hours before pickup."
    return None


def booking_view(record: BookingRecord, now: datetime, cutoff_hours: float) -> BookingView:
    blocked = change_blocked_reason(record, now, cutoff_hours)
    p = phase(record, now)
    return BookingView(
        **record.model_dump(
            include={
                "reference",
                "status",
                "created_at",
                "updated_at",
                "vehicle",
                "pickup_location",
                "return_location",
                "pickup_at",
                "return_at",
                "rental_days",
                "total",
                "lines",
                "is_sample",
                "history",
                "feedback",
            }
        ),
        phase=p,
        can_change=blocked is None,
        change_deadline=change_deadline(record, cutoff_hours),
        change_blocked_reason=blocked,
        feedback_due=p == "completed" and record.feedback is None,
    )
