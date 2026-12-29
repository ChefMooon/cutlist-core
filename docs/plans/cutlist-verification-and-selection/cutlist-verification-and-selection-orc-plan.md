---
name: cutlist-verification-and-selection
type: orc-plan
status: COMPLETED
source_brainstorm: docs/plans/cutlist-verification-and-selection/cutlist-verification-and-selection-orc-brainstorm.md
planner: antigravity:claude-sonnet-5-5-medium/medium
implementer: codex gpt-6.1-terra/medium
dispatch: ctx_9def36a04da5
created: 2026-12-12
phases: 2/2
size: M
files: 9
plan_time: pending
plan_usage: pending
review: fixed
reviewer: antigravity/gemini-4-hydrogen
review_rounds: 2
findings: 2
fixed: 2
dropped: 0
fix_cats: {test: 2}
fix_roots: {}
---

# Plan: cutlist-verification-and-selection

## Plan (approved)

**Summary.** Two independent fixes. F3: `verifyProjectPools` rejects a result list that holds two entries for one material before it counts pooled use. F6: the board optimizer ranks candidates that fit a part's cross-section by known stock dimensions ahead of candidates that rely on stock with no section dimensions, on otherwise equal candidates (same unplaced count and cost), so renaming a stock no longer changes whether a plan verifies.

**Alignment.** Aligned and in strategy (VISION: "A plan is only returned with its verification"). `docs/ARCHITECTURE.md`, `CHANGELOG.md` and `docs/CODES.md` exist; `docs/decisions/` does not (no ADR phases).

**Dependency.** `cutlist-numeric-integrity` (draft plan `docs/plans/cutlist-numeric-integrity/cutlist-numeric-integrity-orc-plan.md`) must be implemented first. Its P1 creates `src/exact.ts` and `boardFootPriceExact` (used by `priceOf` in `src/board.ts` via `boardFootPrice`); its P3 edits `src/board.ts` (totals), `src/verify-pools.ts` and `src/project.ts` (sums via `safeSum`), and its P4 edits `CHANGELOG.md` and `docs/CODES.md`. This plan touches different regions of the same files, so it must be applied on top of that work: re-read each file before editing and do not revert or reflow its changes. The line numbers below are from commit `97ad164` and will have shifted; locate code by the function names given.

### Overview

| id | goal | files | steps | parallel_safe | effort | size |
|---|---|---|---|---|---|---|
| P1 | Reject duplicate material results before pool counting (F3) | 4 | 4 | no | low | M |
| P2 | Rank known cross-section fits ahead of unknown fits, including replacements (F6) | 5 | 6 | no | heavy (shared ranking and tie paths of the board optimizer; benchmarks and baselines may move) | M |

Size M · 2 phases · 9 files · 0 parallel_safe · longest chain P1 → P2 · risk medium (P2 changes candidate ranking used by every board problem with part cross-sections; no-section problems must be byte-identical).

### Design decisions

1. **F3 uses an existing code, no new `VerificationCode`.** A duplicated result is reported as `pool-total-mismatch` ("Duplicate material result: <material id>"). Reason: the report no longer matches the plans uniquely, it avoids a public union change, and `docs/CODES.md` documents the code as "reported totals ... differ from the plans". Alternative (a new `duplicate-result` code) rejected for the same reason the numeric-integrity plan avoids new codes.
2. **F3 result index.** In `verifyProjectPools`, after the existing `validateProjectProblem` early return and before the pool counting loop, build a `Map<string, number>` over `result.materials` (when it is an array of records) keyed by `` `${kind}:${id}` `` (the same pair the existing `find` uses). If any key is seen more than once, push one `pool-total-mismatch` error per duplicated key and return `{ valid: false, errors }` at once, so pooled use is never counted from an ambiguous list. Entries that are not records, or have no string `id`/`kind`, are skipped by the index exactly as the existing `find` skips them (malformed-entry tests must still pass). The check runs whether or not the problem declares `stockPools`.
3. **F6 "known fit" definition.** A piece is an *unknown fit* on a bin when the bin's stock lacks `width` or `thickness` and the piece has a `crossSection` (exactly the `sectionFit(...) === 'unverified'` case that already produces the `unverified-fit` warning). Add `unknownFits(bins | plans)` counting such pieces in a selection. Pieces without a `crossSection`, or on stock with both dimensions, never count.
4. **F6 ranking position.** The unknown count is a tie-break after unplaced count and cost and before waste and plan count: `rank` becomes unplaced, cost, unknown, waste, plans; `isBetter` (legacy order) becomes unplaced, cost, unknown, plans. It never outranks cost or placement, so a cheaper plan with unknown fits still wins and an unknown-only problem is planned as today with its warnings. Reason: the report says "the same spend buys a valid plan"; the fix must not change cost priorities or the "keep unknown fits available" rule.
5. **F6 replacements.** `targetOptions` sort becomes `cost`, then unknown fit (known first), then `stock.length`, then `compareIds`, so downgrade and merge pick a known-fit replacement over an unknown-fit one of equal cost. In `downgrade` a candidate replaces the current bin when it is cheaper, or equal cost with fewer unknown fits, or equal cost and equal unknown with lower waste. `mergePairs` still requires strictly lower cost (a merge never trades cost for fit).
6. **F6 improved-vs-legacy rule.** The guard at the end of `selectStockMix` keeps its meaning (placed at least as many, cost no more, and at least one strictly better) with unknown count added between cost and waste: when unplaced and cost tie, `best` must not have more unknown fits than `legacy`, and fewer unknown fits counts as strictly better. Reason: otherwise a legacy result with unknown fits could be kept over an equal-cost known-fit improvement.
7. **No behaviour change otherwise.** Problems with no `crossSection` parts, or whose stock all have section dimensions, produce identical results (the unknown count is always 0). Sheet code, offcut rules and pricing are untouched.

