"""Rule-based extractor: the offline fallback when no LLM key is configured, and the
deterministic extractor used in tests. Covers common English phrasings only."""

from __future__ import annotations

import re

from app.nlu import dates as d
from app.nlu.base import Extraction, ExtractionContext

NUM_WORDS = {
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
}
NUM = r"(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)"

CURRENCIES = {
    "€": "EUR",
    "eur": "EUR",
    "euro": "EUR",
    "euros": "EUR",
    "$": "USD",
    "usd": "USD",
    "dollar": "USD",
    "dollars": "USD",
    "£": "GBP",
    "gbp": "GBP",
    "pound": "GBP",
    "pounds": "GBP",
    "chf": "CHF",
}

_STOP_PLACES = (
    set(d.WEEKDAYS)
    | {m for m in d.MONTHS}
    | {"i", "we", "the", "a", "an", "my", "our", "it", "me", "today", "tomorrow", "weekend", "sixt"}
)
_PLACE = r"([A-ZÄÖÜ][\wÀ-ÿ\-]+(?:\s+[A-ZÄÖÜ][\wÀ-ÿ\-]+){0,2})"


def _num(s: str) -> int:
    return int(s) if s.isdigit() else NUM_WORDS[s]


def _amount(raw: str) -> float | None:
    raw = raw.strip(".,")
    if re.fullmatch(r"\d{1,3}(,\d{3})+(\.\d+)?", raw):
        raw = raw.replace(",", "")
    raw = raw.replace(",", ".")
    try:
        return float(raw)
    except ValueError:
        return None


class RuleBasedExtractor:
    name = "rules"

    async def extract(self, text: str, ctx: ExtractionContext) -> Extraction:
        return extract_rules(text, ctx)


def extract_rules(text: str, ctx: ExtractionContext) -> Extraction:
    ex = Extraction()
    t = text.lower()
    today = ctx.now.date()

    # --- passengers & luggage
    for rx in (
        rf"\b{NUM}\s+(?:people|persons|passengers|adults|travell?ers|pax|of us)\b",
        rf"\bfamily of\s+{NUM}\b",
        rf"\bfor\s+{NUM}\b(?!\s*(?:days?|nights?|hours?|bags?|suitcases?|weeks?|am|pm|[:.]|h\b|o'?clock|€|eur))",
    ):
        if m := re.search(rx, t):
            ex.passengers = _num(m[1])
            break
    # "with my three friends", "me and two colleagues": the customer travels too.
    if ex.passengers is None and (
        m := re.search(
            rf"\b(?:with|and|plus|me and)\s+(?:my\s+|our\s+)?{NUM}\s+"
            r"(?:friends?|mates?|colleagues?|kids?|children|buddies|coworkers?|others|people|guys)\b",
            t,
        )
    ):
        ex.passengers = _num(m[1]) + 1
    if m := re.search(rf"\b{NUM}\s+(?:large\s+|big\s+|small\s+)?(?:bags|suitcases|pieces of luggage|cases)\b", t):
        ex.luggage = _num(m[1])
    for note, rx in (
        ("skis", r"\bskis?\b|\bski gear\b"),
        ("snowboards", r"\bsnowboards?\b"),
        ("bikes", r"\b(?:bikes?|bicycles?)\b"),
        ("golf clubs", r"\bgolf clubs\b"),
        ("stroller", r"\b(?:stroller|pram|buggy)\b"),
    ):
        if re.search(rx, t):
            ex.luggage_notes.append(note)

    # --- budget
    budget = None
    if m := re.search(r"(€|\$|£)\s?(\d[\d.,]*)", t):
        budget = (_amount(m[2]), CURRENCIES[m[1]], True)
    elif m := re.search(r"(\d[\d.,]*)\s?(€|(?:eur|euros?|usd|dollars?|gbp|pounds?|chf)\b)", t):
        budget = (_amount(m[1]), CURRENCIES[m[2]], True)
    elif m := re.search(
        r"\b(?:under|below|less than|max(?:imum)?|up to|no more than|budget(?: of| is)?)\s+(\d{2,5})\b", t
    ):
        budget = (_amount(m[1]), None, False)
    if budget and budget[0]:
        ex.budget_amount, ex.budget_currency, ex.budget_currency_stated = budget

    # --- preferences
    if re.search(r"\b(automatic|auto)\b", t):
        ex.transmission = "automatic"
    elif re.search(r"\b(manual|stick ?shift)\b", t):
        ex.transmission = "manual"
    if re.search(r"\b(?:not|no|non)[- ]electric\b", t):
        ex.electric = False
    elif re.search(r"\b(electric|ev|e-car|battery electric)\b", t):
        ex.electric = True
    for size, rx in (
        ("van", r"\b(?:mini)?vans?\b|\bpeople carrier\b"),
        ("suv", r"\bsuvs?\b"),
        ("estate", r"\b(?:estate|wagon|station wagon|kombi)\b"),
        ("convertible", r"\bconvertible\b"),
        ("premium", r"\b(?:premium|luxury|luxurious)\b"),
        ("small", r"\b(?:small|compact|city car)\b"),
        ("large", r"\b(?:large|big|spacious|roomy)\b"),
    ):
        if re.search(rx, t):
            ex.size = size
            break
    if re.search(r"\b(comfortable|comfort|comfy)\b", t):
        ex.comfort = True

    # --- conditions & destination
    for cond, rx in (
        ("mountains", r"\b(mountains?|alps|alpine|ski(?:ing)?|skis)\b"),
        ("snow", r"\b(snow|snowy|icy|ice|winter roads?)\b"),
        ("city", r"\b(city driving|in the city|downtown|city cent(?:re|er))\b"),
        ("long_distance", r"\b(road trip|long drive|autobahn|highway|motorway)\b"),
        ("unpaved", r"\b(off-?road|gravel|dirt roads?)\b"),
    ):
        if re.search(rx, t):
            ex.driving_conditions.append(cond)

    _extract_places(text, ctx, ex)
    _extract_dates(text, ctx, ex, today)
    _extract_intent(t, ctx, ex)
    return ex


