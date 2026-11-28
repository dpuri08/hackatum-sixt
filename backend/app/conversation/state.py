"""Conversation state and the frontend-facing response schema (the API contract)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.integrations.models import BookingHandoff, LocationRef, Money, Quote, VehicleOffer, WeatherReport

MAX_FOLLOW_UPS = 2  # product rule: at most two follow-up questions before showing cars

Source = Literal["customer", "inferred", "default"]
Stage = Literal["collecting", "options", "review", "handed_off", "amending", "cancelled"]
Mode = Literal["book", "amend"]


# --------------------------------------------------------------------------- internal state


class TripDetails(BaseModel):
    pickup_location: LocationRef | None = None
    pickup_query: str | None = None  # what the customer said, while unresolved
    pickup_options: list[LocationRef] = Field(default_factory=list)
    pickup_issue: str | None = None  # "not_found"
    return_location: LocationRef | None = None  # None = same as pickup
    return_query: str | None = None
    return_options: list[LocationRef] = Field(default_factory=list)
    return_issue: str | None = None
    pickup_at: datetime | None = None
    return_at: datetime | None = None
    pickup_time_hint: str | None = None  # "HH:MM" given before a date was known
    return_time_hint: str | None = None
    date_issue: str | None = None  # "pickup_in_past" | "return_before_pickup"
    passengers: int | None = None
    luggage: int | None = None
    luggage_notes: list[str] = Field(default_factory=list)
    budget: Money | None = None
    transmission: Literal["automatic", "manual"] | None = None
    electric: bool | None = None
    size: str | None = None
    comfort: bool | None = None
    destination: str | None = None
    driving_conditions: list[str] = Field(default_factory=list)
    sources: dict[str, Source] = Field(default_factory=dict)


class ChatMessage(BaseModel):
    role: Literal["customer", "assistant"]
    text: str
    at: datetime


class FieldChange(BaseModel):
    field: str
    kind: Literal["added", "corrected"]
    old: str | None = None
    new: str | None = None


class Option(BaseModel):
    value: str
    label: str


class FieldInput(BaseModel):
    """A detail the UI can collect inline (chips, picker, input) instead of by chat."""

    field: str
    label: str
    input: Literal["choice", "location", "datetime", "number", "money", "text"]
    options: list[Option] = Field(default_factory=list)
    value: Any = None
    hint: str | None = None


class Suggestion(BaseModel):
    """A one-tap way out of a dead end, e.g. raise the budget. `patch` goes to PATCH /trip."""

    id: str
    label: str
    patch: dict[str, Any] | None = None
    field: str | None = None  # or: open this field for editing
    message: str | None = None  # or: send this as the customer's message (e.g. "Cancel my booking")


class NextStep(BaseModel):
    type: Literal[
        "describe_trip",  # nothing yet: invite the customer to describe the trip
        "ask_question",  # a follow-up question (counts toward the limit)
        "collect_fields",  # limit reached: collect the rest inline, no more questions
        "show_options",  # recommendations are ready
        "no_results",  # search ran, nothing fits; see suggestions
        "review_quote",  # a quote for the chosen car is ready to review
        "handoff_complete",  # quote handed to checkout (sample), or a booking change saved
        "confirm_cancel",  # amend mode: the customer asked to cancel; confirm before doing it
        "booking_cancelled",  # amend mode: the booking is cancelled
    ]
    expects: Literal["message", "fields", "offer_selection", "handoff_confirmation", "cancel_confirmation", "none"]
    question: str | None = None
    fields: list[FieldInput] = Field(default_factory=list)
    suggestions: list[Suggestion] = Field(default_factory=list)


class Reason(BaseModel):
    code: str  # seats | luggage | budget | transmission | electric | equipment | comfort | price
    text: str


class Recommendation(BaseModel):
    rank: int
    offer: VehicleOffer
    tags: list[Literal["best_match", "lowest_price", "most_luggage_space", "your_car"]] = Field(default_factory=list)
    reasons: list[Reason]
    within_budget: bool | None = None


class AmendContext(BaseModel):
    """The booking being changed, as it was when the change started (for "was / now" comparisons)."""

    reference: str
    vehicle_name: str
    pickup_location: LocationRef
    return_location: LocationRef
    pickup_at: datetime
    return_at: datetime
    total: Money
    change_deadline: datetime


class ConversationState(BaseModel):
    id: str
    created_at: datetime
    updated_at: datetime
    locale: str = "en"
    stage: Stage = "collecting"
    follow_ups_asked: int = 0
    turn: int = 0
    trip: TripDetails = Field(default_factory=TripDetails)
    messages: list[ChatMessage] = Field(default_factory=list)
    recommendations: list[Recommendation] = Field(default_factory=list)
    searched_signature: str | None = None
    weather: WeatherReport | None = None
    quote: Quote | None = None
    booking: BookingHandoff | None = None
    next_step: NextStep = Field(default_factory=lambda: NextStep(type="describe_trip", expects="message"))
    last_changes: list[FieldChange] = Field(default_factory=list)
    customer_id: str | None = None  # browser id until SIXT login exists; links bookings to their owner
    mode: Mode = "book"
    amend: AmendContext | None = None
    pending_cancel: bool = False
    wants_other_car: bool = False  # amend mode: show alternatives instead of keeping the booked car


# --------------------------------------------------------------------------- API views


class TripFieldView(BaseModel):
    value: Any = None
    display: str | None = None
    status: Literal["known", "inferred", "missing", "needs_choice", "invalid", "not_provided"]
    source: Source | None = None
    required: bool = False
    options: list[LocationRef] = Field(default_factory=list)
    issue: str | None = None


class MissingField(BaseModel):
    field: str
    label: str
    reason: Literal["missing", "needs_choice", "not_found", "invalid"]


class FollowUps(BaseModel):
    asked: int
    limit: int
    remaining: int


class DataSources(BaseModel):
    locations: str
    inventory: str
    pricing: str
    weather: str
    booking: str
    language_model: str


class Reply(BaseModel):
    text: str
    at: datetime


class ConversationView(BaseModel):
    conversation_id: str
    status: Stage
    turn: int
    reply: Reply | None
    next_step: NextStep
    trip: dict[str, TripFieldView]
    missing: list[MissingField]
    follow_ups: FollowUps
    recommendations: list[Recommendation]
    weather: WeatherReport | None
    quote: Quote | None
    booking: BookingHandoff | None
    changes: list[FieldChange]
    data_sources: DataSources
    notices: list[str]
    messages: list[ChatMessage]
    mode: Mode = "book"
    amending: AmendContext | None = None
