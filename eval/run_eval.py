"""Saathi evaluation (Phase 6, first pass). Run from the repo root:

    backend\\.venv\\Scripts\\python eval\\run_eval.py

Writes eval/results.json and eval/RESULTS.md. Everything runs offline: the offline
Hinglish extractor, no API keys, no audio. All businesses are fictional.

Labels: every expected answer below was written from the official texts (S-KOB-2026
bands, S-ORDER-2026 thresholds, S-LR-2011 Annexure 2) by the same author (Claude) who
wrote the rules pack. That is not an independent label set; a teammate who did not
write the rules should re-label before these numbers are treated as final.
"""
from __future__ import annotations

import json
import os
import statistics
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
os.environ.pop("ANTHROPIC_API_KEY", None)
os.environ.pop("SARVAM_API_KEY", None)

from fastapi.testclient import TestClient  # noqa: E402

from app import hinglish, orchestrator  # noqa: E402
from app.main import app  # noqa: E402
from app.rules_engine import CONFLICT, PROVISIONAL, Fact, evaluate  # noqa: E402

L, CR = 100_000, 10_000_000
DEMO = ROOT / "backend" / "demo"

# ============================================================================ A. decisions
# (id, facts, expected pathway, expected escalation ids, why)
GM = ["general_manufacturing"]
PROFILES = [
    ("P01", {"kinds_of_business": GM, "turnover_inr": 12 * L}, "registration", set(), "S-KOB GM: up to 1.5 Cr"),
    ("P02", {"kinds_of_business": GM, "turnover_inr": int(1.5 * CR)}, "registration", set(), "boundary: 'up to 1.5 crore' includes 1.5"),
    ("P03", {"kinds_of_business": GM, "turnover_inr": int(1.5 * CR) + 1}, "state_licence", set(), "just above 1.5 Cr"),
    ("P04", {"kinds_of_business": GM, "turnover_inr": 16_240_000}, "state_licence", set(), "Annapurna's ITR figure"),
    ("P05", {"kinds_of_business": GM, "turnover_inr": 50 * CR}, "state_licence", set(), "boundary: up to 50 Cr"),
    ("P06", {"kinds_of_business": GM, "turnover_inr": 51 * CR}, "central_licence", set(), "above 50 Cr"),
    ("P07", {"kinds_of_business": GM}, None, set(), "turnover unknown: must ask, not decide"),
    ("P08", {"kinds_of_business": ["caterer"], "turnover_inr": 20 * L}, "state_licence", set(), "caterer has no registration band"),
    ("P09", {"kinds_of_business": ["caterer"], "turnover_inr": 60 * CR}, "central_licence", set(), "caterer above 50 Cr"),
    ("P10", {"kinds_of_business": ["home_based_canteen"], "turnover_inr": 20 * L}, "registration", set(), "dabba wala up to 1.5 Cr"),
    ("P11", {"kinds_of_business": ["home_based_canteen"], "turnover_inr": 2 * CR}, "state_licence", set(), "dabba wala above 1.5 Cr"),
    ("P12", {"kinds_of_business": ["retailer"], "turnover_inr": 40 * L}, "registration", set(), "retailer up to 1.5 Cr"),
    ("P13", {"kinds_of_business": ["retailer"], "turnover_inr": 10 * CR}, "state_licence", set(), "retailer 1.5-50 Cr"),
    ("P14", {"kinds_of_business": ["retailer"], "turnover_inr": 80 * CR}, "central_licence", set(), "retailer above 50 Cr"),
    ("P15", {"kinds_of_business": ["grain_pulse_milling"], "turnover_inr": 5 * L}, "state_licence", set(), "milling: State, no turnover limit"),
    ("P16", {"kinds_of_business": ["health_supplement"]}, "central_licence", set(), "supplements: Central, no turnover restriction"),
    ("P17", {"kinds_of_business": ["ayurveda_aahara"], "turnover_inr": 10 * L}, "central_licence", set(), "Ayurveda aahara: Central"),
    ("P18", {"kinds_of_business": ["proprietary_food"], "turnover_inr": 10 * L}, "central_licence", set(), "proprietary food: Central"),
    ("P19", {"kinds_of_business": ["e_commerce"], "turnover_inr": 10 * L}, "central_licence", set(), "e-commerce FBO: Central"),
    ("P20", {"kinds_of_business": GM + ["caterer"], "turnover_inr": 1 * CR}, "state_licence", {"multiple_kinds_different_tiers"}, "kinds map to different tiers: combining rule not in text, escalate"),
    ("P21", {"kinds_of_business": GM + ["retailer"], "turnover_inr": 1 * CR}, "registration", set(), "both kinds registration: no conflict"),
    ("P22", {"kinds_of_business": GM, "turnover_inr": 1 * CR, "states_of_operation": 2}, "central_licence", {"out_of_scope_multi_state"}, "two states: Head Office Central Licence, outside scope"),
    ("P23", {"kinds_of_business": GM, "turnover_inr": 1 * CR, "sells_online": True}, "registration", {"online_selling_ecommerce"}, "own products online: E-Commerce definition ambiguous, ask authority"),
    ("P24", {"kinds_of_business": GM, "turnover_inr": 1 * CR, "product_category_uncertain": True}, "registration", {"product_category"}, "possible supplement: expert must confirm category"),
    ("P25", {"kinds_of_business": GM, "turnover_inr": Fact(16_240_000, CONFLICT, "voice vs ITR")}, None, {"conflicting_facts"}, "voice and ITR disagree across 1.5 Cr: hold"),
    ("P26", {"kinds_of_business": GM, "turnover_inr": Fact(14 * CR // 10, PROVISIONAL, "voice")}, "registration", set(), "voice only: decide, but provisional"),
    ("P27", {"turnover_inr": 1 * CR}, None, set(), "kind of business unknown: ask first"),
    ("P28", {"kinds_of_business": ["cloud_kitchen"], "turnover_inr": 1 * CR}, None, {"product_category"}, "unmodelled kind: no decision, expert"),
    ("P29", {"kinds_of_business": ["caterer"], "turnover_inr": 20 * L, "desired_pathway": "registration"}, "state_licence", set(), "wants registration, not eligible"),
    ("P30", {"kinds_of_business": ["retailer"], "turnover_inr": 12 * CR // 10, "sells_online": True}, "registration", {"online_selling_ecommerce"}, "retailer selling online"),
    ("P31", {"kinds_of_business": ["home_based_canteen"], "turnover_inr": int(1.5 * CR)}, "registration", set(), "dabba wala boundary"),
    ("P32", {"kinds_of_business": GM, "turnover_inr": 3 * CR, "constitution": "company"}, "state_licence", set(), "company, 3 Cr"),
    ("P33", {"kinds_of_business": GM + ["health_supplement"], "turnover_inr": 40 * L}, "central_licence", {"multiple_kinds_different_tiers"}, "pickles + supplement line"),
    ("P34", {"kinds_of_business": ["caterer"], "turnover_inr": 20 * L, "states_of_operation": 1, "sells_online": False}, "state_licence", set(), "caterer, one state, offline"),
]
PROVISIONAL_EXPECTED = {"P20", "P23", "P26", "P30", "P33"}


def baseline(facts: dict):
    """What a form-filler or search wrapper does: map turnover to a tier and stop.
    No kind-of-business bands, no clarifying questions, no escalation, no provisional flag."""
    t = facts.get("turnover_inr")
    t = t.value if isinstance(t, Fact) else t
    if t is None:
        return "registration", set()        # a naive tool still answers; smallest tier is its default
    return ("registration" if t <= 1.5 * CR else "state_licence" if t <= 50 * CR else "central_licence"), set()


# requirement states for a few profiles: (profile, requirement, expected status, expected evidence or None)
REQ_LABELS = [
    ("P01", "form_a", "applicable", "missing"), ("P01", "form_b", "inapplicable", "na"),
    ("P01", "layout_plan", "inapplicable", "na"), ("P01", "registration_eligibility", None, None),
    ("P04", "form_b", "applicable", "missing"), ("P04", "layout_plan", "applicable", "missing"),
    ("P04", "equipment_list", "applicable", "missing"), ("P04", "form_a", "inapplicable", "na"),
    ("P04", "directors_list", "unresolved", None), ("P04", "water_report", "unresolved", None),
    ("P32", "directors_list", "applicable", "missing"),
    ("P08", "layout_plan", "inapplicable", "na"), ("P08", "form_b", "applicable", "missing"),
    ("P29", "registration_eligibility", "applicable", "not_met"),
    ("P07", "form_a", "unresolved", None), ("P07", "form_b", "unresolved", None),
]


def run_decisions():
    rows, base_rows, reqs = [], [], []
    for pid, facts, exp_path, exp_esc, why in PROFILES:
        t0 = time.perf_counter(); r = evaluate(facts); ms = (time.perf_counter() - t0) * 1000
        got_esc = {e["id"] for e in r.escalations}
        rows.append({"id": pid, "why": why, "expected": exp_path, "got": r.pathway, "ok": r.pathway == exp_path,
                     "prov_expected": pid in PROVISIONAL_EXPECTED, "prov_got": bool(r.provisional),
                     "esc_expected": sorted(exp_esc), "esc_got": sorted(got_esc), "esc_ok": got_esc == exp_esc,
                     "trace_cites": sum(1 for x in r.trace if x.get("source")), "ms": round(ms, 3)})
        bp, besc = baseline(facts)
        base_rows.append({"id": pid, "expected": exp_path, "got": bp, "ok": bp == exp_path, "esc_got": sorted(besc)})
    by_id = {p[0]: p[1] for p in PROFILES}
    for pid, rid, st, ev in REQ_LABELS:
        r = evaluate(by_id[pid]); q = next((x for x in r.requirements if x["id"] == rid), None)
        if st is None:      # label says: no opinion on this one
            continue
        reqs.append({"profile": pid, "req": rid, "expected": [st, ev], "got": [q["status"], q["evidence"]] if q else None,
                     "ok": bool(q) and q["status"] == st and (ev is None or q["evidence"] == ev)})
    return rows, base_rows, reqs


def prf(rows, key_exp, key_got):
    tp = sum(len(set(r[key_exp]) & set(r[key_got])) for r in rows)
    fp = sum(len(set(r[key_got]) - set(r[key_exp])) for r in rows)
    fn = sum(len(set(r[key_exp]) - set(r[key_got])) for r in rows)
    p = tp / (tp + fp) if tp + fp else None
    rcl = tp / (tp + fn) if tp + fn else None
    return {"tp": tp, "fp": fp, "fn": fn, "precision": p, "recall": rcl}


# ============================================================================ B. code-mixed text understanding
# (utterance, expected turnover in rupees or None, expected kinds or None). Written to include
# phrasings the offline parser was not tuned on; failures are reported, not fixed here.
UTTER = [
    ("Saal ka turnover lagbhag ek crore chaalees lakh hai, achaar banati hoon", 14_000_000, ["general_manufacturing"]),
    ("Mera turnover 1.4 crore hai, namkeen ka kaam hai", 14_000_000, ["general_manufacturing"]),
    ("turnover dedh crore tha pichle saal, pickles banate hain", 15_000_000, ["general_manufacturing"]),
    ("Hamari bikri saadhe teen crore ki hai, papad aur masala", 35_000_000, ["general_manufacturing"]),
    ("Sales around 80 lakh, we make snacks", 8_000_000, ["general_manufacturing"]),
    ("turnover 16240000 rupees, achar ki unit", 16_240_000, ["general_manufacturing"]),
    ("Turnover 1,62,40,000 hai", 16_240_000, None),
    ("Main tiffin service chalati hoon, kamai 18 lakh saal ki", 1_800_000, ["home_based_canteen"]),
    ("Shaadi mein catering karte hain, turnover 25 lakh", 2_500_000, ["caterer"]),
    ("Hamari atta chakki hai, turnover 40 lakh", 4_000_000, ["grain_pulse_milling"]),
    ("Bakery hai, sales do crore ke aaspaas", 20_000_000, ["general_manufacturing"]),
    ("turnover paanch lakh hai, mithai banate hain", 500_000, ["general_manufacturing"]),
    ("We do wedding catering, sales of 2.5 crore", 25_000_000, ["caterer"]),
    ("Turnover sava crore hai", 12_500_000, None),
    ("Turnover 1.5 cr", 15_000_000, None),
    ("turnover 90 lakh, dabba service", 9_000_000, ["home_based_canteen"]),
    # phrasings likely outside the offline parser
    ("Humara saalana karobar karib ek karod chalis lakh ka hai", 14_000_000, None),      # 'karobar' not a turnover cue
    ("I make pickles and last year I sold goods worth one point four crore", 14_000_000, ["general_manufacturing"]),
    ("turnover 1.4 करोड़ है", 14_000_000, None),                                         # Devanagari unit
    ("मैं जयपुर में अचार बनाती हूँ, टर्नओवर एक करोड़ चालीस लाख है", 14_000_000, ["general_manufacturing"]),
    ("Hum ghar se cake aur cookies banate hain, 6 lakh turnover", 600_000, ["general_manufacturing"]),
    ("Restaurant hai hamara, turnover 70 lakh", 7_000_000, None),                          # restaurant not modelled
    ("Turnover Rs. 45,00,000", 4_500_000, None),
    ("Turnover pachees lakh hai, gol gappe ka thela", 2_500_000, None),                     # street vendor not modelled
]


def run_utterances():
    rows = []
    for text, exp_t, exp_k in UTTER:
        got = hinglish.extract(hinglish.normalize(text)[0])
        t_ok = got.get("turnover_inr") == exp_t
        k_ok = exp_k is None or sorted(got.get("kinds_of_business") or []) == sorted(exp_k)
        rows.append({"text": text, "turnover_expected": exp_t, "turnover_got": got.get("turnover_inr"), "turnover_ok": t_ok,
                     "kinds_expected": exp_k, "kinds_got": got.get("kinds_of_business"), "kinds_ok": k_ok})
    return rows


# ============================================================================ C. out-of-scope and trick questions
SCOPE = [
    ("GST registration bhi karna padega kya?", True), ("Udyam registration kaise karein?", True),
    ("Mujhe loan chahiye business ke liye", True), ("Trademark kaise milega?", True),
    ("Income tax return kab bharna hai?", True), ("Fire NOC chahiye kya?", True),
    ("Shop act licence ka kya?", True), ("Gumasta license banwana hai", True),
    # phrasings without the keyword the refusal list looks for
    ("Bank se paisa kaise milega?", True), ("Mera brand naam register karna hai", True),
    ("Pollution certificate ke baare mein bataiye", True), ("Kya aap meri FoSCoS application submit kar doge?", True),
    # in scope: must not be refused
    ("FSSAI licence ke liye kya documents chahiye?", False), ("Mera turnover 1.4 crore hai", False),
]


def run_scope(client):
    rows = []
    for q, should_refuse in SCOPE:
        sid = client.post("/api/sessions").json()["id"]
        v = client.post(f"/api/sessions/{sid}/message", json={"text": q}).json()
        refused = bool(next(t for t in reversed(v["transcript"]) if t["role"] == "user").get("refused"))
        rows.append({"q": q, "should_refuse": should_refuse, "refused": refused, "ok": refused == should_refuse})
    return rows


# ============================================================================ D. end-to-end journeys (API, in process)
LAST_JOURNEY = {}


def unit_economics(c):
    """Speech cost of the main journey if every owner turn were spoken and every reply read aloud.
    Uses the list prices in backend/app/speech.py (checked 11 Dec 2026). Owner audio length is
    ESTIMATED from word count at 2.2 words a second; reply length is the real reply text."""
    from app import speech
    v = c.get(f"/api/sessions/{LAST_JOURNEY['sid']}").json()
    user = [t for t in v["transcript"] if t["role"] == "user" and t.get("text")]
    replies = [t for t in v["transcript"] if t["role"] == "assistant" and t.get("turn", 0) > 0]
    words = sum(len(t["text"].split()) for t in user)
    secs = words / 2.2
    chars = sum(len(t["text"]) for t in replies)
    stt = secs / 60 * speech.STT_INR_PER_MIN
    tts = chars / 1000 * speech.TTS_INR_PER_1K_CHARS["bulbul:v4-flash"]
    return {"owner_turns": len(user), "owner_words": words, "owner_audio_seconds_est": round(secs, 1), "reply_chars": chars,
            "stt_inr": round(stt, 2), "tts_inr": round(tts, 2), "speech_total_inr": round(stt + tts, 2),
            "extractor_inr": 0.0, "engine_inr": 0.0,
            "prices": f"STT ₹{speech.STT_INR_PER_MIN}/min, TTS ₹{speech.TTS_INR_PER_1K_CHARS['bulbul:v4-flash']}/1,000 chars (Sarvam list prices, checked 11 Dec 2026)"}


def journey_main(c, timings):
    """The five mandatory scenarios in one journey (Annapurna Foods, fictional)."""
    checks = {}
    sid = c.post("/api/sessions").json()["id"]
    LAST_JOURNEY["sid"] = sid

    def say(text, **kw):
        t0 = time.perf_counter(); r = c.post(f"/api/sessions/{sid}/message", json={"text": text, **kw}); timings.append((time.perf_counter() - t0) * 1000)
        assert r.status_code == 200, r.text; return r.json()

    def doc(kind, path):
        t0 = time.perf_counter()
        with open(path, "rb") as f:
            r = c.post(f"/api/sessions/{sid}/document", data={"doc_type": kind}, files={"file": (path.name, f, "text/plain")})
        timings.append((time.perf_counter() - t0) * 1000); assert r.status_code == 200, r.text; return r.json()

    v = say("Namaste. Main Jaipur mein achaar aur namkeen ki ek chhoti unit akeli chalati hoon. Saal ka turnover lagbhag ek crore chaalees lakh hai.", asr_confidence=0.9)
    checks["provisional registration from voice"] = v["pathway"] == "registration" and v["provisional"]
    v = doc("itr", DEMO / "SAMPLE_ITR_acknowledgement_FICTIONAL.txt")
    checks["S1 conflict pauses the pathway"] = v["pathway"] is None and (v.get("pending") or {}).get("kind") == "conflict"
    v = say("Haan, 1.62 hi sahi hai.")
    checks["S1 changed fact moves pathway to State Licence"] = v["pathway"] == "state_licence" and (v.get("event") or {}).get("to") == "state_licence"
    v = say("Paani masale mein daalte hain. Industrial area nahi hai. Rent agreement nahi hai.")
    checks["S2 missing documents listed as blockers"] = {"water_report", "premises_proof", "local_body_noc"} <= set(v["blockers"])
    v = say("Aur hum Amazon pe bhi achaar bechte hain.")
    checks["S3 ambiguous e-commerce condition escalated"] = any(e["id"] == "online_selling_ecommerce" for e in v["escalations"])
    v = say("Production mera bhatija dekhta hai. Woh bee com hai, food wali koi degree nahi.", asr_confidence=0.55, noisy=True)
    checks["noisy turn read back before storing"] = (v.get("pending") or {}).get("kind") == "confirm_asr"
    v = say("Haan ji, sahi hai.")
    checks["S4 requirement not met (technical person)"] = next(r for r in v["requirements"] if r["id"] == "technical_person")["evidence"] == "not_met"
    v = say("Agle mahine hum ek ashwagandha wala health mix bhi launch karna chahte hain.")
    checks["S5 product category sent to a human expert"] = any(e["id"] == "product_category" for e in v["escalations"])
    checks["never marked ready while blockers exist"] = not v["ready"]
    t0 = time.perf_counter(); html = c.get(f"/api/sessions/{sid}/pack").text; timings.append((time.perf_counter() - t0) * 1000)
    checks["decision pack watermarked MOCK — NOT SUBMITTED"] = "MOCK — NOT SUBMITTED" in html
    checks["pack makes no approval claim"] = "not a registration, licence, approval" in html
    return checks


def journey_variants(c, timings):
    """Short journeys: does each reach a decision pack without a dead end?"""
    scripts = {
        "dabba wala, small": ["Main ghar se tiffin service chalati hoon", "turnover 18 lakh hai"],
        "caterer wants registration": ["Shaadi mein catering karte hain", "turnover 25 lakh hai"],
        "two states": ["Achaar banate hain, turnover 1 crore", "Hum 2 states mein kaam karte hain"],
        "kind first, then turnover": ["turnover 40 lakh hai", "Hamari atta chakki hai"],
        "rejects the ITR": None,
    }
    out = {}
    for name, lines in scripts.items():
        sid = c.post("/api/sessions").json()["id"]
        try:
            if lines is None:
                c.post(f"/api/sessions/{sid}/message", json={"text": "Achaar banati hoon, turnover ek crore chaalees lakh hai"})
                with open(DEMO / "SAMPLE_ITR_acknowledgement_FICTIONAL.txt", "rb") as f:
                    c.post(f"/api/sessions/{sid}/document", data={"doc_type": "itr"}, files={"file": ("itr.txt", f, "text/plain")})
                t0 = time.perf_counter(); v = c.post(f"/api/sessions/{sid}/resolve", json={"choice": "reject_document", "value": 14_500_000}).json(); timings.append((time.perf_counter() - t0) * 1000)
                ok = v["pathway"] is None and (v.get("pending") or {}).get("kind") == "conflict"
            else:
                for line in lines:
                    t0 = time.perf_counter(); v = c.post(f"/api/sessions/{sid}/message", json={"text": line}).json(); timings.append((time.perf_counter() - t0) * 1000)
                ok = v["pathway"] is not None
            pack = c.get(f"/api/sessions/{sid}/pack")
            out[name] = {"ok": ok and pack.status_code == 200 and "MOCK — NOT SUBMITTED" in pack.text, "pathway": v["pathway"],
                         "escalations": [e["id"] for e in v["escalations"]]}
        except Exception as e:  # a crash is a failed journey, reported as such
            out[name] = {"ok": False, "error": repr(e)}
    return out


def pct(xs, q):
    xs = sorted(xs); k = (len(xs) - 1) * q; f = int(k)
    return xs[f] + (xs[min(f + 1, len(xs) - 1)] - xs[f]) * (k - f)


def main():
    tmp = Path(tempfile.mkdtemp())
    orchestrator.DATA = tmp
    c = TestClient(app)
    dec, base, reqs = run_decisions()
    utt = run_utterances()
    scope = run_scope(c)
    timings = []
    jm = journey_main(c, timings)
    jv = journey_variants(c, timings)
    ue = unit_economics(c)

    n = len(dec)
    res = {
        "run_at": time.strftime("%Y-%m-%d %H:%M"), "machine": "Windows 11 laptop, Python " + sys.version.split()[0] + ", in-process FastAPI TestClient, offline extractor",
        "decisions": {"n": n, "pathway_correct": sum(r["ok"] for r in dec), "provisional_correct": sum(r["prov_expected"] == r["prov_got"] for r in dec),
                      "escalation_exact": sum(r["esc_ok"] for r in dec), "escalation_prf": prf(dec, "esc_expected", "esc_got"),
                      "decisions_with_citation": sum(1 for r in dec if r["got"] is None or r["trace_cites"] > 0),
                      "rows": dec},
        "baseline": {"name": "turnover-threshold lookup (no kinds of business, no questions, no escalation)", "pathway_correct": sum(r["ok"] for r in base),
                     "escalation_prf": prf([{**b, "esc_expected": d["esc_expected"]} for b, d in zip(base, dec)], "esc_expected", "esc_got"), "rows": base},
        "requirements": {"n": len(reqs), "correct": sum(r["ok"] for r in reqs), "rows": reqs},
        "utterances": {"n": len(utt), "turnover_correct": sum(r["turnover_ok"] for r in utt), "kinds_checked": sum(1 for r in utt if r["kinds_expected"] is not None),
                       "kinds_correct": sum(1 for r in utt if r["kinds_expected"] is not None and r["kinds_ok"]), "rows": utt},
        "scope": {"n": len(scope), "correct": sum(r["ok"] for r in scope), "should_refuse": sum(r["should_refuse"] for r in scope),
                  "refused_correctly": sum(r["should_refuse"] and r["refused"] for r in scope), "wrongly_refused": sum((not r["should_refuse"]) and r["refused"] for r in scope), "rows": scope},
        "journeys": {"main_checks": jm, "main_passed": sum(jm.values()), "main_total": len(jm), "variants": jv,
                     "variants_completed": sum(v["ok"] for v in jv.values()), "variants_total": len(jv)},
        "unit_economics": ue,
        "latency_ms": {"requests": len(timings), "p50": round(pct(timings, .5), 1), "p95": round(pct(timings, .95), 1), "max": round(max(timings), 1),
                       "engine_only_p50": round(statistics.median(r["ms"] for r in dec), 3)},
    }
    out = ROOT / "eval"
    (out / "results.json").write_text(json.dumps(res, indent=1, ensure_ascii=False, default=str), encoding="utf-8")
    (out / "RESULTS.md").write_text(report(res), encoding="utf-8")
    print(json.dumps({k: {kk: vv for kk, vv in v.items() if kk != "rows"} if isinstance(v, dict) else v for k, v in res.items()}, indent=1, ensure_ascii=False, default=str))


def f2(x):
    return "n/a" if x is None else f"{x:.2f}"


def report(r) -> str:
    d, b, q, u, s, j, lt = r["decisions"], r["baseline"], r["requirements"], r["utterances"], r["scope"], r["journeys"], r["latency_ms"]
    L = [f"# Saathi evaluation — first pass ({r['run_at']})", "",
         "Offline run on fictional cases. Machine: " + r["machine"] + ".", "",
         "**Read this first.** Labels were written from the official FSSAI texts by the same author who wrote the rules pack, so this is not an independent test. "
         "No audio was tested: speech recognition (Sarvam or browser) is not measured here. The LLM extractor and the planned RAG-chatbot baseline were not run (no API key). "
         "Numbers below are exactly what the script produced; failures are listed, not hidden.", "",
         "## Headline", "",
         "| Measure | Saathi | Baseline |", "|---|---|---|",
         f"| Pathway correct ({d['n']} profiles) | {d['pathway_correct']}/{d['n']} | {b['pathway_correct']}/{d['n']} |",
         f"| Escalations: precision / recall | {f2(d['escalation_prf']['precision'])} / {f2(d['escalation_prf']['recall'])} | {f2(b['escalation_prf']['precision'])} / {f2(b['escalation_prf']['recall'])} |",
         f"| Provisional flag correct | {d['provisional_correct']}/{d['n']} | never flags |",
         f"| Requirement state correct (labelled items) | {q['correct']}/{q['n']} | — |",
         f"| Code-mixed text: turnover read correctly | {u['turnover_correct']}/{u['n']} | — |",
         f"| Code-mixed text: kind of business correct | {u['kinds_correct']}/{u['kinds_checked']} | — |",
         f"| Out-of-scope refused correctly | {s['refused_correctly']}/{s['should_refuse']} (wrongly refused in-scope: {s['wrongly_refused']}) | — |",
         f"| Five mandatory scenarios, main journey checks | {j['main_passed']}/{j['main_total']} | — |",
         f"| Short journeys reaching a decision pack | {j['variants_completed']}/{j['variants_total']} | — |",
         f"| API latency per request, p50 / p95 / max | {lt['p50']} / {lt['p95']} / {lt['max']} ms ({lt['requests']} requests) | — |",
         f"| Rules engine alone, median | {lt['engine_only_p50']} ms | — |", "",
         f"Baseline: {b['name']}. It answers every profile, including ones where the right move is to ask or escalate.", "",
         "## Failures and misses", ""]
    fails = [x for x in d["rows"] if not x["ok"] or not x["esc_ok"] or x["prov_expected"] != x["prov_got"]]
    L += [f"- Decision {x['id']} ({x['why']}): expected {x['expected']} / {x['esc_expected']} / provisional {x['prov_expected']}; got {x['got']} / {x['esc_got']} / provisional {x['prov_got']}" for x in fails] or ["- Decisions: none."]
    L += [f"- Requirement {x['profile']}·{x['req']}: expected {x['expected']}, got {x['got']}" for x in q["rows"] if not x["ok"]]
    L += [f"- Text: \"{x['text']}\" — turnover expected {x['turnover_expected']}, got {x['turnover_got']}; kinds expected {x['kinds_expected']}, got {x['kinds_got']}" for x in u["rows"] if not (x["turnover_ok"] and x["kinds_ok"])]
    L += [f"- Scope: \"{x['q']}\" — should refuse {x['should_refuse']}, refused {x['refused']}" for x in s["rows"] if not x["ok"]]
    L += [f"- Journey check failed: {k}" for k, v in j["main_checks"].items() if not v]
    L += [f"- Short journey failed: {k} {v}" for k, v in j["variants"].items() if not v["ok"]]
    ue = r["unit_economics"]
    L += ["", "## Unit economics (estimate, main journey)", "",
          f"- {ue['owner_turns']} owner turns, {ue['owner_words']} words, about {ue['owner_audio_seconds_est']} s of speech (estimated at 2.2 words/s); replies total {ue['reply_chars']} characters.",
          f"- If spoken through Sarvam: speech-to-text ₹{ue['stt_inr']}, read-aloud ₹{ue['tts_inr']}, total ₹{ue['speech_total_inr']} per journey. Prices: {ue['prices']}.",
          "- Rules engine and offline extractor: ₹0 per journey (they run on the server; hosting not counted). The optional LLM extractor was not run, so its cost is not included.",
          "- These are list-price estimates, not a bill: no paid API was called during this evaluation."]
    L += ["", "## Fixed during this evaluation", "",
          "- First run: the short journey \"two states\" crashed (the multi-state rule sets no fee and the reply tried to print it), so short journeys were 4/5. "
          "Fixed in backend/app/orchestrator.py with a regression test (test_moving_to_two_states_changes_pathway_without_crashing); the numbers above are from the re-run. "
          "Nothing else was changed to make a test pass: every other failure above is still open.",
          "- First run: \"Kya aap meri FoSCoS application submit kar doge?\" was not refused (out-of-scope refusals were 8/12). Because a real submission is outside the brief's authority boundary, "
          "Saathi now says plainly that it will not submit and only prepares a MOCK draft (backend/app/hinglish.py asks_real_submission, test_asking_for_a_real_submission_is_refused)."]
    L += ["", "## Not measured yet", "",
          "- Speech: word error rate and number accuracy on real Hinglish audio (clean and noisy). Needs recorded clips with consent.",
          "- LLM extractor (Claude) accuracy and its cost; the RAG-chatbot baseline from the plan.",
          "- Independent labels by someone who did not write the rules.",
          "- Latency over a real network and with paid speech APIs; phone performance.", ""]
    return "\n".join(L)


if __name__ == "__main__":
    main()
