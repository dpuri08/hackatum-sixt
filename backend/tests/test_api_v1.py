from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_full_flow_over_http():
    r = client.post("/api/v1/conversations", json={"message": "I need a car near Munich for 4 people, under €300"})
    assert r.status_code == 201
    v = r.json()
    cid = v["conversation_id"]
    assert v["next_step"]["type"] == "ask_question"
    assert v["follow_ups"] == {"asked": 1, "limit": 2, "remaining": 1}
    assert v["trip"]["passengers"]["value"] == 4
    assert v["trip"]["pickup_location"]["status"] == "needs_choice"
    assert any("sample" in n.lower() for n in v["notices"])

    choice = next(f for f in v["next_step"]["fields"] if f["field"] == "pickup_location")
    r = client.patch(
        f"/api/v1/conversations/{cid}/trip",
        json={
            "pickup_location": {"id": choice["options"][0]["value"]},
            "pickup_at": "2030-06-14T09:00:00",
            "return_at": "2030-06-16T18:00:00",
        },
    )
    v = r.json()
    assert r.status_code == 200 and v["next_step"]["type"] == "show_options"
    rec = v["recommendations"][0]
    assert "provider_ref" not in rec["offer"]
    assert rec["offer"]["is_sample"] is True and rec["reasons"]

    r = client.post(f"/api/v1/conversations/{cid}/selection", json={"offer_id": rec["offer"]["offer_id"]})
    v = r.json()
    assert v["next_step"]["type"] == "review_quote" and v["quote"]["is_sample"] is True

    r = client.post(f"/api/v1/conversations/{cid}/handoff", json={"quote_id": v["quote"]["quote_id"], "confirm": False})
    assert r.status_code == 422 and r.json()["error"]["code"] == "confirmation_required"

    r = client.post(f"/api/v1/conversations/{cid}/handoff", json={"quote_id": v["quote"]["quote_id"], "confirm": True})
    v = r.json()
    assert v["status"] == "handed_off" and v["booking"]["live_booking_created"] is False

    assert client.get(f"/api/v1/conversations/{cid}").json()["turn"] == v["turn"]


def test_errors_are_structured():
    r = client.post("/api/v1/conversations/nope/messages", json={"text": "hi"})
    assert r.status_code == 404 and r.json()["error"]["code"] == "conversation_not_found"
    cid = client.post("/api/v1/conversations").json()["conversation_id"]
    r = client.post(f"/api/v1/conversations/{cid}/selection", json={"offer_id": "x"})
    assert r.status_code == 409 and r.json()["error"]["code"] == "unknown_offer"


def test_greeting_without_message():
    v = client.post("/api/v1/conversations", json={}).json()
    assert v["next_step"]["type"] == "describe_trip" and v["follow_ups"]["asked"] == 0
    assert v["reply"]["text"]


def test_image_proxy_only_fetches_sixt_images():
    for bad in (
        "http://www.sixt.com/a.png",
        "https://example.com/a.png",
        "https://sixt.com.evil.io/a.png",
        "https://www.sixt.com:8443/a.png",
    ):
        r = client.get("/api/v1/images", params={"url": bad})
        assert r.status_code == 400 and r.json()["error"]["code"] == "image_not_allowed"
