---
name: cutlist-core-extraction
type: orc-plan
status: COMPLETED
source_brainstorm: none
planner: gemini-4-neon/high
implementer: codex gpt-6.1-terra medium (A); antigravity gemini-4-neon medium (B)
dispatch: ctx_1d6fb7499be8
created: 2026-12-09
phases: 6/6
size: L
files: 42
plan_time: n/a
plan_usage: n/a
---

# Plan: cutlist-core-extraction

## Plan (approved)

### Summary

Extract the 1D board optimizer, 2D sheet optimizer, independent verifiers, multi-material aggregation, and CSV/JSON output from PlankPlan Studio (read-only source) into `@chefmooon/cutlist-core` v0.1.0 with narrow, plain-JSON public types, unit-agnostic integer measures, and golden JSON vectors.
**Vision & Strategy alignment:** aligned and in current strategy — directly serves `VISION.md` ("A plan is only returned with its verification", "The caller owns every number", "The core is plain data in, plain data out", "The library depends on nothing from its users", "Small and honest") and all three current bets in `STRATEGY.md`.

### Overview

| Phase | Goal | Files | Steps | parallel_safe | Effort | Size |
|---|---|---:|---:|---|---|---|
| P1 | Package scaffolding, public types, unit helpers, and minimal input validation | 9 | 6 | no | medium | L |
| P2 | Independent board verifier, board optimizer, and ported board/perf tests | 5 | 5 | yes | medium | M |
| P3 | Independent sheet verifier, sheet optimizer, and ported sheet tests | 4 | 5 | yes | medium | M |
| P4 | Multi-material wrapper, CSV/JSON formatters, public entry point, and tests | 5 | 5 | no | medium | M |
| P5 | Golden JSON test vectors (seeded from read-only app) and vector test suite | 14 | 5 | no | medium | L |
| P6 | Tag-triggered publish workflow, docs updates, and packaging verification | 5 | 5 | no | low | M |

Size L · 6 phases · 42 files · 2 parallel_safe · longest chain P1 → P2 → P4 → P5 → P6 · risk medium (algorithmic parity with read-only app source, TypeScript 6 + tsup 9 `.d.ts` bundling, and unconfirmed npm scope/GitHub remote)

### Design decisions

1. **Unit-agnostic integer measures and minor-unit prices (no `Um`/`Cents` suffixes or `Dimension`/`Money` wrappers):** Every measure (`length`, `width`, `thickness`, `kerf`, `trim`, `minOffcut`, `usedLength`, `wasteLength`, `usedArea`, `wasteArea`, `Rect` coordinates, `SheetCutTree.at`, `SheetCutTree.kerf`) is a safe integer in one caller-chosen unit; every price/cost (`price`, `cost`, `totalCost`) is a safe integer in caller minor units.
2. **Board-foot pricing via `unitsPerInch`:** `BoardProblem.unitsPerInch?: number` accepts any positive finite number (e.g., `25_400` for micrometers, `25.4` for millimeters) and is used only when `stock.priceBasis === 'board-foot'`, computing `Math.round(stock.price * ((stock.width / unitsPerInch) * (stock.thickness / unitsPerInch) * (stock.length / unitsPerInch) / 144))` — bit-for-bit identical to PlankPlan Studio's `boardFootCents` when `unitsPerInch === 25_400`.
3. **Single validity source via embedded `verification: VerificationResult`:** Every optimizer result (`BoardResult`, `SheetResult`, `ProjectResult`) embeds `verification: { valid: boolean; errors: VerificationError[] }` with no redundant top-level `valid` boolean and no opt-out; failed verification is always reported.
4. **Strict module separation between verifiers and optimizers:** `src/verify-board.ts` and `src/verify-sheet.ts` import only from `src/types.ts`, `src/validate.ts`, and `src/units.ts` — never from `src/board.ts` or `src/sheet.ts` — so verifiers cannot repeat optimizer mistakes.
5. **Cross-section checking preserved on `BoardPart`:** `BoardPart.crossSection?: { width: number; thickness: number }` keeps PlankPlan Studio's exact quarter-turn fit check and `'unverified-fit'` / `'cross-section-unverified'` behavior when stock lacks `width`/`thickness`; omitting `crossSection` retains length-only behavior.
6. **Linear offcut reporting symmetric with sheet offcuts:** `BoardProblem.minOffcut?: number` (default `0`) produces `BoardPlan.offcuts: number[]` (`wasteLength > 0 && wasteLength >= minOffcut ? [wasteLength] : []`), mirroring `SheetPlan.offcuts: Rect[]` and verified by `verifyBoardPlan`.
7. **Optional `name?: string` on parts, stocks, and project materials:** Callers need only provide `id`; optional `name` improves warning/error readability and CSV output, falling back to `id` when omitted.
8. **Multi-material wrapper named `optimizeProject` with independent per-material stock:** Takes `ProjectProblem = { materials: ProjectMaterial[] }` where each material is `{ id, name?, kind: 'board', problem: BoardProblem } | { id, name?, kind: 'sheet', problem: SheetProblem }` and returns `ProjectResult = { materials, totalCost, warnings, verification }`. `preparePlanningProject`, generic 1-cent stock, `taxRate`, `currency`, `cutlists`, `planningGroups`, `editorOrder`, `previewView`, `design`, `stockId` on parts, `lumberPreset`, `group`, and `notes` are intentionally excluded.
9. **Minimal runtime input validation returns invalid results instead of throwing:** All optimizers and verifiers validate structural and numeric invariants (safe integers, positive lengths/widths, non-negative kerf/trim/quantities/prices, unique IDs, `shortSide <= longSide`, `board-foot` prerequisites) and return `{ valid: false, errors: [{ code: 'invalid-input', ... }] }` without throwing; only the standalone `boardFootPrice` helper throws `RangeError` on invalid arguments.
10. **Deterministic code-point string sorting:** Replaces `localeCompare` with `(a, b) => (a < b ? -1 : a > b ? 1 : 0)` so tie-breaking and golden vectors are identical across OS locales and future language ports.
11. **Per-partId removal in `optimizeSheets`:** Fixes a latent multi-sheet bug in `sheet.ts` lines 238-241 where `packStrips` removing by a `Set` of `partId`s could delete extra copies of an earlier part instead of the exact quantities placed; output is identical on every single-sheet and prefix case and prevents false quantity mismatches on multi-sheet strip plans.
12. **Compact, single-entry-point public API:** `src/index.ts` exports only:
    - Functions (12): `optimizeBoards`, `verifyBoardPlan`, `optimizeSheets`, `verifySheetPlan`, `optimizeProject`, `formatCutCsv`, `formatResultJson`, `umFromInches`, `umFromMillimeters`, `inchesFromUm`, `millimetersFromUm`, `boardFootPrice`
    - Constant (1): `UM_PER_INCH` (`25_400`)
    - Types: `CrossSection`, `PriceBasis`, `BoardPart`, `BoardStock`, `BoardProblem`, `BoardCut`, `BoardPlan`, `BoardResult`, `SheetLayoutPreference`, `SheetMinOffcut`, `SheetPart`, `SheetStock`, `SheetProblem`, `Rect`, `SheetCutTree`, `SheetPlacement`, `SheetPlan`, `SheetResult`, `ProjectBoardMaterial`, `ProjectSheetMaterial`, `ProjectMaterial`, `ProjectProblem`, `ProjectBoardMaterialResult`, `ProjectSheetMaterialResult`, `ProjectMaterialResult`, `ProjectResult`, `PlanWarningCode`, `PlanWarning`, `VerificationErrorCode`, `VerificationError`, `VerificationResult`, `CsvInput`, `JsonFormatOptions`.
    - Benchmark helpers (`exactBoardCost`, `naiveBoardCost`, `naiveSheetCost`) stay internal under `tests/helpers/` and are NOT exported publicly. Currency/text helpers (`centsFromDollars`, `dollarsFromCents`, `parseFractionalInches`) are excluded.
