---
name: cutlist-packing-efficiency
type: orc-plan
status: COMPLETED
source_brainstorm: docs/plans/cutlist-packing-efficiency/cutlist-packing-efficiency-orc-brainstorm.md
planner: antigravity:claude-sonnet-5-5-medium/medium
implementer: codex gpt-6.1-terra medium
dispatch: ctx_7ac0e06c2b44
created: 2026-12-12
phases: 5/5
size: M
files: 9
plan_time: pending
plan_usage: pending
review: fixed
reviewer: antigravity/gemini-4-hydrogen
review_rounds: 2
findings: 1
fixed: 1
dropped: 0
fix_cats: {test: 1}
fix_roots: {}
---

# Plan: cutlist-packing-efficiency

## Plan (approved)

**Summary.** Four fixes, in the owner's order. P1 measures whether a 10000-piece strip tree overflows the stack (F9); P2 fixes it only if P1 shows it does. P3 stops the 720-order cap from allocating the full cubic set first (F8). P4 lets the board optimizer redistribute the last bin into two earlier bins before it truncates at availability (F5). P5 adds a horizontal-first guillotine candidate for sheets in cheapest mode (F4). F4 and F5 apply only to the improved ("best") run, so the legacy baseline stays byte-identical and the existing "improved never worse than legacy" guard still protects every result.

