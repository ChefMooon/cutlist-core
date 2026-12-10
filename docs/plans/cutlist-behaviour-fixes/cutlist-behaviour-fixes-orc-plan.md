---
name: cutlist-behaviour-fixes
type: orc-plan
status: COMPLETED
impl_time: 11m53s
impl_usage: +5% session, +1% weekly
models: [codex/gpt-6.1-terra, codex/gpt-6-luna, antigravity/gemini-4-neon]
source_brainstorm: none
planner: sonnet/medium
implementer: codex gpt-6.1-terra
dispatch: ctx_ad28afab18c7
created: 2026-12-09
phases: 3/3
size: L
files: 16
plan_time: n/a
plan_usage: +9% session, +1% weekly
review: fixed
reviewer: antigravity/gemini-4-neon
review_rounds: 1
findings: 2
fixed: 2
dropped: 0
fix_cats: {conv: 1, test: 1}
fix_roots: {model: 2}
---

# Plan: cutlist-behaviour-fixes

## Plan (approved)

# Implementation plan: cutlist-core behaviour fixes before 0.1.0

## Summary

`optimizeBoards` returns partial plans, two sheet optimizer bugs are fixed, `missing-price` and `capacity` follow the same conditions in both optimizers, and the public docs are brought up to date.
Alignment: aligned and in strategy (it precedes the "Publish 0.1.0" bet; no vision conflict, since failed verification stays visible).

## Overview

| id | goal | files | steps | parallel_safe | effort | size |
|---|---|---|---|---|---|---|
| P1 | Sheet fixes: skip unfit guillotine items; exact `missing-price` and `capacity` conditions | 5 | 6 | no | low | M |
| P2 | Board partial plans and matching `missing-price` condition | 9 | 7 | no | medium | L |
| P3 | Behaviour documentation and doc drift | 6 | 6 | no | low | L |

Size L · 3 phases · 16 files · 0 parallel_safe · longest chain P1 → P2 → P3 · risk medium (changes public optimizer behaviour, including how much shared pool stock a partially satisfied board material consumes)

## Design decisions

1. **Candidate comparison for board stock orderings** is: (a) more pieces placed, (b) lower total cost, (c) fewer plans, (d) the earlier ordering in the existing permutation sequence (replace the best only on strict improvement). Reason: this is the settled tie rule, with (d) keeping today's determinism.
2. **"Pieces placed" counts quantity-expanded instances**, not distinct part ids or total length. Reason: it is the literal reading of "more parts placed".
3. **Complete plans do not change.** A complete candidate always beats an incomplete one, and complete candidates are compared by cost then plan count as today. Reason: no churn in existing results.
4. **Oversize pieces are removed before the ordering search.** Reason: they can never be placed, so output is identical and the search can stop early once everything placeable is placed.
5. **Per-stock packing is unchanged** (first-fit decreasing, keep the first `available` bins, pass the rest to the next stock in the order). Reason: the maximum-placed rule applies across orderings only; a new packer is not in scope.
6. **Owned versus bought is unchanged.** Per stock, the first `ownedQuantity` bins are owned at cost 0; further bins are bought only when the price is positive, up to `quantityLimit`.
7. **`missing-price` condition, identical in both optimizers.** Emit it once, immediately before `capacity`, when placement stopped with unplaced pieces and at least one stock entry satisfies all of:
   - it has no positive price (`price` missing or `0`);
   - `quantityLimit !== 0` (a limit of 0 forbids buying even with a price);
   - the owned units used by the emitted plans are `>= (ownedQuantity ?? 0)`;
   - at least one unplaced piece fits one empty unit of it. Board: length plus trim fits and the cross-section is not undersize (an unverified cross-section counts as fitting). Sheet: fits inside the trimmed area in an allowed orientation (rotation only when not grain locked).
8. **`capacity` is emitted only when a piece that fits some stock is left unplaced, identically in both optimizers.** Oversize-only shortfalls report `oversize` without `capacity`; a mix of oversize pieces and placeable pieces left over because stock ran out reports both. Reason: this is the accurate meaning of the code, and the two optimizers should agree.
9. **Sheets change to match boards.** `optimizeSheets` pushes `missing-price` and `capacity` only when at least one remaining piece fits at least one stock entry, and stops the loop either way. With no stock entries, sheets therefore report `no-stock` and the existing `oversize` warnings, without `capacity`. The `oversize` and `no-stock` emission itself is unchanged.
10. **Guillotine `pack()` skips every item that does not fit** (not only oversize ones) and keeps trying later items on the same sheet, returning `undefined` only when nothing was placed. Reason: matches `packStrips`. All existing sheet vectors stay identical under this change.
11. **`src/project.ts` needs no code change.** It already sums pool usage from whatever plans are returned, so partial board plans now consume pool stock in material order, as sheet materials already do.
12. **No new warning or error codes, no type shape changes.**