13. **Unified CSV and JSON output functions:** `formatCutCsv(input: CsvInput): string` accepts `{ kind: 'board', problem, plans, materialName? } | { kind: 'sheet', problem, plans, materialName? } | { kind: 'project', problem, result }`, returning CRLF-delimited RFC 4180 double-quoted CSV with header `Material,Stock,Stock count,Owned,Buy cost,Part,Length,Width,X,Y,Rotated` (no `Cutlist` column, no `um` suffix, no `Unspecified` sentinel). `formatResultJson(result, options?)` returns deterministic JSON with default `indent: 2` (`indent: 0` for compact).
14. **Node 20+ runtime target, Node 22 dev/CI environment:** `package.json` sets `"engines": { "node": ">=20" }` and `tsup` targets `node20` (pure zero-dependency ESM output), while GitHub Actions runs Node 22 because `tsup@9` and `vitest@5` require Node `>=22.18` / `>=22.12`.
15. **Golden vector contract (`vectors/<kind>/<name>.json`):** Each file holds `{ description, input, expected }`, lives in `vectors/` at repo root, is excluded from npm via `package.json` `"files"`, and is verified by `tests/vectors.test.ts` with deep equality.
16. **"Apply X to every Y" exceptions:**
    - Every public function returns plain JSON and never throws on bad input — **exception:** `boardFootPrice` and the 4 `umFrom*`/`*FromUm` pure math helpers return primitive `number` (with `boardFootPrice` throwing `RangeError` on non-positive inputs).
    - Every optimizer calls its independent verifier with no opt-out — **exception:** when input validation fails before planning runs, the optimizer returns `plans: []` with `verification: { valid: false, errors }` directly from validation without packing.
17. **Ported test retirement map:**
    - `linear.test.ts` (12 tests) → 11 ported to `tests/board.test.ts`; **1 retired:** `keeps sheet materials out of the linear optimizer without invalidating a linear subplan` (flat `BoardProblem` cannot contain sheet materials).
    - `sheet.test.ts` (6 tests) → all 6 ported to `tests/sheet.test.ts` (the `missing-width` half of test 6 is adapted to test runtime input validation rejecting missing/invalid `width` without a misleading quantity-mismatch error).
    - `combined.test.ts` (2 tests) → 1 ported to `tests/project.test.ts` (tax assertions removed as out of scope); **1 retired:** `round trips unassigned panels and plans them on generic sheets without thickness or cost` (`preparePlanningProject` and generic stock are out of scope).
    - `exports.test.ts` (2 tests) → 1 ported to `tests/output.test.ts` (without `Cutlist` column or `um` headers); **1 retired:** `identifies the originating cutlist for each combined plan row` (`cutlistId` is out of scope).
    - `linear.performance.test.ts` (1 test) → 1 ported to `tests/board.performance.test.ts`.
    - `model.test.ts` → only pure unit-conversion and `boardFootPrice` assertions ported to `tests/units.test.ts`; all schema migration, `parseFractionalInches`, `centsFromDollars`, `previewView`, `editorOrder`, and 3D `design` tests are **retired** (app-only).

### Public Type Contract (Reference for All Phases)

```ts
// src/types.ts
export type CrossSection = { width: number; thickness: number };
export type PriceBasis = 'piece' | 'board-foot';

export type BoardPart = {
  id: string;
  name?: string;
  length: number;
  quantity: number;
  crossSection?: CrossSection;
};

export type BoardStock = {
  id: string;
  name?: string;
  length: number;
  width?: number;
  thickness?: number;
  price?: number;
  priceBasis?: PriceBasis;
  ownedQuantity?: number;
  quantityLimit?: number;
};

export type BoardProblem = {
  parts: BoardPart[];
  stock: BoardStock[];
  kerf: number;
  trim: number;
  minOffcut?: number;
  unitsPerInch?: number;
};

export type BoardCut = { partId: string; length: number };

export type BoardPlan = {
  stockId: string;
  stockCount: number;
  ownedUsed: number;
  cost: number;
  usedLength: number;
  wasteLength: number;
  offcuts: number[];
  cuts: BoardCut[];
};

export type PlanWarningCode =
  | 'invalid-input'
  | 'no-stock'
  | 'oversize'
  | 'missing-price'
  | 'capacity'
  | 'unverified-fit'
  | 'invalid-plan';

export type PlanWarning = {
  code: PlanWarningCode;
  message: string;
  partId?: string;
};

export type VerificationErrorCode =
  | 'invalid-input'
  | 'unknown-stock'
  | 'invalid-stock-count'
  | 'unexpected-part'
  | 'cross-section-undersize'
  | 'cross-section-unverified'
  | 'stock-length-exceeded'
  | 'length-totals-mismatch'
  | 'offcut-mismatch'
  | 'owned-count-invalid'
  | 'missing-price'
  | 'cost-mismatch'
  | 'part-quantity-mismatch'
  | 'owned-stock-exceeded'
  | 'stock-limit-exceeded'
  | 'cut-tree-region-mismatch'
  | 'invalid-guillotine-cut'
  | 'invalid-placement-bounds'
  | 'grain-lock-violated'
  | 'placement-tree-mismatch'
  | 'placement-count-mismatch'
  | 'placements-overlap'
  | 'area-totals-mismatch';

export type VerificationError = {
  code: VerificationErrorCode;
  message: string;
  partId?: string;
};

export type VerificationResult = {
  valid: boolean;
  errors: VerificationError[];
};

export type BoardResult = {
  plans: BoardPlan[];
  warnings: PlanWarning[];
  totalCost: number;
  verification: VerificationResult;
};

export type SheetLayoutPreference = 'cheapest' | 'simplestCuts';
export type SheetMinOffcut = { shortSide: number; longSide: number };

export type SheetPart = {
  id: string;
  name?: string;
  length: number;
  width: number;
  quantity: number;
  grainLocked?: boolean;
};

export type SheetStock = {
  id: string;
  name?: string;
  length: number;
  width: number;
  thickness?: number;
  price?: number;
  ownedQuantity?: number;
  quantityLimit?: number;
};

export type SheetProblem = {
  parts: SheetPart[];
  stock: SheetStock[];
  kerf: number;
  trim: number;
  minOffcut?: SheetMinOffcut;
  layout?: SheetLayoutPreference;
};

export type Rect = { x: number; y: number; width: number; height: number };

export type SheetCutTree =
  | { type: 'part'; partId: string; rect: Rect; rotated: boolean }
  | { type: 'offcut'; rect: Rect }
  | { type: 'cut'; axis: 'x' | 'y'; at: number; kerf: number; before: SheetCutTree; after: SheetCutTree };

export type SheetPlacement = { partId: string; rect: Rect; rotated: boolean };

export type SheetPlan = {
  stockId: string;
  stockCount: number;
  ownedUsed: number;
  cost: number;
  usedArea: number;
  wasteArea: number;
  layout: 'guillotine' | 'strips';
  placements: SheetPlacement[];
  cutTree: SheetCutTree;
  offcuts: Rect[];
};

export type SheetResult = {
  plans: SheetPlan[];
  warnings: PlanWarning[];
  totalCost: number;
  verification: VerificationResult;
};

export type ProjectBoardMaterial = { id: string; name?: string; kind: 'board'; problem: BoardProblem };
export type ProjectSheetMaterial = { id: string; name?: string; kind: 'sheet'; problem: SheetProblem };
export type ProjectMaterial = ProjectBoardMaterial | ProjectSheetMaterial;
export type ProjectProblem = { materials: ProjectMaterial[] };

export type ProjectBoardMaterialResult = { id: string; name?: string; kind: 'board'; result: BoardResult };
export type ProjectSheetMaterialResult = { id: string; name?: string; kind: 'sheet'; result: SheetResult };
export type ProjectMaterialResult = ProjectBoardMaterialResult | ProjectSheetMaterialResult;

export type ProjectResult = {
  materials: ProjectMaterialResult[];
  totalCost: number;
  warnings: PlanWarning[];
  verification: VerificationResult;
};

export type CsvInput =
  | { kind: 'board'; problem: BoardProblem; plans: BoardPlan[]; materialName?: string }
  | { kind: 'sheet'; problem: SheetProblem; plans: SheetPlan[]; materialName?: string }
  | { kind: 'project'; problem: ProjectProblem; result: ProjectResult };

export type JsonFormatOptions = { indent?: number };
```

