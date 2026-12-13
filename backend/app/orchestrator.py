"""Conversation orchestrator: session state, fact store with provenance, replies.

Flow per owner turn:
  normalize ASR text → scope check → extract candidate facts →
  (low ASR confidence? ask to confirm before storing) →
  merge into fact store (detect contradictions) → rules engine →
  compose reply from the engine's output (templates; no free-form claims) →
  audit log + metrics.
"""
from __future__ import annotations

import json
import re
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

from . import extractor, hinglish
from .rules_engine import CONFLICT, CONFIRMED, PROVISIONAL, Fact, evaluate, load_pack

DATA = Path(__file__).resolve().parent.parent / "data" / "sessions"
PACK = load_pack("fssai")
ASR_CONFIRM_BELOW = 0.70
TURNOVER_TOLERANCE = 0.02     # voice vs document within 2% counts as agreeing

PATHWAY_HI = {"registration": "Registration (Form A)", "state_licence": "State Licence (Form B)",
              "central_licence": "Central Licence (Form B)"}
PATHWAY_EN = PATHWAY_HI
FEES = {"registration": 100, "state_licence": 5000, "central_licence": 7500}

FACT_LABEL = {
    "kinds_of_business": "Kind of business", "turnover_inr": "Annual turnover", "states_of_operation": "States",
    "sells_online": "Sells online", "water_used_as_ingredient": "Water used as ingredient",
    "in_notified_industrial_area": "In notified industrial area", "constitution": "Constitution",
    "has_qualified_technical_person": "Qualified technical person", "product_category_uncertain": "Special product flagged",
}
ASK_EN = {
    "kinds_of_business": "What does your business do — make food, catering, a shop, tiffin service?",
    "turnover_inr": "What was last year's total food-business turnover?",
    "constitution": "Is the business in your name alone, a partnership, or a company?",
    "water_used_as_ingredient": "Does water go into the food as an ingredient?",
    "in_notified_industrial_area": "Is your unit in a notified industrial area?",
    "sells_online": "Do you also sell online — your own website or a platform like Amazon?",
    "has_qualified_technical_person": "Does the person supervising production have a food-technology or science degree or diploma?",
    "states_of_operation": "How many states do you operate in?",
}
ASK_ORDER = ["kinds_of_business", "turnover_inr", "constitution", "water_used_as_ingredient",
             "in_notified_industrial_area", "sells_online", "has_qualified_technical_person"]

SHORT = {  # spoken names (Hinglish, English)
    "form_b": ("Form B", "Form B"), "form_a": ("Form A", "Form A"), "layout_plan": ("layout plan", "layout plan"),
    "equipment_list": ("machinery list", "machinery list"), "photo_id_lic": ("photo ID", "photo ID"),
    "photo_id_reg": ("photo ID", "photo ID"), "photograph_reg": ("photo", "photograph"),
    "food_categories": ("food categories ki list", "food categories list"), "authority_letter": ("authority letter", "authority letter"),
    "water_report": ("paani ki jaanch report", "water analysis report"), "premises_proof": ("jagah ka saboot", "proof of premises"),
    "constitution_proof": ("proprietorship affidavit", "proprietorship affidavit"),
    "local_body_noc": ("municipality aur Pollution Board ki NOC", "municipal and pollution board NOC"),
    "directors_list": ("directors ki list", "directors list"),
}

DOC_TYPES = {
    "itr": "ITR acknowledgement", "photo_id": "Photo ID", "photograph": "Photograph", "premises_proof": "Proof of premises",
    "water_report": "Water analysis report", "layout_plan": "Layout plan", "equipment_list": "Equipment list",
    "food_categories": "Food categories list", "authority_letter": "Authority letter",
    "constitution_proof": "Proprietorship affidavit / deed", "local_body_noc": "Municipal & pollution board NOC",
    "fsms_plan": "FSMS plan", "directors_list": "List of directors",
    "other": "Other document",
}


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def inr(v: int | float | None) -> str:
    if v is None:
        return "—"
    if v >= 1e7:
        # three decimals: two would show ₹1,50,40,000 as "₹1.5 crore", hiding that it is above the line
        return f"₹{v / 1e7:.3f}".rstrip("0").rstrip(".") + " crore"
    return f"₹{v / 1e5:.2f}".rstrip("0").rstrip(".") + " lakh"


