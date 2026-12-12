You are reviewing the cutlist calculation in cutlist-core (a TypeScript library, vitest, tsup, no runtime dependencies). Your job is to find real defects and high-value improvements in how cut plans are calculated (board and sheet optimisation, mixing of stock, shared stock pools, scoring, units and rounding, and the verification of plans), and report them with evidence. Output is a report only.

## Hard rules
- Do not modify any existing file. The only file you may create is
  docs/plans/cutlist-calc-review/cutlist-calc-review-report.md (the folder already exists or you create it).
- No git write commands, no package installs, no commits, no push, tag or publish.
- Allowed commands: read-only git (status, log, rev-parse, diff, blame), `npm run typecheck`
  (it is `tsc --noEmit` and writes nothing), and `npx vitest run --maxWorkers=2 <test file path>`
  for one test file at a time. Never run `npm run build` (it writes dist/), never pass `-u` or
  `--update`, `--coverage`, or `--watch`, never run `npm test` without a file path (the benchmark
  test is included in it and is heavy), and never start watch mode or servers. There is no lint script.
- Machine limit: always pass `--maxWorkers=2`; it overrides the vitest default, which has no limit set.
- Before anything else, record the branch, `git log -1 --format=%h` and whether
  `git status --porcelain` is empty. If the tree is not clean, note the changed files at the top of
  the report and continue. Expected start: branch dev, commit 97ad164, clean.

## Scope
In scope (all under src/):
- board.ts (optimizeBoards, optimizeBoardsMode, marginal), sheet.ts (optimizeSheets, optimizeSheetsMode, areaCompare),
  project.ts (optimizeProject), units.ts, validate.ts, verify-board.ts, verify-sheet.ts, verify-pools.ts,
  output.ts (cutRows, formatCutCsv, formatResultJson), types.ts, index.ts. About 1570 lines in total.
- tests/ and tests/benchmark/ as evidence of what is checked, and tests/benchmark/baseline.json as the recorded benchmark baseline.
There are no external runtime packages, so there is no package boundary.
Out of scope: build and CI config, README prose, npm publishing. Report an out-of-scope problem only if an in-scope code path triggers it.
Focus: the calculation. Is the layout correct and as efficient as it reasonably can be (waste, number of boards or sheets, cost), are kerf, grain or rotation, offcuts, rounding and integer-unit handling right, are edge cases (empty input, a part larger than all stock, ties, zero or negative values, very large inputs) handled, is the result deterministic, and does verification actually catch wrong plans.

## Read first (you, directly)
1. VISION.md and STRATEGY.md. VISION.md has the sections: "A plan is only returned with its verification",
   "The caller owns every number", "The core is plain data in, plain data out", "The library depends on nothing from its users",
   "Small and honest", "Scope". STRATEGY.md has: "Current focus", "Bets" (with "Ship schemas and vectors" and
   "Support PlankPlan Studio's adoption"), "Not now", "Change triggers", "Current facts".
   A recommendation aligns if it supports a VISION.md principle or a "Bets" item. It conflicts if it breaks a
   VISION.md principle or is listed under "Not now". Mark conflicting recommendations "conflicts with vision" and
   name the principle or line. Do not drop them silently.
2. AGENTS.md (section "Project boundaries": plain JSON, integer measures, verification always returned),
   docs/ARCHITECTURE.md section "4. Boundaries and invariants", and docs/CODES.md sections "Wording rules",
   "PlanWarningCode table" and "VerificationErrorCode table" (implemented in src/types.ts).
Do not read other docs unless a finding needs them. Skip anything already planned or done under docs/plans/
(cutlist-0-1-1, cutlist-behaviour-fixes, cutlist-core-extraction, cutlist-core-roadmap, cutlist-followup-fixes,
cutlist-robust-codes, shared-stock-pools); glance at their folder names only, and open one only to check that a
finding is not already covered.

## Context-gathering pattern (mandatory)
Your time is expensive. Use cheap subagents for breadth, and read code yourself only where judgment is needed.

