"""Where bookings live. SQLite by default (survives restarts); in-memory for tests.

Swap for SIXT's booking system or a shared database in production.
"""

from __future__ import annotations

import asyncio
import sqlite3
from pathlib import Path
from typing import Protocol

from app.bookings.models import BookingRecord


class BookingStore(Protocol):
    async def add(self, record: BookingRecord) -> None: ...
    async def save(self, record: BookingRecord) -> None: ...
    async def get(self, reference: str) -> BookingRecord | None: ...
    async def list_for(self, customer_id: str) -> list[BookingRecord]: ...


class MemoryBookingStore:
    def __init__(self) -> None:
        self._items: dict[str, BookingRecord] = {}

    async def add(self, record: BookingRecord) -> None:
        self._items[record.reference] = record.model_copy(deep=True)

    async def save(self, record: BookingRecord) -> None:
        self._items[record.reference] = record.model_copy(deep=True)

    async def get(self, reference: str) -> BookingRecord | None:
        r = self._items.get(reference)
        return r.model_copy(deep=True) if r else None

    async def list_for(self, customer_id: str) -> list[BookingRecord]:
        found = [r.model_copy(deep=True) for r in self._items.values() if r.customer_id == customer_id]
        return sorted(found, key=lambda r: r.pickup_at)


class SqliteBookingStore:
    """One row per booking, the record stored as JSON. Calls run in a thread so the event loop never blocks."""

    def __init__(self, path: str) -> None:
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS bookings ("
                " reference TEXT PRIMARY KEY, customer_id TEXT NOT NULL, pickup_at TEXT NOT NULL, data TEXT NOT NULL)"
            )
            db.execute("CREATE INDEX IF NOT EXISTS bookings_customer ON bookings (customer_id)")

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.path)

    def _write(self, record: BookingRecord) -> None:
        with self._connect() as db:
            db.execute(
                "INSERT OR REPLACE INTO bookings (reference, customer_id, pickup_at, data) VALUES (?, ?, ?, ?)",
                (record.reference, record.customer_id, record.pickup_at.isoformat(), record.model_dump_json()),
            )

    def _read_one(self, reference: str) -> BookingRecord | None:
        with self._connect() as db:
            row = db.execute("SELECT data FROM bookings WHERE reference = ?", (reference,)).fetchone()
        return BookingRecord.model_validate_json(row[0]) if row else None

    def _read_customer(self, customer_id: str) -> list[BookingRecord]:
        with self._connect() as db:
            rows = db.execute(
                "SELECT data FROM bookings WHERE customer_id = ? ORDER BY pickup_at", (customer_id,)
            ).fetchall()
        return [BookingRecord.model_validate_json(r[0]) for r in rows]

    async def add(self, record: BookingRecord) -> None:
        await asyncio.to_thread(self._write, record)

    async def save(self, record: BookingRecord) -> None:
        await asyncio.to_thread(self._write, record)

    async def get(self, reference: str) -> BookingRecord | None:
        return await asyncio.to_thread(self._read_one, reference)

    async def list_for(self, customer_id: str) -> list[BookingRecord]:
        return await asyncio.to_thread(self._read_customer, customer_id)