**Alignment.** Aligned, not in current strategy (VISION: "A plan is only returned with its verification", cheaper verified plans, "Small and honest"; STRATEGY's 0.2.0 bets are schemas/vectors and Studio adoption, and its change trigger says to fix adoption blockers before more optimizer work; advisory only). `docs/ARCHITECTURE.md`, `CHANGELOG.md` and `docs/optimizer-notes.md` exist; `docs/decisions/` does not (no ADR phases).

**Dependencies (read before editing).** `cutlist-numeric-integrity` and `cutlist-verification-and-selection` must be implemented first (drafts: `docs/plans/cutlist-numeric-integrity/cutlist-numeric-integrity-orc-plan.md`, `docs/plans/cutlist-verification-and-selection/cutlist-verification-and-selection-orc-plan.md`). They edit the same files in other regions:

| File | Their change | Our change (different region) |
|---|---|---|
| `src/sheet.ts` | numeric P3: BigInt `usedArea`/`wasteArea`, safe totals | P1 export `cutCount`; P2 `cutCount`, `buildStrip`, `rips`; P5 `tryPlacement`, `pack`, candidate loop in `runGreedy` |
| `src/verify-sheet.ts` | numeric P3: BigInt area and cost checks; P4: part name in quantity message | P2 only: the `visit` closure (explicit stack) |
| `src/board.ts` | numeric P3: totals; verification P2: `Selection.unknownFits`, `isBetter`, `rank`, `targetOptions`, `downgrade`, end of `selectStockMix` | P3 `permutations`; P4 `planForOrder` plus a new `rebalanceLastBin`, and the candidate loop at the top of `selectStockMix` |
| `CHANGELOG.md`, `docs/CODES.md` | `### Fixed` entries | append to the existing `### Fixed` heading under `## [Unreleased]`; never create a second one; `docs/CODES.md` is not touched |

Locate code by function name, not line number (the report's line numbers are from commit `97ad164` and will have moved). Do not revert, reflow or rename their changes. If one of those plans was implemented differently from its draft, re-ground by function name and note it in the Run log.

### Overview

| id | goal | files | steps | parallel_safe | effort | size |
|---|---|---|---|---|---|---|
| P1 | Measure stack depth for a 10000-piece strip tree (F9); record result | 3 | 6 | no | medium | M |
| P2 | F9 fix, only if P1 recorded an overflow: tail-built strip trees, iterative verify walk and tree count | 4 | 6 | no | medium | M |
| P3 | Stop the stock-order loops at 720 orders (F8) | 3 | 4 | no | low | M |
| P4 | Redistribute the last bin into two earlier bins before truncating (F5) | 5 | 7 | no | medium | M |
| P5 | Horizontal-first guillotine candidate for sheets, best run only (F4) | 5 | 8 | no | heavy (adds candidates to every `cheapest` sheet run; golden vectors and benchmark may move) | M |

Size M · 5 phases · 9 files · 0 parallel_safe · longest chain P1 → P2 → P3 → P4 → P5 · risk medium (P4 and P5 change which plan wins in some problems; legacy runs stay identical and the improved result must still verify and be no worse).

### Design decisions

1. **F9 is measured before it is fixed.** P1 adds `tests/sheet.depth.test.ts` and no production code except exporting `cutCount` (internal, not re-exported from `src/index.ts`, same pattern as `areaCompare`). P2 runs only if P1's measurement shows a `RangeError: Maximum call stack size exceeded` in construction, verification, tree counting or serialization of the strip chain. If nothing overflows, P2 is marked skipped in the Run log and the test stays as a depth guard.
2. **What is measured.** Fixture `F9`: stock `{ id: 's', width: 1, length: 10000, price: 1 }`, part `{ id: 'p', width: 1, length: 1, quantity: 10000, grainLocked: true }`, `kerf: 0`, `trim: 0`, `layout: 'simplestCuts'`. Both the construction path (`optimizeSheets`) and the downstream consumers are measured separately. For the downstream cases the test builds the 9999-cut chain by hand in a loop (no recursion), so verification, counting and serialization are measured even if construction overflows: `verifySheetPlan` on a hand-built `SheetPlan`, `cutCount` on the chain, and `formatResultJson` on a `SheetResult` holding it. Each case reports the measured outcome with `console.info`.
3. **Guillotine path is probed, not fixed.** One additional record-only case runs the same fixture with `layout: 'cheapest'` inside a try/catch and logs whether the guillotine builder (`pack`, `replaceTree`) overflows. It asserts nothing. Any fix there is out of scope and goes to the coordinator as a new finding.
4. **F9 fix design (P2).** Tail-built strip trees: replace the recursive closures `cross` (inside `buildStrip`) and `rips` with a forward pass that records positions and pushes placements and offcuts in exactly the current order, then folds the nodes from the tail. The verifier `visit` becomes an explicit stack in pre-order (push `after`, then `before`) so error order and `leaves` order are unchanged. `cutCount` becomes an iterative counter. `replaceTree` (guillotine only) is not touched. Output for existing inputs must stay byte-identical (the golden vectors and `tests/sheet.test.ts` guard it). If only JSON serialization overflows (native `JSON.stringify`), P2 does not invent a serializer: it fixes the rest, records the finding and asks the coordinator (open question 1).
5. **F8 design (P3).** In `permutations`, the `items.length > 5` branch becomes two nested `for` loops that return as soon as 720 orders exist. Traversal order (`i` outer, `j` inner, skipping `i === j`, then the remaining items in original order) is unchanged. The `visit` branch for 5 or fewer items already stops at the limit and is not touched. `permutations` gets an `export` (internal, not in `index.ts`) so the test can call it directly.
6. **F5 design (P4).** `planForOrder` takes a new parameter `rebalance: boolean`. When true and `pack(...)` returns more bins than `available`, it calls `rebalanceLastBin`:
   - Take the last bin plus every pair `(i, j)` of earlier bins (`i < j`, in ascending order). Only the first `MAX_REBALANCE_BINS = 16` earlier bins are considered and a pair is skipped when its union has more than `MAX_REBALANCE_PIECES = 14` pieces or its total length plus the kerf cannot possibly fit two bins.
   - Sort the union by the `pack` comparator (length descending, then `compareIds`). For bitmasks `1 ... 2^(n-1)-1` ascending (piece 0 always in the first group), split into two groups and accept the first split where both groups pass `fits(group, stock, kerf, trim)`. `fits` already enforces length, kerf, trim and the cross-section rule.
   - Each group is kept in `pack` comparator order. The group holding piece 0 goes to index `i`, the other to `j`; the last bin is removed.
   - Repeat while bins exceed `available`, at most `bins.length - available` times. All work is on copies; if the count still exceeds `available` after the loop, or any step finds no split, return the original `pack` result unchanged (today's truncation is the fallback).
   - `selectStockMix` calls `planForOrder(..., false)` for the legacy candidate and `planForOrder(..., true)` for the improved candidate, so `mode: 'legacy'` and the legacy baseline are byte-identical. In `best` mode both are computed per order (one extra `pack` per order, negligible next to `downgrade`).
   - "Verify the winner under the original limits": rebalanced bins are accepted only when `bins.length <= available`, and the result still passes through the unchanged final `verifyBoardPlan(problem, plans)` with the caller's limits. The tests assert the limit and `verification.valid`.
7. **F4 design (P5).** `tryPlacement` and `pack` get an optional `horizontalFirst = false`. With `true`, the placement is split with the `y` cut first: the lower leaf spans the open rectangle's full width (`{ x, y: y + h + kerf, width, height: max(0, lowerHeight - kerf) }`), and the right leaf lies beside the part within the strip (`{ x: x + w + kerf, y, width: max(0, rightWidth - kerf), height: h }`). Tree: `cut y at h` (before: `cut x at w` (before: part, after: right leaf), after: lower leaf). Orientation options and the grain-lock rule are exactly as today (`grainLocked` or no rotation means no rotated option). Both `x`/`y` cut nodes remain valid under `verify-sheet.ts` `visit` as written.
8. **F4 scope of use.** `runGreedy` gets a `horizontal: boolean` parameter. `optimizeSheetsMode` passes `false` for the legacy run and `true` for the best run. For each stock in `cheapest` layout the candidate list is vertical guillotine, then (when `horizontal`) horizontal guillotine, then strips. The horizontal candidate is **kept only when it places strictly more area than the vertical guillotine candidate for the same stock and remaining items** (sum of placement rect areas, exact integer compare, BigInt if the numeric-integrity plan introduced an exact area helper there). When it places the same area or less it is discarded, so any problem the horizontal layout does not improve produces the same plan as today. This also keeps the existing comparator a total order (no new comparator keys). `simplestCuts` never produces a horizontal candidate. The candidate still goes through `isValidPacked` (the existing independent verifier call); `SheetPlan.layout` stays `'guillotine'`, so there is no public type change.
9. **Tests go in new files** (`tests/sheet.depth.test.ts`, `tests/board.packing.test.ts`, `tests/sheet.horizontal.test.ts`) so they do not collide with the edits the other two groups make to `tests/board.test.ts`, `tests/sheet.test.ts` and `tests/board.mixing.test.ts`. No new barrel or entry file is needed (vitest includes `tests/**/*.test.ts`).
10. **Test limits.** One test command at a time, at most 2 workers: every vitest command in this plan carries `--maxWorkers=2`.

### Phases

#### P1 · F9 stack depth measurement
- depends_on: none within this plan (requires the two earlier groups implemented first)
- **Owns:** `tests/sheet.depth.test.ts` (create), `src/sheet.ts` (modify: add `export` to `cutCount` only), `docs/optimizer-notes.md` (modify: record the measurement). Ripple tests: none (no behaviour change).
- **Steps:**
  1. Confirm the Node version (`node --version`; README requires 22 or newer for development; CI runs 22 and 24, the library targets 20 or newer). Record it.
  2. Add `export` to `cutCount` in `src/sheet.ts` (leave the function body alone in this phase).
  3. Create `tests/sheet.depth.test.ts` with fixture `F9` (Design decision 2) and a local helper `chain(n)` that builds a 9999-cut chain iteratively (`{ type: 'cut', axis: 'y', at: 1, kerf: 0, before: part, after: next }` built from the tail) and wraps it in a `SheetPlan` (placements and offcuts consistent with the chain so `verifySheetPlan` can pass).
  4. Add these cases (each with a 60 s timeout because the 10000-piece verification is quadratic; measure the time and keep the timeout well above it): "constructs a 10000-piece strip plan and verifies it" (`optimizeSheets(F9)`: 10000 placements, one plan, `verification.valid === true`), "verifySheetPlan walks a 9999-cut chain" (the hand-built plan is valid), "cutCount counts a 9999-cut chain" (equals 9999), "formatResultJson serializes a 9999-cut chain" (`JSON.parse` round trip gives the same tree depth), and the record-only guillotine probe (Design decision 3).
  5. Run `npx vitest run tests/sheet.depth.test.ts --maxWorkers=2` once and write down, per case, pass or the exact error, and the elapsed time. Do not change production code on a failure. Failing cases that name `Maximum call stack size exceeded` are the P1 result.
  6. Record the result: a short "Stack depth (F9)" entry in `docs/optimizer-notes.md` under "Lessons" (fixture, Node version, per-case outcome, measured depth if the test finds it), and a one-line outcome in the Run log (`F9 measured: overflow in <cases>` or `F9 refuted: all cases pass`). If an overflow is found, P2 runs and the failing cases stay in the file as the regression tests (they must be left failing at the end of P1 only if this phase is committed separately; otherwise mark them `it.fails` until P2 and remove the marker in P2). If nothing overflows, keep every case as a passing depth guard and skip P2.
- **Acceptance:** the fixture is measured under the local Node version; the per-case result and the P2 go/no-go decision are written in `docs/optimizer-notes.md` and the Run log; no production behaviour changes.
- **Checks:** `npx vitest run tests/sheet.depth.test.ts --maxWorkers=2`.
- **parallel_safe:** no · **effort:** medium · **docs:** `docs/optimizer-notes.md` (the measurement entry); no CHANGELOG entry (no behaviour change)

#### P2 · F9 fix (only if P1 recorded an overflow)
- depends_on: P1 (run only when P1's Run log line says overflow; otherwise mark skipped)
- **Owns:** `src/sheet.ts` (modify: `cutCount`, `buildStrip`/`cross`, `rips`), `src/verify-sheet.ts` (modify: the `visit` closure in `verifySheetPlan`), `tests/sheet.depth.test.ts` (modify: remove any `it.fails` markers), `CHANGELOG.md` (modify). Ripple tests: `tests/sheet.test.ts` strip cases (`uses full-length strips in simplest mode`, kerf-edge), `tests/vectors.test.ts` sheet vectors (`simplest-cuts-strips`, `strips-kerf-edge`, `strips-multi-sheet`), `tests/sheet.scoring.test.ts`, `tests/benchmark.test.ts`. Numeric-integrity P3 edits `verify-sheet.ts` area and cost lines and `sheet.ts` totals: re-read and keep them.
- **Steps:**
  1. Re-read `src/sheet.ts` and `src/verify-sheet.ts` as changed by the earlier groups.
  2. `cutCount`: iterative with an explicit array stack counting `cut` nodes.
  3. `packStrips`: rewrite `cross` as a forward pass over `strip.items` that, per item, creates the placement and the part rect exactly as today (same `placements.push` order), then the three ending cases of today's code: `remaining <= length` returns the part with no cut; `rest <= 0` builds the cut whose `after` is the zero-height edge offcut (not added to `offcuts`); otherwise advance `cy` and `remaining`. If the loop runs out of items, add the tail offcut `{ x, y: cy, width, height: remaining }` to `offcuts`. Then fold the collected `{ length, part }` entries from the last to the first into nested `cut` nodes (`axis: 'y'`, `at: length`, `kerf`, `before: part`, `after: node`). Rewrite `rips` the same way over the strips (it calls `buildStrip` in the same order, so `placements` and `offcuts` order is unchanged); ending cases: `remaining <= s.width` returns the strip subtree; `rest <= 0` adds the zero-width edge offcut as `after` (not pushed); otherwise advance `x`; after the last strip add the tail offcut `{ x, y: trim, width: remaining, height: usableLength }` to `offcuts`.
  4. `verifySheetPlan`: replace the recursive `visit(node, region)` with a loop over a stack of `{ node, region }` frames, pushing `after` and then `before` so `before` is processed first (pre-order). Keep every error code, message, the invalid-node early skip and the `leaves` push order exactly. `return` after an invalid cut means "do not push children".
  5. Remove the `it.fails` markers (if any) from `tests/sheet.depth.test.ts` so all five cases pass. Add one small equality test, "strip plan matches the recursive layout on a small multi-strip fixture": a fixed 3-strip, 2-items-each problem with `kerf: 1`, asserting the exact `cutTree` shape, `placements` order and `offcuts` order (write the expected values from the pre-change output, captured before editing).
  6. `CHANGELOG.md` `## [Unreleased]` `### Fixed` (append to the existing heading): "Sheet strip layouts with thousands of pieces no longer risk exhausting the call stack when building, verifying or counting the cut tree."
- **Acceptance:** all P1 cases pass; existing strip vectors, sheet tests and benchmark are unchanged; verification error order unchanged.
- **Checks:** `npx vitest run tests/sheet.depth.test.ts tests/sheet.test.ts tests/vectors.test.ts tests/sheet.scoring.test.ts --maxWorkers=2` (one command).
- **parallel_safe:** no · **effort:** medium · **docs:** CHANGELOG.md

#### P3 · F8: stop stock-order generation at 720
- depends_on: P2 (ordering only; `src/board.ts` is not touched by P1 or P2)
- **Owns:** `src/board.ts` (modify: `permutations`), `tests/board.packing.test.ts` (create), `CHANGELOG.md` (modify). Ripple tests: `tests/board.test.ts`, `tests/board.mixing.test.ts`, `tests/board.performance.test.ts`, `tests/vectors.test.ts` board vectors (any problem with six or more stocks takes the changed branch; results must be identical).
- **Steps:**
  1. Re-read `permutations` in `src/board.ts` (it is above the `Selection` type; other groups do not edit it).
  2. Add `export` to `permutations` (internal, not in `index.ts`).
  3. Replace the `items.length > 5` branch with `for (let i = 0; i < items.length; i++) for (let j = 0; j < items.length; j++) { if (i === j) continue; bounded.push([items[i]!, items[j]!, ...items.filter((_, k) => k !== i && k !== j)]); if (bounded.length >= limit) return bounded; }`, using a labelled return so both loops end at the same moment. Keep `limit = 720` and the `visit` branch unchanged.
  4. In `tests/board.packing.test.ts` add: "keeps the first and last of the 720 retained orders identical to the old traversal" (a reference function in the test that reproduces the old full-then-slice traversal for 6, 8 and 30 items; assert deep equality of the whole array, so first and last are covered), "stops after 720 orders without building the cubic set" (an array of 500 items with `vi.spyOn(items, 'filter')`: the spy is called at most 720 times; the old code called it 249500 times), "returns every ordered pair for 6 items" (30 orders), and an end-to-end case with 200 stocks and one part (`optimizeBoards` completes, `verification.valid === true`, plan uses the cheapest fitting stock; set a 20 s timeout; measure first and lower the stock count if it is slow, keeping it above 28 so the 720 cap applies). Add the CHANGELOG entry: "Board stock-order search stops generating orders at the 720 cap instead of building every ordered pair first, avoiding large memory use with hundreds of stocks."
- **Acceptance:** retained orders are identical (same order, same elements); filter calls bounded by 720; existing board tests and vectors unchanged.
- **Checks:** `npx vitest run tests/board.packing.test.ts tests/board.test.ts tests/board.mixing.test.ts tests/board.performance.test.ts --maxWorkers=2`.
- **parallel_safe:** no · **effort:** low · **docs:** CHANGELOG.md

#### P4 · F5: redistribute the last bin before truncating
- depends_on: P3 (same file, `src/board.ts`)
- **Owns:** `src/board.ts` (modify: `planForOrder`, new `rebalanceLastBin`, `selectStockMix` candidate loop), `tests/board.packing.test.ts` (modify), `docs/optimizer-notes.md` (modify), `docs/ARCHITECTURE.md` (modify), `CHANGELOG.md` (modify). Ripple tests: `tests/board.test.ts` capacity and limit cases, `tests/board.mixing.test.ts`, `vectors/board/partial-capacity.json` and `partial-missing-price.json` (via `tests/vectors.test.ts`; they strand pieces that cannot be redistributed and must not move), `tests/benchmark.test.ts`, `tests/project.test.ts` and `tests/pools-allocation.test.ts` (pool limits run through the board optimizer), `tests/project.noworse.test.ts`.
- **Steps:**
  1. Re-read `src/board.ts` as changed by the earlier groups (verification-and-selection edits `materialize`, `isBetter`, `rank`, `targetOptions`, `downgrade` and the end of `selectStockMix`; keep every one of them). Read `docs/optimizer-notes.md` first (required before changing optimizers).
  2. Write the F5 reproduction first and watch it fail: stock `{ id: 's', length: 10, price: 10, quantityLimit: 2 }`, parts `6, 5, 3` (quantity 1 each) and `2` (quantity 3), `kerf: 0`, `trim: 0`. Today `optimizeBoards` returns two plans (`[6,3]` and `[5,2,2]`) and the capacity and quantity errors.
  3. Add `rebalanceLastBin(bins: Piece[][], available: number, stock, kerf, trim): Piece[][]` per Design decision 6 (constants `MAX_REBALANCE_BINS = 16`, `MAX_REBALANCE_PIECES = 14`; helper `byPackOrder` = the comparator already used inside `pack`).
  4. `planForOrder(pieces, order, problem, rebalance)`: after `pack(...)`, `const packed = pack(...); const bins = (rebalance && packed.length > available ? rebalanceLastBin(packed, available, stock, problem.kerf, problem.trim) : packed).slice(0, available);`. In `selectStockMix`, compute the legacy candidate with `false` and the improved candidate with `true` (only when `mode === 'best'`); the legacy comparison and `downgrade` input use the right one.
  5. Tests in `tests/board.packing.test.ts`: "redistributes the last bin so a two-board limit places every piece" (the reproduction: two plans with lengths `[6,2,2]` and `[5,3,2]`, `totalCost` 20, waste 0, `verification.valid`), "legacy mode still strands the piece" (`optimizeBoardsMode(problem, 'legacy')` unchanged), "falls back to the existing result when no redistribution fits" (three 60-length parts, limit two on length 100, as `vectors/board/partial-capacity.json`: same two plans, capacity warning), "never exceeds the purchase limit or owned plus limit" (owned 1 plus limit 1), "respects kerf and trim when redistributing" (a case that fits without kerf but not with kerf 1), "does not move a piece to a bin whose cross-section is undersize" (a `crossSection` piece that fits only some stock; redistribution on that stock must keep `fits`), "is deterministic" (two runs deep equal) and "ignores a union above the piece cap" (a 15-piece union falls back to truncation).
  6. Run the ripple tests; any golden vector, baseline or benchmark that moves must be listed in the commit message with the reason (a previously stranded piece is now placed); do not update snapshots blindly.
  7. Docs: `docs/optimizer-notes.md` add a "Board redistribution" paragraph (bounded: 16 earlier bins, 14 pieces, best run only, fallback is the old truncation); `docs/ARCHITECTURE.md` Linear optimizer row: add "redistributes the last bin into two earlier bins before truncating at availability"; `CHANGELOG.md` `### Fixed`: "Board packing no longer strands a piece when a purchase limit allows a different split of the same pieces."
- **Acceptance:** the reproduction yields `[6,2,2]` and `[5,3,2]` with cost 20 and waste 0 and a valid verification; the stranded case with no valid split still returns the legacy result; legacy mode unchanged; every returned plan stays within the caller's limits.
- **Checks:** `npx vitest run tests/board.packing.test.ts tests/board.test.ts tests/board.mixing.test.ts tests/vectors.test.ts tests/project.test.ts --maxWorkers=2`.
- **parallel_safe:** no · **effort:** medium · **docs:** optimizer-notes.md, ARCHITECTURE.md, CHANGELOG.md

#### P5 · F4: horizontal-first guillotine candidate
- depends_on: P4 (ordering; no file overlap other than the shared docs)
- **Owns:** `src/sheet.ts` (modify: `tryPlacement`, `pack`, `runGreedy`, `optimizeSheetsMode`), `tests/sheet.horizontal.test.ts` (create), `docs/optimizer-notes.md` (modify), `docs/ARCHITECTURE.md` (modify), `CHANGELOG.md` (modify). Ripple tests: `tests/sheet.test.ts`, `tests/sheet.scoring.test.ts`, `tests/vectors.test.ts` sheet vectors (`basic-guillotine`, `multi-stock-cheapest`, `kerf-consumes-edge`, `unlocked-rotation`, `oversize-part-guillotine`), `tests/benchmark.test.ts` and `tests/benchmark/baseline.json`, `tests/project.test.ts`, `tests/project.noworse.test.ts`, `tests/helpers/sheet-baselines.ts`. If P2 ran, its edits to `cutCount` and the strip builders must be preserved.
- **Steps:**
  1. Re-read `src/sheet.ts` as changed by the earlier groups and by P2.
  2. Write the F4 reproduction first and watch it fail: stock `{ id: 's', width: 10, length: 10, price: 10 }`, parts `{ id: 'sq', width: 6, length: 6, quantity: 1, grainLocked: true }` and `{ id: 'r', width: 5, length: 4, quantity: 2, grainLocked: true }`, `kerf: 0`, `trim: 0`, `layout: 'cheapest'`. Today: two sheets, cost 20, waste 124.
  3. Add `horizontalFirst` to `tryPlacement` and `pack` per Design decision 7.
  4. Change `runGreedy(problem, compare, horizontal)` per Design decision 8: for each stock in cheapest mode build the vertical guillotine candidate; if `horizontal`, also build the horizontal one, run `isValidPacked`, and keep it only when its total placed area (exact integer, `placedArea` helper) is strictly greater than the vertical candidate's (a missing vertical candidate counts as area 0, a failed `isValidPacked` drops it). `optimizeSheetsMode` passes `false` for the legacy run and `true` for the best run.
  5. Tests in `tests/sheet.horizontal.test.ts`: "uses a horizontal first cut to fit the square and two bars on one sheet" (the reproduction: one plan, cost 10, waste 24, three placements, `verification.valid`, `layout === 'guillotine'`, every placement unrotated), "legacy mode keeps the old two-sheet result" (`optimizeSheetsMode(problem, 'legacy')` cost 20), "keeps grain: a locked part is never rotated by the horizontal candidate", "rotates an unlocked part only when allowed" (the horizontal layout still rotates an unlocked part exactly as the vertical one), "simplestCuts never uses the horizontal layout" (all plans `strips`), "kerf: places and verifies with kerf 1 and trim 1" (assert `verification.valid` and the exact cut tree axes), and "improved results are never worse than legacy over a seeded sweep" (a small seeded generator, 150 problems of 2 to 6 parts on one or two stocks; assert valid verification, placed count at least legacy and cost at most legacy; print how many improved).
  6. Run the ripple tests. For every golden vector, baseline or benchmark that moves, list it in the commit message with the reason (a horizontal layout fits more area); do not refresh `tests/benchmark/baseline.json` or any vector blindly. Vector outputs that are the same plan stay unchanged by Design decision 8.
  7. Docs: `docs/optimizer-notes.md` "Still to try": remove the line that says guillotine split direction was left out and add the horizontal-first result (best run only, kept only when it packs strictly more area); `docs/ARCHITECTURE.md` Sheet optimizer row: add "tries a horizontal-first guillotine variant in the improved run"; `CHANGELOG.md` `### Fixed`: "Sheet optimizer now considers a horizontal-first guillotine layout and uses it when it fits more area on the same sheet."
  8. Confirm the existing verifier accepted every horizontal candidate through `isValidPacked` (no `verify-sheet.ts` change should be necessary; if the verifier rejects a valid horizontal tree, stop and ask the coordinator).
- **Acceptance:** the reproduction gives one sheet, cost 10, waste 24 with a valid verification; legacy mode unchanged; any problem where the horizontal candidate does not pack more area is unchanged; best is never worse than legacy.
- **Checks:** `npx vitest run tests/sheet.horizontal.test.ts tests/sheet.test.ts tests/sheet.scoring.test.ts tests/vectors.test.ts tests/benchmark.test.ts tests/project.test.ts tests/project.noworse.test.ts --maxWorkers=2`.
- **parallel_safe:** no · **effort:** heavy (adds candidates to every cheapest sheet run; vectors, benchmark and project comparisons are ripples) · **docs:** optimizer-notes.md, ARCHITECTURE.md, CHANGELOG.md

### Acceptance criteria (overall)
- F9: `tests/sheet.depth.test.ts` records the measured result for the 10000-piece fixture across construction, verification, tree counting and serialization. If it overflows, all four cases pass after P2; if not, the finding is closed as refuted with the measured depth recorded, and P2 is skipped.
- F4: the 10x10 reproduction returns one sheet, cost 10, waste 24; the candidate is verified through `isValidPacked`; orientation and grain are preserved; legacy mode and `simplestCuts` are unchanged.
- F5: length 10, price 10, parts `6,5,3,2,2,2`, limit two boards returns `[6,2,2]` and `[5,3,2]`, cost 20, waste 0; the old result remains the fallback; legacy mode unchanged.
- F8: first and last of the 720 retained orders are identical to the old traversal; 500 stocks no longer allocate 124750000 references.
- Verified and deterministic: every changed result carries a valid verification under the original limits; repeated runs are identical.

### Checks (overall)
One command at a time, at most 2 test workers, in this order: `npm run typecheck`, `npm test -- --maxWorkers=2` (full vitest suite), `npm run build`. Then run the other commands in `README.md#development` that apply (`npx vitest run tests/benchmark.test.ts --maxWorkers=2`; do not run `UPDATE_BENCHMARK=1`). Passing means zero failures and no type errors, and every moved golden vector or benchmark case is listed with a reason (not refreshed blindly).

### Manual checks (owner)
None.

### Risks and open questions
1. **F9 serialization.** If `JSON.stringify` alone overflows on the 9999-deep chain, P2 does not add a custom serializer; the owner must decide between balanced strip trees (cuts do not have to be a chain) and an iterative serializer. Measured in P1, so not a blocker now.
2. **F9 timing.** Verifying 10000 placements is quadratic (overlap check) and runs several times (legacy, best, isValidPacked, final verification). If P1 shows a time near the timeout, raise the per-test timeout, not the fixture size (10000 is the validation cap).
3. **F4 and F5 apply only to the improved run.** Legacy stays the baseline for the "improved never worse" guards. If the owner wants legacy to change too, `src/board.ts` and `src/sheet.ts` flags flip to `true` and the legacy baselines move.
4. **F4 keep-rule.** Keeping the horizontal candidate only on strictly more packed area is deliberately conservative; a tie in area with fewer cuts is not taken. This protects golden vectors and avoids an intransitive comparator.
5. **F5 bounds.** Redistribution only considers the first 16 earlier bins and unions up to 14 pieces; larger cases fall back to today's truncation. The bounds are constants in `src/board.ts` and can be raised if benchmarks show room.
6. Interaction with `cutlist-verification-and-selection` P2 (`unknownFits` ranking): rebalanced bins use the same stock, so they do not change unknown-fit counts; still run `tests/board.mixing.test.ts` after P4.
7. Line numbers from the review (commit `97ad164`) will be stale after the numeric-integrity work.
8. **Owner decision on F9 serialization (2026-12-15, via Gina item 481): option (b), an iterative serializer** ("Go with the iterative serializer"). This overrides Design decision 4's line that P2 does not invent a serializer: P2 adds an iterative serializer for the result JSON (`formatResultJson` path), byte-identical to native `JSON.stringify` for existing inputs. The guillotine `pack` and `replaceTree` overflow stays out of scope and is recorded as a finding in `docs/optimizer-notes.md`.

### ADR candidates
none (`docs/decisions/` does not exist).

### Out of scope / do not touch
Group `cutlist-numeric-integrity` (F1, F2, F7, F10) and group `cutlist-verification-and-selection` (F3, F6); deferred ideas (paired golden vectors, the scoring tradeoff vector, skipping exhausted sheet stock); the board offcut gross-remainder rule; the guillotine `replaceTree` recursion; `docs/CODES.md`; changes to the legacy runs; any push, tag, publish or release.

## Run log

### 1. P1 done, run stopped (2026-12-15)
Implementer codex/gpt-6.1-terra medium, dispatch ctx_0215bcf5ba93; Luna subagent for P1. F9 measured: overflow in construction, verification, cutCount (intermittent), serialization and cheapest probe. Committed P1. Stopped: JSON.stringify overflow needs an owner decision (plan open question 1) before P2. P3-P5 not started. Review not run.

### 2. P3/P4 resumed (2026-12-15)
Owner approval via Gina (item 474): run P3 and P4 only, serially; P2 and P5 on hold. Implementer codex/gpt-6.1-terra medium requested, dispatch ctx_957b70efad37 (P3). Codex session 51% at start. Reviewer after P4: antigravity gemini-4-hydrogen. Plan status stays BLOCKED.

### 3. P3 and P4 done and committed (2026-12-15)
P3 (F8) committed ae5938a, P4 (F5) committed 6428871; both by codex/gpt-6.1-terra medium (dispatch ctx_957b70efad37, P4 follow-up ctx_5ae7a494b289), Luna subagents luna_phase_3 (low) and luna_phase_4 (medium). Coordinator re-ran the board, vectors, project, benchmark, noworse and pools-allocation tests and typecheck: all passed; no golden vector or benchmark baseline changed. cost: stage=implement harness=codex model=gpt-6.1-terra/medium usage=+5% session (51% to 56%).
P2 and P5 not run (on hold). Plan status stays BLOCKED.

### 4. Review (2026-12-15)
Reviewer antigravity/gemini-4-hydrogen medium (dispatch ctx_d4764c05114e) reviewed 0162863..HEAD: VERDICT clean, no findings; reran board/vectors/project tests (103 passed) and typecheck. Not reviewed: benchmark, board.performance, pools-allocation, project.noworse (coordinator ran those). cost: stage=review harness=antigravity model=gemini-4-hydrogen/medium usage=Gemini five-hour +2%.

### 5. Resumed: P2 and P5 (2026-12-15)
Owner decision via Gina (item 481): option (b), iterative serializer for P2 (see Risks and open questions 8). Run only P2 then P5, serially. Implementer codex/gpt-6.1-terra medium, reviewer antigravity/gemini-4-hydrogen. Codex session 58% at start. No Astra.

### 6. P2 done and committed (2026-12-16)
P2 (F9) committed 4596056 by codex/gpt-6.1-terra medium (dispatch ctx_7ac0e06c2b44, fix round ctx_987d1fc3296d), Luna luna_phase_2 and luna_fix_2. Serializer: native JSON.stringify first, iterative fallback on call-stack RangeError. Decision: deep chain proven with compact output (indent 0); pretty indentation at depth 9999 exceeds the JS string limit (native too). 3 it.fails flipped. Coordinator re-ran depth, output.iterative, sheet, vectors, scoring (81 passed), typecheck, benchmark: pass; no golden vector changed. Guillotine pack/replaceTree overflow recorded in docs/optimizer-notes.md, unfixed.

### 7. P5 done, reviewed, plan complete (2026-12-16)
P5 (F4) committed 944f77a by codex/gpt-6.1-terra (dispatch ctx_8d312c1c6a83, terra_phase_5 low). No golden vector, benchmark baseline or sheet baseline moved. Hydrogen review (ctx_3e080e0f5202) of P2+P5: fixes-needed, 1 minor (F1, cutCount test swallowed RangeError); fixed by Codex (ctx_5fb1a3d52909), committed separately, short re-review clean (ctx_fb54b071e632). Final npm test, typecheck, build passed. P1, P3, P4 earlier. Status COMPLETED. Hosted CI pending.

<!-- run-log-end -->
