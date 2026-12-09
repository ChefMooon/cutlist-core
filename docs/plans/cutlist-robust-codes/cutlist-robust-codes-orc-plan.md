---
name: cutlist-robust-codes
type: orc-plan
status: COMPLETED
source_brainstorm: none
planner: gemini-4-neon/medium
implementer: codex gpt-6.1-terra medium
dispatch: ctx_20be1b78585a
created: 2026-12-09
phases: 4/4
size: L
files: 20
plan_time: 4m18s
plan_usage: +0% session, +1% weekly (antigravity, approximate)
---

# Plan: cutlist-robust-codes

## Plan (approved)

### Summary

Make `@chefmooon/cutlist-core` pre-release robustness fixes for Findings 5 and 6: (1) handle sheet parts missing usable width (and board/sheet parts missing usable length) by emitting per-part `missing-width` / `missing-length` warnings, optimizing remaining valid parts, and reporting `verification.valid: false` in the independent verifiers; and (2) establish a complete, stable, documented catalog of warning and verification error codes in `docs/CODES.md` with consistent library-neutral wording and an automated test that every emitted code is documented.

**Vision & Strategy alignment:** Aligned and in strategy. Directly supports `VISION.md` ("A plan is only returned with its verification", "The library depends on nothing from its users", "Small and honest") and `STRATEGY.md` ("Publish 0.1.0" and the change trigger to resolve adoption friction before the first publish) without adding application dependencies, I/O, or floating-point measures.

### Overview

| id | goal | files | steps | parallel_safe | effort | size |
|---|---|---:|---:|---|---|---|
| P1 | Define complete code catalogs, union types, and `docs/CODES.md` | 2 | 4 | no | low | S |
| P2 | Add board missing-length skip/verify, `cut-length-mismatch`, and board wording rules | 6 | 6 | no | medium | L |
| P3 | Add sheet missing-width/length skip/verify and sheet wording rules | 8 | 6 | no | medium | L |
| P4 | Add code-table drift test, project propagation test, and update project docs | 5 | 5 | no | low | M |

Size L · 4 phases · 20 files · 0 parallel_safe · longest chain P1 → P2 → P3 → P4 · risk medium (relaxes `validate.ts` part length/width minimum from `1` to `0`/`undefined` for per-part skipping and updates 3 existing golden vectors for intentional wording normalization)

### Design decisions

- **Keep `PLAN_WARNING_CODES` and `VERIFICATION_ERROR_CODES` as internal `as const` tuples in `src/types.ts` (not runtime exports from `src/index.ts`)**: derives `PlanWarningCode` and `VerificationErrorCode` from one source of truth while preserving the exact small runtime export surface tested by `tests/project.test.ts` and required by `VISION.md`.
- **Keep `BoardPart.length` and `SheetPart.length`/`width` typed as `number` in `src/types.ts`, while accepting `0` or `undefined` at runtime in `src/validate.ts`**: avoids forcing every valid TypeScript caller (including `tests/helpers/sheet-baselines.ts`) to narrow `part.width`, while tolerating both `0` and runtime `undefined` as missing dimensions without throwing; negative, non-integer, `NaN`, or non-number values remain whole-problem `invalid-input`.
- **Keep structural schema errors under `invalid-input` rather than splitting per-field validation codes**: matches `README.md` and existing tests while keeping the code catalog small and focused on actionable domain conditions.
- **Separate `cut-length-mismatch` from `unexpected-part` in `src/verify-board.ts`**: previously both unknown `partId` and `cut.length !== part.length` shared `unexpected-part`; splitting them ensures every distinct verification condition has its own stable code.
- **Document all codes and wording rules in `docs/CODES.md` linked from `README.md` and `docs/ARCHITECTURE.md`**: keeps `README.md` concise while providing a clean Markdown table that `tests/codes.test.ts` can parse and verify against both the TypeScript catalogs and all `src/*.ts` emissions.
- **Sequence `src/validate.ts` changes across P2 (board) and P3 (sheet)**: ensures each phase keeps all tests and golden vectors green at its own boundary without temporary cross-module breakage.

### Phases

#### P1: Code catalogs, types, and `docs/CODES.md`

- **Goal:** Establish the canonical `PLAN_WARNING_CODES` and `VERIFICATION_ERROR_CODES` catalogs in `src/types.ts` and write `docs/CODES.md` with the complete code tables and wording rules.
- **Depends on:** none
- **Files:**
  - Modify: `src/types.ts`
  - Create: `docs/CODES.md`
