# Kitty Scheme Data Onboarding Pack

This pack defines how to onboard jewellery kitty, savings plan, and gold scheme data so the assistant can answer plan status, maturity, payment, conversion, and performance questions consistently.

## Scope

Use this pack for customer plan records such as monthly kitty schemes, gold savings schemes, advance purchase plans, chit-style jewellery plans, and scheme-to-purchase conversion ledgers.

Do not mix these records with sales bills, stock ledgers, or generic customer profile imports. Link to those datasets only through stable IDs such as `customer_id`, `sale_id`, or `item_id`.

## Supported Source Files

- `kitty_plans.csv`: one row per plan enrollment.
- `kitty_payments.csv`: one row per installment/payment transaction.
- `kitty_conversions.csv`: one row per mature plan conversion, redemption, cancellation settlement, or purchase adjustment.

For a first import, `kitty_plans.csv` and `kitty_payments.csv` are required. `kitty_conversions.csv` is optional until mature or closed plans exist.

## File 1: kitty_plans.csv

Each row represents one enrolled kitty/scheme account.

| Required | Column | Type | Description |
| --- | --- | --- | --- |
| Yes | `plan_id` | text | Unique scheme account ID. Must not change across imports. |
| Yes | `customer_id` | text | Stable customer ID from the customer master or source system. |
| Yes | `customer_name` | text | Customer display name captured at enrollment. |
| Yes | `scheme_name` | text | Name of the kitty/savings scheme. |
| Yes | `scheme_type` | enum | `monthly_kitty`, `gold_savings`, `advance_purchase`, `chit`, `custom`. |
| Yes | `start_date` | date | Enrollment date in `YYYY-MM-DD`. |
| Yes | `installment_amount` | number | Expected installment amount per period. |
| Yes | `installment_frequency` | enum | `monthly`, `weekly`, `daily`, `quarterly`, `custom`. |
| Yes | `tenure_installments` | integer | Number of installments expected before maturity. |
| Yes | `plan_status` | enum | `active`, `matured`, `redeemed`, `cancelled`, `defaulted`, `paused`. |
| No | `mobile` | text | Customer mobile number for matching and outreach. |
| No | `branch_id` | text | Store/branch where the plan was opened. |
| No | `salesperson_id` | text | Staff member who opened the plan. |
| No | `nominee_name` | text | Nominee listed on the plan. |
| No | `expected_maturity_date` | date | Expected maturity date if source system provides it. |
| No | `bonus_type` | enum | `merchant_installment`, `discount`, `gold_weight`, `cashback`, `none`, `custom`. |
| No | `bonus_value` | number | Bonus amount, percentage, weight, or count based on `bonus_type`. |
| No | `metal_preference` | enum | `gold`, `silver`, `diamond`, `platinum`, `mixed`, `unknown`. |
| No | `target_purchase_category` | text | Intended purchase category, if captured. |
| No | `created_at` | datetime | Source record creation timestamp. |
| No | `updated_at` | datetime | Source record update timestamp. |
| No | `source_system` | text | POS, ERP, sheet, or migration source name. |

## File 2: kitty_payments.csv

Each row represents one installment or adjustment against a kitty plan.

| Required | Column | Type | Description |
| --- | --- | --- | --- |
| Yes | `payment_id` | text | Unique payment transaction ID. |
| Yes | `plan_id` | text | Existing `plan_id` from `kitty_plans.csv`. |
| Yes | `payment_date` | date | Payment date in `YYYY-MM-DD`. |
| Yes | `amount_paid` | number | Amount received for this payment row. |
| Yes | `payment_status` | enum | `paid`, `failed`, `reversed`, `adjusted`, `waived`. |
| No | `installment_number` | integer | Installment sequence number, if source system tracks it. |
| No | `due_date` | date | Due date for this installment. |
| No | `payment_mode` | enum | `cash`, `card`, `upi`, `bank_transfer`, `cheque`, `wallet`, `adjustment`, `other`. |
| No | `receipt_number` | text | Receipt or voucher number. |
| No | `collected_by` | text | Staff ID/name that collected the amount. |
| No | `late_fee_amount` | number | Late fee collected, if any. |
| No | `discount_amount` | number | Discount or waiver applied to the installment. |
| No | `remarks` | text | Source remarks. |
| No | `created_at` | datetime | Source record creation timestamp. |
| No | `updated_at` | datetime | Source record update timestamp. |

## File 3: kitty_conversions.csv

Each row represents plan closure, purchase conversion, redemption, cancellation settlement, or carry-forward adjustment.

