"""Connection to the SIXT MCP server.

The MCP server keeps per-conversation state (draft bookings, "GetBooking before
CancelBooking", ...), so each chat session gets its own long-lived MCP session.

anyio requires a context manager to be exited by the same task that entered it,
so each MCP connection is owned by one dedicated worker task. Callers send it work
through a queue.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Awaitable, Callable
from typing import Any

from mcp import Client

logger = logging.getLogger(__name__)

_Job = tuple[Callable[[Client], Awaitable[Any]], asyncio.Future]


class McpSession:
    def __init__(self, url: str) -> None:
        self.url = url
        self._queue: asyncio.Queue[_Job | None] = asyncio.Queue()
        self._ready = asyncio.Event()
        self._error: BaseException | None = None
        self._task: asyncio.Task | None = None

    async def start(self) -> None:
        self._task = asyncio.create_task(self._run(), name=f"mcp-session:{self.url}")
        await self._ready.wait()
        if self._error:
            raise self._error

    async def _run(self) -> None:
        try:
            async with Client(self.url) as client:
                self._ready.set()
                while (job := await self._queue.get()) is not None:
                    fn, fut = job
                    try:
                        fut.set_result(await fn(client))
                    except Exception as exc:  # noqa: BLE001 - hand the error to the caller
                        fut.set_exception(exc)
        except Exception as exc:  # noqa: BLE001
            logger.exception("MCP session failed")
            self._error = exc
            self._ready.set()

    async def _submit(self, fn: Callable[[Client], Awaitable[Any]]) -> Any:
        if self._error:
            raise self._error
        fut: asyncio.Future = asyncio.get_running_loop().create_future()
        await self._queue.put((fn, fut))
        return await fut

    async def list_tools(self) -> list[Any]:
        result = await self._submit(lambda c: c.list_tools())
        return list(result.tools)

    async def call_tool(self, name: str, arguments: dict[str, Any]) -> str:
        """Call a tool and return its result as text (the SIXT server returns JSON text)."""
        result = await self._submit(lambda c: c.call_tool(name, arguments))
        parts: list[str] = []
        for block in result.content:
            text = getattr(block, "text", None)
            parts.append(text if text is not None else block.model_dump_json())
        out = "\n".join(parts)
        if getattr(result, "is_error", False) or getattr(result, "isError", False):
            return json.dumps({"error": out})
        return out

    async def close(self) -> None:
        if self._task and not self._task.done():
            await self._queue.put(None)
            try:
                await asyncio.wait_for(self._task, timeout=5)
            except (TimeoutError, asyncio.CancelledError):
                self._task.cancel()


def mcp_tool_to_openai(tool: Any) -> dict[str, Any]:
    """Convert an MCP tool definition into an OpenAI function-calling tool."""
    schema = getattr(tool, "inputSchema", None) or getattr(tool, "input_schema", None) or {}
    if not isinstance(schema, dict):
        schema = schema.model_dump(exclude_none=True)
    return {
        "type": "function",
        "function": {
            "name": tool.name,
            "description": tool.description or "",
            "parameters": schema or {"type": "object", "properties": {}},
        },
    }