- **Steps:**
  1. In `src/types.ts`, define `export const PLAN_WARNING_CODES = [...] as const` containing all 9 codes: `'invalid-input'`, `'no-stock'`, `'oversize'`, `'missing-price'`, `'capacity'`, `'unverified-fit'`, `'missing-width'`, `'missing-length'`, `'invalid-plan'`, and define `export type PlanWarningCode = (typeof PLAN_WARNING_CODES)[number]`.
  2. In `src/types.ts`, define `export const VERIFICATION_ERROR_CODES = [...] as const` containing all 26 codes: `'invalid-input'`, `'unknown-stock'`, `'invalid-stock-count'`, `'unexpected-part'`, `'cut-length-mismatch'`, `'cross-section-undersize'`, `'cross-section-unverified'`, `'stock-length-exceeded'`, `'length-totals-mismatch'`, `'offcut-mismatch'`, `'owned-count-invalid'`, `'missing-price'`, `'cost-mismatch'`, `'part-quantity-mismatch'`, `'owned-stock-exceeded'`, `'stock-limit-exceeded'`, `'cut-tree-region-mismatch'`, `'invalid-guillotine-cut'`, `'invalid-placement-bounds'`, `'grain-lock-violated'`, `'placement-tree-mismatch'`, `'placement-count-mismatch'`, `'placements-overlap'`, `'area-totals-mismatch'`, `'missing-width'`, `'missing-length'`, and define `export type VerificationErrorCode = (typeof VERIFICATION_ERROR_CODES)[number]`. Do not re-export the runtime arrays from `src/index.ts`.
  3. Create `docs/CODES.md` with:
     - A brief intro stating that `code` (and `partId` when present) is the stable programmatic contract and callers should branch on `code` rather than matching `message` text.
     - A **Wording rules** section stating: (a) single-clause diagnostic messages have no trailing period; (b) neutral library terminology only (no application-specific terms like "manual price" or UI verbs like "Enter"); (c) verifier errors that reference stock or part use the `Label: <subject>` format with `stock.name ?? stock.id` (and `part.name ?? part.id` when naming a part, or `part.id` in `partId`).
     - A **Plan warning codes (`PlanWarningCode`)** Markdown table with columns `Code | Emitted by | partId | Meaning` covering all 9 codes in `PLAN_WARNING_CODES`.
     - A **Verification error codes (`VerificationErrorCode`)** Markdown table with columns `Code | Emitted by | partId | Meaning` covering all 26 codes in `VERIFICATION_ERROR_CODES`.
  4. Verify `docs/CODES.md` contains no external URLs.
- **Acceptance criteria:**
  - `src/types.ts` defines `PLAN_WARNING_CODES` (9 codes) and `VERIFICATION_ERROR_CODES` (26 codes) and derives both union types from them.
  - `src/index.ts` runtime exports remain unchanged.
  - `docs/CODES.md` documents every code in both catalogs with consistent wording rules.
- **Checks:**
  - `npm run typecheck`
  - `npx vitest run tests/project.test.ts`
- **parallel_safe:** no
- **effort:** low
- **docs:** creates `docs/CODES.md`.

#### P2: Board missing-length handling, `cut-length-mismatch`, and board wording consistency

- **Goal:** Allow board parts with `length === 0` or `length === undefined` to be skipped with `missing-length` warnings while remaining parts optimize, fail board verification independently for missing-length parts (whether omitted or placed in a tampered plan), split `cut-length-mismatch` from `unexpected-part`, and normalize board wording.
- **Depends on:** P1
- **Files:**
  - Modify: `src/validate.ts` (board validation only)
  - Modify: `src/board.ts`
  - Modify: `src/verify-board.ts`
  - Modify (ripple test): `tests/board.test.ts`
  - Modify (ripple vector): `vectors/board/oversize-part.json`
  - Create (new vector): `vectors/board/missing-length.json`