### Parity: board partial plans

Source of truth: `optimizeSheets` in `src/sheet.ts` (keeps every placed plan, warns, and lets the independent verifier report the shortfall).

| Edge case | Expected board result |
|---|---|
| Some parts oversize | Other parts planned; `oversize` per oversize part id |
| All parts oversize | `plans: []`; `oversize`; no `capacity`, no `missing-price` |
| Stock quantity runs out | Placed bins returned; `capacity` |
| Oversize and capacity together | `oversize` first, then `missing-price` (if applicable), `capacity` |
| Nothing purchasable or owned | `plans: []`; `capacity`, plus `missing-price` if the condition holds |
| No stock entries | Unchanged: `no-stock`, no plans |
| Missing-length part | Unchanged: skipped with `missing-length` |
| Partial plan on stock without width/thickness | `unverified-fit` for placed parts that have a cross-section |
| Invalid input | Unchanged: no plans, `invalid-input` |

Warning order: `missing-length`, then `no-stock` or `oversize`, then `missing-price`, `capacity`, `unverified-fit`, `invalid-plan`.

Verification of a partial result: `valid: false`, with one `part-quantity-mismatch` per part id whose placed count differs from its quantity (partly placed parts included), plus any `missing-length` / `cross-section-unverified` errors. A correct partial plan produces no inventory, cost or length errors. Each `part-quantity-mismatch` is mirrored as an `invalid-plan` warning (existing loop). `totalCost` is the cost of the returned plans.

`capacity` follows the same rule in both optimizers (decision 8).

## Phases

### P1: Sheet guillotine, `missing-price` and `capacity` fixes

- **depends_on:** none
- **files:** modify `src/sheet.ts`, `tests/sheet.test.ts`, `CHANGELOG.md`, `docs/CODES.md`; create `vectors/sheet/oversize-part-guillotine.json`
- **ripple tests:** in `tests/sheet.test.ts`, the case "reports oversize/capacity and validates missing width without quantity noise" asserts `capacity` for a problem where every part is oversize, so it breaks (updated in step 4). The price 0 case, `vectors/sheet/zero-price-missing.json` and the `capacity` cases in the pool tests and project vectors leave a placeable part unplaced and must still pass unchanged.
- **parallel_safe:** no · **effort:** low · **size:** M

Steps:

1. In `pack()` in `src/sheet.ts`, replace `if (!choice) { if (!placements.length) return; break; }` with `if (!choice) continue;`, and add `if (!placements.length) return;` after the item loop, before the final `return`.
2. Add a module-level helper and use it in the existing `oversize` loop in `optimizeSheets` in place of the inline orientation expression:
   ```ts
   function fitsSheet(part: SheetPart, stock: SheetStock, trim: number): boolean {
     const orientations = [[part.width, part.length], ...(part.grainLocked ? [] : [[part.length, part.width]])];
     return orientations.some(([w, h]) => w! <= stock.width - 2 * trim && h! <= stock.length - 2 * trim);
   }
   ```
3. Replace the body of the `if(!selected)` branch with the following. Both message texts stay as they are.
   ```ts
   if (!selected) {
     if (remaining.some(i => stocks.some(s => fitsSheet(i.part, s, problem.trim)))) {
       if (stocks.some(s => priceOf(s) === undefined && s.quantityLimit !== 0 &&
         (used.get(s.id)?.owned ?? 0) >= (s.ownedQuantity ?? 0) &&
         remaining.some(i => fitsSheet(i.part, s, problem.trim))))
         warnings.push({ code: 'missing-price', message: 'Sheet stock requires a positive price or remaining owned quantity' });
       warnings.push({ code: 'capacity', message: 'Available owned and limited sheet quantities are insufficient' });
     }
     break;
   }
   ```
4. In `tests/sheet.test.ts`, in the existing case named above, change the `capacity` assertion for the `tiny` problem to expect `false`, keep the `oversize` assertion, and rename the case to "reports oversize without capacity and validates missing width without quantity noise".
5. Create `vectors/sheet/oversize-part-guillotine.json`:
   - `description`: "Skips an oversize panel and still selects the guillotine layout for the remaining panels."
   - `input`: the `input` of `vectors/sheet/basic-guillotine.json`, with this part appended to `parts`: `{ "id": "oversize", "name": "Oversize Panel", "length": 3048000, "width": 457200, "quantity": 1, "grainLocked": true }`.
   - `expected.plans`: exactly the `expected.plans` of `basic-guillotine.json`.
   - `expected.warnings`, in order: `{ "code": "oversize", "message": "Oversize Panel does not fit available sheet stock", "partId": "oversize" }`, `{ "code": "invalid-plan", "message": "Part quantity mismatch: oversize", "partId": "oversize" }`.
   - `expected.totalCost`: 6500.
   - `expected.verification`: `{ "valid": false, "errors": [{ "code": "part-quantity-mismatch", "message": "Part quantity mismatch: oversize", "partId": "oversize" }] }`.
