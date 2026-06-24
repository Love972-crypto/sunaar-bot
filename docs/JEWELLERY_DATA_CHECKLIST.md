# Jewellery Data Checklist

Use this guide to prepare Sunaar Bot business intelligence data.

## Core Files

- `sales.xlsx` or `sales.csv`
- `stock.xlsx` or `stock.csv`
- `kitty.xlsx` or `kitty.csv`
- `customers.xlsx` or `customers.csv`
- Optional: vendors, products, staff/RSO, offers, footfall, complaints, CRM leads.

## Sales Columns

Recommended columns:

- date or bill_date
- invoice_id or bill_no
- showroom or branch
- customer_id or phone
- category
- sub_category
- product_type
- metal
- diamond_weight
- gross_weight
- net_weight
- quantity
- sale_amount
- discount
- making_charge
- salesperson or RSO
- vendor
- stock_item_id or barcode/tag_no

## Stock Columns

- stock_item_id or barcode/tag_no
- category
- sub_category
- showroom
- vendor
- purchase_date or inward_date
- age_days
- cost
- mrp
- status
- last_movement_date

## Kitty Columns

- customer_id or phone
- plan_name
- start_date
- installment_amount
- paid_months
- pending_months
- maturity_date
- converted_to_purchase
- purchase_amount

## Customer Columns

- customer_id
- name
- phone
- city
- showroom
- first_purchase_date
- last_purchase_date
- total_purchase_amount
- visit_count

## Extra Data That Helps

- Offer calendar with start/end dates and category.
- Festival/event calendar.
- Showroom master list.
- Staff/RSO master list.
- Product category mapping.
- Vendor master list.
- Lead source and campaign data.
- Complaint and service records.
- Footfall data by date/showroom.

## Upload Flow

Use Internal mode, then upload business Excel/CSV in the Business Data panel. Choose one type: `sales`, `stock`, `kitty`, or `customers`.