- **Steps:**
  1. In `src/validate.ts` (`validateBoard`), add a helper `expectOptionalPartDimension(value: unknown, path: string)` that allows `value === undefined || value === 0` and otherwise requires `safeInteger(value, 1)` (so negative numbers, floats, `NaN`, strings, etc. still fail as `invalid-input` with `${path} must be a safe integer >= 0`). Apply it to `part.length` in `validateBoard`. Do not change `validateSheet` yet (owned by P3).
  2. In `src/board.ts`:
     - Partition `problem.parts` with `part.quantity > 0` into `missingLengthParts` (`part.length === undefined || part.length <= 0`) and `usableParts` (`part.length >= 1`).
     - Emit `{ code: 'missing-length', message: `${part.name ?? part.id} is missing a usable length`, partId: part.id }` for each part in `missingLengthParts`.
     - Build `pieces` from `usableParts` only. If `pieces.length === 0`:
       - If `missingLengthParts.length === 0`, return `{ plans: [], warnings: [], totalCost: 0, verification: verifyBoardPlan(problem, []) }` as before.
       - If `missingLengthParts.length > 0`, skip stock/oversize/capacity checks (do not emit `no-stock` or `capacity`), run `verifyBoardPlan(problem, [])`, append any `verification.errors` whose code is not `'cross-section-unverified'` and not `'missing-length'` as `invalid-plan`, and return `{ plans: [], warnings, totalCost: 0, verification }`.
     - Check `oversized` only against `usableParts` (never emit `oversize` for missing-length parts). Keep existing `oversize` behavior unchanged for usable parts.
     - Normalize board warning messages (no trailing periods, library-neutral wording):
       - `no-stock`: `'No stock options are available'`
       - `oversize`: `` `${part.name ?? part.id} does not fit available stock length or cross-section` ``
       - `missing-price`: `'Stock requires a positive price or remaining owned quantity'`
       - `capacity`: `'Available owned and limited stock quantities are insufficient'`
       - `unverified-fit`: `` `${part.name ?? part.id} length fits, but stock cross-section is unverified` ``
     - When mirroring `verification.errors` into `warnings` as `invalid-plan`, exclude `'cross-section-unverified'` and `'missing-length'` (already surfaced with specific warning codes).
  3. In `src/verify-board.ts`:
     - Track `missingLengthPartIds = new Set<string>()` for parts where `part.length === undefined || part.length <= 0`.
     - When checking each cut in `plan.cuts`:
       - If `!part`: emit `error('unexpected-part', \`Unexpected part cut: \${cut.partId}\`, cut.partId)`.
       - Else if `missingLengthPartIds.has(part.id)`: emit `error('missing-length', \`Part is missing a usable length: \${part.name ?? part.id}\`, part.id)` (deduplicated per `part.id` via a `reportedMissing` set); do not treat it as a valid cut and do not increment `seen`. Flagging `missing-length` guarantees `valid: false` even if `part.quantity === 0` or `cut.length === 0`.
       - Else if `cut.length !== part.length`: emit `error('cut-length-mismatch', \`Cut length mismatch: \${part.name ?? part.id}\`, part.id)`.
       - Else: existing `seen` increment and cross-section checks.
     - After looping over plans, for each `[partId, quantity]` of `expected`:
       - If `missingLengthPartIds.has(partId)`:
         - If `quantity > 0 && !reportedMissing.has(partId)`: emit `error('missing-length', \`Part is missing a usable length: \${part.name ?? part.id}\`, partId)`.
         - Skip emitting `part-quantity-mismatch` for `partId` when `seen.get(partId) === 0` (avoids noisy duplicate error; `missing-length` already fails verification). If `(seen.get(partId) ?? 0) !== 0` and `quantity === 0`, `missing-length` was already emitted when checking the cut.
       - Else if `(seen.get(partId) ?? 0) !== quantity`: emit `error('part-quantity-mismatch', \`Part quantity mismatch: \${partId}\`, partId)`.
     - Normalize `invalid-stock-count` message to `` `Stock count must be 1: ${stock.name ?? stock.id}` `` (matching the `Label: <subject>` rule; keep `cross-section-undersize`, `cross-section-unverified`, `stock-length-exceeded`, `length-totals-mismatch`, `offcut-mismatch`, `owned-count-invalid`, `missing-price`, `cost-mismatch`, `part-quantity-mismatch`, `owned-stock-exceeded`, `stock-limit-exceeded` as-is since they already follow `Label: <subject>` with no trailing period).
  4. Update `vectors/board/oversize-part.json`: remove the trailing period from the `oversize` warning message (`"Oversize Beam does not fit available stock length or cross-section"`).
  5. Create `vectors/board/missing-length.json`: a board problem with one valid part (`quantity: 1`) and one missing-length part (`length: 0, quantity: 1`), asserting that the valid part is planned, `warnings` has `[{ code: 'missing-length', ... }]`, and `verification` is `{ valid: false, errors: [{ code: 'missing-length', ... }] }`.
  6. Update `tests/board.test.ts` to add tests for:
     - Skipping a `length: 0` and `length: undefined` board part while optimizing remaining valid parts (`verification.valid === false`, `warnings` and `verification.errors` carry `missing-length` with `partId`, no redundant `part-quantity-mismatch` or `invalid-plan`).
     - Rejecting negative/float/non-numeric board `part.length` as whole-problem `invalid-input`.
     - Independent `verifyBoardPlan` flagging a tampered plan that cuts a `length: 0` part (including when `quantity === 0`).
     - `verifyBoardPlan` emitting `cut-length-mismatch` when `cut.length !== part.length` (distinct from `unexpected-part` for an unknown `partId`).
