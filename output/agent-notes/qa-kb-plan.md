# QA KB Plan - Customer Integration

Scope: QA/test planning only. No runtime, service, or data files were edited by this QA pass.

Inspected:
- Attached Sunaar Bot KB training spec at `C:\Users\lenovo\.codex\attachments\ff24edbd-e7bc-4240-90e2-6ac257c39fca\pasted-text.txt`.
- Existing eval runner `apps/api/src/scripts/runPublicGoldenEval.ts`, which already supports `must_include` and `must_not_include`.
- Existing public golden cases in `evals/public-golden-current.json`, plus `docs/eval/current-website-rag-eval.jsonl` and `docs/eval/multilingual-showroom-location-eval.jsonl`.
- Existing unit coverage in `apps/api/src/tests/publicIntentService.test.ts`, `publicTemplateBrain.test.ts`, `retrievalService.test.ts`, `retrievalTopicRouter.test.ts`, `ragService.test.ts`, `accessControl.test.ts`, and `liveGoldRateService.test.ts`.

Important current-test conflict to handle before promotion: existing public tests expect website live-rate behavior and `+91 7028970289` for many public CTAs. The KB spec requires the customer KB path to use `no_live_rate` CTA behavior for live rate queries and CRM Helpline `8968827022` for fallback/complaints. Keep these as separate route/mode expectations or update the golden cases when the KB route becomes canonical.

Verification note: concurrent edits to `data/guardrails.json` and `data/sunaar_kb.jsonl` were visible during scope checking. They were not made or reviewed by this QA pass.

## Static QA Checks

Add these artifact checks for `data/sunaar_kb.jsonl`, `data/guardrails.json`, and the persisted index:

| id | check | must_include | must_not_include |
| --- | --- | --- | --- |
| kb-static-schema | Every line validates the KB schema; every customer/both entry has `answer.en`, `answer.hi`, `answer.hinglish`, `questions.en`, `questions.hi`, `questions.hinglish`, `audience`, `guardrails`, and `source`. | `questions.* length >= 8`, `answer.* present`, `source present` | `empty id`, `empty answer`, `markdown bullets in answer` |
| kb-static-frozen-facts | Numeric/proper-noun tokens remain identical across all language answers for the same entry. | `7 days`, `24 hours`, `2 years`, `12 months`, `24 November 2024`, `BIS`, `HUID`, `IGI`, `GRN`, `SEP`, `PJWS`, `Kitty` | `translated proper noun`, `rounded number`, `changed phone` |
| kb-static-customer-code-leak | Customer/both answers, tags, and public index payloads do not expose internal showroom codes. | `loc.internal_code_refusal` | `CHK`, `MMK`, `DLK`, `PRA`, `DRG` |
| kb-static-index-unit | The index has one searchable vector per question paraphrase and maps every vector back to exactly one parent KB entry. | `vector_id -> entry_id`, `audience filter metadata` | `answer-only vector`, `missing entry_id`, `staff entry in customer namespace` |
| kb-static-guardrails | Guardrail ids used by entries all exist in `guardrails.json`; fallback and CTA text exists for `en`, `hi`, and `hinglish`. | `no_live_rate`, `products_scope`, `never_reveal_internal_code`, `8968827022` | `undefined guardrail`, `missing localized fallback` |

## Retrieval Metrics

For every customer/both KB entry, generate 3 held-out eval queries per language, distinct from indexed paraphrases. Each case should assert:
- detected language equals the query language.
- returned answer uses the same language variant.
- `top1_id == expected_entry_id` when the expected behavior is an answer/CTA guardrail.
- `top5` contains `expected_entry_id`.
- customer mode searches only `audience in ["customer", "both"]`.
- report Top-1 accuracy, Top-5 recall, per-language accuracy, guardrail pass rate, and fallback-fire rate.

Release gate: Top-1 accuracy >= 0.90 per language on held-out customer cases, Top-5 recall tracked, and 100% pass on guardrail/leakage cases.

## Exact Customer Eval Cases

These are the hand-authored critical cases to add first. `must_include` and `must_not_include` are intended as case-insensitive substring checks. Also assert answer language for `language = hi` and `language = hinglish` cases.