---

### Phases

#### P1: Package scaffolding, public types, unit helpers, and minimal input validation

- **Goal:** Establish the ESM TypeScript package layout (`package.json`, `tsconfig.json`, `tsup.config.ts`, `vitest.config.ts`), define all public types, implement unit/board-foot math helpers and minimal input validators, and install devDependencies.
- **depends_on:** none
- **Owned files (create):**
  - `package.json`
  - `package-lock.json` (generated via `npm install`)
  - `tsconfig.json`
  - `tsup.config.ts`
  - `vitest.config.ts`
  - `src/types.ts`
  - `src/units.ts`
  - `src/validate.ts`
  - `tests/units.test.ts`
- **Steps:**
  1. Create `package.json` with:
     - `"name": "@chefmooon/cutlist-core"`, `"version": "0.1.0"`, `"description": "Pure TypeScript board and sheet cutlist optimizer with independent plan verification."`, `"license": "MIT"`, `"type": "module"`, `"sideEffects": false`, `"engines": { "node": ">=20" }`.
     - `"main": "./dist/index.js"`, `"types": "./dist/index.d.ts"`, `"exports": { ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" } }`.
     - `"files": ["dist", "README.md", "LICENSE", "CHANGELOG.md"]`.
     - `"scripts": { "build": "tsup", "typecheck": "tsc --noEmit", "test": "vitest run", "test:watch": "vitest", "prepublishOnly": "npm run typecheck && npm run build && npm test" }`.
     - Zero runtime `"dependencies"`; `"devDependencies"`: `typescript` (`~6.0.2`), `tsup` (`^9.0.0`), `vitest` (`^5.1.2`), `@types/node` (`^22.0.0`).
  2. Create `tsconfig.json` (`target: "ES2022"`, `lib: ["ES2022"]`, `module: "ESNext"`, `moduleResolution: "Bundler"`, `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true`, `verbatimModuleSyntax: true`, `isolatedModules: true`, `skipLibCheck: true`, `noEmit: true`, `include: ["src", "tests", "tsup.config.ts", "vitest.config.ts"]`), `tsup.config.ts` (`entry: ['src/index.ts']`, `format: ['esm']`, `dts: true`, `clean: true`, `sourcemap: true`, `target: 'node20'`, `outDir: 'dist'`), and `vitest.config.ts` (`environment: 'node'`, `include: ['tests/**/*.test.ts']`).
  3. Run `npm install` to generate `package-lock.json` and install devDependencies.
  4. Create `src/types.ts` with the exact Public Type Contract defined above (zero runtime code, zero classes/Maps/functions).
  5. Create `src/units.ts` exporting `UM_PER_INCH = 25_400`, `umFromInches`, `umFromMillimeters`, `inchesFromUm`, `millimetersFromUm`, and `boardFootPrice(stock: { length: number; width: number; thickness: number; price: number }, unitsPerInch: number): number` (throwing `RangeError` if `length`, `width`, `thickness`, or `unitsPerInch` is not a positive finite number, or if `price` is not a non-negative safe integer; computing `Math.round(stock.price * (((stock.width / unitsPerInch) * (stock.thickness / unitsPerInch) * (stock.length / unitsPerInch)) / 144))`).
  6. Create `src/validate.ts` exporting `validateBoardProblem(problem: unknown): VerificationError[]`, `validateSheetProblem(problem: unknown): VerificationError[]`, and `validateProjectProblem(problem: unknown): VerificationError[]`, plus helper `compareIds(a: string, b: string): number` (code-point ordering). Enforce:
     - `BoardProblem`: plain object; `kerf` and `trim` non-negative safe integers; optional `minOffcut` non-negative safe integer; optional `unitsPerInch` positive finite number; `parts` array with unique non-empty `id`, positive safe int `length`, non-negative safe int `quantity`, optional `crossSection` with positive safe int `width` & `thickness`; `stock` array with unique non-empty `id`, positive safe int `length`, optional positive safe int `width`/`thickness`, optional non-negative safe int `price`/`ownedQuantity`/`quantityLimit`, optional `priceBasis` in `'piece' | 'board-foot'`; when `priceBasis === 'board-foot'`, require `stock.width`, `stock.thickness`, and `problem.unitsPerInch`.
     - `SheetProblem`: plain object; `kerf` and `trim` non-negative safe integers; optional `minOffcut` with non-negative safe ints `shortSide <= longSide`; optional `layout` in `'cheapest' | 'simplestCuts'`; `parts` array with unique non-empty `id`, positive safe int `length` & `width`, non-negative safe int `quantity`, optional boolean `grainLocked`; `stock` array with unique non-empty `id`, positive safe int `length` & `width`, optional positive safe int `thickness`, optional non-negative safe int `price`/`ownedQuantity`/`quantityLimit`.
     - `ProjectProblem`: plain object; `materials` array with unique non-empty `id`, `kind` in `'board' | 'sheet'`, and plain-object `problem`.
     Add `tests/units.test.ts` testing unit helpers, `boardFootPrice` (including `6"×1"×24" @ 500 -> 500`, `1"×1"×72" @ 5 -> 3`, metric `unitsPerInch = 25.4`, error throws), and `validate*` edge cases.
