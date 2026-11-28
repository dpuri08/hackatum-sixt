"""Wires the engine to concrete integrations, based on settings."""

from __future__ import annotations

import logging
from functools import lru_cache

from app.bookings.store import SqliteBookingStore
from app.config import get_settings
from app.conversation.engine import ConversationEngine, Services
from app.conversation.state import ConversationState, DataSources
from app.conversation.store import InMemoryConversationStore
from app.integrations.mock.services import (
    MockBookingService,
    MockInventoryService,
    MockLocationService,
    MockPricingService,
    MockWeatherService,
)
from app.nlu.llm import LlmExtractor, LlmReplyWriter, TemplateReplyWriter
from app.nlu.rules import RuleBasedExtractor

logger = logging.getLogger(__name__)
_sixt_client = None


def _build_services() -> Services:
    global _sixt_client
    s = get_settings()
    if s.inventory_provider == "sixt_mcp":
        from app.integrations.fallback import (
            FallbackInventoryService,
            FallbackLocationService,
            RoutingPricingService,
        )
        from app.integrations.sixt_mcp.services import (
            SixtInventoryService,
            SixtLocationService,
            SixtMcpClient,
            SixtOfferPricingService,
        )

        _sixt_client = SixtMcpClient(s.sixt_mcp_url, timeout_s=s.sixt_timeout_s)
        sample_locations = MockLocationService()
        return Services(
            locations=FallbackLocationService(SixtLocationService(_sixt_client), sample_locations),
            inventory=FallbackInventoryService(
                SixtInventoryService(_sixt_client), MockInventoryService(), sample_locations, "sixt_stage"
            ),
            pricing=RoutingPricingService(
                {"sixt_stage": SixtOfferPricingService(), "mock": MockPricingService()}, name="sixt_stage"
            ),
            weather=MockWeatherService(),
            booking=MockBookingService(),
        )
    return Services(
        locations=MockLocationService(),
        inventory=MockInventoryService(),
        pricing=MockPricingService(),
        weather=MockWeatherService(),
        booking=MockBookingService(),
    )


def _use_llm(mode: str) -> bool:
    key = bool(get_settings().llm_gw_api_key)
    return mode == "llm" or (mode == "auto" and key)


@lru_cache
def get_engine() -> ConversationEngine:
    s = get_settings()
    extractor = LlmExtractor(s.llm_model) if _use_llm(s.nlu_provider) else RuleBasedExtractor()
    writer = LlmReplyWriter(s.llm_model) if _use_llm(s.nlu_provider) else TemplateReplyWriter()
    logger.info("Conversation engine: inventory=%s nlu=%s", s.inventory_provider, extractor.name)
    return ConversationEngine(
        _build_services(),
        extractor,
        writer,
        default_currency=s.default_currency,
        max_recommendations=s.max_recommendations,
        bookings=get_booking_store(),
        amend_cutoff_hours=s.amend_cutoff_hours,
        weather_enabled=s.weather_enabled,
    )


@lru_cache
def get_booking_store() -> SqliteBookingStore:
    return SqliteBookingStore(get_settings().bookings_db_path)


@lru_cache
def get_store() -> InMemoryConversationStore:
    return InMemoryConversationStore(ttl_seconds=get_settings().conversation_ttl_minutes * 60)


def data_sources(state: ConversationState | None = None) -> DataSources:
    """Which system answered. Uses the data actually shown when there is some, so a fallback to
    sample data is reported as "mock" even though SIXT is configured."""
    e = get_engine()
    trip_loc = state.trip.pickup_location if state else None
    recs = state.recommendations if state else []
    return DataSources(
        locations=trip_loc.source if trip_loc else e.s.locations.name,
        # A trip set up on sample locations is searched and priced with sample data too.
        inventory=recs[0].offer.source if recs else (trip_loc.source if trip_loc else e.s.inventory.name),
        pricing=state.quote.source if state and state.quote else (trip_loc.source if trip_loc else e.s.pricing.name),
        weather=e.s.weather.name,
        booking=e.s.booking.name,
        language_model=f"llm:{get_settings().llm_model}" if e.extractor.name == "llm" else "rules (no LLM key)",
    )


async def shutdown() -> None:
    if _sixt_client is not None:
        await _sixt_client.close()
