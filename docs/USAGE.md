# Usage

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
