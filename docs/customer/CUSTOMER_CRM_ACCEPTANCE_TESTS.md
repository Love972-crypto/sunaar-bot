# Customer and CRM Onboarding Acceptance Tests

Use these tests to review a customer or CRM onboarding file before it is approved for ingestion.

## Required Field Tests

| Test | Pass condition |
| --- | --- |
| Required columns | File contains `customer_id`, `full_name`, `mobile_number`, `created_date`, `source_channel`, `customer_status`, `consent_status`, and `last_interaction_date`, or documented aliases for each. |
| Stable identifier | `customer_id` is present, non-empty, and unique within the file. |
| Contact normalization | `mobile_number` is present and consistently formatted. |
| Date consistency | All date fields use one documented format. |
| Consent coverage | `consent_status` is populated for every record. |

## Privacy Tests

| Test | Pass condition |
| --- | --- |
| Access level | Files with phone, email, birthday, anniversary, address, or notes are restricted to manager, owner, or admin-only access. |
| Sensitive exclusions | Aadhaar, PAN, payment card, bank, and raw KYC fields are absent. |
| Sample masking | Example rows and screenshots mask phone numbers and emails. |
| Notes hygiene | Free-text notes do not contain unnecessary personal, health, financial, or family details. |
| Opt-out preservation | Opt-out, deletion, and consent-denied values remain intact. |

## Repeat Customer Metric Tests

| Test | Pass condition |
| --- | --- |
| Aggregate purchase fields | Purchase fields are customer-level aggregates, not sales line items. |
| Repeat flag | `repeat_customer_flag` is true only when `purchase_count >= 2`. |
| Recency metric | `days_since_last_purchase` is calculated from a documented report or ingestion date. |
| Revenue clarity | Gross and net revenue fields are labeled clearly when both are present. |
| Return handling | Return or exchange counts are customer-level counts only. |

## Segmentation Tests

| Test | Pass condition |
| --- | --- |
| Approved vocabulary | Segment fields use the values listed in the onboarding pack or document any extension. |
| Derived fields | Derived segments are marked as derived in the data dictionary or upload notes. |
| Branch consistency | Branch or showroom names are normalized before analysis. |
| Lifecycle coverage | Every record has a usable lifecycle stage or customer status. |
| Campaign readiness | Campaign segments exclude customers without valid marketing consent. |

## Sign-Off Record

Capture these details in the ingestion notes:

- Source CRM or export system
- Export date
- File owner
- Access level
- Column mapping summary
- PII exclusions confirmed
- Known data quality gaps
- Approved analytics questions supported by the file
