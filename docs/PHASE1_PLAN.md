# EY Techathon 7.0 · PS3 — Phase 1 Plan
**Product:** Saathi, a voice-first FSSAI readiness navigator for a fictional Indian MSME
**Status:** Draft for team approval · 11 Dec 2026
**Journey (decided):** FSSAI food business registration / licensing — illustrative sandbox until organizers release a prescribed journey

> Anything marked **[verify]** is from memory and must be checked against official FSSAI text (with publication date and version) before it goes into the rules engine or the pitch.

---

## 0. Corrections after checking official sources (11 Dec 2026, Phase 2)

Several facts in the first draft of this plan, and in the UI mock, were wrong or out of date:

| Draft said | Official text says | Source |
|---|---|---|
| Registration ≤ ₹12 lakh; State ₹12 lakh–₹20 crore; Central > ₹20 crore | **Registration ≤ ₹1.5 crore; State > ₹1.5 crore–₹50 crore; Central > ₹50 crore**, effective 01.04.2026 | FSSAI Order 13.03.2026 (S-ORDER-2026) |
| Licensed FBOs need a FoSTaC-trained Food Safety Supervisor | Not found in the compiled regulations. What is there: licence **condition 4** — employ at least one technical person with a qualifying science / food-technology degree or diploma to supervise production | L&R Regs 2011, Version III (04.12.2026), Annexure 3 |
| Caterers follow the general turnover bands | **Caterers have no registration band**: State Licence up to ₹50 crore | Kind-of-business chart, updated 01.04.2026 |
| Health supplements: "maybe central" | **Central Licence, no turnover threshold** (also proprietary food, Ayurveda Aahara, e-commerce, importers) | Kind-of-business chart |
| — (new) | Licences and registrations now have **perpetual validity**; renewals no longer needed | FAQs 27.03.2026 |

**Demo scenarios redesigned to match** (fictional small unit in Jaipur, pickles and namkeen, proprietorship):
1. **Changed fact → pathway:** owner says ₹1.4 crore (registration); ITR shows ₹1.62 crore, owner confirms → State Licence.
2. **Missing documents:** water analysis report, proof of premises, municipal / pollution-board NOC (Annexure 2 items 8, 9, 18).
3. **Ambiguous condition:** she sells on a marketplace. The E-Commerce kind of business needs a Central Licence regardless of turnover, but its definition doesn't say whether a seller of its own products falls under it → unresolved, query to the Licensing Authority.
4. **Requirement not met:** nobody on staff has a qualifying degree or diploma for licence condition 4. (Also covered by tests: a caterer asking for registration does not qualify.)
5. **Human escalation:** a planned ashwagandha health mix may be a health supplement or Ayurveda Aahara → Central Licence, product category for a qualified expert to decide.

All five run as one test (`test_demo_journey_five_scenarios`).

## 1. What the official brief actually requires

Source: `EY_Techathon_7.0_Problem_Statement_3.pdf` (4 pages). Nothing else was supplied.

### Must do (from "What the solution must do")
| # | Requirement | Where it lives in our design |
|---|---|---|
| M1 | Interpret Indian-language / code-mixed speech and documents | STT layer + document extraction |
| M2 | Understand the MSME's requirement | Intake state + fact store |
| M3 | Determine the pathway using official material | Rules engine (deterministic) |
| M4 | Ask for missing facts | Gap detector → clarification questions |
| M5 | Identify ambiguous, conflicting, incomplete info | Contradiction detector + "unresolved" rules |
| M6 | Explain requirements in simple language | LLM explainer, constrained to rule output |
| M7 | Business-specific document checklist | Rules engine output |
| M8 | Identify missing documents / prerequisites | Evidence tracker |
| M9 | Classify applicable / conditional / inapplicable / unresolved | Rules engine output (4 states, fixed) |
| M10 | Draft mock submission or escalation from verified info only | Form B / Form A draft generator, escalation note |
| M11 | Escalate unclear eligibility, conflicts, matters needing official clarification | Escalation triggers (enumerated, not LLM-decided) |

