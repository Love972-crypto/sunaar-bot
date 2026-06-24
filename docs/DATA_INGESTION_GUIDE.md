# Data Ingestion Guide

## Supported Files

PDF, DOCX, CSV, XLSX, JSON, TXT, and Markdown are accepted. Uploads are validated by extension, MIME type when available, and configured size limit.

## Required Metadata

Every upload should include:

- `document_category`
- `business_area`
- `access_level`
- `version`

Chunk metadata also stores source file name, source type, uploader, upload time, page or row number where available, and active status.

## Categories

Use categories such as company profile, product catalogue, pricing guide, offers, showroom information, FAQs, SOPs, vendor data, stock data, CRM data, HR/training, policies, marketing content, WhatsApp scripts, lead handling scripts, and complaint scripts.

## Reprocessing

Reprocessing deactivates old chunks for the document and creates a new ingestion job. Old document records are retained for auditability.

## Quality Tips

Use clean filenames, avoid scanned PDFs without OCR text, split unrelated business areas into separate uploads, and mark sensitive files as `manager`, `owner`, or `admin_only`.
