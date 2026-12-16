# cutlist-core

`cutlist-core` optimizes board and sheet cutlists and independently verifies every plan. It is a pure TypeScript library with no user interface, built for any JavaScript program that needs cutlist math. See [VISION.md](VISION.md) for the full picture.

> **AI disclosure:** This software was built with AI assistance under human design and review. Found a problem? Please report it.

**Status: early 0.x release.** The core library, independent verifiers, unit helpers, golden vectors, and build/test tooling are implemented in this repository.

## Install

Install the package:

```sh
npm install @chefmooon/cutlist-core
```

Requires Node.js `>=20` at runtime.

## Usage

```ts
import {
  UM_PER_INCH,
  umFromInches,
  optimizeBoards,
  optimizeSheets,
  optimizeProject,
  formatCutCsv,
  type BoardProblem,
  type SheetProblem,
  type ProjectProblem,
} from '@chefmooon/cutlist-core';

const boardProblem: BoardProblem = {
  parts: [{ id: 'rail', name: 'Rail', length: umFromInches(24), quantity: 2 }],
  stock: [{ id: 'pine-8ft', name: '8ft Pine', length: umFromInches(96), price: 1200 }],
  kerf: UM_PER_INCH / 8, // 1/8" kerf in micrometers (3175)
  trim: umFromInches(1),
};

const boardResult = optimizeBoards(boardProblem);
if (!boardResult.verification.valid) {
  throw new Error(boardResult.verification.errors.map(e => e.message).join('; '));
}

const sheetProblem: SheetProblem = {
  parts: [
    {
      id: 'panel',
      name: 'Panel',
      length: umFromInches(24),
      width: umFromInches(18),
      quantity: 2,
      grainLocked: true,
    },
  ],
  stock: [
    {
      id: 'ply-4x8',
      name: '3/4" Plywood 4x8',
      length: umFromInches(96),
      width: umFromInches(48),
      price: 6500,
    },
  ],
  kerf: UM_PER_INCH / 8,
  trim: umFromInches(0.5),
  layout: 'cheapest',
};

const sheetResult = optimizeSheets(sheetProblem);

const projectProblem: ProjectProblem = {
  materials: [
    { id: 'pine', name: 'Pine', kind: 'board', problem: boardProblem },
    { id: 'plywood', name: 'Baltic Birch', kind: 'sheet', problem: sheetProblem },
  ],
};

const projectResult = optimizeProject(projectProblem);
const csv = formatCutCsv({ kind: 'project', problem: projectProblem, result: projectResult });
```

`cutRows` returns the same cut data as plain objects, so an app can add its own columns:

```ts
import { cutRows } from '@chefmooon/cutlist-core';
const rows = cutRows({ kind: 'project', problem: projectProblem, result: projectResult });
const labeled = rows.map(row => ({ ...row, workshop: 'Main' }));
```

## Design rules

- **Plain JSON:** public inputs and results are JSON-serializable, with no classes, functions or Map values.
- **Integer units:** measures are integers in one unit chosen by the caller, so results do not depend on floating-point behavior.
- **Golden vectors:** shared JSON test vectors (input with expected output) define correct behavior, so a port or wrapper can be checked against the same files.
- **Bounded, non-throwing validation:** optimizers and verifiers validate inputs and return `invalid-input` errors instead of throwing, with a per-part `quantity` cap of `10,000`.
- **Stable diagnostics:** optimizers and verifiers emit documented warning and verification error codes ([codes](docs/CODES.md)); callers should branch on `code` rather than message text. Parts missing a usable width or length receive per-part `missing-width` / `missing-length` diagnostics while remaining parts are optimized, and verification reports `valid: false`.
- **Explicit shared stock:** projects may define optional `stockPools` and opt material stock into a pool with `poolId`; matching stock ids alone do not share inventory. Pooled stock entries must not declare their own `ownedQuantity` or `quantityLimit`, and a material may reference each pool at most once. `poolId` is a project-only field: standalone board and sheet optimizers validate it as a non-empty string, then ignore it when planning.
- **Order-based pool allocation:** pooled owned stock and purchase limits are consumed in project material array order. `ProjectResult.pools` reports usage, and `verifyProjectPools` independently checks that report and the aggregate pool limits; its diagnostics are listed in [codes](docs/CODES.md). Check pooled material plans through the `optimizeProject` result and `verifyProjectPools`: each material is verified against a copy with the pool's remaining owned and limit counts, so checking it alone against the original material can report `owned-stock-exceeded`.

## Behavior notes

- **Partial plans:** both optimizers return plans for what fits, with `oversize` warnings for parts that fit no stock and `capacity` (and `missing-price` when applicable) warnings when parts that do fit are left over because stock ran out; `verification.valid` is false whenever a requested part is not placed, so check it before using a result. Board planning tries cheaper stock sizes and merges compatible boards, then ranks candidates by unplaced parts, cost, unknown cross-section fits, waste, and plan count. Sheet planning ranks one-sheet trials by marginal cost per placed area, with deterministic tie-breaks. For each material, an improved result is kept when it places at least as many parts and costs no more, with either placed count or cost strictly better; when both tie, board plans must not increase unknown fits and must reduce unknown fits or waste, while sheet plans must reduce waste. Cheaper or higher-placement results may have more waste. Projects use a separate rule: aggregate unplaced count, cost, board waste, and sheet waste must all be no worse, with at least one strictly better. This remains a heuristic, not a guaranteed optimum.
- **Price:** missing or 0 means the stock cannot be bought; only owned quantity is used.
- **Trim:** board `trim` is reserved once per board; sheet `trim` is taken from each of the four edges.
- Sheet `thickness` is informational and not used for fitting.
- `stockCount` is always 1 in 0.x; verifiers reject other values.

## Development

Requires Node.js `>=22` for development and build tooling (the built library targets Node.js `>=20`).

```sh
npm install
npm run typecheck
npm run build
npm test
npx vitest run tests/benchmark.test.ts
UPDATE_BENCHMARK=1 npx vitest run tests/benchmark.test.ts
npm run test:watch
npm pack --dry-run
```

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and follow [AGENTS.md](AGENTS.md). Check changes against the [vision](VISION.md) and [strategy](STRATEGY.md), and update the relevant documentation.

## Documentation

- [Vision](VISION.md): what the library is and refuses.
- [Strategy](STRATEGY.md): what is wanted now.
- [Roadmap](docs/ROADMAP.md): planned work by version.
- [Optimizer notes](docs/optimizer-notes.md): measurement, improvements, and lessons.
- [Architecture](docs/ARCHITECTURE.md): the library shape and component boundaries.
- [Diagrams](docs/diagrams/README.md): request and result shapes, and how the optimizers work.
- [Codes](docs/CODES.md): stable warning and verification error codes and wording rules.
- [Releasing](docs/RELEASING.md): manual pre-publish steps before tagging a release.
- [Changelog](CHANGELOG.md): what shipped.
- [Contributing](CONTRIBUTING.md) and [security](SECURITY.md).

## License

Licensed under the [MIT License](LICENSE).
