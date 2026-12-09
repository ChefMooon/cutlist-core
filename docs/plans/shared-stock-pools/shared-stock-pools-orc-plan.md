---
name: shared-stock-pools
type: orc-plan
status: COMPLETED
source_brainstorm: none
planner: sonnet/medium
implementer: codex gpt-6.1-terra medium
dispatch: ctx_18fcfe20f85d
created: 2026-12-09
phases: 5/5
size: L
files: 25
plan_time: 3m22s
plan_usage: n/a
---

# Plan: shared-stock-pools

## Plan (approved)

### Scope (from the approved Brainstorm Scope)
`optimizeProject` lets several materials draw on one shared stock quantity; project-level verification catches an overdraw even when each material alone is valid. Aligned, not in current strategy (note only); no vision conflict. Rests on "A plan is only returned with its verification" and "The core is plain data in, plain data out".

In scope: optional project-level `stockPools`; a stock entry references a pool by `poolId`; validation that never throws (duplicate pool id, unknown pool id, kind mismatch, pooled entry that sets its own owned/limit); allocation in input array order against the pool remainder; `ProjectResult.pools` report; project verifier that re-sums pool use from the material plans; 7 new stable codes (input family `duplicate-pool`, `unknown-pool`, `pool-kind-mismatch`, `pool-stock-conflict`; verification family `pool-owned-exceeded`, `pool-limit-exceeded`, `pool-total-mismatch`) in docs/CODES.md and the drift test; new golden vectors, existing vectors byte-identical with no pools.

Out of scope: any change to a consuming app, priority fields, library-chosen order, implicit sharing by matching ids, CutRow changes, publishing, hosted service, MCP server, CLI, price lookups. Public text stays neutral and project-only.

Owner decisions at approval: (1) a second stock entry of the same material referencing the same pool reports `pool-stock-conflict` (no fifth code); (2) `verifyProjectPools` is a new public export.

### Overview

| id | goal | files | steps | parallel_safe | effort | size |
|---|---|---|---|---|---|---|
| P1 | Types, input validation, 4 input codes, docs for them | 5 | 7 | no | medium | M |
| P2 | Allocation loop in `optimizeProject` and the `pools` report | 4 | 6 | no | medium | M |
| P3 | Pool verifier, 3 codes, wiring, public export | 8 | 8 | no | medium | L |
| P4 | Golden vectors, vector-test support, pinned-first scenario test | 11 | 7 | yes (with P5) | medium | L |
| P5 | Docs: ARCHITECTURE, CHANGELOG, README | 3 | 4 | yes (with P4) | low | S |

