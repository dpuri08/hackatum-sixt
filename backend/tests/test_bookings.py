"""Bookings made through MATE: saved at handoff, changed or cancelled only through a MATE conversation."""

from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.conversation.engine import EngineError
from app.main import app

CUSTOMER = "test-customer-0001"
TRIP = "Car for 2 people at Munich Airport from 12 Dec 10:00 to 14 Dec 18:00"


async def book(engine, text=TRIP):
    s = engine.new_state()
    s.customer_id = CUSTOMER
    await engine.start(s, text)
    assert s.next_step.type == "show_options"
    await engine.select_offer(s, s.recommendations[0].offer.offer_id)
    await engine.handoff(s, s.quote.quote_id)
    return s


async def change(engine, reference):
    record = await engine.bookings.get(reference)
    s = engine.new_state()
    await engine.start_amend(s, record)
    return s


async def test_handoff_saves_the_booking(booking_engine):
    s = await book(booking_engine)
    record = await booking_engine.bookings.get(s.booking.reference)
    assert record is not None and record.customer_id == CUSTOMER
    assert record.vehicle.name == s.quote.vehicle_name and record.total == s.quote.total
    assert record.pickup_at == datetime(2026, 12, 12, 10, 0)
    assert record.history[0].kind == "created"
    assert "Manage and edit bookings" in s.messages[-1].text


async def test_no_customer_id_means_nothing_is_saved(booking_engine):
    s = booking_engine.new_state()
    await booking_engine.start(s, TRIP)
    await booking_engine.select_offer(s, s.recommendations[0].offer.offer_id)
    await booking_engine.handoff(s, s.quote.quote_id)
    assert await booking_engine.bookings.get(s.booking.reference) is None


async def test_mate_opens_with_the_booking_and_change_options(booking_engine):
    booked = await book(booking_engine)
    s = await change(booking_engine, booked.booking.reference)
    assert s.mode == "amend" and s.stage == "amending"
    assert s.amend.reference == booked.booking.reference
    assert "MATE" in s.messages[-1].text and booked.quote.vehicle_name in s.messages[-1].text
    assert {x.id for x in s.next_step.suggestions} == {"change_dates", "change_location", "change_car", "cancel"}


async def test_moving_the_dates_keeps_the_car_and_compares_prices(booking_engine):
    booked = await book(booking_engine)
    ref, car = booked.booking.reference, booked.quote.vehicle_name
    s = await change(booking_engine, ref)

    await booking_engine.handle_message(s, "Move it to 13 Dec 09:00 until 15 Dec 18:00")
    assert s.next_step.type == "review_quote"
    assert s.quote.vehicle_name == car
    assert f"Your {car} is still available" in s.messages[-1].text
    assert "than before" in s.messages[-1].text or "same as before" in s.messages[-1].text

    await booking_engine.handle_message(s, "yes, confirm")
    assert s.next_step.type == "handoff_complete"
    record = await booking_engine.bookings.get(ref)
    assert record.pickup_at == datetime(2026, 12, 13, 9, 0) and record.return_at == datetime(2026, 12, 15, 18, 0)
    assert record.total == s.quote.total
    assert record.history[-1].kind == "changed" and "dates" in record.history[-1].summary


async def test_asking_for_a_different_car_shows_the_deck_with_the_booked_car_marked(booking_engine):
    booked = await book(booking_engine)
    s = await change(booking_engine, booked.booking.reference)
    await booking_engine.handle_message(s, "I'd like a different car")
    assert s.next_step.type == "show_options"
    assert s.recommendations[0].offer.name == booked.quote.vehicle_name
    assert "your_car" in s.recommendations[0].tags

    other = s.recommendations[1].offer
    await booking_engine.select_offer(s, other.offer_id)
    await booking_engine.handoff(s, s.quote.quote_id)
    record = await booking_engine.bookings.get(booked.booking.reference)
    assert record.vehicle.name == other.name
    assert "car" in record.history[-1].summary


async def test_change_dates_without_new_dates_asks_for_them(booking_engine):
    booked = await book(booking_engine)
    s = await change(booking_engine, booked.booking.reference)
    await booking_engine.handle_message(s, "I'd like to change the dates")
    assert s.next_step.type == "ask_question"
    assert {f.field for f in s.next_step.fields} == {"pickup_at", "return_at"}


