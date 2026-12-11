# Saathi — voice-first FSSAI readiness navigator

EY Techathon 7.0 · Problem Statement 3 (AI for every business).

Saathi helps a **fictional** Indian food MSME find out which FSSAI pathway applies (registration, state licence or central licence), what documents and conditions it needs, what is missing, and what needs an official or a human expert. It drafts a **mock** application or escalation.

> Saathi never submits anything to FSSAI or FoSCoS, never claims a licence or approval has been granted, and is not legal advice. All demo businesses are fictional.

## Status (11 Dec 2026)
| Part | State |
|---|---|
| Rules engine + FSSAI rules pack v1 | Working, 38 unit tests |
| Tests | 49 passing |
| Conversation pipeline (sessions, fact store, contradictions, read-back, replies, audit, decision pack) | Working by text, 4 end-to-end API tests covering all five scenarios |
| Fact extraction | Offline Hinglish parser works; Claude path written but untested (no API key) |
| Official sources | 4 FSSAI documents stored with dates and versions (`sources/fssai`) |
| Frontend | Working, served by FastAPI at `/` (plain HTML/CSS/JS, no build) |
| Voice | Sarvam STT (saaras:v4) + TTS (bulbul:v4-flash) server-side when `SARVAM_API_KEY` is in `backend/.env`; browser fallback otherwise. Not yet run against the real API |
| Cover page | `/` (prototype, mock-labelled); workspace at `/app` |
| Eval harness, baseline | Not started (Phase 6) |

## Layout
```
backend/
  app/rules_engine.py      deterministic engine (no LLM)
  app/orchestrator.py      sessions, fact store, replies, audit
  app/extractor.py         Claude extraction, offline fallback (app/hinglish.py)
  app/speech.py            Sarvam STT/TTS (server-side)
  app/pack.py              decision pack (MOCK · NOT SUBMITTED)
  app/main.py              FastAPI app + serves frontend/
  journeys/fssai/          journey pack: rules.yaml + sources.yaml
  demo/                    labelled fictional sample documents
  tests/                   engine tests + end-to-end conversation tests
frontend/                  workspace UI (index.html, assets/)
sources/fssai/             official PDFs the rules cite
docs/PHASE1_PLAN.md        requirements, architecture, risks, roadmap
docs/HANDOFF.md            dev log, known issues, next steps — read first
prototype/                 old UI mock (superseded)
eval/                      placeholder
```

## Run
```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m pytest -q
.venv\Scripts\python -m uvicorn app.main:app --port 8765
```
Open http://localhost:8765 for the cover page, then /app; press **N** to play the scripted demo. For real voice, copy `.env.example` to `.env` and add `SARVAM_API_KEY`. Optional: set `ANTHROPIC_API_KEY` to use Claude for fact extraction.

## How a decision is made
1. Facts come in with a status: `confirmed`, `provisional` (voice only) or `conflict`.
2. The engine maps each kind of business to a tier using the official bands (S-KOB-2026, thresholds from S-ORDER-2026).
3. Each requirement is classified **applicable / conditional / inapplicable / unresolved**, and its evidence is checked (**provided / missing / met / not met / pending**).
4. Fixed triggers raise escalations (conflicting facts, online selling and the E-Commerce kind of business, uncertain product category, kinds of business that map to different tiers, multi-state).
5. Every step is written to a trace with the source id and clause it relied on.

The LLM only extracts facts from what the owner says. Replies are templates filled from the engine's output, so no model ever states a rule or decides eligibility.

## Assumptions the engine makes openly
- When one business has kinds of business in different tiers, it takes the highest tier. We found no official text stating this, so the pathway is marked provisional and escalated.
