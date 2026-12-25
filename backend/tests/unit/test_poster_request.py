"""The SDK's real request, against a fake local server: checks the schema and the reading."""

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from google import genai
from google.genai import types

from app.config import settings
from app.exceptions import ServiceUnavailable
from app.services import poster
from app.services.poster import PosterReading

READING = dict.fromkeys(PosterReading.model_fields) | {
    "is_tech_event": True,
    "title": "CTF",
    "type": "ctf",
    "tags": [],
    "doubts": [],
}


@pytest.fixture
def server(monkeypatch):
    state = {"text": json.dumps(READING), "body": None, "code": 200, "error": None, "calls": 0}

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            state["body"] = json.loads(self.rfile.read(int(self.headers["content-length"])))
            state["calls"] += 1
            answer = json.dumps(
                 state["error"] or {
                    "id": "i1", "object": "interaction", "status": "completed",
                    "steps": [{"type": "model_output",
                               "content": [{"type": "text", "text": state["text"]}]}],
                }
            ).encode()  # fmt: skip
            self.send_response(state["code"])
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(answer)))
            self.end_headers()
            self.wfile.write(answer)
            if state["error"] and "retry in 0" in str(state["error"]):
                state["code"], state["error"] = 200, None

        def log_message(self, *args):
            pass

    httpd = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    client = genai.Client(
        api_key="key",
        http_options=types.HttpOptions(
            base_url=f"http://127.0.0.1:{httpd.server_port}",
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "key")
    monkeypatch.setattr(poster, "_client", lambda: client)
    monkeypatch.setattr(poster, "_closed_until", poster._closed_until)
    yield state
    httpd.shutdown()


async def test_request_and_answer(server):
    reading = await poster.read_poster(b"\xff\xd8\xff", None, ["ai"])
    assert reading.title == "CTF"
    body = server["body"]
    image = body["input"][0]["content"][0]
    assert (image["type"], image["mime_type"]) == ("image", "image/jpeg")
    assert body["store"] is False
    [answer_format] = (
        body["response_format"]
        if isinstance(body["response_format"], list)
        else [body["response_format"]]
    )
    schema = answer_format["schema"]
    assert "$ref" not in json.dumps(schema)
    assert schema["properties"]["title"]["type"] == ["string", "null"]
    assert "hackathon" in schema["properties"]["type"]["enum"]


@pytest.mark.parametrize(
    ("code", "message"), [(429, "quota"), (403, "key"), (400, "refused the request")]
)
async def test_errors_are_explained(server, code, message):
    server["code"] = code
    with pytest.raises(ServiceUnavailable, match=message):
        await poster.read_poster(b"\xff\xd8\xff", None, ["ai"])


async def test_cut_answer_is_an_error(server):
    server["text"] = '{"is_tech_event": tr'
    with pytest.raises(ServiceUnavailable):
        await poster.read_poster(b"\xff\xd8\xff", None, ["ai"])


def _quota(delay: str) -> dict:
    return {"error": {"code": 429, "message": f"Quota exceeded.\nPlease retry in {delay}."}}


async def test_limit_per_minute_is_waited_for(server):
    server["code"], server["error"] = 429, _quota("0.01s")
    assert (await poster.read_text("page", [])).title == "CTF"
    assert server["calls"] == 2


async def test_spent_daily_quota_never_blocks(server):
    server["code"], server["error"] = 429, _quota("7h4m54.2s")
    for _ in range(2):
        with pytest.raises(ServiceUnavailable, match="quota"):
            await poster.read_text("page", [])
    assert server["calls"] == 1