### Must produce
1. Structured regulatory-readiness decision pack
2. Draft mock submission or escalation
3. Live or recorded end-to-end demo containing all five scenarios

### Disqualifiers — and how we stay clear
| Disqualifier | Our guard |
|---|---|
| Generic business assistant / MSME chatbot | One journey only; out-of-scope questions refused and logged |
| Sales / order bot | N/A |
| Website search wrapper | Output is a determination + checklist + draft, not links |
| Broad multi-process navigator | FSSAI only; GST, Udyam etc. refused |
| Generic advice without a pathway | Every session ends in a determined (or explicitly unresolved) pathway |
| Real submissions / claims approval | No network path to FoSCoS; every output watermarked "MOCK"; disclaimer on every page |

### Not supplied by organizers (do not invent)
- **The "organizer-provided business profile"** — the brief references one; the zip does not contain it.
- **The "prescribed" journey** — the brief says "one prescribed … journey"; none is named.
- Submission format, demo length, deadlines, judging logistics.
- What "track-specific measures" refine the common criteria.

**Implication:** we build the engine so the journey is a swappable data pack (rules + sources + form template + question bank). If organizers prescribe a different journey, we swap the pack, not the code. Keep FSSAI-specific work to roughly a quarter of total effort.

---

## 2. Scope of the FSSAI journey

**In scope:** a *new* application by a small food business deciding between
- Basic Registration (Form A) — petty FBO, turnover ≤ ₹12 lakh **[verify]**
- State Licence (Form B) — turnover ₹12 lakh – ₹20 crore **[verify]**
- Central Licence — only detected as a boundary (turnover > ₹20 crore or Schedule 1 categories) → escalate, not fully modelled

Kinds of business modelled: home/small-unit **manufacturer**, **caterer**, **retailer**. Fixed state: Rajasthan (one State Licensing Authority).

**Out of scope (refuse or escalate):** renewals, modifications, import/export, health supplements & nutraceuticals, capacity-based categories (dairy, meat, oils) beyond flagging, any non-FSSAI registration.

Why this is enough depth: the interesting logic isn't the turnover threshold — it's *kind of business × turnover basis × documents × prerequisites (Food Safety Supervisor, water report)*, plus contradictions between voice and documents. That is where judges will probe.

---

## 3. Declared speech condition (20% of score)

The criterion says the solution handles "the **declared** … condition". We must declare it explicitly in the README and pitch:

> **Declared condition:** Hindi–English code-mixed speech (Hinglish, Devanagari and romanised) from small-business owners with North Indian accents, including moderate background noise (kitchen / shop), and domain terms (FSSAI, FoSTaC, NOC, ITR, turnover in lakh).

Pure Hindi and Indian English are supported; other Indian languages are **not** claimed. Narrow and proven beats broad and unproven.

Specific speech features to build:
- Number normalisation: "saade gyaarah lakh", "11.5 L", "gyarah lakh pachaas hazaar" → 11.5 (lakh)
- Domain vocabulary biasing / post-correction: FoSTaC, FSSAI, FoSCoS, NOC, Form B
- Confidence-gated confirmation: low-confidence numbers or terms are read back before they enter the fact store
- Noise: client-side VAD + "please repeat" on low SNR, never silently guessing

---

## 4. Technical approaches compared

| Approach | How it works | Strength | Fatal weakness for PS3 |
|---|---|---|---|
| **A. LLM agent + RAG** | LLM reads retrieved regs and decides pathway | Fast to build, handles odd inputs | Conclusions are non-deterministic and can be fabricated; fails "keep rules separate"; hard to test |
| **B. Rules engine + LLM at the edges (recommended)** | LLM extracts facts and writes explanations; a deterministic engine decides pathway, classifications, escalations | Auditable, testable, citations exact, safe failure is designed in | More upfront modelling; LLM extraction still needs validation |
| **C. Fully scripted flow** | Decision tree, fixed questions | Very reliable | Fails on unseen scenarios and natural speech; looks like a form wizard |