6. In `CHANGELOG.md`, merge `[Unreleased]` into exactly one `### Added`, one `### Changed` and one `### Fixed` section, in that order, keeping every existing bullet. Add under Changed: "`optimizeSheets` no longer reports `capacity` when the only unplaced parts are oversize; they are reported as `oversize`." Add under Fixed:
   - "Sheet guillotine layouts are no longer discarded when a part does not fit: unfit parts are skipped, so `cheapest` mode does not silently fall back to strips."
   - "`optimizeSheets` reports `missing-price` only when unpriced stock that could be bought would have fit an unplaced part."

Tests to add in `tests/sheet.test.ts`:

- **Oversize keeps guillotine.** Using the new vector's input, `plans` equals the plans for the same input without the oversize part, `plans[0].layout` is `guillotine`, `totalCost` is 6500, `verification.valid` is false with only `part-quantity-mismatch` for `oversize`.
- **`missing-price` matrix.** `kerf: 0`, `trim: 0`, part `panel` 80x80 quantity 2 grain locked, stock `priced` 100x100 price 10 `quantityLimit: 1`, plus an `unpriced` stock. Every case returns one plan, except the last.
  - `unpriced` 50x50: warning codes `['capacity', 'invalid-plan']`.
  - `unpriced` 100x100: `['missing-price', 'capacity', 'invalid-plan']`.
  - `unpriced` 100x100 with `quantityLimit: 0`: `['capacity', 'invalid-plan']`.
  - Only stock is `unpriced` 100x100 with `ownedQuantity: 1`: one owned plan, `['missing-price', 'capacity', 'invalid-plan']`.
  - Only an oversize 500x500 part with `unpriced` 100x100: no plans, `['oversize', 'invalid-plan']`.
- **Oversize and capacity together.** `kerf: 0`, `trim: 0`, parts `panel` 80x80 quantity 2 grain locked and `big` 500x500, only stock `priced` 100x100 price 10 `quantityLimit: 1`: one plan, warning codes `['oversize', 'capacity', 'invalid-plan', 'invalid-plan']`.
- **No stock.** The file's base `problem` with `stock: []`: no plans, warning codes `['no-stock', 'oversize', 'oversize', 'invalid-plan', 'invalid-plan']` (no `capacity`).
- **Orientation in the fit check.** Part length 40, width 90, quantity 3; stock `priced` 100x100 price 10 `quantityLimit: 1`; stock `unpriced` length 90, width 40. With `grainLocked: true` there is no `missing-price`; with `grainLocked: false` there is.

Acceptance: the cases above pass; all pre-existing sheet vectors are unchanged.

Checks: `npx vitest run tests/sheet.test.ts tests/vectors.test.ts tests/codes.test.ts` and `npm run typecheck`.

**docs:** `CHANGELOG.md` `[Unreleased]`. `docs/CODES.md`, `PlanWarningCode` table, Meaning column of `capacity` only: "A part that fits the stock is left unplaced because owned and limited stock quantities ran out". `docs/ARCHITECTURE.md`: no change needed for this phase.

### P2: Board partial plans and board `missing-price`

- **depends_on:** P1 (shares `CHANGELOG.md` and `docs/CODES.md`)
- **files:** modify `src/board.ts`, `tests/board.test.ts`, `tests/pools-allocation.test.ts`, `vectors/board/oversize-part.json`, `CHANGELOG.md`, `docs/CODES.md`, `docs/ARCHITECTURE.md`; create `vectors/board/partial-capacity.json`, `vectors/board/partial-missing-price.json`
- **ripple tests:** `vectors/board/oversize-part.json` is the only existing vector whose output changes. Existing assertions in `tests/board.test.ts`, the pool tests and project vectors (including `pool-capacity-exhausted.json`) are expected to keep passing.
- **parallel_safe:** no · **effort:** medium · **size:** L

Steps:

1. In `src/board.ts`, replace `planForOrder` and `selectStockMix` with:
   - `type Selection = { plans: BoardPlan[]; unplaced: Piece[]; cost: number };`
   - `planForOrder(pieces, order, problem): Selection`. Same loop body as today, except: `break` at the top of the loop when nothing remains (replacing the early `return plans`), and always return `{ plans, unplaced: remaining, cost: <sum of plan.cost> }` (never `undefined`).
   - A comparison and the selector:
     ```ts
     function isBetter(a: Selection, b: Selection): boolean {
       if (a.unplaced.length !== b.unplaced.length) return a.unplaced.length < b.unplaced.length;
       if (a.cost !== b.cost) return a.cost < b.cost;
       return a.plans.length < b.plans.length;
     }

     function selectStockMix(pieces: Piece[], stocks: BoardStock[], problem: BoardProblem): Selection {
       let best: Selection | undefined;
       for (const order of permutations(stocks)) {
         const candidate = planForOrder(pieces, order, problem);
         if (!best || isBetter(candidate, best)) best = candidate;
       }
       return best!; // callers pass at least one stock
     }
     ```
