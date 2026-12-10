---
name: cutlist-0-1-1
type: orc-plan
status: COMPLETED
source_brainstorm: none
planner: opus/medium
implementer: codex gpt-6.1-terra
dispatch: ctx_ee8625061568
created: 2026-12-10
phases: 6/6
size: L
files: 27
plan_time: n/a
plan_usage: +8% session
review: fixed
reviewer: antigravity/gemini-4-neon
review_rounds: 1
findings: 6
fixed: 6
dropped: 0
fix_cats: {test: 2, perf: 1, docs: 1, hygiene: 2}
fix_roots: {}
impl_time: n/a
impl_usage: +19% session
models: [codex/gpt-6.1-terra, codex/gpt-6-luna]
---
# Plan: cutlist-0-1-1

## Plan (approved)

### Summary
Save a benchmark baseline from the current algorithms, then add two improvements.
Boards get a pass that moves a board to a cheaper size and merges pairs of boards.
Sheets are scored by cost per placed area.
Old and new results are both computed, and the new one is kept only if it is no worse, per material and per project.
A CI workflow runs typecheck, build and tests on every push and pull request.
The public API does not change.

Alignment: aligned with the vision and in the current strategy (every plan verified, integer-exact comparisons, golden vectors updated on purpose, API unchanged).

### Overview

| id | goal | files | steps | parallel_safe | effort | size |
|---|---|---|---|---|---|---|
| P1 | CI workflow on push and pull request, plus the STRATEGY fact | 2 | 4 | yes | low | S |
| P2 | Benchmark jobs, metrics, comparison test, baseline from HEAD | 4 | 6 | no | medium | M |
| P3 | Board size mixing (downgrade and merge passes, no-worse pick) | 5+ | 8 | yes (with P4) | heavy | M |
| P4 | Sheet cost-per-area score with an owned-tie rule, no-worse pick | 4+ | 7 | yes (with P3) | heavy | M |
| P5 | Project-level no-worse for pooled stock, improvement assertions | 5+ | 6 | no | medium | M |
| P6 | Docs, diagrams, changelog naming the changed vectors | 7 | 6 | no | low | L |

Size L · 6 phases · ~27 files · 3 parallel_safe · longest chain P2 → P3 → P5 → P6 · risk medium (whole-result vector pins and pooled projects can change in ways that are hard to predict; the no-worse pick contains the damage)

