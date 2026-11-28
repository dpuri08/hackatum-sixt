"""The conversation engine: deterministic state machine around the trip details.

Rules it enforces (not the model):
- At most MAX_FOLLOW_UPS follow-up questions before options. The first customer message
  doesn't count; only assistant questions do.
- Questions only cover what's needed to search (pickup place, pickup and return time),
  grouped into one question.
- Once the search details are complete, it searches right away. No extra confirmation turn.
- If details are still missing after the limit, it asks for them as inline fields
  (`collect_fields`), never as another chat question.
- Availability, prices, vehicle features, weather and bookings come only from services.
"""

from __future__ import annotations

import json
import logging
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from typing import Any

from pydantic import BaseModel, Field

from app.conversation.format import date_range, money, when
from app.conversation.recommend import recommend
from app.conversation.state import (
    MAX_FOLLOW_UPS,
    ChatMessage,
    ConversationState,
    FieldChange,
    FieldInput,
    MissingField,
    NextStep,
    Option,
    TripDetails,
)
from app.integrations.base import (
    BookingService,
    InventoryService,
    LocationService,
    PricingService,
    WeatherService,
)
from app.integrations.models import LocationRef, Money, SearchRequest, WeatherReport
from app.nlu.base import Extraction, ExtractionContext, OfferRef, TripExtractor

logger = logging.getLogger(__name__)

DEFAULT_PICKUP_TIME = time(10, 0)
DEFAULT_RETURN_TIME = time(18, 0)

FIELD_LABELS = {
    "pickup_location": "Pickup location",
    "return_location": "Return location",
    "pickup_at": "Pickup date and time",
    "return_at": "Return date and time",
    "passengers": "Passengers",
    "luggage": "Luggage",
    "budget": "Budget",
    "preferences": "Car preferences",
    "conditions": "Trip and driving conditions",
}


class EngineError(Exception):
    def __init__(self, code: str, message: str, status: int = 409) -> None:
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


class IntegrationError(EngineError):
    def __init__(self, service: str, exc: Exception) -> None:
        super().__init__("integration_unavailable", f"The {service} service is unavailable right now.", 503)
        self.__cause__ = exc


@dataclass
class Services:
    locations: LocationService
    inventory: InventoryService
    pricing: PricingService
    weather: WeatherService
    booking: BookingService


class ReplyWriter:  # protocol
    name: str

    async def phrase(self, draft: str, kind: str, locale: str) -> str: ...


# ----------------------------------------------------------------- UI edits (PATCH /trip)


class LocationInput(BaseModel):
    id: str | None = None
    text: str | None = None


class BudgetInput(BaseModel):
    amount: float = Field(gt=0, le=100000)
    currency: str = Field(default="EUR", min_length=3, max_length=3)


class PreferencesInput(BaseModel):
    transmission: str | None = Field(default=None, pattern="^(automatic|manual)$")
    electric: bool | None = None
    size: str | None = None
    comfort: bool | None = None


class TripPatch(BaseModel):
    """Direct edits from the UI (chips, inline fields, suggestions). Only sent keys change;
    null clears an optional detail."""

    pickup_location: LocationInput | None = None
    return_location: LocationInput | None = None  # null = same as pickup
    pickup_at: datetime | None = None
    return_at: datetime | None = None
    passengers: int | None = Field(default=None, ge=1, le=9)
    luggage: int | None = Field(default=None, ge=0, le=10)
    budget: BudgetInput | None = None
    preferences: PreferencesInput | None = None
    destination: str | None = Field(default=None, max_length=120)
    driving_conditions: list[str] | None = None


# ----------------------------------------------------------------- engine


