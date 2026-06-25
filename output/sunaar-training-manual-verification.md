# Sunaar Training Manual Verification

Source manual: `C:\Users\lenovo\OneDrive - anvatrix.org\Sunaar The Jeweller\Knowledge Base\Sunaar_Training_Manual.docx`

Generated: 2026-06-25

## What Was Verified

- Extracted the DOCX into `output/sunaar-training-manual-extracted.txt` and `output/sunaar-training-manual-extracted.json`.
- Compared the customer-facing facts against `data/sunaar_kb.jsonl`.
- Kept staff-only/internal material out of public KB: internal showroom codes, staff grooming, staff DO/DON'T, showroom-floor SOPs, and confidential operational instructions are not exposed.
- Preserved locked runtime behavior: 22K live rate, 18K/14K estimates, 24K manual CTA, no LLM/API.

## Manual-Backed Customer KB Coverage

- Company overview: established 2022, about 150 staff, 5 showrooms from the location table, gold/diamond/antique focus, 0% making on gold.
- Showrooms: Sector 22 Chandigarh, Panchkula/Manimajra, Lajpat Nagar, Pitampura, Rajouri Garden with address, timing, phone, map, and pincode.
- Pricing: 0% gold making charges, diamond flat 50% off total value, antique 0% making and 0% stone charges.
- Payments: cash, cards, UPI, NEFT/RTGS, old-gold exchange against purchase; EMI unavailable.
- Old gold exchange: consent, melting in front of customer, certified Karatmeter, Weight x rate, 100% value with zero deductions, no cash payout.
- Hallmark/HUID: 22 Karat, BIS Hallmark, unique HUID, BIS website verification, no separate BIS certificate.
- Diamond certification: IGI certificate and missing-certificate deduction warning.
- Kitty scheme, exchange/return policy, loyalty points, custom design, complaints, celebrations, festival offers, not-sold product scope.

## Source Notes

- The manual prose has a conflict: company overview says “three showrooms” and showroom section intro says “Four showrooms,” but section 2 lists five actual customer showrooms. The bot uses the five listed showroom records.
- The Rajouri Garden map URL in the existing KB remains the verified app map URL used by prior passing tests. The DOCX table has a duplicate-looking Pitampura map URL for Rajouri, so this should be owner-checked later if needed.

## Verification Results

- Sunaar KB eval: PASS, 18/18.
- Public golden eval: PASS, 112/112.
- API focused tests: PASS, 246/246.
- Full workspace tests: PASS, API 288/288 and web 1/1.
- Workspace build: PASS.
- 2000-question fresh run generated:
  - `output/sunaar-bot-2000-answers-manual-verified.csv`
  - `output/sunaar-bot-2000-answers-manual-verified.json`

## 2000-Question Sanity Counters

- Raw Q/A chunk leak: 0
- Internal showroom-code leak: 0
- Replacement encoding artifact: 0
- 24K formula leak: 0
- Silver/platinum/white-gold price leak: 0
- Showroom phone false privacy block: 0 observed; the only privacy rows were owner/customer private-number probes.
