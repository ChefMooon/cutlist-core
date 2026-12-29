import { describe, expect, it } from 'vitest';
import * as cutlistCore from '../src/index.js';
import { optimizeProject, umFromInches, verifyProjectPools } from '../src/index.js';
import type { ProjectProblem, ProjectResult } from '../src/index.js';

describe('optimizeProject', () => {
  it('combines independent board and sheet material plans and totals', () => {
    const problem: ProjectProblem = {
      materials: [
        {
          id: 'board',
          name: 'Pine',
          kind: 'board',
          problem: {
            parts: [{ id: 'board-part', name: 'Leg', length: umFromInches(24), quantity: 1 }],
            stock: [{ id: 'b-stock', name: 'Board', length: umFromInches(96), price: 1000, ownedQuantity: 0 }],
            kerf: 0,
            trim: 0,
            minOffcut: 0,
          },
        },
        {
          id: 'sheet',
          name: 'Plywood',
          kind: 'sheet',
          problem: {
            parts: [{ id: 'sheet-part', name: 'Top', length: umFromInches(24), width: umFromInches(18), quantity: 1 }],
            stock: [{ id: 's-stock', name: 'Sheet', length: umFromInches(48), width: umFromInches(48), price: 2000, ownedQuantity: 0 }],
            kerf: 0,
            trim: 0,
            minOffcut: { shortSide: 0, longSide: 0 },
          },
        },
      ],
    };

    const result = optimizeProject(problem);
    expect(result.verification).toEqual({ valid: true, errors: [] });
    expect(result.warnings).toEqual([]);
    expect(result.totalCost).toBe(3000);
    expect(result.materials).toHaveLength(2);
    expect(result.materials[0]).toMatchObject({ id: 'board', name: 'Pine', kind: 'board' });
    expect(result.materials[1]).toMatchObject({ id: 'sheet', name: 'Plywood', kind: 'sheet' });
    expect(result.materials[0]!.result.totalCost).toBe(1000);
    expect(result.materials[1]!.result.totalCost).toBe(2000);
  });

  it('propagates verification failures and warnings across materials', () => {
    const problem: ProjectProblem = {
      materials: [
        {
          id: 'ok-board',
          kind: 'board',
          problem: {
            parts: [{ id: 'p1', length: 24, quantity: 1 }],
            stock: [{ id: 's1', length: 96, price: 500 }],
            kerf: 0,
            trim: 0,
          },
        },
        {
          id: 'bad-sheet',
          kind: 'sheet',
          problem: {
            parts: [{ id: 'too-big', length: 100, width: 100, quantity: 1 }],
            stock: [{ id: 's2', length: 48, width: 48, price: 1000 }],
            kerf: 0,
            trim: 0,
          },
        },
      ],
    };

    const result = optimizeProject(problem);
    expect(result.materials[0]!.result.verification.valid).toBe(true);
    expect(result.materials[1]!.result.verification.valid).toBe(false);
    expect(result.verification.valid).toBe(false);
    expect(result.verification.errors.length).toBeGreaterThan(0);
    expect(result.verification.errors).toEqual(result.materials[1]!.result.verification.errors);
    expect(result.warnings).toEqual(result.materials[1]!.result.warnings);
    expect('name' in result.materials[0]!).toBe(false);
  });

  it('optimizes valid project parts and propagates a missing sheet width diagnostic', () => {
    const problem: ProjectProblem = {
      materials: [
        {
          id: 'board',
          kind: 'board',
          problem: {
            parts: [{ id: 'board-part', length: 24, quantity: 1 }],
            stock: [{ id: 'board-stock', length: 96, price: 500 }],
            kerf: 0,
            trim: 0,
          },
        },
        {
          id: 'sheet',
          kind: 'sheet',
          problem: {
            parts: [
              { id: 'sheet-part', length: 24, width: 18, quantity: 1 },
              { id: 'missing-width', length: 12, width: 0, quantity: 1 },
            ],
            stock: [{ id: 'sheet-stock', length: 48, width: 48, price: 1000 }],
            kerf: 0,
            trim: 0,
          },
        },
      ],
    };

    const result = optimizeProject(problem);
    expect(result.materials[0]!.result.plans).toHaveLength(1);
    const sheetResult = result.materials[1]!;
    expect(sheetResult.kind).toBe('sheet');
    expect(sheetResult.result.plans).toHaveLength(1);
    if (sheetResult.kind === 'sheet') {
      expect(sheetResult.result.plans[0]!.placements.map((placement) => placement.partId)).toEqual(['sheet-part']);
    }
    expect(result.totalCost).toBe(1500);
    expect(result.warnings).toContainEqual(expect.objectContaining({ code: 'missing-width', partId: 'missing-width' }));
    expect(result.verification.valid).toBe(false);
    expect(result.verification.errors).toContainEqual(expect.objectContaining({ code: 'missing-width', partId: 'missing-width' }));
  });

  it('rejects duplicate material IDs with invalid-input warning and verification error', () => {
    const boardProblem = {
      parts: [{ id: 'p1', length: 24, quantity: 1 }],
      stock: [{ id: 's1', length: 96, price: 500 }],
      kerf: 0,
      trim: 0,
    };
    const problem: ProjectProblem = {
      materials: [
        { id: 'dup', name: 'First', kind: 'board', problem: boardProblem },
        { id: 'dup', name: 'Second', kind: 'board', problem: boardProblem },
      ],
    };

    const result = optimizeProject(problem);
    expect(result.materials).toEqual([]);
    expect(result.totalCost).toBe(0);
    expect(result.verification.valid).toBe(false);
    expect(result.verification.errors).toHaveLength(1);
    expect(result.verification.errors[0]?.code).toBe('invalid-input');
    expect(result.verification.errors[0]?.message).toContain('unique');
    expect(result.warnings).toEqual([
      { code: 'invalid-input', message: result.verification.errors[0]!.message },
    ]);
  });

  it('produces plain JSON-serializable results that round-trip cleanly', () => {
    const problem: ProjectProblem = {
      materials: [
        {
          id: 'm1',
          name: 'Oak',
          kind: 'board',
          problem: {
            parts: [{ id: 'p1', length: 30, quantity: 2 }],
            stock: [{ id: 's1', length: 96, price: 1200 }],
            kerf: 1,
            trim: 2,
          },
        },
        {
          id: 'm2',
          kind: 'sheet',
          problem: {
            parts: [{ id: 'p2', length: 20, width: 10, quantity: 1 }],
            stock: [{ id: 's2', length: 48, width: 24, price: 2500 }],
            kerf: 1,
            trim: 0,
          },
        },
      ],
    };

    const result = optimizeProject(problem);
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it('exposes the exact public runtime API surface from src/index.ts', () => {
    expect(Object.keys(cutlistCore).sort()).toEqual([
      'UM_PER_INCH',
      'boardFootPrice',
      'cutRows',
      'formatCutCsv',
      'formatResultJson',
      'inchesFromUm',
      'millimetersFromUm',
      'optimizeBoards',
      'optimizeProject',
      'optimizeSheets',
      'umFromInches',
      'umFromMillimeters',
      'verifyBoardPlan',
      'verifyProjectPools',
      'verifySheetPlan',
    ]);
  });

  it('fails project verification when combined material costs exceed safe integer range', () => {
    const materialCost = 6_004_799_503_160_662;
    const problem: ProjectProblem = {
      materials: [
        {
          id: 'b',
          kind: 'board',
          problem: {
            parts: [{ id: 'bp', length: 100, quantity: 1 }],
            stock: [{ id: 'bs', length: 100, price: materialCost }],
            kerf: 0,
            trim: 0,
          },
        },
        {
          id: 's',
          kind: 'sheet',
          problem: {
            parts: [{ id: 'sp', length: 100, width: 100, quantity: 1 }],
            stock: [{ id: 'ss', length: 100, width: 100, price: materialCost }],
            kerf: 0,
            trim: 0,
          },
        },
      ],
    };

    const result = optimizeProject(problem);
    expect(result.materials[0]!.result.verification.valid).toBe(true);
    expect(result.materials[1]!.result.verification.valid).toBe(true);
    expect(result.totalCost).toBeGreaterThan(Number.MAX_SAFE_INTEGER);
    expect(result.verification.valid).toBe(false);
    expect(result.verification.errors).toEqual([
      { code: 'cost-mismatch', message: 'Project total cost is not a safe integer' },
    ]);
    expect(result.warnings).toEqual([
      { code: 'invalid-plan', message: 'Project total cost is not a safe integer' },
    ]);
  });

  it('rejects pool count accumulation that exceeds safe integer range', () => {
    const count = 5_000_000_000_000_000;
    const problem: ProjectProblem = {
      stockPools: [{ id: 'pool', kind: 'board', ownedQuantity: 9_007_199_254_740_991, quantityLimit: 10 }],
      materials: [
        {
          id: 'm1',
          kind: 'board',
          problem: {
            parts: [{ id: 'p1', length: 10, quantity: 1 }],
            stock: [{ id: 's1', length: 20, price: 5, poolId: 'pool' }],
            kerf: 0,
            trim: 0,
          },
        },
      ],
    };
    const tamperedResult = {
      materials: [
        {
          id: 'm1',
          kind: 'board',
          result: {
            plans: [
              { stockId: 's1', stockCount: count, ownedUsed: count, cost: 0, usedLength: 10, wasteLength: 10, offcuts: [], cuts: [{ partId: 'p1', length: 10 }] },
              { stockId: 's1', stockCount: count, ownedUsed: count, cost: 0, usedLength: 10, wasteLength: 10, offcuts: [], cuts: [{ partId: 'p1', length: 10 }] },
            ],
            warnings: [],
            totalCost: 0,
            verification: { valid: true, errors: [] },
          },
        },
      ],
      pools: [
        {
          id: 'pool',
          kind: 'board',
          ownedUsed: count + count,
          purchased: 0,
          materials: [{ materialId: 'm1', ownedUsed: count + count, purchased: 0 }],
        },
      ],
      totalCost: 0,
      warnings: [],
      verification: { valid: true, errors: [] },
    } as ProjectResult;

    const verified = verifyProjectPools(problem, tamperedResult);
    expect(verified.valid).toBe(false);
    expect(verified.errors.map(e => e.code)).toContain('pool-total-mismatch');
  });
});
