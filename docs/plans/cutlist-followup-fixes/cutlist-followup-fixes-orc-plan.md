---
name: cutlist-followup-fixes
type: orc-plan
status: COMPLETED
source_brainstorm: none
planner: session/n/a
implementer: codex gpt-6.1-terra
dispatch: ctx_e55fecc8cd3a
created: 2026-12-09
phases: 1/1
size: L
files: 15
plan_time: n/a
plan_usage: n/a
review: fixed
reviewer: antigravity/gemini-4-neon
review_rounds: 2
findings: 5
fixed: 5
dropped: 0
fix_cats: {bug: 1, docs: 1, test: 1, conv: 2}
fix_roots: {plan: 1, model: 3, skill: 1}
impl_time: 19m2s
impl_usage: +4% session
models: [codex/gpt-6.1-terra, codex/gpt-6-luna, antigravity/gemini-4-neon]
---
# Plan: cutlist-followup-fixes

## Plan (approved)
## Summary
Follow-up fixes after the diagrams commit (head 7325e91): fix an invalid guillotine cut tree, make empty sheet stock report only `no-stock`, correct stale docs, and update the affected diagrams.

## Overview
| Phase | Files | Steps | parallel_safe | Effort | Size |
|---|---|---|---|---|---|
| P1 | ~15 | 6 | no | medium | L |

Overall size: L · 1 phase · ~15 files · risk medium

## Design decisions
- The guillotine candidate must always be a valid cut tree: a leftover greater than 0 but not greater than the kerf is handled as the strips packer does (cut reaching the edge with a zero-size offcut leaf), or absorbed consistently.
- An invalid candidate can never win the ranking.
- Sheets with an empty stock list emit only `no-stock`, not `oversize` per part, matching boards.
- All public text stays neutral and project-only.
- One local commit at the end (code, plan file, docs, diagrams). Nothing is pushed.
- If the Codex implementer hits its usage limit, do not switch harness: report it to the coordinator and wait; the owner resets Codex usage and the work continues.

## Phases
### P1. Apply the follow-up fixes
- depends_on: none
- files: `src/sheet.ts`, `tests/sheet.test.ts`, a new vector under `vectors/sheet/`, `README.md`, `docs/CODES.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`, and the affected `.mmd`/`.svg` pairs in `docs/diagrams/` (optimizer-pipeline, part-lifecycle, sheet-buying-loop; sheet-request/sheet-result only if relevant)
- steps:
  1. Fix the guillotine packer in `src/sheet.ts` (`tryPlacement`, around lines 25-29): when the leftover beside or below a placed part is greater than 0 but not greater than the kerf, it makes no cut, so the part leaf does not match its region (`cut-tree-region-mismatch`). Repro: 100x100 sheet, kerf 5, trim 0, one grain-locked part 97 wide by 50 long, layout `cheapest`; today it returns an invalid guillotine plan that beats the valid strips plan on cut count. Ensure an invalid candidate can never win the ranking. Add a golden vector under `vectors/sheet/` for the repro and a unit test.
  2. With an empty stock list, `optimizeSheets` emits only `no-stock`, not `oversize`. Update tests (`tests/sheet.test.ts` around line 207 expects `['no-stock','oversize','oversize','invalid-plan','invalid-plan']`) and any vector this changes.
  3. In `README.md` and `docs/CODES.md` (and the verifier sections where it fits), state that a pooled material's plans must be re-checked through the project (`optimizeProject` result and `verifyProjectPools`), because each material is verified against a copy with the pool's remaining owned and limit counts filled in; checking it alone against the original material can report `owned-stock-exceeded`.
  4. `docs/CODES.md` says `invalid-input` and `invalid-plan` warnings come only from the board and sheet optimizers: add `optimizeProject`. `docs/ARCHITECTURE.md` says the board optimizer works "at minimum cost": reword to match the code (ranks most pieces placed, then cost, then fewer boards; heuristic stock-ordering search).
  5. Add Fixed/Changed lines under `CHANGELOG.md` `[Unreleased]` for steps 1 and 2.
  6. Update the `.mmd` sources in `docs/diagrams/` where steps 1 or 2 change what they show, re-render those SVGs with the /diagram skill's plain style renderer, and look at each re-rendered SVG.
- docs: `README.md`, `docs/CODES.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`, `docs/diagrams/`
- acceptance: the repro returns a verification-valid plan; empty sheet stock warns `no-stock` with no `oversize`; docs and diagrams match the code; all checks pass
- checks: `npm run typecheck`, `npm run build`, `npm test`, `npm pack --dry-run`
- parallel_safe: no
- effort hint: medium

## Acceptance criteria
- All six steps done, with the new vector and unit test passing.
- Every re-rendered SVG has been looked at.

## Checks
`npm run typecheck`, `npm run build`, `npm test`, `npm pack --dry-run`

## Risks
- Changing the guillotine tree can change cut counts and therefore which layout wins in existing vectors; any changed vector must be justified.
- The diagram renderer comes from the /diagram skill, which the Codex worker may need pointed to (`mmd2svg <name>.mmd`, per `docs/diagrams/README.md`).

## Assumptions to confirm
- File list and the `tests/sheet.test.ts` line come from a read-only lookup, not from the task file.

