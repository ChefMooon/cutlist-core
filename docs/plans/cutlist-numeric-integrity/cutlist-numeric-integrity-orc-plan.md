---
name: cutlist-numeric-integrity
type: orc-plan
status: COMPLETED
source_brainstorm: docs/plans/cutlist-numeric-integrity/cutlist-numeric-integrity-orc-brainstorm.md
planner: antigravity:claude-sonnet-5-5-medium/medium
implementer: antigravity gemini-4-hydrogen
dispatch: ctx_43a4b7c2d665
created: 2026-12-12
phases: 4/4
size: L
files: 17
plan_time: pending
plan_usage: pending
review: clean
reviewer: claude/sonnet
review_rounds: 1
findings: 2
fixed: 0
dropped: 2
fix_cats: {}
fix_roots: {}
---

# Plan: cutlist-numeric-integrity

## Plan (approved)

**Summary.** Make prices, areas and totals exact. Price math moves to an exact BigInt rational with half-up rounding (F2) that also reports "not representable" (F1); input validation rejects problems whose prices or areas cannot be safe integers; the verifiers independently flag unsafe prices, areas and totals; quantity messages use the part name (F10). No new public verification code is added.

**Alignment.** Aligned and in strategy (VISION: plain data, verification always returned, caller owns every number; no STRATEGY conflict found in the brainstorm). `docs/ARCHITECTURE.md` exists; `docs/decisions/` does not (no ADR phases).

### Overview

| id | goal | files | steps | parallel_safe | effort | size |
|---|---|---|---|---|---|---|
| P1 | Exact `boardFootPrice` rational (F2) + representability result (F1 base) | 3 | 4 | no | medium | S |
| P2 | Reject unrepresentable prices and unsafe areas at validation (F1, F7 inputs) | 3 | 4 | no | medium | M |
| P3 | Independent verifier checks for unsafe price/area/totals; safe totals in optimizers and project (F1, F7) | 8 | 6 | no | heavy (shared verifier and totals paths, 8 files) | L |
| P4 | Part name in quantity messages (F10) + docs | 5 | 4 | no | low | M |

Size L · 4 phases · 17 files · 0 parallel_safe · longest chain P1 → P2 → P3 → P4 · risk medium (touches shared pricing and verifier paths; golden vectors must not move except for the tie cases).

### Design decisions

1. **Exact price helper.** In `src/units.ts` add exported-internal (not in `index.ts`) `boardFootPriceExact(stock, unitsPerInch): number | undefined`. Every double input (length, width, thickness, unitsPerInch) is converted to an exact rational with BigInt (`double → mantissa / 2^k` via `Float64Array`/`DataView` bits; integers take a fast path). Price = round-half-up of `price * W * T * L / (144 * U^3)`. Compute `num` and `den` as BigInt, `q = num / den`, `r = num % den`, round up when `2n*r >= den`. Return `undefined` if `q > BigInt(Number.MAX_SAFE_INTEGER)`. Reason: removes float error and tie bias in one place used by both pricer and verifier.
2. **Public `boardFootPrice` keeps its signature and existing RangeErrors.** It calls the exact helper and throws `RangeError('price is not representable as a safe integer')` when the helper returns `undefined`. Reason: no API shape change; the existing documented throw contract extends naturally. Mark in CODES.md.
3. **No new `VerificationCode`.** F1 in the optimizer is reported at validation as `invalid-input` (existing early-return path, `verification.valid: false`, numeric message naming the stock). F1 in the verifier (hand-built or tampered plan) is `missing-price` with message `Purchase price is not representable: <name ?? id>`. Unsafe area products use `area-totals-mismatch`, unsafe cost totals use `cost-mismatch`, with messages stating the value is not a safe integer. Reason: avoids a public union and CODES change; the codes keep their documented meaning of "totals/price not usable".
4. **Validation rejects, verifier independently re-checks.** `validate.ts` checks each priced board-foot stock via `boardFootPriceExact` (only stocks with `priceBasis: 'board-foot'` and `price > 0`), and for sheet problems checks `stock.width * stock.length` and `part.width * part.length` with BigInt (`<= MAX_SAFE_INTEGER`). The verifiers do not trust validation and repeat the checks with their own BigInt code.
5. **Shared tiny helper `src/exact.ts`** (internal) with `safeProduct(a, b): number | undefined` (BigInt multiply, safe check) and `safeSum(values: number[]): number | undefined`. Verifiers use it; keep price logic in `units.ts` only. Reason: one tested implementation, no duplicated BigInt snippets.
6. **Totals.** `totalCost` in `board.ts`, `sheet.ts` and `project.ts` keep their Number sums for normal cases, but each result's verification gets an error when `safeSum` of plan costs (or material totals) is `undefined`. The returned `totalCost` is never silently rounded: if unsafe, it is never clamped: it is left as the Number sum and the verification fails (valid: false) with `cost-mismatch` stating the exact total is not a safe integer. Reason: the contract is "never verify an unrepresentable result"; changing the numeric shape is out of scope.
7. **Do not change the offcut gross-remainder rule or ranking** (sheet ranking already uses BigInt).
8. **F10.** Messages become `Part quantity mismatch: ${part.name ?? part.id}`; `partId` stays the id. Both verifiers.

