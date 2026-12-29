import { describe, expect, it } from 'vitest';
import { doubleToRational, safeProduct, safeSum } from '../src/exact.js';
import { boardFootPrice, boardFootPriceExact, inchesFromUm, millimetersFromUm, umFromInches, umFromMillimeters, UM_PER_INCH } from '../src/units.js';
import { compareIds, validateBoardProblem, validateProjectProblem, validateSheetProblem } from '../src/validate.js';

describe('unit helpers', () => {
  it('converts between inches, millimeters, and integer micrometers', () => {
    expect(UM_PER_INCH).toBe(25_400);
    expect(umFromInches(1.5)).toBe(38_100);
    expect(umFromMillimeters(25.4)).toBe(25_400);
    expect(inchesFromUm(38_100)).toBe(1.5);
    expect(millimetersFromUm(25_400)).toBe(25.4);
  });

  it('calculates board-foot prices with inch and metric units', () => {
    expect(boardFootPrice({ length: 24, width: 6, thickness: 1, price: 500 }, 1)).toBe(500);
    expect(boardFootPrice({ length: 72, width: 1, thickness: 1, price: 5 }, 1)).toBe(3);
    expect(boardFootPrice({ length: 609.6, width: 152.4, thickness: 25.4, price: 500 }, 25.4)).toBe(500);
  });

  it('rounds half ties up (296x1x1 at price 27 = 56)', () => {
    expect(boardFootPrice({ length: 296, width: 1, thickness: 1, price: 27 }, 1)).toBe(56);
  });

  it('does not round a value just under a tie up', () => {
    expect(boardFootPrice({ length: 2_959_999_999_999_999, width: 1e13, thickness: 1e13, price: 27 }, 1e13)).toBe(55);
    expect(boardFootPrice({ length: 2_960_000_000_000_001, width: 1e13, thickness: 1e13, price: 27 }, 1e13)).toBe(56);
  });

  it('accepts fractional unitsPerInch exactly', () => {
    expect(boardFootPrice({ length: 37, width: 1, thickness: 1, price: 27 }, 0.5)).toBe(56);
    expect(boardFootPrice({ length: 25.4, width: 25.4, thickness: 25.4, price: 72 }, 25.4)).toBe(1);
    expect(boardFootPrice({ length: 25.4, width: 25.4, thickness: 25.4, price: 71 }, 25.4)).toBe(1);
    expect(boardFootPrice({ length: 25.4, width: 25.4, thickness: 25.4, price: 0 }, 25.4)).toBe(0);
    expect(boardFootPrice({ length: 25_400, width: 25_400, thickness: 25_400, price: 50 }, 25_400)).toBe(1);
  });

  it('throws RangeError when the exact price exceeds the safe integer range', () => {
    expect(boardFootPrice({ length: 144, width: 1, thickness: 1, price: Number.MAX_SAFE_INTEGER }, 1)).toBe(
      Number.MAX_SAFE_INTEGER,
    );
    expect(() =>
      boardFootPrice({ length: 145, width: 1, thickness: 1, price: Number.MAX_SAFE_INTEGER }, 1),
    ).toThrow(RangeError);
    expect(() =>
      boardFootPrice({ length: 288, width: 1, thickness: 1, price: Math.floor(Number.MAX_SAFE_INTEGER / 2) + 1 }, 1),
    ).toThrow(RangeError);
  });

  it('throws RangeError when unitsPerInch 1e-110 is not representable', () => {
    expect(() => boardFootPrice({ length: 1, width: 1, thickness: 1, price: 1 }, 1e-110)).toThrow(RangeError);
  });

  it('rejects non-positive or non-finite dimensions and invalid prices', () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => boardFootPrice({ length: bad, width: 1, thickness: 1, price: 1 }, 1)).toThrow(RangeError);
      expect(() => boardFootPrice({ length: 1, width: 1, thickness: 1, price: 1 }, bad)).toThrow(RangeError);
    }
    for (const price of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => boardFootPrice({ length: 1, width: 1, thickness: 1, price }, 1)).toThrow(RangeError);
    }
  });

  it('exposes boardFootPriceExact returning undefined for invalid or overflow inputs', () => {
    expect(boardFootPriceExact({ length: 296, width: 1, thickness: 1, price: 27 }, 1)).toBe(56);
    expect(boardFootPriceExact({ length: 1, width: 1, thickness: 1, price: 0 }, 1e-110)).toBe(0);
    expect(boardFootPriceExact({ length: 1, width: 1, thickness: 1, price: 1 }, 1e-110)).toBeUndefined();
    expect(boardFootPriceExact({ length: 145, width: 1, thickness: 1, price: Number.MAX_SAFE_INTEGER }, 1)).toBeUndefined();
    expect(boardFootPriceExact({ length: 0, width: 1, thickness: 1, price: 1 }, 1)).toBeUndefined();
    expect(boardFootPriceExact({ length: 1, width: 1, thickness: 1, price: -1 }, 1)).toBeUndefined();
  });
});