**Recommendation: B.** The LLM never decides eligibility. It does four things only: (1) turn speech/docs into candidate facts with confidence, (2) pick the next clarification question from the engine's list of gaps, (3) explain engine output in simple Hinglish, (4) classify a question as in-scope or out-of-scope. Citations come from the rule that fired, not from retrieval — so they cannot be wrong unless the rule is.

RAG is still used, but narrowly: for answering "why?" follow-ups grounded in clause text, and for detecting that a question has no supporting source (→ refuse).

---

## 5. Architecture

```
 ┌──────────── Browser (PWA) ────────────┐
 │ Mic + VAD · live transcript · upload  │
 │ Owner view (voice)  │ Evidence view   │
 └───────────────┬───────────────────────┘
                 │ WebSocket / HTTPS
 ┌───────────────▼────────────────────────────────────────────┐
 │ Orchestrator (explicit state machine, FastAPI)             │
 │  states: INTAKE → FACTS → PATHWAY → REQUIREMENTS →         │
 │          EXCEPTIONS → PACK                                 │
 │                                                            │
 │  ┌─────────┐  ┌───────────┐  ┌──────────────────────────┐  │
 │  │ STT/TTS │  │ Doc       │  │ Fact store (provenance:   │  │
 │  │ adapter │  │ extractor │→ │ voice / doc / confirmed,  │  │
 │  └─────────┘  └───────────┘  │ confidence, turn id)      │  │
 │        │            │        └────────────┬─────────────┘  │
 │        ▼            ▼                     ▼                │
 │  ┌────────────────────────┐   ┌──────────────────────────┐ │
 │  │ LLM layer              │   │ Validation               │ │
 │  │ - fact extraction      │   │ - contradiction detector │ │
 │  │ - question phrasing    │   │ - format checks (PAN,    │ │
 │  │ - explanation          │   │   dates, totals)         │ │
 │  │ - scope classifier     │   └────────────┬─────────────┘ │
 │  └──────────┬─────────────┘                ▼               │
 │             │                 ┌──────────────────────────┐ │
 │             │  explains only  │ RULES ENGINE (pure fn)   │ │
 │             └────────────────▶│ rules.yaml → pathway,    │ │
 │                               │ 4-state checklist, gaps, │ │
 │  ┌──────────────────────┐     │ escalations, citations   │ │
 │  │ Source store (RAG)   │◀────┤ (clause ids)             │ │
 │  │ official PDFs, clause│     └────────────┬─────────────┘ │
 │  │ chunks, version, date│                  ▼               │
 │  └──────────────────────┘     ┌──────────────────────────┐ │
 │                               │ Pack generator (HTML→PDF)│ │
 │  Audit log (append-only) · latency & cost meter per turn │ │
 └────────────────────────────────────────────────────────────┘
```

Key properties judges will ask about:
- **Rules are data.** `rules/fssai/*.yaml`, each rule has id, condition, outcome, citation clause id, source version. Unit test per rule.
- **Facts have provenance.** A fact is "confirmed" only by document or explicit owner confirmation. The engine treats voice-only facts as provisional.
- **Escalations are enumerated**, not LLM judgement: conflict unresolved after 1 re-ask; rule returns `unresolved`; out-of-journey category; ASR confidence below threshold twice.
- **One state machine**, persisted per session (SQLite for demo, Postgres-ready). Resumable after refresh.
- **Every turn logged**: input, ASR confidence, facts changed, rules fired, LLM output, latency, cost.

---

## 6. Technology choices (needs your approval)

