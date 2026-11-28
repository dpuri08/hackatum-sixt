"""Replaceable service interfaces. Swap the mock implementations for real ones
(SIXT APIs, a weather provider, a checkout service) without touching the engine.
"""

from __future__ import annotations

from datetime import date
from typing import Protocol

from app.integrations.models import (
    BookingHandoff,
    LocationRef,
    Quote,
    SearchRequest,
    VehicleOffer,
    WeatherReport,
)


class LocationService(Protocol):
    name: str

    async def resolve(self, query: str) -> list[LocationRef]:
        """Branches matching free text. One result = unambiguous; several = ask the customer."""
        ...

    def known_place_names(self) -> list[str]:
        """Names/aliases the rule-based parser can spot in text (may be empty)."""
        ...


class InventoryService(Protocol):
    name: str

    async def search(self, request: SearchRequest) -> list[VehicleOffer]:
        """Available vehicles with indicative prices for the trip."""
        ...


class PricingService(Protocol):
    name: str

    async def quote(self, offer: VehicleOffer, request: SearchRequest) -> Quote:
        """A price quote for one offer. Must not create a booking."""
        ...


class WeatherService(Protocol):
    name: str

    async def forecast(self, place: str, start: date, end: date, today: date) -> WeatherReport:
        """Daily forecast. Days without a forecast must have available=False, not guesses."""
        ...


class BookingService(Protocol):
    name: str

    async def handoff(self, quote: Quote) -> BookingHandoff:
        """Hand the quote to checkout. Implementations must say whether anything live happened."""
        ...