## Out of scope
- Pushing, tagging, publishing to npm.
- Anything beyond the six steps.

## Run log
### 1. Delegated (2026-12-09)
Brief captured from the session by /orc-delegate; no planner. Approved on the delegate card.
### 2. Implementer started (2026-12-09)
Requested codex gpt-6.1-terra, medium (user pick). Dispatch ctx_e55fecc8cd3a. Usage before: codex session 37%, weekly 99%.
### 3. Implementer report (2026-12-09)
- STATUS: done
- PHASES: P1, luna_phase_1 (gpt-6-luna medium), completed. Orchestrator requested gpt-6.1-terra medium. Worker says runtime identity is unverified.
- FILES CHANGED: src/sheet.ts, tests/sheet.test.ts, vectors/sheet/kerf-consumes-edge.json (new), README.md, docs/CODES.md, docs/ARCHITECTURE.md, CHANGELOG.md, docs/diagrams/{optimizer-pipeline,part-lifecycle,sheet-buying-loop}.{mmd,svg}
- CHECKS RUN: focused tests 22 passed; typecheck, build, npm test (130 passed), npm pack --dry-run, git diff --check passed; lint unavailable
- DEVIATIONS: no commit (workers never commit)
- OPEN ISSUES: SVG titles look faint when the dark palette is shown on white
- Coordinator note: with empty sheet stock, optimizeSheets now returns early and also drops the invalid-plan warnings, while optimizeBoards still emits them (no-stock, invalid-plan, ...).
- cost: stage=implement harness=codex model=gpt-6.1-terra/medium time=12m17s usage=+4% session
### 4. Review started (2026-12-09)
Reviewer antigravity gemini-4-neon high, dispatch ctx_926b6ddfac60. Decided before the review: with empty sheet stock, restore the invalid-plan warnings so sheets match boards (no-stock plus invalid-plan, no oversize). Usage before: Gemini weekly 77%, five-hour 13%.
### 5. Review round 1 (2026-12-09)
Verdict: fixes-needed (3 major, 2 minor). Typecheck, build, 130 tests and npm pack --dry-run passed for the reviewer. SVGs not checked visually (XML only). Nothing dropped.
- F1 major bug root=plan src/sheet.ts:107 empty sheet stock drops invalid-plan warnings -> remove early return, skip only oversize and the buying loop; update test, docs/CODES.md, CHANGELOG, optimizer-pipeline and part-lifecycle diagrams (also fix the missing None edge and the uncoloured SS node)
- F2 major docs root=model docs/CODES.md:25 no-stock listed as emitted by the project optimizer, which only forwards it -> revert to "Board and sheet optimizers"
- F3 major test root=model tests/sheet.test.ts:38 repro test still passes with the packer fix reverted; the below-part sliver path is untested -> rename it and add a three-part case where guillotine wins
- F4 minor conv root=model src/sheet.ts:84 isValidPacked hardcodes layout 'guillotine' -> pass the layout in
- F5 minor conv root=skill CHANGELOG.md, README.md, docs/ARCHITECTURE.md are CRLF in the working tree -> normalize to LF
- cost: stage=review harness=antigravity model=gemini-4-neon/high time=6m7s usage=+3% session, +1% weekly
### 6. Fixes chosen and sent (2026-12-09)
Apply all (F1-F5). Decided by the implement session after the coordinator stopped without answering and delegated the choice. Sent to the implementer (ctx_e55fecc8cd3a). Usage before: codex session 1%, weekly 0%.
### 7. Fix report (2026-12-09)
STATUS partial. F1-F5 implemented by luna_fix_1 (gpt-6-luna medium, runtime unverified). Typecheck, build, npm test (131), npm pack --dry-run and git diff --check passed; the new test was shown to fail with the packer fix reverted. Open: the two regenerated SVGs were not inspected visually (no browser host). The coordinator later confirmed the owner chose all five fixes.
cost: stage=fixes harness=codex model=n/a time=6m45s usage=+6% session, +1% weekly
### 8. Re-review started (2026-12-09)
Same Antigravity reviewer, scoped to the fix diff plus a visual check of the three changed SVGs.
### 9. Re-review result (2026-12-09)
Verdict: clean. F1-F5 verified with no new findings. Typecheck, build, npm test (131), npm pack --dry-run and git diff --check passed. All three changed SVGs were rendered and inspected; light mode was not screenshotted separately.
- cost: stage=review harness=antigravity model=gemini-4-neon/high time=2m44s usage=+0% session
### 10. Completed (2026-12-09)
Built: the guillotine packer emits a valid cut tree for kerf-or-narrower slivers and candidates that fail verification are never ranked; empty sheet stock reports no-stock plus invalid-plan without oversize, matching boards; docs, changelog and three diagrams updated; new vector vectors/sheet/kerf-consumes-edge.json and tests.
Review: 2 rounds, 5 findings, all fixed. Open issues: none (lint is not configured).
Cost summary (size L): plan n/a (session brief); implement codex gpt-6.1-terra/medium 12m17s, +4% codex session; review 1 antigravity gemini-4-neon/high 6m7s, +3% session; fixes codex 6m45s, +6% codex session; review 2 antigravity 2m44s, +0% session. Total worker time 27m53s.
<!-- run-log-end -->
