"""LLM-backed understanding and phrasing via the SIXT LLM gateway (OpenAI-compatible).

The model only (a) turns the customer's words into structured trip details and
(b) rephrases backend-written questions. It never sees or produces availability,
prices or bookings as facts it may state. Any failure falls back to rules/templates.
"""

from __future__ import annotations

import json
import logging
import re
from datetime import date, time

from pydantic import ValidationError

from app.nlu.base import Extraction, ExtractionContext
from app.nlu.rules import extract_rules
from app.services.llm import get_llm_client, get_rate_limiter

logger = logging.getLogger(__name__)

_EXTRACT_TOOL = {
    "type": "function",
    "function": {
        "name": "record_trip_details",
        "description": "Record ONLY details the customer stated or clearly implied in their latest message.",
        "parameters": {
            "type": "object",
            "properties": {
                "pickup_location_text": {
                    "type": ["string", "null"],
                    "description": "Pickup place as said, e.g. 'Munich Airport'",
                },
                "return_location_text": {"type": ["string", "null"], "description": "Only if different from pickup"},
                "pickup_date": {"type": ["string", "null"], "description": "YYYY-MM-DD"},
                "pickup_time": {"type": ["string", "null"], "description": "HH:MM 24h"},
                "return_date": {"type": ["string", "null"], "description": "YYYY-MM-DD"},
                "return_time": {"type": ["string", "null"], "description": "HH:MM 24h"},
                "duration_days": {"type": ["integer", "null"]},
                "passengers": {"type": ["integer", "null"]},
                "luggage": {"type": ["integer", "null"], "description": "Number of bags/suitcases"},
                "luggage_notes": {"type": "array", "items": {"type": "string"}, "description": "e.g. skis, bikes"},
                "budget_amount": {"type": ["number", "null"], "description": "Total budget for the rental"},
                "budget_currency": {"type": ["string", "null"], "description": "ISO 4217 if stated"},
                "transmission": {"type": ["string", "null"], "enum": ["automatic", "manual", None]},
                "electric": {"type": ["boolean", "null"]},
                "size": {
                    "type": ["string", "null"],
                    "enum": [
                        "small",
                        "compact",
                        "sedan",
                        "estate",
                        "suv",
                        "van",
                        "premium",
                        "convertible",
                        "large",
                        None,
                    ],
                },
                "comfort": {"type": ["boolean", "null"]},
                "destination": {"type": ["string", "null"], "description": "Where they drive to, if not the pickup"},
                "driving_conditions": {
                    "type": "array",
                    "items": {"type": "string", "enum": ["mountains", "snow", "city", "long_distance", "unpaved"]},
                },
                "intent": {
                    "type": "string",
                    "enum": [
                        "details",
                        "select_offer",
                        "confirm",
                        "restart",
                        "other",
                        "cancel_booking",
                        "change_car",
                        "change_dates",
                        "change_location",
                    ],
                },
                "selected_offer_id": {"type": ["string", "null"], "description": "offer_id from the shown offers"},
                "selected_option_name": {
                    "type": ["string", "null"],
                    "description": "Chosen name from pending location options",
                },
            },
            "required": ["intent"],
        },
    },
}


def _system_prompt(ctx: ExtractionContext) -> str:
    return (
        "You are the language layer of MATE, SIXT's car-rental assistant. You extract car-rental trip details "
        "from a customer's message. "
        f"Now is {ctx.now:%A %Y-%m-%d %H:%M} (local time). Resolve relative dates ('this weekend' = the coming "
        "Saturday to Sunday, 'Friday') to absolute dates. The return is always after the pickup: resolve a return "
        "weekday ('back Sunday') to the first such day after the pickup date. Only fill fields the customer actually expressed in the "
        "latest message; leave everything else null. If they correct an earlier detail, return the new value. "
        "passengers counts everyone in the car including the customer: 'with my three friends' = 4, "
        "'me and my wife' = 2. "
        "driving_conditions: only conditions they state (skiing/mountains -> mountains; 'snow' only if they "
        "mention snow or ice themselves).\n"
        f"Conversation stage: {ctx.stage}. Trip so far: {ctx.trip_summary or 'nothing yet'}.\n"
        f"Details the assistant just asked for: {', '.join(ctx.pending_fields) or 'none'}.\n"
        f"Pending location options: {json.dumps(ctx.pending_location_options)}.\n"
        f"Offers on screen: {json.dumps([o.model_dump() for o in ctx.offers])}.\n"
        "Use intent=select_offer only when they pick one of those offers (by name, position, category, or a "
        "relative choice like 'the cheaper one' using total_price), and set selected_offer_id from that list; "
        "intent=confirm only when they clearly agree to continue to checkout while reviewing a quote."
        + (
            "\nThe customer is CHANGING an existing booking (the trip above is what they booked). Return only the "
            "details they want to change. intent=cancel_booking when they want to cancel it; intent=confirm when they "
            "agree to a pending cancellation or to the change quote; intent=change_car when they want a different "
            "car without naming new details; intent=change_dates or change_location when they want to change those "
            "but haven't said the new value yet."
            if ctx.mode == "amend"
            else ""
        )
    )


