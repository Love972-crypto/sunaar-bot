# Stock Data Onboarding Pack

Use this pack to prepare jewellery stock Excel or CSV files for Sunaar Bot analytics. It is focused only on stock inventory data: item identity, product attributes, location, value, movement, and availability.

## File Scope

Accepted stock files:

- `stock.xlsx`
- `stock.csv`
- `inventory.xlsx`
- `inventory.csv`

Recommended grain: one row per unique stock item, barcode, tag, SKU, or lot at one showroom.

Do not mix sales bills, kitty plans, customer profiles, or campaign data into the stock file. If a workbook has multiple sheets, keep the stock sheet clearly named `stock`, `inventory`, or `current_stock`.

## Required Columns

| Required field | Purpose | Example |
| --- | --- | --- |
| `stock_item_id` | Unique internal stock item identifier | `STK-2026-00091` |
| `barcode` | Barcode, tag number, RFID, or label printed on the item | `BR-22K-44910` |
| `showroom` | Current showroom, branch, or vault location | `South Extension` |
| `category` | High-level jewellery category | `Gold Jewellery` |
| `sub_category` | More specific category | `Bangles` |
| `product_type` | Commercial product type or design family | `Antique Kada` |
| `metal` | Metal or primary material | `Gold` |
| `purity` | Metal purity | `22K` |
| `gross_weight` | Total item weight | `32.560` |
| `net_weight` | Metal weight after stones or deductions | `31.840` |
| `quantity` | Number of pieces represented by the row | `1` |
| `inward_date` | Date item entered stock | `2026-01-14` |
| `cost` | Landed cost or purchase cost | `184500` |
| `mrp` | Current selling price or tag price | `226000` |
| `status` | Current inventory status | `available` |

## Recommended Columns

| Recommended field | Purpose | Example |
| --- | --- | --- |
| `vendor` | Vendor, karigar, supplier, or manufacturing source | `Arihant Jewels` |
| `collection` | Collection, campaign, or design line | `Wedding 2026` |
| `design_no` | Design reference number | `DK-911` |
| `size` | Ring size, bangle size, chain length, or other fit marker | `2.6` |
| `stone_type` | Diamond, polki, gemstone, kundan, none, etc. | `Diamond` |
| `diamond_weight` | Diamond carat weight | `0.72` |
| `stone_weight` | Non-diamond stone weight | `1.400` |
| `making_charge` | Making charge value or rate | `18500` |
| `last_movement_date` | Latest transfer, memo, hold, repair, or sale-related movement date | `2026-05-22` |
| `last_sale_date` | Latest sale date if the row represents a replenishable SKU or lot | `2026-06-02` |
| `last_transfer_date` | Latest inter-branch transfer date | `2026-04-19` |
| `reserved_for` | Customer, order, memo, or hold reference | `ORD-10041` |
| `image_url` | Optional product image URL or storage path | `https://...` |
| `remarks` | Short operational note | `Needs tag reprint` |

## Header Aliases

Use these aliases when source systems export different names. Normalize aliases to the required or recommended field before final analysis.

