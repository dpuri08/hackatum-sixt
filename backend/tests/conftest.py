import os
from datetime import datetime

import pytest

# Deterministic settings for every test: no LLM, sample data.
os.environ["NLU_PROVIDER"] = "rules"
os.environ["INVENTORY_PROVIDER"] = "mock"
os.environ["LLM_GW_API_KEY"] = ""

from app.conversation.engine import ConversationEngine, Services  # noqa: E402
from app.integrations.mock.services import (  # noqa: E402
    MockBookingService,
    MockInventoryService,
    MockLocationService,
    MockPricingService,
    MockWeatherService,
)
from app.nlu.llm import TemplateReplyWriter  # noqa: E402
from app.nlu.rules import RuleBasedExtractor  # noqa: E402

NOW = datetime(2026, 12, 7, 10, 0)  # a Monday


@pytest.fixture
def engine() -> ConversationEngine:
    services = Services(
        MockLocationService(), MockInventoryService(), MockPricingService(), MockWeatherService(), MockBookingService()
    )
    return ConversationEngine(services, RuleBasedExtractor(), TemplateReplyWriter(), clock=lambda: NOW)
