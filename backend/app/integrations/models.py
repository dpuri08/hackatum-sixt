"""Data returned by integrations. These are the backend's source of truth.

The language model never produces any of these values. They only come from the
services behind `app/integrations/base.py`.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

# Where a piece of data came from. "mock" is invented sample data; "sixt_stage" is
# SIXT's hackathon test system (real responses, but not live inventory or prices).
DataSource = Literal["mock", "sixt_stage"]


class Money(BaseModel):
    amount: float
    currency: str  # ISO 4217


class LocationRef(BaseModel):
    id: str
    name: str
    kind: str = "branch"  # airport | station | branch | city
    address: str | None = None
    source: DataSource = "mock"


class SearchRequest(BaseModel):
    pickup_location: LocationRef
    return_location: LocationRef
    pickup_at: datetime
    return_at: datetime
    min_seats: int | None = None
    min_bags: int | None = None
    transmission: Literal["automatic", "manual"] | None = None
    electric_only: bool = False


class VehicleOffer(BaseModel):
    offer_id: str
    name: str  # e.g. "VW Tiguan"; always "or similar"
    category: str  # small | compact | sedan | estate | suv | van | premium | electric | ...
    seats: int
    bags: int
    transmission: str
    electric: bool = False
    features: list[str] = Field(default_factory=list)  # verified vehicle features, e.g. "all_wheel_drive"
    image_url: str | None = None
    price_total: Money
    price_per_day: Money | None = None
    source: DataSource
    is_sample: bool
    # Opaque data the provider needs later (e.g. SIXT offer_matrix_id). Never sent to clients.
    provider_ref: dict[str, Any] = Field(default_factory=dict, exclude=True)


class QuoteLine(BaseModel):
    label: str
    amount: Money


class Quote(BaseModel):
    quote_id: str
    offer_id: str
    vehicle_name: str
    pickup_location: LocationRef
    return_location: LocationRef
    pickup_at: datetime
    return_at: datetime
    rental_days: int
    lines: list[QuoteLine]
    total: Money
    source: DataSource
    is_sample: bool
    expires_at: datetime
    note: str


class WeatherDay(BaseModel):
    date: date
    available: bool  # False when no forecast exists yet for this day
    summary: str | None = None
    temp_min_c: float | None = None
    temp_max_c: float | None = None
    snow_or_ice_risk: bool = False
    confidence: Literal["high", "medium", "low"] | None = None


class WeatherReport(BaseModel):
    place: str
    days: list[WeatherDay]
    source: str
    is_sample: bool
    note: str


class BookingHandoff(BaseModel):
    reference: str
    status: Literal["sample_handoff", "handoff_ready"]
    checkout_url: str | None
    is_sample: bool
    live_booking_created: bool = False
    payment_taken: bool = False
    message: str