| Canonical field | Accepted aliases |
| --- | --- |
| `stock_item_id` | `stock_id`, `item_id`, `inventory_id`, `sku_id`, `item_code`, `product_id` |
| `barcode` | `tag_no`, `tag_number`, `label_no`, `rfid`, `bar_code`, `sku`, `stock_code` |
| `showroom` | `branch`, `store`, `location`, `outlet`, `warehouse`, `vault` |
| `category` | `item_category`, `main_category`, `department`, `jewellery_category` |
| `sub_category` | `subcategory`, `sub_cat`, `article`, `article_group`, `ornament_type` |
| `product_type` | `product`, `style`, `design_type`, `item_type`, `model` |
| `metal` | `material`, `metal_type`, `primary_metal` |
| `purity` | `karat`, `carat`, `kt`, `metal_purity` |
| `gross_weight` | `gross_wt`, `gw`, `gross_weight_gms`, `gross_weight_grams` |
| `net_weight` | `net_wt`, `nw`, `net_weight_gms`, `net_weight_grams` |
| `quantity` | `qty`, `pcs`, `pieces`, `stock_qty`, `on_hand_qty` |
| `inward_date` | `purchase_date`, `receipt_date`, `grn_date`, `entry_date`, `stock_in_date` |
| `cost` | `purchase_cost`, `landed_cost`, `inventory_value`, `cost_price`, `cp` |
| `mrp` | `selling_price`, `tag_price`, `retail_price`, `price`, `sp` |
| `status` | `stock_status`, `availability`, `item_status`, `inventory_status` |
| `vendor` | `supplier`, `karigar`, `manufacturer`, `vendor_name` |
| `collection` | `line`, `range`, `campaign`, `theme` |
| `design_no` | `design_number`, `design_code`, `style_code`, `model_no` |
| `diamond_weight` | `diamond_wt`, `dia_wt`, `ct`, `carat_weight` |
| `stone_weight` | `stone_wt`, `gem_weight`, `other_stone_wt` |
| `last_movement_date` | `movement_date`, `last_txn_date`, `last_activity_date`, `last_updated_date` |

## Validation Rules

### File-Level Rules

- File must be CSV or XLSX.
- First row should contain headers.
- Each row should represent stock at item, barcode, tag, SKU, or lot level.
- Required fields must be present either by canonical field name or accepted alias.
- Do not include merged cells, subtotal rows, blank header columns, password protection, or formulas that hide raw values.
- Dates should be actual dates or consistently formatted as `YYYY-MM-DD`, `DD-MM-YYYY`, or `DD/MM/YYYY`.
- Numeric fields should not contain currency symbols, commas, units, or text such as `grams`.

### Row-Level Rules

| Field | Rule |
| --- | --- |
| `stock_item_id` | Required when `barcode` is missing. Must not be blank for more than 1 percent of rows. |
| `barcode` | Required when `stock_item_id` is missing. Duplicate barcodes are allowed only when rows represent lots or multiple locations. |
| `showroom` | Required. Must match a known showroom, branch, warehouse, or vault name. |
| `category` | Required. Should map to an approved category list such as gold, diamond, silver, platinum, gemstone, coins, or watches. |
| `sub_category` | Required. Should not repeat the category unless no finer grouping exists. |
| `metal` | Required for jewellery and bullion rows. Use clear values such as `Gold`, `Silver`, `Platinum`, `Diamond`, `Gemstone`, or `Mixed`. |
| `purity` | Required for metal rows. Valid examples: `14K`, `18K`, `22K`, `24K`, `925`, `950`. |
| `gross_weight` | Required. Must be a non-negative number. |
| `net_weight` | Required for metal items. Must be a non-negative number and should not exceed `gross_weight` unless business rules allow it. |
| `quantity` | Required. Must be greater than zero for available stock. |
| `inward_date` | Required. Must not be in the future. |
| `cost` | Required. Must be zero or positive. |
| `mrp` | Required. Must be zero or positive and should usually be greater than or equal to `cost`. |
| `status` | Required. Use controlled values: `available`, `reserved`, `sold`, `transferred`, `repair`, `memo`, `returned`, `inactive`. |
| `last_movement_date` | Optional but recommended. Must not be earlier than `inward_date` or later than the upload date. |

### Cross-Field Rules

- `age_days` should equal upload date minus `inward_date` if the file includes `age_days`.
- If `status` is `sold`, `quantity` should usually be `0` or the item should be excluded from current stock.
- If `status` is `reserved`, `reserved_for` should be populated.
- If `diamond_weight` is greater than zero, `stone_type` should identify diamond or mixed stones.
- If `stone_type` is `none`, `diamond_weight` and `stone_weight` should be blank or zero.
- If the same `barcode` appears in multiple showrooms with `available` status, verify whether it is a legitimate lot split or a duplication error.
- `mrp - cost` should not be negative unless the item is explicitly marked as markdown, liquidation, damaged, or management-approved exception.

