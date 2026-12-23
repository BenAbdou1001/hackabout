"""La vraie requete du SDK, contre un faux serveur local : verifie le schema et la lecture."""

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import anthropic
import pytest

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
    state = {"text": json.dumps(READING), "body": None}

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            state["body"] = json.loads(self.rfile.read(int(self.headers["content-length"])))
            answer = json.dumps(
                {
                    "id": "msg_1", "type": "message", "role": "assistant", "model": "m",
                    "content": [{"type": "text", "text": state["text"]}],
                    "stop_reason": "end_turn", "stop_sequence": None,
                    "usage": {"input_tokens": 1, "output_tokens": 1},
                }
            ).encode()  # fmt: skip
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(answer)))
            self.end_headers()
            self.wfile.write(answer)

        def log_message(self, *args):
            pass

    httpd = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    client = anthropic.AsyncAnthropic(
        api_key="cle", base_url=f"http://127.0.0.1:{httpd.server_port}", max_retries=0
    )
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", "cle")
    monkeypatch.setattr(poster, "_client", lambda: client)
    yield state
    httpd.shutdown()


async def test_request_and_answer(server):
    reading = await poster.read_poster(b"\xff\xd8\xff", None, ["ai"])
    assert reading.title == "CTF"
    config = server["body"]["output_config"]
    assert config["effort"] == "medium"
    assert config["format"]["type"] == "json_schema"
    assert config["format"]["schema"]["additionalProperties"] is False


async def test_cut_answer_is_an_error(server):
    server["text"] = '{"is_tech_event": tr'
    with pytest.raises(ServiceUnavailable):
        await poster.read_poster(b"\xff\xd8\xff", None, ["ai"])