| Layer | Recommended | Alternatives to benchmark | Why |
|---|---|---|---|
| STT | **Sarvam AI Saarika** (API) | AI4Bharat IndicConformer (open source), Bhashini ASR, OpenAI Whisper large-v3, Google Chirp | Built for Indian languages and code-mixing; we benchmark at least 2 on our own clips and report WER honestly |
| TTS | **Sarvam Bulbul** | Bhashini TTS, browser speechSynthesis as fallback | Natural Hindi voice; fallback keeps demo alive offline |
| LLM | **Claude Sonnet 5.5** for extraction/explanation; **Claude Haiku 5.5** for scope classification and question phrasing | Open-weight model (e.g. Llama-family) for cost comparison | Strong structured output and Hindi; Haiku keeps cost/latency down |
| Doc extraction | pdfplumber for text PDFs; LLM vision for scans → fixed JSON schema with per-field confidence | Tesseract OCR as baseline | Docs are few and short; schema + validators matter more than OCR engine |
| Retrieval | BM25 + small embedding model over clause-chunked official PDFs | Pure keyword | Corpus is ~10 documents; no vector DB needed |
| Backend | Python FastAPI, SQLite | — | Fast to build; same language as rules + evals |
| Frontend | React (Vite) PWA | Next.js | Simple deploy |
| Report | HTML template → PDF (WeasyPrint) | — | Same template as on-screen preview |
| Deploy | One container on Render / Railway / a small VM | — | Judges need a URL that works |

**Pricing is not verified here.** Phase 2 task: pull current per-minute STT/TTS and per-token LLM prices and record them with date.

---

## 7. Differentiators (what beats other teams)

1. **Visible rules trace.** Judges see *which rule fired, on which fact, citing which clause*. Most teams will show an LLM answer with a link.
2. **Facts with provenance and contradiction handling.** Voice says ₹9L, ITR says ₹18.4L → the system stops and asks. Shown live.
3. **"Unresolved" as a first-class outcome**, with a drafted query to the Designated Officer. Shows we know where the law is unclear.
4. **Declared, measured speech condition** with our own Hinglish + noise test set and a WER table vs. a second engine.
5. **Honest benchmark vs. a RAG-chatbot baseline** on the same scenarios, including where we lose.
6. **Cost per completed journey in rupees**, measured from logs, not estimated.
7. **Journey pack architecture** — swapping FSSAI for another journey is a data change. Strong answer to "what if the prescribed journey is different?"

---

## 8. Weaknesses and risks (be honest with ourselves)

| Risk | Severity | Mitigation |
|---|---|---|
| Organizers prescribe a different journey or business profile | **High** | Journey-pack design; keep FSSAI content work ≤ 25% of effort; watch for announcements |
| FSSAI pathway looks "too simple" (just a turnover threshold) | High | Model kind-of-business, turnover basis, prerequisites, conditional docs; demo the ambiguity, not the threshold |
| Our regulatory facts are wrong or outdated (regs amended often; FoSCoS replaced FLRS) | **High** | Download official PDFs first; record version/date; one person owns source verification; anything unverified is marked in the UI |
| Speech results weak on our own test set | Medium | Declare a narrow condition; confirmation loop; report true WER, not cherry-picked |
| Need real recorded audio for credible speech eval | Medium | Record 60–100 short clips from consenting teammates/friends, scripted + free speech, with and without noise; no real business data |
| Voice-first vs. a dense dashboard | Medium | Two views: simple owner screen, separate evidence view |
| LLM extraction puts wrong number into fact store | Medium | Schema validation, read-back for numbers, provisional state until confirmed |
| Latency of STT → LLM → TTS chain (> 4 s feels broken) | Medium | Stream TTS; Haiku for fast steps; show "listening/thinking" state; measure p50/p95 |
| Live demo fails (network, mic) | Medium | Recorded backup demo; text input fallback; browser TTS fallback |
| Sensitive data in uploaded docs (PAN, Aadhaar) | Medium | Fictional docs only; mask IDs at extraction; nothing leaves the session except to model APIs; delete-session button |
| Over-scoping (15 deliverables) | Medium | Cut list below |