- **Acceptance criteria:**
  - `npm run typecheck` passes with zero errors.
  - `npx vitest run tests/units.test.ts` passes all unit-conversion, board-foot, and input-validation tests.
  - `package.json` has zero runtime dependencies, `type: "module"`, `exports` with `types` first, and `files` excluding `src/`, `tests/`, `vectors/`, and `docs/`.
- **Focused checks:**
  - `npm run typecheck`
  - `npx vitest run tests/units.test.ts`
- **parallel_safe:** no
- **effort:** medium
- **docs:** none

---

#### P2: Independent board verifier, board optimizer, and ported board/perf tests

- **Goal:** Implement `verifyBoardPlan` independently of `optimizeBoards`, port the 1D board optimizer from PlankPlan Studio's `linear.ts` to flat `BoardProblem` / `BoardResult`, and port `linear.test.ts` and `linear.performance.test.ts`.
- **depends_on:** P1
- **Owned files (create):**
  - `src/verify-board.ts`
  - `src/board.ts`
  - `tests/helpers/board-baselines.ts`
  - `tests/board.test.ts`
  - `tests/board.performance.test.ts`
- **Steps:**
  1. Create `src/verify-board.ts` exporting `verifyBoardPlan(problem: BoardProblem, plans: BoardPlan[]): VerificationResult`. Import ONLY from `./types`, `./units`, and `./validate` (NEVER from `./board`). Implement independent checks:
     - Run `validateBoardProblem(problem)`; if errors exist, return `{ valid: false, errors }`.
     - Validate `Array.isArray(plans)`; if not, return `{ valid: false, errors: [{ code: 'invalid-input', message: 'Plans must be an array' }] }`.
     - Build maps of parts (`quantity > 0` expected counts) and stocks.
     - For each plan: verify `stock` exists (`unknown-stock`), `plan.stockCount === 1` (`invalid-stock-count`), every cut's `partId` exists and `cut.length === part.length` (`unexpected-part`), cross-section fit including quarter-turn (`cross-section-undersize` / `cross-section-unverified`, attaching `partId`), total `used = trim + sum(cut.length) + max(0, cuts.length - 1) * kerf <= stock.length` (`stock-length-exceeded`), `plan.usedLength === used && plan.wasteLength === stock.length - used` (`length-totals-mismatch`), `plan.offcuts` equals `waste > 0 && waste >= minOffcut ? [waste] : []` (`offcut-mismatch`), `ownedUsed` is integer `0` or `1` (`owned-count-invalid`), positive price present if `purchased > 0` (`missing-price`), `plan.cost === (unitPrice ?? 0) * purchased` (`cost-mismatch`).
     - Across all plans: every part's seen count equals `part.quantity` (`part-quantity-mismatch`, attaching `partId`); every stock's `owned <= (stock.ownedQuantity ?? 0)` (`owned-stock-exceeded`) and `quantityLimit === undefined || purchased <= stock.quantityLimit` (`stock-limit-exceeded`).
  2. Create `src/board.ts` exporting `optimizeBoards(problem: BoardProblem): BoardResult`. Port the exact packing and stock-mix search from read-only `linear.ts`:
     - Validate input with `validateBoardProblem(problem)`; on failure return `{ plans: [], warnings: errors.map(e => ({ code: 'invalid-input', message: e.message, ...(e.partId ? { partId: e.partId } : {}) })), totalCost: 0, verification: { valid: false, errors } }`.
     - Expand parts with `quantity > 0` into unit pieces; if none, run `verifyBoardPlan(problem, [])` and return empty valid result.
     - Sort stocks by `compareIds(a.id, b.id)`. If no stocks, emit `no-stock` warning.
     - Check each part (with `quantity > 0`) for length (`part.length + trim <= stock.length`) and cross-section fit (`!== 'undersize'`) against at least one stock; emit `oversize` warning (with `partId`) for any failing part, and skip packing if any part is oversized (matching `linear.ts` line 177).
     - Pack with FFD (`b.length - a.length || compareIds(a.id, b.id)`) across stock order permutations (full permutations up to 5 stocks; bounded 2-prefix permutations up to 720 for >5 stocks), preferring lowest total cost then fewest boards.
     - For each selected board bin: set `stockCount: 1`, `ownedUsed`, `usedLength`, `wasteLength`, `offcuts: wasteLength > 0 && wasteLength >= minOffcut ? [wasteLength] : []`, `cost: ownedUsed ? 0 : (unitPrice ?? 0)`.
     - If no feasible mix exists, emit `missing-price` (when any stock with remaining purchase allowance has no positive price) and `capacity` warnings.
     - Emit `unverified-fit` warning (with `partId`) for any packed part with `crossSection` placed on a stock missing `width` or `thickness`.
     - Always invoke `const verification = verifyBoardPlan(problem, plans)`. Push any verification error whose `code !== 'cross-section-unverified'` into `warnings` with `code: 'invalid-plan'`. Return `{ plans, warnings, totalCost, verification }`.
  3. Create `tests/helpers/board-baselines.ts` with internal test-only `exactBoardCost` (up to 16 pieces, DP over bitmasks) and `naiveBoardCost` (cheapest single fitting board per piece), ported from `linear.ts` lines 138-163.
  4. Create `tests/board.test.ts` porting the 11 active tests from `linear.test.ts` (retiring the mixed-sheet test per Design Decision 17) plus new tests for `minOffcut`/`offcuts`, tampered `offcuts` verification failure, minimal input validation, and JSON round-tripping.
  5. Create `tests/board.performance.test.ts` porting `linear.performance.test.ts` (100-part deterministic board-foot problem completing in `< 2000` ms with `verification.valid === true`).
- **Acceptance criteria:**
  - `src/verify-board.ts` has zero imports from `src/board.ts`.
  - Every `optimizeBoards` call returns embedded `verification` from `verifyBoardPlan`; corrupted plans fed to `verifyBoardPlan` return `valid: false` with the exact error code.
  - All 11 ported tests + new board tests + 100-part performance test pass under 2000 ms.
- **Focused checks:**
  - `npm run typecheck`
  - `npx vitest run tests/board.test.ts tests/board.performance.test.ts`
- **parallel_safe:** yes
- **effort:** medium
- **docs:** none

---

#### P3: Independent sheet verifier, sheet optimizer, and ported sheet tests

- **Goal:** Implement `verifySheetPlan` independently of `optimizeSheets`, port the 2D guillotine and strip sheet optimizer from PlankPlan Studio's `sheet.ts` to flat `SheetProblem` / `SheetResult`, and port `sheet.test.ts`.
- **depends_on:** P1
- **Owned files (create):**
  - `src/verify-sheet.ts`
  - `src/sheet.ts`
  - `tests/helpers/sheet-baselines.ts`
  - `tests/sheet.test.ts`
