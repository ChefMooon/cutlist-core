import { describe, expect, it, vi } from 'vitest';
import { createSplitBudget, optimizeBoards, optimizeBoardsMode, permutations, rebalanceLastBin } from '../src/board.js';

function oldTraversal<T>(items: T[], limit = 720): T[][] {
  const orders: T[][] = [];
  items.forEach((first, i) => items.forEach((second, j) => {
    if (i !== j) orders.push([first, second, ...items.filter((_, k) => k !== i && k !== j)]);
  }));
  return orders.slice(0, limit);
}

describe('board stock order packing', () => {
  it.each([6, 8, 30])('retains the same orders as the old traversal for %i stocks', count => {
    const items = Array.from({ length: count }, (_, index) => index);
    expect(permutations(items)).toEqual(oldTraversal(items));
  });

  it('stops after 720 orders without building the full ordered-pair set', () => {
    const items = Array.from({ length: 500 }, (_, index) => index);
    const filter = vi.spyOn(items, 'filter');
    expect(permutations(items)).toHaveLength(720);
    expect(filter).toHaveBeenCalledTimes(720);
  });

  it('returns every ordered pair for 6 stocks', () => {
    expect(permutations([0, 1, 2, 3, 4, 5])).toHaveLength(30);
  });

  it('optimizes against hundreds of stocks and verifies the cheapest fitting stock', () => {
    const stock = Array.from({ length: 200 }, (_, index) => ({
      id: `stock-${index + 1}`,
      length: index + 1,
      price: 200 - index,
    }));
    const result = optimizeBoards({
      parts: [{ id: 'part', length: 10, quantity: 1 }],
      stock,
      kerf: 0,
      trim: 0,
    });
    expect(result.verification.valid).toBe(true);
    expect(result.plans.map(plan => plan.stockId)).toEqual(['stock-200']);
    expect(result.totalCost).toBe(1);
  }, 20_000);
});

describe('board last-bin redistribution', () => {
  const reproduction = {
    stock: [{ id: 's', length: 10, price: 10, quantityLimit: 2 }],
    parts: [
      { id: 'six', length: 6, quantity: 1 },
      { id: 'five', length: 5, quantity: 1 },
      { id: 'three', length: 3, quantity: 1 },
      { id: 'two', length: 2, quantity: 3 },
    ],
    kerf: 0,
    trim: 0,
  };

  it('redistributes the last bin so a two-board limit places every piece', () => {
    const result = optimizeBoards(reproduction);
    expect(result.plans.map(plan => plan.cuts.map(cut => cut.length))).toEqual([[6, 2, 2], [5, 3, 2]]);
    expect(result.totalCost).toBe(20);
    expect(result.plans.reduce((sum, plan) => sum + plan.wasteLength, 0)).toBe(0);
    expect(result.verification.valid).toBe(true);
  });

  it('keeps the legacy result unchanged', () => {
    const result = optimizeBoardsMode(reproduction, 'legacy');
    expect(result.plans.map(plan => plan.cuts.map(cut => cut.length))).toEqual([[6, 3], [5, 2, 2]]);
    expect(result.warnings.map(warning => warning.code)).toContain('capacity');
    expect(result.verification.valid).toBe(false);
  });

  it('falls back to truncation when no split can fit', () => {
    const problem = {
      stock: [{ id: 's', length: 100, price: 10, quantityLimit: 2 }],
      parts: [{ id: 'p', length: 60, quantity: 3 }], kerf: 0, trim: 0,
    };
    const best = optimizeBoards(problem);
    const legacy = optimizeBoardsMode(problem, 'legacy');
    expect(best.plans).toEqual(legacy.plans);
    expect(best.warnings.map(warning => warning.code)).toContain('capacity');
  });

  it('stays within owned plus purchase limits', () => {
    const result = optimizeBoards({ ...reproduction, stock: [{ id: 's', length: 10, price: 10, ownedQuantity: 1, quantityLimit: 1 }] });
    expect(result.plans).toHaveLength(2);
    expect(result.plans.reduce((sum, plan) => sum + plan.stockCount, 0)).toBeLessThanOrEqual(2);
    expect(result.plans.reduce((sum, plan) => sum + plan.ownedUsed, 0)).toBe(1);
    expect(result.verification.valid).toBe(true);
  });

  it('respects kerf and trim while redistributing', () => {
    const bins = [[{ id: 'six', length: 6 }], [{ id: 'five-a', length: 5 }], [{ id: 'five-b', length: 5 }]];
    const stock = { id: 's', length: 11, price: 10 };
    expect(rebalanceLastBin(bins, 2, stock, 0, 1)).toHaveLength(2);
    expect(rebalanceLastBin(bins, 2, stock, 1, 1)).toBe(bins);
  });

  it('redistributes only when cross-section fits the stock', () => {
    const bins = [
      [{ id: 'six', length: 6, crossSection: { width: 7, thickness: 2 } }],
      [{ id: 'five-a', length: 5 }],
      [{ id: 'three', length: 3 }],
    ];
    const wide = { id: 'wide', length: 10, width: 8, thickness: 2, price: 10 };
    const narrow = { id: 'narrow', length: 10, width: 4, thickness: 2, price: 10 };
    expect(rebalanceLastBin(bins, 2, wide, 0, 0)).toHaveLength(2);
    expect(rebalanceLastBin(bins, 2, narrow, 0, 0)).toBe(bins);
  });

  it('is deterministic', () => {
    expect(optimizeBoards(reproduction)).toEqual(optimizeBoards(reproduction));
  });

  it('ignores a 15-piece union above the 14-piece cap', () => {
    const bins = [
      Array.from({ length: 5 }, (_, index) => ({ id: `a${index}`, length: 1 })),
      Array.from({ length: 5 }, (_, index) => ({ id: `b${index}`, length: 1 })),
      Array.from({ length: 5 }, (_, index) => ({ id: `c${index}`, length: 1 })),
    ];
    const result = rebalanceLastBin(bins, 2, { id: 's', length: 10, price: 10 }, 0, 0);
    expect(result).toBe(bins);
  });
});

