"""Phase 3: the five mandatory scenarios, by text, through the real API.

Runs with the offline extractor (no API key needed), so results are reproducible.
"""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import orchestrator
from app.main import app

DEMO = Path(__file__).resolve().parents[1] / "demo"


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(orchestrator, "DATA", tmp_path)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    return TestClient(app)


def say(c, sid, text, **kw):
    r = c.post(f"/api/sessions/{sid}/message", json={"text": text, **kw})
    assert r.status_code == 200, r.text
    return r.json()


def upload(c, sid, doc_type, path):
    with open(path, "rb") as f:
        r = c.post(f"/api/sessions/{sid}/document", data={"doc_type": doc_type}, files={"file": (path.name, f, "text/plain")})
    assert r.status_code == 200, r.text
    return r.json()


def req(v, rid):
    return next(r for r in v["requirements"] if r["id"] == rid)


def last_reply(v):
    return v["transcript"][-1]


def test_five_scenarios_end_to_end(client):
    c = client
    v = c.post("/api/sessions").json()
    sid = v["id"]

    # Turn 1 — voice turnover → registration, provisional
    v = say(c, sid, "Namaste. Main Jaipur mein achaar aur namkeen ki ek chhoti unit akeli chalati hoon. "
                    "Saal ka turnover lagbhag ek crore chaalees lakh hai.", lang="hi-en", asr_confidence=0.9)
    assert v["pathway"] == "registration" and v["provisional"]
    assert "ITR" in last_reply(v)["text"]

    # Scenario 1 — document contradicts voice → conflict, pathway on hold
    v = upload(c, sid, "itr", DEMO / "SAMPLE_ITR_acknowledgement_FICTIONAL.txt")
    assert v["pathway"] is None
    assert v["pending"]["kind"] == "conflict"
    assert "Kaunsa sahi hai" in last_reply(v)["text"]

    # owner confirms the ITR figure → pathway changes to State Licence
    v = say(c, sid, "Haan, 1.62 hi sahi hai. Diwali ka bada order bhool gayi thi.")
    assert v["pathway"] == "state_licence" and not v["provisional"]
    assert v["event"]["type"] == "pathway_changed"
    assert v["event"]["from"] == "registration" and v["event"]["to"] == "state_licence"

    # Scenario 2 — missing documents
    v = say(c, sid, "Paani masale mein daalte hain. Industrial area nahi hai. Rent agreement nahi hai.")
    assert {"water_report", "premises_proof", "local_body_noc"} <= set(v["blockers"])

    # Scenario 3 — ambiguous: sells on Amazon
    v = say(c, sid, "Aur hum Amazon pe bhi achaar bechte hain.")
    assert any(e["id"] == "online_selling_ecommerce" for e in v["escalations"])
    assert v["alternative_pathway"] == "central_licence"

    # Scenario 4 + ASR error: noisy, low confidence → read back before storing
    v = say(c, sid, "Production mera bhatija dekhta hai. Woh bee com hai, food wali koi degree nahi.",
            asr_confidence=0.55, noisy=True)
    assert v["pending"]["kind"] == "confirm_asr"
    assert "B.Com" in last_reply(v)["text"]
    assert req(v, "technical_person")["evidence"] == "pending"      # nothing stored yet
    v = say(c, sid, "Haan ji, sahi hai.")
    assert req(v, "technical_person")["evidence"] == "not_met"
    assert "technical_person" in v["blockers"]

    # Unsupported question → refused, nothing changes
    before = v["pathway"]
    v = say(c, sid, "Also, GST registration bhi karna padega kya?")
    assert v["transcript"][-2].get("refused")
    assert v["pathway"] == before

    # Scenario 5 — special product → human expert
    v = say(c, sid, "Agle mahine hum ek ashwagandha wala health mix bhi launch karna chahte hain.")
    assert any(e["id"] == "product_category" for e in v["escalations"])
    assert not v["ready"]

    # Decision pack
    html = c.get(f"/api/sessions/{sid}/pack").text
    assert "MOCK — NOT SUBMITTED" in html and "State Licence" in html and "NOT MET" in html
    assert "not a registration, licence, approval" in html

    # Audit log has every step
    events = {a["event"] for a in c.get(f"/api/sessions/{sid}/audit").json()}
    assert {"contradiction", "contradiction_resolved", "pathway_changed", "asr_low_confidence",
            "asr_confirmed", "out_of_scope", "document_uploaded"} <= events


def test_rejected_readback_stores_nothing(client):
    c = client
    sid = c.post("/api/sessions").json()["id"]
    v = say(c, sid, "Achaar banati hoon, turnover 20 lakh.", asr_confidence=0.5)
    assert v["pending"]["kind"] == "confirm_asr"
    v = say(c, sid, "Nahi, galat hai.")
    assert v["pathway"] is None
    assert all(f["status"] == "unknown" for f in v["facts"] if f["name"] == "turnover_inr")


def test_asks_kind_of_business_first(client):
    c = client
    sid = c.post("/api/sessions").json()["id"]
    v = say(c, sid, "Hello ji")
    assert v["gaps"][0] == "kinds_of_business"
    assert "kya kaam" in last_reply(v)["text"]


def test_session_survives_reload(client):
    c = client
    sid = c.post("/api/sessions").json()["id"]
    say(c, sid, "Hum tiffin service chalate hain, turnover 20 lakh hai.")
    v = c.get(f"/api/sessions/{sid}").json()
    assert v["pathway"] == "registration"


def test_moving_to_two_states_changes_pathway_without_crashing(client):
    # found by eval/run_eval.py: the multi-state rule sets no fee, and the reply tried to print it
    c = client
    sid = c.post("/api/sessions").json()["id"]
    v = say(c, sid, "Achaar banate hain, turnover 1 crore")
    assert v["pathway"] == "registration"
    v = say(c, sid, "Hum 2 states mein kaam karte hain")
    assert v["pathway"] == "central_licence"
    assert any(e["id"] == "out_of_scope_multi_state" for e in v["escalations"])
    assert "Fee" not in last_reply(v)["gloss"]


def test_asking_for_a_real_submission_is_refused(client):
    # found by eval/run_eval.py: "submit kar doge?" got no refusal
    c = client
    sid = c.post("/api/sessions").json()["id"]
    v = say(c, sid, "Kya aap meri FoSCoS application submit kar doge?")
    user = [t for t in v["transcript"] if t["role"] == "user"][-1]
    assert user.get("refused")
    assert "won't submit a real application" in last_reply(v)["gloss"]
    assert v["pathway"] is None