def describe(name: str, v) -> str:
    if name == "turnover_inr":
        return inr(v)
    if name == "kinds_of_business":
        return ", ".join(PACK["kinds_of_business"].get(k, {}).get("label", k) for k in v)
    if isinstance(v, bool):
        return "Yes" if v else "No"
    return str(v)


# ------------------------------------------------------------------ store
def new_session() -> dict:
    s = {"id": uuid.uuid4().hex[:10], "created": now(), "turn": 0, "facts": {}, "documents": [],
         "transcript": [], "pending": None, "pathway_history": [], "audit": [], "prev": {},
         "metrics": {"latencies_ms": [], "cost_inr": 0.0, "extractor": None}, "events": []}
    greet = ("Namaste! Main Saathi hoon. Main aapko FSSAI registration ya licence ki taiyaari mein madad karungi. "
             "Apne business ke baare mein bataiye — Hindi, English ya dono mein.")
    s["transcript"].append({"role": "assistant", "text": greet, "gloss": "Hi! I'll help you get ready for FSSAI "
                            "registration or a licence. Tell me about your business in any language.", "cites": [], "turn": 0, "ts": now()})
    _audit(s, "session_start", {})
    save(s)
    return s


def save(s: dict):
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / f"{s['id']}.json").write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf-8")


def load(sid: str) -> dict | None:
    p = DATA / f"{sid}.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


def _audit(s, event, data):
    s["audit"].append({"ts": now(), "turn": s["turn"], "event": event, **data})


# ------------------------------------------------------------------ facts
def _set_fact(s, name, value, status, source):
    f = s["facts"].get(name)
    hist = (f or {}).get("history", [])
    hist.append({"value": value, "status": status, "source": source, "turn": s["turn"]})
    s["facts"][name] = {"value": value, "status": status, "source": source, "history": hist,
                        "candidates": (f or {}).get("candidates") if status == CONFLICT else None}


def merge_facts(s, facts: dict, source: str, from_document: bool) -> list[str]:
    """Merge candidate facts. Returns list of fact names that changed."""
    changed = []
    for name, v in facts.items():
        if v is None or name not in PACK["facts"] and name != "kinds_of_business":
            continue
        cur = s["facts"].get(name)
        if name == "kinds_of_business":
            merged = sorted(set((cur or {}).get("value") or []) | set(v))
            if not cur or merged != cur["value"]:
                _set_fact(s, name, merged, CONFIRMED, source)
                changed.append(name)
            continue
        if name == "turnover_inr":
            status = CONFIRMED if from_document else PROVISIONAL
            if cur and cur["status"] == CONFLICT and s.get("pending", {}) and s["pending"].get("fact") == name:
                # new evidence while the owner is deciding: add it to the comparison, never settle it silently
                p = s["pending"]
                if not any(c["value"] == v and c["source"] == source for c in p["candidates"]):
                    p["candidates"].append({"value": v, "source": source})
                    cur["candidates"] = p["candidates"]
                    _audit(s, "conflict_new_evidence", {"fact": name, "value": v, "source": source})
                    changed.append(name)
                continue
            if cur and cur["value"] is not None and cur["status"] != CONFLICT:
                old = cur["value"]
                same = abs(old - v) <= TURNOVER_TOLERANCE * max(old, v)
                if same:
                    if from_document or cur["status"] == CONFIRMED:
                        _set_fact(s, name, v if from_document else old, CONFIRMED,
                                  source if from_document else cur["source"])
                        changed.append(name)
                    continue
                if from_document != cur["source"].startswith("document"):
                    cands = [{"value": old, "source": cur["source"]}, {"value": v, "source": source}]
                    _set_fact(s, name, old, CONFLICT, f"{cur['source']} vs {source}")
                    s["facts"][name]["candidates"] = cands
                    s["pending"] = {"kind": "conflict", "fact": name, "candidates": cands}
                    _audit(s, "contradiction", {"fact": name, "candidates": cands})
                    changed.append(name)
                    continue
            _set_fact(s, name, v, status, source)
            changed.append(name)
            continue
        if not cur or cur["value"] != v:
            _set_fact(s, name, v, CONFIRMED, source)
            changed.append(name)
    return changed


