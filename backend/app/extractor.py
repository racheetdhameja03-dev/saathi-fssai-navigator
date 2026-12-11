"""Fact extraction from one owner utterance.

Two implementations behind one function:
  * Claude (when ANTHROPIC_API_KEY is set and the `anthropic` package is installed):
    structured tool output, told to return only facts the owner actually stated.
  * Offline Hinglish parser (app.hinglish) — always available, used for tests and demos.

Either way the output is only *candidate facts*. The orchestrator decides what
gets stored, and the rules engine alone decides eligibility.
"""
from __future__ import annotations

import json
import os
import time

from . import hinglish

MODEL = os.environ.get("SAATHI_EXTRACT_MODEL", "claude-sonnet-5-5")
# USD per million tokens, checked 2026-12-11 (docs/PHASE1_PLAN.md §9)
PRICES = {"claude-sonnet-5-5": (2.0, 10.0), "claude-haiku-5-5": (0.10, 0.50)}
USD_INR = float(os.environ.get("SAATHI_USD_INR", "90"))  # assumption, not verified

KINDS = ["general_manufacturing", "grain_pulse_milling", "caterer", "home_based_canteen", "retailer",
         "health_supplement", "ayurveda_aahara", "proprietary_food", "e_commerce"]

TOOL = {
    "name": "record_facts",
    "description": "Record only the business facts the owner explicitly stated in this utterance.",
    "input_schema": {
        "type": "object",
        "properties": {
            "kinds_of_business": {"type": "array", "items": {"type": "string", "enum": KINDS}},
            "turnover_inr": {"type": "integer", "description": "Annual food-business turnover in rupees (1 lakh = 100000, 1 crore = 10000000)."},
            "states_of_operation": {"type": "integer"},
            "sells_online": {"type": "boolean"},
            "water_used_as_ingredient": {"type": "boolean"},
            "in_notified_industrial_area": {"type": "boolean"},
            "constitution": {"type": "string", "enum": ["proprietorship", "partnership", "company", "cooperative"]},
            "has_qualified_technical_person": {"type": "boolean", "description": "True only if someone supervising production has a science / food-technology / catering-technology degree or diploma."},
            "product_category_uncertain": {"type": "boolean", "description": "True if the owner mentions a health supplement, nutraceutical, Ayurvedic or similar special product."},
            "out_of_scope_topic": {"type": "string", "description": "If the owner asks about something other than FSSAI registration/licensing (e.g. GST), name it."},
        },
        "additionalProperties": False,
    },
}

SYSTEM = ("You extract facts for an FSSAI licensing assistant. The owner speaks Hindi, English or Hinglish. "
          "Record ONLY facts explicitly stated in the latest utterance. Never infer, never fill gaps, never decide "
          "eligibility. Leave a field out if it was not stated. Convert lakh/crore to rupees.")


def _claude_available() -> bool:
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return False
    try:
        import anthropic  # noqa: F401
        return True
    except ImportError:
        return False


def extract(text: str) -> dict:
    """Return {"facts": {...}, "out_of_scope": str|None, "engine": "claude"|"offline", "cost_inr": float, "ms": int}."""
    t0 = time.perf_counter()
    if _claude_available():
        try:
            import anthropic
            client = anthropic.Anthropic()
            msg = client.messages.create(
                model=MODEL, max_tokens=400, system=SYSTEM, tools=[TOOL],
                tool_choice={"type": "tool", "name": "record_facts"},
                messages=[{"role": "user", "content": text}],
            )
            block = next(b for b in msg.content if b.type == "tool_use")
            data = dict(block.input)
            oos = data.pop("out_of_scope_topic", None)
            pin, pout = PRICES.get(MODEL, (0, 0))
            cost = (msg.usage.input_tokens * pin + msg.usage.output_tokens * pout) / 1e6 * USD_INR
            return {"facts": data, "out_of_scope": oos or hinglish.out_of_scope(text), "engine": "claude",
                    "cost_inr": round(cost, 4), "ms": int((time.perf_counter() - t0) * 1000)}
        except Exception as e:  # fall back, but say so in the audit log
            fallback_reason = f"claude error: {type(e).__name__}"
    else:
        fallback_reason = None
    facts = hinglish.extract(text)
    return {"facts": facts, "out_of_scope": hinglish.out_of_scope(text), "engine": "offline",
            "fallback_reason": fallback_reason, "cost_inr": 0.0, "ms": int((time.perf_counter() - t0) * 1000)}


def extract_document(doc_type: str, text: str) -> dict:
    """Pull facts from an uploaded document's text. Only ITR turnover is read in v1."""
    facts = {}
    if doc_type == "itr":
        for line in text.splitlines():
            if any(k in line.lower() for k in ("gross receipts", "gross turnover", "total turnover", "turnover")):
                amts = hinglish.parse_amounts(line)
                if amts:
                    facts["turnover_inr"] = max(amts)
                    break
    return facts


if __name__ == "__main__":
    import sys
    print(json.dumps(extract(" ".join(sys.argv[1:])), indent=2, ensure_ascii=False))
