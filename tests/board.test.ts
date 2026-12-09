import { describe, expect, it } from 'vitest';
import { optimizeBoards } from '../src/board.js';
import { verifyBoardPlan } from '../src/verify-board.js';
import type { BoardProblem, BoardStock } from '../src/types.js';
import { exactBoardCost, naiveBoardCost, type BaselinePiece } from './helpers/board-baselines.js';

const inch = 25_400;
const problem: BoardProblem = {
  parts: [
    { id: 'a', name: 'Rail', length: 48 * inch, quantity: 2 },
    { id: 'b', name: 'Stile', length: 24 * inch, quantity: 2 },
  ],
  stock: [{ id: 's', name: '8 ft board', length: 96 * inch, width: 6 * inch, thickness: inch, price: 2_000, priceBasis: 'board-foot', ownedQuantity: 0 }],
  kerf: inch / 8,
  trim: inch / 4,
  minOffcut: 12 * inch,
  unitsPerInch: inch,
};

describe('board optimizer contracts', () => {
  it('emits complete independently verified plans that include kerf, trim, and board-foot cost', () => {
    const result = optimizeBoards(problem);
    expect(result.verification).toEqual({ valid: true, errors: [] });
    expect(result.plans).toHaveLength(2);
    expect(result.totalCost).toBe(16_000);
    expect(verifyBoardPlan(problem, result.plans)).toEqual({ valid: true, errors: [] });
  });

  it('warns when pieces exceed available stock and exposes the resulting quantity failure', () => {
    const oversized = { ...problem, parts: [{ ...problem.parts[0]!, length: 100 * inch, quantity: 1 }] };
    const result = optimizeBoards(oversized);
    expect(result.warnings[0]?.code).toBe('oversize');
    expect(result.verification.valid).toBe(false);
    expect(result.verification.errors.map(item => item.code)).toContain('part-quantity-mismatch');
  });

  it('uses owned boards before purchased boards', () => {
    const owned = { ...problem, parts: [{ ...problem.parts[0]!, quantity: 1 }], stock: [{ ...problem.stock[0]!, ownedQuantity: 1 }] };
    expect(optimizeBoards(owned).totalCost).toBe(0);
    expect(optimizeBoards(owned).plans[0]?.ownedUsed).toBe(1);
  });

  it('combines stock choices when one option is quantity limited', () => {
    const stock = problem.stock[0]!;
    const mixed: BoardProblem = { ...problem, stock: [
      { ...stock, id: 'owned', ownedQuantity: 1, quantityLimit: 0, price: 1 },
      { ...stock, id: 'buy', ownedQuantity: 0, quantityLimit: 2 },
    ] };
    const result = optimizeBoards(mixed);
    expect(result.verification.valid).toBe(true);
    expect(new Set(result.plans.map(plan => plan.stockId))).toEqual(new Set(['owned', 'buy']));
  });

  it('does not claim validity when available stock quantity is insufficient', () => {
    const limited = { ...problem, stock: [{ ...problem.stock[0]!, quantityLimit: 1 }] };
    const result = optimizeBoards(limited);
    expect(result.verification.valid).toBe(false);
    expect(result.warnings.some(warning => warning.code === 'capacity')).toBe(true);
  });

  it('benchmarks a small case against exact and naive costs', () => {
    const pieces: BaselinePiece[] = [
      { id: 'a', length: 48 * inch }, { id: 'b', length: 48 * inch }, { id: 'c', length: 24 * inch },
    ];
    const exact = exactBoardCost(pieces, problem.stock, problem);
    const benchmark: BoardProblem = { ...problem, parts: pieces.map(piece => ({ ...piece, quantity: 1 })) };
    const result = optimizeBoards(benchmark);
    expect(result.verification.valid).toBe(true);
    expect(result.totalCost).toBeLessThanOrEqual(naiveBoardCost(pieces, problem.stock, problem));
    expect(result.totalCost).toBe(exact);
  });

  it('rejects stock use that exceeds the independent quantity limit', () => {
    const plans = optimizeBoards(problem).plans;
    const limited = { ...problem, stock: [{ ...problem.stock[0]!, quantityLimit: 1 }] };
    expect(verifyBoardPlan(limited, plans).errors.map(item => item.code)).toContain('stock-limit-exceeded');
  });

  it('handles adversarial kerf and trim boundaries exactly', () => {
    const boundary: BoardProblem = { ...problem, parts: [{ id: 'x', name: 'Exact fit', length: 96 * inch - problem.trim, quantity: 1 }] };
    expect(optimizeBoards(boundary).verification.valid).toBe(true);
    const tooLong = { ...boundary, parts: [{ ...boundary.parts[0]!, length: 96 * inch - problem.trim + 1 }] };
    expect(optimizeBoards(tooLong).verification.valid).toBe(false);
  });

  it('checks actual cross sections, including a quarter turn', () => {
    const part = { ...problem.parts[0]!, quantity: 1, crossSection: { width: 80_000, thickness: 35_000 } };
    const turnedStock = { ...problem.stock[0]!, width: 40_000, thickness: 90_000 };
    const candidate = { ...problem, parts: [part], stock: [turnedStock] };
    const result = optimizeBoards(candidate);
    expect(result.verification.valid).toBe(true);
    expect(verifyBoardPlan(candidate, result.plans).errors).toEqual([]);

    const small = { ...candidate, stock: [{ ...turnedStock, width: 30_000, thickness: 70_000 }] };
    expect(optimizeBoards(small).warnings.some(warning => warning.code === 'oversize')).toBe(true);
    expect(verifyBoardPlan(candidate, result.plans.map(plan => ({ ...plan, stockId: 'small' }))).errors.map(item => item.code)).toContain('unknown-stock');
    expect(verifyBoardPlan(small, result.plans).errors.map(item => item.code)).toContain('cross-section-undersize');
  });

  it('marks cross-section fit unverified when actual stock dimensions are missing', () => {
    const part = { ...problem.parts[0]!, quantity: 1, crossSection: { width: 80_000, thickness: 35_000 } };
    const noDimensions = { ...problem.stock[0]!, width: undefined, thickness: undefined, priceBasis: 'piece' as const };
    const candidate = { ...problem, parts: [part], stock: [noDimensions] };
    const result = optimizeBoards(candidate);
    expect(result.warnings.some(warning => warning.code === 'unverified-fit')).toBe(true);
    expect(result.verification.errors.map(item => item.code)).toContain('cross-section-unverified');
    const legacy = optimizeBoards({ ...problem, parts: [{ ...problem.parts[0]!, quantity: 1 }], stock: [noDimensions] });
    expect(legacy.verification.valid).toBe(true);
  });

  it('explains missing prices while still allowing owned stock', () => {
    const unpriced: BoardStock = { ...problem.stock[0]!, price: undefined, ownedQuantity: 0 };
    const noOwned = optimizeBoards({ ...problem, parts: [{ ...problem.parts[0]!, quantity: 1 }], stock: [unpriced] });
    expect(noOwned.warnings.some(warning => warning.code === 'missing-price')).toBe(true);
    const owned = optimizeBoards({ ...problem, parts: [{ ...problem.parts[0]!, quantity: 1 }], stock: [{ ...unpriced, ownedQuantity: 1 }] });
    expect(owned.verification.valid).toBe(true);
  });

  it('reports corrupted plan fields with their specific verification codes', () => {
    const plans = optimizeBoards(problem).plans;
    const badOffcuts = plans.map((plan, index) => index === 0 ? { ...plan, offcuts: [1] } : plan);
    expect(verifyBoardPlan(problem, badOffcuts).errors.map(item => item.code)).toContain('offcut-mismatch');
    const badLength = plans.map((plan, index) => index === 0 ? { ...plan, usedLength: plan.usedLength + 1 } : plan);
    expect(verifyBoardPlan(problem, badLength).errors.map(item => item.code)).toContain('length-totals-mismatch');
  });

  it('applies minOffcut thresholds and verifies offcut reporting', () => {
    const oneCut: BoardProblem = { ...problem, parts: [{ id: 'short', length: 20 * inch, quantity: 1 }], minOffcut: 76 * inch };
    const plan = optimizeBoards(oneCut).plans[0]!;
    expect(plan.offcuts).toEqual([]);
    expect(verifyBoardPlan(oneCut, [plan]).valid).toBe(true);
    const lowerThreshold = { ...oneCut, minOffcut: 75 * inch };
    const withOffcut = optimizeBoards(lowerThreshold).plans[0]!;
    expect(withOffcut.offcuts).toEqual([withOffcut.wasteLength]);
  });

  it('validates minimal inputs and round-trips JSON data', () => {
    const invalid = optimizeBoards({ ...problem, kerf: -1 });
    expect(invalid.verification.errors[0]?.code).toBe('invalid-input');
    expect(invalid.warnings[0]?.code).toBe('invalid-input');
    const result = optimizeBoards(problem);
    expect(JSON.parse(JSON.stringify(result))).toStrictEqual(result);
    expect(verifyBoardPlan(problem, null as unknown as never).errors).toEqual([{ code: 'invalid-input', message: 'Plans must be an array' }]);
    expect(() => verifyBoardPlan(problem, [null as unknown as never])).not.toThrow();
    expect(verifyBoardPlan(problem, [null as unknown as never]).errors.map(item => item.code)).toContain('invalid-input');
    const validPlan = result.plans[0]!;
    expect(() => verifyBoardPlan(problem, [{ ...validPlan, cuts: [null as unknown as never] }])).not.toThrow();
    expect(verifyBoardPlan(problem, [{ ...validPlan, cuts: [null as unknown as never] }]).errors.map(item => item.code)).toContain('invalid-input');
    const hugeQty = optimizeBoards({ ...problem, parts: [{ ...problem.parts[0]!, quantity: 2 ** 40 }] });
    expect(hugeQty.verification.valid).toBe(false);
    expect(hugeQty.verification.errors[0]?.code).toBe('invalid-input');
  });

  it('skips missing lengths and optimizes usable parts without duplicate errors', () => {
    for (const missingLength of [0, undefined]) {
      const candidate = {
        ...problem,
        parts: [problem.parts[0]!, { id: 'missing', name: 'Missing', length: missingLength, quantity: 1 }],
      } as BoardProblem;
      const result = optimizeBoards(candidate);
      expect(result.plans.flatMap(plan => plan.cuts.map(cut => cut.partId))).toEqual(['a', 'a']);
      expect(result.verification.valid).toBe(false);
      expect(result.warnings.filter(item => item.code === 'missing-length')).toEqual([
        { code: 'missing-length', message: 'Missing is missing a usable length', partId: 'missing' },
      ]);
      expect(result.verification.errors.filter(item => item.code === 'missing-length')).toEqual([
        { code: 'missing-length', message: 'Part is missing a usable length: Missing', partId: 'missing' },
      ]);
      expect(result.verification.errors.some(item => item.code === 'part-quantity-mismatch')).toBe(false);
      expect(result.warnings.some(item => item.code === 'invalid-plan')).toBe(false);
    }
  });

  it('rejects invalid board part lengths as whole-problem input errors', () => {
    for (const length of [-1, 1.5, '10', Number.NaN]) {
      const result = optimizeBoards({ ...problem, parts: [{ id: 'bad', length, quantity: 1 }] as unknown as BoardProblem['parts'] });
      expect(result.verification.errors[0]?.code).toBe('invalid-input');
      expect(result.warnings[0]?.code).toBe('invalid-input');
    }
  });

  it('independently rejects cuts for missing-length parts, including zero quantity', () => {
    const part = { id: 'missing', name: 'Missing', length: 0, quantity: 1 };
    const base = { ...problem, parts: [part] };
    const stock = problem.stock[0]!;
    const tampered = [{ stockId: stock.id, stockCount: 1, ownedUsed: 0, cost: 2_000, usedLength: problem.trim, wasteLength: stock.length - problem.trim, offcuts: [], cuts: [{ partId: 'missing', length: 0 }] }];
    expect(verifyBoardPlan(base, tampered).errors.map(item => item.code)).toContain('missing-length');
    expect(verifyBoardPlan({ ...base, parts: [{ ...part, quantity: 0 }] }, tampered).errors.map(item => item.code)).toContain('missing-length');
  });

  it('distinguishes a cut length mismatch from an unknown part', () => {
    const plans = optimizeBoards({ ...problem, parts: [{ id: 'a', length: 100, quantity: 1 }] }).plans;
    const adjusted = plans.map(plan => ({ ...plan, cuts: [{ partId: 'a', length: 99 }] }));
    const errors = verifyBoardPlan({ ...problem, parts: [{ id: 'a', length: 100, quantity: 1 }] }, adjusted).errors;
    expect(errors.map(item => item.code)).toContain('cut-length-mismatch');
    expect(errors.map(item => item.code)).not.toContain('unexpected-part');
    const unknown = verifyBoardPlan(problem, [{ ...plans[0]!, cuts: [{ partId: 'not-known', length: 1 }] }]).errors;
    expect(unknown.map(item => item.code)).toContain('unexpected-part');
  });

  it('emits invalid-plan warnings alongside oversize and no-stock warnings', () => {
    const oversized = optimizeBoards({ ...problem, parts: [{ ...problem.parts[0]!, length: 100 * inch, quantity: 1 }] });
    expect(oversized.warnings.map(warning => warning.code)).toEqual(['oversize', 'invalid-plan']);
    expect(oversized.verification.valid).toBe(false);

    const noStock = optimizeBoards({ ...problem, stock: [] });
    expect(noStock.warnings.map(warning => warning.code)).toEqual(['no-stock', 'invalid-plan', 'invalid-plan']);
    expect(noStock.verification.valid).toBe(false);
  });
});

it('rejects a cut for a zero-quantity part', () => {
  const input = { ...problem, parts: [{ ...problem.parts[0]!, quantity: 1 }] };
  const plans = optimizeBoards(input).plans;
  expect(verifyBoardPlan({ ...input, parts: [{ ...input.parts[0]!, quantity: 0 }] }, plans).errors.map(e => e.code)).toContain('part-quantity-mismatch');
});
