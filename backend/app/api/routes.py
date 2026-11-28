from __future__ import annotations

import json
import logging

from fastapi import APIRouter
from pydantic import BaseModel, Field
from sse_starlette.sse import EventSourceResponse

from app.config import get_settings
from app.mock import data
from app.services.agent import run_agent
from app.services.mcp_client import McpSession
from app.services.sessions import store

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    session_id: str | None = None


@router.get("/health")
async def health() -> dict:
    s = get_settings()
    return {"status": "ok", "model": s.llm_model, "llm_key_configured": bool(s.llm_gw_api_key)}


@router.post("/chat")
async def chat(req: ChatRequest) -> EventSourceResponse:
    """Stream the agent's reply as Server-Sent Events (see app/services/agent.py for event types)."""
    session = await store.get_or_create(req.session_id)

    async def events():
        yield {"event": "session", "data": json.dumps({"session_id": session.id})}
        async with session.lock:
            try:
                async for event in run_agent(session, req.message):
                    yield {"event": event["type"], "data": json.dumps(event, default=str)}
            except Exception as exc:  # noqa: BLE001
                logger.exception("Agent failed")
                yield {"event": "error", "data": json.dumps({"type": "error", "message": str(exc)})}

    return EventSourceResponse(events())


@router.delete("/chat/{session_id}")
async def reset_chat(session_id: str) -> dict:
    await store.delete(session_id)
    return {"ok": True}


@router.get("/tools")
async def list_tools() -> list[dict]:
    """Debug: the tools the SIXT MCP server exposes."""
    if not get_settings().llm_gw_api_key:
        return []
    mcp = McpSession(get_settings().sixt_mcp_url)
    await mcp.start()
    try:
        return [{"name": t.name, "description": t.description} for t in await mcp.list_tools()]
    finally:
        await mcp.close()


@router.get("/mock/profile")
async def mock_profile() -> dict:
    return data.USER_PROFILE


@router.get("/mock/trips")
async def mock_trips() -> list[dict]:
    return data.UPCOMING_TRIPS
