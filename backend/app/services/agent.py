"""Agent loop: the LLM chats with the user and calls SIXT MCP tools plus local mock tools.

`run_agent` is an async generator of UI events that the API streams to the frontend over SSE:
  {"type": "text", "delta": str}
  {"type": "tool_call", "id": str, "name": str, "arguments": dict}
  {"type": "tool_result", "id": str, "name": str, "result": Any}
  {"type": "done"} | {"type": "error", "message": str}
"""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from typing import Any

from app.config import get_settings
from app.mock.tools import LOCAL_TOOLS, call_local_tool
from app.services.llm import get_llm_client, get_rate_limiter
from app.services.local_concierge import interpret_answer, recommend
from app.services.sessions import ChatSession

logger = logging.getLogger(__name__)


def _parse_json(text: str) -> Any:
    try:
        return json.loads(text)
    except (json.JSONDecodeError, TypeError):
        return text


async def _execute_tool(session: ChatSession, name: str, args: dict[str, Any]) -> str:
    try:
        if name in LOCAL_TOOLS:
            return await call_local_tool(name, args)
        return await session.mcp.call_tool(name, args)
    except Exception as exc:  # noqa: BLE001 - give the model the error so it can recover
        logger.exception("Tool %s failed", name)
        return json.dumps({"error": f"{type(exc).__name__}: {exc}"})


async def run_agent(session: ChatSession, user_message: str) -> AsyncIterator[dict[str, Any]]:
    settings = get_settings()
    if not settings.llm_gw_api_key:
        previous = next((m["content"] for m in reversed(session.messages) if m["role"] == "assistant"), "")
        session.messages.append({"role": "user", "content": interpret_answer(user_message, previous)})
        turns = [m["content"] for m in session.messages if m["role"] == "user"]
        reply = recommend(turns)
        session.messages.append({"role": "assistant", "content": reply})
        yield {"type": "text", "delta": reply}
        yield {"type": "done"}
        return

    session.messages.append({"role": "user", "content": user_message})
    client = get_llm_client()
    limiter = get_rate_limiter()
    tools = await session.tools()

    for _ in range(settings.agent_max_tool_rounds):
        await limiter.acquire()
        stream = await client.chat.completions.create(
            model=settings.llm_model,
            messages=session.messages,
            tools=tools,
            stream=True,
        )

        text = ""
        calls: dict[int, dict[str, str]] = {}  # index -> {id, name, arguments}
        async for chunk in stream:
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta
            if delta.content:
                text += delta.content
                yield {"type": "text", "delta": delta.content}
            for tc in delta.tool_calls or []:
                slot = calls.setdefault(tc.index, {"id": "", "name": "", "arguments": ""})
                if tc.id:
                    slot["id"] = tc.id
                if tc.function and tc.function.name:
                    slot["name"] += tc.function.name
                if tc.function and tc.function.arguments:
                    slot["arguments"] += tc.function.arguments

        assistant: dict[str, Any] = {"role": "assistant", "content": text or None}
        if calls:
            assistant["tool_calls"] = [
                {
                    "id": c["id"],
                    "type": "function",
                    "function": {"name": c["name"], "arguments": c["arguments"] or "{}"},
                }
                for c in calls.values()
            ]
        session.messages.append(assistant)

        if not calls:
            yield {"type": "done"}
            return

        for c in calls.values():
            args = _parse_json(c["arguments"] or "{}")
            args = args if isinstance(args, dict) else {}
            yield {"type": "tool_call", "id": c["id"], "name": c["name"], "arguments": args}
            result = await _execute_tool(session, c["name"], args)
            session.messages.append({"role": "tool", "tool_call_id": c["id"], "content": result})
            yield {"type": "tool_result", "id": c["id"], "name": c["name"], "result": _parse_json(result)}

    yield {"type": "error", "message": "Stopped: too many tool calls in one turn."}
