---
name: cutlist-project-scoring-tradeoff
type: orc-plan
status: COMPLETED
source_brainstorm: none
planner: gpt-6.3-astra/low
implementer: codex gpt-6.1-terra medium
dispatch: ctx_36f2b86bad2a
created: 2026-12-14
phases: 1/1
size: S
files: 2
plan_time: n/a
plan_usage: n/a
review: clean
reviewer: antigravity/gemini-4-hydrogen
review_rounds: 1
findings: 0
fixed: 0
dropped: 0
fix_cats: {}
fix_roots: {}
---

# Plan: cutlist-project-scoring-tradeoff

## Plan (approved)

### Scope and preconditions

Work Queue 27 · calculation review I1 ([report](../cutlist-calc-review/cutlist-calc-review-report.md), [triage](../cutlist-calc-review/cutlist-calc-review-triage.md)). Aligned and in strategy through the 0.2.0 vector work. Demonstrate the documented scoring rule with two replayable examples. Preserve the policy in `docs/optimizer-notes.md` and all runtime code.

On dev at 8ccd9db, group 1 is complete. Neither approved group 2 nor group 3 is required. No cross-section, inventory constraints or pools enter this case. Replay after any intervening selection changes, especially group 3 P4. The vault's inferred numbers were confirmed by running both public entry points against current source in memory.

### Overview

| ID | Goal | Files | Steps | parallel_safe | Effort | Size |
|---|---|---:|---:|---|---|---|
| P1 | Pin both outcomes with identical board inputs | 2 | 3 | no | low | S |

Size S · 1 phase · 2 files · 0 parallel_safe · longest chain P1 · risk low (fixture drift).

### Design decisions

Keep separate board and project fixtures because the runner dispatches by directory. Identical board input isolates the project comparison.

### Phases

#### P1 · Record the cost and waste difference

depends_on: none · parallel_safe: no · effort: low · docs: none

Create `vectors/board/scoring-tradeoff.json` and `vectors/project/scoring-tradeoff.json`. Ripple tests are read-only.

1. Use zero kerf and trim, part a length 6 quantity 1 and b length 5 quantity 2. In order, supply short length 6 price 4 and long length 13 price 7 with default piece pricing and unlimited purchases. Wrap exactly that input in a single board material m for the project. Cross-reference the counterpart and explain the outcome in each description.
2. Capture full reviewed `{description,input,expected}` fixtures. Standalone places a+b on long and b on short, costing 7+4 with waste 2+1. Project keeps short boards for a, b, b at 4 each with waste 0+1+1. Check waste by summing plan fields. Both place all parts with no warnings and valid verification including the nested result.
3. Compare the two inputs for deep equality. Inspect the legacy and best comparison in `src/project.ts`. Unplaced count and sheet waste tie at zero. The lower cost raises board waste, so the project rejects the improvement. Confirm swapping expected totals makes each replay fail, then restore the correct fixtures.

**Acceptance.** Both files are discovered by the existing runner, survive JSON round trips and pin 11/3 versus 12/2 (cost/waste). No existing expectations change.

**Checks.** `npx vitest run --maxWorkers=2 tests/vectors.test.ts tests/project.noworse.test.ts tests/board.mixing.test.ts`.

### Risks and open questions

No open decision. If the outcomes diverge from the reproduction, report the changed comparator or fixture before recording new expectations. A scoring policy change would require separate owner direction.

### Acceptance criteria (overall)

Both fixtures replay with identical board data, verified complete placements and distinct cost and waste totals. Leave scoring, project aggregation and public exports unchanged.

### Checks (overall)

On Node 22 with dependencies installed, run commands serially. Run `npm run typecheck`, `npm run build`, `npm test -- --maxWorkers=2`, then `npm pack --dry-run`. Require clean compilation, all tests including benchmark comparisons passing and unchanged package scope. Leave benchmark baselines intact.

### Manual checks (owner)

None. Approval and implementation remain separate. No release, publishing or vault changes.

## Run log
### 2. Implementer started (2026-12-16)
codex gpt-6.1-terra medium requested (owner/coordinator pick); pre-start probe codex session 4%, weekly 44%. Reviewer: antigravity gemini-4-hydrogen.
### 3. Implementer report (2026-12-16)
STATUS done. P1 via luna_phase_1 (requested gpt-6-luna low). Files: vectors/board/scoring-tradeoff.json, vectors/project/scoring-tradeoff.json (11/3 standalone vs 12/2 project). Checks: focused 58 pass, typecheck, build, full suite 221, npm pack --dry-run, git diff --check pass; negative controls failed as intended. No deviations.
cost: stage=implement harness=codex model=gpt-6.1-terra/medium time=~5m usage=+11% session (4% to 15%, includes other sessions)
### 4. Review round 1 (2026-12-16)
antigravity gemini-4-hydrogen/high: VERDICT clean, no findings; reran focused, typecheck and full suite (pass); build and pack not run by reviewer.
### 5. Committed (2026-12-16)
9d8a5a7 test: add paired board and project scoring tradeoff vectors (cost vs waste). Nothing pushed.
<!-- run-log-end -->
