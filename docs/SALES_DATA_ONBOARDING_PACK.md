# Sales Data Onboarding Pack

Use this pack when onboarding 4-5 years of jewellery sales data from Excel or CSV files. It defines the minimum sales schema, accepted column aliases, validation rules, common bad-data cases, and example analytics questions Sunaar Bot should be able to answer after upload.

## File Scope

Accepted files:

- `sales.xlsx`
- `sales.csv`
- One workbook with one sales sheet, or one file per financial year.
- Monthly files are acceptable if filenames include month and year.

Recommended history:

- Minimum: 24 months.
- Preferred: 4-5 complete financial years.
- Best result: sales history plus showroom master, staff master, product category mapping, and festival or offer calendar.

Do not mix sales, stock, kitty, customer master, or vendor master rows in the same sheet. Sales rows should represent billed or returned sales transactions only.

## Required Columns

Each row should represent one invoice line item. If the source file has only invoice-level totals, provide one row per invoice and leave product-specific fields blank where not available.

| Canonical column | Required | Accepted aliases | Expected values |
| --- | --- | --- | --- |
| `bill_date` | Yes | `date`, `invoice_date`, `sale_date`, `billing_date`, `bill_dt`, `doc_date` | Valid date in `YYYY-MM-DD`, `DD-MM-YYYY`, `DD/MM/YYYY`, or Excel serial date |
| `invoice_id` | Yes | `invoice_no`, `bill_no`, `bill_number`, `voucher_no`, `receipt_no`, `tax_invoice_no`, `doc_no` | Stable bill identifier, unique with `line_id` if line-level |
| `showroom` | Yes | `branch`, `store`, `location`, `outlet`, `showroom_name`, `store_name` | Standard showroom name or code |
| `line_id` | Preferred | `line_no`, `item_line`, `sr_no`, `row_no`, `sequence_no` | Line number within invoice |
| `category` | Yes | `product_category`, `item_category`, `department`, `main_category`, `segment` | Jewellery category such as gold, diamond, silver, platinum, gemstone |
| `sub_category` | Preferred | `subcategory`, `sub_cat`, `product_subcategory`, `item_group`, `ornament_type` | Ring, chain, bangle, necklace, earrings, bracelet, pendant, coin, set |
| `product_type` | Preferred | `item_type`, `design_type`, `product`, `item_name`, `sku_type` | Product type or design family |
| `metal` | Preferred | `metal_type`, `metal_name`, `purity_metal`, `karat_metal` | Gold, silver, platinum, rose gold, white gold |
| `purity` | Preferred | `karat`, `kt`, `carat`, `gold_purity`, `metal_purity` | 14K, 18K, 22K, 24K, 925, 950 |
| `gross_weight` | Yes for weight sales | `gross_wt`, `g_wt`, `gw`, `gross_weight_gm`, `gross_weight_grams` | Non-negative grams |
| `net_weight` | Preferred | `net_wt`, `n_wt`, `nw`, `net_weight_gm`, `gold_weight`, `metal_weight` | Non-negative grams, not greater than gross weight |
| `diamond_weight` | Required for diamond items | `dia_wt`, `diamond_wt`, `dwt`, `diamond_ct`, `stone_carat`, `ct` | Non-negative carats |
| `stone_weight` | Optional | `gemstone_weight`, `color_stone_weight`, `stone_wt`, `cs_wt` | Non-negative carats or grams, unit must be known |
| `quantity` | Yes | `qty`, `pcs`, `pieces`, `no_of_pieces`, `item_qty` | Positive for sales, negative for returns if returns are separate rows |
| `sale_amount` | Yes | `net_amount`, `bill_amount`, `invoice_amount`, `sales_value`, `taxable_plus_tax`, `amount`, `total_amount` | Final customer-paid amount after discount and tax unless otherwise documented |
| `gross_amount` | Preferred | `mrp`, `tag_price`, `list_price`, `before_discount_amount`, `base_amount` | Amount before discount |
| `discount` | Preferred | `discount_amount`, `disc`, `scheme_discount`, `offer_discount`, `manual_discount` | Non-negative for sales |
| `making_charge` | Preferred | `making`, `mc`, `making_amount`, `labour`, `labour_charge`, `wastage_amount` | Non-negative amount |
| `tax_amount` | Preferred | `gst`, `igst`, `cgst_sgst`, `tax`, `vat` | Non-negative amount |
| `salesperson` | Preferred | `rso`, `staff`, `sales_executive`, `salesman`, `employee`, `consultant` | Staff name or code |
| `customer_id` | Preferred | `cust_id`, `member_id`, `party_id`, `account_id`, `loyalty_id` | Stable customer identifier where available |
| `customer_phone` | Optional | `phone`, `mobile`, `mobile_no`, `contact_no`, `customer_mobile` | Normalized 10-15 digit phone, no formatting needed |
| `stock_item_id` | Preferred | `barcode`, `tag_no`, `item_code`, `sku`, `style_no`, `design_no`, `certificate_no` | Tag, SKU, design, or certificate reference |
| `vendor` | Optional | `vendor_name`, `supplier`, `karigar`, `manufacturer`, `brand` | Supplier, brand, or karigar name |
| `return_flag` | Preferred | `is_return`, `sale_return`, `transaction_type`, `bill_type`, `doc_type` | `sale`, `return`, `exchange`, `cancelled` |

