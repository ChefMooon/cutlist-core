import { describe, expect, it, vi } from 'vitest';
import { optimizeBoards, permutations } from '../src/board.js';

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