def _extract_places(text: str, ctx: ExtractionContext, ex: Extraction) -> None:
    t = text.lower()
    taken: list[tuple[int, int]] = []
    hits: list[tuple[int, str]] = []
    for alias in sorted(set(ctx.known_place_names), key=len, reverse=True):
        for m in re.finditer(rf"(?<![\w]){re.escape(alias)}(?![\w])", t):
            if not any(m.start() < e and m.end() > s for s, e in taken):
                taken.append((m.start(), m.end()))
                hits.append((m.start(), text[m.start() : m.end()]))
    for m in re.finditer(
        r"\b(?:at|from|in|near|around|pick(?:ing)?\s+(?:it\s+)?up\s+(?:at|in|from))\s+(?:the\s+)?" + _PLACE, text
    ):
        name = m[1]
        if name.split()[0].lower() in _STOP_PLACES or any(m.start(1) < e and m.end(1) > s for s, e in taken):
            continue
        taken.append((m.start(1), m.end(1)))
        hits.append((m.start(1), name))
    hits.sort()

    one_way = bool(re.search(r"\bone[- ]way\b", t))
    pickup = ret = None
    for pos, name in hits:
        before = t[max(0, pos - 28) : pos]
        if re.search(
            r"(drop(?:ping)?(?:\s+it)?\s+off|return(?:ing)?(?:\s+it)?|leave\s+it|bring\s+it\s+back)\s+(?:at|in|to)\s+(?:the\s+)?$",
            before,
        ) or (one_way and re.search(r"\bto\s+(?:the\s+)?$", before)):
            ret = ret or name
        elif re.search(r"\b(?:to|into|towards|visit(?:ing)?)\s+(?:the\s+)?$", before):
            ex.destination = ex.destination or name
        else:
            pickup = pickup or name
    ex.pickup_location_text, ex.return_location_text = pickup, ret

    if not ex.destination:
        if m := re.search(
            r"\b(?:to|into|towards|visiting|heading to|going to|trip to|driving to)\s+(?:the\s+)?" + _PLACE, text
        ):
            name = m[1]
            if name.split()[0].lower() not in _STOP_PLACES and name not in (pickup, ret):
                ex.destination = name

    # Answer to a pending choice ("the airport", "central station", "the first one")
    if not ex.pickup_location_text and ctx.pending_location_options:
        opts = ctx.pending_location_options
        for word, idx in (("first", 0), ("second", 1), ("third", 2), ("1st", 0), ("2nd", 1), ("3rd", 2)):
            if re.search(rf"\b{word}\b", t) and idx < len(opts):
                ex.selected_option_name = opts[idx]
                return
        matches = [o for o in opts if _distinct_words(o, opts) & set(re.findall(r"[\wäöüß]+", t))]
        if len(matches) == 1:
            ex.selected_option_name = matches[0]
            return

    if ex.pickup_location_text or ex.selected_option_name:
        return
    # "Munich Airport" / "the airport": a place type, with any capitalised name before it.
    if m := re.search(
        r"((?:[A-ZÄÖÜ][\wÀ-ÿ.\-]+\s+){0,3})(airport|train station|central station|station|hauptbahnhof|flughafen)\b",
        text,
        re.IGNORECASE,
    ):
        name = (m[1] if m[1] and m[1][0].isupper() else "") + m[2]
        ex.pickup_location_text = name.strip()
        return
    # A short reply to "Where would you like to pick it up?" is the place itself.
    words = text.strip(" .!?").split()
    if (
        "pickup_location" in ctx.pending_fields
        and 0 < len(words) <= 4
        and not (ex.pickup_date or ex.return_date or ex.pickup_time or ex.passengers or ex.budget_amount)
    ):
        candidate = re.sub(r"^(?:at|in|from|near|the)\s+", "", text.strip(" .!?"), flags=re.IGNORECASE)
        if candidate and candidate.split()[0].lower() not in _STOP_PLACES | {"not", "no", "hmm", "yes", "ok", "maybe"}:
            ex.pickup_location_text = candidate