- **Acceptance criteria:**
  - Board parts with `length: 0` or `length: undefined` and `quantity > 0` emit `missing-length` warning and verification error, do not block optimization of other valid board parts, and never report `verification.valid === true`.
  - `verifyBoardPlan` independently flags any plan placing a missing-length board part and distinguishes `cut-length-mismatch` from `unexpected-part`.
  - Negative/non-integer board part lengths still fail with `invalid-input`.
- **Checks:**
  - `npm run typecheck`
  - `npx vitest run tests/board.test.ts tests/vectors.test.ts`
- **parallel_safe:** no
- **effort:** medium
- **docs:** none (consolidated doc updates in P4).

#### P3: Sheet missing-width/length handling and sheet wording consistency

- **Goal:** Allow sheet parts with `width` or `length` equal to `0` or `undefined` to be skipped with `missing-width` / `missing-length` warnings while remaining parts optimize, ensure `verifySheetPlan` independently flags missing-dimension parts (both skipped and illegally placed), and normalize sheet warning and verifier wording.
- **Depends on:** P2
- **Files:**
  - Modify: `src/validate.ts` (sheet validation)
  - Modify: `src/sheet.ts`
  - Modify: `src/verify-sheet.ts`
  - Modify (ripple test): `tests/sheet.test.ts`
  - Modify (ripple vector): `vectors/sheet/zero-price-missing.json`
  - Modify (ripple vector): `vectors/verification-failure/sheet-cost-mismatch.json`
  - Create (new vector): `vectors/sheet/missing-width.json`
  - Create (new vector): `vectors/verification-failure/sheet-missing-width-placed.json`
