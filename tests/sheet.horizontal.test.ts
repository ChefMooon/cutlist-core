import { describe, expect, it } from 'vitest';
import { optimizeSheets, optimizeSheetsMode } from '../src/sheet.js';
import type { SheetProblem, SheetResult } from '../src/types.js';

const problem: SheetProblem = {
  stock: [{ id: 's', width: 10, length: 10, price: 10 }],
  parts: [{ id: 'sq', width: 6, length: 6, quantity: 1, grainLocked: true }, { id: 'r', width: 5, length: 4, quantity: 2, grainLocked: true }],
  kerf: 0, trim: 0, layout: 'cheapest',
};

describe('horizontal-first sheet packing', () => {
  it('uses a horizontal first cut to fit the square and two bars on one sheet', () => {
    const result = optimizeSheets(problem);
    expect(result.plans).toHaveLength(1);
    expect(result.totalCost).toBe(10);
    expect(result.plans[0]!.wasteArea).toBe(24);
    expect(result.plans[0]!.placements).toHaveLength(3);
    expect(result.plans[0]!.placements.every(p => !p.rotated)).toBe(true);
    expect(result.plans[0]!.layout).toBe('guillotine');
    expect(result.verification.valid).toBe(true);
  });
  it('legacy mode keeps the old two-sheet result', () => {
    expect(optimizeSheetsMode(problem, 'legacy').totalCost).toBe(20);
  });

  it('keeps grain locked and rotates an unlocked part when needed', () => {
    const rotated: SheetProblem = { stock: [{ id: 's', width: 5, length: 4, price: 10 }], parts: [{ id: 'r', width: 4, length: 5, quantity: 1, grainLocked: false }], kerf: 0, trim: 0, layout: 'cheapest' };
    const result = optimizeSheets(rotated);
    expect(result.verification.valid).toBe(true);
    expect(result.plans[0]!.placements[0]!.rotated).toBe(true);
    expect(optimizeSheetsMode(rotated, 'legacy').plans[0]!.placements[0]!.rotated).toBe(true);
    const locked = { ...rotated, parts: [{ ...rotated.parts[0]!, grainLocked: true }] };
    expect(optimizeSheets(locked).plans).toHaveLength(0);
  });

  it('rotates an unlocked part in the winning horizontal candidate', () => {
    const rotated: SheetProblem = {
      stock: [{ id: 's', width: 10, length: 10, price: 10 }],
      parts: [
        { id: 'a', width: 6, length: 6, quantity: 1, grainLocked: true },
        { id: 'b', width: 5, length: 3, quantity: 1, grainLocked: true },
        { id: 'c', width: 6, length: 3, quantity: 1, grainLocked: false },
      ],
      kerf: 0, trim: 0, layout: 'cheapest',
    };
    const best = optimizeSheets(rotated);
    const legacy = optimizeSheetsMode(rotated, 'legacy');
    expect(best.verification.valid).toBe(true);
    expect(best.totalCost).toBe(10);
    expect(legacy.totalCost).toBe(20);
    expect(best.plans).toHaveLength(1);
    expect(best.plans[0]!.layout).toBe('guillotine');
    expect(best.plans[0]!.cutTree).toMatchObject({ type: 'cut', axis: 'y' });
    expect(best.plans[0]!.placements.find(p => p.partId === 'c')).toMatchObject({ rotated: true, rect: { width: 3, height: 6 } });
    expect(best.plans[0]!.placements.filter(p => p.partId !== 'c').every(p => !p.rotated)).toBe(true);
  });

  it('keeps the legacy result when both directions place the same area', () => {
    const equal: SheetProblem = {
      stock: [{ id: 's', width: 10, length: 10, price: 10 }],
      parts: [{ id: 'p', width: 6, length: 6, quantity: 1, grainLocked: true }],
      kerf: 0, trim: 0, layout: 'cheapest',
    };
    expect(optimizeSheets(equal)).toEqual(optimizeSheetsMode(equal, 'legacy'));
  });

  it('uses only strips for simplestCuts', () => {
    expect(optimizeSheets({ ...problem, layout: 'simplestCuts' }).plans.every(p => p.layout === 'strips')).toBe(true);
  });

  it('verifies horizontal cuts with kerf and trim', () => {
    const adjusted = { ...problem, stock: [{ id: 's', width: 13, length: 13, price: 10 }], kerf: 1, trim: 1 };
    const result = optimizeSheets(adjusted);
    expect(result.verification.valid).toBe(true);
    expect(result.plans).toHaveLength(1);
    const tree = result.plans[0]!.cutTree;
    expect(tree.type).toBe('cut');
    if (tree.type === 'cut') {
      expect(tree.axis).toBe('y');
      expect(tree.before.type).toBe('cut');
      if (tree.before.type === 'cut') expect(tree.before.axis).toBe('x');
      expect(tree.after.type).toBe('cut');
      if (tree.after.type === 'cut') expect(tree.after.axis).toBe('x');
    }
  });

  it('is never worse than legacy over a seeded sweep', () => {
    let seed = 0x51ee7;
    const random = (n: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
    let improved = 0;
    for (let i = 0; i < 150; i++) {
      const sweep: SheetProblem = {
        parts: Array.from({ length: 2 + random(5) }, (_, j) => ({ id: `p${j}`, width: 1 + random(9), length: 1 + random(9), quantity: 1, grainLocked: random(2) === 0 })),
        stock: Array.from({ length: 1 + random(2) }, (_, j) => ({ id: `s${j}`, width: 10 + j * 2, length: 10 + j * 2, price: 10 + j * 5 })),
        kerf: 0, trim: 0, layout: 'cheapest',
      };
      const legacy = optimizeSheetsMode(sweep, 'legacy');
      const best = optimizeSheets(sweep);
      expect(best.verification.valid).toBe(true);
      const count = (r: typeof best) => r.plans.reduce((sum, p) => sum + p.placements.length, 0);
      expect(count(best)).toBeGreaterThanOrEqual(count(legacy));
      expect(best.totalCost).toBeLessThanOrEqual(legacy.totalCost);
      if (best.totalCost < legacy.totalCost || count(best) > count(legacy)) improved++;
    }
    console.info(`Seeded sweep: ${improved} improved results`);
  });
});


describe('horizontal-first against vertical-only', () => {
  const placed = (result: SheetResult) => result.plans.reduce((sum, plan) => sum + plan.placements.length, 0);

  it('keeps the vertical-only plan when horizontal-first buys a dearer sheet later', () => {
    const problem: SheetProblem = {
      stock: [
        { id: 's0', length: 15, width: 10, price: 4, quantityLimit: 1 },
        { id: 's1', length: 21, width: 20, price: 8, quantityLimit: 2 },
      ],
      parts: [{ id: 'p', length: 6, width: 3, quantity: 4 }],
      kerf: 0, trim: 2,
    };
    const result = optimizeSheets(problem);
    expect(result.verification.valid).toBe(true);
    expect(placed(result)).toBe(4);
    expect(result.totalCost).toBe(8);
  });

  it('is never less complete, or dearer when equally complete, than vertical-only over seeded problems', () => {
    let seed = 8;
    const random = (n: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 0x100000000 * n); };
    for (let i = 0; i < 300; i++) {
      const problem: SheetProblem = {
        parts: Array.from({ length: 1 + random(4) }, (_, j) => ({ id: `p${j}`, width: 2 + random(9), length: 2 + random(9), quantity: 1 + random(4), grainLocked: random(2) === 0 })),
        stock: Array.from({ length: 2 + random(2) }, (_, j) => ({ id: `s${j}`, width: 10 + random(15), length: 10 + random(15), price: 1 + random(12), quantityLimit: 1 + random(3) })),
        kerf: random(2), trim: random(3),
      };
      const vertical = optimizeSheetsMode(problem, 'vertical');
      const best = optimizeSheets(problem);
      expect(placed(best), `problem ${i}`).toBeGreaterThanOrEqual(placed(vertical));
      if (placed(best) === placed(vertical)) expect(best.totalCost, `problem ${i}`).toBeLessThanOrEqual(vertical.totalCost);
    }
  });
});