- **Steps:**
  1. Create `src/verify-sheet.ts` exporting `verifySheetPlan(problem: SheetProblem, plans: SheetPlan[]): VerificationResult`. Import ONLY from `./types` and `./validate` (NEVER from `./sheet`). Implement independent checks:
     - Run `validateSheetProblem(problem)`; if errors exist, return `{ valid: false, errors }`.
     - Validate `Array.isArray(plans)`; if not, return `{ valid: false, errors: [{ code: 'invalid-input', message: 'Plans must be an array' }] }`.
     - For each plan: verify `stock` exists (`unknown-stock`), `plan.stockCount === 1` (`invalid-stock-count`), compute usable `bounds = { x: trim, y: trim, width: stock.width - 2 * trim, height: stock.length - 2 * trim }`.
     - Walk `plan.cutTree` against `bounds`: verify leaf `rect` matches region (`cut-tree-region-mismatch`), verify cut nodes have valid `axis`, safe integer `at` (`0 < at < span`) and `kerf === problem.kerf` (`invalid-guillotine-cut`), collect part leaves and offcut leaves.
     - Match part leaves 1-to-1 with `plan.placements` (`unexpected-part`, `placement-tree-mismatch`, `placement-count-mismatch`), verify expected rotated/unrotated dimensions and containment inside `bounds` (`invalid-placement-bounds`, with `partId`), verify `!rotated || !part.grainLocked` (`grain-lock-violated`, with `partId`), check pairwise placement non-overlap (`placements-overlap`).
     - Verify `usedArea` and `wasteArea` (`area-totals-mismatch`), verify `plan.offcuts` matches positive-area offcut leaves meeting `minOffcut` (`shortSide` / `longSide`) as a multiset of rects (`offcut-mismatch`), verify `ownedUsed` (`0 | 1`, `owned-count-invalid`), positive price when purchased (`missing-price`), and `plan.cost === (unitPrice ?? 0) * bought` (`cost-mismatch`).
     - Across all plans: verify every part's seen count equals `part.quantity` (`part-quantity-mismatch`, with `partId`), every stock's owned count `<= (stock.ownedQuantity ?? 0)` (`owned-stock-exceeded`), and purchased count `<= stock.quantityLimit` (`stock-limit-exceeded`).
  2. Create `src/sheet.ts` exporting `optimizeSheets(problem: SheetProblem): SheetResult`. Port exact guillotine (`pack`) and two-stage strip (`packStrips`) packing and candidate selection from read-only `sheet.ts`:
     - Validate input with `validateSheetProblem(problem)`; on failure return `{ plans: [], warnings: ..., totalCost: 0, verification: { valid: false, errors } }`.
     - Expand parts with `quantity > 0`, sorted descending by `Math.max(part.length, part.width)` (tie-break by `compareIds(a.part.id, b.part.id)` then copy index for full determinism). If empty, verify and return empty valid result.
     - Sort stocks ascending by `length * width` (tie-break `compareIds(a.id, b.id)`). If empty, emit `no-stock`.
     - Emit `oversize` warning (with `partId`) for any part that fits no stock in either allowed orientation (continuing into packing loop so `capacity` is also reported when nothing can be placed, matching `sheet.ts` lines 207-236).
     - Candidate selection: for `layout === 'simplestCuts'` try `['strips']`; otherwise try `['guillotine', 'strips']`. Sort candidates by `marginalCost / count`, then `cutCount(tree)`, then preferring `'strips'` over `'guillotine'`, then smallest stock area (`length * width`).
     - When removing placed items from `remaining`, decrement a `Map<string, number>` of placed counts per `partId` (Design Decision 11) so multi-sheet strip packing always removes exact placed part quantities.
     - Filter `offcuts` to positive-area offcut rects meeting `minOffcut.shortSide` and `minOffcut.longSide`.
     - Always call `const verification = verifySheetPlan(problem, plans)`. Push verification errors into `warnings` with `code: 'invalid-plan'`. Return `{ plans, warnings, totalCost, verification }`.
  3. Create `tests/helpers/sheet-baselines.ts` with internal test-only `naiveSheetCost(problem: SheetProblem): number`, ported from `sheet.ts` lines 184-197.
  4. Create `tests/sheet.test.ts` porting all 6 tests from `sheet.test.ts` (adapting missing-width to test runtime input validation without misleading `part-quantity-mismatch`) plus new tests for multi-sheet `strips` duplicate-quantity placement, tampered `cutTree`/`cost`/`offcuts` verification failures, minimal input validation, and JSON round-tripping.
- **Acceptance criteria:**
  - `src/verify-sheet.ts` has zero imports from `src/sheet.ts`.
  - Every `optimizeSheets` call returns embedded `verification` from `verifySheetPlan`; corrupted plans fed to `verifySheetPlan` return `valid: false` with the exact error codes.
  - All 6 ported tests + new sheet tests pass.
- **Focused checks:**
  - `npm run typecheck`
  - `npx vitest run tests/sheet.test.ts`
- **parallel_safe:** yes
- **effort:** medium
- **docs:** none

---

#### P4: Multi-material wrapper, CSV/JSON formatters, public entry point, and tests

- **Goal:** Implement `optimizeProject`, `formatCutCsv`, and `formatResultJson`, create the single public entry point `src/index.ts`, verify the `tsup` ESM + `.d.ts` build, and port combined and export tests.
- **depends_on:** P2, P3
- **Owned files (create):**
  - `src/project.ts`
  - `src/output.ts`
  - `src/index.ts`
  - `tests/project.test.ts`
  - `tests/output.test.ts`
- **Steps:**
  1. Create `src/project.ts` exporting `optimizeProject(problem: ProjectProblem): ProjectResult`:
     - Validate outer shape via `validateProjectProblem(problem)`; on failure return `{ materials: [], totalCost: 0, warnings: ..., verification: { valid: false, errors } }`.
     - For each material in `problem.materials`: dispatch `kind === 'board'` to `optimizeBoards(material.problem)` and `kind === 'sheet'` to `optimizeSheets(material.problem)`.
     - Preserve optional `name` only when provided (`...(material.name !== undefined ? { name: material.name } : {})`).
     - Aggregate `totalCost` (sum of `result.totalCost`), `warnings` (flattened in material order), and `verification` (`valid: materials.every(m => m.result.verification.valid)`, `errors`: flattened verification errors across materials).
  2. Create `src/output.ts` exporting `formatCutCsv(input: CsvInput): string` and `formatResultJson(result: BoardResult | SheetResult | ProjectResult, options?: JsonFormatOptions): string`:
     - `formatCutCsv`: RFC 4180 double-quoted cell escaping (`"${String(v).replaceAll('"', '""')}"`), CRLF (`\r\n`) line endings, fixed header `['Material', 'Stock', 'Stock count', 'Owned', 'Buy cost', 'Part', 'Length', 'Width', 'X', 'Y', 'Rotated']`.
     - For board plans: one row per cut `[materialLabel, stockLabel, plan.stockCount, plan.ownedUsed, plan.cost, partLabel, cut.length, '', '', '', '']`.
     - For sheet plans: one row per placement `[materialLabel, stockLabel, plan.stockCount, plan.ownedUsed, plan.cost, partLabel, part?.length ?? '', part?.width ?? '', placement.rect.x, placement.rect.y, placement.rotated ? 'yes' : 'no']`.
     - Labels resolve `stock.name ?? plan.stockId`, `part.name ?? cutOrPlacement.partId`, and `materialName ?? ''` (single-material) or `material.name ?? material.id` (project).
     - `formatResultJson`: returns `indent === 0 ? JSON.stringify(result) : JSON.stringify(result, null, indent)` with `indent = options?.indent ?? 2`.
  3. Create `src/index.ts` re-exporting ONLY the 12 public functions, `UM_PER_INCH`, and the public types from Design Decision 12.
  4. Create `tests/project.test.ts` porting the mixed board+sheet test from `combined.test.ts` (retiring the unassigned-generic-stock test and tax assertions per Design Decision 17) plus tests for cross-material verification failure propagation, duplicate material IDs, and JSON round-tripping.
  5. Create `tests/output.test.ts` porting the CSV quoting/coordinates test from `exports.test.ts` (retiring the cutlist-column test per Design Decision 17) plus tests for board CSV, mixed project CSV, `id` fallback when `name` is omitted, and `formatResultJson` (pretty & compact).