2. In `optimizeBoards`, replace the `selected` variable and its branch with `let plans: BoardPlan[] = [];`. Keep the `no-stock` branch. In the other branch:
   - keep the `oversized` computation and its warnings unchanged;
   - `const oversizedIds = new Set(oversized.map(part => part.id));`
   - `const selection = selectStockMix(pieces.filter(piece => !oversizedIds.has(piece.id)), stocks, problem); plans = selection.plans;`
   - if `selection.unplaced.length > 0`: push `missing-price` when the condition below holds, then push `capacity` (both messages unchanged);
     ```ts
     stocks.some(stock => priceOf(stock, problem) === undefined && stock.quantityLimit !== 0 &&
       plans.filter(plan => plan.stockId === stock.id && plan.ownedUsed === 1).length >= (stock.ownedQuantity ?? 0) &&
       selection.unplaced.some(piece => fits([piece], stock, problem.kerf, problem.trim)))
     ```
   - then run the existing `unverified-fit` block over `plans`, unconditionally.

   Remove `const plans = selected ?? [];`. Leave the verification call, the `invalid-plan` loop and the return as they are.
3. Update the doc comment on `optimizeBoards` to say that it returns the parts that can be placed, that orderings are ranked by pieces placed, then cost, then plan count, and that verification fails when any requested piece is missing. Do not write code literals of the form `code: '...'` in comments (`tests/codes.test.ts` scans the source).
4. Update `vectors/board/oversize-part.json`:
   - `description`: "Plans the parts that fit and reports an oversize warning and failed verification for a part longer than every available board."
   - `expected.plans`: one plan `{ "stockId": "board-8ft", "stockCount": 1, "ownedUsed": 0, "cost": 900, "usedLength": 787400, "wasteLength": 1651000, "offcuts": [1651000], "cuts": [{ "partId": "short-rail", "length": 762000 }] }`.
   - Remove the `short-rail` entry from both `expected.warnings` and `expected.verification.errors`.
   - `expected.totalCost`: 900.
5. Create the two vectors. Both use `kerf: 0`, `trim: 0`, parts without names.
   - `partial-capacity.json` ("Returns the boards that can be bought within the purchase limit and reports the shortfall.")
     - Input: parts `rail` length 60 quantity 3; stock `stock` length 100 price 10 `quantityLimit: 2`.
     - Expected: two identical plans `{stockId: "stock", stockCount: 1, ownedUsed: 0, cost: 10, usedLength: 60, wasteLength: 40, offcuts: [40], cuts: [{partId: "rail", length: 60}]}`; `totalCost: 20`.
     - Warnings: `capacity` ("Available owned and limited stock quantities are insufficient"), then `invalid-plan` ("Part quantity mismatch: rail", `partId: "rail"`).
     - Verification: invalid with one `part-quantity-mismatch` for `rail`, same message.
   - `partial-missing-price.json` ("Uses unpriced owned stock, then reports an oversize part, the missing price and the capacity shortfall.")
     - Input: parts `rail` length 60 quantity 2 and `beam` length 150 quantity 1; stock `owned` length 100 `ownedQuantity: 1`, no price.
     - Expected: one plan `{stockId: "owned", stockCount: 1, ownedUsed: 1, cost: 0, usedLength: 60, wasteLength: 40, offcuts: [40], cuts: [{partId: "rail", length: 60}]}`; `totalCost: 0`.
     - Warnings in order: `oversize` ("beam does not fit available stock length or cross-section", `beam`); `missing-price` ("Stock requires a positive price or remaining owned quantity"); `capacity`; `invalid-plan` for `rail`; `invalid-plan` for `beam` (messages "Part quantity mismatch: <id>").
     - Verification: invalid with `part-quantity-mismatch` for `rail` then `beam`.
6. Add the tests listed below.
7. Update docs (see **docs**).

Tests in `tests/board.test.ts` (`kerf: 0`, `trim: 0` unless the existing fixture is used):

