"""Deterministic rules engine for a journey pack.

Pure function of (rules, facts). No LLM, no I/O beyond loading YAML.
Three-valued logic: True / False / None (unknown). Unknown facts never
silently become False; they surface as gaps or "unresolved" items.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

JOURNEYS_DIR = Path(__file__).resolve().parent.parent / "journeys"

CONFIRMED = "confirmed"
PROVISIONAL = "provisional"   # e.g. stated by voice, not yet backed by a document
CONFLICT = "conflict"         # two sources disagree
UNKNOWN = "unknown"


@dataclass
class Fact:
    value: Any = None
    status: str = CONFIRMED
    source: str = ""

    @property
    def usable(self) -> bool:
        return self.value is not None and self.status in (CONFIRMED, PROVISIONAL)


def load_pack(journey: str = "fssai") -> dict:
    base = JOURNEYS_DIR / journey
    rules = yaml.safe_load((base / "rules.yaml").read_text(encoding="utf-8"))
    rules["sources"] = yaml.safe_load((base / "sources.yaml").read_text(encoding="utf-8"))
    return rules


def _as_facts(raw: dict) -> dict[str, Fact]:
    out = {}
    for k, v in raw.items():
        if isinstance(v, Fact):
            out[k] = v
        elif isinstance(v, dict) and "value" in v:
            out[k] = Fact(v.get("value"), v.get("status", CONFIRMED), v.get("source", ""))
        else:
            out[k] = Fact(v, CONFIRMED)
    return out


@dataclass
class Result:
    pathway: str | None = None
    provisional: bool = False
    provisional_reasons: list[str] = field(default_factory=list)
    alternative_pathway: str | None = None
    fee_per_year: int | None = None
    per_kind: dict[str, str | None] = field(default_factory=dict)
    requirements: list[dict] = field(default_factory=list)
    escalations: list[dict] = field(default_factory=list)
    gaps: list[str] = field(default_factory=list)
    assumptions: list[str] = field(default_factory=list)
    trace: list[dict] = field(default_factory=list)

    @property
    def blockers(self) -> list[dict]:
        return [r for r in self.requirements
                if r["status"] == "applicable" and r["evidence"] in ("missing", "not_met")]

    @property
    def ready(self) -> bool:
        return (self.pathway is not None and not self.provisional and not self.blockers
                and not any(r["status"] == "unresolved" for r in self.requirements)
                and not self.escalations)

    def to_dict(self) -> dict:
        d = self.__dict__.copy()
        d["blockers"] = [b["id"] for b in self.blockers]
        d["ready"] = self.ready
        return d


class Engine:
    def __init__(self, pack: dict):
        self.p = pack
        self.tiers: list[str] = pack["tiers"]

    # ---------------- helpers ----------------
    def _get(self, name: str):
        f = self.facts.get(name)
        if f is None or not f.usable:
            if name not in self.res.gaps:
                self.res.gaps.append(name)
            return None
        return f.value

    def _cond(self, c: dict | None) -> bool | None:
        if c is None:
            return True
        # Short-circuit left to right so facts behind a False branch are not
        # reported as gaps (we only ask what matters).
        if "all" in c:
            unknown = False
            for x in c["all"]:
                v = self._cond(x)
                if v is False:
                    return False
                unknown |= v is None
            return None if unknown else True
        if "any" in c:
            unknown = False
            for x in c["any"]:
                v = self._cond(x)
                if v is True:
                    return True
                unknown |= v is None
            return None if unknown else False
        if "not" in c:
            v = self._cond(c["not"])
            return None if v is None else not v
        if "pathway" in c:
            return None if self.res.pathway is None else self.res.pathway == c["pathway"]
        if "pathway_in" in c:
            return None if self.res.pathway is None else self.res.pathway in c["pathway_in"]
        if "kob_group" in c:
            kobs = self._get("kinds_of_business")
            if kobs is None:
                return None
            kinds = self.p["kinds_of_business"]
            return any(kinds.get(k, {}).get("group") == c["kob_group"] for k in kobs)
        if "not_kob" in c:
            kobs = self._get("kinds_of_business")
            return None if kobs is None else c["not_kob"] not in kobs
        if "fact" in c:
            v = self._get(c["fact"])
            if v is None:
                return None
            if "eq" in c:
                return v == c["eq"]
            if "gte" in c:
                return v >= c["gte"]
            if "in" in c:
                return v in c["in"]
            if "contains" in c:
                return c["contains"] in v
        raise ValueError(f"Unknown condition: {c}")

    def _log(self, rule: str, result: str, source: dict | None = None, kind: str = "fire"):
        entry = {"rule": rule, "result": result, "kind": kind}
        if source:
            entry["source"] = source["id"]
            entry["clause"] = source["clause"]
        self.res.trace.append(entry)

    def _escalate(self, key: str, detail: str = ""):
        e = self.p["escalations"][key]
        if any(x["id"] == key for x in self.res.escalations):
            return
        self.res.escalations.append({
            "id": key, "kind": e["kind"], "reason": e["reason"] + (f" {detail}" if detail else ""),
            "source": e.get("source"),
        })
        self._log(f"escalate:{key}", e["kind"], e.get("source"), kind="halt")

    def _band(self, kob_id: str, turnover):
        kob = self.p["kinds_of_business"][kob_id]
        for b in kob["bands"]:
            if b.get("any"):
                return b
            if turnover is None:
                return None
            if "up_to" in b and turnover <= b["up_to"]:
                return b
            if "above" in b and turnover > b["above"]:
                return b
        return None

    # ---------------- main ----------------
    def evaluate(self, raw_facts: dict) -> Result:
        self.facts = _as_facts(raw_facts)
        for name, spec in self.p["facts"].items():
            if "default" in spec and name not in self.facts:
                self.facts[name] = Fact(spec["default"], CONFIRMED, "default")
        self.res = Result()
        self._pathway()
        self._requirements()
        self._escalations()
        askable = {k for k, v in self.p["facts"].items() if "ask" in v}
        self.res.gaps = [g for g in self.res.gaps if g in askable]
        return self.res

    def _pathway(self):
        r = self.res
        for name, f in self.facts.items():
            if f.status == CONFLICT:
                self._escalate("conflicting_facts", f"Fact: {name} ({f.source}).")
        kobs = self._get("kinds_of_business")
        if not kobs:
            self._log("pathway", "undetermined: kind of business unknown", kind="ask")
            return
        unknown = [k for k in kobs if k not in self.p["kinds_of_business"]]
        if unknown:
            self._log("pathway", f"unknown kind(s) of business {unknown}", kind="halt")
            self.facts["product_category_uncertain"] = Fact(True, CONFIRMED, "engine: unmodelled kind")
            kobs = [k for k in kobs if k not in unknown]
            if not kobs:
                return

        needs_turnover = any(not b.get("any") for k in kobs for b in self.p["kinds_of_business"][k]["bands"])
        turnover = self._get("turnover_inr") if needs_turnover else None
        tiers, fees = {}, {}
        for k in kobs:
            band = self._band(k, turnover)
            tiers[k] = band["tier"] if band else None
            fees[k] = band["fee"] if band else None
            src = self.p["kinds_of_business"][k]["source"]
            if band:
                self._log(f"band:{k}", f"{band['tier']} (turnover {turnover})", src)
            else:
                self._log(f"band:{k}", "undetermined: turnover unknown", src, kind="ask")
        r.per_kind = tiers

        states = self.facts.get("states_of_operation")
        if states and states.usable and states.value >= 2:
            rule = self.p["pathway_rules"]["multi_state"]
            r.pathway = "central_licence"
            self._log("multi_state", "central_licence", rule["source"])
            self._escalate(rule["escalate"])
            return

        if None in tiers.values():
            return
        rank = {t: i for i, t in enumerate(self.tiers)}
        top = max(tiers.values(), key=rank.get)
        r.pathway = top
        r.fee_per_year = max(fees[k] for k in kobs if tiers[k] == top)
        if len(set(tiers.values())) > 1:
            rule = self.p["pathway_rules"]["multiple_kinds"]
            msg = "Kinds of business map to different tiers; took the highest (assumption)."
            r.assumptions.append(msg)
            r.provisional = True
            r.provisional_reasons.append(msg)
            self._log("multiple_kinds", f"highest of {sorted(set(tiers.values()))} = {top}", rule["source"], kind="assume")
            self._escalate("multiple_kinds_different_tiers")

        t = self.facts.get("turnover_inr")
        if needs_turnover and t is not None and t.status == PROVISIONAL:
            r.provisional = True
            r.provisional_reasons.append(f"Turnover only {t.source or 'stated'}, not yet backed by a document.")
        self._log("pathway", f"{top}{' (provisional)' if r.provisional else ''}")

    def _requirements(self):
        EV = self.res
        for q in self.p["requirements"]:
            a = self._cond(q.get("applies_if"))
            # Only look at the exception when the requirement could apply,
            # so we never ask about facts that don't matter.
            u = self._cond(q["unless"]) if "unless" in q and a is not False else False
            if a is False or u is True:
                status = "inapplicable"
            elif a is None:
                status = "unresolved"
            elif u is None or q.get("optional"):
                status = "conditional"
            else:
                status = "applicable"

            ev = q["evidence"]
            if status == "inapplicable":
                evidence = "na"
            elif "doc" in ev:
                docs = (self.facts.get("documents") or Fact([])).value or []
                evidence = "provided" if ev["doc"] in docs else "missing"
            elif "fact" in ev:
                v = self._get(ev["fact"])
                evidence = "pending" if v is None else ("met" if v else "not_met")
            elif "pathway_equals" in ev:
                if EV.pathway is None:
                    evidence = "pending"
                else:
                    evidence = "met" if EV.pathway == ev["pathway_equals"] else "not_met"
            else:
                evidence = "pending"
            EV.requirements.append({
                "id": q["id"], "name": q["name"], "status": status, "evidence": evidence,
                "source": q["source"]["id"], "clause": q["source"]["clause"],
            })
            if evidence == "not_met":
                self._log(f"req:{q['id']}", "NOT MET", q["source"], kind="halt")

    def _escalations(self):
        for key, e in self.p["escalations"].items():
            if "when" in e and self._cond(e["when"]) is True:
                self._escalate(key)
                if key == "online_selling_ecommerce" and self.res.pathway != "central_licence":
                    self.res.alternative_pathway = "central_licence"
                    self.res.provisional = True
                    self.res.provisional_reasons.append(
                        "If the E-Commerce kind of business applies, a Central Licence is needed.")


_PACK_CACHE: dict[str, dict] = {}


def evaluate(facts: dict, journey: str = "fssai") -> Result:
    if journey not in _PACK_CACHE:
        _PACK_CACHE[journey] = load_pack(journey)
    return Engine(_PACK_CACHE[journey]).evaluate(facts)