def _parse(args: dict) -> Extraction:
    def d(v: str | None) -> date | None:
        return date.fromisoformat(v) if v else None

    def t(v: str | None) -> time | None:
        return time.fromisoformat(v) if v else None

    clean = {k: v for k, v in args.items() if v is not None}
    for k in ("pickup_date", "return_date"):
        if k in clean:
            clean[k] = d(clean[k])
    for k in ("pickup_time", "return_time"):
        if k in clean:
            clean[k] = t(clean[k])
    if clean.get("budget_currency"):
        clean["budget_currency_stated"] = True
    return Extraction.model_validate(clean)


class LlmExtractor:
    name = "llm"

    def __init__(self, model: str) -> None:
        self.model = model

    async def extract(self, text: str, ctx: ExtractionContext) -> Extraction:
        try:
            await get_rate_limiter().acquire()
            resp = await get_llm_client().chat.completions.create(
                model=self.model,
                messages=[{"role": "system", "content": _system_prompt(ctx)}, {"role": "user", "content": text}],
                tools=[_EXTRACT_TOOL],
                tool_choice={"type": "function", "function": {"name": "record_trip_details"}},
                temperature=0,
            )
            call = resp.choices[0].message.tool_calls[0]
            ex = _parse(json.loads(call.function.arguments))
        except (Exception, ValidationError) as exc:  # noqa: BLE001 - degrade gracefully
            logger.warning("LLM extraction failed (%s); using rules", exc)
            return extract_rules(text, ctx)
        # Offer ids must be ones we showed; never trust a made-up id.
        if ex.selected_offer_id and ex.selected_offer_id not in {o.offer_id for o in ctx.offers}:
            ex.selected_offer_id, ex.intent = None, "details"
        return ex


# ------------------------------------------------------------------ phrasing


class TemplateReplyWriter:
    name = "templates"

    async def phrase(self, draft: str, kind: str, locale: str) -> str:
        return draft


_NUMBERISH = re.compile(r"\d+(?:[.,]\d+)?")


def is_safe_rephrase(draft: str, candidate: str) -> bool:
    """The rephrase may not add numbers, prices, currencies or weather/safety claims the draft didn't contain."""
    if not candidate or len(candidate) > max(240, len(draft) * 2):
        return False
    claims = re.compile(r"\b(expect\w*|forecast\w*|weather|guarantee\w*|safe\w*|available|availability)\b", re.I)
    if {w.lower() for w in claims.findall(candidate)} - {w.lower() for w in claims.findall(draft)}:
        return False
    if set(_NUMBERISH.findall(candidate)) - set(_NUMBERISH.findall(draft)):
        return False
    return all(sym in draft for sym in "€$£" if sym in candidate)


class LlmReplyWriter:
    """Rephrases short questions so they sound natural. Facts stay with the backend."""

    name = "llm"

    def __init__(self, model: str) -> None:
        self.model = model

    async def phrase(self, draft: str, kind: str, locale: str) -> str:
        if kind not in ("ask_question", "collect_fields", "describe_trip"):
            return draft
        try:
            await get_rate_limiter().acquire()
            resp = await get_llm_client().chat.completions.create(
                model=self.model,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are MATE, SIXT's calm, efficient car-rental assistant. Rewrite the draft reply in a natural, "
                            f"friendly voice in language '{locale}'. Keep the same meaning and the same question(s). "
                            "Do not add facts, numbers, prices, car names, weather, availability or promises. Max 2 short sentences. "
                            "Return only the reply text."
                        ),
                    },
                    {"role": "user", "content": draft},
                ],
                temperature=0.4,
                max_tokens=120,
            )
            candidate = (resp.choices[0].message.content or "").strip().strip('"')
        except Exception as exc:  # noqa: BLE001
            logger.warning("LLM phrasing failed (%s); using template", exc)
            return draft
        return candidate if is_safe_rephrase(draft, candidate) else draft