- **Existing oversize case:** additionally mix one fitting part with the oversize one and assert the fitting part is in `plans`, the cost is non-zero, and only the oversize part has `part-quantity-mismatch`.
- **Existing capacity case** (`quantityLimit: 1`): additionally assert one plan, `totalCost: 8000`, no `missing-price`, and `verifyBoardPlan` reports only `part-quantity-mismatch`.
- **More pieces beats lower cost:** parts `x` 60; `y` 50 quantity 2 with crossSection 20x20; `big` 500. Stock `a` length 100, width 30, thickness 30, price 10, limit 1; stock `b` length 60, width 10, thickness 10, price 100, limit 1. Expect `x` on `b`, both `y` on `a`, `totalCost: 110`, warnings `['oversize', 'invalid-plan']`.
- **Equal pieces, lower cost wins:** parts `ok` 60, `big` 500; stocks `a` length 100 price 20, `b` length 100 price 10. Expect one plan on `b`, cost 10.
- **Equal pieces and cost, fewer plans wins:** parts `half` 50 quantity 2, `big` 500; stocks `a` length 50 `ownedQuantity: 2`, `b` length 100 `ownedQuantity: 1`. Expect one plan on `b`.
- **`missing-price` matrix:** parts `rail` 80 quantity 2; stock `priced` length 100 price 10 limit 1, plus `unpriced`: length 50 gives `['capacity', 'invalid-plan']`; length 100 gives `['missing-price', 'capacity', 'invalid-plan']`; length 100 with `quantityLimit: 0` gives `['capacity', 'invalid-plan']`. Also length 100 with a cross-section too small for a part that has one (priced stock large enough): no `missing-price`.
- **All oversize with unpriced stock:** part 500, stock length 100: no plans, `['oversize', 'invalid-plan']`.
- **Partial with unverified cross-section:** parts `rail` 60 with a crossSection, `beam` 150; stock length 100 price 10, no width/thickness. Expect one plan, warnings `['oversize', 'unverified-fit', 'invalid-plan']`, errors `cross-section-unverified` (rail) and `part-quantity-mismatch` (beam).
- **Partial with missing length:** one usable part, one `length: 0`, one oversize: the usable part is planned and warnings start `['missing-length', 'oversize']`.
- **Determinism:** reversing the `stock` array of the fewer-plans case gives a deeply equal result.

Test in `tests/pools-allocation.test.ts`:

- **Partial material consumes pool stock.** Pool `shared` (board, `quantityLimit: 2`). Material `first`: parts 500 and 60, stock length 100 price 10 pooled. Material `second`: part 60 quantity 2, same stock shape pooled. Expect `pools[0]` `purchased: 2`, one purchase per material, `totalCost: 20`, warning codes `first`: `['oversize', 'invalid-plan']`, `second`: `['capacity', 'invalid-plan']`, `verification.valid` false, and `verifyProjectPools` returns valid.

Acceptance: all of the above pass; the other board and project vectors are unchanged.

Checks: `npx vitest run tests/board.test.ts tests/board.performance.test.ts tests/vectors.test.ts tests/codes.test.ts tests/pools-allocation.test.ts tests/pools-pinned-first.test.ts tests/pools-verify.test.ts` and `npm run typecheck`.

**docs:**
- `CHANGELOG.md` `[Unreleased]`: under Changed, "`optimizeBoards` returns partial plans when a part is oversize or stock runs out, instead of no plans; orderings are ranked by pieces placed, then cost, then fewer plans. `totalCost` and shared pool usage include these partial plans, and verification still fails." Under Fixed, "`optimizeBoards` reports `missing-price` only when unpriced stock that could be bought would have fit an unplaced part."
- `docs/CODES.md`, `PlanWarningCode` table, Meaning column only (keep the table format): `oversize` = "A part cannot fit any available stock; other parts are still planned"; `missing-price` = "Parts are left unplaced and stock without a positive price, with no owned quantity remaining and no purchase limit of 0, could have fit one of them". The `capacity` meaning was updated in P1 and applies to boards as written.
- `docs/ARCHITECTURE.md`: in the Linear optimizer row add "returns partial plans when parts are oversize or stock runs out"; in section 3, step 4, add "Board and sheet optimizers keep the plans for the parts they could place; the embedded verification fails when any requested part is missing."

### P3: Behaviour documentation and doc drift

- **depends_on:** P2
- **files:** modify `src/types.ts` (comments only), `README.md`, `docs/CODES.md`, `docs/ARCHITECTURE.md`, `STRATEGY.md`, `CONTRIBUTING.md`
- **ripple tests:** none; `tests/codes.test.ts` parses `docs/CODES.md` and must stay green.
- **parallel_safe:** no · **effort:** low · **size:** M

Steps:

1. Add `/** */` comments in `src/types.ts` (no type changes):
   - `BoardStock.price` and `SheetStock.price`: "Price in the caller's integer currency unit. Missing or 0 means this stock cannot be bought; only `ownedQuantity` is used." On `BoardStock.price` also mention that `priceBasis` decides whether it is per piece or per board foot.
   - `BoardProblem.trim`: "Length reserved once per board."
   - `SheetProblem.trim`: "Margin removed from each of the four edges of every sheet."
   - `SheetStock.thickness`: "Informational only; not used for fitting."
   - `BoardPlan.stockCount` and `SheetPlan.stockCount`: "Always 1 in 0.x: each plan describes one board (or sheet). Verifiers reject other values."
   - `BoardResult.plans` and `SheetResult.plans`: "Plans for the parts that could be placed. May be partial; check `verification.valid`."
