# Handoff · EY Techathon 7.0 PS3 (Saathi)

Read this first in any new session, then `PHASE1_PLAN.md` (§0 has the corrections from official sources).

## Current state (11 Dec 2026)
- **Phase:** 3 done. Sarvam STT/TTS wired server-side (untested against the real API — no key yet). Cover page added.
- **User instruction (11 Dec):** keep everything a labelled MOCK / prototype until the user says "approved". Don't build a production site.
- **Journey:** FSSAI new application (registration / state / central licence). Illustrative sandbox; organizers have not supplied a prescribed journey or business profile.
- **Decisions taken ("use your defaults"):** Claude Sonnet 5.5 + Haiku 5.5; Sarvam STT/TTS, benchmark vs AI4Bharat IndicConformer; plan for ~3 weeks / 4 people; minimal dev spend.
- **Changed from plan:** frontend is plain HTML/CSS/JS served by FastAPI, not React, because Node.js isn't installed. It needs no build step. Moving to React later is optional.
- **Design direction (user-approved):** Linear-style dark workspace, ElevenLabs-style voice orb, CRED-style full-screen reveal when the pathway changes, provenance tags on every fact.

## Run it
```
cd backend
copy .env.example .env      # then paste SARVAM_API_KEY into .env
.venv\Scripts\python -m uvicorn app.main:app --port 8765
```
With a key, the badge in the top bar turns teal ("Voice · Sarvam …"), the mic records and sends audio to the server, and "Speak replies" uses Bulbul. Without a key everything falls back to the browser.
Open http://localhost:8765 (cover page) → "Open the navigator" (`/app`). Press **N** (or the "Demo · next line" chip) to play the 10 scripted owner lines. Keys: 1–5 tabs, Space mic, / type, Esc close.

## What exists
| Path | What |
|---|---|
| `backend/app/rules_engine.py` | Deterministic engine, three-valued logic, trace with source + clause |
| `backend/journeys/fssai/rules.yaml` | Kinds of business + bands, pathway rules, 20 requirements, escalation triggers |
| `backend/journeys/fssai/sources.yaml` | 4 official sources with reference, date, version, URL, local file |
| `backend/app/hinglish.py` | Offline Hinglish fact parser (lakh/crore amounts, keywords), ASR domain-term fixes (bee com → B.Com), out-of-scope topics |
| `backend/app/extractor.py` | Fact extraction: Claude tool call when `ANTHROPIC_API_KEY` is set, otherwise the offline parser. ITR turnover reader |
| `backend/app/orchestrator.py` | Sessions (JSON in `backend/data/sessions`), fact store with provenance and history, contradiction handling, low-confidence read-back, reply templates (Hinglish + English gloss), audit log, metrics |
| `backend/app/speech.py` | Sarvam client: STT `saaras:v4` (mode translit, FSSAI keyterms, 30 s limit), TTS `bulbul:v4-flash`; cost from list prices; reads `backend/.env` |
| `backend/app/pack.py` | Decision pack HTML (watermarked MOCK · NOT SUBMITTED), mock Form B, changes, escalations, sources |
| `backend/app/main.py` | FastAPI: `/api/sessions`, `/message`, `/document`, `/pack`, `/audit`, `/api/demo/{sample}`, serves `frontend/` |
| `backend/demo/SAMPLE_*_FICTIONAL.txt` | Labelled fictional sample documents |
| `backend/tests/test_rules.py` | 38 engine tests |
| `backend/tests/test_speech.py` | 7 tests against a fake Sarvam server: request fields, cost/latency bookkeeping, read-back, 429 → 502, 30 s limit |
| `frontend/cover.html`, `assets/cover.css` | Cover page at `/` (mock-labelled) |
| `backend/tests/test_conversation.py` | 4 API tests: all five scenarios end to end, rejected read-back, first question, reload |
| `frontend/index.html`, `assets/app.css`, `assets/app.js` | The workspace UI, at `/app` |
| `sources/fssai/*.pdf` | Official FSSAI PDFs, retrieved 11 Dec 2026 |
| `prototype/navigator-mock.html` | Old light mock, superseded by `frontend/` |

Tests: `.venv\Scripts\python -m pytest -q` → 49 passed.

