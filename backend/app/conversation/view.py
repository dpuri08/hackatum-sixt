"""Turns internal state into the stable ConversationView the frontend renders."""

from __future__ import annotations

from app.conversation.engine import ConversationEngine
from app.conversation.state import (
    MAX_FOLLOW_UPS,
    ConversationState,
    ConversationView,
    DataSources,
    FollowUps,
    Reply,
    TripFieldView,
)

REQUIRED = {"pickup_location", "pickup_at", "return_at"}


def build_view(state: ConversationState, engine: ConversationEngine, sources: DataSources) -> ConversationView:
    trip = state.trip
    disp = engine.displays(trip)
    src = trip.sources
    fields: dict[str, TripFieldView] = {}

    # pickup location
    if trip.pickup_location:
        fields["pickup_location"] = TripFieldView(
            value=trip.pickup_location.model_dump(),
            display=disp["pickup_location"],
            status="known",
            source=src.get("pickup_location"),
            required=True,
        )
    else:
        fields["pickup_location"] = TripFieldView(
            value=None,
            display=trip.pickup_query,
            required=True,
            options=trip.pickup_options,
            status="needs_choice" if trip.pickup_options else "missing",
            issue=trip.pickup_issue,
        )

    # return location (defaults to pickup)
    if trip.return_location:
        fields["return_location"] = TripFieldView(
            value=trip.return_location.model_dump(),
            display=disp["return_location"],
            status="known",
            source=src.get("return_location"),
        )
    elif trip.return_query:
        fields["return_location"] = TripFieldView(
            display=trip.return_query,
            options=trip.return_options,
            status="needs_choice" if trip.return_options else "missing",
            issue=trip.return_issue,
        )
    else:
        fields["return_location"] = TripFieldView(
            value=trip.pickup_location.model_dump() if trip.pickup_location else None,
            display="Same as pickup",
            status="inferred",
            source="default",
        )

    for slot in ("pickup", "return"):
        key = f"{slot}_at"
        dt = getattr(trip, key)
        bad = (slot == "pickup" and trip.date_issue == "pickup_in_past") or (
            slot == "return" and trip.date_issue == "return_before_pickup"
        )
        if dt is None:
            status = "missing"
        elif bad:
            status = "invalid"
        elif src.get(f"{slot}_time") == "inferred":
            status = "inferred"
        else:
            status = "known"
        fields[key] = TripFieldView(
            value=dt.isoformat() if dt else None,
            display=disp[key],
            status=status,
            source=src.get(key),
            required=True,
            issue=trip.date_issue if bad else None,
        )

    def optional(key: str, value, source_key: str | None = None) -> TripFieldView:
        has = value not in (None, [], {}) and disp.get(key) is not None
        return TripFieldView(
            value=value if has else None,
            display=disp.get(key),
            status="known" if has else "not_provided",
            source=src.get(source_key or key) if has else None,
        )

    fields["passengers"] = optional("passengers", trip.passengers)
    fields["luggage"] = optional(
        "luggage",
        {"bags": trip.luggage, "items": trip.luggage_notes}
        if (trip.luggage is not None or trip.luggage_notes)
        else None,
    )
    fields["budget"] = optional("budget", trip.budget.model_dump() if trip.budget else None)
    if trip.budget and src.get("budget_currency") == "inferred":
        fields["budget"].issue = "currency_assumed"
    prefs = {
        k: getattr(trip, k) for k in ("size", "transmission", "electric", "comfort") if getattr(trip, k) is not None
    }
    fields["preferences"] = optional("preferences", prefs or None, "size")
    fields["preferences"].source = "customer" if prefs else None
    cond = {"destination": trip.destination, "driving_conditions": trip.driving_conditions}
    fields["conditions"] = optional("conditions", cond if (trip.destination or trip.driving_conditions) else None)
    fields["conditions"].source = "customer" if (trip.destination or trip.driving_conditions) else None

    reply = None
    if state.messages and state.messages[-1].role == "assistant":
        reply = Reply(text=state.messages[-1].text, at=state.messages[-1].at)

    notices: list[str] = []
    configured = engine.s.inventory.name
    if configured != "mock" and "mock" in (sources.inventory, sources.locations):
        notices.append("SIXT's system didn't respond, so this conversation is using sample data.")
    if sources.inventory == "mock":
        notices.append("Availability, vehicles and prices are sample data, not live SIXT information.")
    elif sources.inventory == "sixt_stage":
        notices.append("Availability and prices come from SIXT's test system, not live inventory.")
    if sources.weather == "mock" and state.weather:
        notices.append("Weather forecasts are sample data.")
    if sources.booking == "mock":
        notices.append("Booking is a sample handoff: no reservation is created and no payment is taken.")

    return ConversationView(
        conversation_id=state.id,
        status=state.stage,
        turn=state.turn,
        reply=reply,
        next_step=state.next_step,
        trip=fields,
        missing=engine.missing(trip),
        follow_ups=FollowUps(
            asked=state.follow_ups_asked,
            limit=MAX_FOLLOW_UPS,
            remaining=max(0, MAX_FOLLOW_UPS - state.follow_ups_asked),
        ),
        recommendations=state.recommendations,
        weather=state.weather,
        quote=state.quote,
        booking=state.booking,
        changes=state.last_changes,
        data_sources=sources,
        notices=notices,
        messages=state.messages,
        mode=state.mode,
        amending=state.amend if state.mode == "amend" else None,
    )