### Phases

#### P1 · Duplicate material results fail pool verification (F3)
- depends_on: none within this plan (requires `cutlist-numeric-integrity` implemented first)
- **Owns:** `src/verify-pools.ts` (modify), `tests/pools-verify.test.ts` (modify), `docs/CODES.md` (modify), `CHANGELOG.md` (modify). Ripple tests: every test in `tests/pools-verify.test.ts` (malformed entries, empty-pool report, undefined stock id) and `tests/project.test.ts` pool cases (optimizer emits one result per material, so these must still pass).
- **Steps:**
  1. Re-read `src/verify-pools.ts` as changed by the numeric-integrity plan.
  2. Add the result index and early return from Design decisions 1 and 2; keep the `try/catch` and keep the index lookup null-safe.
  3. Add the regression test beside the report mutations in `tests/pools-verify.test.ts` (the existing mutation tests): build a project with one board material buying one board from a pool with `quantityLimit: 1`, run `optimizeProject`, assert `verifyProjectPools` is valid, then push a `structuredClone` of `result.materials[0]` onto `result.materials` while leaving `result.pools` showing one purchase, and assert `valid === false` with a `pool-total-mismatch` error whose message names the material id. Add a second case with `setup()` two-material fixture: duplicating one material's result must fail, and a non-duplicated result list still passes (`verifyProjectPools(problem, optimizeProject(problem))` valid). Add a third case: a malformed (non-record) entry in `result.materials` is skipped, not reported as a duplicate.
  4. Docs: `docs/CODES.md` `pool-total-mismatch` row: add "or a material result appears more than once"; `CHANGELOG.md` `## [Unreleased]` add `### Fixed`: duplicated material results now fail project pool verification instead of hiding pooled use (merge with a `### Fixed` section that the numeric-integrity plan may already have created; do not create a second heading).
- **Acceptance:** two entries for one material id and kind fail `verifyProjectPools` with `pool-total-mismatch` before any pool counting; normal optimizer output, malformed entries, empty-pool report and undefined stock id cases unchanged.
- **Checks:** `npx vitest run tests/pools-verify.test.ts tests/project.test.ts tests/codes.test.ts` (one command; `codes.test.ts` guards the CODES.md table against the union).
- **parallel_safe:** no · **effort:** low · **docs:** CODES.md (`pool-total-mismatch` row), CHANGELOG.md Unreleased

#### P2 · Known cross-section fits rank ahead of unknown fits (F6)
- depends_on: P1 (ordering only; no file overlap beyond `CHANGELOG.md`)
- **Owns:** `src/board.ts` (modify), `tests/board.mixing.test.ts` (modify; put the F6 regression with the other stock-mix selection tests), `docs/optimizer-notes.md`, `docs/ARCHITECTURE.md`, `README.md` (modify; ranking descriptions), `CHANGELOG.md` (modify, shared with P1). Ripple tests: `tests/board.test.ts` and `tests/board.mixing.test.ts` (cross-section and `unverified-fit` cases), `tests/helpers/board-baselines.ts` (baseline selections), `tests/vectors.test.ts` golden vectors and `tests/benchmark/jobs.ts` / benchmark tests when they use parts with `crossSection` and stock with missing width/thickness, `tests/project.test.ts` (project comparison uses board results).
- **Steps:**
  1. Read `docs/optimizer-notes.md` (required before changing optimizers) and re-read `src/board.ts` as changed by the numeric-integrity plan.
  2. First, before any code change, run the F6 reproduction as a test and watch it fail: one length-10 part with `crossSection 2x2`, stocks A (length 10, price 5, no width/thickness) and B (length 10, price 5, width 2, thickness 2), `kerf: 0`, `trim: 0`, `unitsPerInch` as other board tests set it. Today A is chosen on the id tie.
  3. Add `unknownFits` per Design decision 3 and add it to `Selection` (computed in `materialize` from `bins`, since each bin knows its stock and pieces).
  4. Update `isBetter`, `rank`, `targetOptions` sort, `downgrade` acceptance and the final legacy comparison in `selectStockMix` per Design decisions 4 to 6. Keep `mergePairs` strictly cost-driven.
  5. Add tests in `tests/board.mixing.test.ts`: "uses the known-fit stock over an unknown-fit stock at equal price" (the reproduction), "does not change the result when the known-fit stock is renamed to sort first or last" (rename B to `0-known` / `z-known` and assert the plan uses the 2x2 stock and verification is valid in both), "a downgrade replacement prefers the known-fit stock at equal cost" (a bin placed on a cheaper-or-equal unknown stock with an equal-cost known alternative), "keeps an unknown fit when no known stock fits" (only A exists: plan still produced with `unverified-fit` warning and the existing verification result), "a cheaper unknown-fit plan still beats a pricier known-fit one" (cost still outranks fit), and "problems without crossSection are unchanged" (existing tests cover; assert one unchanged plan).
  6. Run the ripple tests. Any golden vector, baseline or benchmark expectation that moves must be listed in the commit message with the reason (an unknown fit replaced by a known fit at equal cost); do not update them blindly. Docs: `docs/optimizer-notes.md` ranking paragraph (add "then known-fit before unknown-fit"), `docs/ARCHITECTURE.md` Linear optimizer row ("ranks candidates by unplaced parts, cost, unknown section fits, waste length, plan count") and `README.md` partial-plans paragraph (add unknown fits after cost); `CHANGELOG.md` `### Fixed`: board stock selection prefers a stock with a verifiable cross-section over an unverified one at equal cost.