async def test_cancelling_needs_a_confirmation(booking_engine):
    booked = await book(booking_engine)
    ref = booked.booking.reference
    s = await change(booking_engine, ref)

    await booking_engine.handle_message(s, "Cancel my booking")
    assert s.next_step.type == "confirm_cancel"
    assert (await booking_engine.bookings.get(ref)).status == "confirmed"

    await booking_engine.handle_message(s, "no, keep it")
    assert s.next_step.type == "describe_trip"
    assert (await booking_engine.bookings.get(ref)).status == "confirmed"

    await booking_engine.handle_message(s, "please cancel it")
    await booking_engine.handle_message(s, "yes")
    assert s.next_step.type == "booking_cancelled"
    record = await booking_engine.bookings.get(ref)
    assert record.status == "cancelled" and record.history[-1].kind == "cancelled"


async def test_changes_close_six_hours_before_pickup(booking_engine):
    booked = await book(booking_engine)
    record = await booking_engine.bookings.get(booked.booking.reference)
    record.pickup_at = booking_engine.clock() + timedelta(hours=5)
    await booking_engine.bookings.save(record)
    with pytest.raises(EngineError) as err:
        await change(booking_engine, record.reference)
    assert err.value.code == "changes_closed"


# ---- over HTTP ------------------------------------------------------------------

client = TestClient(app)


def _book_over_http(customer: str) -> str:
    headers = {"X-Customer-Id": customer}
    v = client.post(
        "/api/v1/conversations",
        json={"message": "Car for 2 people at Munich Airport from 12 Jun 2030 10:00 to 14 Jun 2030 18:00"},
        headers=headers,
    ).json()
    cid = v["conversation_id"]
    v = client.post(
        f"/api/v1/conversations/{cid}/selection", json={"offer_id": v["recommendations"][0]["offer"]["offer_id"]}
    ).json()
    v = client.post(
        f"/api/v1/conversations/{cid}/handoff", json={"quote_id": v["quote"]["quote_id"], "confirm": True}
    ).json()
    return v["booking"]["reference"]


def test_bookings_page_api_flow():
    me, other = {"X-Customer-Id": "browser-aaaa-1111"}, {"X-Customer-Id": "browser-bbbb-2222"}
    ref = _book_over_http(me["X-Customer-Id"])

    mine = client.get("/api/v1/bookings", headers=me).json()
    assert [b["reference"] for b in mine["bookings"]] == [ref]
    b = mine["bookings"][0]
    assert b["phase"] == "upcoming" and b["can_change"] is True and b["feedback_due"] is False
    assert client.get("/api/v1/bookings", headers=other).json()["bookings"] == []
    assert client.get(f"/api/v1/bookings/{ref}", headers=other).status_code == 404
    assert client.get("/api/v1/bookings").status_code == 400

    # Changes go through MATE
    v = client.post(f"/api/v1/bookings/{ref}/conversations", headers=me)
    assert v.status_code == 201 and v.json()["mode"] == "amend" and v.json()["amending"]["reference"] == ref
    cid = v.json()["conversation_id"]
    v = client.post(f"/api/v1/conversations/{cid}/messages", json={"text": "cancel the booking"}).json()
    assert v["next_step"]["type"] == "confirm_cancel"
    assert client.post(f"/api/v1/conversations/{cid}/cancellation", json={"confirm": False}).status_code == 422

    # MATE asks how the trip was only once it's over
    r = client.post(f"/api/v1/bookings/{ref}/feedback", json={"rating": 5}, headers=me)
    assert r.status_code == 409 and r.json()["error"]["code"] == "trip_not_finished"
    b = client.post(f"/api/v1/bookings/{ref}/demo/end-trip", headers=me).json()
    assert b["phase"] == "completed" and b["feedback_due"] is True and b["can_change"] is False
    b = client.post(
        f"/api/v1/bookings/{ref}/feedback", json={"rating": 4, "comment": "Smooth pickup"}, headers=me
    ).json()
    assert b["feedback"]["rating"] == 4 and b["feedback_due"] is False


def test_cancellation_over_http():
    me = {"X-Customer-Id": "browser-cccc-3333"}
    ref = _book_over_http(me["X-Customer-Id"])
    cid = client.post(f"/api/v1/bookings/{ref}/conversations", headers=me).json()["conversation_id"]
    client.post(f"/api/v1/conversations/{cid}/messages", json={"text": "I want to cancel"})
    v = client.post(f"/api/v1/conversations/{cid}/cancellation", json={"confirm": True}).json()
    assert v["next_step"]["type"] == "booking_cancelled"
    b = client.get(f"/api/v1/bookings/{ref}", headers=me).json()
    assert b["status"] == "cancelled" and b["phase"] == "cancelled" and b["can_change"] is False
    r = client.post(f"/api/v1/bookings/{ref}/conversations", headers=me)
    assert r.status_code == 409 and r.json()["error"]["code"] == "changes_closed"
