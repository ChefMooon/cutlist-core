---
name: cutlist-packing-efficiency
type: brainstorm
status: PLANNED
ready_for_planning: yes
created: 2026-12-12
plans: [docs/plans/cutlist-packing-efficiency/cutlist-packing-efficiency-orc-plan.md]
---

# Brainstorm Scope: cutlist-packing-efficiency

## Goal

Cut waste and cost in layouts that are currently suboptimal, stop board packing from stranding a piece when enough stock exists, bound the stock-order search before it allocates, and settle whether deep sheet cut trees can exhaust the stack. Results must stay verified and deterministic.

Fit with the project: aligns with the vision's cheaper verified plans, "Small and honest" and "A plan is only returned with its verification". Source: `docs/plans/cutlist-calc-review/cutlist-calc-review-report.md`.

## In Scope

- **F9 · Deep sheet trees can exhaust the stack.** Fix: Build strip trees from the tail and walk verification nodes with an explicit stack. Include downstream tree counting and JSON serialization in the depth test.  Decision: add the measurement test first; fix only if it fails.
- **F4 · Both sheet layouts miss a horizontal first cut.** Fix: Add a horizontal-first guillotine candidate for cheapest mode, preserving original part orientation and grain. Run it through the existing candidate verifier and compare complete jobs on the fixture.
- **F5 · Board packing strands a piece even with enough stock.** Fix: Try a bounded redistribution of the last bin into two earlier bins before truncating at availability. Retain the existing result as fallback and verify the winner under the original limits.
- **F8 · The stock-order cap applies after cubic allocation.** Fix: Stop both loops as soon as 720 orders exist. Preserve traversal order and test identical first and last retained orders.

## Out of Scope

- Group `cutlist-numeric-integrity`: F1, F2, F7, F10.
- Group `cutlist-verification-and-selection`: F3, F6.
- Deferred improvement ideas: paired golden vectors, the project scoring tradeoff vector, skipping exhausted sheet stock (sent to the Work Queue; not planned).
- No behaviour change beyond the listed fixes. No push, no release.

## Repository Context

Report: `docs/plans/cutlist-calc-review/cutlist-calc-review-report.md`, commit `97ad164`, branch `dev`. Current commit is the same, so all anchors are `unchanged` (re-anchor scout skipped). F9 is `suspected` and was `unresolved` after a mid-tier verifier read (recursion once per cut is real, the stack threshold was not measured); the others are `confirmed` by code trace or arithmetic in the report, not reproduced by running custom fixtures.

**F9 evidence (verbatim).** **Medium · robustness · suspected.** Aligns with “A plan is only returned with its verification”.

`src/validate.ts:5,144-150` permits 10000 pieces. In simplestCuts mode, 10000 locked 1×1 pieces on one 1×10000 sheet produce a chain of 9999 cuts. Both construction and verification recurse along it (`src/sheet.ts:55-65,127`, `src/verify-sheet.ts:47-67`). A stack overflow would prevent any result. Confirm with this fixture in a dedicated test under supported Node versions. The actual stack threshold was not measured.

**F4 evidence (verbatim).** **High · material waste · confirmed by hand layout.** Aligns with the vision's cheaper verified plans.

Use 10×10 stock at 10, one 6×6 and two 5×4 grain-locked parts (width × length, all locked). Both orders start with 6×6. `src/sheet.ts:16-30,38-46` leaves 6×4 and 4×10, fitting one 5×4. The 6-wide strip actually leaves only width 4, so strips place just the square (`src/sheet.ts:53-65`). Both comparisons pick the two-piece guillotine candidate and need another sheet (`src/sheet.ts:92-103,126-137`). Cost 20, waste 124. Split across the full width at height 6 and place both 5×4 pieces below the square. Cost 10, waste 24.

**F5 evidence (verbatim).** **High · packing · confirmed by hand layout.** Aligns with the vision's cheaper verified plans.

For length 10 at price 10 and parts 6,5,3,2,2,2, `src/board.ts:38-45,85-98` builds [6,3], [5,2,2], [2]. Unlimited supply costs 30 with waste 10. A limit of two discards the last bin and produces capacity and quantity errors (`src/board.ts:232-252`). [6,2,2] and [5,3,2] cost 20 with zero waste and meet the limit. Replacement and pair merging cannot redistribute these cuts (`src/board.ts:125-174`).

**F8 evidence (verbatim).** **Medium · performance · confirmed by operation count.** Aligns with “Small and honest”.

`src/board.ts:48-55,176-182` builds every ordered pair with a full filtered tail before slicing to 720. With 500 stocks even one part triggers 249500 arrays containing 124750000 stock references before slicing, versus 360000 retained. This can exhaust memory before packing starts.

Not reviewed by the report: benchmark run, custom test files, runtime stress tests, exhaustive vector audit, schema and export audit. Board offcuts follow the explicit gross remainder rule (`docs/plans/cutlist-core-extraction`, line 46; `tests/board.test.ts:197-204`); no change to that rule is assumed.

## Acceptance Criteria

- **F9:** First phase: a dedicated test builds 10000 locked 1x1 pieces on one 1x10000 sheet in simplestCuts mode and runs construction, verification, tree counting and JSON serialization under the supported Node versions, recording the measured result. If it overflows, the fix builds strip trees from the tail and verifies nodes with an explicit stack, and the test stays as a regression. If it passes, the test stays as a depth guard and the finding is closed as refuted, with the measured depth recorded.
- **F4:** A horizontal-first guillotine candidate is generated in cheapest mode, preserving original orientation and grain, and passes the existing candidate verifier. Regression test: 10x10 stock at price 10, one 6x6 and two 5x4 grain-locked parts yields one sheet, cost 10, waste 24 (currently two sheets, cost 20, waste 124).
- **F5:** Before truncating at availability, the last bin is redistributed into two earlier bins when that avoids a stranded piece; the existing result remains the fallback and the winner is verified under the original limits. Regression test: length 10 at price 10, parts 6,5,3,2,2,2, limit two boards yields [6,2,2] and [5,3,2], cost 20, waste 0.
- **F8:** Both stock-order loops stop as soon as 720 orders exist, in the same traversal order. Regression test: identical first and last retained orders before and after; 500 stocks with one part no longer allocates 124750000 stock references.

## Assumptions and Decisions

- Triage picks (2026-12-12): act on F1 to F8 and F10; F9 folded into group 3 as its first phase; group 3 kept as one group; the three improvement ideas go to Gina's backlog, not into a plan.
- Order within the group: F9 first as a measurement phase (user decision), then F8 (same file as F5, small), then F5, then F4.
- Depends on: cutlist-numeric-integrity and cutlist-verification-and-selection implemented first (candidates are compared and verified through the changed pricing and verification).
- Test limits: one test command at a time, at most 2 test workers (project and machine limits).
- Open decisions: none blocking.

## Authorization and Handoff

Implement through the orc workflow; no push. `ready_for_planning: yes`.

## Ledger

- Settled: act on F9, F4, F5, F8 in this group; group order 3 of 3.
- Open: none blocking.