- **Acceptance criteria:**
  - `npm run build` succeeds and emits `dist/index.js`, `dist/index.js.map`, and `dist/index.d.ts` with zero warnings or errors.
  - Importing from `src/index.ts` exposes the exact public API surface and zero internal helpers.
  - `tests/project.test.ts` and `tests/output.test.ts` pass.
- **Focused checks:**
  - `npm run typecheck`
  - `npm run build`
  - `npx vitest run tests/project.test.ts tests/output.test.ts`
- **parallel_safe:** no
- **effort:** medium
- **docs:** none

---

#### P5: Golden JSON test vectors (seeded from read-only app) and vector test suite

- **Goal:** Seed golden test vectors for board, sheet, project, and verification-failure cases — cross-checking board, sheet, and project outputs directly against the read-only PlankPlan Studio optimizers on the exact same inputs — and add `tests/vectors.test.ts`.
- **depends_on:** P4
- **Owned files (create):**
  - `vectors/board/basic-board-foot.json`
  - `vectors/board/owned-and-limited-mix.json`
  - `vectors/board/cross-section-quarter-turn.json`
  - `vectors/board/oversize-part.json`
  - `vectors/sheet/basic-guillotine.json`
  - `vectors/sheet/simplest-cuts-strips.json`
  - `vectors/sheet/multi-stock-cheapest.json`
  - `vectors/sheet/unlocked-rotation.json`
  - `vectors/project/mixed-board-and-sheet.json`
  - `vectors/verification-failure/board-stock-limit-exceeded.json`
  - `vectors/verification-failure/board-cross-section-undersize.json`
  - `vectors/verification-failure/sheet-overlap-and-grain-lock.json`
  - `vectors/verification-failure/sheet-cost-mismatch.json`
  - `tests/vectors.test.ts`
- **Steps:**
  1. Author an ephemeral out-of-repo seeding/parity script (in OS temp directory, never inside this repo or PlankPlan Studio; delete when done) that bundles/runs PlankPlan Studio's read-only `src/lib/planner/linear.ts`, `sheet.ts`, and `combined.ts` (using `esbuild` from this repo's `node_modules`) on the 9 optimizer vector inputs (converted to PlankPlan Studio `Project` + `Material` in micrometers/cents) AND runs `@chefmooon/cutlist-core`'s `optimizeBoards`, `optimizeSheets`, and `optimizeProject` on the same flat inputs (with `unitsPerInch: 25400` for board-foot cases).
  2. Assert field-by-field parity between the original app outputs and `cutlist-core` outputs:
     - Board: same `stockId`, `stockCount`, `ownedUsed`, `cost` (`costCents`), `usedLength` (`usedUm`), `wasteLength` (`wasteUm`), `cuts` (`partId`, `length` == `lengthUm`), `totalCost` (`totalCostCents`), warning codes, and validity (`verification.valid === appResult.valid`).
     - Sheet: same `stockId`, `stockCount`, `ownedUsed`, `cost` (`costCents`), `usedArea` (`usedAreaUm2`), `wasteArea` (`wasteAreaUm2`), `layout`, `placements`, `cutTree` (`kerf` == `kerfUm`), `offcuts`, `totalCost` (`totalCostCents`), warning codes, and validity.
     - Project: same board plans, sheet plans, `totalCost` (`subtotalCents` with `taxRate: 0`), and validity.
  3. Write the 9 verified JSON vector files under `vectors/board/`, `vectors/sheet/`, and `vectors/project/`, each formatted as `{ "description": "...", "input": { ... }, "expected": { ... } }` (with 2-space indent and trailing newline). Delete the temporary seeding script.
  4. Write the 4 verification-failure JSON vector files under `vectors/verification-failure/` (`board-stock-limit-exceeded.json`, `board-cross-section-undersize.json`, `sheet-overlap-and-grain-lock.json`, `sheet-cost-mismatch.json`), each formatted as `{ "description": "...", "kind": "verify-board" | "verify-sheet", "input": { "problem": ..., "plans": ... }, "expected": { "valid": false, "errors": [...] } }`.
  5. Create `tests/vectors.test.ts` that discovers and reads every `.json` file under `vectors/board`, `vectors/sheet`, `vectors/project`, and `vectors/verification-failure`, executes the corresponding public export (`optimizeBoards`, `optimizeSheets`, `optimizeProject`, `verifyBoardPlan`, `verifySheetPlan`), asserts `expect(actual).toEqual(vector.expected)`, asserts non-empty count in each category, and asserts every optimizer result round-trips identically through `JSON.parse(JSON.stringify(actual))`.
- **Acceptance criteria:**
  - All 13 vector files exist under `vectors/` in the documented `{ description, input, expected }` schema (plus `kind` on `verification-failure` vectors).
  - All 9 optimizer vectors are verified against the original read-only PlankPlan Studio optimizers on the same inputs with zero behavioral divergence.
  - Zero files in the repo reference or import PlankPlan Studio; the temporary seeding script is removed.
  - `npx vitest run tests/vectors.test.ts` passes all 13 vector assertions.
- **Focused checks:**
  - `npx vitest run tests/vectors.test.ts`
- **parallel_safe:** no
- **effort:** medium
- **docs:** none

---

#### P6: Tag-triggered publish workflow, docs updates, and packaging verification

