# Cutlist calculation review

Branch `dev` · commit `97ad164` · **dirty at entry**. The only change was untracked `docs/plans/cutlist-calc-review/cutlist-calc-review-prompt.md`. Reviewer: GPT-6 Codex (exact variant and effort unavailable). Four gpt-6.1-terra scouts at medium effort.

## Summary

The strongest correctness risks are incorrect verified prices, lossy numeric results and missed pool consumption.
Both sheet strategies can miss the same single-sheet layout, and board packing can reject feasible inventory.
Typecheck and 66 targeted tests passed. Examples below are code traces and arithmetic, without executing custom fixtures.
All examples use zero trim and kerf unless specified. Prices are in caller minor units.

## Findings

### F1 · A non-finite purchase cost passes verification
**Critical · numeric integrity · confirmed by code trace.** Aligns with “The core is plain data in, plain data out” and “A plan is only returned with its verification”.

`src/validate.ts:59-63,86-92,110-123` accepts `unitsPerInch = 1e-110`. Buy one 1×1×1 board at board-foot price 1 for one length-1 part. The cubic product in `src/units.ts:37-39` overflows to Infinity. `src/board.ts:8-13,69-82,85-98,249-253` treats it as priced. `src/verify-board.ts:93-95,112-118` computes the same Infinity, so the comparison passes. `src/output.ts:138-143` serializes cost and total as null. A caller can receive a valid result without a usable price.

**Fix.** Check derived prices before allowing a purchase and return a failed verification with a numeric diagnostic for unrepresentable results. Keep the verifier check independent and test the serialized result.

### F2 · Board-foot half ties round down
**High · cost · confirmed by arithmetic.** Aligns with “The caller owns every number”.

For 296×1×1, units per inch 1 and price 27, the exact price is 7992/144 = 55.5, hence 56. `src/units.ts:37-39` evaluates `27 * (296 / 144)` as 55.49999999999999 and charges 55. Both pricing paths use this helper (`src/board.ts:8-13`, `src/verify-board.ts:93-95,112-118`). Ten such purchases understate cost by 10 and still verify.

**Fix.** For integer scales use an internal BigInt numerator and denominator, rounding once by comparing twice the remainder to the denominator. Preserve accepted fractional scales with an explicit rational conversion and cover ties on both sides in pricing and verification tests.

### F3 · Duplicate material results hide pool overuse
**High · verification · confirmed by code trace.** Aligns with “A plan is only returned with its verification”.

Take one material M buying one board from pool P with limit 1. Duplicate M's entire result in `result.materials`, leaving the pool report showing one purchase. `src/validate.ts:175-180` checks input IDs only. `src/verify-pools.ts:34-52,55-70` uses the first matching result, reconstructs one purchase and accepts the report despite two purchases in the supplied plans. The optimizer normally emits one result per material (`src/project.ts:27-29,95-107`). This affects callers rechecking edited or merged data.

**Fix.** Build a result index that rejects ambiguous IDs before counting pooled use. Add a duplicate-result mutation alongside the report mutations in `tests/pools-verify.test.ts:38-77`.

### F4 · Both sheet layouts miss a horizontal first cut
**High · material waste · confirmed by hand layout.** Aligns with the vision's cheaper verified plans.

Use 10×10 stock at 10, one 6×6 and two 5×4 grain-locked parts (width × length, all locked). Both orders start with 6×6. `src/sheet.ts:16-30,38-46` leaves 6×4 and 4×10, fitting one 5×4. The 6-wide strip actually leaves only width 4, so strips place just the square (`src/sheet.ts:53-65`). Both comparisons pick the two-piece guillotine candidate and need another sheet (`src/sheet.ts:92-103,126-137`). Cost 20, waste 124. Split across the full width at height 6 and place both 5×4 pieces below the square. Cost 10, waste 24.

**Fix.** Add a horizontal-first guillotine candidate for cheapest mode, preserving original part orientation and grain. Run it through the existing candidate verifier and compare complete jobs on the fixture.

### F5 · Board packing strands a piece even with enough stock
**High · packing · confirmed by hand layout.** Aligns with the vision's cheaper verified plans.

For length 10 at price 10 and parts 6,5,3,2,2,2, `src/board.ts:38-45,85-98` builds [6,3], [5,2,2], [2]. Unlimited supply costs 30 with waste 10. A limit of two discards the last bin and produces capacity and quantity errors (`src/board.ts:232-252`). [6,2,2] and [5,3,2] cost 20 with zero waste and meet the limit. Replacement and pair merging cannot redistribute these cuts (`src/board.ts:125-174`).

