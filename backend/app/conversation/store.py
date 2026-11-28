"""Conversation persistence. In-memory for now; implement the same methods on Redis or a
database for multiple workers or restarts."""

from __future__ import annotations

import asyncio
import time

from app.conversation.state import ConversationState


class InMemoryConversationStore:
    def __init__(self, ttl_seconds: int = 3600) -> None:
        self.ttl = ttl_seconds
        self._items: dict[str, tuple[ConversationState, float]] = {}
        self._locks: dict[str, asyncio.Lock] = {}

    def lock(self, conversation_id: str) -> asyncio.Lock:
        return self._locks.setdefault(conversation_id, asyncio.Lock())

    async def get(self, conversation_id: str) -> ConversationState | None:
        self._evict()
        item = self._items.get(conversation_id)
        return item[0] if item else None

    async def save(self, state: ConversationState) -> None:
        self._items[state.id] = (state, time.monotonic())

    async def delete(self, conversation_id: str) -> bool:
        self._locks.pop(conversation_id, None)
        return self._items.pop(conversation_id, None) is not None

    def _evict(self) -> None:
        now = time.monotonic()
        for cid in [c for c, (_, t) in self._items.items() if now - t > self.ttl]:
            self._items.pop(cid, None)
            self._locks.pop(cid, None)