## Strongly Recommended Derived Fields

Provide these if your source system already has them. If not, they can be derived during analysis when the base columns are clean.

| Column | Why it helps |
| --- | --- |
| `financial_year` | Speeds year-over-year comparisons across Indian financial years. |
| `month` | Supports monthly trend and seasonality analysis. |
| `weekday` | Helps showroom staffing and weekday/weekend comparison. |
| `occasion` | Tags Diwali, Akshaya Tritiya, wedding season, Valentine, or local events. |
| `offer_name` | Separates organic sales from campaign-driven sales. |
| `diamond_quality` | Enables diamond trend analysis by clarity, color, or certification band. |
| `diamond_shape` | Helps track solitaire and shape preferences. |
| `price_band` | Supports affordable, mid, premium, and high-value sales analysis. |

## Validation Rules

Run these checks before uploading sales files.

### File Rules

- File must open in Excel or a standard CSV parser without password protection.
- Header row must be present and should be the first non-empty row.
- Column names must be unique after trimming spaces and case normalization.
- Do not use merged cells, subtotals, hidden header rows, or report title rows inside the table.
- Each sheet should contain one data table only.
- Dates should cover the intended 4-5 year period without unexplained month gaps.

### Identity Rules

- `invoice_id` is required on every non-empty row.
- `bill_date`, `invoice_id`, `showroom`, `category`, `quantity`, and `sale_amount` cannot be blank.
- For line-level files, `invoice_id` plus `line_id` should be unique.
- For invoice-level files, `invoice_id` should be unique unless split by payment mode is intentionally documented.
- `showroom` names should map to one standard spelling per location.
- `salesperson` should use a stable staff code or one spelling per person.

### Numeric Rules

- `quantity` must be positive for normal sales.
- Return rows should either use negative `quantity` and negative `sale_amount`, or a `return_flag`; do not mix conventions without documentation.
- `sale_amount` must be numeric after removing currency symbols and commas.
- `discount`, `making_charge`, and `tax_amount` cannot be negative for normal sales.
- `gross_weight`, `net_weight`, `diamond_weight`, and `stone_weight` cannot be negative.
- `net_weight` should not exceed `gross_weight`.
- Diamond rows should have `diamond_weight` greater than zero, unless the category mapping says the item is diamond-look or non-diamond.
- Gold, silver, and platinum rows should usually have either `gross_weight` or `net_weight`.

### Date Rules

- `bill_date` cannot be in the future.
- `bill_date` should not be before the showroom started operations unless it is migrated legacy data.
- Date formats must be consistent within a file.
- Excel serial dates should be converted or clearly documented.
- Cancelled invoices should be excluded or marked with `return_flag = cancelled`.

### Amount Rules

- `sale_amount` should usually be greater than zero for sales.
- If `gross_amount`, `discount`, `tax_amount`, and `sale_amount` are provided, the relationship must be documented because ERP systems differ on whether tax is included.
- Very high discounts should be reviewed. Start with any row where discount is more than 40% of `gross_amount`.
- Zero-value rows should be marked as repairs, samples, adjustments, cancellations, or excluded from sales analysis.
- Exchange transactions should document whether old-gold value is included in `sale_amount`.

### Category Rules

- Category and sub-category values should be standardized before upload.
- Avoid mixing metal and category in the same field, such as `22K Gold Ring` as category. Split into `purity`, `metal`, and `sub_category`.
- Diamond trend analysis needs `category`, `sub_category`, `diamond_weight`, and preferably `diamond_quality` or `diamond_shape`.
- Showroom trend analysis needs clean `showroom`, `bill_date`, and `sale_amount`.

## Common Bad-Data Cases