**Fix.** Try a bounded redistribution of the last bin into two earlier bins before truncating at availability. Retain the existing result as fallback and verify the winner under the original limits.

### F6 · Unknown cross-section beats a verified alternative
**High · stock selection · confirmed by code trace.** Aligns with “A plan is only returned with its verification”.

One length-10 part requiring 2×2, two length-10 boards A and B priced 5 each. A lacks section dimensions, B is 2×2. `src/board.ts:16-31,101-113,125-147,176-191,221-230` admits both and keeps A on the ID-ordered tie. The resulting failure is visible (`src/board.ts:240-253`, `src/verify-board.ts:63-70`), but the same spend buys a valid plan. Renaming B to sort first changes verification.

**Fix.** Rank known fits ahead of unknown fits on otherwise equal candidates, including replacements. Keep unknown fits available with the existing warnings when no known match exists.

### F7 · Safe inputs yield inexact verified areas and totals
**High · arithmetic · confirmed by arithmetic.** Aligns with “The core is plain data in, plain data out”.

A square sheet and identical part of side 100000001 have area 10000000200000001, rounded to 10000000200000000. `src/validate.ts:142-163` checks individual dimensions. `src/sheet.ts:93-103,134-137` uses BigInt for ranking but Number for output, and `src/verify-sheet.ts:94-95` repeats the rounded product. Similarly three exact-fit boards priced 3002399751580331 each total 9007199254740993, reported as 9007199254740992 (`src/board.ts:69-82,253`). Project addition has the same exposure (`src/project.ts:95-107`). Consumers lose integer precision even with finite results.

**Fix.** Check area products and accumulated totals before emitting JSON numbers. Use exact internal comparisons and fail explicitly when a public integer cannot be represented safely.

### F8 · The stock-order cap applies after cubic allocation
**Medium · performance · confirmed by operation count.** Aligns with “Small and honest”.

`src/board.ts:48-55,176-182` builds every ordered pair with a full filtered tail before slicing to 720. With 500 stocks even one part triggers 249500 arrays containing 124750000 stock references before slicing, versus 360000 retained. This can exhaust memory before packing starts.

**Fix.** Stop both loops as soon as 720 orders exist. Preserve traversal order and test identical first and last retained orders.

### F9 · Deep sheet trees can exhaust the stack
**Medium · robustness · suspected.** Aligns with “A plan is only returned with its verification”.

`src/validate.ts:5,144-150` permits 10000 pieces. In simplestCuts mode, 10000 locked 1×1 pieces on one 1×10000 sheet produce a chain of 9999 cuts. Both construction and verification recurse along it (`src/sheet.ts:55-65,127`, `src/verify-sheet.ts:47-67`). A stack overflow would prevent any result. Confirm with this fixture in a dedicated test under supported Node versions. The actual stack threshold was not measured.

**Fix.** Build strip trees from the tail and walk verification nodes with an explicit stack. Include downstream tree counting and JSON serialization in the depth test.

### F10 · Quantity errors ignore caller labels
**Low · diagnostics · confirmed by code trace.** Aligns with “Small and honest”.

For an unplaced part named Rail with ID p, `src/verify-board.ts:98-102` and `src/verify-sheet.ts:106-112` display p despite `docs/CODES.md:13-18` requiring the name when available. Machine association remains correct.

**Fix.** Use the part name with ID fallback in both messages. Assert that partId stays p.

## Improvement ideas

- **M · Record the project scoring tradeoff.** For parts 6,5,5 and lengths 6 at 4 and 13 at 7, short-first costs 12 with waste 2, long-first costs 14. Downgrading the final long bin gives 11 with waste 3. The standalone optimizer takes 11, while even a one-material project keeps 12 under the deliberate all-metrics rule (`src/board.ts:136-150,176-191`, `src/project.ts:139-159`, `docs/optimizer-notes.md:36-38`). Surface this tradeoff in a vector before considering any policy change. Aligns with “Small and honest”.
- **S · Add paired golden vectors** for the price tie, duplicate pool result and limited inventory layout. These make wrapper regressions observable and align with “Ship schemas and vectors”.
- **S · Skip exhausted sheet stock before packing** at `src/sheet.ts:127-130`. With 20 priced stocks limited to zero and one unlimited stock, 10 single-piece rounds in cheapest mode attempt 400 unnecessary layouts per scoring pass. Preserve warning checks against the full stock list. Aligns with “Small and honest”.

## Not reviewed

