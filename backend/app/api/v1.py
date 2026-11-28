"""Versioned, frontend-friendly API for the conversational booking assistant.
Contract: docs/API.md. Every endpoint returns a ConversationView."""

from __future__ import annotations

from collections.abc import Awaitable, Callable

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.api.customer import optional_customer
from app.conversation.container import data_sources, get_engine, get_store
from app.conversation.engine import EngineError, TripPatch
from app.conversation.state import ConversationState, ConversationView
from app.conversation.view import build_view

router = APIRouter(prefix="/api/v1", tags=["conversations"])


class StartRequest(BaseModel):
    message: str | None = Field(default=None, max_length=2000, description="Optional first customer message")
    locale: str = Field(default="en", max_length=10)


class MessageRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


class SelectOfferRequest(BaseModel):
    offer_id: str = Field(min_length=1, max_length=200)


class CancellationRequest(BaseModel):
    confirm: bool = Field(description="Must be true: the customer explicitly confirmed the cancellation")


class HandoffRequest(BaseModel):
    quote_id: str = Field(min_length=1, max_length=200)
    confirm: bool = Field(description="Must be true: the customer explicitly chose to continue to checkout")


def error_response(code: str, message: str, status: int) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}})


async def engine_error_handler(_: Request, exc: EngineError) -> JSONResponse:
    return error_response(exc.code, exc.message, exc.status)


def _view(state: ConversationState) -> ConversationView:
    return build_view(state, get_engine(), data_sources(state))


async def _with_state(conversation_id: str, fn: Callable[[ConversationState], Awaitable[None]]) -> ConversationView:
    store = get_store()
    async with store.lock(conversation_id):
        state = await store.get(conversation_id)
        if state is None:
            raise EngineError("conversation_not_found", "Conversation not found or expired.", 404)
        working = state.model_copy(deep=True)  # only commit if the turn succeeds
        await fn(working)
        await store.save(working)
        return _view(working)


@router.post("/conversations", response_model=ConversationView, status_code=201)
async def start_conversation(
    body: StartRequest | None = None, customer_id: str | None = Depends(optional_customer)
) -> ConversationView:
    """Start a booking conversation. Send X-Customer-Id so the booking is saved to Manage and edit bookings."""
    body = body or StartRequest()
    engine, store = get_engine(), get_store()
    state = engine.new_state(body.locale)
    state.customer_id = customer_id
    await engine.start(state, body.message)
    await store.save(state)
    return _view(state)


@router.get("/conversations/{conversation_id}", response_model=ConversationView)
async def get_conversation(conversation_id: str) -> ConversationView:
    state = await get_store().get(conversation_id)
    if state is None:
        raise EngineError("conversation_not_found", "Conversation not found or expired.", 404)
    return _view(state)


@router.post("/conversations/{conversation_id}/messages", response_model=ConversationView)
async def send_message(conversation_id: str, body: MessageRequest) -> ConversationView:
    return await _with_state(conversation_id, lambda s: get_engine().handle_message(s, body.text))


@router.patch("/conversations/{conversation_id}/trip", response_model=ConversationView)
async def update_trip(conversation_id: str, body: TripPatch) -> ConversationView:
    return await _with_state(conversation_id, lambda s: get_engine().update_trip(s, body))


@router.post("/conversations/{conversation_id}/selection", response_model=ConversationView)
async def select_offer(conversation_id: str, body: SelectOfferRequest) -> ConversationView:
    return await _with_state(conversation_id, lambda s: get_engine().select_offer(s, body.offer_id))


@router.post("/conversations/{conversation_id}/handoff", response_model=ConversationView)
async def handoff(conversation_id: str, body: HandoffRequest) -> ConversationView:
    if not body.confirm:
        raise EngineError("confirmation_required", "Set confirm=true once the customer chooses to continue.", 422)
    return await _with_state(conversation_id, lambda s: get_engine().handoff(s, body.quote_id))


@router.post("/conversations/{conversation_id}/cancellation", response_model=ConversationView)
async def confirm_cancellation(conversation_id: str, body: CancellationRequest) -> ConversationView:
    """Confirms a cancellation MATE asked about (next_step `confirm_cancel`)."""
    if not body.confirm:
        raise EngineError("confirmation_required", "Set confirm=true once the customer confirms the cancellation.", 422)
    return await _with_state(conversation_id, lambda s: get_engine().confirm_cancel(s))


@router.delete("/conversations/{conversation_id}", status_code=204)
async def delete_conversation(conversation_id: str) -> None:
    await get_store().delete(conversation_id)