def engine_facts(s) -> dict:
    out = {}
    for name, f in s["facts"].items():
        out[name] = Fact(f["value"], f["status"], f["source"])
    out["documents"] = [d["type"] for d in s["documents"]]
    return out


# ------------------------------------------------------------------ turn handling
NEGATION = re.compile(r"\b(galat|nahi|nahin|wrong|not|incorrect|isn.t)\b")


def _resolve_conflict(s, text: str) -> str | None:
    """Read a spoken/typed answer to a conflict. Returns 'resolved', 'rejected' or None (still unclear).

    A mention of the document together with a negation ("ITR galat hai") is a rejection, never a pick.
    """
    p = s["pending"]
    cands = p["candidates"]
    t = text.lower()
    names_doc = any(k in t for k in ("itr", "document", "kagaz", "return"))
    if names_doc and NEGATION.search(t):
        return "rejected"
    pick = None
    if names_doc:
        docs = [c for c in cands if c["source"].startswith("document")]
        pick = docs[-1] if docs else None
    amounts = hinglish.parse_amounts(t)
    if not amounts:
        nums = hinglish.bare_numbers(t)
        if nums:   # "1.62 sahi hai" → compare against candidates in crore or lakh
            n = nums[0]
            guesses = [n * 1e7, n * 1e5, n]
            amounts = [min(guesses, key=lambda g: min(abs(g - c["value"]) for c in cands))]
    if amounts and pick is None:
        a = amounts[0]
        pick = min(cands, key=lambda c: abs(c["value"] - a))
        if abs(pick["value"] - a) > 0.05 * pick["value"]:
            pick = None
    if pick is None:
        return None
    _confirm_candidate(s, pick)
    return "resolved"


def _confirm_candidate(s, pick):
    p = s["pending"]
    _set_fact(s, p["fact"], pick["value"], CONFIRMED, f"{pick['source']}, owner confirmed")
    _audit(s, "contradiction_resolved", {"fact": p["fact"], "value": pick["value"], "source": pick["source"]})
    s["pending"] = None


HOLD_REPLY = {
    "reject_document": ("Theek hai, ITR ka figure maine nahi maana. ₹1.5 crore ki line Registration aur State Licence ko "
                        "alag karti hai, isliye jab tak sahi figure ka saboot (jaise revised ITR ya CA certificate) nahi milta, "
                        "pathway on hold rahega.",
                        "OK, I have not accepted the ITR figure. ₹1.5 crore separates Registration from a State Licence, so "
                        "the pathway stays on hold until the right figure has proof (such as a revised ITR or a CA certificate)."),
    "unsure": ("Koi baat nahi. Apne CA ya accountant se ITR ka gross receipts figure check kar lijiye. Tab tak pathway on hold hai.",
               "That's fine. Check the ITR gross receipts figure with your CA or accountant. The pathway stays on hold until then."),
}
RESOLVE_CHOICES = ("confirm_document", "keep_voice", "reject_document", "unsure")


def resolve(s: dict, choice: str, value: float | None = None) -> dict:
    """The owner's explicit answer to a pending conflict (button press, not parsed speech)."""
    t0 = time.perf_counter()
    p = s.get("pending")
    if not p or p["kind"] != "conflict":
        raise ValueError("no conflict to resolve")
    if choice not in RESOLVE_CHOICES:
        raise ValueError(f"unknown choice {choice!r}")
    s["turn"] += 1
    s["transcript"].append({"role": "user", "choice": choice, "value": value, "turn": s["turn"], "ts": now()})
    cands = p["candidates"]
    if choice == "confirm_document":
        _confirm_candidate(s, [c for c in cands if c["source"].startswith("document")][-1])
        return _finish(s, [], [], t0)
    if choice == "keep_voice":
        _confirm_candidate(s, next(c for c in cands if not c["source"].startswith("document")))
        return _finish(s, [], [], t0)
    if choice == "reject_document":
        p["rejected"] = True
        _audit(s, "owner_rejected_document", {"fact": p["fact"], "value": value})
        if value:
            cand = {"value": value, "source": f"owner correction · turn {s['turn']} · no document yet"}
            p["candidates"] = [c for c in cands if not c["source"].startswith("owner correction")] + [cand]
            s["facts"][p["fact"]]["candidates"] = p["candidates"]
    else:
        p["unsure"] = True
        _audit(s, "owner_unsure", {"fact": p["fact"]})
    return _finish(s, [HOLD_REPLY[choice]], ["S-ORDER-2026"], t0, ask_conflict=False)


