# cutlist-core

[![npm version](https://img.shields.io/npm/v/@chefmooon/cutlist-core)](https://www.npmjs.com/package/@chefmooon/cutlist-core)
[![CI](https://github.com/ChefMooon/cutlist-core/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ChefMooon/cutlist-core/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@chefmooon/cutlist-core)](LICENSE)

`cutlist-core` optimizes board and sheet cutlists and independently verifies every plan. It is a pure TypeScript library with no user interface, built for any JavaScript program that needs cutlist math.

[View the package on npm](https://www.npmjs.com/package/@chefmooon/cutlist-core)

> **AI disclosure:** This software was built with AI assistance under human design and review. Found a problem? Please report it.

**Status:** early 0.x release.

## Install

```sh
npm install @chefmooon/cutlist-core
```

Requires Node.js `>=20` at runtime.

## Usage

Two 24" rails from one 8 ft pine board, with a 1/8" kerf and 1" of trim. Measures are in micrometers here, and prices are in cents.

```ts
import { UM_PER_INCH, umFromInches, optimizeBoards } from '@chefmooon/cutlist-core';

const result = optimizeBoards({
  parts: [{ id: 'rail', name: 'Rail', length: umFromInches(24), quantity: 2 }],
  stock: [{ id: 'pine-8ft', name: '8ft Pine', length: umFromInches(96), price: 1200 }],
  kerf: UM_PER_INCH / 8,
  trim: umFromInches(1),
});

result.verification.valid; // true
result.totalCost; // 1200
result.plans[0].cuts.length; // 2
result.plans[0].wasteLength; // 1190625
```

See [Usage](docs/USAGE.md) for sheet goods, multi-material projects and CSV output.

## API

| Function | Purpose |
| --- | --- |
| `optimizeBoards`, `optimizeSheets` | Plan cuts for boards or sheet goods |
| `optimizeProject` | Plan several materials together, with optional shared stock pools |
| `verifyBoardPlan`, `verifySheetPlan`, `verifyProjectPools` | Check a result independently |
| `cutRows`, `formatCutCsv`, `formatResultJson` | Export results as rows, CSV or JSON |
| `umFromInches`, `umFromMillimeters`, `inchesFromUm`, `millimetersFromUm`, `UM_PER_INCH` | Convert units |
| `boardFootPrice` | Work out a board's price from a board-foot price |

Input and result types are exported too.

## How it behaves

- **Plain JSON and integer units:** inputs and results are JSON-serializable, and measures are integers in one unit that you choose.
- **No throwing on bad input:** optimizers and verifiers return `invalid-input` errors. Branch on the diagnostic [`code`](docs/CODES.md), not the message.
- **Check before use:** `verification.valid` is false whenever a requested part is not placed.
- **Heuristic:** plans are good, not guaranteed optimal.
- **Price:** stock with a missing or 0 price cannot be bought; only owned quantity is used.

See [Behavior](docs/BEHAVIOR.md) for the full design rules, ranking, shared stock pools and trim handling.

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
- [Usage](docs/USAGE.md): boards, sheets, projects and CSV output.
- [Behavior](docs/BEHAVIOR.md): design rules and how results are planned and checked.
- [Codes](docs/CODES.md): stable warning and verification error codes and wording rules.
- [Releasing](docs/RELEASING.md): manual pre-publish steps before tagging a release.
- [Changelog](CHANGELOG.md): what shipped.
- [Security](SECURITY.md): how to report a vulnerability.

## License

Licensed under the [MIT License](LICENSE).
