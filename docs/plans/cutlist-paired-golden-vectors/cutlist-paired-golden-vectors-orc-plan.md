---
name: cutlist-paired-golden-vectors
type: orc-plan
status: COMPLETED
source_brainstorm: none
planner: gpt-6.3-astra/low
implementer: codex gpt-6.1-terra medium
dispatch: ctx_0ff883f40bc9
created: 2026-12-14
phases: 2/2
size: M
files: 6
plan_time: pending
plan_usage: pending
review: clean
reviewer: antigravity/gemini-4-hydrogen
review_rounds: 2
findings: 0
fixed: 0
dropped: 0
fix_cats: {}
fix_roots: {}
---

# Plan: cutlist-paired-golden-vectors

## Plan (approved)

### Scope and preconditions

Work Queue 28 · calculation review I2 ([report](../cutlist-calc-review/cutlist-calc-review-report.md), [triage](../cutlist-calc-review/cutlist-calc-review-triage.md)). Aligned and in strategy through portable vector coverage. Use three control/boundary pairs with one deliberate input change per pair. Six JSON files make this a size M plan under the phase rubric despite the small queue estimate. No runner, schema, package or production changes.

At dev 8ccd9db, [group 1](../cutlist-numeric-integrity/cutlist-numeric-integrity-orc-plan.md) delivered F2. Schedule after [group 2](../cutlist-verification-and-selection/cutlist-verification-and-selection-orc-plan.md) so F3 is present. Only the duplicate case requires F3. F6 does not affect these inputs. Group 3 is independent. Recheck discovery and overlap if the corpus changes.

### Overview

| ID | Goal | Files | Steps | parallel_safe | Effort | Size |
|---|---|---:|---:|---|---|---|
| P1 | Pin rounding and sheet capacity boundaries | 4 | 3 | no | low | M |
| P2 | Distinguish a duplicate result from a duplicate pool definition | 2 | 3 | no | low | S |

Size M · 2 phases · 6 files · 0 parallel_safe · longest chain P1 → P2 · risk medium (pending verifier change).

### Design decisions

Use one control for each boundary to expose rounding, exhaustion and result duplication independently. The duplicate requires a verifier envelope because an optimizer cannot produce that malformed result.

### Phases

#### P1 · Pair optimizer inputs

depends_on: group 1 F2 · parallel_safe: no · effort: low · docs: none

Create `vectors/board/board-foot-below-tie.json`, `vectors/board/board-foot-half-tie.json`, `vectors/sheet/limit-reached.json` and `vectors/sheet/limit-exceeded.json`.

1. Review existing coverage. `basic-board-foot.json` covers ordinary pricing. `owned-and-limited-mix.json` and `partial-capacity.json` cover boards. Sheet `multi-stock-cheapest.json` includes limited stock with alternatives. Isolate exhaustion with no fallback here.
2. Use one length-295 part, one board of width and thickness 1, unitsPerInch 1, board-foot price 27, zero trim and kerf. Change only stock length from 295 to 296. Check 7965/144 rounds to 55 and 7992/144 = 55.5 rounds up to 56. Verify waste 0 then 1 and valid results.
3. In cheapest mode use one 10×10 sheet option with one owned, one allowed purchase at 7, zero kerf and trim. Request 2 then 3 identical 10×10 pieces (id a). Both use owned then bought, cost 7, zero waste. Two verify cleanly. Three retain two sheets, ordered capacity and invalid-plan warnings, and failed quantity verification. Record the complete trees, placements and errors.

**Acceptance.** Reproduce these source-probed results in full optimizer envelopes. Verify all four new cases by filename and compare each pair's input diff. Existing fixtures stay unchanged.

**Checks and ripple tests.** `npx vitest run --maxWorkers=2 tests/vectors.test.ts tests/units.test.ts tests/sheet.test.ts`.

#### P2 · Pair a valid purchase with a duplicated material result

depends_on: P1 corpus audit and group 2 P1 F3 · parallel_safe: no · effort: low · docs: none

Create `vectors/project/single-pool-purchase.json` and `vectors/verification-failure/pool-duplicate-result.json`.

1. Confirm F3 passes in `tests/pools-verify.test.ts`. Current source accepted the duplicate in a live probe. Never freeze that false positive. Existing project `pool-duplicate.json` duplicates input declarations and verifier `pool-total-mismatch.json` changes reported totals.
2. Use one board pool with id `pool` (owned 0, limit 1), material m, part a length 6 quantity 1, stock short length 6 price 4 referencing the pool, zero kerf and trim. Capture the valid optimizer result, cost 4, purchased 1. Independently verify it.
3. Set kind to `verify-project-pools`, input to the same problem and result with one appended deep copy of materials[0]. Keep totals, pools and nested reports untouched. Expect valid false with exactly one `pool-total-mismatch` naming m (approved F3 message `Duplicate material result: m`). Removing the clone must restore validity.

**Acceptance.** Check both full expected objects through automatic discovery in `tests/vectors.test.ts`. Only the duplicate triggers F3. No unrelated failures or fixture rewrites.

**Checks and ripple tests.** `npx vitest run --maxWorkers=2 tests/pools-verify.test.ts tests/vectors.test.ts tests/project.test.ts`.

### Risks and open questions

No open owner decision. Confirm the implemented F3 diagnostic before capture. Report deviations from the approved contract separately. If equivalent fixtures land first, reuse them as controls and reduce the file count.

### Acceptance criteria (overall)

The runner discovers three pairs. The tie rounds up, excess demand preserves a failed partial plan, and only the cloned material invalidates the pool report. Keep all existing vectors and public contracts intact.

### Checks (overall)

On Node 22 with dependencies installed, run commands serially. Run `npm run typecheck`, `npm run build`, `npm test -- --maxWorkers=2`, then `npm pack --dry-run`. Require clean compilation, all tests including benchmark comparisons passing and unchanged package scope. Leave benchmark baselines intact.

### Manual checks (owner)

None. Approval and implementation remain separate. No release, publishing or vault changes.

## Run log
### 2. Implemented (2026-12-16)
Codex gpt-6.1-terra medium (dispatch ctx_0ff883f40bc9), Luna subagents. P1 commit e1da6c8, P2 commit 7229bb7. No deviations. Hydrogen (gemini-4-hydrogen) review: P1 pass, P2 pass, no findings. Coordinator re-ran typecheck, build, npm test (227 passed) and npm pack --dry-run.
<!-- run-log-end -->
