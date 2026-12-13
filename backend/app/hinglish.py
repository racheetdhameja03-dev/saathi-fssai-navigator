"""Offline Hinglish understanding: amounts in lakh/crore and keyword facts.

This is the no-API fallback extractor. It is deliberately conservative:
it only returns a fact when a clear cue is present, and never guesses.
"""
from __future__ import annotations

import re

LAKH, CRORE = 100_000, 10_000_000

NUM_WORDS = {
    "ek": 1, "one": 1, "do": 2, "two": 2, "teen": 3, "three": 3, "char": 4, "chaar": 4, "four": 4,
    "paanch": 5, "panch": 5, "five": 5, "chhe": 6, "che": 6, "six": 6, "saat": 7, "seven": 7,
    "aath": 8, "eight": 8, "nau": 9, "nine": 9, "das": 10, "ten": 10, "gyarah": 11, "gyaarah": 11,
    "barah": 12, "baarah": 12, "terah": 13, "chaudah": 14, "pandrah": 15, "solah": 16, "satrah": 17,
    "atharah": 18, "athaarah": 18, "unnis": 19, "bees": 20, "twenty": 20, "pachees": 25, "pacchis": 25,
    "tees": 30, "thirty": 30, "paintees": 35, "chalis": 40, "chaalees": 40, "chaalis": 40, "forty": 40,
    "pachaas": 50, "pachas": 50, "fifty": 50, "saath": 60, "sixty": 60, "sattar": 70, "seventy": 70,
    "assi": 80, "eighty": 80, "nabbe": 90, "ninety": 90,
}
FRACTION_WORDS = {"dedh": 1.5, "dhai": 2.5, "dhaai": 2.5}
PREFIX = {"saadhe": 0.5, "sadhe": 0.5, "saade": 0.5, "sava": 0.25, "sawa": 0.25}
UNIT = {"lakh": LAKH, "lac": LAKH, "lacs": LAKH, "lakhs": LAKH, "l": LAKH,
        "crore": CRORE, "cr": CRORE, "karod": CRORE, "karor": CRORE, "crores": CRORE}

TOKEN = re.compile(r"\d+(?:\.\d+)?|[a-z]+", re.I)


def _tokens(text: str) -> list[str]:
    return [t.lower() for t in TOKEN.findall(text.replace(",", ""))]


def parse_amounts(text: str) -> list[int]:
    """Return rupee amounts found in text, e.g. 'ek crore chaalees lakh' -> 14000000."""
    toks = _tokens(text)
    out, i, total, pending = [], 0, 0.0, None

    def flush():
        nonlocal total, pending
        if total:
            out.append(int(round(total)))
        elif pending is not None and pending >= LAKH:   # plain rupees, e.g. 16240000
            out.append(int(pending))
        total, pending = 0.0, None

    while i < len(toks):
        t = toks[i]
        val = None
        if re.fullmatch(r"\d+(?:\.\d+)?", t):
            val = float(t)
        elif t in FRACTION_WORDS:
            val = FRACTION_WORDS[t]
        elif t in PREFIX and i + 1 < len(toks) and toks[i + 1] in NUM_WORDS:
            val = NUM_WORDS[toks[i + 1]] + PREFIX[t]
            i += 1
        elif t in NUM_WORDS:
            val = NUM_WORDS[t]
            # "chaalees" after a tens word e.g. "bees paanch" is rare; keep simple
        if val is not None:
            if pending is not None:          # two numbers without a unit between
                flush()
            pending = val
        elif t in UNIT and pending is not None:
            total += pending * UNIT[t]
            pending = None
            # continue: "ek crore chaalees lakh"
            if not (i + 1 < len(toks) and (toks[i + 1] in NUM_WORDS or re.fullmatch(r"\d+(?:\.\d+)?", toks[i + 1] or ""))):
                flush()
        else:
            flush()
        i += 1
    flush()
    return out


def bare_numbers(text: str) -> list[float]:
    return [float(x) for x in re.findall(r"\d+(?:\.\d+)?", text.replace(",", ""))]


def _has(text: str, *words: str) -> bool:
    return any(re.search(rf"\b{w}\b", text) for w in words)


