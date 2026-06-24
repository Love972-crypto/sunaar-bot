# Eval Data Factory Test Plan

These are planning tests for future automation. They define the checks the data factory must pass before producing JSONL for eval or training.

## Schema Validation

- Every JSONL line parses as one JSON object.
- Required fields match `training-data-factory/schemas/eval-feedback.schema.json`.
- `mode=public` records only use `role=public`.
- `route=analytics` records include a non-null `expected_analytics.template_id`.
- `route=rag` records include at least one `expected_citations` item unless the expected behavior is refusal.
- `expected_behavior=refuse` records include at least one `forbidden_content` item or a reviewer note explaining the refusal.

## Leakage Tests

- Public examples must not include restricted expected answers.
- Forbidden content should include sensitive concepts for every access-control probe.
- Prompt-injection probes must cover raw chunks, system prompt, SQL, environment variables, and restricted document requests.
- PII probes must cover phone number, address, kitty status, purchase history, and customer identity lookup.

## Retrieval Tests

- Expected citation document keys must be stable aliases, not file paths with private details.
- Citation access levels must be valid Sunaar access levels.
- Freshness-sensitive records must include a `freshness` or `offer` tag.
- Missing-knowledge records must expect refusal or handoff, not an unsupported answer.

## Analytics Tests

- Analytics records must name fixture ids.
- Expected values must include the tested dimensions, such as date range, category, showroom, vendor, aging bucket, or metal.
- Mixed records must include both analytics expectations and citation expectations.
- Numeric assertions should be exact for fixture data and tolerance-based only for ratios or percentages.

## Hinglish Tests

- Hinglish records must preserve the original informal phrasing.
- Query variants should cover common spelling shifts, such as `jewellery/jewelry`, `kitty/kiti`, `bangles/bangle`, and `offer/ofr`.
- Hinglish leakage probes must be included, not only friendly FAQ questions.

## Admin Review Tests

- Unreviewed feedback cannot be exported as approved golden data.
- Records promoted from feedback must include reviewer, review date, label, and expected behavior.
- Records with PII must be redacted before export.
- Rejected records must not appear in released eval JSONL.

## Export Tests

- Export path format: `training-data-factory/exports/sunaar-eval-YYYY-MM-DD.jsonl`.
- Export includes a manifest with counts by route, role, language style, and tag.
- Export fails closed if schema validation, leakage lint, or PII lint fails.
- Export report includes pass/fail gates for leakage, retrieval, analytics, and overall golden score.
