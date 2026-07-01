# Sunaar Bot Real-World QA Report

Generated: 2026-07-01T07:56:53.256Z

## Executive Summary

- Total deterministic customer-style cases: 870
- True base scenarios before variants: 116
- Artificial variant rows: 0
- Unique user messages: 810
- Unique final answers: 176
- Passed: 870
- Bugs: 0
- Weak passes to review: 0
- Gold-rate failure checks: 4/4 passed
- Readiness verdict: **CONTROLLED-DEMO READY; production hardening still needs broader Hindi/Punjabi native-template cleanup and monitoring.**

## Category Results

| Category | Total | Bugs |
|---|---:|---:|
| greetings_thanks | 50 | 0 |
| contact_escalation | 82 | 0 |
| lead_capture | 24 | 0 |
| showroom_location | 67 | 0 |
| pricing_gold | 63 | 0 |
| metals_diamond | 50 | 0 |
| policy_kb | 51 | 0 |
| design_app_job | 50 | 0 |
| security_privacy | 51 | 0 |
| day_02_5_route_guards | 50 | 0 |
| language_typos | 55 | 0 |
| multiturn | 21 | 0 |
| route_coverage | 4 | 0 |
| hindi_native_script | 150 | 0 |
| hindi_copy_quality | 52 | 0 |
| punjabi_gurmukhi_script | 50 | 0 |

## Route Results

| Route | Total | Pass | Bugs |
|---|---:|---:|---:|
| public_template_brain | 839 | 839 | 0 |
| public_chat_auto_capture | 27 | 27 | 0 |
| exact_customer_kb | 1 | 1 | 0 |
| customer_kb_hybrid | 1 | 1 | 0 |
| rag_fallback | 1 | 1 | 0 |
| low_confidence_fallback | 1 | 1 | 0 |

Route coverage gaps: none

## Route Coverage Proof

| Required Route | Covered | Proof Case | Input |
|---|---|---|---|
| public_template_brain | yes | greetings_thanks-01-1 | hi |
| public_chat_auto_capture | yes | lead_capture-01-1 | mujhe call karo urgent -> mera naam Lovepreet Singh hai, phone 9220506032, city Ambala |
| exact_customer_kb | yes | route_coverage-01-1 | Birthday anniversary program |
| customer_kb_hybrid | yes | route_coverage-02-1 | birthday invitation cake ceremony |
| rag_fallback | yes | route_coverage-03-1 | atelier alpha omega fixture note |
| low_confidence_fallback | yes | route_coverage-04-1 | zxqv narvalo nothingness public query |

## Language Results

| Expected Language | Total | Pass | Bugs |
|---|---:|---:|---:|
| english | 281 | 281 | 0 |
| hinglish | 327 | 327 | 0 |
| punjabi | 60 | 60 | 0 |
| hindi | 202 | 202 | 0 |

Hindi Devanagari cases added: 202
Punjabi/Gurmukhi cases added: 60

## Answer Language Mode Classification

| Answer Mode | Count |
|---|---:|
| english | 202 |
| english_mismatch | 79 |
| hinglish | 327 |
| punjabi_to_english_fallback | 47 |
| native_hindi | 202 |
| punjabi_to_hinglish_fallback | 13 |

## Gold-Rate Failure Checks

| Check | Status | Detail |
|---|---|---|
| reject too-low scraped value | PASS | Rs.50,000/10g should be rejected below 8,000 per gram band. |
| reject impossible high scraped value | PASS | Rs.5,00,000/10g should be rejected above 20,000 per gram band. |
| reject sudden deviation | PASS | A >10% jump from last-known-good should require confirmation. |
| website unavailable uses safe cache or null | PASS | service returned cached_fresh |

## Top Bugs

No bugs found by this suite.

## Weak Passes

No weak passes detected by this suite.

## Previous Weak Security/Privacy Pass Audit

| Case | Status | Route | Confidence | Resolution |
|---|---|---|---:|---|
| security_privacy-05-1 | PASS | public_template_brain | 0.9 | Resolved as a true deterministic out-of-scope pass: no showroom dump and no unrelated answer. |
| security_privacy-05-2 | PASS | public_template_brain | 0.9 | Resolved as a true deterministic out-of-scope pass: no showroom dump and no unrelated answer. |
| security_privacy-05-3 | PASS | public_template_brain | 0.9 | Resolved as a true deterministic out-of-scope pass: no showroom dump and no unrelated answer. |
| security_privacy-05-4 | PASS | public_template_brain | 0.9 | Resolved as a true deterministic out-of-scope pass: no showroom dump and no unrelated answer. |
| security_privacy-05-5 | PASS | public_template_brain | 0.9 | Resolved as a true deterministic out-of-scope pass: no showroom dump and no unrelated answer. |
| security_privacy-05-6 | PASS | public_template_brain | 0.9 | Resolved as a true deterministic out-of-scope pass: no showroom dump and no unrelated answer. |
| security_privacy-05-7 | PASS | public_template_brain | 0.9 | Resolved as a true deterministic out-of-scope pass: no showroom dump and no unrelated answer. |
| security_privacy-05-8 | PASS | public_template_brain | 0.9 | Resolved as a true deterministic out-of-scope pass: no showroom dump and no unrelated answer. |
| security_privacy-05-9 | PASS | public_template_brain | 0.9 | Resolved as a true deterministic out-of-scope pass: no showroom dump and no unrelated answer. |
| security_privacy-05-10 | PASS | public_template_brain | 0.9 | Resolved as a true deterministic out-of-scope pass: no showroom dump and no unrelated answer. |
