# Customer and CRM Data Onboarding Pack

## Purpose

Use this pack when onboarding customer, lead, loyalty, appointment, campaign, or CRM export data into Sunaar Bot. It defines the expected columns, accepted aliases, privacy handling, repeat customer metrics, segmentation fields, and customer analytics questions the data should support.

Keep this pack separate from sales, stock, kitty, product, and vendor onboarding. If a CRM export includes order or inventory detail, split those fields into the correct business-area file before ingestion.

## File Scope

Accepted customer and CRM files include:

- Customer master exports
- Lead and enquiry exports
- Loyalty or membership exports
- Appointment and consultation exports
- Campaign audience exports
- WhatsApp or calling CRM summaries
- Customer preference and occasion lists

Recommended file formats are CSV or XLSX for structured records and PDF or DOCX only for supporting CRM process notes.

## Required Columns

Every structured customer or CRM file should include these fields. Use the canonical column name where possible; aliases are accepted during mapping.

| Canonical column | Required | Accepted aliases | Notes |
| --- | --- | --- | --- |
| `customer_id` | Yes | `cust_id`, `client_id`, `crm_id`, `member_id`, `contact_id` | Stable internal identifier. Do not use phone number as the only ID. |
| `full_name` | Yes | `customer_name`, `client_name`, `name`, `contact_name` | Store the customer-facing name. |
| `mobile_number` | Yes | `phone`, `phone_number`, `mobile`, `contact_number`, `whatsapp_number` | Treat as sensitive PII. Include country code when available. |
| `created_date` | Yes | `signup_date`, `lead_created_date`, `first_seen_date`, `registration_date` | Date the customer or lead entered the CRM. |
| `source_channel` | Yes | `lead_source`, `source`, `channel`, `acquisition_channel`, `campaign_source` | Examples: walk-in, WhatsApp, Instagram, referral, website, event. |
| `customer_status` | Yes | `status`, `crm_status`, `lead_status`, `lifecycle_stage` | Examples: lead, prospect, active, dormant, churn_risk, inactive. |
| `consent_status` | Yes | `marketing_consent`, `whatsapp_opt_in`, `sms_consent`, `opt_in_status` | Required before using customer data for outreach. |
| `last_interaction_date` | Yes | `last_contacted`, `last_visit_date`, `last_message_date`, `last_call_date` | Used for freshness and dormant-customer logic. |
| `assigned_owner` | Recommended | `sales_rep`, `relationship_manager`, `crm_owner`, `staff_owner` | Useful for follow-up accountability. |
| `branch_or_store` | Recommended | `store`, `location`, `showroom`, `branch_name` | Required when multi-branch analysis is needed. |

## Optional Customer Profile Columns

These fields improve personalization, segmentation, and analytics quality.

| Canonical column | Accepted aliases | Use |
| --- | --- | --- |
| `email` | `email_address`, `mail_id` | Secondary contact and deduplication signal. |
| `city` | `town`, `customer_city`, `billing_city` | Geography segmentation. |
| `state` | `province`, `region` | Regional reporting. |
| `date_of_birth` | `dob`, `birth_date`, `birthday` | Birthday campaigns; sensitive PII. |
| `anniversary_date` | `wedding_anniversary`, `anniversary` | Occasion campaigns; sensitive PII. |
| `gender` | `sex` | Optional only; avoid requiring it for service. |
| `preferred_language` | `language`, `lang` | Response and campaign language. |
| `preferred_contact_method` | `contact_preference`, `preferred_channel` | WhatsApp, call, SMS, email, in-store. |
| `customer_tags` | `tags`, `labels`, `crm_tags` | Free-form CRM labels. |
| `notes` | `remarks`, `customer_notes`, `crm_notes` | Sanitize before ingestion; avoid unnecessary PII. |

## Purchase and Repeat Customer Metrics

If customer purchase summaries are available in the CRM, provide aggregated fields only. Do not mix line-item sales or stock records into this customer file.

| Canonical column | Accepted aliases | Definition |
| --- | --- | --- |
| `first_purchase_date` | `first_order_date`, `first_bill_date` | First known purchase date. |
| `last_purchase_date` | `last_order_date`, `last_bill_date` | Most recent purchase date. |
| `purchase_count` | `order_count`, `bill_count`, `invoice_count`, `transactions` | Number of completed purchases. |
| `gross_revenue_total` | `lifetime_value`, `ltv`, `total_spend`, `total_revenue` | Total customer-level revenue before returns if known. |
| `net_revenue_total` | `net_ltv`, `net_spend`, `net_sales` | Total after returns, discounts, or cancellations if known. |
| `average_order_value` | `aov`, `avg_bill_value`, `avg_purchase_value` | `net_revenue_total / purchase_count` when possible. |
| `days_since_last_purchase` | `recency_days`, `days_since_last_order` | Calculated from ingestion date or report date. |
| `repeat_customer_flag` | `is_repeat`, `repeat_buyer`, `returning_customer` | True when `purchase_count >= 2`. |
| `repeat_purchase_rate_group` | `repeat_segment`, `frequency_band` | Example values: one_time, repeat_2_3, loyal_4_plus. |
| `return_or_exchange_count` | `returns`, `exchange_count` | Customer-level count only. |