### Design decisions
1. **Keep rule (used everywhere).** The new result replaces the old only if unplaced_new <= unplaced_old, cost_new <= cost_old, and either one is strictly smaller or both are equal and waste_new < waste_old. Otherwise the old result is returned unchanged. This proves the no-worse requirement by construction and keeps existing vectors on ties.
2. **The old result is the current code path, kept unchanged and run in full,** so the guarantee compares against the real old answer.
3. **Board mixing works on whole boards after packing.** Each order's result goes through (a) downgrade: each board moves to the cheapest stock that holds all its pieces in one `pack` bin; (b) pairwise merge: two boards become one board of any stock if that costs less than both. This fixes the 1800 case from either order.
4. **Bounded run time.** Downgrade runs on every order. Merge runs only on the 8 best orders after downgrade, ranked by (unplaced, cost, waste, plans, first found), and only when the result has 64 boards or fewer.
5. **Ranking of improved board candidates:** unplaced, cost, total wasteLength, fewer plans, first found.
6. **Ownership is recomputed when plans are built.** The first `ownedQuantity` boards of a stock in plan order are owned (cost 0); the rest are bought at unit or board-foot price. A move target's marginal cost is 0 while owned boards remain. Purchases never exceed `quantityLimit`.
7. **Board tie-breaks:** lower marginal cost, shorter stock, `compareIds`. A moved board keeps its position; a merged board takes the earlier one. Cut order comes from `pack()`.
8. **Sheet score: lowest marginalCost / placedArea,** compared with BigInt cross-multiplication (`a.cost * b.area` vs `b.cost * a.area`). placedArea is the sum of placed part areas. Tie-breaks: larger placedArea, fewer cuts, strips before guillotine, smaller stock area, stock id. Owned candidates (all cost 0) therefore prefer placing more.
9. **Sheet keep rule:** run the old and new greedy passes and apply decision 1 with waste = sum of wasteArea. Warnings come from the kept result.
10. **Project keep rule:** run the whole project in legacy mode and in best mode. Keep best only if total unplaced, total cost, total board waste and total sheet waste are all no greater, with at least one strictly smaller. A better mix for one material could otherwise starve a later one sharing the pool.
11. **Modes are internal.** `board.ts` and `sheet.ts` each export a `'legacy' | 'best'` function from the module only; `src/index.ts` is untouched.
12. **The benchmark lives under `tests/`:** `tests/benchmark/jobs.ts`, `metrics.ts`, `baseline.json`, and `tests/benchmark.test.ts`. `UPDATE_BENCHMARK=1 npx vitest run tests/benchmark.test.ts` writes the baseline; otherwise the test compares.
13. **Metrics per job:** placed; cost; waste (board length or sheet area; projects record both separately); offcut count and total; cut count (board: pieces per board; sheet: cut nodes in cutTree); runMs; verification ok.
14. **Comparison rule:** placed >= baseline, cost <= baseline, and at equal cost waste <= baseline; verification passes. runMs is recorded, never compared.
15. **Run-time limit:** each benchmark job under 2000 ms (vitest timeout 15000). The existing 100-part test stays, plus a new 100-part, 5-stock board test under 2000 ms.
16. **CI matrix:** Node 22 and 24, same action versions as `publish.yml` (the installed vitest cannot run on Node 20).

### Phases

#### P1: CI checks
- depends_on: none · parallel_safe: yes · effort: low
- files: `.github/workflows/ci.yml` (new, LF), `STRATEGY.md`
- steps:
  1. Create `ci.yml` on `push` and `pull_request`, with `permissions: contents: read`.
  2. One job, Node matrix [22, 24]: `actions/checkout@v7`, `actions/setup-node@v7` (`cache: npm`), `npm ci`, `npm run typecheck`, `npm run build`, `npm test`.
  3. In STRATEGY "Current facts", replace the line saying there is no push or pull request workflow with one describing `ci.yml`. Keep line endings.
  4. Confirm `publish.yml` has `id-token: write`; do not edit it, report if missing.
- acceptance: the YAML parses, steps match the npm scripts, STRATEGY is current.
- checks: `npm run typecheck && npm run build && npm test`
- docs: STRATEGY.md

#### P2: Benchmark and baseline (before any change in `src/`)
- depends_on: none · parallel_safe: no · effort: medium
- files (new, LF): `tests/benchmark/jobs.ts`, `tests/benchmark/metrics.ts`, `tests/benchmark/baseline.json`, `tests/benchmark.test.ts`
- steps:
  1. `jobs.ts` exports `{ id, kind: 'board'|'sheet'|'project', input }[]` in integer units. At least:
     - board: `bookshelf`, `cabinet-face-frames`, `mix-1800` (3 x 400; A 960 @1000, B 480 @600; kerf 1, trim 0), `owned-and-limited`, `board-foot-walnut`, `quarter-turn-cross-section`, `oversize-part`, `many-parts-5-stocks` (about 100 parts)
     - sheet: `cabinet-carcass-4x8-4x4`, `owned-offcut-sheet`, `grain-locked-doors`, `strips-mode`, `area-vs-count` (four 100x100 parts and one 1000x1000; Small 500x500 @100, Large 1200x1200 @1000, kerf 1, scaled to repo units; expected 1100 today and 1000 after P4, verify both)
     - project: `mixed-board-and-sheet`, `shared-pool-two-materials`
  2. `metrics.ts`: `measure(job)` returns the decision 13 metrics using the public optimizers from `src/index.js`.
  3. `benchmark.test.ts`: with `UPDATE_BENCHMARK=1` write `baseline.json` (pretty, sorted by id, LF). Otherwise check verification, runMs < 2000 and the decision 14 rule per job, and print a `console.table` of new vs baseline.
  4. A job missing from the baseline fails with a message to regenerate.
  5. Generate the baseline from the unmodified algorithms; confirm `mix-1800` records 1800.
  6. Run the full suite.
