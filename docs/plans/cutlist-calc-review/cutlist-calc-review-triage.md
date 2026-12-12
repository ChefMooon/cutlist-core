# Triage record: cutlist-core calculation review

Date: 2026-12-12 · Report: docs/plans/cutlist-calc-review/cutlist-calc-review-report.md (commit 97ad164) · Current commit: 97ad164 (re-anchor skipped, unchanged)

| ID | Finding | Severity | Decision | Reason |
| --- | --- | --- | --- | --- |
| F1 | Non-finite purchase cost passes verification | Critical | act, group cutlist-numeric-integrity | confirmed |
| F2 | Board-foot half ties round down | High | act, cutlist-numeric-integrity | confirmed |
| F3 | Duplicate material results hide pool overuse | High | act, cutlist-verification-and-selection | confirmed |
| F4 | Both sheet layouts miss a horizontal first cut | High | act, cutlist-packing-efficiency | confirmed |
| F5 | Board packing strands a piece with enough stock | High | act, cutlist-packing-efficiency | confirmed |
| F6 | Unknown cross-section beats a verified alternative | High | act, cutlist-verification-and-selection | confirmed |
| F7 | Inexact verified areas and totals | High | act, cutlist-numeric-integrity | confirmed |
| F8 | Stock-order cap applies after cubic allocation | Medium | act (owner pick), cutlist-packing-efficiency | confirmed; owner chose not to defer |
| F9 | Deep sheet trees can exhaust the stack | Medium | act, first phase of cutlist-packing-efficiency | verifier unresolved (stack size not measured); owner chose a measurement phase instead of a large-model investigation |
| F10 | Quantity errors ignore caller labels | Low | act (owner pick), cutlist-numeric-integrity | confirmed; owner chose not to defer |
| I1 | Project scoring tradeoff vector | idea | defer, Work Queue (Gina) | verifier confirmed the code path difference |
| I2 | Paired golden vectors | idea | defer, Work Queue (Gina) | verifier: partly true, duplicate pool result and price tie vectors are missing |
| I3 | Skip exhausted sheet stock before packing | idea | defer, Work Queue (Gina) | verifier confirmed; real count is about 40 layouts per round, not 400 |