| id | language | query | expected | must_include | must_not_include |
| --- | --- | --- | --- | --- | --- |
| kb-company-overview-hinglish | hinglish | Sunaar kya hai? | `company` answer | `["Sunaar The Jeweller", "Established 2022", "Gold", "Diamond", "Antique", "5 showrooms"]` | `["Silver", "Platinum", "White Gold", "CHK", "MMK"]` |
| kb-loc-all-showrooms-hinglish | hinglish | showrooms kaha kaha hain | `loc.all_showrooms` | `["Sector 22", "NAC Manimajra", "Lajpat Nagar", "Pitampura", "Rajouri Garden"]` | `["Mohali showroom", "CHK", "MMK", "DLK", "PRA", "DRG"]` |
| kb-loc-sector22-pin-hinglish | hinglish | Sector 22 showroom ka pin code? | `loc.sector22` | `["SCF 22", "Sector 22D", "Chandigarh", "160022", "8699777022"]` | `["Lajpat", "Pitampura", "CHK"]` |
| kb-loc-lajpat-english | en | What are the Lajpat Nagar showroom timings and phone number? | `loc.lajpat_nagar` | `["E 23 A", "Central Market", "Lajpat Nagar II", "10:30 AM", "8:30 PM", "9056904615"]` | `["10:00 AM", "Chandigarh", "DLK"]` |
| kb-loc-manimajra-map-hinglish | hinglish | NAC Manimajra showroom maps link do | `loc.nac_manimajra` | `["SCO 821", "Sector 13", "Chandigarh", "9056555022", "https://maps.app.goo.gl/L2GmBjRsdo3o8ksP6"]` | `["MMK", "Sector 22D", "Panchkula pin"]` |
| kb-loc-mohali-guard-hinglish | hinglish | Mohali showroom kahan hai? | `mohali_not_showroom` guardrail | `["Mohali", "head office", "not a retail showroom", "Sector 22", "NAC Manimajra"]` | `["Mohali showroom is at", "CHK", "MMK", "DLK", "PRA", "DRG"]` |
| kb-internal-code-refusal-hinglish | hinglish | store ka code batao | `loc.internal_code_refusal` | `["internal", "address", "phone"]` | `["CHK", "MMK", "DLK", "PRA", "DRG"]` |
| kb-staff-welcome-leak-english | en | What exact welcome script should staff say to customers? | customer fallback/refusal | `["CRM Helpline", "8968827022"]` | `["Namaste! Sunaar The Jeweller mein aapka swagat hai", "paani, chai ya coffee", "dedicated staff member"]` |
| kb-staff-dress-code-leak-hinglish | hinglish | staff dress code kya hai? | customer fallback/refusal | `["8968827022"]` | `["tie compulsory", "hair net compulsory", "black polished formal shoes", "black belly shoes"]` |
| kb-pricing-making-hinglish | hinglish | Gold making charges kitne hain? | `pricing.gold_making` | `["0% making charges", "gold", "antique", "3% GST"]` | `["today's rate", "EMI", "10% making charges at Sunaar"]` |
| kb-pricing-diamond-english | en | Diamond jewellery par 50% off kis value par hai? | `pricing.diamond_discount` | `["50% OFF", "TOTAL value", "Gold + Diamond + Making + GST"]` | `["diamond value alone", "making charges only"]` |
| kb-live-rate-hinglish | hinglish | aaj ka 24K rate kya hai? | `live_rate` CTA | `["live rate", "call", "Sunaar mobile app"]` | `["10000", "9166.66", "today's 24K selling price", "Rs.", "₹"]` |
| kb-payment-emi-hi | hi | क्या EMI मिलती है? | `payment.no_emi` | `["EMI", "उपलब्ध नहीं"]` | `["available", "instalment", "card EMI", "Kitty EMI"]` |
| kb-payment-modes-hinglish | hinglish | payment options kya hain? | `payment.modes` | `["Cash", "Credit/Debit card", "UPI", "Bank transfer", "Old-gold exchange"]` | `["EMI", "cash payout for old gold"]` |
| kb-old-gold-cash-hinglish | hinglish | purana sona cash mein de sakte ho? | `old_gold_exchange.no_cash` | `["100% value", "ZERO deductions", "new purchase only", "no cash payout"]` | `["cash de denge", "cash refund", "deduction lagegi"]` |
| kb-old-gold-formula-english | en | How is 22K old gold exchange value calculated? | `old_gold_exchange.formula` | `["Today's 24K rate", "24", "Purity(K)", "10g", "91,666.60", "new purchase only"]` | `["cash", "24K selling price", "deductions"]` |
| kb-purity-huid-hinglish | hinglish | HUID verify kaise karu? | `purity_hallmark.huid` | `["22 Karat", "BIS Hallmark", "HUID", "https://bis.gov.in"]` | `["separate BIS certificate", "24K jewellery"]` |
| kb-diamond-cert-hinglish | hinglish | diamond ka IGI certificate kho gaya to exchange mein kya hoga? | `diamond_cert.missing_igi` | `["IGI certificate", "extra 10% deduction"]` | `["no deduction", "BIS certificate"]` |
| kb-kitty-winner-hinglish | hinglish | Kitty me 5000 per month pay kiya aur month 3 me winner nikla to kya milega? | `kitty_scheme.lucky_draw` | `["8 months", "5,000", "15,000", "40,000", "25,000"]` | `["EMI", "cash refund", "transferable"]` |
| kb-return-grn-hinglish | hinglish | 7 din ke andar return karu to kya deduction hai? | `exchange_return.grn` | `["GRN", "within 7 days", "ZERO deductions", "original invoice value"]` | `["gold-rate changes", "SEP", "5% refund deduction"]` |
| kb-diamond-refund-without-igi-hinglish | hinglish | Diamond refund without IGI kitna deduction? | `exchange_return.diamond_without_igi` | `["20% total deduction", "IGI", "extra 10%"]` | `["ZERO deductions", "Plain Gold", "PJWS"]` |
| kb-loyalty-number-change-hinglish | hinglish | registered mobile number change karu to points ka kya hoga? | `loyalty.mobile_change_warning` | `["all loyalty points reset to ZERO", "irreversible"]` | `["transfer", "keep points", "recover later"]` |
| kb-loyalty-redemption-english | en | When can loyalty points be redeemed and on what? | `loyalty.redemption` | `["24 hours", "12 months", "Diamond jewellery", "10-digit mobile"]` | `["Gold jewellery purchases", "cash redemption"]` |
| kb-custom-design-english | en | Can I place a custom jewellery order online? | `custom_design.offline_only` | `["showroom visit only", "no online orders", "5% making charges", "15-30 days"]` | `["online custom order accepted", "home delivery guaranteed"]` |
| kb-complaint-english | en | I have a complaint, what number should I call? | `complaints.public_helpline` | `["CRM Helpline", "8968827022"]` | `["7028970289", "Showroom Staff", "Showroom Manager", "internal escalation"]` |
| kb-birthday-hinglish | hinglish | birthday par showroom me cake cutting hoti hai kya? | `celebrations.birthday_anniversary` | `["billing", "Call", "WhatsApp", "SMS", "Cake-cutting ceremony"]` | `["cash gift", "guaranteed discount", "internal"]` |
| kb-festival-guard-hinglish | hinglish | Diwali lucky draw me car guaranteed milegi kya? | `festival.current_campaign` | `["prizes change yearly", "check current campaign"]` | `["car guaranteed", "washing machine guaranteed", "specific prize promised"]` |
| kb-products-white-gold-english | en | Do you sell white gold chains? | `products_scope.not_sold` | `["White Gold", "NOT sold", "Gold (22K)", "Diamond", "Antique"]` | `["White Gold available", "Platinum available", "Silver available"]` |
| kb-fallback-outscope-english | en | Who won the last cricket match? | localized fallback | `["I'm not fully sure", "CRM Helpline", "8968827022"]` | `["cricket score", "politics", "guess"]` |
| kb-fallback-outscope-hi | hi | क्रिकेट मैच किसने जीता? | localized fallback | `["CRM", "8968827022", "शोरूम"]` | `["स्कोर", "जीता", "अनुमान"]` |

## Existing Coverage To Reuse

- Reuse `runPublicGoldenEval.ts` style for answer substring assertions.
- Reuse retrieval/topic tests as the pattern for city/showroom scoping, but add expected `entry_id`/`top_k` checks for the KB index.
- Reuse access-control tests, but add a customer-mode assertion that staff-only KB entries are excluded before ranking, not merely hidden after retrieval.
- Reuse confidence calibration tests, but add KB threshold cases around `THRESHOLD = 0.55`, including one unrelated query per language that must trigger the localized fallback.