- acceptance: baseline exists from HEAD algorithms, `mix-1800` is 1800, `npm test` passes.
- checks: `npx vitest run tests/benchmark.test.ts` (comparison passes, missing-job guard works, every job verified)
- docs: none

#### P3: Board size mixing
- depends_on: P2 · parallel_safe: yes (with P4) · effort: heavy (refactor, two passes, vector churn)
- files: `src/board.ts`, `tests/board.mixing.test.ts` (new), `tests/board.performance.test.ts`, `tests/board.test.ts` (only if a pin changes), affected `vectors/board/*.json` (likely `basic-board-foot`, `owned-and-limited-mix`, `cross-section-quarter-turn`)
- steps:
  1. Refactor `planForOrder` to return bins `{stock, pieces}` plus unplaced; add `materialize(bins)` (decision 6). Legacy output must be identical; run vectors before continuing.
  2. Add `downgrade(bins, stocks)` (decisions 3, 6, 7). Move a board only if marginal cost drops, or cost is equal and waste drops. Update inventory counts per move.
  3. Add `mergePairs(bins, stocks)`: pairs in plan order, take the first improvement where one stock packs both into one bin for less; repeat until none; only with 64 boards or fewer.
  4. Best mode: downgrade every order, rank (decision 5), merge the top 8, re-rank; return it only under decision 1, else legacy, with the kept result's warnings.
  5. Export `optimizeBoardsMode(input, mode)` from `board.ts`; `optimizeBoards` uses `'best'`.
  6. Tests: the 1800 case gives 1600 in either stock order; owned is used before buying; `quantityLimit` never exceeded; board-foot downgrade uses the per-board price; an undersize cross-section target is never chosen; every result passes `verifyBoardPlan`; no improvement means output equals legacy.
  7. Add the 100-part, 5-stock performance test.
  8. For each changed board vector, confirm it is cheaper (or equal cost, less waste), rewrite its expected result, and record `file: old -> new` for P6. Change a `board.test.ts` pin only for the same reason, and say so.
- acceptance: 1800 becomes 1600; board tests, board vectors and benchmark pass.
- checks: `npx vitest run tests/board.mixing.test.ts tests/board.test.ts tests/board.performance.test.ts tests/vectors.test.ts tests/benchmark.test.ts` (project vectors may fail until P5; note, do not fix)
- docs: none

#### P4: Sheet choice by area
- depends_on: P2 · parallel_safe: yes (with P3) · effort: heavy (dense code, BigInt, vector churn)
- files: `src/sheet.ts`, `tests/sheet.scoring.test.ts` (new), `tests/sheet.test.ts` (only if a pin changes), affected `vectors/sheet/*.json` (likely `multi-stock-cheapest`, `strips-multi-sheet`)
- steps:
  1. Extract the greedy loop into `runGreedy(items, stocks, input, compare)` with the current sort as `legacyCompare`. Output must be identical; run vectors first.
  2. Add `areaCompare` (decision 8).
  3. Best mode runs both passes and chooses by decision 9. Export `optimizeSheetsMode(input, mode)`; the public function uses `'best'`.
  4. Keep the inventory step and warning logic unchanged for both comparators.
  5. Tests: `area-vs-count` gives 1000; with owned sheets only, the trial placing more area wins; BigInt comparison stays exact with 4x8 areas and large prices; stock order does not matter; every result passes `verifySheetPlan`; no improvement means output equals legacy.
  6. Update changed sheet vectors as in P3 step 8.
  7. Sheet benchmark jobs pass.
- acceptance: at least `area-vs-count` improves; sheet tests and vectors pass.
- checks: `npx vitest run tests/sheet.scoring.test.ts tests/sheet.test.ts tests/vectors.test.ts tests/benchmark.test.ts` (project vectors left to P5)
- docs: none

