# cutlist-core Architecture

**Status: early 0.x release (`0.1.1` published to npm).** The library code, independent verifiers, output formatters, unit helpers, golden vectors, and build/test tooling are extracted and implemented in this repository. Version 0.1.0 was released by hand, without a version tag; 0.1.1 was published from a tag with provenance.

## 1. Shape

A single pure TypeScript package, `@chefmooon/cutlist-core`, with no runtime dependency on any application. Plain data goes in and plain data comes out ([VISION.md](../VISION.md), "The core is plain data in, plain data out").

## 2. Components

| Component | Module | Owns | Must not |
|---|---|---|---|
| Public entry | `src/index.ts` | Re-exporting the public functions, unit constants/helpers, and types | Expose internal helpers or application-specific types |
| Core types | `src/types.ts` | Flat, JSON-serializable input, plan, warning, verification, and result types; integer measures in one caller-chosen unit | Import application models, 3D design schema, or persistence types |
| Unit helpers | `src/units.ts` | `UM_PER_INCH`, inch/millimeter/micrometer conversions, and integer `boardFootPrice` calculation | Use floating-point cutlist measures outside explicit conversion helpers |
| Input validation | `src/validate.ts` | Structural and integer-range validation for board, sheet, and project inputs, including the `10,000` per-part quantity cap; permits missing part dimensions for per-part diagnostics | Mutate caller inputs or hide invalid fields |
| Linear optimizer | `src/board.ts` | Cutting parts from boards (`optimizeBoards`); tries stock orderings, downgrades boards and merges compatible pairs, then ranks candidates by unplaced parts, cost, unknown section fits, waste length, plan count, and first found; redistributes the last bin into two earlier bins before truncating at availability; skips parts without usable length with `missing-length`, returns partial plans when parts are oversize or stock runs out, and keeps the improved result when it places at least as many parts and costs no more, with either strictly better, or both tied and unknown section fits no greater with either unknown fits or waste lower; returns embedded verification | Look up prices, perform I/O, or skip `verifyBoardPlan` |
| Sheet optimizer | `src/sheet.ts` | Cutting parts from sheets (`optimizeSheets`) using guillotine and strip layouts (`cheapest` / `simplestCuts`); tries a horizontal-first guillotine variant in the improved run; ranks trials by marginal cost per placed area using integer-exact comparisons, then by more placed area, fewer cuts, strips, smaller stock area, and stock id; keeps the improved result when it places at least as many parts and costs no more, with either strictly better, or both tied and waste lower; skips parts without usable width or length with `missing-width` / `missing-length`, and returns embedded verification | Look up prices, perform I/O, or skip `verifySheetPlan` |
| Board verifier | `src/verify-board.ts` | Independently verifying board plans (`verifyBoardPlan`: quantities, lengths, cross-section fit, offcuts, inventory, and costs); reports missing dimensions and distinct cut-length mismatches; keeps its own price function on purpose, separate from the optimizer's | Import optimizer modules; shared validation and unit helpers are allowed |
| Sheet verifier | `src/verify-sheet.ts` | Independently verifying sheet plans (`verifySheetPlan`: quantities, bounds, grain lock, guillotine cut tree, overlaps, areas, inventory, and costs); reports missing part width or length | Import optimizer modules; shared validation and unit helpers are allowed |
| Multi-material wrapper | `src/project.ts` | Orchestrating mixed board and sheet materials (`optimizeProject`); comparing legacy and improved project runs and keeping the improved run only when aggregate unplaced count, cost, board waste, and sheet waste do not increase and at least one improves; applying explicit stock-pool allocations in material array order; aggregating total cost, warnings, pool usage, and verification | Bypass per-material verification or share stock implicitly by matching stock ids |
| Project pool verifier | `src/verify-pools.ts` | Independently verifying shared pool usage and its public report (`verifyProjectPools`), including owned quantity and purchase limits | Import optimizer modules (shared validation and unit helpers are allowed) or infer sharing from matching stock ids |
| CSV/JSON output | `src/output.ts` | Serializing board, sheet, and project plans/results (`cutRows`, `formatCutCsv`, `formatResultJson`) | Write files or touch storage |
| Golden vectors | `vectors/` | Shared JSON inputs and expected outputs covering board, sheet, project, and verification-failure cases | Depend on a particular implementation language |

Warning and verification error codes and their message wording rules are cataloged in [CODES.md](CODES.md).

See the [diagrams](diagrams/README.md) for data shapes, call flow and optimizer behaviour.

## 3. Key flow

1. The caller passes parts, stock, prices, and settings as plain JSON-serializable data.
2. `optimizeBoards`, `optimizeSheets`, or `optimizeProject` validates input and computes plans. A project may declare `stockPools` and reference them explicitly with material stock `poolId` values; the wrapper allocates each pool's remaining owned quantity and purchase limit in material array order. Each pooled material plan is verified against a copy of its material problem filled with those remaining counts, so check it through the project result and `verifyProjectPools`; verifying it alone against the original material can report `owned-stock-exceeded`.
3. Board and sheet plans delegate to their independent verifiers (`verifyBoardPlan` / `verifySheetPlan`). Project results additionally delegate pool usage and reported totals to `verifyProjectPools` in `src/verify-pools.ts`.
4. Every result embeds its `verification` outcome (`{ valid, errors }`). A plan that fails verification is reported as failed and never presented as valid. Board and sheet optimizers keep the plans for the parts they could place; the embedded verification fails when any requested part is missing. Stock is not shared implicitly when stock ids happen to match.

## 4. Boundaries and invariants

- Dependencies point from the application to the library, never the reverse. The library has no knowledge of React, the DOM, 3D design types or persistence.
- No network access, storage or global state; the caller owns every number.
- Public inputs and results contain no classes, functions or Map values.
- The public API stays small; every export is a promise.

## 5. Known gaps

- Version 0.1.0 was published manually without provenance; the tag-triggered workflow published 0.1.1 with provenance.
- Adoption by PlankPlan Studio (replacing its embedded cutlist logic with `@chefmooon/cutlist-core`) is under way and not yet complete. Version 0.2.0 waits until PlankPlan Studio runs on the library.
- Board pair merging is bounded to the eight top downgraded orders and runs only when a result has at most 64 boards. Goal options are planned for 0.2.0.