## Segmentation Fields

Use these fields to make CRM analysis consistent across branches and campaigns.

| Segment field | Expected values or example bands |
| --- | --- |
| `lifecycle_stage` | lead, prospect, first_time_buyer, repeat_customer, loyal_customer, dormant, churn_risk |
| `recency_segment` | active_0_30, warm_31_90, cooling_91_180, dormant_181_plus |
| `frequency_segment` | no_purchase, one_time, repeat_2_3, loyal_4_plus |
| `value_segment` | low_value, mid_value, high_value, vip |
| `occasion_segment` | bridal, anniversary, birthday, festival, gifting, investment |
| `product_interest_segment` | gold, diamond, silver, gemstone, custom_design, repair_service |
| `campaign_segment` | new_lead, follow_up_due, winback, referral_candidate, vip_preview |
| `engagement_segment` | high_engagement, medium_engagement, low_engagement, unreachable |
| `price_preference_segment` | budget, standard, premium, luxury |
| `branch_segment` | primary store, nearest store, preferred showroom, online_only |

When the source CRM does not provide a segment directly, derive it during analysis and mark the segment as derived in the data dictionary.

## PII Handling

Customer files can contain sensitive personally identifiable information. Apply these rules before upload:

- Mark files with customer phone numbers, emails, birth dates, anniversaries, addresses, or private notes as `access_level = manager`, `owner`, or `admin_only`.
- Do not upload Aadhaar, PAN, payment card numbers, bank details, government IDs, or raw KYC documents unless a separate approved compliance workflow exists.
- Keep only the minimum fields needed for service, segmentation, or approved campaigns.
- Mask phone numbers in shared examples, screenshots, and test files. Example: `+91******4321`.
- Remove private health, family, financial hardship, or unrelated personal notes from `notes` before ingestion.
- Use `consent_status` to decide whether campaign or WhatsApp analytics may include a customer.
- Preserve deletion and opt-out flags when a customer requests removal from marketing lists.
- Store deduplication keys separately from public-facing analytics outputs.

## Deduplication Rules

Use these matching signals in order:

1. Exact `customer_id`
2. Exact normalized `mobile_number`
3. Exact `email`
4. Same normalized `full_name` plus same `city`
5. Same normalized `full_name` plus same `date_of_birth` or `anniversary_date`

When two records match, retain the latest `last_interaction_date`, merge non-conflicting preferences, and preserve the stricter consent value.

## Data Quality Checks

Before ingestion, validate:

- Required columns are present or mapped through aliases.
- `customer_id` is unique within the file.
- `mobile_number` is normalized and not blank.
- Dates use one consistent format, preferably `YYYY-MM-DD`.
- `consent_status` is populated for every record.
- Segment values come from the approved vocabulary or are documented.
- Revenue and purchase metrics are customer-level aggregates, not item-level sales rows.
- Test and sample customers are flagged or removed.
- Files containing PII are assigned a restricted access level.

## Example Minimal Header

```csv
customer_id,full_name,mobile_number,created_date,source_channel,customer_status,consent_status,last_interaction_date,branch_or_store,purchase_count,last_purchase_date,repeat_customer_flag,lifecycle_stage,recency_segment,value_segment
```

## 20 Customer Analytics Questions

1. How many new customers or leads were added by source channel this month?
2. Which source channels produce the highest repeat customer rate?
3. What percentage of customers have valid marketing consent?
4. Which customers are due for follow-up based on last interaction date?
5. Which customers have become dormant in the last 90, 180, and 365 days?
6. What is the repeat purchase rate by branch or showroom?
7. Which customers moved from first-time buyer to repeat customer this quarter?
8. Which high-value customers have not purchased recently?
9. What is the average order value by lifecycle stage?
10. Which product interest segments have the highest conversion potential?
11. Which campaign segment should be prioritized for winback outreach?
12. Which staff owner has the largest overdue follow-up list?
13. How many upcoming birthday or anniversary opportunities exist in the next 30 days?
14. Which city or region contributes the most active customers?
15. Which customers are referral candidates based on engagement and repeat purchase behavior?
16. Which contact method produces the highest response or visit rate?
17. Which VIP customers should receive preview or private appointment invitations?
18. Which customer records are likely duplicates and need cleanup?
19. Which segments have low consent coverage and need compliant opt-in collection?
20. What customer cohorts show improving or declining engagement over time?

## Onboarding Owner Checklist

- Confirm the file is customer or CRM scoped.
- Map source columns to canonical columns and aliases.
- Confirm PII has the correct access level.
- Confirm consent fields are present before campaign analysis.
- Confirm repeat metrics are aggregate customer metrics only.
- Confirm segmentation fields use documented values.
- Run data quality checks and record known limitations.