2. In `README.md`, add a section `## Behavior notes` after `## Design rules` with these bullets:
   - Partial plans: both optimizers return plans for what fits, with `oversize` warnings for parts that fit no stock and `capacity` (and `missing-price` when applicable) warnings when parts that do fit are left over because stock ran out; `verification.valid` is false whenever a requested part is not placed, so check it before using a result. Board results rank stock orderings by pieces placed, then cost, then fewer plans. This is a heuristic search, not a guaranteed optimum.
   - Price: missing or 0 means the stock cannot be bought; only owned quantity is used.
   - Trim: board `trim` is reserved once per board; sheet `trim` is taken from each of the four edges.
   - Sheet `thickness` is informational and not used for fitting.
   - `stockCount` is always 1 in 0.x; verifiers reject other values.
3. In `docs/CODES.md`, add a `## Partial plans` section before the `PlanWarningCode` table heading, in prose only (no tables): plans may be partial; unplaced parts appear as `part-quantity-mismatch` verification errors and matching `invalid-plan` warnings; unpriced (missing or 0) stock is never bought; both optimizers report `capacity` only when a part that fits some stock is left unplaced, so parts that fit no stock are reported as `oversize` alone. Change the `invalid-stock-count` meaning to "A plan has a stock count other than 1".
4. In `docs/ARCHITECTURE.md`, replace the "Must not" cell of the Board verifier, Sheet verifier and Project pool verifier rows:
   - Board and sheet: "Import optimizer modules; shared validation and unit helpers are allowed"
   - Project pool: "Import optimizer modules (shared validation and unit helpers are allowed) or infer sharing from matching stock ids"

   In the Board verifier "Owns" cell, append "; keeps its own price function on purpose, separate from the optimizer's".
5. In `STRATEGY.md`, leave the vision link, bets, "Not now", change triggers and approval comment as they are, and replace two sections:
   - `## Current focus`: "Publish 0.1.0: the board and sheet optimizers and verifiers are extracted into this package; finish pre-release behaviour fixes and documentation, then publish the first 0.x version to npm."
   - `## Current facts`:
     - "The optimizers, verifiers, golden vectors and tests are implemented and committed in this repository."
     - "The package has not been published to npm."
     - "A tag-triggered publish workflow exists; the first release is manual (see `docs/RELEASING.md`)."
     - Keep the existing bullet about the package name and scope ownership verbatim.
6. In `CONTRIBUTING.md`, make two replacements and change nothing else:
   - The paragraph beginning "The library is pre-release and its code has not been added to this repository yet" becomes: "The library is pre-release: its code is in this repository and has not been published to npm yet. Bug reports, tested changes, and comments on the [vision](VISION.md), [strategy](STRATEGY.md) and [architecture](docs/ARCHITECTURE.md) are all useful."
   - In "Make a change", item 4 becomes: "Run the checks listed in the [README](README.md#development) Development section. Describe the change and its verification in your pull request."

Acceptance: each statement in decision 2 of the scope (thickness, stockCount) and each documentation item (price, trim, partial plans) appears in the type comments and README; `docs/ARCHITECTURE.md` no longer says verifiers share no code with optimizers; `STRATEGY.md` no longer says there are no commits; `CONTRIBUTING.md` no longer says the code is missing from the repository or that the checks do not exist yet.

Checks: `npm run typecheck`, `npm run build`, `npx vitest run tests/codes.test.ts`.

**docs:** `README.md` (Behavior notes), `docs/CODES.md`, `docs/ARCHITECTURE.md` section 2, `STRATEGY.md`, `CONTRIBUTING.md`. `CHANGELOG.md`: no further entry.

## Acceptance criteria (overall)

| Scope item | Observable result |
|---|---|
| 1. Board partial plans | An oversize part or exhausted stock still yields plans for placeable parts, with warnings and `verification.valid: false`; tie rule covered by three tests |
| 2. thickness / stockCount | Both kept, documented in types and README; verifiers unchanged (they already reject `stockCount !== 1`) |
| 3. Guillotine packer | With an oversize part, `cheapest` mode still returns the guillotine plan (cost 6500 in the new vector; current code returns two strip sheets at 13000) |
| 4. `missing-price` | Both optimizers emit it only under the condition in design decision 7 |
| `capacity` parity | Neither optimizer emits `capacity` when the only unplaced parts are oversize; both emit it when placeable parts are left because stock ran out (decision 8) |
| 5. Documentation | Price, trim, partial plans, thickness and stockCount documented in types, README and CODES |
| 6. Doc drift | STRATEGY and CONTRIBUTING current; one Added / Changed / Fixed under Unreleased; verifier import rule reworded |
| Tests | One vector updated, three added; `tests/codes.test.ts` green |