- **Acceptance:** the F6 reproduction uses stock B and verifies valid; renaming B to sort first or last gives the same verification result; unknown fits remain available with `unverified-fit` warnings when nothing known fits; cost and placed count still outrank fit; no-cross-section problems and existing golden vectors are unchanged except justified tie cases.
- **Checks:** `npx vitest run tests/board.mixing.test.ts tests/board.test.ts tests/project.test.ts tests/vectors.test.ts` (one command at a time, at most 2 test workers).
- **parallel_safe:** no · **effort:** heavy (shared candidate ranking, downgrade and legacy guard used by every board problem; ripple into baselines and benchmarks) · **docs:** optimizer-notes.md, ARCHITECTURE.md, README.md, CHANGELOG.md

### Acceptance criteria (overall)
- F3: a result list with two entries for one material fails pool verification (`pool-total-mismatch`) before pooled use is counted; the regression test sits beside the report mutations in `tests/pools-verify.test.ts`.
- F6: known-fit candidates rank ahead of unknown-fit candidates on otherwise equal candidates, including replacements; unknown fits stay usable with the existing warnings when no known match exists; the length-10, 2x2 reproduction uses B and renaming B changes nothing.

### Checks (overall)
Run one command at a time, in this order: `npm run typecheck`, `npm test` (full suite; no more than 2 test workers, for example `npx vitest run --maxWorkers=2` if the package script does not already limit it), then `npm run build`. Also run the commands in `README.md#development`. Passing means zero failures and no type errors.

### Manual checks (owner)
None.

### Risks and open questions
- Depends on `cutlist-numeric-integrity` being implemented first; it edits `src/board.ts`, `src/verify-pools.ts`, `CHANGELOG.md` and `docs/CODES.md` too. Implement on top of it and preserve its changes. If it is implemented differently from its draft plan, re-ground the steps by function name.
- Ranking change can move baselines or benchmark expectations for problems with unverified section fits; the implementer must list each moved case rather than refresh snapshots.
- `pool-total-mismatch` is reused for duplicates (Design decision 1); if the owner prefers a dedicated code, only P1's code string, the test assertion and `CODES.md`/`types.ts` change.
- F6 counts unknown fits per piece; counting per bin would give the same ordering in the reported case and differs only in mixed bins. Per piece was chosen as it matches the `unverified-fit` warning granularity.
- Line numbers from the review (commit `97ad164`) will be stale after the numeric-integrity work.

### ADR candidates
none (`docs/decisions/` does not exist).

### Out of scope / do not touch
Group `cutlist-numeric-integrity` (F1, F2, F7, F10) and group `cutlist-packing-efficiency` (F9, F4, F5, F8); deferred ideas (paired golden vectors, scoring tradeoff vector, skipping exhausted sheet stock); the board offcut gross-remainder rule; sheet code; any push, tag, publish or release.

## Run log

### 1. Implementer started (2026-12-15)
Requested: codex gpt-6.1-terra medium, phase by phase (coordinator commits each verified phase). Codex session 32% / weekly 33% before start. Reviewer: antigravity gemini-4-hydrogen.

### 2. Completed (2026-12-15)
P1 e08a111, P2 c7428d3 (codex terra; Luna/terra subagents), review fixes c1f4742. Hydrogen review: fixes-needed (F-1 major, F-2 minor, both test gaps), fixed, re-review clean. Checks: typecheck, full suite 184, build, pack dry-run pass. Codex session 32% -> 37%.

<!-- run-log-end -->