| Required | Column | Type | Description |
| --- | --- | --- | --- |
| Yes | `conversion_id` | text | Unique conversion/redemption/settlement ID. |
| Yes | `plan_id` | text | Existing `plan_id` from `kitty_plans.csv`. |
| Yes | `conversion_date` | date | Date of maturity conversion, redemption, cancellation, or settlement. |
| Yes | `conversion_status` | enum | `converted`, `redeemed`, `cancelled_settled`, `carried_forward`, `expired`. |
| No | `sale_id` | text | Linked sale bill ID, when the plan converts to purchase. |
| No | `invoice_number` | text | Linked invoice/bill number. |
| No | `principal_value` | number | Customer-paid principal applied at closure. |
| No | `bonus_value_applied` | number | Merchant bonus, discount, or benefit applied. |
| No | `total_value_applied` | number | Total value applied to purchase or settlement. |
| No | `metal_weight_applied` | number | Metal weight benefit applied, if tracked. |
| No | `purchase_category` | text | Final purchase category. |
| No | `settlement_amount` | number | Cash or account settlement amount for non-purchase closure. |
| No | `closure_reason` | text | Reason for cancellation, expiry, or early settlement. |
| No | `handled_by` | text | Staff ID/name that handled closure. |

## Common Column Aliases

Normalize these source headers to canonical columns before validation.

| Canonical Column | Accepted Aliases |
| --- | --- |
| `plan_id` | `kitty_id`, `scheme_id`, `account_no`, `account_number`, `plan_no`, `membership_no`, `passbook_no` |
| `customer_id` | `cust_id`, `member_id`, `client_id`, `party_id`, `ledger_id` |
| `customer_name` | `cust_name`, `member_name`, `client_name`, `party_name`, `name` |
| `scheme_name` | `kitty_name`, `plan_name`, `scheme`, `gold_scheme`, `savings_plan` |
| `scheme_type` | `plan_type`, `kitty_type`, `scheme_category`, `type` |
| `start_date` | `opening_date`, `enrollment_date`, `join_date`, `scheme_start`, `date_opened` |
| `installment_amount` | `monthly_amount`, `emi`, `due_amount`, `inst_amount`, `subscription_amount` |
| `installment_frequency` | `frequency`, `pay_cycle`, `installment_cycle`, `periodicity` |
| `tenure_installments` | `months`, `tenure`, `duration`, `no_of_installments`, `total_instalments` |
| `plan_status` | `status`, `scheme_status`, `account_status`, `kitty_status` |
| `payment_id` | `txn_id`, `transaction_id`, `receipt_id`, `voucher_id`, `payment_no` |
| `payment_date` | `paid_on`, `receipt_date`, `txn_date`, `collection_date` |
| `amount_paid` | `paid_amount`, `receipt_amount`, `collection_amount`, `amount`, `credit` |
| `payment_status` | `txn_status`, `receipt_status`, `collection_status` |
| `due_date` | `installment_due_date`, `expected_date`, `scheduled_date` |
| `conversion_id` | `redemption_id`, `closure_id`, `settlement_id`, `adjustment_id` |
| `conversion_date` | `redemption_date`, `closure_date`, `settlement_date`, `purchase_date` |
| `sale_id` | `bill_id`, `invoice_id`, `sales_id`, `order_id` |

## Standard Value Normalization

Normalize source values before loading.

| Field | Source Values | Canonical Value |
| --- | --- | --- |
| `plan_status` | `open`, `running`, `current`, `live` | `active` |
| `plan_status` | `mature`, `completed`, `complete` | `matured` |
| `plan_status` | `closed`, `redeem`, `redeemed` | `redeemed` |
| `plan_status` | `cancel`, `cancelled`, `surrendered` | `cancelled` |
| `plan_status` | `defaulter`, `lapsed`, `overdue` | `defaulted` |
| `payment_status` | `success`, `received`, `cleared`, `collected` | `paid` |
| `payment_status` | `bounce`, `declined`, `failed` | `failed` |
| `payment_status` | `refund`, `reversal`, `void` | `reversed` |
| `payment_mode` | `gpay`, `phonepe`, `paytm`, `qr` | `upi` |
| `payment_mode` | `neft`, `rtgs`, `imps` | `bank_transfer` |
| `scheme_type` | `monthly`, `monthly saving`, `kitty` | `monthly_kitty` |
| `scheme_type` | `gold plan`, `gold saving`, `gold deposit` | `gold_savings` |

## Validation Rules