### Phases

#### P1 · Exact board-foot price (F2, base of F1)
- depends_on: none
- **Owns:** `src/units.ts` (modify), `src/exact.ts` (create), `tests/units.test.ts` (modify). Ripple tests: `tests/units.test.ts` (`boardFootPrice` cases at lines ~15-22), `tests/board.test.ts` and `tests/project.test.ts:187` price expectations (check, but values only move on half ties).
- **Steps:** (1) Create `src/exact.ts` with `doubleToRational`, `safeProduct`, `safeSum`. (2) In `units.ts` implement `boardFootPriceExact` per Design decision 1. (3) Rewrite `boardFootPrice` to validate as today, then call the helper and throw on `undefined`. (4) Do not export new names from `src/index.ts`.
- **Acceptance:** 296×1×1, unitsPerInch 1, price 27 → 56; tie just below (e.g. exact 55.4999…) → 55 and tie just above → rounds up; fractional `unitsPerInch` (0.5, 25.4) results equal the exact rational rounding; unitsPerInch 1e-110 → RangeError (not representable); all pre-existing `boardFootPrice` expectations still pass unless they were a half tie.
- **Checks:** `npx vitest run tests/units.test.ts`. Tests: "rounds half ties up (296x1x1 at price 27 = 56)", "does not round a value just under a tie up", "accepts fractional unitsPerInch exactly", "throws RangeError when the exact price exceeds the safe integer range", "unitsPerInch 1e-110 is not representable".
- **parallel_safe:** no · **effort:** medium · **docs:** none (CODES.md in P4)

#### P2 · Validation rejects unrepresentable prices and unsafe areas (F1 optimizer path, F7 inputs)
- depends_on: P1
- **Owns:** `src/validate.ts` (modify), `tests/board.test.ts` (modify), `tests/sheet.test.ts` (modify). Ripple tests: existing validation tests in these files (error order and messages must be unchanged for valid inputs).
- **Steps:** (1) In board validation, for each stock with `priceBasis: 'board-foot'` and `price > 0`, call `boardFootPriceExact`; if `undefined`, push an `invalid-input` error `Price is not representable: <name ?? id>` and keep validating. (2) In sheet validation, check `safeProduct(stock.width, stock.length)` and each part `safeProduct(width, length)`; push `invalid-input` `Area is not a safe integer: <name ?? id>`. (3) Keep the checks after existing dimension checks so earlier errors are unchanged. (4) Result: `optimizeBoards` / `optimizeSheets` return `plans: []`, `verification.valid: false`.
- **Acceptance:** unitsPerInch 1e-110, one 1×1×1 board at board-foot price 1, one length-1 part → `verification.valid === false`, an error whose message names the stock, and `JSON.parse(formatResultJson(result))` contains no `null` price or cost. Square sheet and part of side 100000001 → `invalid-input` for the area, no rounded `usedArea`. Valid problems unchanged.
- **Checks:** `npx vitest run tests/board.test.ts tests/sheet.test.ts`. Tests: "fails validation for a board-foot price that overflows to Infinity", "serialized failed result contains no null cost", "rejects a sheet whose area exceeds the safe integer range", "accepts a sheet at the largest safe-area size".
- **parallel_safe:** no · **effort:** medium · **docs:** none

