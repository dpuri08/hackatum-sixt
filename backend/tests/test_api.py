from fastapi.testclient import TestClient

from app.main import app
from app.services.mcp_client import mcp_tool_to_openai

client = TestClient(app)


def test_health():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_mock_profile():
    assert client.get("/api/mock/profile").json()["first_name"]


def test_mcp_tool_conversion():
    class T:
        name = "GetOffers"
        description = "d"
        inputSchema = {"type": "object", "properties": {"x": {"type": "string"}}}

    out = mcp_tool_to_openai(T())
    assert out["function"]["name"] == "GetOffers"
    assert out["function"]["parameters"]["properties"]["x"]["type"] == "string"