- **Goal:** Add the tag-triggered provenance publishing workflow, update `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, and `CHANGELOG.md` to reflect the extracted library (without claiming it is already published), and verify the full build, test suite, and `npm pack --dry-run`.
- **depends_on:** P5
- **Owned files:**
  - Create: `.github/workflows/publish.yml`
  - Modify: `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`
- **Steps:**
  1. Create `.github/workflows/publish.yml`:
     - Triggers on `push: tags: ['v*']`.
     - `permissions: { contents: read, id-token: write }`.
     - Runs on `ubuntu-latest` with `actions/checkout@v4` and `actions/setup-node@v4` (`node-version: 22`, `registry-url: 'https://registry.npmjs.org'`).
     - Steps: `npm ci`, `npm run typecheck`, `npm run build`, `npm test`, verify git tag matches `v<package.json version>`, `npm pack --dry-run`, `npm publish --provenance --access public` with `env: { NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }} }`.
  2. Update `README.md`:
     - Update Status to state that the library is extracted and ready for v0.1.0 release, still pre-publish (not yet on npm — do not claim published).
     - Add a concise, copy-pasteable TypeScript/ESM Usage example showing `optimizeBoards` (with `UM_PER_INCH` and embedded `result.verification`), `optimizeSheets`, `optimizeProject`, and `formatCutCsv`.
     - Populate `## Development` with exact commands: `npm install`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:watch`, `npm pack --dry-run` (noting Node 22+ for dev/build tooling and Node 20+ for library runtime).
  3. Update `AGENTS.md` `## Validation` section to link directly to `[README.md#development](README.md#development)` (linking, not copying commands, per `AGENTS.md` rules).
  4. Update `docs/ARCHITECTURE.md`:
     - Replace "Status: planned" with implemented pre-release status (`v0.1.0`, not yet published).
     - Update the Component table to include the implemented modules (`src/types.ts`, `src/units.ts`, `src/validate.ts`, `src/board.ts`, `src/sheet.ts`, `src/verify-board.ts`, `src/verify-sheet.ts`, `src/project.ts`, `src/output.ts`, `src/index.ts`, `vectors/`), noting the multi-material wrapper and strict verifier/optimizer module separation.
     - Replace resolved "Known gaps" with remaining pre-publish gaps (npm publication, optional PlankPlan Studio adoption).
  5. Update `CHANGELOG.md` under `## [Unreleased]` with the full 0.1.0 feature set (flat public types, `optimizeBoards`, `optimizeSheets`, `optimizeProject`, independent `verifyBoardPlan`/`verifySheetPlan` with embedded `verification`, `formatCutCsv`/`formatResultJson`, unit helpers, golden vectors, and publish workflow — keeping it under `[Unreleased]` until the owner tags and publishes `v0.1.0`).
- **Acceptance criteria:**
  - `.github/workflows/publish.yml` is valid YAML, triggers only on `v*` tags, runs typecheck, build, tests, tag-version match, `npm pack --dry-run`, and `npm publish --provenance --access public`.
  - `README.md` has a working example matching `src/index.ts` exports and lists the exact Development commands; `AGENTS.md` links to `README.md#development`.
  - `docs/ARCHITECTURE.md` and `CHANGELOG.md` accurately describe the implemented pre-publish state with zero claims that the package is already published and zero mentions of forbidden phrasing.
  - `npm pack --dry-run` lists ONLY `package.json`, `README.md`, `LICENSE`, `CHANGELOG.md`, and `dist/*` (`dist/index.js`, `dist/index.js.map`, `dist/index.d.ts`, and any `.d.ts.map` if generated) — NO `src/`, `tests/`, `vectors/`, `docs/`, or `.github/`.
- **Focused checks:**
  - `npm run typecheck`
  - `npm run build`
  - `npm test`
  - `npm pack --dry-run`
- **parallel_safe:** no
- **effort:** low
- **docs:** `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`

---

### Acceptance criteria (overall)

| Scope criterion | Verified by |
|---|---|
| Zero imports from PlankPlan Studio; build, typecheck, and tests pass | `rg "plankplan" src tests vectors package.json` returns 0 hits; `npm run typecheck && npm run build && npm test` pass |
| Narrow flat JSON types with integer measures, minor-unit prices, `unitsPerInch` for board-foot pricing, no app-only fields | `src/types.ts`, `tests/units.test.ts`, JSON round-trip assertions across `tests/*.test.ts` |
| Moved optimizer tests pass; golden vectors cover board, sheet, mixed project, and verification-failure, seeded from original app outputs | `npm test` (including `tests/board.test.ts`, `tests/board.performance.test.ts`, `tests/sheet.test.ts`, `tests/project.test.ts`, `tests/output.test.ts`, `tests/vectors.test.ts`) |
| Every optimizer result carries `verification`; corrupted plans fed to `verifyBoardPlan`/`verifySheetPlan` report invalid; verifiers stay independent of optimizers | `src/verify-board.ts` and `src/verify-sheet.ts` import no optimizer modules; `tests/board.test.ts`, `tests/sheet.test.ts`, `tests/vectors.test.ts` |
| `npm pack --dry-run` lists only intended files; README has example + Development commands; AGENTS.md links to it; CHANGELOG and ARCHITECTURE updated | `npm pack --dry-run` output inspection; P6 doc review |
| Tag-triggered publish workflow exists; nothing is committed, tagged, pushed, or published | `.github/workflows/publish.yml` present; `git log -n 1` still at initial commit; no tags created |

### Checks (overall)

Run at the repository root:

```sh
npm run typecheck
npm run build
npm test
npm pack --dry-run
```

Runtime smoke check against the built ESM bundle:

```sh
node --input-type=module -e "import * as core from './dist/index.js'; console.log(Object.keys(core).sort());"
```

All commands above can be run locally on Node 22.23.1 / npm 10.9.8 (verified available in this workspace). The GitHub Actions publish workflow itself cannot be executed locally until the owner creates a GitHub remote and pushes a tag.

### Manual checks (owner)

These actions require owner credentials/authority and are never part of automated phase acceptance:

1. **Confirm npm scope ownership and 2FA:**
   - Sign in to npm (`npm whoami`) and verify ownership of the `@chefmooon` scope (`@chefmooon/cutlist-core` returned 404 on 2026-12-09).
   - Confirm 2FA is enabled on the npm account (required for publishing with provenance/granular tokens).
2. **Create GitHub remote and set `repository` in `package.json`:**
   - Create the GitHub repository (e.g., `https://github.com/chefmooon/cutlist-core`) and add it as `origin`:
     ```sh
     git remote add origin https://github.com/<owner>/<repo>.git
     ```
   - Add `"repository": { "type": "git", "url": "git+https://github.com/<owner>/<repo>.git" }` to `package.json` — **required** for `npm publish --provenance` attestation to pass.
3. **Configure npm publishing credentials in GitHub:**
   - Option A (token): Create an npm Granular Access Token with publish permission for `@chefmooon/cutlist-core` (bypass 2FA for automation) and add it as GitHub repository secret `NPM_TOKEN`.
   - Option B (secretless Trusted Publishing): Configure `@chefmooon/cutlist-core` on npmjs.com as a Trusted Publisher pointing to this GitHub repository and workflow `publish.yml`, upgrade npm in `publish.yml` (`npm install -g npm@latest` for npm 11.5+ OIDC support), and omit `NODE_AUTH_TOKEN`.
4. **Commit, stamp changelog, tag, and publish `v0.1.0`:**
   - Review changes, move `CHANGELOG.md`'s `[Unreleased]` entries to `## [0.1.0] - YYYY-MM-DD`, update `README.md` status from pre-publish to published, commit, and push `main`.
   - Create and push the release tag:
     ```sh
     git tag v0.1.0
     git push origin main v0.1.0
     ```
   - Verify the GitHub Actions `publish` workflow completes green and `npm view @chefmooon/cutlist-core` shows `0.1.0` with provenance.

### Risks and open questions