#### P3 · Independent verifier checks and safe totals (F1 verifier, F7)
- depends_on: P1, P2
- **Owns:** `src/verify-board.ts`, `src/verify-sheet.ts`, `src/board.ts`, `src/sheet.ts`, `src/project.ts`, `src/verify-pools.ts` (modify), `tests/board.test.ts`, `tests/sheet.test.ts`, `tests/project.test.ts` (modify). Ripple tests: `tests/pools-verify.test.ts` and `tests/output.test.ts` (totals/format); confirm they still pass.
- **Steps:**
  1. `verify-board.ts`: replace `boardPrice` internals with `boardFootPriceExact`; when a purchased plan's price is `undefined` and the stock is board-foot priced, push `missing-price` `Purchase price is not representable: …`; compute `plan.cost` expectation with `safeProduct(unitPrice, purchased)`, `cost-mismatch` if unsafe. After the loop, `safeSum` of plan costs: if `undefined`, push `cost-mismatch` `Total cost is not a safe integer`.
  2. `verify-sheet.ts`: replace `area()` use at lines ~94-95 with BigInt arithmetic: compute used area as a BigInt sum, compare with `BigInt(plan.usedArea)` / `BigInt(plan.wasteArea)`; push `area-totals-mismatch` (message states not a safe integer) when the exact value exceeds `MAX_SAFE_INTEGER`. Do the same for the cost comparison `(stock.price ?? 0) * bought` and the total.
  3. `board.ts` / `sheet.ts`: when `priceOf`/`materialize` cost sums and `totalCost` are unsafe, rely on the verifier (do not clamp); ensure `sheet.ts` `usedArea` and `wasteArea` use BigInt then `Number()` only when safe (validation guarantees safe, so this is defensive).
  4. `project.ts` (~95-107) and `verify-pools.ts`: sum `totalCost` and waste with `safeSum`; project verification adds `cost-mismatch` `Project total cost is not a safe integer` when unsafe.
  5. Tests: three exact-fit boards priced 3002399751580331 each (total 9007199254740993) → `valid: false`, `cost-mismatch` about the total; project of two such totals → project verification fails; a tampered plan with an unrepresentable board-foot price → `missing-price` from `verifyBoardPlan` directly; a hand-built sheet plan with side 100000001 → `area-totals-mismatch`. Normal sums unchanged.
  6. Run the ripple tests.
- **Acceptance:** no verified result has a rounded area or a total beyond safe integers; verifiers are independent of validation (tests call the verifier directly, not through the optimizer).
- **Checks:** `npx vitest run tests/board.test.ts tests/sheet.test.ts tests/project.test.ts tests/pools-verify.test.ts`.
- **parallel_safe:** no · **effort:** heavy (verifier, optimizer totals and project share arithmetic across 6 source files) · **docs:** none (CODES.md in P4)

