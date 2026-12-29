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

## Board redistribution

In the improved run, when stock availability would truncate packed bins, the optimizer can redistribute the last bin into two earlier bins. It considers at most 16 earlier bins and unions of at most 14 pieces. If no valid split is found, it falls back to the existing truncation; legacy mode is unchanged. It is skipped when nothing is available or the total length cannot fit the available boards, does not repeat splits of identical pieces or identical unions that already failed, and examines at most 200,000 splits (counting each bin pair and each split mask) per optimizer call.

## Horizontal-first sheet packing

The improved run tries a horizontal-first guillotine layout and keeps it only
when it packs strictly more area than the vertical-first layout for the same stock.
Every candidate is independently verified; legacy and simplest-cuts runs are unchanged.
Because this per-sheet choice can lose over a whole plan, a vertical-only improved
run is also compared, and the horizontal run replaces it only when it is better.

## Rules to keep

Keep the original algorithm: per material, a candidate must have no more
unplaced parts and no greater cost, and improve either. When both tie, board
selections must not increase unknown section fits and must reduce unknown fits
or waste; sheet selections must reduce waste. Board candidates rank by unplaced
parts, cost, unknown section fits, waste, then plan count. At project level,
unplaced, cost, board waste and sheet waste must all be no worse and at least one must improve,
except that when unplaced and cost tie, fewer unknown section fits wins and more loses. Compare integer quantities
exactly; sheet cost per area uses BigInt cross multiplication. Every result
carries independent verification, including failures.

## Lessons

Several first-draft tests passed with their feature broken. Check that each new
test fails under a targeted mutation. One sheet test was masked by fallback to
the original result when aggregate results were equal.

### Stack depth (F9)

Measured on Node.js v22.23.1 with stock `{ id: 's', width: 1, length: 10000,
price: 1 }`, part `{ id: 'p', width: 1, length: 1, quantity: 10000,
grainLocked: true }`, `kerf: 0`, `trim: 0`. The `simplestCuts` construction path
threw `RangeError: Maximum call stack size exceeded` in `buildStrip`'s `cross`
(55.0 ms in the final run); independent verification of the hand-built 9999-cut
chain threw the same error in `visit` (12.2 ms); native `JSON.stringify` through
`formatResultJson` threw the same error (132.7 ms); and the record-only
`cheapest` guillotine probe threw it after 2006.3 ms. `cutCount` completed with
9999 in the final run (5.2 ms), but overflowed in earlier runs (2.0 ms); its
result varied between runs. No exact maximum depth was found. All cases were
below their 60 s timeout. P2 uses iterative construction, verification,
counting, and result serialization. Compact serialization handles the
9999-cut chain; pretty indentation of that structure exceeds JavaScript's
maximum string length in both this serializer and native `JSON.stringify`, so
the deep-chain regression uses `indent: 0`. Native formatting is retained at
every supported indent for results whose JSON string fits. The `cheapest`
guillotine path now links open offcuts to their parent cut node instead of
recursing in `replaceTree`, so the 10,000-piece probe completes without
overflowing the stack.

## Still to try

Goal options such as bigger offcuts or fewer cuts remain ideas; consult the
[roadmap](ROADMAP.md) for scheduled work.
