"""Saathi backend — FastAPI.

Serves the frontend (../frontend) and the session API. No real submissions are
ever made; the decision pack is watermarked MOCK.
"""
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import orchestrator as orch
from . import pack, speech
from .rules_engine import evaluate, load_pack

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
app = FastAPI(title="Saathi — FSSAI readiness navigator (MOCK, no real submissions)")


class EvaluateRequest(BaseModel):
    facts: dict[str, Any]
    journey: str = "fssai"


class Message(BaseModel):
    text: str
    lang: str = "auto"
    asr_confidence: float | None = None
    noisy: bool = False


def _session(sid: str) -> dict:
    s = orch.load(sid)
    if not s:
        raise HTTPException(404, "session not found")
    return s


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/journeys/{journey}/sources")
def sources(journey: str):
    return load_pack(journey)["sources"]


@app.post("/evaluate")
def evaluate_endpoint(req: EvaluateRequest):
    return evaluate(req.facts, req.journey).to_dict()


@app.post("/api/sessions")
def create_session():
    return orch.view(orch.new_session())


@app.get("/api/sessions/{sid}")
def get_session(sid: str):
    return orch.view(_session(sid))


@app.post("/api/sessions/{sid}/message")
def message(sid: str, m: Message):
    if not m.text.strip():
        raise HTTPException(400, "empty message")
    return orch.handle_message(_session(sid), m.text.strip(), m.lang, m.asr_confidence, m.noisy)


@app.post("/api/sessions/{sid}/document")
async def document(sid: str, doc_type: str = Form(...), file: UploadFile = File(...)):
    if doc_type not in orch.DOC_TYPES:
        raise HTTPException(400, f"unknown doc_type; use one of {sorted(orch.DOC_TYPES)}")
    raw = await file.read()
    if len(raw) > 10 * 1024 * 1024:
        raise HTTPException(413, "file too large (10 MB max)")
    text = ""
    name = (file.filename or "upload").lower()
    if name.endswith(".pdf"):
        import io
        import pypdf
        try:
            text = "\n".join((p.extract_text() or "") for p in pypdf.PdfReader(io.BytesIO(raw)).pages)
        except Exception:
            text = ""
    elif name.endswith((".txt", ".md", ".csv")):
        text = raw.decode("utf-8", errors="ignore")
    return orch.handle_document(_session(sid), doc_type, file.filename or "upload", text)


class Resolve(BaseModel):
    choice: str
    value: float | None = None


@app.post("/api/sessions/{sid}/resolve")
def resolve(sid: str, r: Resolve):
    """Owner's explicit answer to a voice-vs-document conflict: confirm_document, keep_voice, reject_document, unsure."""
    if r.choice not in orch.RESOLVE_CHOICES:
        raise HTTPException(422, f"choice must be one of {orch.RESOLVE_CHOICES}")
    s = _session(sid)
    if not s.get("pending") or s["pending"]["kind"] != "conflict":
        raise HTTPException(409, "nothing to resolve")
    if r.value is not None and not (0 < r.value < 1e12):
        raise HTTPException(422, "value out of range")
    return orch.resolve(s, r.choice, r.value)


@app.get("/api/sessions/{sid}/pack", response_class=HTMLResponse)
def decision_pack(sid: str):
    return pack.render(_session(sid))


@app.get("/api/speech/status")
def speech_status():
    return speech.status()


@app.post("/api/sessions/{sid}/voice")
async def voice(sid: str, audio: UploadFile = File(...), lang: str = Form("auto"), duration_ms: int = Form(0)):
    """Owner speech → Sarvam STT → the same pipeline as a typed message."""
    s = _session(sid)
    raw = await audio.read()
    if not raw:
        raise HTTPException(400, "empty audio")
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(413, "audio too large")
    if duration_ms > speech.MAX_SECONDS * 1000 + 500:
        raise HTTPException(413, f"audio longer than {speech.MAX_SECONDS}s (Sarvam sync limit)")
    try:
        r = speech.transcribe(raw, audio.filename or "speech.webm", audio.content_type, lang, duration_ms)
    except speech.SpeechError as e:
        raise HTTPException(502, str(e))
    if not r["transcript"]:
        raise HTTPException(422, "no speech recognised")
    meta = {k: r[k] for k in ("engine", "ms", "cost_inr", "audio_seconds", "language_code", "language_probability",
                              "request_id")}
    return orch.handle_message(s, r["transcript"], r["language_code"] or lang, None, False, meta)


class TTSRequest(BaseModel):
    text: str
    lang: str = "hi-IN"


@app.post("/api/sessions/{sid}/tts")
def tts(sid: str, req: TTSRequest):
    s = _session(sid)
    if not req.text.strip():
        raise HTTPException(400, "empty text")
    try:
        r = speech.synthesize(req.text, req.lang)
    except speech.SpeechError as e:
        raise HTTPException(502, str(e))
    orch.record_tts(s, r)
    return Response(r["audio"], media_type="audio/wav",
                    headers={"X-TTS-Ms": str(r["ms"]), "X-TTS-Cost-INR": str(r["cost_inr"])})


DEMO = Path(__file__).resolve().parents[1] / "demo"


@app.get("/api/demo/{name}")
def demo_file(name: str):
    """Fictional sample documents for the demo (whitelisted names only)."""
    allowed = {p.name: p for p in DEMO.glob("SAMPLE_*_FICTIONAL.txt")}
    if name not in allowed:
        raise HTTPException(404, "unknown sample")
    return FileResponse(allowed[name], media_type="text/plain")


@app.get("/api/doc-types")
def doc_types():
    return orch.DOC_TYPES


@app.get("/api/sessions/{sid}/audit")
def audit(sid: str):
    return JSONResponse(_session(sid)["audit"])


if FRONTEND.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND / "assets"), name="assets")

    @app.get("/")
    def cover():
        return FileResponse(FRONTEND / "cover.html")

    @app.get("/app")
    def workspace():
        """Case Notes: welcome, then documents / conversation / readiness."""
        return FileResponse(FRONTEND / "casenotes.html", headers={"Cache-Control": "no-cache"})

    @app.get("/classic")
    def classic_workspace():
        """The earlier dark workspace, kept reachable while Case Notes is under review."""
        return FileResponse(FRONTEND / "index.html")

    @app.get("/preview")
    def motion_preview():
        """Red-handset motion preview (four states). Separate from /app while under review."""
        return FileResponse(FRONTEND / "preview.html", headers={"Cache-Control": "no-cache"})