describe('exact helpers', () => {
  it('converts safe integers, normal doubles, subnormals, and zero to exact rationals', () => {
    expect(doubleToRational(0)).toEqual({ num: 0n, den: 1n });
    expect(doubleToRational(-0)).toEqual({ num: 0n, den: 1n });
    expect(doubleToRational(42)).toEqual({ num: 42n, den: 1n });
    expect(doubleToRational(-Number.MAX_SAFE_INTEGER)).toEqual({ num: -BigInt(Number.MAX_SAFE_INTEGER), den: 1n });
    expect(doubleToRational(0.5)).toEqual({ num: 1n, den: 2n });
    expect(doubleToRational(-2.5)).toEqual({ num: -5n, den: 2n });
    expect(doubleToRational(Number.MIN_VALUE)).toEqual({ num: 1n, den: 1n << 1074n });
    expect(doubleToRational(-3 * Number.MIN_VALUE)).toEqual({ num: -3n, den: 1n << 1074n });
    const big = doubleToRational(1e25);
    expect(big.den).toBe(1n);
    expect(Number(big.num)).toBe(1e25);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => doubleToRational(bad)).toThrow(RangeError);
    }
  });

  it('computes safeProduct within safe integer bounds', () => {
    expect(safeProduct(6, 7)).toBe(42);
    expect(safeProduct(-3, 4)).toBe(-12);
    expect(safeProduct(Number.MAX_SAFE_INTEGER, -1)).toBe(-Number.MAX_SAFE_INTEGER);
    expect(safeProduct(3_000_000_000, 3_000_000_000)).toBeUndefined();
    expect(safeProduct(Number.MAX_SAFE_INTEGER, 2)).toBeUndefined();
    expect(safeProduct(Number.MAX_SAFE_INTEGER, -2)).toBeUndefined();
    expect(safeProduct(1.5, 2)).toBeUndefined();
    expect(safeProduct(Number.MAX_SAFE_INTEGER + 1, 1)).toBeUndefined();
    expect(safeProduct(Number.NaN, 1)).toBeUndefined();
  });

  it('computes safeSum within safe integer bounds', () => {
    expect(safeSum([])).toBe(0);
    expect(safeSum([1, 2, -5])).toBe(-2);
    expect(safeSum([Number.MAX_SAFE_INTEGER, 10, -10])).toBe(Number.MAX_SAFE_INTEGER);
    expect(safeSum([Number.MAX_SAFE_INTEGER, 1])).toBeUndefined();
    expect(safeSum([-Number.MAX_SAFE_INTEGER, -1])).toBeUndefined();
    expect(safeSum([1, 1.5])).toBeUndefined();
    expect(safeSum([Number.MAX_SAFE_INTEGER + 1])).toBeUndefined();
  });
});

