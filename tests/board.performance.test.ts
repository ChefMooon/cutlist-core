import { describe, expect, it } from 'vitest';
import { optimizeBoards } from '../src/board.js';
import type { BoardProblem } from '../src/types.js';
import { verifyBoardPlan } from '../src/verify-board.js';

const inch = 25_400;

describe('board optimizer scale', () => {
  it('plans a deterministic 100-part board-foot problem in under two seconds', () => {
    const problem: BoardProblem = {
      parts: Array.from({ length: 100 }, (_, index) => ({ id: `part-${index}`, name: `Part ${index + 1}`, length: (12 + index % 6) * inch, quantity: 1 })),
      stock: [{ id: 's', name: '8 ft board', length: 96 * inch, width: 6 * inch, thickness: inch, price: 2_000, priceBasis: 'board-foot', ownedQuantity: 0 }],
      kerf: inch / 8,
      trim: inch / 4,
      minOffcut: 12 * inch,
      unitsPerInch: inch,
    };
    const started = performance.now();
    const result = optimizeBoards(problem);
    const elapsedMs = performance.now() - started;
    console.info(`100-part optimizeBoards: ${elapsedMs.toFixed(1)} ms`);
    expect(result.plans.length).toBeGreaterThan(0);
    expect(result.verification.valid).toBe(true);
    expect(verifyBoardPlan(problem, result.plans).valid).toBe(true);
    expect(elapsedMs).toBeLessThan(2_000);
  });
});

it('plans 100 parts with five stocks in under two seconds', () => {
  const problem: BoardProblem = {
    parts: Array.from({ length: 100 }, (_, i) => ({ id: `part-${i}`, length: 300 + (i % 9) * 25, quantity: 1 })),
    stock: Array.from({ length: 5 }, (_, i) => ({ id: `stock-${i}`, length: 2400 - i * 200, price: 600 + i * 75 })),
    kerf: 1, trim: 0,
  };
  const start = performance.now();
  const result = optimizeBoards(problem);
  expect(verifyBoardPlan(problem, result.plans).valid).toBe(true);
  expect(performance.now() - start).toBeLessThan(2000);
});
