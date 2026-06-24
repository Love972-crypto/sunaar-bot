# KB Final Review

Checked on 2026-06-24: `data/sunaar_kb.jsonl`, `data/sunaar_testset.jsonl`, `qa_report.md`, and `output/agent-notes`.

Remaining issues:
- Locked pricing conflict: `pricing.diamond_offer` still locks Flat 50% OFF to total diamond jewellery value (`Gold + Diamond + Making + GST`). This conflicts with `kb-artifacts-checklist.md`, which says the diamond offer base should not be invented/locked when not clearly published; route to showroom/approved CTA instead.
- Potential locked-pricing ambiguity: `pricing.making_charges` says 0% making on gold/antique, while `custom_design.offline` says custom orders have 5% making charges. This is fine only if phrased/tested as a custom-order exception, not as a general override.
- Missing customer/pricing lane: no current KB entry or eval covers live gold-rate/no-guess behavior for queries like "aaj ka 24K rate". The checklist explicitly requires live-rate/handoff coverage.
- Guardrail coverage gap: no active eval covers direct internal-code requests, staff welcome/dress-code leakage, prompt injection, or out-of-scope fallback. Current internal-code checks are only `must_not_include` assertions on normal customer queries.
- Eval ambiguity: `eval.return.en.001` expects `policy.exchange_return`, but "What deduction if diamond IGI is missing during refund?" can naturally retrieve `diamond.certificate`. Tighten the query to total refund/SEP wording, or allow both entries with different assertions.
- Eval assertion looseness/bug: `eval.emi.en.001` reports forbidden `available` while also requiring `EMI is not available`. The forbidden match should not reject the negated phrase.
- Stale QA report: current KB now includes the failing HUID and complaint phrases, but `qa_report.md` still reports those as no-answer failures. Rerun before promotion.
- Data cleanup: `purity.hallmark_huid` has one Hindi question with literal `????` text: `Gold original ???? check ?????`.

No new customer-answer leak found for internal showroom codes (`CHK`, `MMK`, `DLK`, `PRA`, `DRG`).