- **Steps:**
  1. In `src/validate.ts` (`validateSheet`), apply `expectOptionalPartDimension` to `part.length` and `part.width` so `0` and `undefined` pass structural validation while negative, float, `NaN`, or non-number values still fail as `invalid-input`. Keep `stock.length` and `stock.width` strictly `>= 1`.
  2. In `src/sheet.ts`:
     - Partition `problem.parts` with `part.quantity > 0` into usable parts (`part.length >= 1 && part.width >= 1`) and skipped parts with missing length and/or width:
       - If `part.length === undefined || part.length <= 0`: push `{ code: 'missing-length', message: `${part.name ?? part.id} is missing a usable length`, partId: part.id }`.
       - If `part.width === undefined || part.width <= 0`: push `{ code: 'missing-width', message: `${part.name ?? part.id} is missing a usable width`, partId: part.id }`.
     - Build `items` from usable parts only. If `items.length === 0`:
       - Run `verifySheetPlan(problem, plans)` and mirror only errors whose code is not `'missing-width'` and not `'missing-length'` as `invalid-plan`; return `{ plans, warnings, totalCost: 0, verification }` without emitting `no-stock` or `capacity`.
     - Check `oversize` only against usable parts with `part.quantity > 0` (prevents false `oversize` warnings on skipped or zero-quantity parts).
     - Normalize sheet warning messages to match wording rules:
       - `no-stock`: `'No sheet stock options are available'` (unchanged)
       - `oversize`: `` `${part.name ?? part.id} does not fit available sheet stock` `` (unchanged)
       - `missing-price`: `'Sheet stock requires a positive price or remaining owned quantity'` (unchanged — keeps `vectors/sheet/zero-price-missing.json` minimal; or check wording table in P1 so `board.ts` uses `'Stock requires a positive price or remaining owned quantity'` and `sheet.ts` uses `'Sheet stock requires a positive price or remaining owned quantity'`, both matching the neutral-wording rule with no trailing period).
       - `capacity`: `'Available owned and limited sheet quantities are insufficient'` (unchanged)
     - When mirroring `verification.errors` into `warnings` as `invalid-plan`, exclude `'missing-width'` and `'missing-length'` (already emitted directly in `warnings`).
  3. In `src/verify-sheet.ts`:
     - Track `missingLengthIds` (`part.length === undefined || part.length <= 0`) and `missingWidthIds` (`part.width === undefined || part.width <= 0`) plus `reportedMissingLength` and `reportedMissingWidth` sets so each missing dimension is reported once per `partId`.
     - Helper `reportMissingDimensions(part)` emits `missing-length` (`Part is missing a usable length: ${part.name ?? part.id}`) and/or `missing-width` (`Part is missing a usable width: ${part.name ?? part.id}`) with `partId: part.id`.
     - Inside the cut-tree `part` leaf loop and `plan.placements` loop:
       - If a placement or leaf references a `part` in `missingLengthIds` or `missingWidthIds`: call `reportMissingDimensions(part)` and skip the normal `expectedWidth`/`expectedHeight` check (so a `width: 0` placement can never pass bounds validation). Even if `part.quantity === 0`, placing it fails verification with `missing-width` / `missing-length`.
     - After looping over plans, for each `part` of `problem.parts`:
       - If `missingLengthIds.has(part.id) || missingWidthIds.has(part.id)`:
         - If `part.quantity > 0`: call `reportMissingDimensions(part)`.
         - Skip redundant `part-quantity-mismatch` when `seen.get(part.id) === 0` (already failed with `missing-width` / `missing-length`).
       - Else if `(seen.get(part.id) ?? 0) !== part.quantity`: emit `{ code: 'part-quantity-mismatch', message: \`Part quantity mismatch: \${part.id}\`, partId: part.id }`.
     - Normalize `verify-sheet.ts` messages to match `verify-board.ts` and `docs/CODES.md` wording rules (consistent `Label: <subject>` with `stock.name ?? stock.id`):
       - `invalid-stock-count`: `` `Stock count must be 1: ${stock.name ?? stock.id}` ``
       - `offcut-mismatch`: `` `Offcuts mismatch: ${stock.name ?? stock.id}` ``
       - `owned-count-invalid`: `` `Owned count must be 0 or 1: ${stock.name ?? stock.id}` ``
       - `missing-price`: `` `Missing positive price: ${stock.name ?? stock.id}` ``
       - `cost-mismatch`: `` `Cost mismatch: ${stock.name ?? stock.id}` ``
       - `owned-stock-exceeded`: `` `Owned stock exceeded: ${stock.name ?? stock.id}` ``
       - `stock-limit-exceeded`: `` `Stock limit exceeded: ${stock.name ?? stock.id}` ``
  4. Update `vectors/verification-failure/sheet-cost-mismatch.json`: update expected message from `"Sheet cost mismatch"` to `"Cost mismatch: 4x8 Plywood"` (matching the normalized `cost-mismatch` format). Verify whether `vectors/sheet/zero-price-missing.json` needs any update (if wording is unchanged, leave it untouched and remove it from modified count, or keep consistent).
  5. Create two new golden vectors:
     - `vectors/sheet/missing-width.json`: one valid sheet part (`quantity: 1`) plus one sheet part with `width: 0, quantity: 1`; asserts the valid part is placed on a sheet, `warnings` contains `missing-width` for the skipped part, and `verification` is `{ valid: false, errors: [{ code: 'missing-width', ... }] }`.
     - `vectors/verification-failure/sheet-missing-width-placed.json` (`kind: 'verify-sheet'`): a tampered sheet plan that places a part with `width: 0`; asserts `verifySheetPlan` returns `valid: false` with `missing-width`.
  6. Update `tests/sheet.test.ts`:
     - Update the existing test at lines 41-46 (`'reports oversize/capacity and validates missing width without quantity noise'`): a part with `width: undefined` now emits `missing-width` (warning + verification error, `valid: false`) without `part-quantity-mismatch` or `invalid-plan` noise, while a negative width (`width: -1`) still fails with `invalid-input`.
     - Add tests for: mixed valid + `width: 0` parts (valid part optimized, skipped part warned, `verification.valid === false`), `length: 0` sheet part (`missing-length`), part missing both length and width (emits both codes once), `quantity: 0` with `width: 0` (valid when unplaced, flagged by `verifySheetPlan` when placed), and independent `verifySheetPlan` rejecting a tampered plan placing a `width: 0` part.
- **Acceptance criteria:**
  - Sheet parts with `width: 0`/`undefined` or `length: 0`/`undefined` and `quantity > 0` emit `missing-width`/`missing-length` warnings and verification errors, allow remaining valid parts to optimize, and never produce `verification.valid === true`.
  - `verifySheetPlan` independently rejects any plan placing a part without usable width or length (including `quantity: 0` parts).
  - Negative/non-integer sheet part dimensions still return `invalid-input`.
  - All sheet verifier error messages follow the documented wording rules.
- **Checks:**
  - `npm run typecheck`
  - `npx vitest run tests/sheet.test.ts tests/vectors.test.ts`
