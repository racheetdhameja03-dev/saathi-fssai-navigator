"""Owner's answer to a voice-vs-document conflict.

Rejecting the document, or being unsure, must keep the decision on hold (audit bug B01).
Only an explicit confirmation resolves it.
"""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import orchestrator
from app.main import app

DEMO = Path(__file__).resolve().parents[1] / "demo"
ITR = DEMO / "SAMPLE_ITR_acknowledgement_FICTIONAL.txt"
OPENING = "Main Jaipur mein achaar aur namkeen ki unit akeli chalati hoon. Turnover lagbhag ek crore chaalees lakh."


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(orchestrator, "DATA", tmp_path)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    return TestClient(app)


def conflicted(c):
    sid = c.post("/api/sessions").json()["id"]
    v = c.post(f"/api/sessions/{sid}/message", json={"text": OPENING}).json()
    assert v["pathway"] == "registration"
    with open(ITR, "rb") as f:
        v = c.post(f"/api/sessions/{sid}/document", data={"doc_type": "itr"},
                   files={"file": (ITR.name, f, "text/plain")}).json()
    assert v["pending"]["kind"] == "conflict"
    return sid, v


def resolve(c, sid, **body):
    r = c.post(f"/api/sessions/{sid}/resolve", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def turnover(v):
    return next(f for f in v["facts"] if f["name"] == "turnover_inr")


def test_document_period_is_read_for_the_slip(client):
    sid, v = conflicted(client)
    doc = v["documents"][-1]
    assert doc["meta"]["financial_year"] == "2025-26"
    assert doc["meta"]["assessment_year"] == "2026-27"
    assert "Annapurna Foods" in doc["meta"]["business"]


def test_reject_document_keeps_decision_on_hold(client):
    sid, _ = conflicted(client)
    v = resolve(client, sid, choice="reject_document")
    assert v["pending"]["kind"] == "conflict"
    assert v["pending"]["rejected"] is True
    assert v["pathway"] is None
    assert turnover(v)["status"] == "conflict"
    assert v["event"] is None
    audit = client.get(f"/api/sessions/{sid}/audit").json()
    assert any(a["event"] == "owner_rejected_document" for a in audit)


def test_reject_with_corrected_figure_records_it_but_stays_on_hold(client):
    sid, _ = conflicted(client)
    v = resolve(client, sid, choice="reject_document", value=14500000)
    assert v["pending"]["kind"] == "conflict"
    assert any(c["value"] == 14500000 and "owner correction" in c["source"] for c in v["pending"]["candidates"])
    assert v["pathway"] is None


def test_unsure_keeps_decision_on_hold(client):
    sid, _ = conflicted(client)
    v = resolve(client, sid, choice="unsure")
    assert v["pending"]["kind"] == "conflict"
    assert v["pathway"] is None


@pytest.mark.parametrize("text", ["ITR galat hai", "ITR wala sahi nahi hai", "the ITR is wrong", "document figure is not right"])
def test_spoken_rejection_does_not_accept_itr(client, text):
    sid, _ = conflicted(client)
    v = client.post(f"/api/sessions/{sid}/message", json={"text": text}).json()
    assert v["pending"] and v["pending"]["kind"] == "conflict"
    assert v["pathway"] is None


def test_confirm_after_rejection_changes_pathway(client):
    sid, _ = conflicted(client)
    resolve(client, sid, choice="reject_document")
    v = resolve(client, sid, choice="confirm_document")
    assert v["pending"] is None
    assert turnover(v)["status"] == "confirmed"
    assert v["pathway"] == "state_licence"
    assert v["event"]["type"] == "pathway_changed"
    assert (v["event"]["from"], v["event"]["to"]) == ("registration", "state_licence")


def test_spoken_confirmation_still_works(client):
    sid, _ = conflicted(client)
    v = client.post(f"/api/sessions/{sid}/message", json={"text": "ITR wala sahi hai, Diwali ka order bhool gayi thi"}).json()
    assert v["pending"] is None and v["pathway"] == "state_licence"


def test_resolve_without_conflict_is_rejected(client):
    sid = client.post("/api/sessions").json()["id"]
    r = client.post(f"/api/sessions/{sid}/resolve", json={"choice": "confirm_document"})
    assert r.status_code == 409


def test_unknown_choice_is_rejected(client):
    sid, _ = conflicted(client)
    r = client.post(f"/api/sessions/{sid}/resolve", json={"choice": "whatever"})
    assert r.status_code == 422


def test_hinglish_tag_na_is_not_a_rejection(client):
    sid, _ = conflicted(client)
    v = client.post(f"/api/sessions/{sid}/message", json={"text": "ITR wala sahi hai na"}).json()
    assert v["pending"] is None and v["pathway"] == "state_licence"


def test_new_document_during_hold_joins_the_conflict(client, tmp_path):
    sid, _ = conflicted(client)
    resolve(client, sid, choice="reject_document", value=14500000)
    revised = tmp_path / "revised_itr_FICTIONAL.txt"
    revised.write_text("Revised return (fictional)\nFinancial year: 2025-26\nGross receipts / turnover: Rs 1,45,20,000\n")
    with open(revised, "rb") as f:
        v = client.post(f"/api/sessions/{sid}/document", data={"doc_type": "itr"},
                        files={"file": (revised.name, f, "text/plain")}).json()
    assert v["pending"]["kind"] == "conflict"          # still the owner's call
    assert v["pathway"] is None
    assert any(c["value"] == 14520000 for c in v["pending"]["candidates"])
    v = resolve(client, sid, choice="confirm_document")  # confirms the latest document
    assert turnover(v)["status"] == "confirmed"
    assert next(f for f in v["facts"] if f["name"] == "turnover_inr")["value"].startswith("₹1.45")
    assert v["pathway"] == "registration"


def test_amounts_near_the_line_are_not_rounded_onto_it():
    assert orchestrator.inr(15040000) == "₹1.504 crore"
    assert orchestrator.inr(16240000) == "₹1.624 crore"
    assert orchestrator.inr(14000000) == "₹1.4 crore"
    assert orchestrator.inr(15000000) == "₹1.5 crore"


def test_other_document_is_received_not_verified():
    s = orchestrator.new_session()
    v = orchestrator.handle_document(s, "other", "rent agreement.pdf", "Leave and licence agreement, fictional")
    assert v["documents"][-1]["type"] == "other" and v["documents"][-1]["verified"] is False
    assert "not verified" in v["transcript"][-1]["gloss"]
