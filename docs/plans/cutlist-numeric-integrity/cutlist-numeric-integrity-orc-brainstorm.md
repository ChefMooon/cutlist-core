---
name: cutlist-numeric-integrity
type: brainstorm
status: PLANNED
ready_for_planning: yes
created: 2026-12-12
plans: [docs/plans/cutlist-numeric-integrity/cutlist-numeric-integrity-orc-plan.md]
---

# Brainstorm Scope: cutlist-numeric-integrity

## Goal

Make every price, area and total the library reports exact, and never verify a plan whose price cannot be represented. A caller must not receive a verified result with a null or off-by-one price, a rounded area or a total beyond safe integers, and quantity errors must name the part the caller labelled.

Fit with the project: aligns with "The core is plain data in, plain data out", "A plan is only returned with its verification", "The caller owns every number" and "Small and honest". Source: `docs/plans/cutlist-calc-review/cutlist-calc-review-report.md`.

## In Scope

- **F1 · A non-finite purchase cost passes verification.** Fix: Check derived prices before allowing a purchase and return a failed verification with a numeric diagnostic for unrepresentable results. Keep the verifier check independent and test the serialized result.
- **F2 · Board-foot half ties round down.** Fix: For integer scales use an internal BigInt numerator and denominator, rounding once by comparing twice the remainder to the denominator. Preserve accepted fractional scales with an explicit rational conversion and cover ties on both sides in pricing and verification tests.
- **F7 · Safe inputs yield inexact verified areas and totals.** Fix: Check area products and accumulated totals before emitting JSON numbers. Use exact internal comparisons and fail explicitly when a public integer cannot be represented safely.
- **F10 · Quantity errors ignore caller labels.** Fix: Use the part name with ID fallback in both messages. Assert that partId stays p.

## Out of Scope

- Group `cutlist-verification-and-selection`: F3, F6.
- Group `cutlist-packing-efficiency`: F9, F4, F5, F8.
- Deferred improvement ideas: paired golden vectors, the project scoring tradeoff vector, skipping exhausted sheet stock (sent to the Work Queue; not planned).
- No behaviour change beyond the listed fixes. No push, no release.

## Repository Context

Report: `docs/plans/cutlist-calc-review/cutlist-calc-review-report.md`, commit `97ad164`, branch `dev`. Current commit is the same, so all anchors are `unchanged` (re-anchor scout skipped). Findings are `confirmed` by code trace or arithmetic in the report, not reproduced by running custom fixtures.

**F1 evidence (verbatim).** **Critical · numeric integrity · confirmed by code trace.** Aligns with “The core is plain data in, plain data out” and “A plan is only returned with its verification”.

`src/validate.ts:59-63,86-92,110-123` accepts `unitsPerInch = 1e-110`. Buy one 1×1×1 board at board-foot price 1 for one length-1 part. The cubic product in `src/units.ts:37-39` overflows to Infinity. `src/board.ts:8-13,69-82,85-98,249-253` treats it as priced. `src/verify-board.ts:93-95,112-118` computes the same Infinity, so the comparison passes. `src/output.ts:138-143` serializes cost and total as null. A caller can receive a valid result without a usable price.

**F2 evidence (verbatim).** **High · cost · confirmed by arithmetic.** Aligns with “The caller owns every number”.

For 296×1×1, units per inch 1 and price 27, the exact price is 7992/144 = 55.5, hence 56. `src/units.ts:37-39` evaluates `27 * (296 / 144)` as 55.49999999999999 and charges 55. Both pricing paths use this helper (`src/board.ts:8-13`, `src/verify-board.ts:93-95,112-118`). Ten such purchases understate cost by 10 and still verify.

**F7 evidence (verbatim).** **High · arithmetic · confirmed by arithmetic.** Aligns with “The core is plain data in, plain data out”.

A square sheet and identical part of side 100000001 have area 10000000200000001, rounded to 10000000200000000. `src/validate.ts:142-163` checks individual dimensions. `src/sheet.ts:93-103,134-137` uses BigInt for ranking but Number for output, and `src/verify-sheet.ts:94-95` repeats the rounded product. Similarly three exact-fit boards priced 3002399751580331 each total 9007199254740993, reported as 9007199254740992 (`src/board.ts:69-82,253`). Project addition has the same exposure (`src/project.ts:95-107`). Consumers lose integer precision even with finite results.

**F10 evidence (verbatim).** **Low · diagnostics · confirmed by code trace.** Aligns with “Small and honest”.

For an unplaced part named Rail with ID p, `src/verify-board.ts:98-102` and `src/verify-sheet.ts:106-112` display p despite `docs/CODES.md:13-18` requiring the name when available. Machine association remains correct.

Not reviewed by the report: benchmark run, custom test files, runtime stress tests, exhaustive vector audit, schema and export audit. Board offcuts follow the explicit gross remainder rule (`docs/plans/cutlist-core-extraction`, line 46; `tests/board.test.ts:197-204`); no change to that rule is assumed.

## Acceptance Criteria

- **F1:** A purchase whose derived price is not finite fails verification with a numeric diagnostic and serializes no null price. Regression test: unitsPerInch 1e-110, one 1x1x1 board at board-foot price 1, one length-1 part; check the failed result and its serialized JSON.
- **F2:** A board-foot price whose exact value is a half tie rounds up, in both pricing and verification. Regression test: 296x1x1, unitsPerInch 1, price 27 prices at 56; ties on both sides of the rounding rule; ten such purchases total 560.
- **F7:** Area products and accumulated totals that cannot be represented as safe integers fail explicitly instead of emitting a rounded number. Regression test: square sheet and identical part of side 100000001; three exact-fit boards priced 3002399751580331 each; project addition of two such totals.
- **F10:** Quantity errors show the part name when one exists and fall back to the id. Regression test: unplaced part named Rail with id p shows Rail in the message and partId stays p, in both board and sheet verification.

## Assumptions and Decisions

- Triage picks (2026-12-12): act on F1 to F8 and F10; F9 folded into group 3 as its first phase; group 3 kept as one group; the three improvement ideas go to Gina's backlog, not into a plan.
- Order within the group: F1 first (Critical), then F2 and F7 (shared pricing and total arithmetic), then F10 (wording in the same two verifiers).
- Depends on: none.
- Test limits: one test command at a time, at most 2 test workers (project and machine limits).
- Open decisions: none blocking.

## Authorization and Handoff

Implement through the orc workflow; no push. `ready_for_planning: yes`.

## Ledger

- Settled: act on F1, F2, F7, F10 in this group; group order 1 of 3.
- Open: none blocking.
