"""Sarvam wiring, tested against a fake Sarvam server (httpx.MockTransport).

These check request shape, cost/latency bookkeeping and error handling.
They do NOT prove the real API accepts our requests — that needs a key.
"""
import base64
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import orchestrator, speech
from app.main import app

WAV = b"RIFF\x24\x00\x00\x00WAVEfmt fake"


@pytest.fixture()
def fake(tmp_path, monkeypatch):
    monkeypatch.setattr(orchestrator, "DATA", tmp_path)
    monkeypatch.setenv("SARVAM_API_KEY", "test-key-not-real")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    seen = {"requests": [], "transcript": "", "fail": None}

    def handler(req: httpx.Request):
        seen["requests"].append(req)
        assert req.headers["api-subscription-key"] == "test-key-not-real"
        if seen["fail"]:
            return httpx.Response(seen["fail"], json={"error": {"code": "rate_limit_exceeded_error", "message": "slow down"}})
        if req.url.path == "/speech-to-text":
            return httpx.Response(200, json={"request_id": "r1", "transcript": seen["transcript"], "language_code": "hi-IN"})
        if req.url.path == "/text-to-speech":
            body = json.loads(req.content)
            assert len(body["text"]) <= 2500 and body["model"] == "bulbul:v4-flash"
            return httpx.Response(200, json={"request_id": "r2", "audios": [base64.b64encode(WAV).decode()]})
        return httpx.Response(404)

    monkeypatch.setattr(speech, "_client", lambda: httpx.Client(base_url=speech.BASE, transport=httpx.MockTransport(handler)))
    return seen


def voice(c, sid, ms=4000):
    return c.post(f"/api/sessions/{sid}/voice", data={"lang": "auto", "duration_ms": str(ms)},
                  files={"audio": ("speech.webm", b"\x1aE\xdf\xa3fakewebm", "audio/webm")})


def test_status_reports_sarvam_when_key_set(fake):
    assert TestClient(app).get("/api/speech/status").json()["stt"] == "sarvam"


def test_status_falls_back_without_key(monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    s = TestClient(app).get("/api/speech/status").json()
    assert s["stt"] == "browser" and s["tts"] == "browser"


def test_voice_turn_runs_pipeline_and_records_cost(fake):
    c = TestClient(app)
    sid = c.post("/api/sessions").json()["id"]
    fake["transcript"] = "Main tiffin service chalati hoon, turnover 20 lakh hai."
    r = voice(c, sid, ms=6000)
    assert r.status_code == 200, r.text
    v = r.json()
    assert v["pathway"] == "registration"
    req = fake["requests"][0]
    body = req.content.decode("latin-1")
    for field in ('name="model"', "saaras:v4", 'name="mode"', "translit", 'name="language_code"', "unknown",
                  'name="keyterms"', 'name="file"'):
        assert field in body
    turn = v["metrics"]["per_turn"][-1]
    assert turn["stt_engine"].startswith("sarvam") and turn["stt_ms"] is not None
    assert turn["stt_cost"] == pytest.approx(6 / 60 * 0.49, abs=1e-4)
    assert v["transcript"][-2]["stt"]["request_id"] == "r1"


def test_domain_correction_from_real_speech_triggers_readback(fake):
    c = TestClient(app)
    sid = c.post("/api/sessions").json()["id"]
    fake["transcript"] = "Production bhatija dekhta hai, woh bee com hai, food degree nahi."
    v = voice(c, sid).json()
    assert v["pending"]["kind"] == "confirm_asr"


def test_tts_returns_audio_and_records_cost(fake):
    c = TestClient(app)
    sid = c.post("/api/sessions").json()["id"]
    c.post(f"/api/sessions/{sid}/message", json={"text": "Hello ji"})
    r = c.post(f"/api/sessions/{sid}/tts", json={"text": "x" * 500, "lang": "hi-IN"})
    assert r.status_code == 200 and r.headers["content-type"] == "audio/wav" and r.content == WAV
    v = c.get(f"/api/sessions/{sid}").json()
    t = v["metrics"]["per_turn"][-1]
    assert t["tts_cost"] == pytest.approx(1.0) and t["tts_ms"] is not None
    assert v["metrics"]["e2e_n"] == 0      # typed turn: no STT, so no end-to-end figure


def test_sarvam_error_surfaces_as_502(fake):
    c = TestClient(app)
    sid = c.post("/api/sessions").json()["id"]
    fake["fail"] = 429
    r = voice(c, sid)
    assert r.status_code == 502 and "rate_limit" in r.text


def test_audio_over_30s_rejected(fake):
    c = TestClient(app)
    sid = c.post("/api/sessions").json()["id"]
    assert voice(c, sid, ms=45000).status_code == 413
    assert fake["requests"] == []
