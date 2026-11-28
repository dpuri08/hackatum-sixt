"""Small, dependency-free date/time parsing for the rule-based extractor."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, time, timedelta

WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
MONTHS = {
    "jan": 1,
    "feb": 2,
    "mar": 3,
    "apr": 4,
    "may": 5,
    "jun": 6,
    "jul": 7,
    "aug": 8,
    "sep": 9,
    "sept": 9,
    "oct": 10,
    "nov": 11,
    "dec": 12,
}
_MONTH_ALT = "|".join(sorted(MONTHS, key=len, reverse=True))

RETURN_KEYWORDS = re.compile(
    r"\b(back|return(?:ing)?|until|till|through|drop(?:ping)?(?:\s+it)?\s+off|bring(?:ing)?\s+it\s+back|end(?:s|ing)?)\b"
)


@dataclass
class DateMention:
    start: int
    end: int
    value: date
    kind: str  # explicit | weekday | relative | ordinal
    weekday_idx: int | None = None
    next_week: bool = False


@dataclass
class TimeMention:
    start: int
    end: int
    value: time


def _year_for(month: int, day: int, today: date) -> date | None:
    try:
        d = date(today.year, month, day)
        return d if d >= today else date(today.year + 1, month, day)
    except ValueError:
        return None


def find_dates(text: str, today: date) -> list[DateMention]:
    t = text.lower()
    found: list[DateMention] = []

    def add(m: re.Match, d: date | None, kind: str, **kw) -> None:
        if d:
            found.append(DateMention(m.start(), m.end(), d, kind, **kw))

    for m in re.finditer(r"\b(\d{4})-(\d{2})-(\d{2})\b", t):
        try:
            add(m, date(int(m[1]), int(m[2]), int(m[3])), "explicit")
        except ValueError:
            pass
    for m in re.finditer(r"\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})?", t):
        day, month = int(m[1]), int(m[2])
        if m[3]:
            year = int(m[3]) + (2000 if len(m[3]) == 2 else 0)
            try:
                add(m, date(year, month, day), "explicit")
            except ValueError:
                pass
        else:
            add(m, _year_for(month, day, today), "explicit")
    for m in re.finditer(rf"\b(\d{{1,2}})(?:st|nd|rd|th)?(?:\s+of)?\s+({_MONTH_ALT})[a-z]*\.?(?![a-z])", t):
        add(m, _year_for(MONTHS[m[2]], int(m[1]), today), "explicit")
    for m in re.finditer(rf"\b({_MONTH_ALT})[a-z]*\.?\s+(\d{{1,2}})(?:st|nd|rd|th)?\b", t):
        add(m, _year_for(MONTHS[m[1]], int(m[2]), today), "explicit")
    for m in re.finditer(r"\bthe\s+(\d{1,2})(?:st|nd|rd|th)\b", t):
        day = int(m[1])
        d = _year_for(today.month, day, today)
        if d is None or d < today:
            nm = today.month % 12 + 1
            d = _year_for(nm, day, today)
        add(m, d, "ordinal")
    for m in re.finditer(r"\b(day after tomorrow|tomorrow|today|tonight)\b", t):
        offset = {"today": 0, "tonight": 0, "tomorrow": 1, "day after tomorrow": 2}[m[1]]
        add(m, today + timedelta(days=offset), "relative")
    for m in re.finditer(r"\b(?:(next|this|on)\s+)?(" + "|".join(WEEKDAYS) + r")\b", t):
        idx = WEEKDAYS.index(m[2])
        found.append(DateMention(m.start(), m.end(), today, "weekday", weekday_idx=idx, next_week=m[1] == "next"))

    found.sort(key=lambda x: x.start)
    # "Friday the 12th": merge mentions that are next to each other, keeping the more specific one.
    merged: list[DateMention] = []
    for dm in found:
        if merged and dm.start - merged[-1].end <= 2:
            prev = merged[-1]
            if prev.kind == "weekday" and dm.kind != "weekday":
                merged[-1] = DateMention(prev.start, dm.end, dm.value, dm.kind)
                continue
            if dm.kind == "weekday":
                prev.end = dm.end
                continue
        if any(dm.start < x.end and dm.end > x.start for x in merged):
            continue
        merged.append(dm)

    # Resolve weekdays: the first relative to today, later ones after the previous date.
    anchor: date | None = None
    for dm in merged:
        if dm.kind == "weekday" and dm.weekday_idx is not None:
            base = anchor or today
            delta = (dm.weekday_idx - base.weekday()) % 7
            if anchor is not None and delta == 0:
                delta = 7
            if dm.next_week and anchor is None:
                delta = delta or 7
            dm.value = base + timedelta(days=delta)
        anchor = dm.value
    return merged


def find_weekend(text: str, today: date) -> tuple[date, date] | None:
    m = re.search(r"\b(next|this|the)?\s*weekend\b", text.lower())
    if not m:
        return None
    sat = today + timedelta(days=(5 - today.weekday()) % 7)
    if today.weekday() == 6:  # Sunday: "this weekend" is over, use the next one
        sat = today + timedelta(days=6)
    if m[1] == "next" and today.weekday() < 5:
        sat += timedelta(days=7)
    return sat, sat + timedelta(days=1)


_WORD_TIMES = {
    "morning": time(9),
    "noon": time(12),
    "midday": time(12),
    "afternoon": time(14),
    "evening": time(18),
    "tonight": time(19),
    "night": time(20),
}


def find_times(text: str) -> list[TimeMention]:
    t = text.lower()
    out: list[TimeMention] = []

    def overlaps(s: int, e: int) -> bool:
        return any(s < x.end and e > x.start for x in out)

    for m in re.finditer(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b", t):
        h, mi = int(m[1]) % 12, int(m[2] or 0)
        if m[3] == "pm":
            h += 12
        if h < 24 and mi < 60:
            out.append(TimeMention(m.start(), m.end(), time(h, mi)))
    for m in re.finditer(r"\b([01]?\d|2[0-3])[:h]([0-5]\d)\b", t):
        if not overlaps(m.start(), m.end()):
            out.append(TimeMention(m.start(), m.end(), time(int(m[1]), int(m[2]))))
    for m in re.finditer(
        r"\b(?:at|around|by|from|after|before)\s+(\d{1,2})(?:\s*(?:h|o'?clock))?\b"
        r"(?!\s*(?:[:.]\d|people|persons|passengers|bags|suitcases|days?|nights?|am|pm|€|eur|euros|th|st|nd|rd|%))",
        t,
    ):
        h = int(m[1])
        if h <= 23 and not overlaps(m.start(), m.end()):
            h = h + 12 if 1 <= h <= 6 else h  # "at 6" in a rental context usually means 18:00
            out.append(TimeMention(m.start(), m.end(), time(h % 24)))
    for m in re.finditer(r"\b(" + "|".join(_WORD_TIMES) + r")\b", t):
        if not overlaps(m.start(), m.end()):
            out.append(TimeMention(m.start(), m.end(), _WORD_TIMES[m[1]]))
    return sorted(out, key=lambda x: x.start)


def is_return_context(text: str, pos: int, window: int = 22) -> bool:
    return bool(RETURN_KEYWORDS.search(text.lower()[max(0, pos - window) : pos]))