describe('board redistribution work limit', () => {
  const unreachable = (owned: number) => ({
    parts: [{ id: 'p', length: 150, quantity: 121 }],
    stock: [
      { id: 'buy', length: 2000, price: 500 },
      ...Array.from({ length: owned }, (_, index) => ({ id: `own-${index}`, length: 1000 + index, ownedQuantity: 3 })),
    ],
    kerf: 3,
    trim: 0,
  });

  it.each([[1, 4000], [2, 3500], [3, 3000], [4, 2000]])('spends no split work on unreachable targets with %i short owned stocks', (owned, cost) => {
    const budget = createSplitBudget();
    const result = optimizeBoardsMode(unreachable(owned), 'best', budget);
    expect(result.totalCost).toBe(cost);
    expect(result.verification.valid).toBe(true);
    expect(budget.used).toBe(0);
  }, 120_000);

  const pairs = (length: number, count: number) =>
    Array.from({ length: count }, (_, index) => [{ id: `p${index}`, length }]);

  it('skips when nothing is available or the total length cannot fit', () => {
    const stock = { id: 's', length: 11, price: 1 };
    for (const [available, kerf] of [[0, 0], [2, 1]] as const) {
      const bins = pairs(5, 6);
      const budget = createSplitBudget();
      expect(rebalanceLastBin(bins, available, stock, kerf, 0, budget)).toBe(bins);
      expect(budget.used).toBe(0);
    }
  });

  it('tries identical bin pairs only once', () => {
    // Seven pieces of 4 cannot share three boards of 10, although their total length allows it.
    const bins = [[...pairs(4, 2).flat()], [...pairs(4, 2).flat()], [...pairs(4, 2).flat()], [{ id: 'last', length: 4 }]];
    const budget = createSplitBudget();
    expect(rebalanceLastBin(bins, 3, { id: 's', length: 10, price: 1 }, 0, 0, budget)).toBe(bins);
    // Three bin pairs examined, and the 15 splits of their shared five-piece union examined once.
    expect(budget.used).toBe(18);
  });

  it('stops at the split limit and returns the packed bins', () => {
    const bins = [[{ id: 'six', length: 6 }], [{ id: 'five', length: 5 }], [{ id: 'four', length: 4 }]];
    const exhausted = createSplitBudget(1);
    expect(rebalanceLastBin(bins, 2, { id: 's', length: 10, price: 1 }, 0, 0, exhausted)).toBe(bins);
    expect(exhausted.used).toBe(1);
    expect(rebalanceLastBin(bins, 2, { id: 's', length: 10, price: 1 }, 0, 0)).toHaveLength(2);
  });
});