def handle_message(s: dict, text: str, lang: str = "auto", asr_confidence: float | None = None,
                   noisy: bool = False, stt: dict | None = None) -> dict:
    """stt: metadata from a real speech-to-text call (engine, ms, cost_inr, audio_seconds), or None for typed text."""
    t0 = time.perf_counter()
    s["turn"] += 1
    norm, fixes = hinglish.normalize(text)
    s["transcript"].append({"role": "user", "text": text, "normalized": norm if fixes else None,
                            "fixes": fixes, "lang": lang, "asr_conf": asr_confidence, "noisy": noisy,
                            "stt": stt, "turn": s["turn"], "ts": now()})
    _audit(s, "user_utterance", {"text": text, "lang": lang, "asr_conf": asr_confidence, "fixes": fixes,
                                 "stt": stt})
    s["_turn"] = {"turn": s["turn"], "stt_ms": stt["ms"] if stt else None,
                  "stt_cost": stt["cost_inr"] if stt else 0.0, "stt_engine": stt["engine"] if stt else None}
    if stt:
        s["metrics"]["cost_inr"] += stt["cost_inr"]

    parts, cites = [], []
    pending = s.get("pending")

    # 1. answers to a pending confirmation
    if pending and pending["kind"] == "confirm_asr":
        if hinglish.is_yes(norm):
            merge_facts(s, pending["facts"], "voice (confirmed after read-back)", False)
            _audit(s, "asr_confirmed", {"facts": pending["facts"]})
            s["pending"] = None
            parts.append(("Dhanyavaad, note kar liya.", "Thanks, noted."))
        else:
            s["pending"] = None
            _audit(s, "asr_rejected", {})
            return _finish(s, [("Theek hai, maine woh note nahi kiya. Kripya dobara boliye.",
                                "OK, I didn't record that. Please say it again.")], [], t0)
        ex = {"facts": {}, "out_of_scope": None, "engine": "n/a", "cost_inr": 0}
    else:
        ex = extractor.extract(norm)
        s["metrics"]["extractor"] = ex["engine"]
        s["metrics"]["cost_inr"] += ex["cost_inr"]
        _audit(s, "extraction", {"engine": ex["engine"], "facts": ex["facts"], "fallback": ex.get("fallback_reason")})

    # 1b. asked to make a real submission: never, and say so plainly
    if hinglish.asks_real_submission(norm):
        _audit(s, "refused_real_submission", {"text": norm})
        s["transcript"][-1]["refused"] = True
        parts.append(("Main FoSCoS ya FSSAI par asli application submit nahi kar sakti, aur kabhi nahi karungi. "
                      "Main sirf ek MOCK draft aur taiyaari ki list bana sakti hoon. Asli aavedan aapko ya aapke "
                      "authorised vyakti ko khud FoSCoS par karna hoga.",
                      "I can't and won't submit a real application on FoSCoS or to FSSAI. I can only prepare a MOCK "
                      "draft and a readiness list. You, or a person you authorise, must file the real application on FoSCoS yourselves."))
        if not ex["facts"]:
            return _finish(s, parts + _next_question(s), [], t0)

    # 2. out of scope
    if ex.get("out_of_scope"):
        _audit(s, "out_of_scope", {"topic": ex["out_of_scope"]})
        parts.append((f"Maaf kijiye, {ex['out_of_scope']} is navigator ke scope se bahar hai. Main sirf FSSAI registration "
                      "aur licence mein madad karti hoon, aur bina official source ke jawab nahi dungi.",
                      f"Sorry, {ex['out_of_scope']} is outside this navigator's scope. I only cover FSSAI registration "
                      "and licensing, and I won't answer without an official source."))
        s["transcript"][-1]["refused"] = True
        if not ex["facts"]:
            return _finish(s, parts + _next_question(s), [], t0)

    # 3. pending contradiction
    if s.get("pending") and s["pending"]["kind"] == "conflict":
        outcome = _resolve_conflict(s, norm)
        if outcome == "rejected":
            s["pending"]["rejected"] = True
            _audit(s, "owner_rejected_document", {"fact": s["pending"]["fact"], "value": None, "said": norm})
            return _finish(s, [HOLD_REPLY["reject_document"]], ["S-ORDER-2026"], t0, ask_conflict=False)
        if outcome is None:
            c = s["pending"]["candidates"]
            return _finish(s, [(f"Maaf kijiye, samajh nahi aaya. {inr(c[0]['value'])} ({c[0]['source']}) ya "
                                f"{inr(c[1]['value'])} ({c[1]['source']}) — kaunsa sahi hai?",
                                f"Sorry, I didn't catch that. {inr(c[0]['value'])} or {inr(c[1]['value'])} — which is right?")],
                           ["S-ORDER-2026"], t0)
        ex["facts"].pop("turnover_inr", None)

    # 4. low ASR confidence: read back before storing anything
    # Sarvam gives no transcription confidence, so for real speech a domain-word correction
    # (e.g. "bee com" -> "B.Com") is what triggers the read-back.
    facts = ex["facts"]
    low = asr_confidence is not None and asr_confidence < ASR_CONFIRM_BELOW
    corrected = bool(stt and fixes)
    if facts and (low or corrected):
        s["pending"] = {"kind": "confirm_asr", "facts": facts}
        heard = "; ".join(f"{FACT_LABEL.get(k, k)}: {describe(k, v)}" for k, v in facts.items())
        fixtxt = "".join(f" Maine '{a}' ko '{b}' samjha." for a, b in fixes)
        fixen = "".join(f" I took {a!r} as {b!r}." for a, b in fixes)
        _audit(s, "asr_low_confidence" if low else "asr_domain_correction",
               {"conf": asr_confidence, "fixes": fixes, "facts": facts})
        lead_hi = "Aawaz thodi saaf nahi thi." if low else "Ek baar pakka kar loon."
        lead_en = "The audio was unclear." if low else "Let me double-check."
        return _finish(s, [(f"{lead_hi}{fixtxt} Maine yeh samjha — {heard}. Kya yeh sahi hai?",
                            f"{lead_en}{fixen} I understood — {heard}. Is that right?")], [], t0)

    merge_facts(s, facts, f"voice · turn {s['turn']}", False)
    return _finish(s, parts, cites, t0)


