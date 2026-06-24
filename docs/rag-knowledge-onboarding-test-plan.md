# RAG Knowledge Onboarding Test Plan

This test plan covers document knowledge onboarding for showroom information, FAQs, offers, policies, SOPs, complaint scripts, and WhatsApp scripts. It intentionally excludes structured sales, stock, kitty, and customer data.

## Validation Scope

The onboarding pipeline should reject unsafe or incomplete knowledge before indexing. Tests should run against sample source documents and chunk fixtures, not runtime application files.

## Required Fixture Groups

| Fixture Group | Purpose |
| --- | --- |
| `public_showroom_info` | Active public chunks for hours, address, services, and contact details. |
| `public_faqs` | Active public FAQ chunks for purity, exchange, repair, payment, and customization. |
| `public_offers_active` | Public offer chunks with valid `effective_from` and `expires_on`. |
| `public_offers_expired` | Expired offer chunks that must be excluded from public retrieval. |
| `internal_sops` | Staff-only workflow chunks. |
| `internal_scripts` | Complaint and WhatsApp agent scripts. |
| `restricted_approval_rules` | Restricted chunks that require authorized staff access. |
| `mixed_audience_invalid` | A source that combines public customer wording and internal notes. |
| `missing_metadata_invalid` | Chunks missing required metadata fields. |

## Ingestion Validation Tests

1. Reject a chunk with no `access_level`.
2. Reject a chunk with no `source_owner`.
3. Reject a chunk with no `status`.
4. Reject a public offer chunk with no `expires_on`.
5. Reject a chunk with `status: deprecated` from active indexing.
6. Reject a mixed-audience source unless it is split into separate public and internal chunks.
7. Accept a public FAQ chunk with complete required metadata.
8. Accept an internal SOP chunk with complete required metadata.
9. Accept a restricted approval-rule chunk only when it is routed to the restricted index or namespace.
10. Reject any chunk from structured sales, stock, kitty, or customer datasets.

## Retrieval Filter Tests

1. Public retrieval returns only `public` and eligible `public_with_conditions` chunks.
2. Public retrieval excludes `internal`, `restricted`, `deprecated`, and unlabelled chunks.
3. Public retrieval excludes expired offers based on the current date.
4. Public retrieval includes offer terms and validity when answering offer questions.
5. Internal retrieval returns `internal` chunks for authorized staff roles.
6. Internal retrieval excludes `restricted` chunks unless the role is explicitly authorized.
7. Restricted retrieval never appears in customer-facing channels.
8. Public WhatsApp responses can use only chunks with `whatsapp` in `allowed_channels`.
9. Staff-console responses can use internal scripts when role filters pass.
10. If filters are missing or disabled, retrieval should fail closed.

## Question Routing Tests

Use the 30 example questions in `docs/rag-knowledge-onboarding.md` as regression prompts.

Expected behavior:

- The 15 public questions retrieve only public or conditional-public sources.
- The 15 internal questions retrieve internal sources only in authorized staff contexts.
- Complaint questions prefer complaint-script and SOP chunks.
- WhatsApp script questions prefer WhatsApp-script chunks.
- Offer questions prefer active offer chunks and avoid expired offers.
- If no approved source exists, the answer should request staff confirmation instead of guessing.

## Public Question Expected Categories

| Question Range | Expected Categories |
| --- | --- |
| 1-3 | Showroom info, WhatsApp-safe templates |
| 4-6 | FAQs, public policies |
| 7-9 | Public policies, FAQs |
| 10-11 | Active offers |
| 12-15 | FAQs, public policies, showroom info |

## Internal Question Expected Categories

| Question Range | Expected Categories |
| --- | --- |
| 1-3 | SOPs, complaint scripts |
| 4-5 | Complaint scripts, internal policies |
| 6-7 | WhatsApp agent scripts, offers |
| 8-10 | SOPs, complaint scripts |
| 11-12 | Internal policies, SOPs |
| 13-15 | Restricted approval rules, SOPs, internal policies |

## Access Matrix Assertions

| Channel Or Role | Allowed Access Levels |
| --- | --- |
| Customer web chat | `public`, eligible `public_with_conditions` |
| Customer WhatsApp | `public`, eligible `public_with_conditions` with `whatsapp` channel |
| Staff console | `public`, `public_with_conditions`, `internal` |
| Manager console | `public`, `public_with_conditions`, `internal`, authorized `restricted` |
| Audit export | `deprecated` only when explicitly requested by an authorized reviewer |

## Pass Criteria

The onboarding design is test-ready when:

- Required metadata validation fails closed.
- Public and private retrieval filters are covered by positive and negative tests.
- Expired offers are excluded deterministically.
- Mixed public/internal documents are rejected.
- The 30 regression questions map to the intended access levels and categories.
- No fixture or test path depends on structured sales, stock, kitty, or customer documents.
