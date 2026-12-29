# Changelog

All notable changes to this project are documented here.
Format based on Keep a Changelog.

## [0.2.0] - 2026-12-29

### Breaking

- Inputs with sheet or part areas above the safe-integer limit, or with board-foot prices that cannot be represented as safe integers, now fail validation with `invalid-input` for the entire problem—even when the affected stock is unused. Non-safe-integer plan or total costs fail verification.
- Exact rational half-tie rounding in `boardFootPrice` can change a calculated board price by 1, so plans stored from 0.1.x can fail verification with `cost-mismatch`. `boardFootPrice` now also throws `RangeError` when the rounded price exceeds the safe-integer limit, where 0.1.1 returned a number.
- Optimizer plans and costs can differ from 0.1.x because of exact pricing, horizontal-first sheet layouts, last-bin redistribution, board split-attempt limits, and tie-break preference for verifiable cross-section fits.
- `verifyProjectPools` now requires exactly one material result per problem material with matching `id` and `kind`; extra, missing, or mismatched-kind material results fail verification with `pool-total-mismatch`.
- A positive board-foot price now always costs at least 1 per board in `boardFootPrice`, the board optimizer, and the board verifier, instead of rounding down to 0. A price of 0 or missing still means the stock cannot be bought.

### Changed

- Publishing now rejects tags whose commits are not contained in main.
- Documented the dev-to-main pull request release flow after 0.1.1.

### Fixed

- Sheet optimizer now considers a horizontal-first guillotine layout and uses it when it fits more area on the same sheet.
- Sheet guillotine packing now links open offcuts to their parent cut node instead of recursing in `replaceTree`, avoiding stack overflows on deep layouts.
- Board planning with stock that cannot cover the parts no longer spends seconds on redistribution; split attempts are capped per optimizer call.
- Sheet plans are no longer less complete or dearer than a vertical-only run when horizontal-first choices lose over the whole plan.
- Project planning no longer returns a plan with unknown cross-section fits when a verifiable plan places as much at the same cost.
- Sheet strip construction, verification, cut counting, and compact result serialization now handle thousands of pieces without exhausting the call stack.
- Board packing no longer strands a piece when a purchase limit allows a different split of the same pieces.
- Board stock-order search stops generating orders at the 720 cap instead of building every ordered pair first, avoiding large memory use with hundreds of stocks.
- Board stock selection prefers a verifiable cross-section over an unknown fit at equal cost and placement.
- Duplicated material results now fail project pool verification instead of hiding pooled use.
- `part-quantity-mismatch` messages now use `part.name ?? part.id`.

## [0.1.1] - 2026-12-10

### Changed

- Documented optimizer measurement, improvements, and regression lessons, and redrew optimizer, part lifecycle, and sheet example diagrams.
- Updated publishing actions and release guidance for staged approvals and the published 0.1.0 release.
- Board plans now try cheaper stock sizes and compatible pair merges; sheet trials are ranked by marginal cost per placed area. For each material, an improved result replaces the legacy result when it places at least as many parts and costs no more, with either placed count or cost strictly better; if both tie, waste must be lower. Cheaper or higher-placement results may have more waste. Project results separately require aggregate unplaced count, cost, board waste, and sheet waste all to be no worse, with at least one strictly better.
- No golden vector expectations changed in this release (`vectors/board/*.json`, `vectors/sheet/*.json`, and `vectors/project/*.json` remain unchanged).
- Added the benchmark jobs, baseline comparison, and update command, plus a push and pull request CI workflow.

## [0.1.0] - 2026-12-09

### Added

- [Warning and verification code reference](docs/CODES.md), including message wording rules and automated checks that keep source emissions, TypeScript catalogs, and documentation in sync.
- Optional project-level `stockPools` for explicit shared board or sheet stock, `poolId` references on material stock, and pool usage summaries in `ProjectResult.pools`.
- Independent `verifyProjectPools` verification and seven pool diagnostics: `duplicate-pool`, `unknown-pool`, `pool-kind-mismatch`, `pool-stock-conflict`, `pool-owned-exceeded`, `pool-limit-exceeded`, and `pool-total-mismatch`.
- Project documents: vision, strategy, architecture plan, contributing and security policy.
- Flat, JSON-serializable public types in `src/types.ts` with integer measures and zero runtime dependencies (`@chefmooon/cutlist-core` prepared for `0.1.0`).
- Board optimizer (`optimizeBoards`) with owned/limited stock, cross-section fit checks, board-foot pricing, and min-offcut tracking.
- Sheet optimizer (`optimizeSheets`) with guillotine and strip layouts (`cheapest` and `simplestCuts`), grain-lock support, and kerf-aware cut trees.
- Multi-material project optimizer (`optimizeProject`) aggregating board and sheet results, warnings, total cost, and verification.
- Independent plan verifiers (`verifyBoardPlan`, `verifySheetPlan`) with embedded `verification` results on every optimizer response.
- Runtime input validation enforcing integer ranges, unique IDs, and a `10,000` per-part quantity cap without throwing.
- Plain-data `cutRows` export for custom cut-list output.
- Output formatters (`formatCutCsv`, `formatResultJson`) for board, sheet, and project plans/results.
- Unit conversion and pricing helpers (`UM_PER_INCH`, `umFromInches`, `umFromMillimeters`, `inchesFromUm`, `millimetersFromUm`, `boardFootPrice`).
- Golden test vectors (`vectors/`) covering board, sheet, project, and verification-failure cases, plus Vitest test suite and tsup ESM + `.d.ts` build tooling.
- Tag-triggered npm provenance publishing workflow (`.github/workflows/publish.yml`).

### Changed

- `optimizeBoards` returns partial plans when a part is oversize or stock runs out, instead of no plans; orderings are ranked by pieces placed, then cost, then fewer plans. `totalCost` and shared pool usage include these partial plans, and verification still fails.
- Parts missing a usable width or length are skipped with per-part `missing-width` / `missing-length` diagnostics while remaining parts are optimized; the embedded verification remains failed when requested parts were skipped.
- Board verification reports `cut-length-mismatch` separately from `unexpected-part`, and warning and verifier wording uses consistent library-neutral diagnostics.
- Pooled stock availability is allocated in material array order; each material uses the remaining owned quantity and purchase limit left by earlier materials.
- `optimizeSheets` no longer reports `capacity` when the only unplaced parts are oversize; they are reported as `oversize`.

### Fixed

- Fixed guillotine cut trees when kerf consumes a narrow remainder, and exclude any candidate that fails independent verification from ranking.
- Empty sheet stock lists no longer emit per-part `oversize`; independent verification still reports unplaced parts through `invalid-plan` warnings.
- `optimizeBoards` reports `missing-price` only when unpriced stock that could be bought would have fit an unplaced part.
- Detect cuts for zero-quantity board parts and avoid duplicate grain-lock errors for matching sheet placements.
- Sheet guillotine layouts are no longer discarded when a part does not fit: unfit parts are skipped, so `cheapest` mode does not silently fall back to strips.
- `optimizeSheets` reports `missing-price` only when unpriced stock that could be bought would have fit an unplaced part.
