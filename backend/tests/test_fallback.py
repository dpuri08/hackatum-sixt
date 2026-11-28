from datetime import datetime

from app.conversation.engine import ConversationEngine, Services
from app.integrations.fallback import FallbackInventoryService, FallbackLocationService, RoutingPricingService
from app.integrations.mock.services import (
    MockBookingService,
    MockInventoryService,
    MockLocationService,
    MockPricingService,
    MockWeatherService,
)
from app.integrations.models import LocationRef, SearchRequest
from app.nlu.llm import TemplateReplyWriter
from app.nlu.rules import RuleBasedExtractor
from tests.conftest import NOW


class DownLocations:
    name = "sixt_stage"

    async def resolve(self, query):
        raise ConnectionError("SIXT down")

    def known_place_names(self):
        return []


class DownInventory:
    name = "sixt_stage"

    async def search(self, request):
        raise ConnectionError("SIXT down")


async def test_sixt_branch_is_mapped_to_sample_branch_when_search_fails():
    inv = FallbackInventoryService(DownInventory(), MockInventoryService(), MockLocationService(), "sixt_stage")
    sixt_muc = LocationRef(id="BRANCH:11", name="München Flughafen", kind="airport", source="sixt_stage")
    offers = await inv.search(
        SearchRequest(
            pickup_location=sixt_muc,
            return_location=sixt_muc,
            pickup_at=datetime(2026, 12, 11, 9),
            return_at=datetime(2026, 12, 13, 18),
        )
    )
    assert offers and all(o.source == "mock" and o.is_sample for o in offers)
    assert offers[0].provider_ref["location_id"] == "munich-airport"


async def test_whole_conversation_survives_sixt_outage():
    sample_locations = MockLocationService()
    services = Services(
        FallbackLocationService(DownLocations(), sample_locations),
        FallbackInventoryService(DownInventory(), MockInventoryService(), sample_locations, "sixt_stage"),
        RoutingPricingService({"mock": MockPricingService()}, name="sixt_stage"),
        MockWeatherService(),
        MockBookingService(),
    )
    engine = ConversationEngine(services, RuleBasedExtractor(), TemplateReplyWriter(), clock=lambda: NOW)
    s = engine.new_state()
    await engine.start(s, "Munich Airport, Friday 9am to Monday 6pm, 4 people")
    assert s.next_step.type == "show_options"
    assert s.trip.pickup_location.source == "mock"
    await engine.select_offer(s, s.recommendations[0].offer.offer_id)
    assert s.quote.is_sample