**PlankPlan Studio adapter impact** (the adapter is not in this repository, so this is unverified): it maps warnings and errors only, so no code change is expected. Observable differences: board results can have non-empty `plans` and non-zero `totalCost` while verification fails; only unplaced parts produce `part-quantity-mismatch` / `invalid-plan` (previously every part); `missing-price` appears less often; sheet results whose only unplaced parts are oversize (or that have no stock) no longer carry `capacity`; sheet results with unfit parts can differ in layout and cost; later materials sharing a pool can receive less stock. Anything that treats an empty `plans` array as the failure signal must use `verification.valid`.

## Checks (overall)

From the README Development section:

```sh
npm install
npm run typecheck
npm run build
npm test
npm pack --dry-run
```

Passing means: typecheck and build exit 0, every test passes (including `tests/codes.test.ts`, all golden vectors and the two-second board performance test), and `npm pack --dry-run` lists only `dist`, `README.md`, `LICENSE`, `CHANGELOG.md` and `package.json`.

Verification status of expected data: the proposed logic was applied to an in-memory build and compared with the repository. All existing board, sheet and project vectors were unchanged except `vectors/board/oversize-part.json`. The new vector outputs (for the sheet vector, apart from the `capacity` warning since removed from its expected list), the three tie-rule cases, the length-based `missing-price` cases and the pool consumption scenario matched the values above. Not run: the Vitest suite, typecheck, and the orientation, cross-section, owned-exhausted sheet, partial unverified-fit, missing-length mix and determinism cases, and the sheet `capacity` cases (oversize only, oversize with capacity, no stock).

## Manual checks (owner)

None. The new `STRATEGY.md` wording in P3 is approved.

## Risks and open questions

- **Shared pools:** a board material that cannot be fully satisfied now consumes pool stock that previously passed to later materials. Intended by partial plans; allocation order is unchanged.
- **Maximum placement is heuristic:** each stock keeps its first first-fit-decreasing bins, so a different packing could sometimes place more pieces. With more than five stock entries only the first two positions of the ordering vary.
- **Piece count ranks above cost:** an ordering that places more short pieces wins even if it costs much more or leaves a longer piece unplaced.
- **Performance:** problems with oversize parts now run the ordering search instead of returning early; the cost is comparable to a feasible problem of the same size.
- **Architecture doc versus code:** the one disagreement found in the touched areas is the verifier independence wording, fixed in P3.
- The npm registry fact retained in `STRATEGY.md` was not rechecked.

## Out of scope / do not touch

- Exporting `PLAN_WARNING_CODES` / `VERIFICATION_ERROR_CODES` from `src/index.ts`.
- Pool allocation order, and `src/project.ts` generally.
- Missing-length parts keeping verification invalid.
- Board trim semantics.
- Diagrams (parked).
- Verifier logic (`src/verify-board.ts`, `src/verify-sheet.ts`, `src/verify-pools.ts`), `src/validate.ts`, `package.json` version.
- No push, tag or npm publish.

### Critical Files for Implementation
- src/board.ts
- src/sheet.ts
- tests/board.test.ts
- tests/sheet.test.ts
- docs/CODES.md

## Run log
### 1. Planned (2026-12-09)

- Planner: sonnet, medium effort. No separate scouts.
- plan_time: n/a. plan_usage: +9% session, +1% weekly (approximate; includes other activity on the account).
- Approved with two changes, applied to the plan above: sheets report `capacity` under the same rule as boards, and `CONTRIBUTING.md` joined P3.

### 2. Implementer started (2026-12-09)

- Requested: codex, gpt-6.1-terra, medium (from the run instruction). Reviewer requested: antigravity.
- Dispatch ctx_ad28afab18c7, task task_6275363ef464, run run_0c2ac0dfa109. Kept open for fixes.
- Usage before start: codex session 27%, weekly 97%.
- Baseline: main at 89efa4c, only docs/plans/cutlist-behaviour-fixes/ untracked. Wrap-up is manual (no finalize=auto).

### 3. Implementer report (2026-12-09)

- STATUS: done.
- PHASES: P1 luna_phase_1 (gpt-6-luna, low) done; P2 luna_phase_2 (gpt-6-luna, medium) done; P3 luna_phase_3 (gpt-6-luna, low) done.
- FILES CHANGED: src/board.ts, src/sheet.ts, src/types.ts (comments); tests/board.test.ts, tests/sheet.test.ts, tests/pools-allocation.test.ts; vectors/board/oversize-part.json (updated), vectors/board/partial-capacity.json, vectors/board/partial-missing-price.json, vectors/sheet/oversize-part-guillotine.json (new); CHANGELOG.md, README.md, CONTRIBUTING.md, STRATEGY.md, docs/CODES.md, docs/ARCHITECTURE.md. Confirmed by git status.
- CHECKS RUN: focused suites, typecheck, build, pack dry-run, git diff --check passed (per subagents); `npm test -- --maxWorkers=2` passed, 128 tests (rerun by orchestrator); lint not run (no script); npm install not run.
- DEVIATIONS: existing sheet oversize-only capacity assertion updated, as planned.
- OPEN ISSUES: no manual checks specified; runtime model identities of orchestrator and subagents unverified by the worker; changes uncommitted.
- MODELS: Orca launched codex gpt-6.1-terra/medium (matches request); subagent models are as requested, not verified.
- cost: stage=implement harness=codex model=gpt-6.1-terra/medium time=9m35s usage=+5% session, +1% weekly

