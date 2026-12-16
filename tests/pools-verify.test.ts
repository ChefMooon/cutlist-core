import { describe, expect, it } from 'vitest';
import { optimizeBoards, optimizeProject, verifyProjectPools } from '../src/index.js';
import type { BoardProblem, ProjectProblem, ProjectResult } from '../src/index.js';

function setup(ownedQuantity = 0, quantityLimit = 1): ProjectProblem {
  return {
    stockPools: [{ id: 'pool', kind: 'board', ownedQuantity, quantityLimit }],
    materials: ['first', 'second'].map(id => ({
      id,
      kind: 'board' as const,
      problem: {
        parts: [{ id: `${id}-part`, length: 10, quantity: 1 }],
        stock: [{ id: `${id}-stock`, length: 20, price: 5, poolId: 'pool' }],
        kerf: 0,
        trim: 0,
      },
    })),
  };
}

function individuallyValidResult(problem: ProjectProblem, ownedUsed = 0): ProjectResult {
  const materials = problem.materials.map(material => {
    const boardProblem = { ...material.problem, stock: material.problem.stock.map(({ poolId: _poolId, ...stock }) => stock) } as BoardProblem;
    const result = optimizeBoards(boardProblem);
    if (result.plans[0]) result.plans[0].ownedUsed = ownedUsed;
    return { id: material.id, kind: 'board' as const, result };
  });
  return {
    materials,
    pools: [{ id: 'pool', kind: 'board', ownedUsed: 0, purchased: 0, materials: [] }],
    totalCost: materials.reduce((sum, material) => sum + material.result.totalCost, 0),
    warnings: [],
    verification: { valid: true, errors: [] },
  };
}

