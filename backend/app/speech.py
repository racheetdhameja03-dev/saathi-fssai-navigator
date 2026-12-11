"""Sarvam speech-to-text and text-to-speech, called from the server so the key never reaches the browser.

API details from docs.sarvam.ai, read 2026-12-11:
  STT  POST https://api.sarvam.ai/speech-to-text   multipart: file, model, mode, language_code, keyterms
       sync REST takes at most 30 s of audio. Response: transcript, language_code, language_probability.
       There is NO per-word or per-utterance confidence; language_probability only comes back when
       language_code is "unknown".
  TTS  POST https://api.sarvam.ai/text-to-speech   JSON: text (<=2500 chars), language_code, model, speaker, pace
       Response: audios = [base64 wav].
Auth header for both: api-subscription-key.

Prices (docs/PHASE1_PLAN.md §9, checked 2026-12-11): STT ₹0.49/min, Bulbul v4 Flash ₹2.00 per 1,000 chars.
Cost per call is computed from these list prices, not read from a bill.
"""
from __future__ import annotations

import base64
import json
import os
import time
from pathlib import Path

import httpx

BASE = "https://api.sarvam.ai"
STT_MODEL = os.environ.get("SARVAM_STT_MODEL", "saaras:v4")
# translit = romanised output, which matches how Hinglish is typed and what the offline parser reads
STT_MODE = os.environ.get("SARVAM_STT_MODE", "translit")
TTS_MODEL = os.environ.get("SARVAM_TTS_MODEL", "bulbul:v4-flash")
TTS_SPEAKER = os.environ.get("SARVAM_TTS_SPEAKER") or None   # None = model default
STT_INR_PER_MIN = 0.49
TTS_INR_PER_1K_CHARS = {"bulbul:v4-flash": 2.00, "bulbul:v3": 3.00}
MAX_SECONDS = 30
TTS_MAX_CHARS = 2500

# Domain words the recogniser should expect (saaras:v4 only; max 50 × 64 chars).
KEYTERMS = ["FSSAI", "FoSCoS", "FoSTaC", "B.Com", "B.Sc", "ITR", "GST", "NOC", "Amazon", "Flipkart",
            "achaar", "namkeen", "ashwagandha", "Ayurveda", "tiffin", "catering", "crore", "lakh",
            "licence", "registration", "Jaipur", "food technology", "industrial area"]


def _load_dotenv():
    """Minimal .env reader (backend/.env, gitignored). Existing env vars win."""
    p = Path(__file__).resolve().parents[1] / ".env"
    if not p.exists():
        return
    for line in p.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_dotenv()


class SpeechError(Exception):
    pass


def key() -> str | None:
    return os.environ.get("SARVAM_API_KEY") or None


def available() -> bool:
    return bool(key())


def status() -> dict:
    on = available()
    return {"stt": "sarvam" if on else "browser", "tts": "sarvam" if on else "browser",
            "stt_model": STT_MODEL if on else None, "stt_mode": STT_MODE if on else None,
            "tts_model": TTS_MODEL if on else None, "max_seconds": MAX_SECONDS}


def _client() -> httpx.Client:          # patched in tests
    return httpx.Client(base_url=BASE, timeout=30)


def _err(r: httpx.Response) -> str:
    try:
        e = r.json().get("error", {})
        return f"Sarvam {r.status_code}: {e.get('code', '')} {e.get('message', '')}".strip()
    except Exception:
        return f"Sarvam {r.status_code}"


def _lang(lang: str | None) -> str:
    return lang if lang in ("hi-IN", "en-IN") else "unknown"


def transcribe(audio: bytes, filename: str, content_type: str, lang: str | None, duration_ms: int | None) -> dict:
    if not available():
        raise SpeechError("SARVAM_API_KEY not set")
    data = {"model": STT_MODEL, "language_code": _lang(lang)}
    if STT_MODEL.startswith("saaras"):
        data["mode"] = STT_MODE
    if STT_MODEL == "saaras:v4":
        data["keyterms"] = json.dumps(KEYTERMS)
    t0 = time.perf_counter()
    with _client() as c:
        r = c.post("/speech-to-text", headers={"api-subscription-key": key()}, data=data,
                   files={"file": (filename, audio, content_type or "application/octet-stream")})
    ms = int((time.perf_counter() - t0) * 1000)
    if r.status_code != 200:
        raise SpeechError(_err(r))
    j = r.json()
    secs = min(MAX_SECONDS, (duration_ms or 0) / 1000)
    return {"transcript": (j.get("transcript") or "").strip(), "language_code": j.get("language_code"),
            "language_probability": j.get("language_probability"), "request_id": j.get("request_id"),
            "ms": ms, "audio_seconds": round(secs, 1), "cost_inr": round(secs / 60 * STT_INR_PER_MIN, 4),
            "engine": f"sarvam {STT_MODEL} ({STT_MODE})"}


def synthesize(text: str, lang: str | None) -> dict:
    if not available():
        raise SpeechError("SARVAM_API_KEY not set")
    text = text[:TTS_MAX_CHARS]
    body = {"text": text, "language_code": lang if lang in ("hi-IN", "en-IN") else "hi-IN", "model": TTS_MODEL,
            "pace": 1.05}
    if TTS_SPEAKER:
        body["speaker"] = TTS_SPEAKER
    t0 = time.perf_counter()
    with _client() as c:
        r = c.post("/text-to-speech", headers={"api-subscription-key": key()}, json=body)
    ms = int((time.perf_counter() - t0) * 1000)
    if r.status_code != 200:
        raise SpeechError(_err(r))
    audios = r.json().get("audios") or []
    if not audios:
        raise SpeechError("Sarvam returned no audio")
    wav = base64.b64decode("".join(audios))
    rate = TTS_INR_PER_1K_CHARS.get(TTS_MODEL, 3.00)
    return {"audio": wav, "ms": ms, "chars": len(text), "cost_inr": round(len(text) / 1000 * rate, 4),
            "engine": f"sarvam {TTS_MODEL}"}