## Stock Analytics Definitions

### Stock Age

`stock_age_days = upload_date - inward_date`

If `inward_date` is unavailable but `purchase_date` or `receipt_date` exists, use that date as the age base.

### Aging Buckets

| Bucket | Definition | Use |
| --- | --- | --- |
| `new` | `0-30` days old | Fresh arrivals and launch stock |
| `fresh` | `31-90` days old | Normal current stock |
| `maturing` | `91-180` days old | Watch list for merchandising |
| `aged` | `181-365` days old | Review for promotion, transfer, or display change |
| `dead_stock` | More than `365` days old | Priority clearance or management review |

### Slow-Moving Stock

An item is slow-moving when it meets any of these conditions:

- Age is more than `180` days and status is still `available`.
- No stock movement in the last `90` days, based on `last_movement_date`.
- Category sell-through is below `20 percent` over the last `90` days and the item is older than its category average.
- Item has been transferred or displayed multiple times without sale or reservation.

For premium bridal, high-ticket, or custom-design stock, use `270` days instead of `180` days if the business normally has longer sales cycles.

### Fast-Moving Stock

A SKU, design, category, or sub-category is fast-moving when it meets any of these conditions:

- Sold or reserved within `30` days of inward date.
- Replenishable SKU has sold at least `2` times in the last `60` days.
- Sell-through rate is `60 percent` or higher within the first `90` days.
- Category has low current stock cover compared with recent sales pace.

### Stock Cover

`stock_cover_days = current_available_quantity / average_daily_sales_quantity`

Use this only when sales data is joined later. For a stock-only file, calculate stock concentration and aging instead.

### Stock Value

`stock_value_at_cost = sum(cost * quantity)`

`stock_value_at_mrp = sum(mrp * quantity)`

For one-row-per-item files, quantity is usually `1`.

## Pre-Upload Checklist

- Required fields are present or available through aliases.
- Barcodes or stock item IDs are unique enough to identify items.
- Showroom names are standardized.
- Category and sub-category names are consistent.
- Weight and price fields are numeric.
- Dates are valid and not in the future.
- Status values use the controlled list.
- Current stock excludes sold or inactive historical rows unless the upload is intentionally historical.
- The file contains no hidden sheets or unrelated data tabs.
- A small sample of rows has been checked against the physical stock register.

## Stock Analytics Questions

1. What is the total stock value at cost and at MRP by showroom?
2. Which showroom has the highest aged stock value?
3. Which categories have the largest number of items older than 180 days?
4. Which vendors contribute the most slow-moving stock?
5. Which sub-categories have the highest average stock age?
6. Which items have been available for more than 365 days?
7. Which high-MRP items are still unsold after 180 days?
8. Which showroom has the highest concentration of gold stock by weight?
9. Which showroom has the highest diamond stock value?
10. Which purity mix dominates current stock by showroom?
11. Which categories have too much stock value compared with item count?
12. Which items have missing or suspicious weights?
13. Which items have MRP lower than cost?
14. Which reserved items have no customer or order reference?
15. Which duplicate barcodes need operational review?
16. Which vendors have the newest stock contribution in the last 30 days?
17. Which collections have the highest stock value still available?
18. Which product types are candidates for inter-branch transfer?
19. Which items need promotion, display refresh, or markdown review?
20. What are the top replenishment opportunities when stock joins with sales velocity?

## Sample Header Row

```csv
stock_item_id,barcode,showroom,category,sub_category,product_type,metal,purity,gross_weight,net_weight,quantity,inward_date,cost,mrp,status,vendor,collection,design_no,stone_type,diamond_weight,stone_weight,last_movement_date,reserved_for,remarks
```
