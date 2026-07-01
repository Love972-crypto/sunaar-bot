# Sunaar Bot Multilingual Strict Proof Report

Generated: 2026-06-30

## Verdict

**Final multilingual status: demo-level multilingual.**

The bot is not "production-ready multilingual" yet. English and Hinglish/Roman Hindi are working at demo level across the current strict customer suites. Devanagari Hindi is detected and routed to Hinglish-style answers for most public flows, but full native Hindi template coverage is not complete. Punjabi, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, and Urdu currently have script detection plus limited jewellery-term normalization; they mostly fall back to English answers.

## Files Changed

Core runtime:

- `apps/api/src/services/publicTemplateBrain.ts`
- `apps/api/src/services/chatService.ts`
- `apps/api/src/services/publicIntentService.ts`
- `apps/api/src/services/languageService.ts`
- `apps/api/src/types.ts`
- `data/sunaar_kb.jsonl`

Testing and eval:

- `apps/api/src/tests/publicTemplateBrain.test.ts`
- `apps/api/src/tests/chatService.test.ts`
- `apps/api/src/tests/languageService.test.ts`
- `apps/api/src/scripts/runRealWorldCustomerQa.ts`
- `apps/api/src/scripts/runRealCustomerEval.ts`
- `apps/api/src/scripts/runPublicGoldenEval.ts`
- `apps/api/src/scripts/runSelfStressEval.ts`
- `apps/api/src/scripts/runSelfStressFast.ts`
- `apps/api/src/scripts/buildRealCustomerIntentBank.ts`

Config/reporting:

- `apps/api/package.json`
- `package.json`
- `qa_report.md`
- `output/real-world-testing/real-world-test-report.md`
- `output/real-world-testing/real-world-test-results.csv`
- `output/real-world-testing/real-world-test-results.json`
- `output/real-customer-eval-summary.json`
- `output/multilingual-audit-report.md`

## Multilingual Bugs Found

1. Roman Hindi complaint phrase `customer handling kharab hai` was being fuzzy-matched as the out-of-network city `Kharar`.
2. Mixed Hinglish `BIS Care se verify` routed to Services & Care instead of HUID/BIS verification.
3. After a first routing fix, English price queries like `18 carat 10 gram chain` incorrectly routed to HUID education instead of calculator.
4. `invoice proof milega` routed to HUID education instead of GST bill/invoice answer.
5. Real-customer evaluator falsely failed valid answers because the bot used the new approved spaced phone format while the evaluator expected old contiguous digits.
6. English word `options` was too broad as a Hinglish marker; it could misclassify English payment-option queries.
7. Several Roman Hinglish markers were missing, weakening Hinglish response mirroring.
8. Non-Latin Indian language inputs were previously not centrally detected/normalized through a single registry contract.

## Bugs Fixed

- Added central language registry/detection helpers for `en`, `hi`, `hinglish`, `pa`, `gu`, `mr`, `bn`, `ta`, `te`, `kn`, `ml`, `ur`.
- Hardened Hinglish detection markers and removed overbroad `options` marker.
- Added multilingual script detection and limited router token normalization for Punjabi/Gujarati/Bengali/Tamil/Telugu/Kannada/Malayalam/Urdu.
- Fixed `kharab` vs `Kharar` false route by making complaint/escalation routing win for service-handling complaints.
- Fixed `BIS Care se verify` to route to HUID/BIS verification.
- Fixed regression where `18/14 carat + grams` went to HUID instead of price calculator.
- Fixed `invoice proof milega` to route to GST bill/invoice.
- Normalized public phone formatting and made evaluators digit-aware.

## Languages Actually Working Now

| Language mode | Status | Evidence |
|---|---|---|
| English | Working at demo level | 310/310 strict real-world language cases passed. |
| Hinglish / Roman Hindi | Working at demo level | 210/210 strict real-world language cases passed. |
| Devanagari Hindi | Partially working | Detected as `hi`, resolves to Hinglish template output; many Hindi terms normalize, but full native Hindi templates are not complete. |

## Languages Partially Working