Size L · 5 phases · 25 files · 2 parallel_safe · longest chain P1 → P2 → P3 → P4 · risk medium (the verifier and allocator must stay independent; the new public export is a promise; a consuming app's strict "own counts" shape needs adapter care)

Files: src (5): `types.ts`, `validate.ts`, `project.ts`, `index.ts`, new `verify-pools.ts`. Docs (4): `CODES.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `README.md`. Tests (7): edited `codes.test.ts`, `project.test.ts`, `vectors.test.ts`; new `tests/pools-validation.test.ts`, `pools-allocation.test.ts`, `pools-verify.test.ts`, `pools-pinned-first.test.ts`. Vectors (9 new): six project, three verification-failure.

### Grounding: confirmed semantics in the code
- `quantityLimit` caps purchased boards or sheets only; it does not count owned stock.
- `src/board.ts` (`planForOrder`): `available = ownedQuantity + (price defined ? quantityLimit ?? unlimited : 0)`. Stock with no positive price gets zero purchases. Each bin is its own plan with `stockCount: 1`; the first `ownedQuantity` bins get `ownedUsed: 1` and cost 0.
- `src/sheet.ts`: owned sheets are used first (marginal cost 0); `owned + bought < ownedQuantity + (price ? quantityLimit ?? unlimited : 0)`; each plan has `stockCount: 1`.
- `verify-board.ts` / `verify-sheet.ts`: `stockCount === 1` (else `invalid-stock-count`), `ownedUsed` 0 or 1, `purchased = stockCount - ownedUsed`, summed owned at most `ownedQuantity ?? 0` (`owned-stock-exceeded`), summed purchased at most `quantityLimit` when defined (`stock-limit-exceeded`).
- `src/validate.ts` runs checks through `runValidation`; every error is `invalid-input`, each check stops at its first throw. Invalid project input returns `materials: []`, `invalid-input` warnings and the errors in `verification`.
- `tests/vectors.test.ts` loads `vectors/{board,sheet,project,verification-failure}/*.json` and compares with `toEqual`.
- `tests/codes.test.ts` scans `src/*.ts` (except `types.ts`) for `code: '<x>'` and `error('<x>'` and compares with the CODES.md tables and the `PLAN_WARNING_CODES` / `VERIFICATION_ERROR_CODES` catalogs.
- `tests/project.test.ts` asserts the exact list of runtime exports from `src/index.ts`.

### Design decisions
1. **Pool kind lives on the pool** (`kind: 'board' | 'sheet'`), not inferred: a kind must exist before any user does, `pool-kind-mismatch` names the offending material, and a pool with no users still has a defined kind.
2. **New input fields** (all optional): `ProjectProblem.stockPools?: ProjectStockPool[]`; `ProjectStockPool = { id: string; kind: 'board' | 'sheet'; ownedQuantity?: number; quantityLimit?: number }`; `BoardStock.poolId?: string`; `SheetStock.poolId?: string`. `ownedQuantity` defaults to 0; absent `quantityLimit` means unlimited purchases; counts are safe integers >= 0.
3. **New result fields:** `ProjectResult.pools?: ProjectPoolResult[]`; `ProjectPoolResult = { id; kind; ownedUsed; purchased; materials: ProjectPoolMaterialUse[] }`; `ProjectPoolMaterialUse = { materialId; ownedUsed; purchased }`. `pools` is present only when `input.stockPools !== undefined`, then one entry per input pool in input order; omitted when no pools (existing vectors stay byte-identical) and on the invalid-input early return. `materials` lists every referencing material in array order, including zero-use rows.
4. **A pool with no users is valid** (zeros, empty `materials`); callers may generate pools from inventory.
5. **Allocation:** one running remainder per pool. For each material in array order, copy pooled stock entries, strip `poolId`, set `ownedQuantity = remainingOwned` and `quantityLimit = remainingLimit` (omit `quantityLimit` for an unlimited pool), optimize with the existing `optimizeBoards` / `optimizeSheets`, then sum the material's plans (`ownedUsed`; `stockCount - ownedUsed` as purchased) and subtract from the remainder, clamped at 0. No tie-breaking, no priorities. Per-material results are exactly what the optimizer returns for the adjusted problem. Never mutate caller input.
6. **At most one stock entry per pool per material.** Two entries would each see the full remainder and could overdraw within one material. A second entry referencing the same pool in the same material reports `pool-stock-conflict`, defined as a pooled entry that conflicts with its pool: it sets its own counts, or shares the pool with another entry of the same material.
7. **A pooled entry must not set `ownedQuantity` or `quantityLimit` at all** (`!== undefined`, even 0).
8. **Standalone optimizers and verifiers** (`optimizeBoards`, `optimizeSheets`, `verifyBoardPlan`, `verifySheetPlan`) only validate `poolId` as a non-empty string and otherwise ignore it; document this.
9. **Input errors:** the four new input codes are added to `VERIFICATION_ERROR_CODES` (they land in `verification.errors`); matching warnings stay `invalid-input`; the warning catalog is unchanged. Structural problems with pool fields stay `invalid-input`. Pool semantic checks run only if `stockPools` is structurally valid, collect all errors in order (duplicates by pool index, then per material and stock index), and look up the first pool when ids are duplicated. Messages are neutral, no trailing period, e.g. `Duplicate pool: <id>`, `Unknown pool: <poolId>`, `Pool kind mismatch: <poolId>`, `Pool stock conflict: <poolId>`; include the material id where useful.
10. **Public verifier** `verifyProjectPools(problem: ProjectProblem, result: ProjectResult): VerificationResult` in `src/verify-pools.ts`. It does not import `project.ts`, `board.ts` or `sheet.ts`. It reuses `validateProjectProblem` and returns those errors first for an invalid problem; never throws. It sums per pool `ownedUsed` and `stockCount - ownedUsed` over the plans of every pooled stock entry (mapped by `stockId` per material). `pool-owned-exceeded`: owned use above `ownedQuantity ?? 0`. `pool-limit-exceeded`: purchases above a defined limit. `pool-total-mismatch`: supplied `result.pools` differs from the recomputed value in totals, breakdown or order, or `pools` is missing when pools are declared or present when none are. `optimizeProject` calls it; errors are appended to `verification.errors`, make `valid` false and add `invalid-plan` warnings, mirroring board and sheet behavior. A non-safe-integer plan count counts as 0 (material verifiers flag it).
11. **Pinned-first is the caller's job;** the library honors array order. The test helper stable-sorts materials whose id carries a pinned marker.
12. **Exports:** runtime `verifyProjectPools`; types `ProjectStockPool`, `ProjectPoolResult`, `ProjectPoolMaterialUse`.
13. `output.ts` and `CutRow` are unchanged.

### Parity table (reference reservation loop vs array order plus pools)
Reference: `combined.ts` lines 11-33, branch `dev`, read-only.

| Reference behavior | How pools plus array order reproduce it | Gap |
|---|---|---|
| Sorts materials with `stock:` ids first, stably | Caller orders the input array identically | None; the sort stays in the adapter |
| Counts keyed by stock id across materials | One pool per shared stock id; each referencing entry gets `poolId`, counts move to the pool | Adapter must remove `ownedQuantity` and `quantityLimit` from pooled entries (decision 7) |
| Owned remainder `max(0, owned - consumed.owned)` | Same, clamped | None |
| Limit remainder `max(0, limit - consumed.purchased)` only when a limit exists | Same; absent pool limit stays unlimited and the entry omits `quantityLimit` | None |
| Consumed = `plan.ownedUsed` and `stockCount - ownedUsed`, re-summed from plans | Library sums the material's plans the same way; `stockCount` is always 1 | None |
| Materials with no parts still run as an empty subset | Zero use | None |
| Generic stocks (`generic:*`) never shared | Not pooled | Adapter concern |
| Same stock object reused across materials | Each material has its own entry geometry and price; only counts are pooled | Library is a superset |
| Per-material validity flags | Per-material `verification` unchanged; project verification adds pool checks | None |

Parity finding (tests): the reservation loop has no direct test in the reference. `combined.test.ts` has two tests, neither with shared stock; `exports.test.ts` has a pinned linear parts test about exports; two component tests call the mixed-project function and were not read, so any reservation coverage there is unverified. Parity is proven by a new in-repo test with an embedded oracle copy of the loop (P4). Semantics match: the library's limit counts purchased stock only and uses owned first, equal to the reference's `quantityLimit - purchased` subtraction.

### Phases

#### P1: Types, validation, input codes
- depends_on: none
- files: `src/types.ts`, `src/validate.ts`, `docs/CODES.md`, `tests/pools-validation.test.ts` (new), `tests/codes.test.ts` (check only; edit if the drift test needs it)
- steps:
  1. In `types.ts` add `poolId?` to `BoardStock` and `SheetStock`, the `ProjectStockPool` type and `stockPools?` on `ProjectProblem`.
  2. Append `duplicate-pool`, `unknown-pool`, `pool-kind-mismatch`, `pool-stock-conflict` to `VERIFICATION_ERROR_CODES`.
  3. In `validate.ts` add a non-empty-string check for `poolId` to `validateBoard` and `validateSheet`.
  4. In `validateProjectProblem` add a structural check of `stockPools`: array, plain objects, id, kind, optional count fields.
  5. Add the pool-reference pass (decision 9); read `material.problem.stock` defensively, skipping non-arrays and non-records.
  6. Emit each code with a literal `code: '...'` so the drift test sees it; return the pass's errors directly rather than through the `invalid-input`-only `runValidation`.
  7. Add four rows to the CODES.md `VerificationErrorCode` table (emitted by project validation) with a note on the `pool-stock-conflict` definition. Write `tests/pools-validation.test.ts`: one case per code, unused-pool-is-valid, no-throw on malformed input, multiple-error ordering.
- acceptance: every input code appears in `verification.errors` with its own code; warnings stay `invalid-input`; no-pool inputs behave as before.
- checks: `npx vitest run tests/pools-validation.test.ts tests/codes.test.ts`; `npm run typecheck`.
- parallel_safe: no · effort: medium · docs: CODES.md rows for the four codes.
- Note: after P1 pools validate but do not allocate; not releasable alone.

#### P2: Allocation and `pools` reporting
- depends_on: P1
- files: `src/project.ts`, `src/types.ts`, `src/index.ts`, `tests/pools-allocation.test.ts` (new)
- ripple tests: `tests/project.test.ts`, `tests/vectors.test.ts` (must stay green unchanged).
- steps:
  1. Add `ProjectPoolResult`, `ProjectPoolMaterialUse` and `pools?` on `ProjectResult`.
  2. Export the new types from `index.ts`.
  3. In `optimizeProject` build the running remainder map from `stockPools`.
  4. For each material in order build the adjusted stock copy (decision 5); do not mutate caller input.
  5. After each material subtract its summed use and record per-material rows.
  6. Add `pools` only when `stockPools` is defined. Tests: two materials share a pool and never exceed owned or limit; unlimited pool; exhausted pool giving a capacity warning and an invalid project; board and sheet sharing one pool rejected by P1; byte-identical output for no-pool problems; input not mutated.
- acceptance: pool use never exceeds owned or limit; the report equals the sum of the material plans; no-pool results deep-equal to before.
- checks: `npx vitest run tests/pools-allocation.test.ts tests/project.test.ts tests/vectors.test.ts`.
- parallel_safe: no · effort: medium · docs: none (P5).

#### P3: Project pool verifier
- depends_on: P2
- files: `src/verify-pools.ts` (new), `src/types.ts`, `src/index.ts`, `src/project.ts`, `docs/CODES.md`, `tests/codes.test.ts`, `tests/project.test.ts`, `tests/pools-verify.test.ts` (new)
- steps:
  1. Append `pool-owned-exceeded`, `pool-limit-exceeded`, `pool-total-mismatch` to `VERIFICATION_ERROR_CODES`.
  2. Implement `verifyProjectPools` (decision 10) with no imports from the optimizers or `project.ts`.
  3. Export it and wire it into `optimizeProject`.
  4. Add three CODES.md rows (emitted by the project verifier).
  5. Add `verify-pools.ts` to the neutrality list in `codes.test.ts`.
  6. Add `'verifyProjectPools'` to the exact export-list assertion in `project.test.ts`, alphabetical.
  7. Write `tests/pools-verify.test.ts`: hand-built overdraw of the limit; overdraw of owned stock; tampered `pools` totals; missing report; a valid result giving `{ valid: true, errors: [] }`; assert the project fails while each material alone is valid.
  8. Confirm `verifyProjectPools` returns the P1 input errors for an invalid problem and never throws.
- acceptance: a hand-built overdrawing plan fails project verification with a pool code; the drift test passes with the 7 new codes; the API surface test passes.
- checks: `npx vitest run tests/pools-verify.test.ts tests/codes.test.ts tests/project.test.ts`; `npm run typecheck`.
- parallel_safe: no · effort: medium · docs: CODES.md rows for the three codes.

#### P4: Golden vectors and the pinned-first scenario
- depends_on: P3
- files: `tests/vectors.test.ts`, `tests/pools-pinned-first.test.ts` (new); project vectors `vectors/project/shared-pool.json`, `pool-duplicate.json`, `pool-unknown.json`, `pool-kind-mismatch.json`, `pool-stock-conflict.json`, `pool-capacity-exhausted.json`; verification-failure vectors `vectors/verification-failure/pool-owned-exceeded.json`, `pool-limit-exceeded.json`, `pool-total-mismatch.json`
- steps:
  1. In `vectors.test.ts` add a `kind: 'verify-project-pools'` member to `VerificationFailureVector` and the matching branch calling `verifyProjectPools`.
  2. Generate each new vector's expected output by running the library, then review by hand. Do not change existing vector files.
  3. Input-error vectors expect `materials: []`, `totalCost: 0`, `invalid-input` warnings and the specific code in `verification.errors`.
  4. Pinned-first test, neutral names, plain integers: board pool of length-1000 stock priced 100, `ownedQuantity 1`, `quantityLimit 2`; material "pinned-a" has one 900 part, "general-b" has two 900 parts; kerf and trim 0 so each piece takes one board.
  5. Helper that stable-sorts materials by a pinned marker on the id.
  6. Embedded oracle (a copy of the reservation loop: per material subtract consumed counts and call `optimizeBoards` directly); assert `optimizeProject` with pools gives deep-equal per-material results.
  7. Expected, to verify by running: pinned first, `pinned-a` takes the owned board at cost 0, `general-b` buys 2, total cost 200, pool report owned 1 purchased 2; with the order reversed, `general-b` costs 100 and `pinned-a` costs 100; the costs differ between orders, showing order matters.
- acceptance: every new vector passes; `git diff -- vectors` shows only added files; the oracle test passes in both orders.
- checks: `npx vitest run tests/vectors.test.ts tests/pools-pinned-first.test.ts`; `git status --short vectors`.
- parallel_safe: yes with P5 · effort: medium · docs: none.

#### P5: Documentation
- depends_on: P3 (decisions only; runs in parallel with P4)
- files: `CHANGELOG.md`, `docs/ARCHITECTURE.md`, `README.md`
- steps:
  1. CHANGELOG `[Unreleased]` / `Added`: optional `stockPools` on `ProjectProblem`, `poolId` on stock entries, `ProjectResult.pools`, `verifyProjectPools`, the 7 new codes. Note under `Changed` that pooled stock draws on the pool remainder in array order.
  2. ARCHITECTURE.md: change the Multi-material wrapper row (replace "invent cross-material stock sharing" with pool allocation in array order), add a Pool verifier component row for `verify-pools.ts`, add a pool-aware allocation and verification step to "Key flow", and adjust "Must not" to say no implicit sharing by matching ids.
  3. README Design rules: a short bullet on explicit stock pools; optionally a small `stockPools` snippet in the usage example. Neutral wording.
  4. Do not mention any consuming app by name in these files.
- acceptance: docs describe only implemented behavior and stay within the "do not claim until implemented" rule once earlier phases are done.
- checks: none beyond reading for stale statements.
- parallel_safe: yes with P4 · effort: low · docs: this phase is the docs.

### Acceptance criteria (overall)
- Two materials sharing a pool never exceed the owned count or the purchase limit.
- A hand-built overdrawing project result fails `verifyProjectPools` with `pool-limit-exceeded` or `pool-owned-exceeded`.
- A tampered `pools` report fails with `pool-total-mismatch`.
- Existing vectors and no-pool results are byte-identical (`pools` omitted).
- Each input error yields its specific code and nothing throws.
- The drift test passes with the 7 new codes and CODES.md is updated.
- The pinned-first scenario matches the embedded oracle in both orders.

### Checks (overall, from README#development)
1. `npm install` (only if dependencies changed; none expected)
2. `npm run typecheck`
3. `npm run build`
4. `npm test`
5. `npm pack --dry-run`

### Manual checks (owner)
Both earlier open points (duplicate same-pool entries covered by `pool-stock-conflict`; the new public export `verifyProjectPools`) were accepted at approval. Naming (`stockPools`, `poolId`, result type names) is open until review of the first implementation.

### Risks and open questions
- Parity: no direct app test for reservation; mitigated by the embedded oracle test.
- Parity: the app always sets `ownedQuantity` on stock, but `pool-stock-conflict` rejects any own count on a pooled entry, even 0. A later adapter must move the counts to the pool.
- Limit semantics confirmed in code (purchased only, matches the reference). For unpriced stock the library allows 0 purchases regardless of the limit; the reference's own linear and sheet internals were not verified.
- Per-material verification runs against the remainder, not the original pool; only the project verifier proves pool totals, so it must run on every `optimizeProject` result.
- Allocator and verifier both sum plan use; intentional, to keep the verifier independent; note it in comments.
- `poolId` is ignored outside `optimizeProject` (decision 8).
- Field and type names are not final until the owner agrees.
- No `docs/decisions/` directory, so no ADR candidates.

### Out of scope / do not touch
- Any change to a consuming app, priority fields, library-chosen order, implicit sharing by matching ids, `CutRow` and `output.ts`, publishing, tagging or pushing, hosted service, MCP server, CLI, price lookups.
- Existing files under `vectors/`; `board.ts`, `sheet.ts` and the two single-material verifiers need no edits.
- Do not name any consuming application in repo files.

## Run log

### 1. Planned (2026-12-09)
- Planner: sonnet (Claude, native subagent), effort medium
- plan_time: 3m22s
- plan_usage: n/a (usage probe not run)
- Scouts: none

### 2. Implementer started (2026-12-09)
- Harness codex, model gpt-6.1-terra, effort medium (from instruction), dispatch ctx_18fcfe20f85d
- Pre-start usage: codex session 23%, weekly 82%

### 3. Implementer report (2026-12-09)
- STATUS done; PHASES P1-P5 via luna subagents (medium; P5 low); models/effort unverified at runtime per worker
- FILES: 11 modified, new src/verify-pools.ts, 4 pools tests, 9 vectors
- CHECKS: focused vitest, typecheck, build, npm test (12 files, 114 tests), npm pack --dry-run, git diff --check all pass; no lint script
- DEVIATIONS: review fixes inside phases; tests/project.test.ts export assertion updated as planned
- OPEN: owner review of stockPools / poolId / result type naming
- cost: stage=implement harness=codex model=gpt-6.1-terra/medium time=n/a usage=n/a

### 4. Review round 1 (2026-12-09)
- Reviewer antigravity gemini-4-neon medium, dispatch ctx_ed71774ae960; verdict fixes-needed; checks pass (typecheck, build, 114 tests, pack); vision, boundaries, docs ok
- F1 major pinned-first test never runs reversed order; F2 major no-pool test hits unknown-pool early return; F3 minor verify-pools purchased not clamped; F4 minor verify-pools stockIds not type-checked; F5 minor sheet-pool paths untested
- Dropped: none. Awaiting owner choice before any fix is sent.
- cost: stage=review harness=antigravity model=gemini-4-neon/medium time=n/a usage=n/a

### 5. Fix decision pending (2026-12-09)
- Coordinator did not answer the findings question; run mail said to decide myself, but the task forbids fixes without an answer. No fixes sent; F1-F5 left for the owner. Status stays IN_REVIEW.

### 6. Fixes sent (2026-12-09)
- Owner chose all of F1-F5; sent to implementer ctx_18fcfe20f85d

### 7. Fixes result (2026-12-09)
- Implementer dispatch ctx_c53a573a0422 STATUS done; F1-F5 fixed via one luna_fix_1 (medium, runtime model unverified); focused 25 pass, typecheck pass, npm test 117 pass, git diff --check pass; no lint script
- Deviations: F2 and F4 assertions strengthened; no scope change. Open: owner review of public pool naming
- cost: stage=fixes harness=codex model=gpt-6.1-terra/medium time=n/a usage=n/a

### 8. Review round 2 (2026-12-09)
- Reviewer antigravity gemini-4-neon medium, dispatch ctx_253768081142; verdict fixes-needed (1 minor); typecheck, build, 117 tests pass; vectors untouched; diff in scope; npm pack not rerun
- F1, F2, F3, F5 fixed; F4 code fixed but its test is weak
- R2-1 minor tests/pools-verify.test.ts:104-117: F4 test uses stock id "stock" and plan stockId undefined, so it passes without the filter; fix = set stock[0].id to undefined or empty string (cast) so it fails without the filter
- No fix sent; awaiting owner decision. Status stays IN_REVIEW.
- cost: stage=review harness=antigravity model=gemini-4-neon/medium time=n/a usage=n/a

### 9. Fix R2-1 sent (2026-12-09)
- Owner approved completing F4 with a test that fails without the filter; sent to implementer (follow-up of ctx_c53a573a0422)

### 10. R2-1 result (2026-12-09)
- Implementer dispatch ctx_bc0782c821b5 STATUS done; only tests/pools-verify.test.ts changed (invalid stock id fixture)
- Negative control: with both guards removed the focused test failed with pool-limit-exceeded and pool-total-mismatch; passes after restore; I confirmed src/verify-pools.ts SHA-1 equals its pre-round value
- Checks: typecheck, npm test (12 files, 117 tests), build, npm pack --dry-run all pass; no deviations
- Not re-reviewed (owner asked only for this completion). Open: owner review of public pool naming; commit card
- cost: stage=fixes harness=codex model=gpt-6.1-terra/medium time=n/a usage=n/a

### Completed (2026-12-09)

- Review fixes F1-F5 and the F4 test strengthening applied; coordinator and independent checks: typecheck pass; vitest 12 files, 117 tests pass; build pass; npm pack lists 7 files. Committed on main with the implementation. Not pushed.

<!-- run-log-end -->
