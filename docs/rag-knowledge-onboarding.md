# RAG Knowledge Onboarding

This guide defines how showroom knowledge documents should be prepared for retrieval-augmented answers. It covers unstructured and semi-structured knowledge only: showroom information, FAQs, offers, policies, SOPs, complaint scripts, and WhatsApp scripts.

Do not use this onboarding flow for structured sales, stock, kitty, or customer records. Those sources need separate schemas, validation, permissions, and query paths.

## Goals

- Give the bot accurate, source-backed answers about showroom operations and customer-facing guidance.
- Keep public answers separate from internal-only instructions.
- Make each source easy to audit, expire, update, and remove.
- Preserve escalation paths for sensitive or ambiguous questions.

## Document Categories

| Category | Examples | Default Audience | Typical Owner |
| --- | --- | --- | --- |
| Showroom info | Address, hours, parking, contact numbers, services, repair desk timings | Public | Store manager |
| FAQs | Gold purity, billing, exchange, customization, delivery, resizing | Public | Customer support lead |
| Offers | Festival discounts, making-charge offers, limited campaigns, terms | Public with expiry | Marketing lead |
| Policies | Returns, exchange, refunds, repairs, warranty, privacy | Public or internal | Operations lead |
| SOPs | Billing handoff, appointment flow, repair intake, escalation steps | Internal | Operations lead |
| Complaint scripts | Delay apology, damaged item response, billing dispute response | Internal by default | Support lead |
| WhatsApp scripts | Greeting, appointment booking, offer follow-up, abandoned inquiry | Public-safe templates or internal scripts | Support lead |

## Access Levels

Use one access level per chunk. If a document mixes audiences, split it before ingestion.

| Level | Meaning | Retrieval Use |
| --- | --- | --- |
| `public` | Safe for customers. Can be quoted or paraphrased in WhatsApp and web chat. | Customer-facing bot responses. |
| `public_with_conditions` | Safe only with conditions such as date, city, purchase type, invoice status, or manager approval. | Customer-facing responses with condition checks and caveats. |
| `internal` | Staff-only operating guidance. Do not reveal directly to customers. | Assistant drafts staff guidance, escalation notes, or internal QA. |
| `restricted` | Sensitive internal material, such as fraud handling, staff contacts, discount approval rules, or legal escalation. | Retrieved only for authorized staff workflows. Never used in public chat. |
| `deprecated` | Superseded or expired content retained for audit only. | Excluded from normal retrieval. |

## Public And Private Separation

Store public and internal knowledge as separate source sets, even if they originate from the same policy.

Recommended layout:

```text
knowledge/
  public/
    showroom-info/
    faqs/
    offers/
    policies/
    whatsapp-safe-templates/
  internal/
    policies/
    sops/
    complaint-scripts/
    whatsapp-agent-scripts/
  restricted/
    approvals/
    fraud-escalation/
    legal/
  archive/
    deprecated/
```

Public retrieval must search only `public` and approved `public_with_conditions` chunks. Internal retrieval may search `internal` and `restricted` only when the signed-in role allows it. Never merge public and internal chunks into the same vector namespace without metadata filters enforced by tests.

## Required Metadata

Every source document must have metadata before ingestion:

```yaml
title: Repair Policy FAQ
category: policies
audience: public
access_level: public
source_owner: Operations Lead
approved_by: Store Manager
effective_from: 2026-06-01
expires_on:
showroom_scope: all
language: en
version: 1.0
last_reviewed: 2026-06-20
status: active
```

Every chunk should inherit the source metadata and add:

```yaml
chunk_id: policies-repair-faq-v1-003
section_title: Repair timelines
contains_offer: false
contains_price: false
requires_human_approval: false
allowed_channels: [web_chat, whatsapp, staff_console]
```

## Chunking Rules

- Chunk by meaning, not by fixed page size. Keep one policy, FAQ answer, SOP step group, or script scenario together.
- Target 250 to 450 words per chunk for prose documents.
- Use 100 to 250 words for scripts, because wording and intent matter more than long context.
- Keep headings attached to every chunk. The retriever should see `category`, `section_title`, and a short summary.
- Do not split a condition from its consequence. For example, exchange eligibility and the required invoice condition must stay together.
- Do not mix public wording with internal notes. Split the public customer answer from staff-only handling instructions.
- Keep expiry-sensitive offers as separate chunks with `effective_from`, `expires_on`, and `contains_offer: true`.
- For policies with exceptions, create a base-rule chunk and separate exception chunks, each with clear eligibility conditions.
- For SOPs, chunk by workflow stage: intake, verification, action, escalation, closure.
- For WhatsApp scripts, chunk by scenario and tone: greeting, follow-up, apology, reminder, escalation handoff.
- For complaint scripts, include `customer_emotion`, `issue_type`, `do_say`, `do_not_say`, and escalation trigger metadata.