Apply these rules at import time. Rows that fail blocking rules must be rejected or quarantined before analytics refresh.

| Severity | Rule |
| --- | --- |
| Blocking | `plan_id` is required and unique in `kitty_plans.csv`. |
| Blocking | `payment_id` is required and unique in `kitty_payments.csv`. |
| Blocking | Every payment `plan_id` must exist in `kitty_plans.csv`. |
| Blocking | Every conversion `plan_id` must exist in `kitty_plans.csv`. |
| Blocking | Required dates must parse as valid `YYYY-MM-DD` dates. |
| Blocking | `installment_amount`, `amount_paid`, and monetary conversion fields cannot be negative. |
| Blocking | `tenure_installments` must be a positive integer. |
| Blocking | `payment_status`, `plan_status`, `scheme_type`, and `installment_frequency` must map to canonical values. |
| Warning | `start_date` should not be after first successful `payment_date`. |
| Warning | `expected_maturity_date` should not be before `start_date`. |
| Warning | `amount_paid` should normally equal `installment_amount` unless partial payments, advance payments, late fees, or discounts are supported. |
| Warning | Duplicate `receipt_number` within the same branch/date should be reviewed. |
| Warning | `mobile` should normalize to a valid local phone format when present. |
| Warning | `plan_status = active` should not have a `conversion_status` of `converted`, `redeemed`, or `cancelled_settled`. |
| Warning | Matured or redeemed plans should have at least `tenure_installments` paid-equivalent installments unless early maturity is explicitly allowed. |

## Derived Fields

Compute these fields after import for consistent question answering.

| Derived Field | Formula |
| --- | --- |
| `paid_installment_count` | Count of payment rows where `payment_status in ('paid', 'adjusted', 'waived')`. |
| `successful_paid_amount` | Sum of `amount_paid` where `payment_status in ('paid', 'adjusted')`. |
| `reversed_amount` | Sum of `amount_paid` where `payment_status = 'reversed'`. |
| `net_paid_amount` | `successful_paid_amount - reversed_amount`. |
| `expected_total_amount` | `installment_amount * tenure_installments`. |
| `remaining_installment_count` | `max(tenure_installments - paid_installment_count, 0)`. |
| `remaining_amount` | `max(expected_total_amount - net_paid_amount, 0)`. |
| `payment_completion_percent` | `net_paid_amount / expected_total_amount * 100`. |
| `expected_maturity_date_derived` | `start_date + tenure_installments` according to `installment_frequency`, unless source `expected_maturity_date` is present. |
| `days_to_maturity` | `expected_maturity_date_derived - current_date`. |
| `days_since_last_payment` | `current_date - latest successful payment_date`. |
| `overdue_installment_count` | Number of due installments up to `current_date` minus `paid_installment_count`, floored at 0. |
| `overdue_amount` | `overdue_installment_count * installment_amount`, adjusted for partial payments if supported. |
| `conversion_value` | `principal_value + bonus_value_applied`, or `total_value_applied` when supplied. |
| `bonus_realization_percent` | `bonus_value_applied / principal_value * 100`, when both values are present and principal is positive. |

## Maturity Logic

A plan is considered `matured_ready` when all conditions are true:

- `paid_installment_count >= tenure_installments`, or `net_paid_amount >= expected_total_amount`.
- `plan_status` is `active`, `matured`, or source equivalent.
- No conversion row exists with `conversion_status in ('converted', 'redeemed', 'cancelled_settled')`.
- The current date is on or after `expected_maturity_date_derived`, unless the scheme explicitly allows early maturity.

A plan is considered `matured_pending_conversion` when it is `matured_ready` and no purchase, redemption, settlement, or carry-forward has been recorded.

A plan is considered `converted` when a conversion row exists with `conversion_status = converted` and a linked `sale_id`, `invoice_number`, or positive `total_value_applied`.

A plan is considered `redeemed_without_purchase` when `conversion_status in ('redeemed', 'cancelled_settled')` and no linked sale/invoice exists.

## Pending and Overdue Logic

Use due installments rather than raw tenure alone to avoid marking future installments as pending.

1. Build expected installment schedule from `start_date`, `installment_frequency`, and `tenure_installments`.
2. Count schedule dates on or before `current_date` as due installments.
3. Count successful paid-equivalent rows as paid installments.
4. `pending_installment_count = max(due_installment_count - paid_installment_count, 0)`.
5. `pending_amount = max((due_installment_count * installment_amount) - net_paid_amount, 0)`.
6. If `pending_installment_count > 0`, mark `payment_state = pending`.
7. If `pending_installment_count >= 2` or `days_since_last_payment > 45` for monthly plans, mark `risk_state = overdue`.
8. If `remaining_installment_count = 0` but no conversion exists, mark `risk_state = maturity_pending`.

