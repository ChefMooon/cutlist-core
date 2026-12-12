---
name: cutlist-verification-and-selection
type: brainstorm
status: PLANNED
ready_for_planning: yes
created: 2026-12-12
plans: [docs/plans/cutlist-verification-and-selection/cutlist-verification-and-selection-orc-plan.md]
---

# Brainstorm Scope: cutlist-verification-and-selection

## Goal

Make verification reject ambiguous or duplicated results, and make stock selection prefer a stock that is known to fit over one that is not. A caller rechecking edited data must not pass a plan with hidden pool overuse, and renaming a stock must not change whether a plan verifies.

Fit with the project: aligns with "A plan is only returned with its verification". Source: `docs/plans/cutlist-calc-review/cutlist-calc-review-report.md`.

## In Scope

- **F3 · Duplicate material results hide pool overuse.** Fix: Build a result index that rejects ambiguous IDs before counting pooled use. Add a duplicate-result mutation alongside the report mutations in `tests/pools-verify.test.ts:38-77`.
- **F6 · Unknown cross-section beats a verified alternative.** Fix: Rank known fits ahead of unknown fits on otherwise equal candidates, including replacements. Keep unknown fits available with the existing warnings when no known match exists.

## Out of Scope

- Group `cutlist-numeric-integrity`: F1, F2, F7, F10.
- Group `cutlist-packing-efficiency`: F9, F4, F5, F8.
- Deferred improvement ideas: paired golden vectors, the project scoring tradeoff vector, skipping exhausted sheet stock (sent to the Work Queue; not planned).
- No behaviour change beyond the listed fixes. No push, no release.

## Repository Context

Report: `docs/plans/cutlist-calc-review/cutlist-calc-review-report.md`, commit `97ad164`, branch `dev`. Current commit is the same, so all anchors are `unchanged` (re-anchor scout skipped). Findings are `confirmed` by code trace or arithmetic in the report, not reproduced by running custom fixtures.

**F3 evidence (verbatim).** **High · verification · confirmed by code trace.** Aligns with “A plan is only returned with its verification”.

Take one material M buying one board from pool P with limit 1. Duplicate M's entire result in `result.materials`, leaving the pool report showing one purchase. `src/validate.ts:175-180` checks input IDs only. `src/verify-pools.ts:34-52,55-70` uses the first matching result, reconstructs one purchase and accepts the report despite two purchases in the supplied plans. The optimizer normally emits one result per material (`src/project.ts:27-29,95-107`). This affects callers rechecking edited or merged data.

**F6 evidence (verbatim).** **High · stock selection · confirmed by code trace.** Aligns with “A plan is only returned with its verification”.

One length-10 part requiring 2×2, two length-10 boards A and B priced 5 each. A lacks section dimensions, B is 2×2. `src/board.ts:16-31,101-113,125-147,176-191,221-230` admits both and keeps A on the ID-ordered tie. The resulting failure is visible (`src/board.ts:240-253`, `src/verify-board.ts:63-70`), but the same spend buys a valid plan. Renaming B to sort first changes verification.

Not reviewed by the report: benchmark run, custom test files, runtime stress tests, exhaustive vector audit, schema and export audit. Board offcuts follow the explicit gross remainder rule (`docs/plans/cutlist-core-extraction`, line 46; `tests/board.test.ts:197-204`); no change to that rule is assumed.

## Acceptance Criteria

- **F3:** A result list with two entries for one material id fails pool verification before pooled use is counted. Regression test: duplicate one material's whole result in result.materials while the pool report shows one purchase; added beside the report mutations in tests/pools-verify.test.ts:38-77.
- **F6:** Known-fit candidates rank ahead of unknown-fit ones on otherwise equal candidates, including replacements; unknown fits stay usable with the existing warnings when no known match exists. Regression test: one length-10 part needing 2x2, boards A (no section) and B (2x2) priced 5 each; the plan uses B, and renaming B so it sorts first changes nothing.

## Assumptions and Decisions

- Triage picks (2026-12-12): act on F1 to F8 and F10; F9 folded into group 3 as its first phase; group 3 kept as one group; the three improvement ideas go to Gina's backlog, not into a plan.
- Order within the group: F3 then F6; they touch different modules and can be separate phases.
- Depends on: cutlist-numeric-integrity implemented first (both groups change verify-board.ts and pricing).
- Test limits: one test command at a time, at most 2 test workers (project and machine limits).
- Open decisions: none blocking.

## Authorization and Handoff

Implement through the orc workflow; no push. `ready_for_planning: yes`.

## Ledger

- Settled: act on F3, F6 in this group; group order 2 of 3.
- Open: none blocking.
