import { describe, expect, it } from 'vitest';
import { marginal, optimizeBoards, optimizeBoardsMode } from '../src/board.js';
import { verifyBoardPlan } from '../src/verify-board.js';
import type { BoardProblem } from '../src/types.js';

const base: BoardProblem = { parts: [{ id: 'p', length: 400, quantity: 3 }], stock: [{ id: 'A', length: 960, price: 1000 }, { id: 'B', length: 480, price: 600 }], kerf: 1, trim: 0 };
function checked(problem: BoardProblem) {
  const result = optimizeBoards(problem);
  expect(result.verification.valid).toBe(true);
  expect(verifyBoardPlan(problem, result.plans).valid).toBe(true);
  return result;
}

describe('board stock mixing', () => {
  it('merges two bins after downgrading them to the cheaper stock', () => {
    const problem: BoardProblem = {
      parts: [{ id: '600', length: 600, quantity: 1 }, { id: '400a', length: 400, quantity: 1 },
        { id: '400b', length: 400, quantity: 1 }, { id: '350a', length: 350, quantity: 1 },
        { id: '350b', length: 350, quantity: 1 }],
      stock: [{ id: 'long', length: 1000, price: 100 }, { id: 'short', length: 700, price: 75 }],
      kerf: 0, trim: 0,
    };
    expect(optimizeBoardsMode(problem, 'legacy').totalCost).toBe(300);
    expect(checked(problem).totalCost).toBe(250);
  });

  it('accounts for owned short stock when choosing a downgrade', () => {
    const problem: BoardProblem = {
      parts: [{ id: 'a', length: 600, quantity: 1 }, { id: 'b', length: 400, quantity: 1 },
        { id: 'c', length: 400, quantity: 1 }, { id: 'd', length: 350, quantity: 1 },
        { id: 'e', length: 350, quantity: 1 }],
      stock: [{ id: 'long', length: 1000, price: 100 },
        { id: 'short', length: 700, price: 75, ownedQuantity: 1, quantityLimit: 1 }],
      kerf: 0, trim: 0,
    };
    expect(optimizeBoardsMode(problem, 'legacy').totalCost).toBe(275);
    const ownedResult = checked(problem);
    expect(ownedResult.totalCost).toBeLessThan(275);
    expect(ownedResult.totalCost).toBe(200);
    expect(checked(problem).plans.some(plan => plan.stockId === 'short' && plan.ownedUsed === 1)).toBe(true);
  });

  it('values an owned merge target at zero before buying more of it', () => {
    const problem: BoardProblem = {
      parts: [{ id: 'a', length: 600, quantity: 1 }, { id: 'b', length: 400, quantity: 1 },
        { id: 'c', length: 400, quantity: 1 }, { id: 'd', length: 350, quantity: 1 },
        { id: 'e', length: 350, quantity: 1 }],
      stock: [{ id: 'long', length: 1000, price: 100 },
        { id: 'short', length: 700, price: 150, ownedQuantity: 1, quantityLimit: 1 }],
      kerf: 0, trim: 0,
    };
    expect(optimizeBoardsMode(problem, 'legacy').totalCost).toBe(300);
    const result = checked(problem);
    expect(result.totalCost).toBe(200);
    expect(result.plans.filter(plan => plan.stockId === 'short')).toHaveLength(1);
    expect(result.plans.find(plan => plan.stockId === 'short')?.ownedUsed).toBe(1);
    expect(marginal(problem.stock[1]!, 0, problem)).toBe(0);
  });

  it('respects quantity limits while choosing a downgrade', () => {
    const problem: BoardProblem = {
      parts: [{ id: 'a', length: 600, quantity: 1 }, { id: 'b', length: 400, quantity: 1 },
        { id: 'c', length: 400, quantity: 1 }, { id: 'd', length: 350, quantity: 1 },
        { id: 'e', length: 350, quantity: 1 }],
      stock: [{ id: 'long', length: 1000, price: 100 },
        { id: 'short', length: 700, price: 75, quantityLimit: 2 }],
      kerf: 0, trim: 0,
    };
    expect(optimizeBoardsMode(problem, 'legacy').totalCost).toBe(300);
    const result = checked(problem);
    expect(result.totalCost).toBe(275);
    expect(result.plans.filter(plan => plan.stockId === 'short')).toHaveLength(1);
  });

  it('does not merge two bins into a target whose purchase limit is one', () => {
    const problem: BoardProblem = {
      parts: [{ id: 'a1', length: 400, quantity: 1 }, { id: 'a2', length: 300, quantity: 1 },
        { id: 'b1', length: 400, quantity: 1 }, { id: 'b2', length: 300, quantity: 1 }],
      stock: [{ id: 'long', length: 1000, price: 100 }, { id: 'target', length: 700, price: 50, quantityLimit: 1 }],
      kerf: 0, trim: 0,
    };
    const result = checked(problem);
    expect(result.plans.filter(plan => plan.stockId === 'target')).toHaveLength(1);
    expect(result.verification).toEqual({ valid: true, errors: [] });
  });

  it('mixes two stock sizes regardless of input order', () => {
    for (const stock of [base.stock, [...base.stock].reverse()]) {
      const problem = { ...base, stock };
      expect(optimizeBoardsMode(problem, 'legacy').totalCost).toBe(1800);
      expect(checked(problem).totalCost).toBe(1600);
    }
  });
  it('uses owned stock and respects purchase limits', () => {
    const problem = { ...base, stock: [{ ...base.stock[0], ownedQuantity: 1, quantityLimit: 0 }, { ...base.stock[1], quantityLimit: 1 }] };
    const result = checked(problem);
    expect(result.totalCost).toBe(600);
    expect(result.plans.filter(p => p.stockId === 'A' && p.ownedUsed === 1)).toHaveLength(1);
    expect(result.plans.filter(p => p.stockId === 'B' && !p.ownedUsed).length).toBeLessThanOrEqual(1);
  });
  it('uses the calculated per-board price for board-foot stock', () => {
    const problem: BoardProblem = { parts: [{ id: 'p', length: 20, quantity: 3 }], stock: [
      { id: 'long', length: 48, width: 12, thickness: 1, price: 100, priceBasis: 'board-foot' },
      { id: 'short', length: 24, width: 12, thickness: 1, price: 150, priceBasis: 'board-foot' },
    ], kerf: 0, trim: 0, unitsPerInch: 1 };
    expect(optimizeBoardsMode(problem, 'legacy').totalCost).toBe(800);
    expect(checked(problem).totalCost).toBe(700);
    expect(marginal(problem.stock[0]!, 0, problem)).toBe(400);
    expect(marginal(problem.stock[1]!, 0, problem)).toBe(300);
  });
  it('never selects an undersize cross-section', () => {
    const problem: BoardProblem = { parts: [{ id: 'p', length: 400, quantity: 1, crossSection: { width: 5, thickness: 2 } }], stock: [
      { id: 'fit', length: 960, width: 5, thickness: 2, price: 1000 },
      { id: 'small', length: 480, width: 4, thickness: 1, price: 1 },
    ], kerf: 1, trim: 0 };
    expect(checked(problem).plans[0].stockId).toBe('fit');
  });
  it('retains the exact legacy result when nothing improves', () => {
    const problem = { ...base, stock: [base.stock[0]] };
    expect(checked(problem)).toEqual(optimizeBoardsMode(problem, 'legacy'));
  });
});
 