No benchmark run, custom test files, runtime stress tests, exhaustive vector audit or exhaustive search for optimal layouts. No full export or schema audit, standalone CSV consumer testing, or exhaustive check of message wording. Pinned allocation was traced in material order without running the pinned suite. Board offcuts follow the explicit gross remainder rule in the extraction plan (line 46) and `tests/board.test.ts:197-204`. That contract does not establish recoverable length after a separating cut. No change to that rule was assumed. No recommendation requires a strategy “Not now” item.

## Efficiency log

Four gpt-6.1-terra scouts, medium effort. Three ran concurrently and the fourth used the next available slot.

- A mapped board packing, replacement and ranking.
- B mapped sheet geometry, ranking and shared helpers.
- C mapped shared inventory, project selection and units.
- D mapped verifier checks, validation and test imports.

Direct source reads, 19 ranges plus a targeted type search (overlapping or adjacent scout spans grouped by read):

- board.ts 1–15, 16–192, 198–254
- sheet.ts 8–88, 92–149
- project.ts 7–113, 115–160
- verify-pools.ts 4–74 and units.ts 1–40
- validate.ts 1–85, 86–165, 167–245, 247–249
- verify-board.ts 1–13, 14–109, 110–118 and verify-sheet.ts 12–115
- output.ts 1–65, 68–152 (file ends at 144)
- types.ts matches 29,32,46,75,113–114,142,145–146,152–153,164,167

Additional reads used Get-Content, Get-ChildItem and Select-String. Read VISION, STRATEGY and AGENTS, architecture 37–43, codes 13–79, optimizer notes matches 14–15,36–38,51, benchmark baseline 1–18 (area-vs-count records 5 placed, cost 1000, waste 400000, valid). Checked prior plan titles and targeted matches for overlap including extraction 41–49, behaviour fixes 55–86, followup 53 and shared pools 98. Test import search covered tests and benchmark helpers. Spot checks included board.test 14–256 and sheet.test 10–35 kerf/offcut/layout matches, test titles in pools-verify 38–104, units 6–85, project.noworse 6–29 and sheet.scoring 19–73.

Scout C marked pricing peripheral and D omitted boardPrice and part of the import inventory. Direct checks found board.performance imports board and verify-board, codes imports types, pools-allocation, pools-pinned-first, pools-verify, project.noworse, output and vectors use index. Benchmark jobs and metrics use index, board baselines use units and types, sheet baselines use types. No direct test imports of project, verify-pools or output surfaced. Public API tests exercise them indirectly. Next prompt should split test mapping from verifier mapping or allow grouped imports and expose the reviewer's exact model and effort.

Git reads used `git rev-parse --abbrev-ref HEAD`, `git log -1 --format=%h`, `git status --porcelain` and expanded status with `-uall`. Baseline above. `npm run typecheck` passed. Ran `npx vitest run --maxWorkers=2 tests/<name>.test.ts` sequentially for units (8), pools-verify (8), board (23), sheet (23), project.noworse (4). All passed. Arithmetic spot check used JavaScript Number operations only.

## Appendix · raw scout returns

### Scout A

```text
src/board.ts:16-32 | sectionFit, fits | core | Check cross-section and length constraints for placement.
src/board.ts:34-46 | usedLength, pack | core | Calculate consumed length and place pieces using first-fit decreasing.
src/board.ts:48-64 | permutations | core | Generate bounded stock ordering candidates.
src/board.ts:69-83 | materialize | core | Convert bins into cuts, waste, offcuts, and cost.
src/board.ts:85-99 | planForOrder | core | Pack pieces against each stock in a candidate order.
src/board.ts:101-113 | isBetter, waste, rank | core | Compare selections by placement, cost, waste, and plan count.
src/board.ts:115-123 | canUse, marginal | core | Check stock availability and calculate incremental cost.
src/board.ts:125-134 | targetOptions | core | Find and sort eligible replacement stock options.
src/board.ts:136-151 | downgrade | core | Replace individual bins when cost or waste improves.
src/board.ts:153-174 | mergePairs | core | Combine compatible bins when cost decreases.
src/board.ts:176-192 | selectStockMix | core | Search stock orders and select between legacy and improved candidates.
src/board.ts:198-254 | optimizeBoardsMode | core | Prepare pieces and stocks, select plans, issue warnings, and verify results.
src/board.ts:257-259 | optimizeBoards | peripheral | Invoke the optimizer in best mode.
```

### Scout B