#### P5: Project no-worse and improvement assertions
- depends_on: P3, P4 · parallel_safe: no · effort: medium
- files: `src/project.ts`, `tests/project.noworse.test.ts` (new), `tests/benchmark.test.ts`, changed `vectors/project/*.json`, `tests/pools-pinned-first.test.ts` and `tests/pools-allocation.test.ts` (only for a documented pin change)
- steps:
  1. Turn the body into `runProject(input, mode)`, passing mode to both optimizers. No other refactor.
  2. The public function runs legacy and best and chooses by decision 10.
  3. Test a pooled project where material 1's best mix uses more pooled stock and material 2 would lose out: the result is never worse than legacy and every material verifies.
  4. Re-run project and pool tests; update changed vectors, recording old -> new.
  5. In `benchmark.test.ts` add `expectImproved = ['mix-1800', 'area-vs-count']`: each must be strictly better than baseline, and `mix-1800` must cost 1600.
  6. Run the full suite.
- acceptance: `npm test` green; one board job and one sheet job strictly better.
- checks: `npx vitest run tests/project.noworse.test.ts tests/project.test.ts tests/pools-pinned-first.test.ts tests/pools-allocation.test.ts tests/vectors.test.ts tests/benchmark.test.ts`
- docs: none

#### P6: Docs and changelog
- depends_on: P1, P5 · parallel_safe: no · effort: low
- files: `README.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`, `docs/diagrams/optimizer-pipeline.mmd` and `.svg`, `docs/diagrams/sheet-buying-loop.mmd` and `.svg`
- steps:
  1. CHANGELOG Unreleased: boards mix stock sizes; sheets chosen by cost per placed area; results never worse than 0.1.0 under the keep rule; each changed vector with old -> new; benchmark and CI added.
  2. README "Behavior notes": describe the new ranking and keep rule, still a heuristic. "Development": add the benchmark and baseline update commands. At most 150 lines.
  3. ARCHITECTURE: update the board, sheet and project rows; Known gaps: merging is bounded, goal options come in 0.2.0.
  4. Update node BP in `optimizer-pipeline.mmd` and node E in `sheet-buying-loop.mmd`.
  5. Re-render with `mmd2svg`; if unavailable, say so.
  6. Run `npm test`.
- acceptance: docs match behavior; README at most 150 lines.
- checks: `npx vitest run tests/codes.test.ts`, README line count
- docs: this phase

### Acceptance criteria (overall)
- No benchmark job places fewer parts, costs more, or wastes more at equal cost than the baseline.
- `mix-1800` goes from 1800 to 1600; `area-vs-count` goes from 1100 to 1000 (or its replacement sheet job improves).
- Every plan passes verification.
- Every benchmark job and both board performance tests run in under 2000 ms.
- The exports of `src/index.ts` are unchanged.
- Every changed vector is named in the changelog with old -> new.
- `ci.yml` exists. Nothing is pushed, tagged or published.

### Checks (overall)
`npm run typecheck`, `npm run build`, `npm test`.

### Manual checks (owner)
- After pushing, confirm CI is green on Node 22 and 24.
- Review the changelog's changed vectors and the benchmark table.
- At release time, set up Trusted Publishing (see `docs/RELEASING.md`).
- Look at the re-rendered diagrams.

### Risks and open questions
- The `area-vs-count` numbers are worked out by hand. If they do not reproduce, P4 must find another real case, and its baseline must be generated from the old algorithms.
- Any benchmark job added after P2 is also baselined against the old algorithms.
- Equal-cost, less-waste results now replace old ones, so a "fewer boards" test pin may change.
- Sheet and project paths run twice, roughly doubling their run time.
- `engines` says Node 20 or newer, but CI tests only 22 and 24.
- Unverified until implementation: the cutTree node shape, vector JSON layout, how pool remainders are passed, whether `mmd2svg` is installed.

