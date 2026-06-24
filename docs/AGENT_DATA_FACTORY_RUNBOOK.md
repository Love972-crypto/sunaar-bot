# Sunaar Bot Agent Data Factory Runbook

## Intake Folders

Place files in:

- `data-intake/01_showroom_faq_offers`: showroom info, FAQs, offers, policies, SOPs, scripts.
- `data-intake/02_sales`: invoice-level sales Excel/CSV.
- `data-intake/03_stock`: stock, tag, aging, vendor, cost/MRP files.
- `data-intake/04_kitty`: kitty/scheme/customer-plan files.
- `data-intake/05_customers`: customer master, CRM, purchase history.
- `data-intake/06_staff_vendor`: RSO/staff/vendor/product master files.
- `data-intake/processed`: files already imported.
- `data-intake/rejected`: files that failed validation.

## Agent Responsibilities

- Sales Agent: sales schema, aliases, validation, showroom/category/diamond analytics.
- Stock Agent: stock schema, aging, slow-moving/fast-moving rules.
- Kitty Agent: scheme lifecycle, maturity, pending, conversion analytics.
- Customer Agent: customer/CRM schema, PII handling, repeat behavior.
- Documents Agent: FAQ/SOP/offer chunking, public/private access rules.
- Eval Agent: golden questions, leakage tests, analytics correctness tests.

## Domain Packs

- Sales: `docs/SALES_DATA_ONBOARDING_PACK.md`
- Sales validation: `docs/SALES_DATA_VALIDATION_TEST_CASES.md`
- Stock: `docs/STOCK_DATA_ONBOARDING_PACK.md`
- Customer/CRM: `docs/customer/CUSTOMER_CRM_ONBOARDING_PACK.md`
- Customer/CRM tests: `docs/customer/CUSTOMER_CRM_ACCEPTANCE_TESTS.md`

## Processing Rule

Do not dump every file into vectors.

- Documents go to RAG vector store with access-level metadata.
- Sales/stock/kitty/customer Excel data goes to structured SQLite tables.
- Bot answers business numbers only from analytics tables.
- Bot answers policies/offers/showroom info only from verified RAG chunks.

## First File To Provide

Start with one clean file only:

`data-intake/02_sales/<your-sales-file>.xlsx`

After that, provide:

1. Stock file.
2. Kitty file.
3. Customer master/CRM file.
4. Offers and FAQ documents.
5. Staff/vendor/product master files.
