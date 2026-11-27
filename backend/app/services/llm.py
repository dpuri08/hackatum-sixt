"""Client for the SIXT LLM gateway (OpenAI-compatible) with a simple rate limiter."""

from __future__ import annotations

import asyncio
import time
from collections import deque
from functools import lru_cache

from openai import AsyncOpenAI

from app.config import get_settings


class RateLimiter:
    """Sliding-window limiter: at most `max_calls` per `period` seconds."""

    def __init__(self, max_calls: int, period: float = 60.0) -> None:
        self.max_calls = max_calls
        self.period = period
        self._calls: deque[float] = deque()
        self._lock = asyncio.Lock()

    async def acquire(self) -> None:
        async with self._lock:
            now = time.monotonic()
            while self._calls and now - self._calls[0] > self.period:
                self._calls.popleft()
            if len(self._calls) >= self.max_calls:
                await asyncio.sleep(self.period - (now - self._calls[0]))
                self._calls.popleft()
            self._calls.append(time.monotonic())


@lru_cache
def get_llm_client() -> AsyncOpenAI:
    s = get_settings()
    return AsyncOpenAI(base_url=s.llm_base_url, api_key=s.llm_gw_api_key or "missing", timeout=s.llm_timeout_s)


@lru_cache
def get_rate_limiter() -> RateLimiter:
    return RateLimiter(get_settings().llm_max_requests_per_minute)