- **parallel_safe:** no
- **effort:** medium
- **docs:** none (consolidated doc updates in P4).

#### P4: Code-table drift test, project propagation test, and documentation updates

- **Goal:** Add an automated test verifying every code emitted in `src/` is documented in `docs/CODES.md` (and vice versa), add a `optimizeProject` propagation test for missing-dimension parts, and update `README.md`, `docs/ARCHITECTURE.md`, and `CHANGELOG.md`.
- **Depends on:** P3
- **Files:**
  - Create: `tests/codes.test.ts`
  - Modify: `tests/project.test.ts`
  - Modify: `README.md`
  - Modify: `docs/ARCHITECTURE.md`
  - Modify: `CHANGELOG.md`
- **Steps:**
  1. Create `tests/codes.test.ts`:
     - Read `docs/CODES.md` and parse the backtick-quoted codes in the first column of the `PlanWarningCode` table and the `VerificationErrorCode` table.
     - Assert exact sorted equality between `PLAN_WARNING_CODES` (imported from `../src/types.js`) and the documented `PlanWarningCode` table.
     - Assert exact sorted equality between `VERIFICATION_ERROR_CODES` (imported from `../src/types.js`) and the documented `VerificationErrorCode` table.
     - Read all `src/*.ts` files (excluding `src/types.ts`) and extract every emitted code literal matching `code:\s*'([a-z-]+)'` or `error\(\s*'([a-z-]+)'` — assert that every emitted code is present in the union of documented codes in `docs/CODES.md` (and that every documented code is emitted somewhere in `src/`).
     - Assert no public message string emitted by the new/updated paths contains application-specific wording (`manual price`) or trailing periods on single-clause verifier errors.
  2. In `tests/project.test.ts`, add a test verifying that when a sheet material in `optimizeProject` has one valid part and one `width: 0` part alongside a valid board material: the valid board and valid sheet parts are optimized, `totalCost` reflects the planned stock, `warnings` includes `missing-width` with `partId`, and `verification.valid` is `false` with `missing-width` in `verification.errors`.
  3. Update `README.md`:
     - Under `## Design rules`, note that optimizers and verifiers emit stable, documented warning and verification error codes (`docs/CODES.md`) so callers branch on `code` rather than message text, and that parts missing a usable dimension emit per-part `missing-width` / `missing-length` diagnostics while optimizing remaining parts with `verification.valid: false`.
     - Under `## Documentation`, add `- [Codes](docs/CODES.md): stable warning and verification error codes and wording rules.`
  4. Update `docs/ARCHITECTURE.md`:
     - Update the `Input validation`, `Linear optimizer`, `Sheet optimizer`, `Board verifier`, and `Sheet verifier` component descriptions to reflect per-part missing-dimension handling (`missing-width`, `missing-length`) and reference [CODES.md](CODES.md).
  5. Update `CHANGELOG.md` under `## [Unreleased]`:
     - Add entries under `### Changed` and `### Added` summarizing: per-part `missing-width` and `missing-length` skipping with failed verification, separated `cut-length-mismatch` verification error code, normalized library-neutral warning/verifier wording, and `docs/CODES.md` code reference table with drift tests.
     - Verify `README.md`, `docs/ARCHITECTURE.md`, `docs/CODES.md`, and `CHANGELOG.md` contain no links outside the repo.
- **Acceptance criteria:**
  - `tests/codes.test.ts` fails if any code emitted in `src/` is missing from `docs/CODES.md` or if `docs/CODES.md` drifts from `PLAN_WARNING_CODES` / `VERIFICATION_ERROR_CODES`.
  - `optimizeProject` propagation test passes for mixed materials with a missing-width part.
  - `README.md`, `docs/ARCHITECTURE.md`, and `CHANGELOG.md` accurately reflect the new behavior and link to `docs/CODES.md`.
- **Checks:**
  - `npx vitest run tests/codes.test.ts tests/project.test.ts`
- **parallel_safe:** no
- **effort:** low
- **docs:** updates `README.md` (`## Design rules`, `## Documentation`), `docs/ARCHITECTURE.md` (`## 2. Components`), and `CHANGELOG.md` (`## [Unreleased]`).

### Acceptance criteria (overall)

*(Proposed, not from user.)*

