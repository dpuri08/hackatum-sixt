"""What the language layer may produce: *what the customer said*, never vehicle facts."""

from __future__ import annotations

from datetime import date, datetime, time
from typing import Literal, Protocol

from pydantic import BaseModel, Field


class OfferRef(BaseModel):
    offer_id: str
    name: str
    rank: int | None = None
    category: str | None = None
    total_price: str | None = None  # e.g. "222 EUR", so "the cheaper one" can be resolved
    tags: list[str] = Field(default_factory=list)


class ExtractionContext(BaseModel):
    now: datetime
    stage: str
    mode: str = "book"  # "amend" while changing an existing booking
    pending_fields: list[str] = Field(default_factory=list)
    pending_location_options: list[str] = Field(default_factory=list)  # names
    offers: list[OfferRef] = Field(default_factory=list)
    known_place_names: list[str] = Field(default_factory=list)
    trip_summary: str = ""


class Extraction(BaseModel):
    """Details found in one customer message. None = not mentioned."""

    pickup_location_text: str | None = None
    return_location_text: str | None = None
    pickup_date: date | None = None
    pickup_time: time | None = None
    return_date: date | None = None
    return_time: time | None = None
    duration_days: int | None = None
    passengers: int | None = None
    luggage: int | None = None
    luggage_notes: list[str] = Field(default_factory=list)
    budget_amount: float | None = None
    budget_currency: str | None = None
    budget_currency_stated: bool = False
    transmission: Literal["automatic", "manual"] | None = None
    electric: bool | None = None
    size: str | None = None
    comfort: bool | None = None
    destination: str | None = None
    driving_conditions: list[str] = Field(default_factory=list)
    intent: Literal[
        "details",
        "select_offer",
        "confirm",
        "restart",
        "other",
        # amend mode (changing an existing booking):
        "cancel_booking",
        "change_car",
        "change_dates",
        "change_location",
    ] = "details"
    selected_offer_id: str | None = None
    selected_option_name: str | None = None  # answer to a pending location choice


class TripExtractor(Protocol):
    name: str

    async def extract(self, text: str, ctx: ExtractionContext) -> Extraction: ...