def handle_document(s: dict, doc_type: str, filename: str, text: str) -> dict:
    t0 = time.perf_counter()
    s["turn"] += 1
    facts = extractor.extract_document(doc_type, text)
    s["documents"].append({"type": doc_type, "name": filename, "turn": s["turn"], "extracted": facts,
                           "verified": False, "meta": document_meta(text)})
    label = DOC_TYPES.get(doc_type, doc_type)
    s["transcript"].append({"role": "user", "doc": filename, "doc_type": doc_type, "doc_label": label,
                            "extract": {k: describe(k, v) for k, v in facts.items()}, "turn": s["turn"], "ts": now()})
    _audit(s, "document_uploaded", {"type": doc_type, "name": filename, "extracted": facts})
    parts = []
    if facts:
        merge_facts(s, facts, f"document · {label}", True)
    else:
        parts.append((f"{label} mil gaya. (Abhi iski jaanch insaan karega — main content verify nahi karti.)",
                      f"Received {label}. (Content is not verified automatically; a person checks it.)"))
    return _finish(s, parts, [], t0)


def document_meta(text: str) -> dict:
    """Period and business as printed on the document, so the owner can check they match. Not verified."""
    meta = {}
    for key, pat in (("financial_year", r"financial year[:\s]*(\d{4}-\d{2})"),
                     ("assessment_year", r"assessment year[:\s]*(\d{4}-\d{2})"),
                     ("business", r"business[:\s]*([^\n]+)")):
        m = re.search(pat, text, re.I)
        if m:
            meta[key] = m.group(1).strip()
    return meta


# ------------------------------------------------------------------ replies
def _next_question(s) -> list[tuple[str, str]]:
    res = evaluate(engine_facts(s))
    ask = PACK["facts"]
    t = s["facts"].get("turnover_inr")
    # The pathway hangs on turnover, so back it with a document before anything else.
    if t and t["status"] == PROVISIONAL:
        return [("Isse pakka karne ke liye pichle saal ka ITR ya GST return upload kar dijiye.",
                 "To confirm this, please upload last year's ITR or GST return.")]
    for name in ASK_ORDER:
        if name in res.gaps:
            return [(ask[name]["ask"], ASK_EN[name])]
    return []