### Out of scope / do not touch
Goal options, guillotine split direction, any public API or type change, MCP/CLI/SVG renderer work, the verifiers, `publish.yml`, `package.json`, new warning codes, new doc files, ROADMAP and RELEASING edits, and any push, tag or publish.

## Run log
### 1. Planned (2026-12-10)
Planner opus/medium; one sonnet scout. plan_time n/a; plan_usage +8% session (approximate). Approved by the owner.

### 2. Implementer started (2026-12-10)
codex gpt-6.1-terra medium, dispatch ctx_ee8625061568. Heavy-phase trial on. Usage before: codex 22% session, 3% weekly.

### 3. Implementer report (2026-12-10)
STATUS partial. P1, P3-P6 done; P2 partial. Phases: luna_phase_1 (low), luna_phase_2 (medium), terra_phase_3 and terra_phase_4 (gpt-6.1-terra low), luna_phase_5 (medium), luna_phase_6 (low); runtime models unverified by the worker.
Checks: typecheck, build, full suite (147 tests), YAML parse, README length, diff check passed; no lint script. Coordinator reran the benchmark test: pass. No vectors changed.
Deviations: the oversize-part benchmark job is a near-capacity case, because a truly oversize job fails verification; P4 extraction-only vector check not run.
Open: that oversize job; README and CHANGELOG say waste never increases, but the keep rule (decision 1) allows it when cost or unplaced improves. Manual checks pending.
cost: stage=implement harness=codex model=gpt-6.1-terra/medium time=n/a usage=+19% session, +3% weekly

### 4. Fixes sent (2026-12-10)
Owner chose: fix both, then review with Antigravity. Sent to the implementer: (1) docs wording on waste, (2) real oversize benchmark job with expected verification failure.

### 5. Fixes done, review started (2026-12-10)
Both fixes applied; full suite passed (147 tests, 16 files); oversize baseline from the original algorithms. Reviewer: antigravity gemini-4-neon high, dispatch ctx_5f9683fd4579.

### 6. Review round 1 (2026-12-10)
Reviewer antigravity gemini-4-neon high. Verdict: fixes-needed. 147 tests pass; 400-case random probe found no verification, inventory or pool failures; bookshelf job also improved (4000 to 3640).
- F1 major [test] tests/board.mixing.test.ts: three tests never exercise merge, the purchase limit or board-foot downgrade.
- F2 minor (reviewer: major) [hygiene] CRLF or mixed line endings in seven files; git normalizes to LF on commit.
- F3 minor [test] tests/sheet.scoring.test.ts: BigInt test passes with plain numbers.
- F4 minor [docs] src/board.ts: doc comment moved off the public optimizeBoards.
- F5 minor [perf] src/board.ts: downgrade and merge try every target; up to 1.8 s with 30 stock sizes.
- F6 minor [hygiene] five stray p3-*.log files in the repo root.
cost: stage=review harness=antigravity model=gemini-4-neon/high time=n/a usage=n/a

### 7. Fixes sent (2026-12-10)
Owner chose: fix all six, then commit. F1-F6 sent to the implementer.

### 8. Fix round partial, second round sent (2026-12-10)
Done: F4, F5 (speed change, equivalence not yet proven), F2, F6, merge fixture. 151 tests pass. Sent back: owned, purchase-limit, board-foot and BigInt fixtures must fail under a targeted mutation; first-only target selection needs a differential check.

### 9. Completed (2026-12-10)
Built: CI workflow, benchmark with baseline, board size mixing, sheet cost-per-area choice, project-level no-worse rule, docs. All six review findings fixed. The four test gaps now fail under targeted mutations; first-only target selection matched all-targets on 2000 random inputs.
Checks: typecheck, build, git diff --check, full suite (153 tests) passed.
Open (manual): CI run after push, changelog and benchmark review, rendered diagrams, Trusted Publishing at release.
Cost summary: plan opus/medium +8% session; implement codex gpt-6.1-terra +19% session, +3% weekly; review antigravity gemini-4-neon n/a; fix rounds n/a. Size L.

<!-- run-log-end -->
