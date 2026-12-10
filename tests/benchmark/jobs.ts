import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BoardProblem, ProjectProblem, SheetProblem } from '../../src/index.js';

export type BenchmarkJob = { expectedVerification?: boolean } & (
  | { id: string; kind: 'board'; input: BoardProblem }
  | { id: string; kind: 'sheet'; input: SheetProblem }
  | { id: string; kind: 'project'; input: ProjectProblem }
);

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
function vector<T>(category: string, name: string): T {
  const data = JSON.parse(readFileSync(resolve(root, 'vectors', category, `${name}.json`), 'utf8')) as { input: T };
  return data.input;
}

const board = (parts: BoardProblem['parts'], stock: BoardProblem['stock'], extras: Partial<BoardProblem> = {}): BoardProblem => ({ parts, stock, kerf: 1, trim: 0, ...extras });
const sheet = (parts: SheetProblem['parts'], stock: SheetProblem['stock'], extras: Partial<SheetProblem> = {}): SheetProblem => ({ parts, stock, kerf: 1, trim: 0, ...extras });

export const jobs: BenchmarkJob[] = [
  { id: 'bookshelf', kind: 'board', input: board([{ id: 'shelf', length: 900, quantity: 6 }, { id: 'side', length: 1800, quantity: 2 }], [{ id: '8ft', length: 2400, price: 800 }, { id: '6ft', length: 1800, price: 620 }]) },
  { id: 'cabinet-face-frames', kind: 'board', input: board([{ id: 'stile', length: 760, quantity: 8, crossSection: { width: 64, thickness: 19 } }, { id: 'rail', length: 610, quantity: 8, crossSection: { width: 64, thickness: 19 } }], [{ id: 'maple-8ft', length: 2438, width: 102, thickness: 19, price: 750 }]) },
  { id: 'mix-1800', kind: 'board', input: board([{ id: 'part', length: 400, quantity: 3 }], [{ id: 'A', length: 960, price: 1000 }, { id: 'B', length: 480, price: 600 }]) },
  { id: 'owned-and-limited', kind: 'board', input: vector<BoardProblem>('board', 'owned-and-limited-mix') },
  { id: 'board-foot-walnut', kind: 'board', input: vector<BoardProblem>('board', 'basic-board-foot') },
  { id: 'quarter-turn-cross-section', kind: 'board', input: vector<BoardProblem>('board', 'cross-section-quarter-turn') },
  { id: 'near-capacity-part', kind: 'board', input: board([{ id: 'near-limit', length: 2399, quantity: 1 }], [{ id: '8ft', length: 2400, price: 900 }]) },
  { id: 'oversize-part', kind: 'board', expectedVerification: false, input: board([{ id: 'too-long', length: 2401, quantity: 1 }], [{ id: '8ft', length: 2400, price: 900 }]) },
  { id: 'many-parts-5-stocks', kind: 'board', input: board(Array.from({ length: 100 }, (_, i) => ({ id: `part-${i}`, length: 300 + (i % 9) * 25, quantity: 1 })), Array.from({ length: 5 }, (_, i) => ({ id: `stock-${i}`, length: 2400 - i * 200, price: 600 + i * 75 }))) },
  { id: 'cabinet-carcass-4x8-4x4', kind: 'sheet', input: vector<SheetProblem>('sheet', 'basic-guillotine') },
  { id: 'owned-offcut-sheet', kind: 'sheet', input: vector<SheetProblem>('sheet', 'strips-multi-sheet') },
  { id: 'grain-locked-doors', kind: 'sheet', input: sheet([{ id: 'door', length: 1800, width: 450, quantity: 4, grainLocked: true }], [{ id: '4x8', length: 2440, width: 1220, price: 700 }]) },
  { id: 'strips-mode', kind: 'sheet', input: vector<SheetProblem>('sheet', 'simplest-cuts-strips') },
  { id: 'area-vs-count', kind: 'sheet', input: sheet([{ id: 'small', length: 100, width: 100, quantity: 4 }, { id: 'large', length: 1000, width: 1000, quantity: 1 }], [{ id: 'Small', length: 500, width: 500, price: 100 }, { id: 'Large', length: 1200, width: 1200, price: 1000 }]) },
  { id: 'mixed-board-and-sheet', kind: 'project', input: vector<ProjectProblem>('project', 'mixed-board-and-sheet') },
  { id: 'shared-pool-two-materials', kind: 'project', input: vector<ProjectProblem>('project', 'shared-pool') },
];