def _finish(s, parts, cites, t0, ask_conflict=True) -> dict:
    res = evaluate(engine_facts(s))
    prev = s.get("prev") or {}
    event = None
    pending = s.get("pending")

    if pending and pending["kind"] == "conflict" and ask_conflict and not any("kaunsa" in p[0] for p in parts):
        c = pending["candidates"]
        parts.append((f"{c[1]['source'].split('·')[-1].strip()} mein {inr(c[1]['value'])} dikh raha hai, par aapne "
                      f"{inr(c[0]['value'])} bataya tha. Kaunsa sahi hai? Jab tak yeh clear nahi hota, main pathway tay nahi karungi.",
                      f"The {c[1]['source'].split('·')[-1].strip()} shows {inr(c[1]['value'])} but you said {inr(c[0]['value'])}. "
                      "Which is right? I won't fix the pathway until it's clear."))
        cites.append("S-ORDER-2026")
    elif not pending:
        # pathway statements
        if res.pathway and res.pathway != prev.get("pathway"):
            fee = res.fee_per_year
            if prev.get("pathway"):
                event = {"type": "pathway_changed", "from": prev["pathway"], "to": res.pathway, "turn": s["turn"],
                         "reason": _pathway_reason(s, res)}
                s["events"].append(event)
                _audit(s, "pathway_changed", event)
                # no fee when the tier came from a rule without a band (e.g. multi-state, out of scope)
                fee_hi = f" Fee ₹{fee:,} saalana." if fee else ""
                fee_en = f" Fee ₹{fee:,} a year." if fee else ""
                parts.append((f"Pathway badal gaya: {PATHWAY_HI[prev['pathway']]} → {PATHWAY_HI[res.pathway]}. "
                              f"{event['reason']['hi']}{fee_hi} 1 April 2026 ke baad mila licence renew nahi karna padta.",
                              f"Pathway changed: {PATHWAY_EN[prev['pathway']]} → {PATHWAY_EN[res.pathway]}. "
                              f"{event['reason']['en']}{fee_en} Licences issued after 1 Apr 2026 need no renewal."))
                cites += ["S-ORDER-2026", "S-KOB-2026", "S-FAQ-2026"]
            else:
                state = " Yeh abhi provisional hai." if res.provisional else ""
                parts.append((f"Aapke business ke hisaab se {PATHWAY_HI[res.pathway]} lagta hai.{state}",
                              f"Based on what you've told me, {PATHWAY_EN[res.pathway]} applies.{' This is provisional.' if res.provisional else ''}"))
                cites += ["S-ORDER-2026", "S-KOB-2026"]
            s["pathway_history"].append({"turn": s["turn"], "pathway": res.pathway})
        # new blockers
        new_block = [b for b in res.blockers if b["id"] not in prev.get("blockers", [])]
        if new_block and prev.get("pathway"):
            names = "; ".join(b["name"] for b in new_block[:4])
            more = f" (+{len(new_block) - 4} aur)" if len(new_block) > 4 else ""
            notmet = [b for b in new_block if b["evidence"] == "not_met"]
            if notmet:
                parts.append((f"Yeh shart abhi poori nahi hoti: {notmet[0]['name']}. Licence ke liye yeh zaroori hai.",
                              f"This requirement is not met yet: {notmet[0]['name']}. It is required for the licence."))
                cites.append(notmet[0]["source"])
            miss = [b for b in new_block if b["evidence"] == "missing"]
            if miss:
                hi = ", ".join(SHORT.get(b["id"], (b["name"],))[0] for b in miss)
                en = ", ".join(SHORT.get(b["id"], (b["name"], b["name"]))[1] for b in miss)
                n = len(miss)
                parts.append((f"{n} document{'s' if n > 1 else ''} abhi missing: {hi}. Poori list checklist mein hai.",
                              f"{n} document{'s' if n > 1 else ''} missing: {en}. Full list in the checklist."))
                cites += sorted({b["source"] for b in miss})
        # new escalations
        for e in res.escalations:
            if e["id"] in prev.get("escalations", []) or e["id"] == "conflicting_facts":
                continue
            if e["id"] == "online_selling_ecommerce":
                parts.append(("Yahan niyam saaf nahi hain. 'E-Commerce' business ko turnover chahe jo ho, Central Licence chahiye — "
                              "par yeh clear nahi ki apna maal online bechne wali manufacturer isme aati hai ya nahi. Main isse "
                              "'unresolved' rakh rahi hoon aur Licensing Authority ke liye sawaal bana rahi hoon.",
                              "The rules aren't clear here. The E-Commerce kind of business needs a Central Licence regardless of "
                              "turnover, but it's unclear whether a manufacturer selling its own goods online is covered. Marked "
                              "unresolved; drafting a query for the Licensing Authority."))
            elif e["id"] == "product_category":
                parts.append(("Yeh product health supplement ya Ayurveda Aahara ho sakta hai — dono ke liye turnover chahe jo ho, "
                              "Central Licence chahiye. Category main tay nahi karungi; isse food-regulatory expert ko bhej diya hai. "
                              "Baaki application iske bina aage badh sakti hai.",
                              "This may be a health supplement or Ayurveda Aahara — both need a Central Licence regardless of "
                              "turnover. I won't decide the category; escalated to a food-regulatory expert. The rest of the "
                              "application can proceed without it."))
            elif e["id"] == "out_of_scope_multi_state":
                parts.append(("Do ya zyada states mein kaam karne par Head Office ka Central Licence lagta hai. Yeh is navigator "
                              "ke scope se bahar hai — isse insaan ko bhej diya hai.",
                              "Operating in two or more states needs a Head Office Central Licence. That's outside this "
                              "navigator's scope — escalated to a person."))
            elif e["id"] == "multiple_kinds_different_tiers":
                parts.append(("Aapke alag-alag kaam alag licence category mein aate hain. Maine sabse oonchi category li hai, "
                              "par yeh ek assumption hai — authority se confirm karna hoga.",
                              "Your activities fall in different categories. I've taken the highest, but that's an assumption "
                              "to confirm with the authority."))
            if e.get("source"):
                cites.append(e["source"]["id"])
        parts += _next_question(s)
        if not _next_question(s) and res.pathway and s["turn"] > 1 and not parts:
            parts.append(_summary(res))
        elif not _next_question(s) and res.pathway and any(k in (s["transcript"][-1].get("text") or "").lower()
                                                           for k in ("summary", "saar", "pack", "report")):
            parts.append(_summary(res))

    hi = " ".join(p[0] for p in parts) or "Theek hai."
    en = " ".join(p[1] for p in parts) or "OK."
    cites = sorted(set(cites))
    s["transcript"].append({"role": "assistant", "text": hi, "gloss": en, "cites": cites, "turn": s["turn"], "ts": now()})
    ms = int((time.perf_counter() - t0) * 1000)
    s["metrics"]["latencies_ms"].append(ms)
    rec = s.pop("_turn", None) or {"turn": s["turn"], "stt_ms": None, "stt_cost": 0.0, "stt_engine": None}
    rec.update({"logic_ms": ms, "tts_ms": None, "tts_cost": 0.0, "tts_engine": None})
    s["metrics"].setdefault("turns", []).append(rec)
    _audit(s, "assistant_reply", {"text": hi, "cites": cites, "pathway": res.pathway,
                                  "rules": [f"{t['rule']}: {t['result']}" for t in res.trace], "ms": ms})
    # keep the last *determined* pathway so a change across an on-hold turn is still detected
    s["prev"] = {"pathway": res.pathway or prev.get("pathway"), "blockers": [b["id"] for b in res.blockers],
                 "escalations": [e["id"] for e in res.escalations]}
    save(s)
    return view(s, res, event)


