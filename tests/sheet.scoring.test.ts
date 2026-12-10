import { describe, expect, it } from 'vitest';
import { areaCompare, optimizeSheets, optimizeSheetsMode } from '../src/sheet.js';
import { verifySheetPlan } from '../src/verify-sheet.js';
import type { SheetProblem } from '../src/types.js';

const input: SheetProblem = {
  parts: [{ id: 'small', length: 100, width: 100, quantity: 4 }, { id: 'large', length: 1000, width: 1000, quantity: 1 }],
  stock: [{ id: 'Small', length: 500, width: 500, price: 100 }, { id: 'Large', length: 1200, width: 1200, price: 1000 }],
  kerf: 1, trim: 0,
};
const check = (problem: SheetProblem) => {
  const result = optimizeSheets(problem);
  expect(result.verification).toEqual({ valid: true, errors: [] });
  expect(verifySheetPlan(problem, result.plans)).toEqual({ valid: true, errors: [] });
  return result;
};

describe('sheet area scoring', () => {
  it('improves area-vs-count and is independent of stock order', () => {
    expect(optimizeSheetsMode(input, 'legacy').totalCost).toBe(1100);
    for (const stock of [input.stock, [...input.stock].reverse()]) {
      const result = check({ ...input, stock });
      expect(result.totalCost).toBe(1000);
      expect(result.plans.map(p => p.stockId)).toEqual(['Large']);
    }
  });

  it('prefers larger placed area when all candidates are owned', () => {
    const problem = { ...input, stock: input.stock.map(s => ({ ...s, price: undefined, ownedQuantity: 1 })) };
    const legacy = optimizeSheetsMode(problem, 'legacy');
    const result = check(problem);
    expect(legacy.plans).toHaveLength(2);
    expect(result.plans.map(p => p.stockId)).toEqual(['Large']);
    expect(result.totalCost).toBe(0);
  });

  it('compares large price and 4x8 scale area products exactly', () => {
    const problem: SheetProblem = {
      parts: [{ id: 'small', length: 100000, width: 100000, quantity: 4 }, { id: 'large', length: 1000000, width: 1000000, quantity: 1 }],
      stock: [{ id: 'Small', length: 500000, width: 500000, price: 1000000000 }, { id: 'Large', length: 2400000, width: 1200000, price: 10000000000 }],
      kerf: 1, trim: 0,
    };
    expect(optimizeSheetsMode(problem, 'legacy').totalCost).toBe(11000000000);
    expect(check(problem).totalCost).toBe(10000000000);
  });

  it('keeps distinct BigInt area-price products when Number products collide', () => {
    const problem: SheetProblem = {
      parts: [
        { id: 'almost-square', length: 1_000_001, width: 999_999, quantity: 1 },
        { id: 'square', length: 1_000_000, width: 1_000_000, quantity: 1 },
      ],
      stock: [
        { id: 'almost', length: 1_000_001, width: 999_999, price: 999_999_999_998, quantityLimit: 1 },
        { id: 'exact', length: 1_000_000, width: 1_000_000, price: 999_999_999_999, quantityLimit: 1 },
      ],
      kerf: 0, trim: 0,
    };
    const almostArea = 999_999_999_999n;
    const exactArea = 1_000_000_000_000n;
    expect(999_999_999_998n * exactArea).toBeLessThan(999_999_999_999n * almostArea);
    expect(Number(999_999_999_998n) * Number(exactArea)).toBe(Number(999_999_999_999n) * Number(almostArea));
    const candidate = (id: string, price: number, width: number, height: number) => ({
      stock: { id, length: height, width, price },
      packed: { placements: [{ partId: id, rect: { x: 0, y: 0, width, height }, rotated: false }], tree: { type: 'offcut' as const, rect: { x: 0, y: 0, width, height } }, offcuts: [] },
      layout: 'guillotine' as const, count: 1, price, marginalCost: price,
    }) as Parameters<typeof areaCompare>[0];
    expect(areaCompare(candidate('almost', 999_999_999_998, 1_000_001, 999_999), candidate('exact', 999_999_999_999, 1_000_000, 1_000_000))).toBeLessThan(0);
    const result = check(problem);
    expect(result.plans.map(plan => plan.stockId)).toEqual(['almost', 'exact']);
  });

  it('returns the original result when there is no improvement', () => {
    const problem = { ...input, stock: [input.stock[1]!] };
    expect(check(problem)).toEqual(optimizeSheetsMode(problem, 'legacy'));
  });
});
