# cutlist-core Architecture

**Status: planned.** No library code exists in this repository yet. Every component below is planned unless it says otherwise; nothing here describes shipped behavior. The code is to be extracted from PlankPlan Studio, as set out in [STRATEGY.md](../STRATEGY.md).

## 1. Shape

A single pure TypeScript package, `@chefmooon/cutlist-core`, with no runtime dependency on any application. Plain data goes in and plain data comes out ([VISION.md](../VISION.md), "The core is plain data in, plain data out").

## 2. Components (all planned)

| Component | Owns | Must not |
|---|---|---|
| Core types | Narrow, JSON-serializable input and result types; integer measures in one caller-chosen unit | Import application models, 3D design schema or persistence types |
| Linear optimizer | Cutting parts from boards (one-dimensional stock) at minimum cost | Look up prices or perform I/O |
| Sheet optimizer | Cutting parts from sheets (two-dimensional stock) at minimum cost | Look up prices or perform I/O |
| Verifier | Independently checking a plan against its input; part of the public API | Share code paths with an optimizer that would let it repeat the optimizer's mistakes |
| CSV/JSON output | Serializing plans and results to CSV and JSON | Write files or touch storage |
| Golden vectors | JSON input with expected output covering board, sheet and verification-failure cases | Depend on a particular implementation language |

## 3. Key flow (planned)

1. The caller passes parts, stock, prices and settings as plain data.
2. An optimizer returns a plan.
3. The verifier checks the plan, and the result carries the verification outcome. A plan that fails verification is reported as failed and never presented as valid.

## 4. Boundaries and invariants

- Dependencies point from the application to the library, never the reverse. The library has no knowledge of React, the DOM, 3D design types or persistence.
- No network access, storage or global state; the caller owns every number.
- Public inputs and results contain no classes, functions or Map values.
- The public API stays small; every export is a promise.

## 5. Known gaps

- No code, build or test tooling exists yet.
- The public type set is not yet defined.
- Golden vectors are not yet written.
