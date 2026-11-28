import json

from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app


def chat(client, prompt, session_id=None):
    response = client.post("/api/chat", json={"message": prompt, "session_id": session_id})
    response.raise_for_status()
    events = [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]
    assert events[-1]["type"] == "done"
    return events[0]["session_id"], "".join(e["delta"] for e in events if e.get("type") == "text")


def test_offline_ski_session(monkeypatch):
    monkeypatch.setattr(get_settings(), "llm_gw_api_key", "")
    with TestClient(app) as client:
        session_id, reply = chat(client, "I’m planning a ski weekend")
        assert "winter tyres" in reply
        same_id, reply = chat(client, "7", session_id)
        assert same_id == session_id and "7 seats" in reply
        _, reply = chat(client, "3", session_id)
        assert "7 travelling" in reply and "3 bag" in reply
        assert client.delete(f"/api/chat/{session_id}").json()["ok"]


def test_local_french(monkeypatch):
    monkeypatch.setattr(get_settings(), "llm_gw_api_key", "")
    with TestClient(app) as client:
        _, reply = chat(client, "Je voudrais une voiture pour aller à l’aéroport avec 4 personnes")
        assert "aéroport" in reply and "valises" in reply