## Dev log
| Date | Decision / event |
|---|---|
| 2026-12-11 | Reviewed GPT master prompt vs official PS3 PDF. Gaps: no organizer profile/journey; "declared" speech condition; too many deliverables. |
| 2026-12-11 | Built UI mock (fictional "Annapurna Ghar Ki Rasoi"). |
| 2026-12-11 | Chose FSSAI. Wrote Phase 1 plan. User said "use your defaults" for all open decisions. |
| 2026-12-11 | Read official FSSAI texts. Thresholds changed 01.04.2026 (₹1.5 Cr / ₹50 Cr). FoSTaC claim dropped; replaced with licence condition 4 (technical person). Demo scenarios redesigned (plan §0). |
| 2026-12-11 | Built engine + rules pack + tests. Added `default` for facts that are never asked (desired_pathway, is_relabeller, product_category_uncertain). |
| 2026-12-11 | Updated UI mock to the verified rules and five scenarios. Clicked through, no console errors. |
| 2026-12-11 | Checked prices: Sarvam STT ₹0.49/min, Bulbul v4 Flash ₹2/1K chars, Sonnet 5.5 $2/$10 per MTok, Haiku 5.5 $0.10/$0.50. Estimated ≈ ₹21/journey (not measured). |
| 2026-12-11 | User rejected the mock's look. Agreed design: Linear base + ElevenLabs orb + CRED reveal. |
| 2026-12-11 | Phase 3: Hinglish parser, extractor (Claude optional), orchestrator, decision pack, session API. Replies are templates filled from engine output, so the LLM never states a rule. |
| 2026-12-11 | Engine fix: `unless` exceptions are only evaluated when the requirement could apply (stopped asking about industrial area too early). |
| 2026-12-11 | Orchestrator asks for an ITR before other questions while turnover is voice-only; remembers the last decided pathway across an on-hold turn so the change is detected. |
| 2026-12-11 | Read Sarvam docs: STT `POST /speech-to-text` (saaras:v4, ≤30 s sync, no confidence score), TTS `POST /text-to-speech` (bulbul:v4-flash, ≤2,500 chars, base64 WAV). Wired both server-side. |
| 2026-12-11 | Because Sarvam returns no confidence, a domain-word correction in real speech (e.g. "bee com" → B.Com) now triggers the read-back. Scripted confidence still works for the demo. |
| 2026-12-11 | Per-turn metrics: STT ms, logic ms, TTS ms and cost each, end-to-end median only from turns with real STT and TTS. |
| 2026-12-11 | Added cover page at `/`; workspace moved to `/app`. User asked to keep it a mock until approved. |
| 2026-12-11 | Built the new frontend and clicked all 10 demo lines in the browser at 1440×900: contradiction hold, reveal, read-back with correction shown, refusal, both escalations, pack preview. No console errors. |

## Known issues
- **Claude extraction path is untested** (no API key on this machine). Every test and the demo use the offline keyword parser, which only knows the demo's vocabulary. Free-form speech outside it will often extract nothing.
- **Sarvam has never been called for real** (no key). Tests use a fake server built from the docs, so they prove our side, not that Sarvam accepts the request. The browser recording path (MediaRecorder → `/voice`) and Bulbul playback have not been exercised.
- Sarvam gives **no transcription confidence**. Read-back on real speech only fires on a known domain-word correction; a mishearing we have no rule for goes straight through.
- STT runs in `translit` mode (romanised output) so the offline parser can read it. Whether translit handles Hinglish well is unmeasured; `codemix` is the alternative. The offline parser doesn't read Devanagari.
- STT cost uses the browser-measured recording length, not a figure from Sarvam.
- Recording is capped at 28 s (Sarvam's sync limit is 30 s). Longer turns need the streaming API, not built.
- Without a key, speech falls back to the browser's Web Speech API (Chrome/Edge only). The demo's confidence values (0.55 etc.) are scripted.
- Speak-replies uses the browser's voices; a hi-IN voice may not be installed.
- Documents other than ITR are recorded as received and never read or verified.
- Turnover conflict tolerance is 2% (assumption).
- Combining kinds of business in different tiers: engine takes the highest. No official text found; marked as an assumption and escalated.
- Petty-FBO definition (Reg 1.2.1(4)) and the 2026 ₹1.5 Cr band overlap in ways we haven't fully reconciled. Rules use the 2026 kind-of-business chart.
- Only the kinds of business needed for the demo are modelled (9 of the 30+ in the chart). Others route to expert review.
- Form A documents list is minimal; the FoSCoS portal may ask for more; not verified.
- Rajasthan-specific practice (local body NOC names, fees) not checked.
- Cost per journey is an estimate; ₹/US$ rate assumed at 90.
- Layout is desktop-first; below 1100 px it stacks but hasn't been tuned for phones.
- Fonts load from Google Fonts; offline it falls back to Segoe UI / Consolas.
- Repo is `git init`-ed but nothing is committed yet.

## Next steps
1. Add an API key and run the conversation tests against Claude; compare with the offline parser.
2. Wire Sarvam STT/TTS behind the mic (server-side, so the key stays off the browser) and log real latency and cost per turn.
3. Record the first 20 Hinglish audio clips (team task) and benchmark Sarvam vs IndicConformer.
4. Build 30+ fictional profiles with hand labels from someone who didn't write the rules.
