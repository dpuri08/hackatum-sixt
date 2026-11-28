from __future__ import annotations

from datetime import datetime

from app.integrations.models import Money

_SYMBOL = {"EUR": "€", "USD": "$", "GBP": "£"}


def money(m: Money) -> str:
    amount = f"{m.amount:,.0f}" if float(m.amount).is_integer() else f"{m.amount:,.2f}"
    sym = _SYMBOL.get(m.currency)
    return f"{sym}{amount}" if sym else f"{amount} {m.currency}"


def when(dt: datetime) -> str:
    return f"{dt:%a} {dt.day} {dt:%b}, {dt:%H:%M}"


def day(dt: datetime) -> str:
    return f"{dt:%a} {dt.day} {dt:%b}"


def date_range(a: datetime, b: datetime) -> str:
    return f"{day(a)} – {day(b)}"
