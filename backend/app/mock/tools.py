"""Local tools for things SIXT does not provide ("Want something we don't provide? Mock it!").

Each tool is an OpenAI function definition plus an async handler. The agent sees
these next to the SIXT MCP tools. Replace the fake data with real APIs as needed.
"""

from __future__ import annotations

import json
from collections.abc import Awaitable, Callable
from typing import Any

from app.mock import data

Handler = Callable[[dict[str, Any]], Awaitable[Any]]


async def _get_user_profile(_: dict[str, Any]) -> Any:
    return data.USER_PROFILE


async def _get_upcoming_trips(_: dict[str, Any]) -> Any:
    return data.UPCOMING_TRIPS


async def _get_weather(args: dict[str, Any]) -> Any:
    city = str(args.get("city", "")).strip().lower()
    return data.WEATHER.get(city, {"city": city, "forecast": "unknown", "temp_c": None})


LOCAL_TOOLS: dict[str, tuple[dict[str, Any], Handler]] = {
    "mock_get_user_profile": (
        {
            "type": "function",
            "function": {
                "name": "mock_get_user_profile",
                "description": "Get the current user's profile and preferences (name, driver details, car preferences, past rentals). Use it to personalise suggestions and pre-fill driver details.",
                "parameters": {"type": "object", "properties": {}},
            },
        },
        _get_user_profile,
    ),
    "mock_get_upcoming_trips": (
        {
            "type": "function",
            "function": {
                "name": "mock_get_upcoming_trips",
                "description": "Get the user's upcoming trips from their calendar and travel bookings (flights, trains, hotels). Use it to anticipate when and where they need a car.",
                "parameters": {"type": "object", "properties": {}},
            },
        },
        _get_upcoming_trips,
    ),
    "mock_get_weather": (
        {
            "type": "function",
            "function": {
                "name": "mock_get_weather",
                "description": "Get the weather forecast for a city during the rental, e.g. to suggest winter tyres or a convertible.",
                "parameters": {
                    "type": "object",
                    "properties": {"city": {"type": "string", "description": "City name"}},
                    "required": ["city"],
                },
            },
        },
        _get_weather,
    ),
}


def local_tool_definitions() -> list[dict[str, Any]]:
    return [definition for definition, _ in LOCAL_TOOLS.values()]


async def call_local_tool(name: str, args: dict[str, Any]) -> str:
    _, handler = LOCAL_TOOLS[name]
    return json.dumps(await handler(args))
