# Optimizer notes

See the [changelog](../CHANGELOG.md), [architecture](ARCHITECTURE.md), and
[0.1.1 plan](plans/cutlist-0-1-1/cutlist-0-1-1-orc-plan.md) for details.

## How to measure

Run `npx vitest run tests/benchmark.test.ts`. To update the baseline after
reviewing and accepting the current results, run
`UPDATE_BENCHMARK=1 npx vitest run tests/benchmark.test.ts` (PowerShell:
`$env:UPDATE_BENCHMARK="1"; npx vitest run tests/benchmark.test.ts`, then
remove the environment variable). Review the baseline diff before committing.
Every job must place at least as many parts and cost no more than baseline;
at equal cost, waste must not increase (for projects, neither board nor sheet
waste may increase). Verification must match the job expectation and runtime
must be below 2000 ms. Runtime is measured, not compared to baseline.

## Done in 0.1.1

Board mixing downgrades each ordering and merges pairs in the eight best
orderings, only when there are at most 64 boards. It checks the first sorted
target option; the plan records a match with all-targets on 2000 random inputs.
Sheets select trials by marginal cost per placed area. Benchmark costs changed:

| Job | Before | After |
| --- | ---: | ---: |
| mix-1800 | 1800 | 1600 |
| area-vs-count | 1100 | 1000 |
| bookshelf | 4000 | 3640 |

These were the only jobs with changed non-runtime metrics in this baseline.

## Rules to keep

Keep the original algorithm: per material, a candidate must have no more
unplaced parts and no greater cost, and improve either. When both tie, board
selections must not increase unknown section fits and must reduce unknown fits
or waste; sheet selections must reduce waste. Board candidates rank by unplaced
parts, cost, unknown section fits, waste, then plan count. At project level,
unplaced, cost, board waste and sheet waste must all be no worse and at least one must improve. Compare integer quantities
exactly; sheet cost per area uses BigInt cross multiplication. Every result
carries independent verification, including failures.

## Lessons

Several first-draft tests passed with their feature broken. Check that each new
test fails under a targeted mutation. One sheet test was masked by fallback to
the original result when aggregate results were equal.

## Still to try

Guillotine split direction was deliberately left out of 0.1.1. Goal options
such as bigger offcuts or fewer cuts remain ideas; consult the
[roadmap](ROADMAP.md) for scheduled work.
