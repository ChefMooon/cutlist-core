import { describe, expect, it } from 'vitest';
import { boardFootPrice, inchesFromUm, millimetersFromUm, umFromInches, umFromMillimeters, UM_PER_INCH } from '../src/units.js';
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

  it('rejects non-positive or non-finite dimensions and invalid prices', () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => boardFootPrice({ length: bad, width: 1, thickness: 1, price: 1 }, 1)).toThrow(RangeError);
      expect(() => boardFootPrice({ length: 1, width: 1, thickness: 1, price: 1 }, bad)).toThrow(RangeError);
    }
    for (const price of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => boardFootPrice({ length: 1, width: 1, thickness: 1, price }, 1)).toThrow(RangeError);
    }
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