def extract(text: str) -> dict:
    """Keyword facts from one utterance. Returns {fact: value}."""
    t = text.lower()
    f: dict = {}
    kinds = []
    if _has(t, "achaar", "achar", "pickle", "pickles", "namkeen", "papad", "masala", "snacks", "mithai", "sweets", "bakery", "biscuit"):
        kinds.append("general_manufacturing")
    if _has(t, "catering", "caterer", "shaadi", "wedding"):
        kinds.append("caterer")
    if _has(t, "tiffin", "dabba", "dabbawala"):
        kinds.append("home_based_canteen")
    if _has(t, "atta chakki", "chakki", "dal mill", "flour mill", "mill"):
        kinds.append("grain_pulse_milling")
    if kinds:
        f["kinds_of_business"] = kinds

    if _has(t, "turnover", "sales", "bikri", "kamai", "income", "receipts"):
        amts = parse_amounts(t)
        if amts:
            f["turnover_inr"] = max(amts)

    if _has(t, "amazon", "flipkart", "meesho", "online", "website", "swiggy", "zomato", "jiomart"):
        f["sells_online"] = not _has(t, "nahi bechte", "not online", "online nahi")
    if _has(t, "paani", "pani", "water"):
        if _has(t, "nahi", "not", "no") and not _has(t, "masale", "ingredient", "daalte", "dalte", "mein jaata"):
            f["water_used_as_ingredient"] = False
        elif _has(t, "masale", "ingredient", "daalte", "dalte", "jaata", "use"):
            f["water_used_as_ingredient"] = True
    if "industrial area" in t:
        f["in_notified_industrial_area"] = not _has(t, "nahi", "not", "no")
    if _has(t, "akeli", "akela", "proprietor", "proprietorship", "khud ka", "sole"):
        f["constitution"] = "proprietorship"
    elif _has(t, "partnership", "partner"):
        f["constitution"] = "partnership"
    elif _has(t, "pvt", "private limited", "company"):
        f["constitution"] = "company"

    if _has(t, "b com", "bcom", "b.com", "ba", "12th", "baarahvi") or ("degree" in t and _has(t, "nahi", "koi nahi")):
        if not _has(t, "food technology", "food tech", "chemistry", "microbiology", "nutrition", "b.sc", "bsc"):
            f["has_qualified_technical_person"] = False
    if _has(t, "food technology", "food tech", "chemistry", "microbiology", "nutrition", "bsc", "b.sc", "hotel management") \
            and not _has(t, "nahi", "not"):
        f["has_qualified_technical_person"] = True

    if _has(t, "ashwagandha", "supplement", "nutraceutical", "protein powder", "health mix", "ayurvedic", "ayurveda"):
        f["product_category_uncertain"] = True

    m = re.search(r"(\d+|do|teen|chaar)\s+(states|rajya|state)", t)
    if m:
        n = m.group(1)
        f["states_of_operation"] = int(n) if n.isdigit() else NUM_WORDS[n]
    return f


# Domain-term post-correction for common ASR mishearings. Every correction is
# reported back to the owner for confirmation; nothing is silently rewritten.
DOMAIN_FIXES = [
    (r"\bbee com\b|\bbi com\b|\bbe com\b", "B.Com"),
    (r"\bfast act\b|\bfostac\b|\bfaast ack\b", "FoSTaC"),
    (r"\bfos cos\b|\bfoscos\b", "FoSCoS"),
    (r"\bef es es ai\b|\bf s s a i\b|\bfssai\b", "FSSAI"),
    (r"\bi t r\b|\baai tee aar\b", "ITR"),
    (r"\bn o c\b|\ben o see\b", "NOC"),
]


def normalize(text: str) -> tuple[str, list[tuple[str, str]]]:
    out, fixes = text, []
    for pat, repl in DOMAIN_FIXES:
        m = re.search(pat, out, re.I)
        if m and m.group(0) != repl:
            fixes.append((m.group(0), repl))
            out = re.sub(pat, repl, out, flags=re.I)
    return out, fixes


OUT_OF_SCOPE = {
    "gst": "GST registration", "income tax": "income tax", "udyam": "Udyam / MSME registration",
    "trademark": "trademark", "loan": "loans", "shop act": "shop and establishment licence",
    "gumasta": "shop and establishment licence", "pan card": "PAN", "fire noc": "fire NOC",
}


def out_of_scope(text: str) -> str | None:
    t = text.lower()
    for k, label in OUT_OF_SCOPE.items():
        if re.search(rf"\b{k}\b", t):
            return label
    return None


SUBMIT_VERBS = ("submit", "file kar", "apply kar", "bhej do", "bhej dijiye", "bhar do", "bhar dijiye", "jama kar", "send it", "file it", "apply for me")
SUBMIT_OBJECTS = ("foscos", "fssai", "application", "form", "aavedan", "licence", "license")


def asks_real_submission(text: str) -> bool:
    """Owner asks Saathi to send a real application. Saathi never does; it says so."""
    t = text.lower()
    return any(v in t for v in SUBMIT_VERBS) and any(o in t for o in SUBMIT_OBJECTS)


YES = ("haan", "han", "ha ", "ji", "yes", "sahi", "correct", "theek", "bilkul")
NO = ("nahi", "no", "galat", "wrong")


def is_yes(text: str) -> bool:
    t = " " + text.lower() + " "
    return any(w in t for w in YES) and not any(f" {w} " in t for w in NO)
