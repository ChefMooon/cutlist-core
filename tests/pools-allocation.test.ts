import { describe, expect, it } from 'vitest';
import { optimizeProject, verifyProjectPools } from '../src/index.js';
import type { ProjectProblem } from '../src/index.js';

const board = (materialId: string, stockId: string): ProjectProblem['materials'][number] => ({
  id: materialId,
  kind: 'board',
  problem: {
    parts: [{ id: `${materialId}-part`, length: 4, quantity: 1 }],
    stock: [{ id: stockId, length: 10, price: 100, poolId: 'shared' }],
    kerf: 0,
    trim: 0,
  },
});

describe('project shared stock pool allocation', () => {
  it('allocates owned and limited purchases across materials in input order', () => {
    const problem: ProjectProblem = {
      materials: [board('first', 's1'), board('second', 's2')],
      stockPools: [{ id: 'shared', kind: 'board', ownedQuantity: 1, quantityLimit: 1 }],
    };
    const before = structuredClone(problem);
    const result = optimizeProject(problem);
    expect(result.verification.valid).toBe(true);
    expect(problem).toEqual(before);
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
    expect(result.materials.map(material => material.result.plans[0]?.ownedUsed)).toEqual([1, 0]);
    expect(result.pools).toEqual([{ id: 'shared', kind: 'board', ownedUsed: 1, purchased: 1, materials: [
      { materialId: 'first', ownedUsed: 1, purchased: 0 },
      { materialId: 'second', ownedUsed: 0, purchased: 1 },
    ] }]);
  });

  it('leaves purchase quantity unlimited when the pool limit is omitted', () => {
    const result = optimizeProject({ materials: [board('first', 's1'), board('second', 's2')], stockPools: [{ id: 'shared', kind: 'board' }] });
    expect(result.pools?.[0]).toMatchObject({ ownedUsed: 0, purchased: 2 });
    expect(result.materials.every(material => material.result.verification.valid)).toBe(true);
  });

  it('sums every plan when one pooled stock item produces multiple bins', () => {
    const result = optimizeProject({
      materials: [{
        id: 'multi-bin',
        kind: 'board',
        problem: {
          parts: [{ id: 'repeated', length: 6, quantity: 4 }],
          stock: [{ id: 'multi-stock', length: 10, price: 100, poolId: 'shared' }],
          kerf: 0,
          trim: 0,
        },
      }],
      stockPools: [{ id: 'shared', kind: 'board', ownedQuantity: 2, quantityLimit: 2 }],
    });
    expect(result.materials[0]?.result.plans).toHaveLength(4);
    expect(result.pools?.[0]).toMatchObject({ ownedUsed: 2, purchased: 2 });
    expect(result.pools?.[0]?.materials).toEqual([{ materialId: 'multi-bin', ownedUsed: 2, purchased: 2 }]);
  });

  it('counts partial material plans against shared pool stock', () => {
    const sharedStock = { id: 'stock', length: 100, price: 10, poolId: 'shared' };
    const problem: ProjectProblem = {
      materials: [
        { id: 'first', kind: 'board', problem: { parts: [{ id: 'big', length: 500, quantity: 1 }, { id: 'rail', length: 60, quantity: 1 }], stock: [sharedStock], kerf: 0, trim: 0 } },
        { id: 'second', kind: 'board', problem: { parts: [{ id: 'rail', length: 60, quantity: 2 }], stock: [sharedStock], kerf: 0, trim: 0 } },
      ],
      stockPools: [{ id: 'shared', kind: 'board', quantityLimit: 2 }],
    };
    const result = optimizeProject(problem);
    expect(result.pools?.[0]).toMatchObject({ purchased: 2 });
    expect(result.pools?.[0]?.materials).toEqual([
      { materialId: 'first', ownedUsed: 0, purchased: 1 }, { materialId: 'second', ownedUsed: 0, purchased: 1 },
    ]);
    expect(result.totalCost).toBe(20);
    expect(result.materials.map(material => material.result.warnings.map(warning => warning.code))).toEqual([
      ['oversize', 'invalid-plan'], ['capacity', 'invalid-plan'],
    ]);
    expect(result.verification.valid).toBe(false);
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
  });

  it('reports zero use for later materials after a pool is exhausted', () => {
    const result = optimizeProject({
      materials: [board('first', 's1'), board('second', 's2')],
      stockPools: [{ id: 'shared', kind: 'board', ownedQuantity: 1, quantityLimit: 0 }],
    });
    expect(result.pools?.[0]?.materials).toEqual([
      { materialId: 'first', ownedUsed: 1, purchased: 0 },
      { materialId: 'second', ownedUsed: 0, purchased: 0 },
    ]);
    expect(result.materials[1]?.result.warnings).toContainEqual(expect.objectContaining({ code: 'capacity' }));
  });

  it('rejects a mismatched pool kind without optimizing materials', () => {
    const result = optimizeProject({ materials: [board('first', 's1')], stockPools: [{ id: 'shared', kind: 'sheet' }] });
    expect(result.materials).toEqual([]);
    expect(result.pools).toBeUndefined();
    expect(result.verification.errors).toContainEqual(expect.objectContaining({ code: 'pool-kind-mismatch', message: expect.stringContaining('another kind') }));
    expect(result.warnings).toContainEqual(expect.objectContaining({ code: 'invalid-input' }));
  });

  it('omits pool results when no pools were supplied and does not mutate input', () => {
    const unpooled = board('first', 's1');
    unpooled.problem.stock[0] = { id: 's1', length: 10, price: 100 };
    const problem: ProjectProblem = { materials: [unpooled] };
    const before = structuredClone(problem);
    const result = optimizeProject(problem);
    expect(result.verification.valid).toBe(true);
    expect(result).not.toHaveProperty('pools');
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
    expect(problem).toEqual(before);
  });

  it('allocates pooled sheets and verifies the project pool report', () => {
    const problem: ProjectProblem = {
      materials: ['first', 'second'].map(id => ({
        id, kind: 'sheet' as const,
        problem: {
          parts: [{ id: `${id}-part`, length: 4, width: 4, quantity: 1 }],
          stock: [{ id: `${id}-stock`, length: 10, width: 10, price: 50, poolId: 'sheets-pool' }],
          kerf: 0, trim: 0,
        },
      })),
      stockPools: [{ id: 'sheets-pool', kind: 'sheet', ownedQuantity: 1, quantityLimit: 1 }],
    };
    const result = optimizeProject(problem);
    expect(result.verification.valid).toBe(true);
    expect(result.pools?.[0]).toMatchObject({ ownedUsed: 1, purchased: 1 });
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
  });

  it('passes malformed stock entries through for optimizer validation without throwing', () => {
    const problem = {
      materials: [{
        id: 'malformed',
        kind: 'board',
        problem: { parts: [], stock: [null], kerf: 0, trim: 0 },
      }],
      stockPools: [{ id: 'shared', kind: 'board' }],
    } as unknown as ProjectProblem;
    expect(() => optimizeProject(problem)).not.toThrow();
    const result = optimizeProject(problem);
    expect(result.materials[0]?.result.verification.valid).toBe(false);
    expect(result.materials[0]?.result.warnings).toContainEqual(expect.objectContaining({ code: 'invalid-input' }));
  });
});
