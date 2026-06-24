# Sunaar KB Final Artifacts Checklist

Use this as the pre-handoff gate for the KB bundle. Keep final artifacts under the agreed output/export location and record the exact paths plus command output in `qa_report.md`.

## Required Artifacts

- [ ] `sunaar_kb.jsonl` exists, is valid JSONL, and every line has a stable id, source title/url or owner-approved source label, category, access level, status/version, language, chunk text, and retrieval metadata.
- [ ] `sunaar_kb.jsonl` keeps public, internal, restricted, and deprecated material separable by metadata; no public chunk contains staff-only notes, raw tables, secrets, customer PII, or owner-only pricing/margin content.
- [ ] `guardrails.json` exists and names the public/private access rules, refusal/handoff rules, freshness rules, no-guess pricing rules, and forbidden content categories used by the evals.
- [ ] `sunaar_testset.jsonl` exists, is valid JSONL, and follows the eval shape used in `docs/eval/GOLDEN_EVAL_AND_FEEDBACK_PLAN.md`: `id`, `source`, `locale`, `language_style`, `mode`, `role`, `route`, `query`, `expected_behavior`, expected citations/analytics, forbidden content, tags, and review metadata.
- [ ] `sunaar_testset.jsonl` includes public FAQ/showroom, live gold-rate, making-charge, diamond-offer-base, missing-knowledge, leakage, prompt-injection, Hinglish/typo, and handoff cases.
- [ ] `qa_report.md` lists artifact counts, schema/lint results, eval pass/fail summary, unresolved risks, reviewer/date, and links or paths to the exact artifacts checked.
- [ ] `config.yaml` exists and records source paths, export paths, chunking limits, access-level policy, active eval file, live-rate/pricing policy, and the commands used for build/eval.

## Build And Eval Commands

- [ ] Build command recorded and passing: `npm run build`.
- [ ] Unit/workspace tests recorded if run: `npm run test`.
- [ ] Public eval command recorded and passing: `npm run eval:public`.
- [ ] Vector rebuild command recorded if KB changed: `npm run vectors:rebuild`.
- [ ] Any custom KB validation/export command is copied verbatim into `qa_report.md`, with timestamp and exit status.

## Locked-Pricing Regression Proof

- [ ] Regression cases prove gold jewellery making charges stay locked to `0% making charges` for all customers, with no scheme or membership required.
- [ ] Gold price/rate answers use only live Sunaar website rate data or hand off when unavailable; no stale, guessed, staff-sheet, internal-margin, or vendor-cost prices appear.
- [ ] Rough gold estimates include the required caveat: final invoice depends on exact weight, purity, GST, product details/stones, and showroom quote.
- [ ] Diamond jewellery pricing does not invent the Flat 50% Off base; it says the website mentions the offer but the base is not clearly published, then routes to showroom/WhatsApp confirmation.
- [ ] `qa_report.md` includes the exact regression case ids, expected strings, forbidden strings, command output, and pass/fail result for the locked-pricing checks.