| Bad case | Example | Fix |
| --- | --- | --- |
| Report title row above headers | `Sales Report FY 2023` before columns | Remove title rows so headers are first. |
| Merged showroom cells | Showroom shown once for many rows | Fill showroom value down for every row. |
| Mixed date formats | `04/05/2023` and `2023-05-04` | Convert to one explicit format. |
| Ambiguous date locale | `03/04/2022` | Confirm whether this is 3 April or 4 March. |
| Currency symbols in amounts | `Rs. 1,25,000` | Store as numeric `125000`. |
| Weight units mixed | Some rows grams, some milligrams | Convert to grams and document conversion. |
| Diamond carats stored as grams | `0.2 g` in diamond column | Convert to carats or add clear unit column. |
| Invoice totals repeated on every line | Same bill total repeated for each item | Provide line amount or mark file as invoice-level. |
| Subtotal and grand total rows | `Grand Total` row in category | Remove totals before upload. |
| Cancelled bills included as sales | Amount present for cancelled invoice | Remove or mark `return_flag = cancelled`. |
| Returns mixed as positive sales | Return bill has positive amount | Use negative amount or clear return flag. |
| Inconsistent showroom names | `Main`, `Main Branch`, `Main Br.` | Map to one showroom name. |
| Staff names with variants | `R Kumar`, `Rahul K`, `Rahul Kumar` | Map to one salesperson code. |
| Category drift over years | `Diamond Jewellery`, `Diamonds`, `Dia Jwl` | Create category mapping before analysis. |
| Blank product category | Category missing for old ERP rows | Backfill from item code, SKU, or product description. |
| Phone numbers as customer IDs | `98765 43210` with spaces | Normalize phone separately from `customer_id`. |
| GST columns split inconsistently | CGST/SGST in some years, GST in others | Combine to `tax_amount` or retain both with documentation. |
| Old-gold exchange netted silently | Sale amount after exchange deduction | Add exchange notes or separate exchange value. |
| Duplicate exported files | Same invoice appears in yearly and monthly file | Deduplicate by invoice and line identity. |
| Manual adjustment rows | `Adjustment`, `Round Off`, `Scheme` as item | Mark adjustment type or exclude from product analytics. |

## Upload Preparation Checklist

- Confirm whether each row is invoice-level or line-item-level.
- Confirm whether `sale_amount` includes tax.
- Confirm how returns, exchanges, and cancellations are represented.
- Confirm whether discounts are item-level or bill-level.
- Confirm whether diamond weight is in carats.
- Confirm whether gold and metal weight is in grams.
- Confirm the canonical showroom list.
- Confirm the category and sub-category mapping.
- Confirm the staff or RSO mapping.
- Confirm the date range and missing months.
- Save the cleaned file as `.xlsx` or UTF-8 `.csv`.
- Keep one untouched original export for audit.

## Example Analytics Questions

These questions should be supported after clean sales onboarding.

1. Which showroom had the highest sales amount in each financial year?
2. How did monthly sales trend over the last 4-5 years by showroom?
3. Which months repeatedly show peak jewellery demand?
4. How did Akshaya Tritiya, Diwali, and wedding-season months compare against normal months?
5. Which showroom grew fastest year over year?
6. Which showroom has the highest average bill value?
7. Which showroom sells the most diamond jewellery by value and by carat weight?
8. Which categories contributed most to total sales in each year?
9. Which sub-categories are gaining or losing share over time?
10. Are rings, bangles, necklaces, or earrings driving more repeat seasonal demand?
11. What is the sales mix between gold, diamond, silver, and platinum?
12. Which purity bands, such as 18K and 22K, are growing fastest?
13. What are the top-selling product types by showroom?
14. Which salesperson or RSO has the highest sales value, average bill value, and conversion to diamond sales?
15. Which discount bands are associated with higher sales volume?
16. Are high-discount transactions concentrated in specific showrooms, categories, or staff?
17. What is the trend in diamond carat sales by month and showroom?
18. Which diamond shapes or quality bands are becoming more popular?
19. How do return and exchange rates vary by showroom, category, and month?
20. Which showroom-category combinations should receive more campaign focus next quarter?

## Handoff Notes For The Data Team

Before final upload, record these decisions in the project notes:

- Source system name and export date.
- Whether the file is invoice-level or line-item-level.
- Amount definition: before tax, after tax, after discount, or net of exchange.
- Return convention: negative rows, separate return type, or excluded.
- Standard showroom, category, sub-category, and salesperson mappings.
- Any missing years, months, or known migration issues.