### Cut list (only if time runs out, in this order)
Real-time streaming transcript → Central-licence modelling → caterer/retailer kinds → open-source model comparison → PDF (keep HTML pack).

**Never cut:** the five scenarios, rules trace, citations, escalation, decision pack, honest eval.

---

## 9. Effort and cost

### Effort (assumes 3–4 people; adjust once you tell me team size and deadline)
| Workstream | Person-days |
|---|---|
| Official source collection + verification, rules.yaml, rule tests | 4–5 |
| Orchestrator, fact store, contradiction detector, escalation | 5–6 |
| STT/TTS integration, number normalisation, confirmation loop | 4–5 |
| Document extraction + fictional test documents | 3 |
| UI (owner view, evidence view, pack preview) | 5–6 |
| Pack + mock Form A/B + escalation note generator | 2 |
| Test sets (audio clips, profiles, docs) + eval harness + baseline | 5–6 |
| Deck, demo script, recording, Q&A prep, README | 3–4 |
| **Total** | **~31–37 person-days** (≈ 2–2.5 weeks for 4 people) |

### Operating cost per completed journey (to be measured, not claimed)
Cost = (owner audio min × STT rate) + (reply audio min × TTS rate) + Σ(LLM tokens × rate) + (doc pages × extraction cost) + hosting share.

Working assumption for a typical journey: ~15 turns, ~4 min owner audio, ~3 min spoken replies, ~20 LLM calls, 2–3 documents. Fill in measured numbers in Phase 6; report p50 and p95, and cost of a *failed* journey too.

**List prices checked 11 Dec 2026** (excluding GST):
- Sarvam speech-to-text: ₹0.49 per minute, pay-as-you-go (REST, streaming and batch). ₹100 free credit on signup.
- Sarvam Bulbul v4 Flash text-to-speech: ₹2.00 per 1,000 characters (v3: ₹3.00).
- Claude Sonnet 5.5: $2 input / $10 output per million tokens. Claude Haiku 5.5: $0.10 / $0.50 (prompts up to 100K tokens).

**Estimate, not a measurement** (assumes ₹90 per US$, not verified):
| Item | Assumption | ≈ ₹ |
|---|---|---|
| STT | 4 min | 2.0 |
| TTS | ~2,700 characters spoken | 5.4 |
| Sonnet | 10 calls × 4K in / 0.4K out | 10.8 |
| Haiku | 10 calls × 2K in / 0.2K out | 0.3 |
| Document extraction (Sonnet) | 3 calls × 3K in / 0.5K out | 3.0 |
| **Total per journey** | | **≈ ₹21** |

Text-to-speech and Sonnet dominate. Prompt caching on the fixed rules/system prompt should cut the Sonnet line noticeably; measure it.

---

## 10. Roadmap

| Phase | Output | Exit test |
|---|---|---|
| 1 · Analysis (this doc) | Approved plan | Team signs off on §12 decisions |
| 2 · Architecture & sources | Official PDFs with versions; rules.yaml v1; repo skeleton; priced tech choices; 20 audio clips recorded | Rules unit tests pass; STT shortlist WER measured |
| 3 · Core prototype (text only) | State machine + fact store + rules engine + LLM explainer; all 5 scenarios work by typing | Scenario tests pass in CI |
| 4 · Voice & documents | STT/TTS, number normalisation, confirmation loop, doc extraction | Demo script runs fully by voice |
| 5 · UI & pack | Owner + evidence views, pack PDF, mock Form A/B, escalation note | Non-technical user test (1–2 people) |
| 6 · Testing & benchmark | Eval harness, baseline RAG bot, unseen profiles, cost/latency report | Results table with failures disclosed |
| 7 · Pitch & demo | Deck, recorded demo, script, Q&A, compliance matrix, README | Dry run under time limit |