describe('input validation', () => {
  const validBoard = {
    parts: [{ id: 'p', length: 10, quantity: 2, crossSection: { width: 2, thickness: 1 } }],
    stock: [{ id: 's', length: 20, width: 3, thickness: 1, price: 50, priceBasis: 'board-foot' }],
    kerf: 1,
    trim: 0,
    unitsPerInch: 25.4,
  };
  const validSheet = {
    parts: [{ id: 'p', length: 10, width: 5, quantity: 1, grainLocked: true }],
    stock: [{ id: 's', length: 20, width: 10, price: 100 }],
    kerf: 1,
    trim: 0,
    minOffcut: { shortSide: 1, longSide: 2 },
    layout: 'cheapest',
  };

  it('accepts valid board, sheet, and project inputs', () => {
    expect(validateBoardProblem(validBoard)).toEqual([]);
    expect(validateSheetProblem(validSheet)).toEqual([]);
    expect(validateProjectProblem({ materials: [{ id: 'm', kind: 'board', problem: validBoard }] })).toEqual([]);
  });

  it('rejects malformed board fields, duplicate IDs, unsafe integers, and board-foot prerequisites', () => {
    expect(validateBoardProblem(null)[0]?.message).toContain('plain object');
    expect(validateBoardProblem({ ...validBoard, kerf: 0.5 })).toHaveLength(1);
    expect(validateBoardProblem({ ...validBoard, parts: [{ ...validBoard.parts[0], id: ' ' }] })).toHaveLength(1);
    expect(validateBoardProblem({ ...validBoard, parts: [validBoard.parts[0], validBoard.parts[0]] })[0]?.message).toContain('unique');
    expect(validateBoardProblem({ ...validBoard, parts: [{ ...validBoard.parts[0], quantity: Number.MAX_SAFE_INTEGER + 1 }] })).toHaveLength(1);
    expect(validateBoardProblem({ ...validBoard, parts: [{ ...validBoard.parts[0], quantity: 10_001 }] })).toHaveLength(1);
    expect(validateBoardProblem({ ...validBoard, parts: [{ ...validBoard.parts[0], quantity: 10_000 }] })).toEqual([]);
    expect(validateBoardProblem({ ...validBoard, unitsPerInch: undefined })[0]?.message).toContain('board-foot pricing requires');
  });

  it('rejects malformed sheet dimensions, flags, layout, and offcut bounds', () => {
    expect(validateSheetProblem({ ...validSheet, parts: [{ ...validSheet.parts[0], width: 0 }] })).toEqual([]);
    expect(validateSheetProblem({ ...validSheet, parts: [{ ...validSheet.parts[0], width: -1 }] })).toHaveLength(1);
    expect(validateSheetProblem({ ...validSheet, parts: [{ ...validSheet.parts[0], quantity: 10_001 }] })).toHaveLength(1);
    expect(validateSheetProblem({ ...validSheet, parts: [{ ...validSheet.parts[0], quantity: 10_000 }] })).toEqual([]);
    expect(validateSheetProblem({ ...validSheet, parts: [{ ...validSheet.parts[0], grainLocked: 'yes' }] })).toHaveLength(1);
    expect(validateSheetProblem({ ...validSheet, layout: 'random' })).toHaveLength(1);
    expect(validateSheetProblem({ ...validSheet, minOffcut: { shortSide: 3, longSide: 2 } })[0]?.message).toContain('<= longSide');
    expect(validateSheetProblem({ ...validSheet, stock: [{ ...validSheet.stock[0], quantityLimit: -1 }] })).toHaveLength(1);
  });

  it('validates project shape, material kinds, and unique IDs', () => {
    expect(validateProjectProblem({ materials: [{ id: 'm', kind: 'other', problem: {} }] })[0]?.message).toContain('kind');
    expect(validateProjectProblem({ materials: [
      { id: 'm', kind: 'board', problem: {} },
      { id: 'm', kind: 'sheet', problem: {} },
    ] })[0]?.message).toContain('unique');
    expect(validateProjectProblem({ materials: [{ id: 'm', kind: 'board', problem: [] }] })[0]?.message).toContain('plain object');
  });

  it('compares IDs by deterministic code-point order', () => {
    expect(compareIds('a', 'b')).toBeLessThan(0);
    expect(compareIds('b', 'a')).toBeGreaterThan(0);
    expect(compareIds('same', 'same')).toBe(0);
  });
});
