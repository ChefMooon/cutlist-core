# Changelog

All notable changes to this project are documented here.
Format based on Keep a Changelog.

## [Unreleased]

### Changed

- Parts missing a usable width or length are skipped with per-part `missing-width` / `missing-length` diagnostics while remaining parts are optimized; the embedded verification remains failed when requested parts were skipped.
- Board verification reports `cut-length-mismatch` separately from `unexpected-part`, and warning and verifier wording uses consistent library-neutral diagnostics.

### Added

- [Warning and verification code reference](docs/CODES.md), including message wording rules and automated checks that keep source emissions, TypeScript catalogs, and documentation in sync.
- Optional project-level `stockPools` for explicit shared board or sheet stock, `poolId` references on material stock, and pool usage summaries in `ProjectResult.pools`.
- Independent `verifyProjectPools` verification and seven pool diagnostics: `duplicate-pool`, `unknown-pool`, `pool-kind-mismatch`, `pool-stock-conflict`, `pool-owned-exceeded`, `pool-limit-exceeded`, and `pool-total-mismatch`.

### Changed

- Pooled stock availability is allocated in material array order; each material uses the remaining owned quantity and purchase limit left by earlier materials.

### Fixed

- Detect cuts for zero-quantity board parts and avoid duplicate grain-lock errors for matching sheet placements.

### Added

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
