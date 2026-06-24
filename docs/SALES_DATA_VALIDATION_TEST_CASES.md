# Sales Data Validation Test Cases

Use these test cases to review cleaned sales Excel or CSV files before onboarding 4-5 years of jewellery sales data.

## Required Header Tests

| Test | Pass condition |
| --- | --- |
| Required sales headers are present | File has aliases for `bill_date`, `invoice_id`, `showroom`, `category`, `quantity`, and `sale_amount`. |
| Header names are usable | Headers are not blank, duplicated, merged, or spread across multiple rows. |
| Sales-only file | Rows contain sales, returns, exchanges, or cancellations only. |
| Alias mapping is documented | Each source header maps to one canonical sales column. |

## Row-Level Validation Tests

| Test | Pass condition |
| --- | --- |
| Required fields are populated | No blank `bill_date`, `invoice_id`, `showroom`, `category`, `quantity`, or `sale_amount` on transaction rows. |
| Dates parse cleanly | Every `bill_date` converts to a real calendar date and no date is in the future. |
| Invoice identity is stable | `invoice_id` is unique for invoice-level files, or `invoice_id` plus `line_id` is unique for line-level files. |
| Amounts are numeric | Amount fields contain numeric values after removing formatting such as commas and currency symbols. |
| Weights are numeric | Weight fields contain numeric values and use documented units. |
| Quantity convention is clear | Normal sales are positive and return behavior is documented. |
| Showrooms are standardized | Every showroom maps to an approved showroom name. |
| Categories are standardized | Every category maps to the approved jewellery category list. |

## Business Logic Tests

| Test | Pass condition |
| --- | --- |
| Net weight check | `net_weight` is not greater than `gross_weight`. |
| Diamond item check | Diamond category rows have `diamond_weight` greater than zero unless documented as an exception. |
| Sale amount check | Normal sale rows have `sale_amount` greater than zero. |
| Discount check | Discount is non-negative and high-discount rows are reviewed. |
| Tax check | Tax amount is non-negative and tax inclusion in `sale_amount` is documented. |
| Return check | Returns are consistently negative or consistently marked by `return_flag`. |
| Cancellation check | Cancelled invoices are excluded or marked as cancelled. |
| Duplicate check | Duplicate invoice lines from repeated exports are removed. |

## Trend Readiness Tests

| Test | Pass condition |
| --- | --- |
| Date coverage | The file covers the intended 4-5 years with no unexplained missing months. |
| Showroom trend readiness | `bill_date`, `showroom`, and `sale_amount` are clean enough for monthly showroom trends. |
| Category trend readiness | `bill_date`, `category`, `sub_category`, and `sale_amount` are clean enough for category trends. |
| Diamond trend readiness | Diamond rows have usable `diamond_weight` and preferably quality, shape, or certificate fields. |
| Staff trend readiness | `salesperson` or RSO values are standardized if staff analytics are expected. |
| Offer trend readiness | Offer or occasion fields are present if campaign analytics are expected. |

## Sample Rejection Reasons

Reject or return the file for cleanup when:

- Header row is missing or unclear.
- Sales rows are mixed with stock, kitty, customer master, or vendor master rows.
- Required columns cannot be mapped to canonical sales fields.
- More than 2% of transaction rows are missing `bill_date`, `invoice_id`, `showroom`, `category`, `quantity`, or `sale_amount`.
- Dates cannot be parsed reliably because the date locale is ambiguous.
- Invoice totals are repeated on every line without a line amount.
- Return, exchange, or cancellation handling is unknown.
- Showroom or category values are too inconsistent for trend analysis.

## Sample Acceptance Note

When a file passes validation, record:

- File name and date received.
- Year range covered.
- Row level: invoice-level or line-item-level.
- Amount definition.
- Return convention.
- Known exceptions accepted.
- Canonical alias mapping used.