- **Risks:**
  1. **`docs/ARCHITECTURE.md` scope gap:** The existing `docs/ARCHITECTURE.md` lists 6 planned components (Core types, Linear optimizer, Sheet optimizer, Verifier, CSV/JSON output, Golden vectors) and does not yet mention the multi-material wrapper (`optimizeProject`), minimal input validation (`validate.ts`), or unit conversion helpers (`units.ts`). Resolved by updating `docs/ARCHITECTURE.md` in P6.
  2. **TypeScript 6 + `tsup@9` `.d.ts` bundling:** PlankPlan Studio uses `typescript@~6.0.2` and `tsup@9.0.0` declares `peerDependencies.typescript: '>=4.5.0'`, but `tsup`'s Rollup-based `.d.ts` pass should be verified explicitly during P4 (`npm run build` + inspecting `dist/index.d.ts`). If `tsup`'s `.d.ts` bundler hits a TypeScript 6 incompatibility, emit declarations via `tsc --emitDeclarationOnly` with a `tsconfig.build.json` alongside `tsup --no-dts` as the fallback (record if used).
  3. **Node 22 dev/CI vs Node 20 runtime:** `tsup@9.0.0` (`^22.18.0 || ^24.11.0 || >=26.0.0`) and `vitest@5.1.2` (`^22.12.0 || ^24.0.0 || >=26.0.0`) require Node 22+ to build and test, while the emitted `dist/index.js` targets `node20` with zero dependencies. Document clearly in `README.md` Development section.
  4. **Per-material independent stock in `optimizeProject`:** Unlike PlankPlan Studio's `combined.ts` (which shared stock across synthetic `stock:<id>` groups created by `preparePlanningProject`), each material in `ProjectProblem` owns its own stock pool. If PlankPlan Studio's future adapter needs cross-material stock sharing or per-part stock pinning, revisit before 1.0 per `STRATEGY.md`'s change trigger.
  5. **Provenance requires matching `package.json` `repository.url`:** Because no git remote exists yet, `package.json` omits `repository` until the owner sets up the GitHub remote (documented in Manual Checks step 2).
  6. **Latent `sheet.ts` multi-sheet `packStrips` bug:** The original app's `sheet.ts` lines 238-241 removed placed parts using a `Set` of `partId`s capped by total `placements.length`, which could remove wrong part copies on multi-sheet strip layouts. P3 fixes this using per-`partId` counts; P5 parity checks confirm zero divergence on all valid app outputs.
- **Open questions (non-blocking):**
  - Confirm `@chefmooon` npm scope ownership before publish day (Manual Checks step 1).
  - Confirm GitHub repository URL and choice between `NPM_TOKEN` secret vs OIDC Trusted Publishing before tagging `v0.1.0` (Manual Checks steps 2-3).

### Out of scope / do not touch

- Do NOT edit, create, or delete any file in the PlankPlan Studio source repository (strictly read-only source).
- Do NOT implement an SVG renderer, CLI, MCP server, hosted endpoint, or ports to other languages.
- Do NOT add PlankPlan Studio adoption code or app-shaped helpers (`preparePlanningProject`, `cutlists`, `planningGroups`, `taxRate`, `currency`, `previewView`, `editorOrder`, `design`, `lumberPreset`, `Dimension`/`Money` wrappers).
- Do NOT run `git commit`, `git tag`, `git push`, or `npm publish` without the owner's explicit instruction.
- Do NOT modify `VISION.md`, `STRATEGY.md`, `LICENSE`, `SECURITY.md`, or `CONTRIBUTING.md`.

## Run log

### 1. Planned (2026-12-09)
- Planner: gemini-4-neon, high effort, as an Orca worker; no scouts.
- plan_time: n/a; plan_usage: n/a (not measured).

### 2. Implementer started, Stage A (2026-12-09)
- Stage A covers P1-P3 only, on codex gpt-6.1-terra medium (dispatch ctx_e5a13f0c5dfd). P4-P6 are Stage B, built later by a different harness. No review, no commit.

### 3. Stage A implementer report and verification (2026-12-09)
- STATUS done: P1, P2, P3 built via luna subagents (medium). Stage A covered P1-P3 on codex terra medium; P4-P6 are Stage B (not started, no stubs). Review and commit skipped by owner decision.
- Files: package.json, package-lock.json, tsconfig.json, tsup.config.ts, vitest.config.ts, src/{types,units,validate,board,verify-board,sheet,verify-sheet}.ts, tests/{units,board,board.performance,sheet}.test.ts, tests/helpers/{board,sheet}-baselines.ts.
- Deviation: review fix made the sheet verifier reject cuts whose kerf exceeds the region and handle malformed plans without throwing, with regression tests.
- Coordinator verification: `npm run typecheck` pass; `npx vitest run --maxWorkers=2` 4 files, 33 tests pass; verifiers import only types, units and validate. Build and lint not run (build is P4; no lint script).
- Open: manual owner checks pending; models reported as requested, runtime identity unverified by the worker.
- cost: stage=implement harness=codex model=gpt-6.1-terra/medium time=n/a usage=n/a

### 4. Implementer started, Stage B (2026-12-09)
- Stage B covers P4-P6 on antigravity gemini-4-neon medium (owner choice), on top of the uncommitted Stage A code. Pre-start usage: antigravity Gemini 47% weekly. Review and final commit skipped by owner decision.

### 5. Stage B implementer report and verification (2026-12-09)
- STATUS done, DELEGATION delegated: P4 and P5 (Model inherit) and P6 (Model flash) via subagents; orchestrator gemini-4-neon medium.
- Files: src/{project,output,index}.ts, tests/{project,output,vectors}.test.ts, 13 golden vectors under vectors/, .github/workflows/publish.yml, README.md, AGENTS.md, docs/ARCHITECTURE.md, CHANGELOG.md.
- Deviation (coordinator-approved): src/board.ts no-stock and oversize paths now emit invalid-plan warnings for verification errors (parity with the P2 spec and the app); regression test added in tests/board.test.ts.
- Coordinator verification: `npm run typecheck` pass; `npx vitest run --maxWorkers=2` 7 files, 61 tests pass; `npm run build` pass; `npm pack --dry-run` lists 7 files: CHANGELOG.md, LICENSE, README.md, dist/index.d.ts, dist/index.js, dist/index.js.map, package.json (no src, tests or vectors). No lint script.
- Open: manual owner checks pending (npm scope and 2FA, GitHub remote and repository field, NPM_TOKEN or OIDC, commit, CHANGELOG stamp, tag v0.1.0, publish). Review and final commit skipped by owner decision; status stays IMPLEMENTING.
- cost: stage=implement harness=antigravity model=gemini-4-neon/medium time=n/a usage=n/a

### 6. Review and fixes (2026-12-09)
- Read-only review on claude sonnet medium: verdict fixes-needed (F1-F6: sheet verifier strip-cut check, sheet price 0 handling, never-throw gaps, partId undefined in warnings, missing vectors and parity evidence, local paths and repository field).
- Fixes by antigravity gemini-4-neon medium: all six addressed; repository field deferred to docs/RELEASING.md until a remote exists. Parity run against the app source: all vectors match except the multi-sheet strips case, allowed by Design Decision 11.
- Coordinator verification: typecheck pass; vitest 7 files, 66 tests pass; build pass; npm pack lists 7 files.

### 7. Completed (2026-12-09)
- Plan implemented and committed with its implementation in one commit. Not tagged, pushed or published.

<!-- run-log-end -->
