from datetime import date, datetime

import pytest

from app.conversation.engine import EngineError, LocationInput, TripPatch
from app.conversation.state import MAX_FOLLOW_UPS
from app.nlu.base import ExtractionContext
from app.nlu.llm import is_safe_rephrase
from app.nlu.rules import extract_rules
from tests.conftest import NOW

EXAMPLE = "I need a car near Munich for four people, under €300, and we're driving into the mountains."


async def test_example_request_asks_one_grouped_question(engine):
    s = engine.new_state()
    await engine.start(s, EXAMPLE)
    assert s.next_step.type == "ask_question"
    assert s.follow_ups_asked == 1
    assert s.trip.passengers == 4 and s.trip.budget.amount == 300 and s.trip.budget.currency == "EUR"
    assert "mountains" in s.trip.driving_conditions
    # Location choice and dates asked together, with inline options for the UI
    assert {f.field for f in s.next_step.fields} == {"pickup_location", "pickup_at", "return_at"}
    loc_field = next(f for f in s.next_step.fields if f.field == "pickup_location")
    assert loc_field.input == "choice" and len(loc_field.options) == 2


async def test_answering_shows_options_immediately_with_factual_reasons(engine):
    s = engine.new_state()
    await engine.start(s, EXAMPLE)
    await engine.handle_message(s, "Munich Airport, Friday 9am to Monday 6pm")
    assert s.next_step.type == "show_options"
    assert s.follow_ups_asked == 1  # no confirmation turn before results
    assert s.trip.pickup_at == datetime(2026, 12, 11, 9, 0)
    assert s.trip.return_at == datetime(2026, 12, 14, 18, 0)
    assert 1 <= len(s.recommendations) <= engine.max_recommendations
    for r in s.recommendations:
        assert r.offer.is_sample and r.offer.source == "mock"
        assert r.offer.seats >= 4 and r.offer.price_total.amount <= 300
        assert all("safe" not in reason.text.lower() for reason in r.reasons)
    assert s.weather is not None and s.weather.is_sample


async def test_initial_message_does_not_count_and_limit_is_enforced(engine):
    s = engine.new_state()
    await engine.start(s, "hi")
    assert s.follow_ups_asked == 1
    await engine.handle_message(s, "not sure")
    assert s.follow_ups_asked == 2 and s.next_step.type == "ask_question"
    await engine.handle_message(s, "hmm")
    assert s.follow_ups_asked == MAX_FOLLOW_UPS
    assert s.next_step.type == "collect_fields" and s.next_step.question is None
    assert {f.field for f in s.next_step.fields} == {"pickup_location", "pickup_at", "return_at"}
    # Still no third question, even with partial answers
    await engine.handle_message(s, "Munich Airport")
    assert s.follow_ups_asked == MAX_FOLLOW_UPS and s.next_step.type == "collect_fields"
    # Inline fields complete the trip and results show right away
    await engine.update_trip(s, TripPatch(pickup_at=datetime(2026, 12, 11, 9), return_at=datetime(2026, 12, 13, 18)))
    assert s.next_step.type == "show_options"


async def test_complete_first_message_needs_no_follow_up(engine):
    s = engine.new_state()
    await engine.start(s, "Munich Airport from Friday 10:00 till Sunday 18:00 for 2 people")
    assert s.follow_ups_asked == 0
    assert s.next_step.type == "show_options"


async def test_weekend_comfort_request_only_asks_for_pickup(engine):
    s = engine.new_state()
    await engine.start(s, "I need a comfortable car for four people this weekend.")
    assert [m.field for m in engine.missing(s.trip)] == ["pickup_location"]
    assert s.next_step.question == "Where would you like to pick it up?"
    assert s.trip.pickup_at.date() == date(2026, 12, 12) and s.trip.sources["pickup_time"] == "inferred"


async def test_correction_updates_and_researches(engine):
    s = engine.new_state()
    await engine.start(s, "Munich Airport, Friday 9am to Monday 6pm, 4 people")
    await engine.handle_message(s, "actually we are 7 people")
    assert s.trip.passengers == 7
    assert [c.kind for c in s.last_changes] == ["corrected"]
    assert s.next_step.type == "show_options"
    assert all(r.offer.seats >= 7 for r in s.recommendations)


async def test_location_choice_answer_resolves(engine):
    s = engine.new_state()
    await engine.start(s, "Need a car in Munich from friday to sunday")
    assert s.trip.pickup_options
    await engine.handle_message(s, "central station please")
    assert s.trip.pickup_location.id == "munich-central-station"
    assert s.next_step.type == "show_options"


async def test_no_results_offers_relaxations(engine):
    s = engine.new_state()
    await engine.start(s, "Munich Central Station from Friday 10:00 till Sunday 18:00, 4 people, under 100 euros")
    assert s.next_step.type == "no_results"
    raise_budget = next(x for x in s.next_step.suggestions if x.id == "raise_budget")
    await engine.update_trip(s, TripPatch.model_validate(raise_budget.patch))
    assert s.next_step.type == "show_options"