For custom installment schedules, import an additional schedule file or require source-provided `due_date` per payment row before computing pending status.

## Conversion Metrics

Track these metrics by branch, scheme, salesperson, month, and customer segment.

| Metric | Definition |
| --- | --- |
| Enrollment count | Number of new plans opened in the period. |
| Active plan count | Plans with status `active` and no closure conversion. |
| Collection amount | Sum of successful payment amounts in the period. |
| Collection completion rate | Successful collected amount divided by expected due amount. |
| Installment completion rate | Paid-equivalent installments divided by due installments. |
| Matured plan count | Plans satisfying maturity logic during the period. |
| Matured pending count | Matured plans without conversion/redemption/settlement. |
| Conversion count | Matured plans converted into purchases. |
| Conversion rate | Converted matured plans divided by total matured plans. |
| Conversion value | Sum of value applied to purchases from converted plans. |
| Bonus liability | Expected bonus value for active and matured-unconverted plans. |
| Bonus realized | Sum of bonus value actually applied during conversion. |
| Drop-off/default count | Plans marked defaulted or overdue beyond configured threshold. |
| Cancellation rate | Cancelled or settled-without-purchase plans divided by total plans due for closure. |
| Average plan value | Average `expected_total_amount` per enrolled plan. |
| Average realization value | Average `conversion_value` per converted plan. |
| Purchase uplift | Purchase invoice value minus kitty conversion value, where linked sale data is available. |
| Repeat plan rate | Customers who open a new plan after closure divided by closed plan customers. |

## Import Quality Checklist

- Confirm all plan, payment, and conversion IDs are stable across exports.
- Confirm whether the source counts waived installments as completed installments.
- Confirm whether advance payments should count as multiple installments or one payment row.
- Confirm whether late fees are part of customer contribution or excluded from maturity value.
- Confirm bonus rules for each `scheme_name`.
- Confirm whether cancelled plans lose bonus, principal, or both.
- Confirm timezone and accounting-day cutoff for `payment_date`.
- Confirm whether source exports include deleted or reversed payment rows.
- Confirm branch and salesperson IDs match existing admin references.
- Confirm how historical migrated plans without complete payment rows should be backfilled.

## 20 Kitty Analytics Questions

1. Which kitty schemes had the highest enrollment this month?
2. How much collection did each branch receive from kitty installments this week?
3. Which active plans have pending installments today?
4. Which customers missed two or more monthly installments?
5. Which plans are mature but not yet converted into purchases?
6. What is the total value of matured pending kitty liability?
7. Which scheme has the best maturity-to-purchase conversion rate?
8. Which salesperson opened the most plans that successfully converted?
9. How many plans are expected to mature in the next 30 days?
10. What is the expected bonus liability for all active gold savings plans?
11. Which customers paid installments in advance?
12. Which plans have payment amounts that do not match the configured installment amount?
13. What is the cancellation rate by scheme and branch?
14. What is the average purchase value after kitty conversion?
15. Which converted plans produced purchase uplift beyond the kitty value?
16. Which customers redeemed or settled without making a purchase?
17. How many active plans are at risk of default based on missed installments?
18. What is the month-wise trend of kitty collections versus expected dues?
19. Which branches have the highest matured-pending backlog?
20. Which customers closed one plan and opened another plan within 60 days?

## Example Minimal kitty_plans.csv

```csv
plan_id,customer_id,customer_name,scheme_name,scheme_type,start_date,installment_amount,installment_frequency,tenure_installments,plan_status,mobile,branch_id
KTY-1001,CUS-501,Asha Mehta,Gold 11 Plus,gold_savings,2025-07-01,5000,monthly,11,active,9876543210,BR-01
```

## Example Minimal kitty_payments.csv

```csv
payment_id,plan_id,payment_date,amount_paid,payment_status,installment_number,payment_mode,receipt_number
PAY-9001,KTY-1001,2025-07-01,5000,paid,1,upi,R-11001
```

## Example Minimal kitty_conversions.csv

```csv
conversion_id,plan_id,conversion_date,conversion_status,sale_id,principal_value,bonus_value_applied,total_value_applied,purchase_category
CON-3001,KTY-1001,2026-06-05,converted,SAL-7001,55000,5000,60000,Bangles
```
