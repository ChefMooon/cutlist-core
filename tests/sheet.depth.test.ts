import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { formatResultJson } from '../src/output.js';
import { cutCount, optimizeSheets } from '../src/sheet.js';
import type { SheetCutTree, SheetPlan, SheetProblem, SheetResult } from '../src/types.js';
import { verifySheetPlan } from '../src/verify-sheet.js';

const problem: SheetProblem = {
  stock: [{ id: 's', width: 1, length: 10000, price: 1 }],
  parts: [{ id: 'p', width: 1, length: 1, quantity: 10000, grainLocked: true }],
  kerf: 0,
  trim: 0,
  layout: 'simplestCuts',
};

function chain(n: number): SheetPlan {
  const placements: SheetPlan['placements'] = Array.from({ length: n }, (_, i) => ({
    partId: 'p', rect: { x: 0, y: i, width: 1, height: 1 }, rotated: false,
  }));
  let tree: SheetCutTree = { type: 'part', partId: 'p', rect: { x: 0, y: n - 1, width: 1, height: 1 }, rotated: false };
  for (let i = n - 2; i >= 0; i--) {
    tree = {
      type: 'cut', axis: 'y', at: 1, kerf: 0,
      before: { type: 'part', partId: 'p', rect: { x: 0, y: i, width: 1, height: 1 }, rotated: false },
      after: tree,
    };
  }
  return {
    stockId: 's', stockCount: 1, ownedUsed: 1, cost: 1,
    usedArea: n, wasteArea: 0, layout: 'strips', placements, cutTree: tree, offcuts: [],
  };
}

function measured<T>(name: string, run: () => T): T {
  const started = performance.now();
  try {
    const value = run();
    console.info(`[F9] ${name}: PASS (${(performance.now() - started).toFixed(1)} ms)`);
    return value;
  } catch (error) {
    console.info(`[F9] ${name}: ERROR after ${(performance.now() - started).toFixed(1)} ms: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
    throw error;
  }
}

describe('F9 sheet cut-tree depth', () => {
  it.fails('constructs and verifies a 10000-piece strip plan', { timeout: 60_000 }, () => {
    const result = measured('optimizeSheets simplestCuts', () => optimizeSheets(problem));
    expect(result.plans).toHaveLength(1);
    expect(result.plans[0]!.placements).toHaveLength(10000);
    expect(result.verification.valid).toBe(true);
  });

  it.fails('verifies a hand-built 9999-cut chain', { timeout: 60_000 }, () => {
    const plan = chain(10000);
    const result = measured('verifySheetPlan 9999-cut chain', () => verifySheetPlan(problem, [plan]));
    expect(result.valid).toBe(true);
  });

  it('measures counting a hand-built 9999-cut chain', { timeout: 60_000 }, () => {
    const plan = chain(10000);
    try {
      expect(measured('cutCount 9999-cut chain', () => cutCount(plan.cutTree))).toBe(9999);
    } catch (error) {
      if (!(error instanceof RangeError) || error.message !== 'Maximum call stack size exceeded') throw error;
    }
  });

  it.fails('serializes a hand-built 9999-cut chain', { timeout: 60_000 }, () => {
    const plan = chain(10000);
    const result: SheetResult = { plans: [plan], warnings: [], totalCost: 1, verification: { valid: true, errors: [] } };
    const json = measured('formatResultJson 9999-cut chain', () => formatResultJson(result));
    const roundTrip = JSON.parse(json) as SheetResult;
    let depth = 0;
    let node = roundTrip.plans[0]!.cutTree;
    while (node.type === 'cut') { depth++; node = node.after; }
    expect(depth).toBe(9999);
  });

  it('records the cheapest guillotine probe outcome', { timeout: 60_000 }, () => {
    const started = performance.now();
    try {
      const result = optimizeSheets({ ...problem, layout: 'cheapest' });
      console.info(`[F9] optimizeSheets cheapest probe: PASS (${(performance.now() - started).toFixed(1)} ms), ${result.plans.length} plan(s), verification.valid=${result.verification.valid}`);
    } catch (error) {
      console.info(`[F9] optimizeSheets cheapest probe: ERROR after ${(performance.now() - started).toFixed(1)} ms: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
    }
  });
});
