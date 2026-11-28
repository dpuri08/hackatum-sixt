from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App settings, loaded from environment variables / backend/.env."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # SIXT LLM gateway (OpenAI-compatible)
    llm_gw_api_key: str = ""
    llm_base_url: str = "https://llm.orange.sixt.com/v1"
    llm_model: str = "claude-haiku-5.5"
    llm_timeout_s: float = 60.0
    # Gateway limits: 60 requests/min, 1M tokens/min. Stay a bit under.
    llm_max_requests_per_minute: int = 50

    # SIXT MCP server (streamable HTTP, no auth)
    sixt_mcp_url: str = "https://hackatum26-mcp-stage.goorange.sixt.com/customer/mcp"

    # Agent (legacy free-form /api/chat endpoint)
    agent_max_tool_rounds: int = 12

    # Conversational booking API (/api/v1)
    # sixt_mcp = SIXT hackathon *test* system for locations, availability and prices, falling back to
    # sample data when it's unreachable; mock = sample data only (offline/demo/tests)
    inventory_provider: Literal["mock", "sixt_mcp"] = "sixt_mcp"
    sixt_timeout_s: float = 20.0
    # auto = LLM when LLM_GW_API_KEY is set, else rules; llm = always LLM (falls back per call); rules = never LLM
    nlu_provider: Literal["auto", "llm", "rules"] = "auto"
    default_currency: str = "EUR"
    conversation_ttl_minutes: int = 60
    # How many ranked cars a search returns (the UI shows them as a swipe deck).
    max_recommendations: int = 8
    # Bookings made through MATE (SQLite file, relative to the backend folder).
    bookings_db_path: str = "data/bookings.sqlite3"
    # MATE can change or cancel a booking until this many hours before pickup.
    amend_cutoff_hours: float = 6.0
    # Weather forecast in search results (sample data only, so off by default).
    weather_enabled: bool = False
    # Demo helpers on the bookings page, e.g. "end trip now" so MATE asks how the trip was.
    demo_tools: bool = True

    # HTTP
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
