import { describe, expect, it } from 'vitest';
import { optimizeBoards } from '../src/board.js';
import { formatResultJson } from '../src/output.js';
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
    const mixed = optimizeBoards({ ...problem, parts: [problem.parts[0]!, { ...problem.parts[1]!, length: 100 * inch, quantity: 1 }] });
    expect(mixed.plans.flatMap(plan => plan.cuts.map(cut => cut.partId))).toContain('a');
    expect(mixed.totalCost).toBeGreaterThan(0);
    expect(mixed.verification.errors.filter(item => item.code === 'part-quantity-mismatch').map(item => item.partId)).toEqual(['b']);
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
    expect(result.plans).toHaveLength(1);
    expect(result.totalCost).toBe(8_000);
    expect(result.warnings.some(warning => warning.code === 'missing-price')).toBe(false);
    expect(new Set(verifyBoardPlan(limited, result.plans).errors.map(item => item.code))).toEqual(new Set(['part-quantity-mismatch']));
  });

  it('ranks partial stock orderings by placed pieces, cost, then plan count deterministically', () => {
    const morePieces: BoardProblem = { parts: [
      { id: 'x', length: 60, quantity: 1 }, { id: 'y', length: 50, quantity: 2, crossSection: { width: 20, thickness: 20 } }, { id: 'big', length: 500, quantity: 1 },
    ], stock: [
      { id: 'a', length: 100, width: 30, thickness: 30, price: 10, quantityLimit: 1 },
      { id: 'b', length: 60, width: 10, thickness: 10, price: 100, quantityLimit: 1 },
    ], kerf: 0, trim: 0 };
    const placed = optimizeBoards(morePieces);
    expect(placed.plans.flatMap(plan => plan.cuts.map(cut => cut.partId)).sort()).toEqual(['x', 'y', 'y']);
    expect(placed.totalCost).toBe(110);
    expect(placed.warnings.map(warning => warning.code)).toEqual(['oversize', 'invalid-plan']);

    const cheap: BoardProblem = { parts: [{ id: 'ok', length: 60, quantity: 1 }, { id: 'big', length: 500, quantity: 1 }], stock: [
      { id: 'a', length: 100, price: 20 }, { id: 'b', length: 100, price: 10 },
    ], kerf: 0, trim: 0 };
    const cheaper = optimizeBoards(cheap);
    expect(cheaper.plans).toHaveLength(1);
    expect(cheaper.totalCost).toBe(10);
    expect(cheaper.plans[0]?.stockId).toBe('b');
    const fewer: BoardProblem = { parts: [{ id: 'half', length: 50, quantity: 2 }, { id: 'big', length: 500, quantity: 1 }], stock: [
      { id: 'a', length: 50, ownedQuantity: 2 }, { id: 'b', length: 100, ownedQuantity: 1 },
    ], kerf: 0, trim: 0 };
    const first = optimizeBoards(fewer);
    expect(first.plans).toHaveLength(1);
    expect(first.plans[0]?.stockId).toBe('b');
    expect(optimizeBoards({ ...fewer, stock: [...fewer.stock].reverse() })).toEqual(first);
  });

  it('emits missing-price only for unpriced stock that could be bought and fit an unplaced part', () => {
    const base: BoardProblem = { parts: [{ id: 'rail', length: 80, quantity: 2 }], stock: [
      { id: 'priced', length: 100, price: 10, quantityLimit: 1 }, { id: 'unpriced', length: 50 },
    ], kerf: 0, trim: 0 };
    expect(optimizeBoards(base).warnings.map(warning => warning.code)).toEqual(['capacity', 'invalid-plan']);
    const fitting = { ...base, stock: [base.stock[0]!, { id: 'unpriced', length: 100 }] };
    expect(optimizeBoards(fitting).warnings.map(warning => warning.code)).toEqual(['missing-price', 'capacity', 'invalid-plan']);
    expect(optimizeBoards({ ...fitting, stock: [base.stock[0]!, { id: 'unpriced', length: 100, quantityLimit: 0 }] }).warnings.map(warning => warning.code)).toEqual(['capacity', 'invalid-plan']);
    const crossSection = { ...base, parts: [{ id: 'rail', length: 80, quantity: 2, crossSection: { width: 20, thickness: 20 } }], stock: [
      { id: 'priced', length: 100, width: 30, thickness: 30, price: 10, quantityLimit: 1 },
      { id: 'unpriced', length: 100, width: 10, thickness: 10 },
    ] };
    expect(optimizeBoards(crossSection).warnings.some(warning => warning.code === 'missing-price')).toBe(false);
    const allOversize = optimizeBoards({ ...base, parts: [{ id: 'big', length: 500, quantity: 1 }], stock: [{ id: 'unpriced', length: 100 }] });
    expect(allOversize.plans).toEqual([]);
    expect(allOversize.warnings.map(warning => warning.code)).toEqual(['oversize', 'invalid-plan']);
  });

  it('keeps partial plans when cross sections are unverified or a length is missing', () => {
    const partial: BoardProblem = { parts: [
      { id: 'rail', length: 60, quantity: 1, crossSection: { width: 2, thickness: 2 } }, { id: 'beam', length: 150, quantity: 1 },
    ], stock: [{ id: 'stock', length: 100, price: 10 }], kerf: 0, trim: 0 };
    const result = optimizeBoards(partial);
    expect(result.plans).toHaveLength(1);
    expect(result.warnings.map(warning => warning.code)).toEqual(['oversize', 'unverified-fit', 'invalid-plan']);
    expect(result.verification.errors).toEqual([
      expect.objectContaining({ code: 'cross-section-unverified', partId: 'rail' }),
      expect.objectContaining({ code: 'part-quantity-mismatch', partId: 'beam' }),
    ]);
    const missing = optimizeBoards({ ...partial, parts: [partial.parts[0]!, { id: 'missing', length: 0, quantity: 1 }, partial.parts[1]!] });
    expect(missing.plans).toHaveLength(1);
    expect(missing.warnings.map(warning => warning.code).slice(0, 2)).toEqual(['missing-length', 'oversize']);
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

  it('fails validation for a board-foot price that overflows to Infinity', () => {
    const overflow: BoardProblem = {
      parts: [{ id: 'p', length: 1, quantity: 1 }],
      stock: [{ id: 'overflow-stock', name: 'Expensive Board', length: 1, width: 1, thickness: 1, price: 1, priceBasis: 'board-foot' }],
      kerf: 0,
      trim: 0,
      unitsPerInch: 1e-110,
    };
    const result = optimizeBoards(overflow);
    expect(result.plans).toEqual([]);
    expect(result.verification.valid).toBe(false);
    expect(result.verification.errors).toEqual([
      { code: 'invalid-input', message: 'Price is not representable: Expensive Board' },
    ]);
    expect(result.warnings).toEqual([
      { code: 'invalid-input', message: 'Price is not representable: Expensive Board' },
    ]);

    const multi = optimizeBoards({
      ...overflow,
      stock: [
        overflow.stock[0]!,
        { id: 'second-overflow', length: 1, width: 1, thickness: 1, price: 1, priceBasis: 'board-foot' },
      ],
    });
    expect(multi.verification.errors).toEqual([
      { code: 'invalid-input', message: 'Price is not representable: Expensive Board' },
      { code: 'invalid-input', message: 'Price is not representable: second-overflow' },
    ]);
  });

  it('serialized failed result contains no null cost', () => {
    const overflow: BoardProblem = {
      parts: [{ id: 'p', length: 1, quantity: 1 }],
      stock: [{ id: 'overflow-stock', name: 'Expensive Board', length: 1, width: 1, thickness: 1, price: 1, priceBasis: 'board-foot' }],
      kerf: 0,
      trim: 0,
      unitsPerInch: 1e-110,
    };
    const result = optimizeBoards(overflow);
    const serialized = formatResultJson(result);
    const parsed = JSON.parse(serialized) as { totalCost: unknown; plans: unknown[] };
    expect(parsed.totalCost).toBe(0);
    expect(parsed.plans).toEqual([]);
    expect(serialized).not.toContain('null');
  });

  it('fails verification when total board cost exceeds safe integer range', () => {
    const unitPrice = 3_002_399_751_580_331;
    const largeTotal: BoardProblem = {
      parts: [{ id: 'p', length: 100, quantity: 3 }],
      stock: [{ id: 's', name: 'Pricey Board', length: 100, price: unitPrice }],
      kerf: 0,
      trim: 0,
    };
    const result = optimizeBoards(largeTotal);
    expect(result.plans).toHaveLength(3);
    expect(result.totalCost).toBeGreaterThan(Number.MAX_SAFE_INTEGER);
    expect(result.verification.valid).toBe(false);
    expect(result.verification.errors).toEqual([
      { code: 'cost-mismatch', message: 'Total cost is not a safe integer' },
    ]);
    expect(result.warnings).toEqual([
      { code: 'invalid-plan', message: 'Total cost is not a safe integer' },
    ]);
  });

  it('reports missing-price independently when verifyBoardPlan receives an unrepresentable board-foot price', () => {
    const unrepresentable: BoardProblem = {
      parts: [{ id: 'p', length: 1, quantity: 1 }],
      stock: [{ id: 's', name: 'Expensive Board', length: 1, width: 1, thickness: 1, price: 1, priceBasis: 'board-foot' }],
      kerf: 0,
      trim: 0,
      unitsPerInch: 1e-110,
    };
    const purchasedPlan = [
      { stockId: 's', stockCount: 1, ownedUsed: 0, cost: 0, usedLength: 1, wasteLength: 0, offcuts: [], cuts: [{ partId: 'p', length: 1 }] },
    ];
    const purchasedResult = verifyBoardPlan(unrepresentable, purchasedPlan);
    expect(purchasedResult.valid).toBe(false);
    expect(purchasedResult.errors).toEqual([
      { code: 'missing-price', message: 'Purchase price is not representable: Expensive Board' },
    ]);

    const ownedPlan = [
      { stockId: 's', stockCount: 1, ownedUsed: 1, cost: 0, usedLength: 1, wasteLength: 0, offcuts: [], cuts: [{ partId: 'p', length: 1 }] },
    ];
    expect(verifyBoardPlan({ ...unrepresentable, stock: [{ ...unrepresentable.stock[0]!, ownedQuantity: 1 }] }, ownedPlan)).toEqual({
      valid: true,
      errors: [],
    });
  });

  it('reports per-plan cost overflow in verifyBoardPlan', () => {
    const unitPrice = 5_000_000_000_000_000;
    const candidate: BoardProblem = {
      parts: [{ id: 'p', length: 100, quantity: 1 }],
      stock: [{ id: 's', name: 'Costly Board', length: 100, price: unitPrice }],
      kerf: 0,
      trim: 0,
    };
    const tampered = [
      { stockId: 's', stockCount: 2, ownedUsed: 0, cost: 0, usedLength: 100, wasteLength: 0, offcuts: [], cuts: [{ partId: 'p', length: 100 }] },
    ];
    const verified = verifyBoardPlan(candidate, tampered);
    expect(verified.valid).toBe(false);
    expect(verified.errors).toContainEqual({ code: 'cost-mismatch', message: 'Cost is not a safe integer: Costly Board' });
  });

  it('uses part name when present and falls back to id in part-quantity-mismatch', () => {
    const named = verifyBoardPlan(
      { parts: [{ id: 'p', name: 'Rail', length: 100, quantity: 1 }], stock: [], kerf: 0, trim: 0 },
      [],
    );
    expect(named.valid).toBe(false);
    expect(named.errors).toEqual([
      { code: 'part-quantity-mismatch', message: 'Part quantity mismatch: Rail', partId: 'p' },
    ]);

    const unnamed = verifyBoardPlan(
      { parts: [{ id: 'p', length: 100, quantity: 1 }], stock: [], kerf: 0, trim: 0 },
      [],
    );
    expect(unnamed.valid).toBe(false);
    expect(unnamed.errors).toEqual([
      { code: 'part-quantity-mismatch', message: 'Part quantity mismatch: p', partId: 'p' },
    ]);
  });
});

