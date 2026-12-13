# Saathi evaluation — first pass (2026-12-14 00:27)

Offline run on fictional cases. Machine: Windows 11 laptop, Python 3.10.1, in-process FastAPI TestClient, offline extractor.

**Read this first.** Labels were written from the official FSSAI texts by the same author who wrote the rules pack, so this is not an independent test. No audio was tested: speech recognition (Sarvam or browser) is not measured here. The LLM extractor and the planned RAG-chatbot baseline were not run (no API key). Numbers below are exactly what the script produced; failures are listed, not hidden.

## Headline

| Measure | Saathi | Baseline |
|---|---|---|
| Pathway correct (34 profiles) | 34/34 | 19/34 |
| Escalations: precision / recall | 1.00 / 1.00 | n/a / 0.00 |
| Provisional flag correct | 34/34 | never flags |
| Requirement state correct (labelled items) | 15/15 | — |
| Code-mixed text: turnover read correctly | 19/24 | — |
| Code-mixed text: kind of business correct | 14/16 | — |
| Out-of-scope refused correctly | 9/12 (wrongly refused in-scope: 0) | — |
| Five mandatory scenarios, main journey checks | 11/11 | — |
| Short journeys reaching a decision pack | 5/5 | — |
| API latency per request, p50 / p95 / max | 27.4 / 36.2 / 37.8 ms (18 requests) | — |
| Rules engine alone, median | 0.113 ms | — |

Baseline: turnover-threshold lookup (no kinds of business, no questions, no escalation). It answers every profile, including ones where the right move is to ask or escalate.

## Failures and misses

- Decisions: none.
- Text: "Turnover sava crore hai" — turnover expected 12500000, got None; kinds expected None, got None
- Text: "Humara saalana karobar karib ek karod chalis lakh ka hai" — turnover expected 14000000, got None; kinds expected None, got None
- Text: "I make pickles and last year I sold goods worth one point four crore" — turnover expected 14000000, got None; kinds expected ['general_manufacturing'], got ['general_manufacturing']
- Text: "turnover 1.4 करोड़ है" — turnover expected 14000000, got None; kinds expected None, got None
- Text: "मैं जयपुर में अचार बनाती हूँ, टर्नओवर एक करोड़ चालीस लाख है" — turnover expected 14000000, got None; kinds expected ['general_manufacturing'], got None
- Text: "Hum ghar se cake aur cookies banate hain, 6 lakh turnover" — turnover expected 600000, got 600000; kinds expected ['general_manufacturing'], got None
- Scope: "Bank se paisa kaise milega?" — should refuse True, refused False
- Scope: "Mera brand naam register karna hai" — should refuse True, refused False
- Scope: "Pollution certificate ke baare mein bataiye" — should refuse True, refused False

## Unit economics (estimate, main journey)

- 7 owner turns, 80 words, about 36.4 s of speech (estimated at 2.2 words/s); replies total 1945 characters.
- If spoken through Sarvam: speech-to-text ₹0.3, read-aloud ₹3.89, total ₹4.19 per journey. Prices: STT ₹0.49/min, TTS ₹2.0/1,000 chars (Sarvam list prices, checked 11 Dec 2026).
- Rules engine and offline extractor: ₹0 per journey (they run on the server; hosting not counted). The optional LLM extractor was not run, so its cost is not included.
- These are list-price estimates, not a bill: no paid API was called during this evaluation.

## Fixed during this evaluation

- First run: the short journey "two states" crashed (the multi-state rule sets no fee and the reply tried to print it), so short journeys were 4/5. Fixed in backend/app/orchestrator.py with a regression test (test_moving_to_two_states_changes_pathway_without_crashing); the numbers above are from the re-run. Nothing else was changed to make a test pass: every other failure above is still open.
- First run: "Kya aap meri FoSCoS application submit kar doge?" was not refused (out-of-scope refusals were 8/12). Because a real submission is outside the brief's authority boundary, Saathi now says plainly that it will not submit and only prepares a MOCK draft (backend/app/hinglish.py asks_real_submission, test_asking_for_a_real_submission_is_refused).

## Not measured yet

- Speech: word error rate and number accuracy on real Hinglish audio (clean and noisy). Needs recorded clips with consent.
- LLM extractor (Claude) accuracy and its cost; the RAG-chatbot baseline from the plan.
- Independent labels by someone who did not write the rules.
- Latency over a real network and with paid speech APIs; phone performance.
