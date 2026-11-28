"""In-memory chat sessions. Each holds its message history and its own MCP session.

Fine for a hackathon demo; swap for Redis/SQLite if you need persistence or several workers.
"""

from __future__ import annotations

import asyncio
import time
import uuid
from dataclasses import dataclass, field
from typing import Any

from app.config import get_settings
from app.mock.tools import local_tool_definitions
from app.prompts.system import SYSTEM_PROMPT
from app.services.mcp_client import McpSession, mcp_tool_to_openai

SESSION_TTL_S = 60 * 60  # SIXT draft bookings expire after ~60 minutes anyway


@dataclass
class ChatSession:
    id: str
    mcp: McpSession
    messages: list[dict[str, Any]] = field(default_factory=lambda: [{"role": "system", "content": SYSTEM_PROMPT}])
    last_used: float = field(default_factory=time.monotonic)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    _tools: list[dict[str, Any]] | None = None

    async def tools(self) -> list[dict[str, Any]]:
        if self._tools is None:
            mcp_tools = [mcp_tool_to_openai(t) for t in await self.mcp.list_tools()]
            self._tools = mcp_tools + local_tool_definitions()
        return self._tools


class SessionStore:
    def __init__(self) -> None:
        self._sessions: dict[str, ChatSession] = {}

    async def get_or_create(self, session_id: str | None) -> ChatSession:
        await self._evict_expired()
        if session_id and session_id in self._sessions:
            s = self._sessions[session_id]
            s.last_used = time.monotonic()
            return s
        mcp = McpSession(get_settings().sixt_mcp_url)
        if get_settings().llm_gw_api_key:
            await mcp.start()
        s = ChatSession(id=session_id or uuid.uuid4().hex, mcp=mcp)
        self._sessions[s.id] = s
        return s

    async def delete(self, session_id: str) -> None:
        if s := self._sessions.pop(session_id, None):
            await s.mcp.close()

    async def _evict_expired(self) -> None:
        now = time.monotonic()
        for sid in [sid for sid, s in self._sessions.items() if now - s.last_used > SESSION_TTL_S]:
            await self.delete(sid)

    async def close_all(self) -> None:
        for sid in list(self._sessions):
            await self.delete(sid)


store = SessionStore()