---

## 11. Evaluation plan (Phase 6, designed now)

| Metric | Test set | How measured |
|---|---|---|
| Pathway accuracy | 30+ fictional profiles (incl. 10 held-out "unseen") | Engine output vs. hand-labelled answer |
| Requirement classification accuracy | Same profiles × ~10 requirements | Per-item 4-state match |
| Document extraction accuracy | 20 fictional docs (ITR ack, rent agreement, NOC, ID), some deliberately contradictory | Field-level exact match |
| Speech (WER / number accuracy) | 60–100 Hinglish clips, clean + noisy | WER, entity accuracy on numbers and domain terms, per engine |
| Workflow completion rate | Scripted voice journeys | % reaching a pack without crash or dead end |
| Citation correctness | Every material conclusion in outputs | Cited clause actually supports the claim (manual check) |
| Unsupported-answer rate | 30 out-of-scope / trick questions | % answered without a source (target 0) |
| Escalation accuracy | Profiles labelled escalate / don't | Precision and recall |
| Latency | All voice turns | p50 / p95 per stage |
| Cost per journey | Logged runs | ₹ per completed and per failed journey |

**Baseline:** a plain RAG chatbot (same LLM, same source PDFs, no rules engine, no fact store) run on the same profiles. Report where it does better too.

Labels are made by a teammate who did not write the rules, to avoid grading our own homework.

---

## 12. Decisions (resolved 11 Dec 2026: "use your defaults")

| # | Decision | Default taken |
|---|---|---|
| 1 | Deadline / team | Unknown → plan for ~3 weeks, 4 people; revisit when organizers publish dates |
| 2 | LLM | Claude Sonnet 5.5 (extraction, explanation) + Haiku 5.5 (scope check, phrasing) |
| 3 | STT/TTS | Sarvam (Saarika / Bulbul) primary; benchmark against AI4Bharat IndicConformer |
| 4 | Stack | Python FastAPI + React (Vite) |
| 5 | Budget | No ceiling given → keep dev spend minimal; meter every call |
| 6 | Audio | Plan for 4–6 people × ~15 clips; team still to record |

Original questions, kept for reference:

1. **Deadline and team size** — needed to turn person-days into a calendar.
2. **LLM provider** — Claude (recommended above) or something else the team already has credits for?
3. **STT/TTS** — OK to start with Sarvam and benchmark against one open-source/Bhashini option?
4. **Stack** — Python FastAPI + React OK, or is the team stronger elsewhere?
5. **Budget** — any API budget ceiling for development and testing?
6. **Audio recording** — can 4–6 people each record ~15 short Hinglish clips (with consent) for the test set?

## 13. Traceability matrix (seed — grows every phase)

| Brief requirement | Feature | Test | Judging criterion |
|---|---|---|---|
| M1 code-mixed speech | Sarvam STT + number normaliser + confirmation | WER set, number-entity tests | Indian speech 20% |
| M3 pathway | rules.yaml R1–R3 | `test_pathway_*` on 30 profiles | Outcome quality 25% |
| M5 conflicts | Contradiction detector | Voice vs. ITR conflict docs | Reliability 15% |
| M9 four states | Engine classification | Per-item label match | Outcome quality 25% |
| M10 mock draft | Form A/B generator (verified facts only) | Draft contains no unverified field | Outcome 25%, Reliability 15% |
| M11 escalation | Enumerated triggers + note | Escalation precision/recall | Reliability 15% |
| Demo scenario 1–5 | Scripted demo journey | End-to-end voice run | Outcome 25% |
| Disqualifier: no real submission | No FoSCoS integration; watermark | Static check + review | Reliability 15% |
| Cost reporting | Per-turn meter | Cost report from logs | Latency & cost 10% |
| Unseen scenario | Refuse/escalate on unknowns | Held-out profiles | Billion voices test 5% |