it('rejects a cut for a zero-quantity part', () => {
  const input = { ...problem, parts: [{ ...problem.parts[0]!, quantity: 1 }] };
  const plans = optimizeBoards(input).plans;
  expect(verifyBoardPlan({ ...input, parts: [{ ...input.parts[0]!, quantity: 0 }] }, plans).errors.map(e => e.code)).toContain('part-quantity-mismatch');
});

it('charges at least 1 per board for a tiny positive board-foot price and agrees across optimizer and verifier', () => {
  const tinyPrice: BoardProblem = {
    parts: [{ id: 'p', length: 10_000, quantity: 3 }],
    stock: [{ id: 's', length: inch, width: inch, thickness: inch, price: 50, priceBasis: 'board-foot' }],
    kerf: 0,
    trim: 0,
    unitsPerInch: inch,
  };
  const result = optimizeBoards(tinyPrice);
  expect(result.verification.valid).toBe(true);
  expect(result.warnings).toEqual([]);
  expect(result.plans).toHaveLength(2);
  expect(result.plans.map(plan => plan.cost)).toEqual([1, 1]);
  expect(result.totalCost).toBe(2);

  const zeroCostPlans = result.plans.map(plan => ({ ...plan, cost: 0 }));
  const checked = verifyBoardPlan(tinyPrice, zeroCostPlans);
  expect(checked.valid).toBe(false);
  expect(checked.errors.map(error => error.code)).toContain('cost-mismatch');
});

it('keeps price 0 or missing unpurchasable for board-foot stock', () => {
  const unpriced: BoardProblem = {
    parts: [{ id: 'p', length: 10_000, quantity: 1 }],
    stock: [{ id: 's', length: inch, width: inch, thickness: inch, price: 0, priceBasis: 'board-foot' }],
    kerf: 0,
    trim: 0,
    unitsPerInch: inch,
  };
  const result = optimizeBoards(unpriced);
  expect(result.plans).toEqual([]);
  expect(result.verification.valid).toBe(false);
  expect(result.warnings.map(warning => warning.code)).toContain('missing-price');
});
