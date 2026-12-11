"""Unit tests for the FSSAI rules pack. One test per rule or boundary.

Values come from:
  S-ORDER-2026 (13.03.2026)  thresholds 1.5 Cr / 50 Cr
  S-KOB-2026   (01.04.2026)  bands per kind of business
  S-LR-2011    (Version III, 04.12.2026) Annexure 2 documents, Annexure 3 conditions
"""
import pytest

from app.rules_engine import CONFLICT, PROVISIONAL, Fact, evaluate, load_pack

CR = 10_000_000          # 1 crore
LAKH = 100_000


def req(res, rid):
    return next(r for r in res.requirements if r["id"] == rid)


def esc_ids(res):
    return {e["id"] for e in res.escalations}


# ---------------- turnover thresholds (general manufacturing) ----------------
@pytest.mark.parametrize("turnover,tier", [
    (12 * LAKH, "registration"),
    (int(1.5 * CR), "registration"),          # boundary: "up to 1.5 crore"
    (int(1.5 * CR) + 1, "state_licence"),
    (50 * CR, "state_licence"),               # boundary: "up to 50 crore"
    (50 * CR + 1, "central_licence"),
])
def test_general_manufacturing_bands(turnover, tier):
    res = evaluate({"kinds_of_business": ["general_manufacturing"], "turnover_inr": turnover})
    assert res.pathway == tier
    assert not res.provisional


def test_fees_follow_band():
    assert evaluate({"kinds_of_business": ["general_manufacturing"], "turnover_inr": CR}).fee_per_year == 100
    assert evaluate({"kinds_of_business": ["general_manufacturing"], "turnover_inr": 2 * CR}).fee_per_year == 5000


# ---------------- kind-of-business specific rules ----------------
def test_caterer_has_no_registration_band():
    res = evaluate({"kinds_of_business": ["caterer"], "turnover_inr": 20 * LAKH})
    assert res.pathway == "state_licence"


def test_caterer_requesting_registration_does_not_meet_requirement():
    res = evaluate({"kinds_of_business": ["caterer"], "turnover_inr": 20 * LAKH,
                    "desired_pathway": "registration"})
    r = req(res, "registration_eligibility")
    assert r["status"] == "applicable" and r["evidence"] == "not_met"
    assert "registration_eligibility" in [b["id"] for b in res.blockers]


def test_home_based_canteen_small_is_registration():
    res = evaluate({"kinds_of_business": ["home_based_canteen"], "turnover_inr": 20 * LAKH})
    assert res.pathway == "registration"


@pytest.mark.parametrize("kob", ["health_supplement", "ayurveda_aahara", "proprietary_food", "e_commerce"])
def test_central_regardless_of_turnover(kob):
    # turnover not even needed
    res = evaluate({"kinds_of_business": [kob]})
    assert res.pathway == "central_licence"
    assert "turnover_inr" not in res.gaps


def test_milling_unit_is_state_even_when_tiny():
    res = evaluate({"kinds_of_business": ["grain_pulse_milling"], "turnover_inr": 5 * LAKH})
    assert res.pathway == "state_licence"


def test_multi_state_is_central_and_out_of_scope():
    res = evaluate({"kinds_of_business": ["general_manufacturing"], "turnover_inr": CR,
                    "states_of_operation": 2})
    assert res.pathway == "central_licence"
    assert "out_of_scope_multi_state" in esc_ids(res)


# ---------------- multiple kinds: assumption is visible ----------------
def test_multiple_kinds_takes_highest_and_flags_assumption():
    res = evaluate({"kinds_of_business": ["general_manufacturing", "caterer"], "turnover_inr": CR})
    assert res.per_kind == {"general_manufacturing": "registration", "caterer": "state_licence"}
    assert res.pathway == "state_licence"
    assert res.provisional and res.assumptions
    assert "multiple_kinds_different_tiers" in esc_ids(res)


# ---------------- missing / conflicting / provisional facts ----------------
def test_unknown_turnover_means_no_pathway_and_asks():
    res = evaluate({"kinds_of_business": ["general_manufacturing"]})
    assert res.pathway is None
    assert "turnover_inr" in res.gaps
    assert req(res, "form_b")["status"] == "unresolved"
    assert not res.ready


def test_unknown_kind_asks_kind_first():
    res = evaluate({})
    assert res.pathway is None
    assert res.gaps[0] == "kinds_of_business"