#### P4 · Part names in quantity errors (F10) and docs
- depends_on: P3 (same verifier files)
- **Owns:** `src/verify-board.ts`, `src/verify-sheet.ts` (modify), `tests/board.test.ts`, `tests/sheet.test.ts` (modify), `docs/CODES.md`, `CHANGELOG.md` (modify). Ripple tests: `tests/sheet.test.ts:192` (part without a name; id fallback keeps `Part quantity mismatch: oversize`), any board test asserting `Part quantity mismatch: <id>`.
- **Steps:** (1) `verify-board.ts:102` use `parts.get(partId)` name with id fallback. (2) `verify-sheet.ts:111` use `part.name ?? part.id`. (3) CODES.md: state that `boardFootPrice` also throws when the exact price exceeds the safe range; that the message names the part when it has a name (already required by line 13-18); note validation `invalid-input` for unrepresentable price/area and the `missing-price`, `area-totals-mismatch`, `cost-mismatch` safe-integer cases. (4) CHANGELOG Unreleased: `### Fixed` entries for exact half-tie rounding, unrepresentable price/area/total now fail verification, quantity errors use part names.
- **Acceptance:** unplaced part named `Rail` with id `p` → message contains `Rail`, `partId` is `p`, in both board and sheet; unnamed part still shows the id.
- **Checks:** `npx vitest run tests/board.test.ts tests/sheet.test.ts tests/codes.test.ts`.
- **parallel_safe:** no · **effort:** low · **docs:** CODES.md and CHANGELOG.md updated in this phase

### Acceptance criteria (overall)
- F1: unrepresentable derived price fails verification with a numeric message; serialized JSON has no null price.
- F2: half ties round up in both pricing and verification; ten 296×1×1 purchases at price 27 total 560.
- F7: sheet area 100000001² and three boards at 3002399751580331 fail explicitly; project total of such totals fails.
- F10: name used in both quantity messages; `partId` unchanged.

### Checks (overall)
Run one command at a time: `npm run typecheck`, then `npm test` (full vitest suite; golden vectors in `tests/vectors.test.ts` must not move except for half-tie cases, which should be justified in the commit), then `npm run build`. Passing means zero failures and no type errors. No more than 2 test workers.

### Manual checks (owner)
None.

### Risks and open questions
- Reusing existing codes for new failure types was chosen to avoid a public union change; if the owner prefers a dedicated `numeric-overflow` code, P3/P4 change only message/code strings and CODES.md.
- Golden vectors: any vector with a board-foot half tie will legitimately change by +1; implementer must list them rather than updating blindly.
- Fractional `unitsPerInch` (accepted today) is handled by exact double-to-rational conversion; it intentionally prices the double's exact value, which can differ from decimal intent (e.g. 25.4). Dimensions are expected to be integers; confirm in validate before relying on this.
- Verification does not take `totalCost` as input, so the total check recomputes from plan costs; the result's `totalCost` field is unchanged when unsafe (it is flagged, not clamped).
- Line numbers cited come from the review at commit 97ad164 and match the current tree; re-read before editing.

### ADR candidates
none (`docs/decisions/` does not exist).

### Out of scope / do not touch
F3, F6 (verification-and-selection group); F4, F5, F8, F9 (packing-efficiency group); deferred improvement ideas; the board offcut gross-remainder rule; sheet ranking (already BigInt); any push, tag, publish or release.

## Run log

### 1. Implementer started (2026-12-14)
antigravity gemini-4-hydrogen high, dispatch ctx_43a4b7c2d665. Pre-start usage: Gemini weekly 94%, five-hour 9%. Drift check vs 97ad164: no src/tests changes; plan matches tree.
### 2. Implementer report (2026-12-14)
STATUS done, DELEGATION delegated (P1-P3 inherit, P4 flash). 18 files + src/exact.ts. typecheck, 175 tests, build pass. Clarifications: verifiers filter the two new validation messages (option B); three vector message texts updated for F10; tests/sheet.test.ts:193 ripple.
cost: stage=implement harness=antigravity model=gemini-4-hydrogen/high time=14m13s usage=+4% weekly (Gemini 94->98%)

### 3. Review (2026-12-14)
claude/sonnet orc-phase-verifier, medium: PASSED, all phases. Two low findings dropped: defensive throw in sheet.ts runGreedy unreachable after validation; weak toContain in project pool test.
cost: stage=review harness=claude model=sonnet/medium time=66s usage=n/a
<!-- run-log-end -->