class ConversationEngine:
    def __init__(
        self,
        services: Services,
        extractor: TripExtractor,
        writer: ReplyWriter,
        clock: Callable[[], datetime] = datetime.now,
        default_currency: str = "EUR",
        max_recommendations: int = 3,
    ) -> None:
        self.s = services
        self.extractor = extractor
        self.writer = writer
        self.clock = clock
        self.default_currency = default_currency
        self.max_recommendations = max_recommendations

    # ---- public API -------------------------------------------------------

    def new_state(self, locale: str = "en") -> ConversationState:
        now = self.clock()
        return ConversationState(id=uuid.uuid4().hex, created_at=now, updated_at=now, locale=locale)

    async def start(self, state: ConversationState, message: str | None) -> None:
        if message:
            await self.handle_message(state, message)
            return
        await self._say(
            state,
            NextStep(type="describe_trip", expects="message"),
            "Hi! Tell me about your trip: where you'd like to pick up the car, when, and who's coming.",
        )

    async def handle_message(self, state: ConversationState, text: str) -> None:
        state.turn += 1
        state.messages.append(ChatMessage(role="customer", text=text, at=self.clock()))
        ex = await self.extractor.extract(text, self._context(state))

        if ex.intent == "restart":
            self._reset(state)
            await self._say(
                state,
                NextStep(type="describe_trip", expects="message"),
                "Sure, let's start fresh. Where and when do you need a car?",
            )
            return

        changes = await self._apply_extraction(state.trip, ex)
        if ex.intent == "select_offer" and ex.selected_offer_id and not changes:
            await self._select(state, ex.selected_offer_id)
            return
        if ex.intent == "confirm" and state.stage == "review" and state.quote and not changes:
            await self._handoff(state)
            return
        await self._advance(state, changes, via_fields=False)

    async def update_trip(self, state: ConversationState, patch: TripPatch) -> None:
        state.turn += 1
        changes = await self._apply_patch(state.trip, patch)
        await self._advance(state, changes, via_fields=True)

    async def select_offer(self, state: ConversationState, offer_id: str) -> None:
        state.turn += 1
        await self._select(state, offer_id)

    async def handoff(self, state: ConversationState, quote_id: str) -> None:
        if not state.quote or state.quote.quote_id != quote_id:
            raise EngineError("quote_mismatch", "That quote isn't the current one. Review the latest quote first.")
        state.turn += 1
        await self._handoff(state)

    # ---- core flow ----------------------------------------------------------

    async def _advance(self, state: ConversationState, changes: list[FieldChange], via_fields: bool) -> None:
        state.last_changes = changes
        trip = state.trip
        missing = self.missing(trip)
        ack = self._ack(changes)

        if missing:
            if changes:
                self._drop_results(state)
            state.stage = "collecting"
            fields = self._field_inputs(trip, missing)
            if state.follow_ups_asked < MAX_FOLLOW_UPS and not via_fields:
                state.follow_ups_asked += 1
                question = self._question(trip, missing)
                draft = f"{ack} {question}".strip()
                text = await self.writer.phrase(draft, "ask_question", state.locale)
                await self._say(
                    state, NextStep(type="ask_question", expects="message", question=question, fields=fields), text
                )
            else:
                labels = _and_list([m.label.lower() for m in missing])
                pronoun = "them" if len(missing) > 1 else "it"
                draft = f"{ack} To search, I still need the {labels}. You can add {pronoun} below.".strip()
                await self._say(state, NextStep(type="collect_fields", expects="fields", fields=fields), draft)
            return

        if self._signature(trip) != state.searched_signature or state.stage == "collecting":
            # Results speak for themselves; only echo corrections before them.
            await self._search(state, ack if ack.startswith("Updated") else "")
            return

        # Nothing that affects the search changed (small talk, a preference we already had).
        nudge = {
            "options": "Would you like one of these, or should I change something about the trip?",
            "review": "Continue to checkout when you're ready, or tell me what to change.",
            "handed_off": "Your trip is with checkout. Tell me if you'd like to plan another one.",
        }.get(state.stage, "Tell me what you'd like to change.")
        await self._say(state, state.next_step.model_copy(update={"question": None}), f"{ack} {nudge}".strip())

    async def _search(self, state: ConversationState, ack: str) -> None:
        trip = state.trip
        request = self._search_request(trip)
        try:
            offers = await self.s.inventory.search(request)
            if not offers and (request.min_seats or request.min_bags or request.transmission or request.electric_only):
                broad = request.model_copy(
                    update={"min_seats": None, "min_bags": None, "transmission": None, "electric_only": False}
                )
                offers = await self.s.inventory.search(broad)
        except Exception as exc:  # noqa: BLE001
            logger.exception("Inventory search failed")
            raise IntegrationError("availability", exc) from exc

        weather = await self._weather(trip)
        recs, suggestions = recommend(offers, trip, weather, self.max_recommendations)

        state.weather = weather
        state.quote = None
        state.searched_signature = self._signature(trip)
        state.recommendations = recs
        where = trip.pickup_location.name if trip.pickup_location else "your pickup"
        dates = date_range(trip.pickup_at, trip.return_at)

        if recs:
            state.stage = "options"
            n = len(recs)
            text = (
                f"{ack} Here {'is' if n == 1 else 'are'} {n} car{'s' if n != 1 else ''} available at {where}, {dates}."
            )
            text += self._weather_note(weather, trip)
            text += self._data_note(recs[0].offer.source)
            await self._say(state, NextStep(type="show_options", expects="offer_selection"), text.strip())
        else:
            state.stage = "collecting"
            options = ", ".join(s.label.lower() for s in suggestions[:2])
            text = f"{ack} No cars fit everything at {where} for {dates}. You could {options}.".strip()
            await self._say(state, NextStep(type="no_results", expects="fields", suggestions=suggestions), text)

    async def _select(self, state: ConversationState, offer_id: str) -> None:
        rec = next((r for r in state.recommendations if r.offer.offer_id == offer_id), None)
        if rec is None:
            raise EngineError("unknown_offer", "That car isn't among the current options.")
        try:
            quote = await self.s.pricing.quote(rec.offer, self._search_request(state.trip))
        except Exception as exc:  # noqa: BLE001
            logger.exception("Quote failed")
            raise IntegrationError("pricing", exc) from exc
        state.quote = quote
        state.stage = "review"
        state.last_changes = []
        sample = " This is a sample price." if quote.is_sample else ""
        text = (
            f"Here's the quote for the {quote.vehicle_name} (or similar): {money(quote.total)} total for "
            f"{quote.rental_days} day{'s' if quote.rental_days != 1 else ''}.{sample} Review the details and "
            "continue to checkout when you're ready."
        )
        await self._say(state, NextStep(type="review_quote", expects="handoff_confirmation"), text)

    async def _handoff(self, state: ConversationState) -> None:
        assert state.quote
        try:
            booking = await self.s.booking.handoff(state.quote)
        except Exception as exc:  # noqa: BLE001
            logger.exception("Booking handoff failed")
            raise IntegrationError("booking", exc) from exc
        state.booking = booking
        state.stage = "handed_off"
        state.last_changes = []
        if booking.is_sample or not booking.live_booking_created:
            text = (
                f"Your trip is ready for checkout (reference {booking.reference}). This is a sample handoff: "
                "no reservation was made and nothing was charged."
            )
        else:
            text = f"Your trip is with checkout (reference {booking.reference})."
        await self._say(state, NextStep(type="handoff_complete", expects="none"), text)

    # ---- applying details -----------------------------------------------------

    async def _apply_extraction(self, trip: TripDetails, ex: Extraction) -> list[FieldChange]:
        before = self.displays(trip)
        now = self.clock()

        if ex.selected_option_name and (trip.pickup_options or trip.return_options):
            opts, slot = (trip.pickup_options, "pickup") if trip.pickup_options else (trip.return_options, "return")
            chosen = next((o for o in opts if o.name.lower() == ex.selected_option_name.lower()), None)
            if chosen:
                self._set_location(trip, slot, chosen)
        if ex.pickup_location_text:
            await self._resolve_into(trip, "pickup", ex.pickup_location_text)
        if ex.return_location_text:
            await self._resolve_into(trip, "return", ex.return_location_text)

        self._apply_dates(trip, ex)

        if ex.passengers and 1 <= ex.passengers <= 15:
            self._set(trip, "passengers", ex.passengers)
        if ex.luggage is not None and 0 <= ex.luggage <= 15:
            self._set(trip, "luggage", ex.luggage)
        for note in ex.luggage_notes:
            if note not in trip.luggage_notes:
                trip.luggage_notes.append(note)
        if ex.budget_amount:
            currency = (ex.budget_currency or (trip.budget.currency if trip.budget else self.default_currency)).upper()
            self._set(trip, "budget", Money(amount=ex.budget_amount, currency=currency))
            trip.sources["budget_currency"] = "customer" if ex.budget_currency_stated else "inferred"
        for name in ("transmission", "electric", "size", "comfort", "destination"):
            value = getattr(ex, name)
            if value is not None:
                self._set(trip, name, value)
        for cond in ex.driving_conditions:
            if cond not in trip.driving_conditions:
                trip.driving_conditions.append(cond)

        self._validate_dates(trip, now)
        return self._diff(before, self.displays(trip))

    async def _apply_patch(self, trip: TripDetails, patch: TripPatch) -> list[FieldChange]:
        before = self.displays(trip)
        sent = patch.model_fields_set
        for slot in ("pickup", "return"):
            key = f"{slot}_location"
            if key not in sent:
                continue
            value: LocationInput | None = getattr(patch, key)
            if value is None:
                if slot == "return":
                    trip.return_location, trip.return_options, trip.return_query, trip.return_issue = (
                        None,
                        [],
                        None,
                        None,
                    )
                continue
            if value.id:
                known = [
                    *trip.pickup_options,
                    *trip.return_options,
                    *([trip.pickup_location] if trip.pickup_location else []),
                    *([trip.return_location] if trip.return_location else []),
                ]
                ref = next((o for o in known if o.id == value.id), None)
                if ref is None:
                    ref = next((o for o in await self._resolve(value.id) if o.id == value.id), None)
                if ref is None:
                    raise EngineError("unknown_location", f"Unknown location id '{value.id}'.", 422)
                self._set_location(trip, slot, ref)
            elif value.text:
                await self._resolve_into(trip, slot, value.text)
        if "pickup_at" in sent and patch.pickup_at:
            trip.pickup_at = patch.pickup_at.replace(tzinfo=None, second=0, microsecond=0)
            trip.sources.update(pickup_at="customer", pickup_time="customer")
        if "return_at" in sent and patch.return_at:
            trip.return_at = patch.return_at.replace(tzinfo=None, second=0, microsecond=0)
            trip.sources.update(return_at="customer", return_time="customer")
        for name in ("passengers", "luggage", "destination"):
            if name in sent:
                self._set(trip, name, getattr(patch, name))
        if "budget" in sent:
            b = patch.budget
            self._set(trip, "budget", Money(amount=b.amount, currency=b.currency.upper()) if b else None)
            trip.sources["budget_currency"] = "customer"
        if "preferences" in sent and patch.preferences is not None:
            for name in patch.preferences.model_fields_set:
                self._set(trip, name, getattr(patch.preferences, name))
        if "driving_conditions" in sent:
            trip.driving_conditions = list(dict.fromkeys(patch.driving_conditions or []))
        self._validate_dates(trip, self.clock())
        return self._diff(before, self.displays(trip))

    def _apply_dates(self, trip: TripDetails, ex: Extraction) -> None:
        def hhmm(t: time) -> str:
            return t.strftime("%H:%M")

        def set_dt(slot: str, d, t: time | None, default: time) -> None:
            key, hint_key = f"{slot}_at", f"{slot}_time_hint"
            current: datetime | None = getattr(trip, key)
            hint = getattr(trip, hint_key)
            if t is not None:
                chosen, src = t, "customer"
            elif hint:
                chosen, src = time.fromisoformat(hint), "customer"
            elif current is not None and trip.sources.get(f"{slot}_time") == "customer":
                chosen, src = current.time(), "customer"
            else:
                chosen, src = default, "inferred"
                if slot == "pickup":
                    # "This weekend" said on Saturday afternoon: assume the next full hour today,
                    # not a default time that has already passed.
                    now = self.clock()
                    soon = (now + timedelta(hours=1)).replace(minute=0, second=0, microsecond=0)
                    if d == now.date() and datetime.combine(d, chosen) < now and soon.date() == d:
                        chosen = soon.time()
            setattr(trip, key, datetime.combine(d, chosen))
            setattr(trip, hint_key, None)
            trip.sources[key] = "customer"
            trip.sources[f"{slot}_time"] = src

        if ex.pickup_date:
            set_dt("pickup", ex.pickup_date, ex.pickup_time, DEFAULT_PICKUP_TIME)
        elif ex.pickup_time:
            if trip.pickup_at:
                trip.pickup_at = datetime.combine(trip.pickup_at.date(), ex.pickup_time)
                trip.sources["pickup_time"] = "customer"
            else:
                trip.pickup_time_hint = hhmm(ex.pickup_time)

        if ex.return_date:
            set_dt("return", ex.return_date, ex.return_time, DEFAULT_RETURN_TIME)
        elif ex.duration_days and trip.pickup_at:
            set_dt(
                "return",
                trip.pickup_at.date() + timedelta(days=ex.duration_days),
                ex.return_time or (trip.pickup_at.time() if trip.sources.get("pickup_time") == "customer" else None),
                trip.pickup_at.time(),
            )
        elif ex.return_time:
            if trip.return_at:
                trip.return_at = datetime.combine(trip.return_at.date(), ex.return_time)
                trip.sources["return_time"] = "customer"
            else:
                trip.return_time_hint = hhmm(ex.return_time)

    def _validate_dates(self, trip: TripDetails, now: datetime) -> None:
        trip.date_issue = None
        if trip.pickup_at and trip.pickup_at < now - timedelta(minutes=15):
            trip.date_issue = "pickup_in_past"
        elif trip.pickup_at and trip.return_at and trip.return_at <= trip.pickup_at:
            trip.date_issue = "return_before_pickup"

    async def _resolve(self, text: str) -> list[LocationRef]:
        try:
            return await self.s.locations.resolve(text)
        except Exception as exc:  # noqa: BLE001
            logger.exception("Location lookup failed")
            raise IntegrationError("location", exc) from exc

    async def _resolve_into(self, trip: TripDetails, slot: str, text: str) -> None:
        current: LocationRef | None = getattr(trip, f"{slot}_location")
        if current and text.lower() in (current.name.lower(), current.id.lower()):
            return
        refs = await self._resolve(text)
        exact = [r for r in refs if r.name.lower() == text.lower().strip()]
        if len(refs) == 1 or len(exact) == 1:
            self._set_location(trip, slot, (exact or refs)[0])
            return
        setattr(trip, f"{slot}_location", None)
        setattr(trip, f"{slot}_query", text)
        setattr(trip, f"{slot}_options", refs)
        setattr(trip, f"{slot}_issue", None if refs else "not_found")

    def _set_location(self, trip: TripDetails, slot: str, ref: LocationRef) -> None:
        if slot == "return" and trip.pickup_location and ref.id == trip.pickup_location.id:
            trip.return_location = None  # same as pickup
        else:
            setattr(trip, f"{slot}_location", ref)
        setattr(trip, f"{slot}_query", None)
        setattr(trip, f"{slot}_options", [])
        setattr(trip, f"{slot}_issue", None)
        trip.sources[f"{slot}_location"] = "customer"

    @staticmethod
    def _set(trip: TripDetails, name: str, value: Any) -> None:
        setattr(trip, name, value)
        trip.sources[name] = "customer"

    # ---- derived views ----------------------------------------------------------

    @staticmethod
    def missing(trip: TripDetails) -> list[MissingField]:
        out: list[MissingField] = []
        if not trip.pickup_location:
            reason = "needs_choice" if trip.pickup_options else "not_found" if trip.pickup_issue else "missing"
            out.append(MissingField(field="pickup_location", label=FIELD_LABELS["pickup_location"], reason=reason))
        if trip.return_query and not trip.return_location:
            reason = "needs_choice" if trip.return_options else "not_found"
            out.append(MissingField(field="return_location", label=FIELD_LABELS["return_location"], reason=reason))
        if not trip.pickup_at or trip.date_issue == "pickup_in_past":
            out.append(
                MissingField(
                    field="pickup_at",
                    label=FIELD_LABELS["pickup_at"],
                    reason="invalid" if trip.pickup_at else "missing",
                )
            )
        if not trip.return_at or trip.date_issue == "return_before_pickup":
            out.append(
                MissingField(
                    field="return_at",
                    label=FIELD_LABELS["return_at"],
                    reason="invalid" if trip.return_at else "missing",
                )
            )
        return out

    def displays(self, trip: TripDetails) -> dict[str, str | None]:
        prefs = []
        if trip.size:
            prefs.append(trip.size)
        if trip.transmission:
            prefs.append(trip.transmission)
        if trip.electric is True:
            prefs.append("electric")
        elif trip.electric is False:
            prefs.append("not electric")
        if trip.comfort:
            prefs.append("comfortable")
        cond = [
            {"snow": "snowy or icy roads", "long_distance": "long drive", "unpaved": "unpaved roads"}.get(c, c)
            for c in trip.driving_conditions
        ]
        if trip.destination:
            cond.insert(0, f"to {trip.destination}")
        luggage = None
        if trip.luggage is not None or trip.luggage_notes:
            parts = [f"{trip.luggage} bag{'s' if trip.luggage != 1 else ''}"] if trip.luggage is not None else []
            luggage = ", ".join(parts + trip.luggage_notes)

        def dt(slot: str) -> str | None:
            v: datetime | None = getattr(trip, f"{slot}_at")
            if not v:
                return None
            return when(v) + (" (time assumed)" if trip.sources.get(f"{slot}_time") == "inferred" else "")

        return {
            "pickup_location": trip.pickup_location.name if trip.pickup_location else None,
            "return_location": trip.return_location.name if trip.return_location else None,
            "pickup_at": dt("pickup"),
            "return_at": dt("return"),
            "passengers": f"{trip.passengers} traveller{'s' if trip.passengers != 1 else ''}"
            if trip.passengers
            else None,
            "luggage": luggage,
            "budget": f"up to {money(trip.budget)}" if trip.budget else None,
            "preferences": ", ".join(prefs) or None,
            "conditions": ", ".join(cond) or None,
        }

    @staticmethod
    def _diff(before: dict, after: dict) -> list[FieldChange]:
        return [
            FieldChange(field=k, kind="corrected" if before[k] is not None else "added", old=before[k], new=after[k])
            for k in after
            if after[k] != before[k] and after[k] is not None
        ]

    def _ack(self, changes: list[FieldChange]) -> str:
        if not changes:
            return ""

        def items(kind: str) -> list[str]:
            picked = {c.field: (c.new or "").replace(" (time assumed)", "") for c in changes if c.kind == kind}
            if "pickup_at" in picked and "return_at" in picked:
                picked["pickup_at"] = f"{picked.pop('pickup_at')} to {picked.pop('return_at')}"
            return list(picked.values())

        corrected, added = items("corrected"), items("added")
        if corrected:
            return f"Updated: {', '.join((corrected + added)[:4])}."
        if added:
            return f"Got it: {', '.join(added[:4])}."
        return "Got it."

    def _question(self, trip: TripDetails, missing: list[MissingField]) -> str:
        by = {m.field: m for m in missing}
        parts: list[str] = []
        if "pickup_location" in by:
            if trip.pickup_options:
                parts.append(f"Which pickup works best: {_or_list([o.name for o in trip.pickup_options])}?")
            elif by["pickup_location"].reason == "not_found":
                parts.append(f"I couldn't find a branch for “{trip.pickup_query}”. Where would you like to pick it up?")
            else:
                parts.append("Where would you like to pick it up?")
        if "return_location" in by:
            if trip.return_options:
                parts.append(f"And where will you drop it off: {_or_list([o.name for o in trip.return_options])}?")
            else:
                parts.append(f"I couldn't find a branch for “{trip.return_query}”. Where will you drop it off?")
        p, r = by.get("pickup_at"), by.get("return_at")
        if p and p.reason == "invalid":
            parts.append("That pickup time has already passed. When would you like to pick it up?")
        elif r and r.reason == "invalid":
            parts.append("The return has to be after pickup. When will you bring it back?")
        elif p and r:
            parts.append(
                "And when do you need it, from pickup to return?"
                if parts
                else "When do you need it, from pickup to return?"
            )
        elif p:
            parts.append("And when would you like to pick it up?" if parts else "When would you like to pick it up?")
        elif r:
            parts.append("And when will you bring it back?" if parts else "When will you bring it back?")
        return " ".join(parts)

    def _field_inputs(self, trip: TripDetails, missing: list[MissingField]) -> list[FieldInput]:
        out: list[FieldInput] = []
        for m in missing:
            if m.field in ("pickup_location", "return_location"):
                opts = trip.pickup_options if m.field == "pickup_location" else trip.return_options
                out.append(
                    FieldInput(
                        field=m.field,
                        label=m.label,
                        input="choice" if opts else "location",
                        options=[Option(value=o.id, label=o.name) for o in opts],
                        hint=None if opts else "Airport, station or city",
                    )
                )
            else:
                current = getattr(trip, m.field)
                suggested = current
                if m.field == "return_at" and trip.pickup_at and (not current or current <= trip.pickup_at):
                    suggested = datetime.combine(trip.pickup_at.date() + timedelta(days=1), DEFAULT_RETURN_TIME)
                out.append(
                    FieldInput(
                        field=m.field,
                        label=m.label,
                        input="datetime",
                        value=suggested.isoformat() if suggested else None,
                    )
                )
        return out

    # ---- helpers ------------------------------------------------------------------

    def _context(self, state: ConversationState) -> ExtractionContext:
        trip = state.trip
        pending = [f.field for f in state.next_step.fields]
        options = [o.name for o in (trip.pickup_options or trip.return_options)]
        return ExtractionContext(
            now=self.clock(),
            stage=state.stage,
            pending_fields=pending,
            pending_location_options=options,
            offers=[
                OfferRef(
                    offer_id=r.offer.offer_id,
                    name=r.offer.name,
                    rank=r.rank,
                    category=r.offer.category,
                    total_price=f"{r.offer.price_total.amount:g} {r.offer.price_total.currency}",
                    tags=list(r.tags),
                )
                for r in state.recommendations
            ],
            known_place_names=self.s.locations.known_place_names(),
            trip_summary="; ".join(f"{k}: {v}" for k, v in self.displays(trip).items() if v),
        )

    def _search_request(self, trip: TripDetails) -> SearchRequest:
        assert trip.pickup_location and trip.pickup_at and trip.return_at
        return SearchRequest(
            pickup_location=trip.pickup_location,
            return_location=trip.return_location or trip.pickup_location,
            pickup_at=trip.pickup_at,
            return_at=trip.return_at,
            min_seats=trip.passengers,
            min_bags=trip.luggage,
            transmission=trip.transmission,
            electric_only=bool(trip.electric),
        )

    async def _weather(self, trip: TripDetails) -> WeatherReport | None:
        assert trip.pickup_at and trip.return_at and trip.pickup_location
        if trip.destination:
            place = trip.destination
        elif "mountains" in trip.driving_conditions:
            place = f"the mountains near {trip.pickup_location.name}"
        else:
            place = trip.pickup_location.name
        try:
            return await self.s.weather.forecast(
                place, trip.pickup_at.date(), trip.return_at.date(), self.clock().date()
            )
        except Exception:  # noqa: BLE001 - weather is optional; never block a search on it
            logger.exception("Weather lookup failed")
            return None

    @staticmethod
    def _weather_note(weather: WeatherReport | None, trip: TripDetails) -> str:
        if not weather:
            return ""
        risky = [d for d in weather.days if d.available and d.snow_or_ice_risk]
        missing = [d for d in weather.days if not d.available]
        note = ""
        if risky:
            first = risky[0]
            note = (
                f" Forecast for {weather.place}: {first.summary.lower()} on {first.date:%a} {first.date.day} "
                f"{first.date:%b} ({first.confidence} confidence{', sample data' if weather.is_sample else ''})."
            )
        if missing and ({"mountains", "snow"} & set(trip.driving_conditions) or risky):
            note += (
                f" No forecast is available yet for {missing[0].date:%a} {missing[0].date.day} {missing[0].date:%b}."
            )
        return note

    @staticmethod
    def _data_note(source: str) -> str:
        if source == "mock":
            return " Prices and availability are sample data."
        if source == "sixt_stage":
            return " Prices come from SIXT's test system."
        return ""

    def _signature(self, trip: TripDetails) -> str:
        keys = [
            "pickup_at",
            "return_at",
            "passengers",
            "luggage",
            "budget",
            "transmission",
            "electric",
            "size",
            "comfort",
            "destination",
            "driving_conditions",
            "luggage_notes",
        ]
        data = {k: getattr(trip, k) for k in keys}
        data["pickup"] = trip.pickup_location.id if trip.pickup_location else None
        data["return"] = trip.return_location.id if trip.return_location else None
        return json.dumps(data, default=str, sort_keys=True)

    @staticmethod
    def _drop_results(state: ConversationState) -> None:
        state.recommendations, state.quote, state.searched_signature = [], None, None

    def _reset(self, state: ConversationState) -> None:
        state.trip = TripDetails()
        state.stage = "collecting"
        state.follow_ups_asked = 0
        state.weather = state.booking = None
        state.last_changes = []
        self._drop_results(state)

    async def _say(self, state: ConversationState, step: NextStep, text: str) -> None:
        state.next_step = step
        state.messages.append(ChatMessage(role="assistant", text=text, at=self.clock()))
        state.updated_at = self.clock()


def _and_list(items: list[str]) -> str:
    if len(items) <= 2:
        return " and ".join(items)
    return ", ".join(items[:-1]) + " and " + items[-1]


def _or_list(items: list[str]) -> str:
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " or " + items[-1]


__all__ = ["ConversationEngine", "EngineError", "IntegrationError", "Services", "TripPatch"]