Step 1, breadth, delegated: spawn subagents on model gpt-6.1-terra at medium effort, in parallel, one narrow
question each, limited to the in-scope paths above. Each scout returns at most 15 entries, each in this exact format:
  path:startLine-endLine | signature or symbol | core|peripheral | one-line reason
No opinions, verdicts or correctness summaries. Scouts (at most four):
  a. Board packing: functions in board.ts that choose, order, place, cut or score (including marginal and optimizeBoardsMode), with line ranges.
  b. Sheet packing: the same for sheet.ts (including areaCompare and optimizeSheetsMode), plus any shared helper both use.
  c. Project and pools: project.ts and verify-pools.ts functions that allocate stock across pools or combine board and sheet results, and units.ts conversions and rounding sites.
  d. Verification and tests: functions in verify-board.ts, verify-sheet.ts and validate.ts that check geometry, kerf, counts or totals; test files with the src modules each imports; calculation modules no test imports directly.

Step 2, depth, you: from the scout lists, read the `core` entries that decide correctness of the cut layout and
its cost. Read the given line ranges, not whole files. Do not re-search what scouts located. If a scout result
looks wrong or thin, say so and spot-check it yourself. Budget: read at most about 40 line ranges directly;
past that, stop and list the rest under "Not reviewed".

Step 3, verify: confirm each defect by reading the actual code path and, where cheap, by running
`npx vitest run --maxWorkers=2 tests/<one file>.test.ts` on one file. You may also reason with small hand-worked inputs
written in the report. Every finding, confirmed or suspected, needs a file and line citation.

## What to look for
- Correctness: overlapping or out-of-bounds placements, kerf applied twice or not at all, rotation or grain rules broken, parts dropped or duplicated, quantity mismatches, wrong waste or cost totals, rounding and integer-unit errors, unit conversion drift.
- Optimality: layouts that waste material a simple change would save, greedy choices that a cheap lookahead or reordering would improve, stock-selection and mixing logic (marginal) that picks a worse set than an easy alternative, tie-breaking that is unstable or arbitrary, performance cliffs on large inputs. Ground every optimality claim in a worked example with numbers.
- Robustness: empty or degenerate input, parts larger than all stock, zero, negative or non-integer values, limits and overflow, pool exhaustion, pinned stock.
- Verification: wrong plans that verifyBoardPlan, verifySheetPlan or verifyProjectPools would accept; checks that duplicate calculation code and could drift from it.
- Determinism and API honesty: output order, ids, and the warning and error codes matching docs/CODES.md.
- Test gaps on critical paths, and improvement opportunities that fit the vision.

## Severity
- Critical: invalid or unsafe cut plans returned as valid, or a crash on ordinary input.
- High: wrong totals or clearly avoidable material waste in a core path; verification accepting a wrong plan.
- Medium: edge-case failure, unstable or arbitrary result, a missing test on a critical path.
- Low: polish, minor inconsistency, small maintainability cost.

## Report format
Write docs/plans/cutlist-calc-review/cutlist-calc-review-report.md:
0. Header: branch, commit, clean or not, your model and effort, and (if any) the note that you could not spawn scouts on gpt-6.1-terra.
1. Summary: five lines at most.
2. Findings, ranked by severity. Each item: id, title, category, severity; evidence (file, line range, minimal snippet or behaviour);
   why it matters (user-visible impact); suggested fix in two or three sentences;
   confidence: confirmed or suspected (cited, with what would confirm it);
   vision fit: aligns, neutral, or conflicts with vision (name the principle).
3. Improvement ideas, at most 5, each with value and size (S, M, L).
4. Not reviewed: what you deliberately skipped and why.
5. Efficiency log: subagents spawned (count, model and effort actually used, one line per question); files and line
   ranges read directly, with the count; commands run and results; anything a scout missed or got wrong; what you would change in this prompt.
6. Appendix: the raw scout returns, unedited, one block per scout.

## Rules
- Plain, exact, evidence-first. No speculation presented as fact.
- If the scope is larger than you can cover, stop at the highest-value areas and list the rest under "Not reviewed".
- If you cannot spawn subagents on gpt-6.1-terra, say so in the header and continue with the cheapest available alternative.
- Machine limits: `--maxWorkers=2` on every vitest run, one test file per run.