| Language | Current behavior |
|---|---|
| Punjabi / Gurmukhi | Script detected; selected jewellery terms normalize; response falls back to English. |
| Gujarati | Script detected; selected jewellery/showroom/payment terms normalize; response falls back to English. |
| Bengali | Script detected; selected jewellery terms normalize; response falls back to English. |
| Tamil | Script detected; selected jewellery terms normalize; response falls back to English. |
| Telugu | Script detected; selected jewellery terms normalize; response falls back to English. |
| Kannada | Script detected; selected jewellery terms normalize; response falls back to English. |
| Malayalam | Script detected; selected jewellery terms normalize; response falls back to English. |
| Urdu | RTL direction registered; selected terms normalize; response falls back to English. |
| Marathi | Registered for future support, but no dedicated test pack/template pack yet. |

## Tests Added / Covered Per Language

From `apps/api/src/tests/languageService.test.ts`:

| Language | Focused unit cases |
|---|---:|
| English | 1 detection/fallback case |
| Hinglish | 1 detection/fallback case |
| Hindi / Devanagari | 1 detection/fallback case |
| Punjabi / Gurmukhi | 8 cases: 1 detection + 7 token-normalization |
| Gujarati | 9 cases: 1 detection + 8 token-normalization |
| Bengali | 8 cases: 1 detection + 7 token-normalization |
| Tamil | 8 cases: 1 detection + 7 token-normalization |
| Telugu | 8 cases: 1 detection + 7 token-normalization |
| Kannada | 8 cases: 1 detection + 7 token-normalization |
| Malayalam | 8 cases: 1 detection + 7 token-normalization |
| Urdu | 8 cases: 1 detection + 7 token-normalization |
| Registry config | 1 cross-language config/fallback test |

Broader language checks:

- Strict real-world QA: English 310/310, Hinglish 210/210.
- API test suite includes 69 language-service tests and public template multilingual routing regressions.

## Commands Run

| Command | Status |
|---|---|
| `npm run test --workspace apps/api` | PASS: 576/576 |
| `npm run eval:public` | PASS: 112/112 |
| `npm run eval:sunaar` | PASS |
| `npm run eval:real-customer` | PASS: 1000/1000 |
| `npm run eval:real-world` | PASS: 520/520 after fixing found bugs |
| `npx tsc -p apps/api/tsconfig.json --noEmit` | PASS |
| `npm run build --workspaces` | PASS |

Failed during the process:

- First fresh `npm run eval:real-customer` failed because evaluator expected old phone format.
- First fresh `npm run eval:real-world` failed on `customer handling kharab hai` and `BIS Care se verify`.
- Second fresh `npm run eval:real-world` failed after an overbroad HUID priority change; `18/14 carat` calculator and `invoice proof` routed incorrectly.
- Final reruns passed after fixes.

## Final Artifacts

- `output/multilingual-audit-report.md`
- `output/real-world-testing/real-world-test-report.md`
- `output/real-world-testing/real-world-test-results.csv`
- `output/real-world-testing/real-world-test-results.json`
- `output/real-customer-eval-summary.json`

## Top 10 Remaining Risks

1. Full native Hindi templates are not complete; Devanagari mostly resolves to Hinglish output.
2. Punjabi/Gujarati/Bengali/Tamil/Telugu/Kannada/Malayalam/Urdu are not full answer languages yet.
3. Marathi is registered but does not yet have a dedicated test/template pack.
4. Non-Latin language support currently depends on limited keyword normalization, not full semantic understanding.
5. Real-world suite is strict but still deterministic; it cannot prove every unseen customer phrasing.
6. 9 weak security/privacy passes remain flagged for manual review.
7. The route mix is still heavily `public_template_brain`; deeper RAG fallback quality needs more adversarial route-specific tests.
8. Live production monitoring, abuse/rate-limit proof, and alerting are not proven in this report.
9. Lead capture works in tests, but real operational SLA/human callback workflow still needs business-process validation.
10. Some source files contain legacy mojibake/transliteration handling, which should be cleaned before a true multilingual production rollout.