def _distinct_words(name: str, all_names: list[str]) -> set[str]:
    """Words in this option that the other options don't share (e.g. 'airport')."""
    words = set(re.findall(r"[\wäöüß]+", name.lower()))
    others = set().union(*(set(re.findall(r"[\wäöüß]+", o.lower())) for o in all_names if o != name))
    return {w for w in words - others if len(w) > 2}


def _extract_dates(text: str, ctx: ExtractionContext, ex: Extraction, today) -> None:
    t = text.lower()
    if m := re.search(rf"\bfor\s+{NUM}\s+(days?|nights?|weeks?)\b", t):
        n = _num(m[1])
        ex.duration_days = n * 7 if m[2].startswith("week") else n

    weekend = d.find_weekend(t, today)
    dates = d.find_dates(t, today)
    # A number that belongs to a date ("from 12 Dec") is not a time.
    times = [tm for tm in d.find_times(t) if not any(tm.start < dm.end and tm.end > dm.start for dm in dates)]

    roles: dict[int, str] = {}
    if weekend and not dates:
        ex.pickup_date, ex.return_date = weekend
    elif len(dates) >= 2:
        ex.pickup_date, ex.return_date = dates[0].value, dates[1].value
        roles = {0: "pickup", 1: "return"}
    elif len(dates) == 1:
        role = "return" if d.is_return_context(t, dates[0].start) else "pickup"
        if (
            role == "pickup"
            and "pickup" not in ctx.pending_fields
            and "pickup_at" not in ctx.pending_fields
            and ("return_at" in ctx.pending_fields)
        ):
            role = "return"
        roles = {0: role}
        if role == "pickup":
            ex.pickup_date = dates[0].value
        else:
            ex.return_date = dates[0].value
    if "tonight" in t and not ex.pickup_date:
        ex.pickup_date = today

    for tm in times:
        prior = [i for i, dm in enumerate(dates) if dm.start <= tm.start]
        if prior and prior[-1] in roles:
            role = roles[prior[-1]]
        elif d.is_return_context(t, tm.start):
            role = "return"
        else:
            role = "pickup" if ex.pickup_time is None else "return"
        if role == "pickup" and ex.pickup_time is None:
            ex.pickup_time = tm.value
        elif role == "return" and ex.return_time is None:
            ex.return_time = tm.value


_CONFIRM = re.compile(r"\b(yes|yep|book it|confirm|go ahead|continue|check ?out|sounds good|let'?s do it|proceed)\b")
_SELECT_VERB = re.compile(r"\b(take|choose|pick|go with|want|select|book|prefer|i'?ll have|the)\b")


_CANCEL = re.compile(r"\bcancel\b")
_CHANGE_CAR = re.compile(
    r"\b(different|another|other|change|switch|swap|bigger|smaller)\b.{0,25}\b(car|vehicle|model)\b"
)
_CHANGE_DATES = re.compile(
    r"\b(change|move|shift|reschedule|extend|shorten|earlier|later)\b.{0,25}\b(dates?|times?|days?|pick ?up time|return time|trip)\b"
    r"|\b(extend|reschedule)\b"
)
_CHANGE_LOCATION = re.compile(
    r"\b(change|move|different|another|other)\b.{0,25}\b(location|branch|place|pick ?up (place|point|location)|drop.?off|return (place|location))\b"
)


def _extract_intent(t: str, ctx: ExtractionContext, ex: Extraction) -> None:
    if ctx.mode == "amend":
        if ctx.stage == "confirm_cancel":
            if _CONFIRM.search(t) and not re.search(r"\b(no|don'?t|keep)\b", t):
                ex.intent = "confirm"
            return
        if _CANCEL.search(t) and not re.search(r"\b(don'?t|not)\s+cancel\b", t):
            ex.intent = "cancel_booking"
            return
    elif re.search(r"\b(start over|restart|new trip|reset)\b", t):
        ex.intent = "restart"
        return
    if ctx.offers:
        for word, idx in (
            ("first", 0),
            ("second", 1),
            ("third", 2),
            ("1st", 0),
            ("2nd", 1),
            ("3rd", 2),
            ("option 1", 0),
            ("option 2", 1),
            ("option 3", 2),
            ("number 1", 0),
            ("number 2", 1),
            ("number 3", 2),
        ):
            if re.search(rf"\b{word}\b", t) and idx < len(ctx.offers):
                ex.intent, ex.selected_offer_id = "select_offer", ctx.offers[idx].offer_id
                return
        if _SELECT_VERB.search(t):
            for o in ctx.offers:
                model_words = [w for w in re.findall(r"[\wäöüš.\-]+", o.name.lower()) if len(w) > 2]
                if (
                    o.name.lower() in t
                    or (model_words and model_words[-1] in t)
                    or any(w in t.split() for w in model_words[1:])
                ):
                    ex.intent, ex.selected_offer_id = "select_offer", o.offer_id
                    return
    if ctx.stage == "review" and _CONFIRM.search(t):
        ex.intent = "confirm"
        return
    if ctx.mode == "amend":
        if _CHANGE_CAR.search(t):
            ex.intent = "change_car"
        elif _CHANGE_LOCATION.search(t):
            ex.intent = "change_location"
        elif _CHANGE_DATES.search(t):
            ex.intent = "change_dates"