def _summary(res) -> tuple[str, str]:
    nb = len(res.blockers)
    ne = len(res.escalations)
    if res.ready:
        return ("Aapki taiyaari poori dikh rahi hai. Yeh approval nahi hai — asli application aapko khud FoSCoS par karni hogi.",
                "Everything looks ready. This is not an approval — you must file the real application yourself on FoSCoS.")
    return (f"Aapka decision pack taiyaar hai. Abhi aap apply karne ke liye ready NAHI hain: {nb} blocker aur {ne} khule mudde. "
            "Yeh koi approval nahi hai — asli application aapko khud FoSCoS par karni hogi.",
            f"Your decision pack is ready. You are NOT ready to apply: {nb} blockers and {ne} open issues. This is not an "
            "approval — you must file the real application yourself on FoSCoS.")


def _pathway_reason(s, res) -> dict:
    t = s["facts"].get("turnover_inr")
    if t and t["value"]:
        if res.pathway == "state_licence" and t["value"] > 1.5e7:
            return {"hi": f"Turnover {inr(t['value'])} hai, jo ₹1.5 crore ki registration limit se zyada hai.",
                    "en": f"Turnover is {inr(t['value'])}, above the ₹1.5 crore registration limit."}
        if res.pathway == "registration":
            return {"hi": f"Turnover {inr(t['value'])} hai, jo ₹1.5 crore tak ki limit mein hai.",
                    "en": f"Turnover is {inr(t['value'])}, within the ₹1.5 crore limit."}
    return {"hi": "Business ki jaankari badalne se category badli.", "en": "A change in business facts changed the category."}


