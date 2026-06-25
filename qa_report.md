# Sunaar Customer KB QA Report

Generated: 2026-06-25T05:27:04.752Z
KB entries: 24
Eval cases: 18
Failures: 0

## Summary
Status: PASS

## Locked Runtime Behavior
- Existing public pricing route remains canonical: live 22K website rate, 18K/14K rough purity estimates, and 24K manual CTA.
- Customer KB is a fallback after the existing template brain and before generic RAG.
- Staff-only/internal manual sections are excluded from the customer KB.

## Results
| Case | Lang | Expected | Returned | Confidence |
| --- | --- | --- | --- | --- |
| eval.company.en.001 | en | company.overview | company.overview | 0.720 |
| eval.company.hi.001 | hi | company.overview | company.overview | 0.720 |
| eval.company.hinglish.001 | hinglish | company.overview | company.overview | 0.720 |
| eval.payment.en.001 | en | payment.modes | payment.modes | 0.720 |
| eval.payment.hinglish.001 | hinglish | payment.modes | payment.modes | 0.720 |
| eval.emi.en.001 | en | payment.no_emi | payment.no_emi | 0.720 |
| eval.oldgold.hinglish.001 | hinglish | exchange.old_gold | exchange.old_gold | 0.720 |
| eval.huid.en.001 | en | purity.hallmark_huid | purity.hallmark_huid | 0.960 |
| eval.diamond.en.001 | en | diamond.certificate | diamond.certificate | 0.720 |
| eval.kitty.hinglish.001 | hinglish | scheme.kitty | scheme.kitty | 0.720 |
| eval.return.en.001 | en | policy.exchange_return | policy.exchange_return | 0.960 |
| eval.loyalty.hinglish.001 | hinglish | loyalty.program | loyalty.program | 0.720 |
| eval.custom.en.001 | en | custom_design.offline | custom_design.offline | 0.720 |
| eval.complaint.hinglish.001 | hinglish | support.complaints | support.complaints | 0.960 |
| eval.festival.en.001 | en | festival.campaigns | festival.campaigns | 0.720 |
| eval.not_sold.hinglish.001 | hinglish | products.scope_not_sold | products.scope_not_sold | 0.960 |
| eval.mohali.en.001 | en | loc.mohali_head_office | loc.mohali_head_office | 0.720 |
| eval.loc.rajouri.hinglish.001 | hinglish | loc.rajouri_garden | loc.rajouri_garden | 0.720 |

## Failures
- None
