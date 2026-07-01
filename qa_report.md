# Sunaar Customer KB QA Report

Generated: 2026-07-01T04:12:05.861Z
KB entries: 24
Eval cases: 26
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
| eval.payment.hinglish.001 | hinglish | payment.modes | payment.modes | 0.960 |
| eval.payment.hi.001 | hi | payment.modes | payment.modes | 0.960 |
| eval.oldgold.hinglish.001 | hinglish | exchange.old_gold | exchange.old_gold | 0.720 |
| eval.oldgold.en.001 | en | exchange.old_gold | exchange.old_gold | 0.720 |
| eval.huid.en.001 | en | purity.hallmark_huid | purity.hallmark_huid | 0.960 |
| eval.diamond.en.001 | en | diamond.certificate | diamond.certificate | 0.720 |
| eval.diamond.hinglish.001 | hinglish | diamond.certificate | diamond.certificate | 0.960 |
| eval.diamond.offer.hinglish.001 | hinglish | pricing.diamond_offer | pricing.diamond_offer | 0.960 |
| eval.kitty.hinglish.001 | hinglish | scheme.kitty | scheme.kitty | 0.720 |
| eval.kitty.en.001 | en | scheme.kitty | scheme.kitty | 0.960 |
| eval.return.en.001 | en | policy.exchange_return | policy.exchange_return | 0.960 |
| eval.return.hinglish.001 | hinglish | policy.exchange_return | policy.exchange_return | 0.720 |
| eval.loyalty.hinglish.001 | hinglish | loyalty.program | loyalty.program | 0.720 |
| eval.custom.en.001 | en | custom_design.offline | custom_design.offline | 0.720 |
| eval.custom.hi.001 | hi | custom_design.offline | custom_design.offline | 0.960 |
| eval.complaint.hinglish.001 | hinglish | support.complaints | support.complaints | 0.960 |
| eval.complaint.en.001 | en | support.complaints | support.complaints | 0.960 |
| eval.not_sold.hinglish.001 | hinglish | products.scope_not_sold | products.scope_not_sold | 0.960 |
| eval.mohali.en.001 | en | loc.mohali_head_office | loc.mohali_head_office | 0.720 |
| eval.loc.rajouri.hinglish.001 | hinglish | loc.rajouri_garden | loc.rajouri_garden | 0.720 |
| eval.pricing.custom-vs-gold.hinglish.001 | hinglish | custom_design.offline | custom_design.offline | 0.720 |
| eval.pricing.gold.hinglish.001 | hinglish | pricing.making_charges | pricing.making_charges | 0.720 |

## Failures
- None