def test_conflicting_turnover_escalates_and_blocks_pathway():
    res = evaluate({"kinds_of_business": ["general_manufacturing"],
                    "turnover_inr": Fact(14 * CR // 10, CONFLICT, "voice 1.4 Cr vs ITR 1.62 Cr")})
    assert res.pathway is None
    assert "conflicting_facts" in esc_ids(res)


def test_voice_only_turnover_is_provisional():
    res = evaluate({"kinds_of_business": ["general_manufacturing"],
                    "turnover_inr": Fact(14 * CR // 10, PROVISIONAL, "stated by voice")})
    assert res.pathway == "registration" and res.provisional


# ---------------- Annexure 2 documents ----------------
BASE_LIC = {"kinds_of_business": ["general_manufacturing"], "turnover_inr": 2 * CR}


@pytest.mark.parametrize("water,status", [(True, "applicable"), (False, "inapplicable"), (None, "unresolved")])
def test_water_report_depends_on_water_as_ingredient(water, status):
    facts = dict(BASE_LIC)
    if water is not None:
        facts["water_used_as_ingredient"] = water
    assert req(evaluate(facts), "water_report")["status"] == status


@pytest.mark.parametrize("industrial,status", [(True, "inapplicable"), (False, "applicable"), (None, "conditional")])
def test_local_body_noc_exempt_in_notified_industrial_area(industrial, status):
    facts = dict(BASE_LIC)
    if industrial is not None:
        facts["in_notified_industrial_area"] = industrial
    assert req(evaluate(facts), "local_body_noc")["status"] == status


def test_directors_list_only_for_companies():
    assert req(evaluate({**BASE_LIC, "constitution": "proprietorship"}), "directors_list")["status"] == "inapplicable"
    assert req(evaluate({**BASE_LIC, "constitution": "company"}), "directors_list")["status"] == "applicable"


def test_fsms_plan_is_conditional_not_blocking():
    res = evaluate(BASE_LIC)
    assert req(res, "fsms_plan")["status"] == "conditional"
    assert "fsms_plan" not in [b["id"] for b in res.blockers]


def test_registration_needs_no_licence_documents():
    res = evaluate({"kinds_of_business": ["general_manufacturing"], "turnover_inr": CR})
    assert req(res, "form_a")["status"] == "applicable"
    assert req(res, "form_b")["status"] == "inapplicable"
    assert req(res, "premises_proof")["status"] == "inapplicable"


def test_provided_document_clears_blocker():
    res = evaluate({**BASE_LIC, "documents": ["premises_proof"]})
    assert req(res, "premises_proof")["evidence"] == "provided"


# ---------------- Annexure 3 condition 4 ----------------
def test_technical_person_not_met_blocks():
    res = evaluate({**BASE_LIC, "has_qualified_technical_person": False})
    r = req(res, "technical_person")
    assert r["evidence"] == "not_met" and r in res.blockers


def test_technical_person_not_required_for_registration():
    res = evaluate({"kinds_of_business": ["general_manufacturing"], "turnover_inr": CR,
                    "has_qualified_technical_person": False})
    assert req(res, "technical_person")["status"] == "inapplicable"


# ---------------- escalations ----------------
def test_online_selling_raises_ecommerce_question():
    res = evaluate({**BASE_LIC, "sells_online": True})
    assert "online_selling_ecommerce" in esc_ids(res)
    assert res.alternative_pathway == "central_licence" and res.provisional


def test_uncertain_product_category_goes_to_expert():
    res = evaluate({**BASE_LIC, "product_category_uncertain": True})
    assert "product_category" in esc_ids(res)


def test_unmodelled_kind_goes_to_expert():
    res = evaluate({"kinds_of_business": ["space_food"], "turnover_inr": CR})
    assert "product_category" in esc_ids(res)


# ---------------- integrity ----------------
def test_every_rule_cites_a_known_source():
    pack = load_pack()
    ids = set(pack["sources"])
    cited = [q["source"]["id"] for q in pack["requirements"]]
    cited += [k["source"]["id"] for k in pack["kinds_of_business"].values()]
    cited += [r["source"]["id"] for r in pack["pathway_rules"].values()]
    cited += [e["source"]["id"] for e in pack["escalations"].values() if "source" in e]
    assert set(cited) <= ids


def test_complete_profile_is_ready():
    docs = ["form_b", "layout_plan", "equipment_list", "photo_id", "food_categories", "authority_letter",
            "water_report", "premises_proof", "constitution_proof", "local_body_noc"]
    res = evaluate({**BASE_LIC, "constitution": "proprietorship", "water_used_as_ingredient": True,
                    "in_notified_industrial_area": False, "has_qualified_technical_person": True,
                    "sells_online": False, "is_relabeller": False, "documents": docs})
    assert res.blockers == [] and res.escalations == []
    assert res.ready, res.to_dict()


# ---------------- the demo journey, end to end ----------------
def test_demo_journey_five_scenarios():
    facts = {"kinds_of_business": ["general_manufacturing"],
             "turnover_inr": Fact(14 * CR // 10, PROVISIONAL, "voice, turn 1")}
    # Turn 1: voice says 1.4 Cr → registration, provisional
    r1 = evaluate(facts)
    assert r1.pathway == "registration" and r1.provisional

    # Scenario 1: ITR says 1.62 Cr, owner confirms → pathway changes to State Licence
    facts["turnover_inr"] = Fact(int(1.62 * CR), "confirmed", "ITR FY25-26, owner confirmed")
    r2 = evaluate(facts)
    assert r2.pathway == "state_licence" and not r2.provisional

    # Scenario 2: missing documents (water used, not in industrial area, no docs yet)
    facts.update(water_used_as_ingredient=True, in_notified_industrial_area=False,
                 constitution="proprietorship", documents=["photo_id"])
    r3 = evaluate(facts)
    missing = {b["id"] for b in r3.blockers}
    assert {"water_report", "premises_proof", "local_body_noc"} <= missing

    # Scenario 3: ambiguous — sells on a marketplace; does E-Commerce KoB apply?
    facts["sells_online"] = True
    r4 = evaluate(facts)
    assert "online_selling_ecommerce" in esc_ids(r4)

    # Scenario 4: does not meet a prescribed requirement — no qualified technical person
    facts["has_qualified_technical_person"] = False
    r5 = evaluate(facts)
    assert req(r5, "technical_person")["evidence"] == "not_met"

    # Scenario 5: ashwagandha health mix → category uncertain → human expert
    facts["product_category_uncertain"] = True
    r6 = evaluate(facts)
    assert "product_category" in esc_ids(r6)
    assert not r6.ready