1. Passing a `SheetProblem` with a `width: 0` (or `width: undefined`) part and a valid part to `optimizeSheets` optimizes the valid part, emits a `missing-width` warning with `partId`, and returns `verification.valid: false` with a `missing-width` verification error (no noisy `part-quantity-mismatch` or `invalid-plan` duplicates).
2. Passing a `BoardProblem` or `SheetProblem` with a `length: 0` (or `length: undefined`) part behaves identically using `missing-length`.
3. Passing negative, non-integer, `NaN`, or non-numeric part dimensions still fails the whole problem with `invalid-input` without throwing.
4. `verifySheetPlan` and `verifyBoardPlan` independently reject any plan that places a part with missing/zero width or length (even when `quantity === 0`) and never report a problem with a skipped `quantity > 0` part as `valid: true`.
5. Every distinct warning and verification error condition has its own stable code (`cut-length-mismatch` separated from `unexpected-part`), all codes and wording rules are documented in `docs/CODES.md`, and `tests/codes.test.ts` enforces 100% sync between `src/`, `src/types.ts`, and `docs/CODES.md`.
6. Golden vectors cover the new `missing-width`, `missing-length`, and tampered-placement verification-failure cases; only the intended existing golden vectors change (`vectors/board/oversize-part.json` and `vectors/verification-failure/sheet-cost-mismatch.json`, plus `vectors/sheet/zero-price-missing.json` only if its wording changes).
7. `README.md`, `docs/ARCHITECTURE.md`, and `CHANGELOG.md` (`[Unreleased]`) are updated with no external links.

### Checks (overall)

Run the commands from `README.md#development` in order:

```sh
npm run typecheck
npm run build
npm test
npm pack --dry-run
```

- **Passing means:**
  - `npm run typecheck`: exits `0` with zero TypeScript errors.
  - `npm run build`: exits `0` and builds `dist/index.js` and `dist/index.d.ts` cleanly.
  - `npm test`: exits `0`; all Vitest suites pass, including `tests/board.test.ts`, `tests/sheet.test.ts`, `tests/project.test.ts`, `tests/output.test.ts`, `tests/units.test.ts`, `tests/board.performance.test.ts`, `tests/vectors.test.ts`, and `tests/codes.test.ts`.
  - `npm pack --dry-run`: exits `0` and lists only intended package files (`dist/`, `README.md`, `LICENSE`, `CHANGELOG.md`, `package.json`).

### Manual checks (owner)

- Review and confirm the recommendations under **Assumptions to confirm** before implementation (skip-with-warning vs whole-problem rejection, `verification.valid: false` on skipped parts, code names, and wording rules).

### Risks and open questions

- **Risks:**
  - **Existing golden vector updates:** Normalizing trailing periods in `src/board.ts` changes `vectors/board/oversize-part.json`, and normalizing stock-labeled phrasing in `src/verify-sheet.ts` changes `vectors/verification-failure/sheet-cost-mismatch.json`. Both are intentional wording cleanups pre-`0.1.0`, documented in `CHANGELOG.md`.
  - **Source-scan regex in `tests/codes.test.ts`:** If a future contributor emits a code via a variable instead of a string literal, a regex scan alone would not see the literal. Pairing the source scan with exact equality between `PLAN_WARNING_CODES` / `VERIFICATION_ERROR_CODES` and `docs/CODES.md` mitigates this because TypeScript already constrains every `code` field to those union types.
  - **`docs/ARCHITECTURE.md` note:** Line 41 currently states optional adoption by PlankPlan Studio has not yet been performed, whereas the brief notes an adapter already exists on PlankPlan Studio's `dev` branch. Leaving line 41 untouched (or noting it is out of scope for this repo) avoids referencing an unmerged external branch.
- **Open questions:** none (all owner judgment calls are surfaced under **Assumptions to confirm**; no `VISION.md` conflict exists).

### Assumptions to confirm

1. **Skip-with-warning vs whole-problem rejection for missing part dimensions (Finding 6):**
   - **Assumption (recommended):** Skip parts whose `width` (sheet) or `length` (board/sheet) is `0` or `undefined` with per-part `missing-width` / `missing-length` warnings, and optimize the remaining valid parts. Keep negative, non-integer, `NaN`, or non-number values as whole-problem `invalid-input`.
   - **Why:** Matches how callers present partial/in-progress cutlists (and eliminates pre-filtering in adapters like PlankPlan Studio) while preserving strict structural validation for corrupt data.
   - **Alternative:** Keep whole-problem `invalid-input` rejection when any part has `width < 1` or `length < 1`, leaving pre-filtering to callers.

