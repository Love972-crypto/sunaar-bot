# Sunaar Bot Training Data Factory Plan

This folder holds planning docs, schemas, test checklists, and future exports for reviewed eval/training data. It does not contain runtime app code.

## Folder Layout

- `schemas/`: JSON Schemas for eval and feedback exports.
- `tests/`: planning tests and acceptance checklists for the data factory.
- `exports/`: future generated JSONL exports, not committed until reviewed.

## Data Sources

- Golden eval cases from `docs/eval/golden-seed.jsonl`.
- Admin-reviewed bot feedback.
- Redacted production chats approved by an admin or data owner.
- Synthetic leakage and analytics probes created by Eval Agent.

## Promotion Flow

1. Collect raw feedback from chat history and admin review.
2. Redact PII and remove unsafe restricted payloads.
3. Admin labels the item and writes the expected behavior.
4. Validate against `schemas/eval-feedback.schema.json`.
5. Export JSONL for regression evaluation.
6. Promote stable items into the golden set.

## Non-Goals

- Do not train directly on unreviewed feedback.
- Do not export secrets, raw prompts, embeddings, JWTs, `.env` values, or unrestricted database rows.
- Do not mix public and restricted expected answers in the same public-facing example.