## Source Preparation Checklist

1. Confirm the document is not structured sales, stock, kitty, or customer data.
2. Classify the category and access level.
3. Remove duplicate, expired, draft, and contradictory versions.
4. Separate public customer-facing wording from internal staff notes.
5. Add required metadata and owner approval.
6. Break content into retrieval chunks using the chunking rules.
7. Add expiry dates for offers and temporary policies.
8. Add escalation triggers for complaints, refunds, legal concerns, and safety issues.
9. Run access-filter tests before making chunks searchable.
10. Schedule review based on category.

## Review Cadence

| Category | Review Frequency | Extra Rule |
| --- | --- | --- |
| Showroom info | Monthly | Review immediately after timing, phone, location, or service changes. |
| FAQs | Quarterly | Review whenever policy or pricing language changes. |
| Offers | Before launch and at expiry | Auto-expire from public retrieval after `expires_on`. |
| Policies | Quarterly | Require named approver and version history. |
| SOPs | Quarterly | Require operations owner approval. |
| Complaint scripts | Monthly | Validate tone, compliance, and escalation paths. |
| WhatsApp scripts | Monthly | Validate opt-in, tone, offer terms, and language variants. |

## Retrieval Guardrails

- Public chat must never retrieve chunks marked `internal`, `restricted`, `deprecated`, or missing `access_level`.
- Public chat should answer policy questions only from active approved chunks.
- Offer answers must include validity dates or say that staff should confirm current availability if dates are missing.
- Complaint answers should prefer empathy, next step, and escalation, not policy-heavy defensiveness.
- If retrieved chunks conflict, the bot should say it needs staff confirmation and create an internal follow-up.
- If no source supports the answer, the bot should avoid guessing and route to the showroom team.
- Internal scripts may be used to guide agent behavior, but should not be quoted verbatim to customers unless marked public-safe.

## Public RAG Questions

1. What are the showroom opening hours today?
2. Where is the showroom located and is parking available?
3. How can I book an appointment on WhatsApp?
4. Do you sell 22K and 18K gold jewellery?
5. How do I check the purity or hallmark details of an item?
6. What documents should I bring for a gold exchange?
7. Can I resize a ring bought from the showroom?
8. How long does a repair usually take?
9. What is your return or exchange policy?
10. Are current festival offers available on making charges?
11. Is the current offer valid on diamond jewellery too?
12. Can I customize a necklace design?
13. Do you provide home delivery?
14. What payment methods are accepted?
15. What should I do if I have a billing concern?

## Internal RAG Questions

1. What should staff verify before accepting a repair item?
2. What is the SOP for handling a customer complaint about delayed delivery?
3. Which complaint cases require manager escalation?
4. What should an agent say when a customer is upset about making charges?
5. What should staff avoid saying during a refund dispute?
6. What is the WhatsApp follow-up script for a high-intent bridal enquiry?
7. What is the staff script for explaining an expired offer?
8. What details must be captured before escalating a billing complaint?
9. What is the SOP for handing off an online lead to a showroom salesperson?
10. What internal steps should be followed when a customer reports damaged jewellery after purchase?
11. Which policy exceptions need approval before being promised to a customer?
12. What is the internal checklist before confirming a custom jewellery order?
13. How should staff respond if a customer asks for an unauthorized discount?
14. What is the approved apology script for a repair delay?
15. What should the agent do when public FAQ content conflicts with an internal SOP?

## Test Expectations

Add or maintain tests that prove:

- Public retrieval excludes `internal`, `restricted`, `deprecated`, and unlabelled chunks.
- Internal retrieval includes only role-authorized internal chunks.
- Expired offers are excluded from public retrieval.
- Missing `access_level`, `source_owner`, or `status` fails ingestion validation.
- Public and internal namespaces or filters cannot be accidentally disabled.
- A mixed-audience source is rejected unless split into separate chunks.
- The 30 example questions return sources from the expected audience category.

## Example Ingestion Acceptance Criteria

A knowledge batch is ready for indexing only when:

- Each document has owner, approver, category, access level, effective date, status, and version.
- Each chunk has a stable `chunk_id`.
- No chunk contains both public customer wording and internal-only guidance.
- Offers include validity dates and campaign terms.
- Complaint and WhatsApp scripts include scenario labels and escalation triggers.
- Deprecated material is archived outside normal retrieval.
- Validation tests pass for public/private separation.