2. **Verification and validity when a part is skipped (Finding 6):**
   - **Assumption (recommended):** `verification.valid` is `false` whenever any `quantity > 0` part is skipped for missing width/length, with `missing-width` / `missing-length` in `verification.errors` (and no redundant `part-quantity-mismatch` or `invalid-plan` warning for that part). Both verifiers also fail with `missing-width` / `missing-length` if any plan attempts to place a part without usable dimensions (even if `quantity === 0`).
   - **Why:** Upholds `VISION.md` ("A plan that fails verification is reported as failed and is never presented as valid") so a partial plan with skipped parts can never be mistaken for a complete valid plan, while keeping diagnostics clean and non-duplicated.
   - **Alternative:** Also emit `part-quantity-mismatch` alongside `missing-width` / `missing-length` in `verification.errors` (more verbose, duplicates the reason why the part was not placed).

3. **Code naming and `cut-length-mismatch` split (Finding 5 & 6):**
   - **Assumption (recommended):** Use `missing-width` and `missing-length` in both `PlanWarningCode` and `VerificationErrorCode`, and split `cut-length-mismatch` from `unexpected-part` in `verifyBoardPlan`. Keep structural validation errors under `invalid-input`.
   - **Why:** Gives every distinct domain condition its own stable kebab-case code matching existing conventions (`missing-price`, `part-quantity-mismatch`) without bloating the catalog with per-field schema codes.
   - **Alternative:** Keep `cut.length !== part.length` under `unexpected-part`, or use a single `missing-dimension` code instead of separate `missing-width` and `missing-length` codes.

4. **Message wording rules (Finding 5):**
   - **Assumption (recommended):** Standardize on (a) no trailing period on single-clause messages, (b) neutral library terms (`"positive price"`, never `"manual price"` or `"Enter"`), and (c) `Label: <subject>` using `stock.name ?? stock.id` across both board and sheet verifiers.
   - **Why:** Removes the existing board-vs-sheet phrasing and punctuation drift while keeping the library free of application-specific copy.
   - **Alternative:** Preserve existing message strings verbatim (avoiding the 2 golden vector text updates) and only document the codes without normalizing message wording.

### Out of scope / do not touch

- `optimizeProject` cross-material stock sharing (Finding 4, Plan B).
- Any edits to PlankPlan Studio (the PlankPlan Studio source).
- Publishing, tagging, pushing, or editing `.github/workflows/publish.yml` or `package.json` version.
- `src/units.ts`, `src/output.ts`, and `src/index.ts` runtime export list.

## Run log

### 1. Planned (2026-12-09)
- Planner: gemini-4-neon/medium (worker, Antigravity), no scouts
- plan_time: 4m18s
- plan_usage: +0% session, +1% weekly on antigravity (approximate)

### 2. Implementer started (2026-12-09)
- Harness: codex gpt-6.1-terra medium (from instruction), dispatch ctx_20be1b78585a
- Pre-start usage: codex session 12%, weekly 81%

### 3. Implementer report (2026-12-09)
- STATUS done. PHASES P1-P4 via gpt-6-luna subagents (low/medium/medium/low). DELEGATION delegated.
- Checks: typecheck, build, npm test (83 tests), npm pack --dry-run, git diff --check pass; lint not run (no script).
- Deviations: tests/units.test.ts width-zero assertion updated (validation change); stale CODES emitter corrected after P2; external changelog link removed.
- Open: manual checks pending; owner confirmation of plan assumptions.
- cost: stage=implement harness=codex model=gpt-6.1-terra/medium time=12m41s usage=+4% session

### 4. Review (2026-12-09)
- Reviewer: antigravity gemini-4-neon/medium (worker, dispatch ctx_a450ddb8e9fe). VERDICT fixes-needed. Checks: typecheck, vitest (83), npm pack pass; build skipped (read-only); VISION resist tests pass.
- F1 major docs/CODES.md:19,24,56 wrong emitter columns (no-stock: board and sheet optimizers; missing-width: sheet optimizer / sheet verifier only).
- F2 minor docs/CODES.md:35 unexpected-part meaning stale after cut-length-mismatch split.
- F3 minor tests/units.test.ts:65-66 add a width: -1 rejection assertion beside width: 0.
- cost: stage=review harness=antigravity model=gemini-4-neon/medium time=n/a usage=n/a

### 5. Fixes and wrap-up (2026-12-09)
- Coordinator did not answer the fix question; all three findings (F1-F3) were applied by the implementer (dispatch ctx_1c470135175b). Checks: focused tests, typecheck, npm test (83) pass.
- cost: stage=fixes harness=codex model=gpt-6.1-terra/medium time=n/a usage=n/a
- Left uncommitted for owner approval. Manual checks pending: confirm plan assumptions.

<!-- run-log-end -->