async def test_select_quote_and_sample_handoff(engine):
    s = engine.new_state()
    await engine.start(s, "Munich Airport, Friday 9am to Monday 6pm, 4 people")
    offer_id = s.recommendations[0].offer.offer_id
    await engine.select_offer(s, offer_id)
    assert s.next_step.type == "review_quote" and s.quote.is_sample
    assert s.quote.total.amount == sum(line.amount.amount for line in s.quote.lines)
    with pytest.raises(EngineError):
        await engine.handoff(s, "wrong-quote")
    await engine.handoff(s, s.quote.quote_id)
    assert s.next_step.type == "handoff_complete"
    assert s.booking.is_sample and not s.booking.live_booking_created and not s.booking.payment_taken


async def test_unknown_offer_is_rejected(engine):
    s = engine.new_state()
    await engine.start(s, "Munich Airport, Friday 9am to Monday 6pm")
    with pytest.raises(EngineError):
        await engine.select_offer(s, "made-up-offer")


async def test_return_before_pickup_is_flagged(engine):
    s = engine.new_state()
    await engine.start(s, "Munich Airport")
    await engine.update_trip(s, TripPatch(pickup_at=datetime(2026, 12, 11, 9), return_at=datetime(2026, 12, 10, 9)))
    assert any(m.field == "return_at" and m.reason == "invalid" for m in engine.missing(s.trip))


async def test_patch_location_by_option_id(engine):
    s = engine.new_state()
    await engine.start(s, "Car in Munich, Friday to Sunday")
    await engine.update_trip(s, TripPatch(pickup_location=LocationInput(id="munich-airport")))
    assert s.trip.pickup_location.name == "Munich Airport"


def _ctx(**kw):
    return ExtractionContext(now=NOW, stage="collecting", **kw)


def test_rules_parse_common_phrasings():
    ex = extract_rules("Friday the 12th at 9, back Monday evening. 2 bags and skis, automatic, max 250 EUR", _ctx())
    assert ex.pickup_date == date(2026, 12, 12) and ex.pickup_time.hour == 9
    assert ex.return_date == date(2026, 12, 14) and ex.return_time.hour == 18
    assert ex.luggage == 2 and "skis" in ex.luggage_notes
    assert ex.transmission == "automatic" and ex.budget_amount == 250 and ex.budget_currency == "EUR"


def test_rules_return_location_and_duration():
    ex = extract_rules(
        "Pick up at Munich Airport tomorrow and drop it off at Berlin Airport, for 3 days",
        _ctx(known_place_names=["munich airport", "berlin airport"]),
    )
    assert ex.pickup_location_text.lower() == "munich airport"
    assert ex.return_location_text.lower() == "berlin airport"
    assert ex.duration_days == 3 and ex.pickup_date == date(2026, 12, 8)


def test_rephrase_guard_blocks_invented_numbers():
    draft = "Where would you like to pick it up?"
    assert is_safe_rephrase(draft, "Great! Where should I have it ready for you?")
    assert not is_safe_rephrase(draft, "Where would you like to pick it up? Prices start at €49.")


def test_day_number_is_not_read_as_time():
    ex = extract_rules("from 12 Dec 10:00 until 14 Dec 18:00", _ctx())
    assert ex.pickup_date == date(2026, 12, 12) and ex.pickup_time.hour == 10
    assert ex.return_date == date(2026, 12, 14) and ex.return_time.hour == 18


def test_bare_place_answer_is_used_as_location():
    ex = extract_rules("Munich Airport", _ctx(pending_fields=["pickup_location"]))
    assert ex.pickup_location_text == "Munich Airport"
    ex = extract_rules("Garmisch", _ctx(pending_fields=["pickup_location"]))
    assert ex.pickup_location_text == "Garmisch"


def test_rephrase_guard_blocks_weather_claims():
    draft = "Got it: 4 travellers, mountains. Where would you like to pick it up?"
    assert not is_safe_rephrase(draft, "Thanks! 4 travellers, mountains, snow expected. Where should we start?")


async def test_this_weekend_on_saturday_afternoon_picks_a_future_time(engine):
    engine.clock = lambda: datetime(2026, 12, 12, 15, 20)  # a Saturday afternoon
    s = engine.new_state()
    await engine.start(s, "I need a car for four people this weekend at Munich Airport")
    assert s.trip.pickup_at == datetime(2026, 12, 12, 16, 0)
    assert s.trip.sources["pickup_time"] == "inferred"
    assert s.trip.date_issue is None
    assert s.next_step.type == "show_options"


async def test_weather_can_be_switched_off(engine):
    engine.weather_enabled = False
    s = engine.new_state()
    await engine.start(s, "Car at Munich Airport from 11 Dec 10:00 to 13 Dec 18:00, driving into the mountains")
    assert s.next_step.type == "show_options"
    assert s.weather is None
    assert "forecast" not in s.messages[-1].text.lower()


def test_friends_count_includes_the_customer():
    ctx = ExtractionContext(now=NOW, stage="collecting")
    assert extract_rules("I want to go to Hamburg with my three friends", ctx).passengers == 4
    assert extract_rules("me and 2 colleagues need a car", ctx).passengers == 3
    assert extract_rules("car for 4 people", ctx).passengers == 4