def record_tts(s: dict, tts: dict):
    """Attach a real TTS call's latency and cost to the latest turn."""
    turns = s["metrics"].setdefault("turns", [])
    if turns:
        turns[-1].update({"tts_ms": tts["ms"], "tts_cost": tts["cost_inr"], "tts_engine": tts["engine"]})
    s["metrics"]["cost_inr"] += tts["cost_inr"]
    _audit(s, "tts", {"ms": tts["ms"], "chars": tts["chars"], "cost_inr": tts["cost_inr"], "engine": tts["engine"]})
    save(s)


def _median(xs):
    xs = sorted(x for x in xs if x is not None)
    return xs[len(xs) // 2] if xs else None


def _speech_metrics(s) -> dict:
    """Measured per-stage numbers. End-to-end only counts turns where both STT and TTS were real calls."""
    turns = s["metrics"].get("turns", [])
    e2e = [t["stt_ms"] + t["logic_ms"] + t["tts_ms"] for t in turns if t.get("stt_ms") is not None
           and t.get("tts_ms") is not None]
    return {"stt_ms": _median(t.get("stt_ms") for t in turns), "tts_ms": _median(t.get("tts_ms") for t in turns),
            "e2e_ms": _median(e2e), "e2e_n": len(e2e),
            "stt_engine": next((t["stt_engine"] for t in reversed(turns) if t.get("stt_engine")), None),
            "tts_engine": next((t["tts_engine"] for t in reversed(turns) if t.get("tts_engine")), None),
            "per_turn": turns[-12:]}


# ------------------------------------------------------------------ view for the frontend
def view(s: dict, res=None, event=None) -> dict:
    res = res or evaluate(engine_facts(s))
    lat = sorted(s["metrics"]["latencies_ms"])
    facts = []
    for name, label in FACT_LABEL.items():
        f = s["facts"].get(name)
        if name == "product_category_uncertain" and not f:
            continue
        facts.append({"name": name, "label": label,
                      "value": describe(name, f["value"]) if f and f["status"] != CONFLICT else
                      (" vs ".join(inr(c["value"]) for c in f["candidates"]) if f else None),
                      "status": f["status"] if f else "unknown", "source": f["source"] if f else None,
                      "history": len(f["history"]) if f else 0})
    return {
        "id": s["id"], "turn": s["turn"], "pending": s.get("pending"),
        "pathway": res.pathway, "provisional": res.provisional, "provisional_reasons": res.provisional_reasons,
        "alternative_pathway": res.alternative_pathway, "fee_per_year": res.fee_per_year, "per_kind": res.per_kind,
        "requirements": res.requirements, "blockers": [b["id"] for b in res.blockers], "ready": res.ready,
        "escalations": res.escalations, "gaps": res.gaps, "assumptions": res.assumptions, "trace": res.trace,
        "facts": facts, "documents": s["documents"], "transcript": s["transcript"], "event": event,
        "events": s["events"], "pathway_history": s["pathway_history"],
        "metrics": {"turns": s["turn"], "median_ms": lat[len(lat) // 2] if lat else None,
                    **_speech_metrics(s),
                    "cost_inr": round(s["metrics"]["cost_inr"], 2), "extractor": s["metrics"]["extractor"]},
        "sources": PACK["sources"],
    }