### 4. Review started (2026-12-09)

- Choice: review with antigravity gemini-4-neon, high, read-only (coordinator's answer; owner chose it in advance).
- Dispatch ctx_682fc08e21f5, task task_f77bbd4f2159.
- Usage before start: antigravity Gemini Models weekly 75%, five-hour 7%.

### 5. Review round 1 (2026-12-09)

- Reviewer: antigravity gemini-4-neon, high. Verdict: fixes-needed (2 minor, no blocker or major).
- Checks: typecheck, `npm test -- --maxWorkers=2` (128 tests), build and pack dry-run passed.
- F1 minor conv root=model tests/sheet.test.ts, vectors/sheet/oversize-part-guillotine.json mixed or CRLF line endings -> convert both to LF.
- F2 minor test root=model tests/sheet.test.ts:177-195, tests/board.test.ts:81-84,119 plan-specified assertions missing (plan count, ownedUsed, totalCost, error partId) -> add them.
- Dropped part of F1: converting CHANGELOG.md, README.md, docs/ARCHITECTURE.md and tests/board.test.ts. Their index copies are LF and core.autocrlf=input, so commits are LF either way.
- Not verified by the reviewer: npm install, PlankPlan Studio impact, npm ownership statement in STRATEGY.md.
- cost: stage=review harness=antigravity model=gemini-4-neon/high time=4m39s usage=+0% session, +0% weekly

### 6. Fixes sent (2026-12-09)

- Choice: apply F1 and F2. Decided by this session after the coordinator stopped without answering and told it to decide.
- Sent to the implementer: follow-up dispatch ctx_805ba26af899, task task_8067dbdc493e.
- Usage before send: codex session 34%, weekly 98%.
- Confirmed afterwards by the coordinator: the owner chose to apply F1 and F2.

### 7. Fix round 1 report (2026-12-09)

- STATUS: done. F1 fixed (both files LF, confirmed by git ls-files --eol), F2 fixed (assertions added). Nothing disputed.
- PHASES: luna_fix_1 (gpt-6-luna, low requested; runtime identity unverified).
- FILES CHANGED: tests/sheet.test.ts, tests/board.test.ts, vectors/sheet/oversize-part-guillotine.json.
- CHECKS RUN: focused vitest passed, 44 tests; typecheck passed (per subagent); git diff --check passed (confirmed); lint not run (no script). Full suite not rerun after the fixes.
- DEVIATIONS: the orchestrator's own review found three assertions still missing and a follow-up added them.
- cost: stage=fixes harness=codex model=n/a (follow-up dispatch records none) time=2m18s usage=+0% session, +0% weekly

### 8. Completed (2026-12-09)

- Built: `optimizeBoards` returns partial plans; sheet guillotine skips items that do not fit; `missing-price` and `capacity` follow the same conditions in both optimizers; docs updated.
- Files: src/board.ts, src/sheet.ts, src/types.ts; tests/board.test.ts, tests/sheet.test.ts, tests/pools-allocation.test.ts; vectors/board/oversize-part.json, partial-capacity.json, partial-missing-price.json; vectors/sheet/oversize-part-guillotine.json.
- Docs updated: CHANGELOG.md, README.md, CONTRIBUTING.md, STRATEGY.md, docs/CODES.md, docs/ARCHITECTURE.md.
- Checks: full suite rerun by this session after the fixes, 128 tests passed. Typecheck, build and pack dry-run passed in review round 1; typecheck passed again in the fix round (per subagent). No lint script; npm install not run.
- Review: 1 round, 2 minor findings, both fixed. No re-review: decided by this session after the coordinator stopped without answering.
- Open: changes uncommitted; subagent runtime models unverified; PlankPlan Studio impact not reviewed. Implementer left open.
- Models reported: codex gpt-6.1-terra medium (orchestrator), gpt-6-luna low/medium (requested, unverified); antigravity gemini-4-neon high (reviewer).
- Cost summary (size L):
  - plan: claude sonnet/medium, time n/a, usage +9% session, +1% weekly
  - implement: codex gpt-6.1-terra/medium, 9m35s, +5% session, +1% weekly
  - review: antigravity gemini-4-neon/high, 4m39s, +0% session, +0% weekly
  - fixes: codex, model n/a, 2m18s, +0% session, +0% weekly
  - total worker time: 16m32s (planning not measured)
<!-- run-log-end -->