describe('verifyProjectPools', () => {
  it('rejects combined purchases over the pool limit when each material is valid alone', () => {
    const problem = setup();
    const result = individuallyValidResult(problem);
    expect(result.materials.every(material => material.result.verification.valid)).toBe(true);
    const verification = verifyProjectPools(problem, result);
    expect(verification.valid).toBe(false);
    expect(verification.errors.map(error => error.code)).toContain('pool-limit-exceeded');
  });

  it('clamps malformed negative purchase counts so they cannot hide another material purchase', () => {
    const problem = setup(5, 0);
    const result = individuallyValidResult(problem);
    result.materials[0]!.result.plans[0]!.ownedUsed = 2;
    result.pools = [{ id: 'pool', kind: 'board', ownedUsed: 2, purchased: 1, materials: [
      { materialId: 'first', ownedUsed: 2, purchased: 0 },
      { materialId: 'second', ownedUsed: 0, purchased: 1 },
    ] }];
    const verification = verifyProjectPools(problem, result);
    expect(verification.errors.map(error => error.code)).toContain('pool-limit-exceeded');
  });

  it('rejects combined owned use over the pool quantity', () => {
    const problem = setup(1, 5);
    const result = individuallyValidResult(problem, 1);
    expect(result.materials.every(material => material.result.verification.valid)).toBe(true);
    expect(verifyProjectPools(problem, result).errors.map(error => error.code)).toContain('pool-owned-exceeded');
  });

  it('rejects a tampered or missing pool report', () => {
    const problem = setup(1, 2);
    const result = optimizeProject(problem);
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
    const tampered = structuredClone(result);
    tampered.pools![0]!.purchased += 1;
    expect(verifyProjectPools(problem, tampered).errors.map(error => error.code)).toContain('pool-total-mismatch');
    const missing = structuredClone(result);
    delete missing.pools;
    expect(verifyProjectPools(problem, missing).errors.map(error => error.code)).toContain('pool-total-mismatch');
  });

  it('rejects a duplicated pooled material result even when its pool report is unchanged', () => {
    const problem: ProjectProblem = {
      stockPools: [{ id: 'pool', kind: 'board', quantityLimit: 1 }],
      materials: [{
        id: 'single',
        kind: 'board',
        problem: { parts: [{ id: 'part', length: 10, quantity: 1 }], stock: [{ id: 'stock', length: 20, price: 5, poolId: 'pool' }], kerf: 0, trim: 0 },
      }],
    };
    const result = optimizeProject(problem);
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
    result.materials.push(structuredClone(result.materials[0]!));
    expect(verifyProjectPools(problem, result)).toEqual({
      valid: false,
      errors: [{ code: 'pool-total-mismatch', message: 'Duplicate material result: single' }],
    });
  });

  it('rejects duplicate results in a two-material project while accepting normal optimizer output', () => {
    const problem = setup();
    const result = optimizeProject(problem);
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
    result.materials.push(structuredClone(result.materials[0]!));
    expect(verifyProjectPools(problem, result)).toEqual({
      valid: false,
      errors: [{ code: 'pool-total-mismatch', message: 'Duplicate material result: first' }],
    });
  });

  it('skips malformed non-record and unindexable material results', () => {
    const problem: ProjectProblem = { materials: [] };
    const result = {
      materials: [null, null, 'bad', {}, {}, { id: 1, kind: 'board' }],
    } as unknown as ProjectResult;
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
  });

  it('does not treat board and sheet results with the same id as duplicates', () => {
    const problem: ProjectProblem = { materials: [] };
    const result = { materials: [{ id: 'shared', kind: 'board' }, { id: 'shared', kind: 'sheet' }] } as unknown as ProjectResult;
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
  });

  it('returns input errors without throwing for invalid problems', () => {
    const problem = { stockPools: [{ id: 'pool', kind: 'board' }, { id: 'pool', kind: 'board' }], materials: [] } as unknown as ProjectProblem;
    expect(() => verifyProjectPools(problem, {} as ProjectResult)).not.toThrow();
    expect(verifyProjectPools(problem, {} as ProjectResult).errors[0]?.code).toBe('duplicate-pool');
  });

  it('requires an empty report when an empty pool list is declared', () => {
    const problem: ProjectProblem = { materials: [], stockPools: [] };
    const withReport = { materials: [], pools: [], totalCost: 0, warnings: [], verification: { valid: true, errors: [] } } as ProjectResult;
    expect(verifyProjectPools(problem, withReport)).toEqual({ valid: true, errors: [] });
    expect(verifyProjectPools(problem, { ...withReport, pools: undefined })).toMatchObject({
      valid: false,
      errors: [{ code: 'pool-total-mismatch' }],
    });
    expect(verifyProjectPools({ materials: [] }, withReport).errors.map(error => error.code)).toContain('pool-total-mismatch');
  });

  it('skips malformed stock entries without returning a verifier exception error', () => {
    const problem = {
      stockPools: [{ id: 'pool', kind: 'board' }],
      materials: [{ id: 'bad', kind: 'board', problem: { parts: [], stock: [null], kerf: 0, trim: 0 } }],
    } as unknown as ProjectProblem;
    const result = optimizeProject(problem);
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
  });

  it('ignores plans with an undefined stock id and verifies the matching zero-use report', () => {
    const problem = {
      stockPools: [{ id: 'pool', kind: 'board', quantityLimit: 0 }],
      materials: [{ id: 'm', kind: 'board', problem: {
        parts: [], stock: [{ id: 'stock', length: 20, price: 5, poolId: 'pool' }], kerf: 0, trim: 0,
      } }],
    } as unknown as ProjectProblem;
    problem.materials[0]!.problem.stock[0]!.id = undefined as unknown as string;
    const result = {
      materials: [{ id: 'm', kind: 'board', result: { plans: [{ stockId: undefined, stockCount: 1, ownedUsed: 0 }] } }],
      pools: [{ id: 'pool', kind: 'board', ownedUsed: 0, purchased: 0, materials: [{ materialId: 'm', ownedUsed: 0, purchased: 0 }] }],
    } as unknown as ProjectResult;
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
    expect(() => verifyProjectPools(problem, result)).not.toThrow();
  });
});
