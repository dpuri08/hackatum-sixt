"""Filter and rank offers, and explain them using only data from the services."""

from __future__ import annotations

import math

from app.conversation.format import money
from app.conversation.state import Reason, Recommendation, Suggestion, TripDetails
from app.integrations.models import Money, VehicleOffer, WeatherReport

# Classes we can call roomier from category data alone ("sedan" spans small to large cars).
COMFORT_CATEGORIES = {"suv", "estate", "premium", "van"}
FEATURE_LABELS = {
    "all_wheel_drive": "All-wheel drive",
    "winter_tyres": "Winter tyres",
    "heated_seats": "Heated seats",
    "navigation": "Built-in navigation",
}


def _hard_fit(o: VehicleOffer, trip: TripDetails) -> dict[str, bool]:
    budget_ok = True
    if trip.budget and trip.budget.currency == o.price_total.currency:
        budget_ok = o.price_total.amount <= trip.budget.amount
    return {
        "seats": trip.passengers is None or o.seats >= trip.passengers,
        "luggage": trip.luggage is None or o.bags >= trip.luggage,
        "budget": budget_ok,
        "transmission": trip.transmission is None or o.transmission == trip.transmission,
        "electric": trip.electric is not True or o.electric,
    }


def _wintry(trip: TripDetails, weather: WeatherReport | None) -> bool:
    if {"mountains", "snow"} & set(trip.driving_conditions):
        return True
    return bool(weather and any(d.available and d.snow_or_ice_risk for d in weather.days))


def _score(o: VehicleOffer, trip: TripDetails, wintry: bool) -> float:
    s = 0.0
    if trip.size and (o.category == trip.size or (trip.size == "large" and o.category in {"suv", "estate", "van"})):
        s += 3
    if trip.comfort and o.category in COMFORT_CATEGORIES:
        s += 2
    if trip.electric is False and o.electric:
        s -= 3
    if wintry:
        s += 2 * ("all_wheel_drive" in o.features) + 1.5 * ("winter_tyres" in o.features)
    if trip.luggage_notes and o.bags >= 3:
        s += 1
    if trip.passengers and trip.passengers >= 4 and o.category == "small":
        s -= 2  # legal fit, but tight for four adults
    if trip.budget and trip.budget.currency == o.price_total.currency and trip.budget.amount:
        s += 1.5 * (1 - o.price_total.amount / trip.budget.amount)  # cheaper within budget is better
    return s


def _reasons(o: VehicleOffer, trip: TripDetails, wintry: bool) -> list[Reason]:
    r: list[Reason] = []
    if trip.passengers:
        r.append(Reason(code="seats", text=f"{o.seats} seats for your {trip.passengers} travellers"))
    else:
        r.append(Reason(code="seats", text=f"{o.seats} seats"))
    if trip.luggage:
        r.append(Reason(code="luggage", text=f"Room for {o.bags} bags (you mentioned {trip.luggage})"))
    elif trip.luggage_notes or (trip.passengers and trip.passengers >= 4):
        r.append(Reason(code="luggage", text=f"Room for {o.bags} bags"))
    if trip.budget and trip.budget.currency == o.price_total.currency:
        diff = trip.budget.amount - o.price_total.amount
        if diff >= 0:
            r.append(
                Reason(
                    code="budget",
                    text=f"{money(o.price_total)} total, {money(Money(amount=diff, currency=o.price_total.currency))} under your budget",
                )
            )
    if trip.transmission and o.transmission == trip.transmission:
        r.append(Reason(code="transmission", text=f"{o.transmission.title()} transmission, as requested"))
    if o.electric and trip.electric:
        r.append(Reason(code="electric", text="Fully electric, as requested"))
    if wintry:
        listed = [FEATURE_LABELS[f] for f in ("all_wheel_drive", "winter_tyres") if f in o.features]
        if listed:
            r.append(Reason(code="equipment", text=f"{' and '.join(listed)} listed for this vehicle"))
    if trip.comfort and o.category in COMFORT_CATEGORIES:
        r.append(Reason(code="comfort", text=f"Roomier {o.category} class for a comfortable ride"))
    return r


def recommend(
    offers: list[VehicleOffer], trip: TripDetails, weather: WeatherReport | None, limit: int = 3
) -> tuple[list[Recommendation], list[Suggestion]]:
    wintry = _wintry(trip, weather)
    fitting = [o for o in offers if all(_hard_fit(o, trip).values())]
    if not fitting:
        return [], _relaxations(offers, trip)

    ranked = sorted(fitting, key=lambda o: (-_score(o, trip, wintry), o.price_total.amount))[:limit]
    cheapest = min(ranked, key=lambda o: o.price_total.amount)
    roomiest = max(ranked, key=lambda o: o.bags)
    recs: list[Recommendation] = []
    for i, o in enumerate(ranked, start=1):
        tags = []
        if i == 1:
            tags.append("best_match")
        if o is cheapest and len(ranked) > 1:
            tags.append("lowest_price")
        if o is roomiest and len(ranked) > 1 and o.bags > min(x.bags for x in ranked):
            tags.append("most_luggage_space")
        within = None
        if trip.budget and trip.budget.currency == o.price_total.currency:
            within = o.price_total.amount <= trip.budget.amount
        recs.append(Recommendation(rank=i, offer=o, tags=tags, reasons=_reasons(o, trip, wintry), within_budget=within))
    return recs, []


def _relaxations(offers: list[VehicleOffer], trip: TripDetails) -> list[Suggestion]:
    out: list[Suggestion] = []
    if not offers:
        out.append(Suggestion(id="change_dates", label="Try different dates", field="pickup_at"))
        out.append(Suggestion(id="change_location", label="Try another pickup location", field="pickup_location"))
        return out
    fits = {o.offer_id: _hard_fit(o, trip) for o in offers}
    budget_only = [o for o in offers if all(v for k, v in fits[o.offer_id].items() if k != "budget")]
    if trip.budget and budget_only:
        cheapest = min(budget_only, key=lambda o: o.price_total.amount)
        new_amount = math.ceil(cheapest.price_total.amount / 10) * 10
        out.append(
            Suggestion(
                id="raise_budget",
                label=f"Raise budget to {money(Money(amount=new_amount, currency=cheapest.price_total.currency))}",
                patch={"budget": {"amount": new_amount, "currency": cheapest.price_total.currency}},
            )
        )
    if trip.transmission and any(all(v for k, v in fits[o.offer_id].items() if k != "transmission") for o in offers):
        out.append(
            Suggestion(
                id="any_transmission", label="Allow any transmission", patch={"preferences": {"transmission": None}}
            )
        )
    if trip.electric and any(all(v for k, v in fits[o.offer_id].items() if k != "electric") for o in offers):
        out.append(
            Suggestion(
                id="not_only_electric", label="Include non-electric cars", patch={"preferences": {"electric": None}}
            )
        )
    if trip.luggage and any(all(v for k, v in fits[o.offer_id].items() if k != "luggage") for o in offers):
        best = max(o.bags for o in offers)
        out.append(Suggestion(id="less_luggage", label=f"Cars here fit up to {best} bags", field="luggage"))
    out.append(Suggestion(id="change_dates", label="Try different dates", field="pickup_at"))
    out.append(Suggestion(id="change_location", label="Try another pickup location", field="pickup_location"))
    return out