```text
src/sheet.ts:8-10 | area, priceOf, cutCount | core | Compute area, available price, and cut counts used in selection.
src/sheet.ts:11-15 | replaceTree | core | Replaces an open cut-tree leaf with a placement subtree.
src/sheet.ts:16-32 | tryPlacement | core | Chooses the first fitting orientation and constructs guillotine cuts.
src/sheet.ts:33-47 | pack | core | Places items into the first fitting open rectangle and collects offcuts.
src/sheet.ts:48-66 | packStrips | core | Orders parts by area, selects strips and orientations, and builds cut trees.
src/sheet.ts:68-71 | fitsSheet | core | Checks whether a part fits stock in an allowed orientation.
src/sheet.ts:73-88 | isValidPacked | peripheral | Independently verifies a candidate packing before selection.
src/sheet.ts:92-92 | legacyCompare | core | Ranks candidates by cost per placement and cut-related tie breakers.
src/sheet.ts:93-103 | placedArea, areaCompare | core | Ranks candidates by cost per placed area and deterministic tie breakers.
src/sheet.ts:106-138 | runGreedy | core | Orders parts and stock, generates candidates, selects layouts, and verifies results.
src/sheet.ts:140-149 | optimizeSheetsMode | core | Chooses between legacy and area-ranked results using placement, cost, and waste.
src/sheet.ts:151-153 | optimizeSheets | peripheral | Calls the sheet optimizer in best mode.
src/validate.ts:247-249 | compareIds | core | Supplies deterministic ID ordering shared by sheet and board optimizers.
```

### Scout C

```text
src/project.ts:7-113 | runProject | core | Allocates shared pools across materials and combines results with verification.
src/project.ts:115-127 | projectUnplaced | core | Counts unplaced board and sheet parts for candidate comparison.
src/project.ts:129-137 | boardWaste and sheetWaste | core | Totals board length and sheet area waste separately.
src/project.ts:139-160 | optimizeProject | core | Selects between project candidates using placement, cost, and waste.
src/verify-pools.ts:4-16 | isRecord, planCount, stableJson | core | Support defensive pool usage and report comparison.
src/verify-pools.ts:19-74 | verifyProjectPools | core | Recalculates pool usage and checks limits and reported totals.
src/units.ts:1-9 | UM_PER_INCH, umFromInches, umFromMillimeters | peripheral | Converts measures to rounded integer micrometers.
src/units.ts:11-17 | inchesFromUm, millimetersFromUm | peripheral | Converts micrometers to inches or millimeters.
src/units.ts:19-40 | boardFootPrice | peripheral | Validates stock dimensions and rounds calculated board-foot pricing.
```

### Scout D

```text
src/verify-board.ts:14-82 | verifyBoardPlan geometry and totals | core | Checks cut lengths, cross sections, trim, kerf, stock bounds, waste, and offcuts.
src/verify-board.ts:83-109 | verifyBoardPlan counts and cost | core | Checks part quantities, stock usage, purchase limits, and costs.
src/verify-sheet.ts:12-67 | verifySheetPlan cut tree | core | Checks trimmed regions, guillotine cuts, and kerf.
src/verify-sheet.ts:68-99 | verifySheetPlan placements and totals | core | Checks placement dimensions, bounds, overlap, area, and offcuts.
src/verify-sheet.ts:100-115 | verifySheetPlan counts and cost | core | Checks stock usage, prices, quantities, and purchase limits.
src/validate.ts:86-125 | validateBoard | core | Validates board dimensions, quantities, kerf, trim, stock, and pricing prerequisites.
src/validate.ts:127-165 | validateSheet | core | Validates sheet dimensions, quantities, kerf, trim, and stock.
src/validate.ts:167-245 | validateBoardProblem, validateSheetProblem, validateProjectProblem | core | Exposes input validation and checks project stock pools.
tests/board.test.ts:2-4 | board and verify-board imports | core | Directly tests board optimization and verification.
tests/sheet.test.ts:3-5 | sheet and verify-sheet imports | core | Directly tests sheet optimization and verification.
tests/board.mixing.test.ts:2-4 | board and verify-board imports | core | Tests stock mixing and marginal selection.
tests/sheet.scoring.test.ts:2-4 | sheet and verify-sheet imports | core | Tests area scoring and sheet optimization.
tests/units.test.ts:2-3 | units and validate imports | core | Directly tests conversion, pricing, and validation.
tests/pools-validation.test.ts:2-2 | validate import | core | Directly tests project pool validation.
tests/project.test.ts:2-4 | index import | core | Tests project behavior through the public entry point.
```
