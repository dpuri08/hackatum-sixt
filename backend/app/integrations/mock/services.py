"""Mock integrations backed by SAMPLE data. Every result is marked source="mock", is_sample=True."""

from __future__ import annotations

import hashlib
import math
import re
import uuid
from datetime import date, datetime, timedelta

from app.integrations.mock import data
from app.integrations.models import (
    BookingHandoff,
    LocationRef,
    Money,
    Quote,
    QuoteLine,
    SearchRequest,
    VehicleOffer,
    WeatherDay,
    WeatherReport,
)

SAMPLE_NOTE = "Sample data for development, not live SIXT information."


def rental_days(pickup_at: datetime, return_at: datetime) -> int:
    """Billing days: each started 24 h counts as a day (min. 1)."""
    hours = (return_at - pickup_at).total_seconds() / 3600
    return max(1, math.ceil(hours / 24 - 1e-9))


def _loc_ref(loc_id: str) -> LocationRef:
    d = data.LOCATIONS[loc_id]
    return LocationRef(id=loc_id, name=d["name"], kind=d["kind"], source="mock")


def _norm(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"^(near|around|in|at|from|the)\s+", "", text)
    return re.sub(r"\s+", " ", text)


class MockLocationService:
    name = "mock"

    async def resolve(self, query: str) -> list[LocationRef]:
        q = _norm(query)
        if not q:
            return []
        for loc_id, d in data.LOCATIONS.items():
            if q == d["name"].lower() or q in d["aliases"] or q == loc_id:
                return [_loc_ref(loc_id)]
        if q in data.CITY_ALIASES:
            city = data.CITY_ALIASES[q]
            return [_loc_ref(i) for i, d in data.LOCATIONS.items() if d["city"] == city]
        words = set(q.split())
        hits = [
            loc_id
            for loc_id, d in data.LOCATIONS.items()
            if words and words <= set(" ".join([d["name"].lower(), *d["aliases"]]).split())
        ]
        return [_loc_ref(i) for i in hits]

    def known_place_names(self) -> list[str]:
        names: list[str] = []
        for d in data.LOCATIONS.values():
            names += [d["name"].lower(), *d["aliases"]]
        return names + list(data.CITY_ALIASES)


def _price(vehicle: dict, loc_id: str, days: int) -> tuple[float, float]:
    fee = data.LOCATIONS[loc_id]["fee"]
    return vehicle["daily"] * days, fee


class MockInventoryService:
    name = "mock"

    async def search(self, request: SearchRequest) -> list[VehicleOffer]:
        loc_id = request.pickup_location.id
        if loc_id not in data.AVAILABILITY:
            return []
        days = rental_days(request.pickup_at, request.return_at)
        offers: list[VehicleOffer] = []
        for v in data.VEHICLES:
            if v["id"] not in data.AVAILABILITY[loc_id]:
                continue
            if request.min_seats and v["seats"] < request.min_seats:
                continue
            if request.min_bags and v["bags"] < request.min_bags:
                continue
            if request.transmission and v["transmission"] != request.transmission:
                continue
            if request.electric_only and not v["electric"]:
                continue
            base, fee = _price(v, loc_id, days)
            total = round(base + fee, 2)
            offers.append(
                VehicleOffer(
                    offer_id=f"mock-{v['id']}-{loc_id}",
                    name=v["name"],
                    category=v["category"],
                    seats=v["seats"],
                    bags=v["bags"],
                    transmission=v["transmission"],
                    electric=v["electric"],
                    features=list(v["features"]),
                    image_url=None,
                    price_total=Money(amount=total, currency="EUR"),
                    price_per_day=Money(amount=round(total / days, 2), currency="EUR"),
                    source="mock",
                    is_sample=True,
                    provider_ref={"vehicle_id": v["id"], "location_id": loc_id},
                )
            )
        return offers


class MockPricingService:
    name = "mock"

    async def quote(self, offer: VehicleOffer, request: SearchRequest) -> Quote:
        vehicle = next(v for v in data.VEHICLES if v["id"] == offer.provider_ref["vehicle_id"])
        loc_id = offer.provider_ref["location_id"]
        days = rental_days(request.pickup_at, request.return_at)
        base, fee = _price(vehicle, loc_id, days)
        lines = [
            QuoteLine(
                label=f"Vehicle, {days} day{'s' if days != 1 else ''}", amount=Money(amount=base, currency="EUR")
            ),
            QuoteLine(
                label=f"{data.LOCATIONS[loc_id]['kind'].title()} location fee", amount=Money(amount=fee, currency="EUR")
            ),
            QuoteLine(label="Basic protection (sample)", amount=Money(amount=0.0, currency="EUR")),
        ]
        return Quote(
            quote_id=f"sample-quote-{uuid.uuid4().hex[:10]}",
            offer_id=offer.offer_id,
            vehicle_name=offer.name,
            pickup_location=request.pickup_location,
            return_location=request.return_location,
            pickup_at=request.pickup_at,
            return_at=request.return_at,
            rental_days=days,
            lines=lines,
            total=Money(amount=round(base + fee, 2), currency="EUR"),
            source="mock",
            is_sample=True,
            expires_at=datetime.now() + timedelta(minutes=30),
            note=SAMPLE_NOTE + " Final price is set at checkout.",
        )


class MockWeatherService:
    name = "mock"
    FORECAST_HORIZON_DAYS = 10

    async def forecast(self, place: str, start: date, end: date, today: date) -> WeatherReport:
        mountain = any(p in place.lower() for p in data.MOUNTAIN_PLACES)
        days: list[WeatherDay] = []
        d = start
        while d <= end and len(days) < 14:
            ahead = (d - today).days
            if ahead < 0 or ahead > self.FORECAST_HORIZON_DAYS:
                days.append(WeatherDay(date=d, available=False))
            else:
                seed = int(hashlib.sha1(f"{place}{d}".encode()).hexdigest(), 16)
                winter = d.month in (11, 12, 1, 2, 3)
                base = (-4 if mountain else 2) if winter else (14 if mountain else 20)
                tmax = base + seed % 4
                if mountain and winter:
                    summary, risk = ("Snow likely" if seed % 3 else "Snow showers"), True
                elif winter:
                    summary, risk = ["Cloudy", "Light rain", "Overcast", "Sunny spells"][seed % 4], tmax <= 1
                else:
                    summary, risk = ["Sunny", "Partly cloudy", "Showers", "Cloudy"][seed % 4], False
                confidence = "high" if ahead <= 3 else "medium" if ahead <= 6 else "low"
                days.append(
                    WeatherDay(
                        date=d,
                        available=True,
                        summary=summary,
                        temp_min_c=tmax - 6,
                        temp_max_c=tmax,
                        snow_or_ice_risk=risk,
                        confidence=confidence,
                    )
                )
            d += timedelta(days=1)
        return WeatherReport(
            place=place,
            days=days,
            source="mock",
            is_sample=True,
            note=SAMPLE_NOTE + " Forecasts change, especially more than 3 days out.",
        )


class MockBookingService:
    name = "mock"

    async def handoff(self, quote: Quote) -> BookingHandoff:
        return BookingHandoff(
            reference=f"SAMPLE-{uuid.uuid4().hex[:8].upper()}",
            status="sample_handoff",
            checkout_url=None,
            is_sample=True,
            live_booking_created=False,
            payment_taken=False,
            message="Sample handoff only. No reservation was created and no payment was taken.",
        )
