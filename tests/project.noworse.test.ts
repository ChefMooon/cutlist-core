import { describe, expect, it } from 'vitest';
import { optimizeProject, verifyProjectPools } from '../src/index.js';
import type { ProjectProblem } from '../src/index.js';

describe('project no-worse selection', () => {
  it('falls back when a per-material waste improvement consumes stock needed later', () => {
    const problem: ProjectProblem = {
      stockPools: [{ id: 'shared', kind: 'board', quantityLimit: 1 }],
      materials: [
        { id: 'material-a', kind: 'board', problem: { parts: [{ id: 'a1', length: 300, quantity: 1 }, { id: 'a2', length: 300, quantity: 1 }], stock: [
          { id: 'a-0-unpooled', length: 1000, price: 1 },
          { id: 'a-1-pooled', length: 800, price: 1, poolId: 'shared' },
        ], kerf: 0, trim: 0 } },
        { id: 'material-b', kind: 'board', problem: { parts: [{ id: 'b', length: 700, quantity: 1 }], stock: [{ id: 'b-pooled', length: 800, price: 1, poolId: 'shared' }], kerf: 0, trim: 0 } },
      ],
    };
    const result = optimizeProject(problem);

    expect(result.verification.valid).toBe(true);
    expect(result.materials).toHaveLength(2);
    expect(result.materials.every(material => material.result.verification.valid)).toBe(true);
    expect(result.totalCost).toBe(2);
    expect(result.materials[0]?.result.plans.map(plan => plan.stockId)).toEqual(['a-0-unpooled']);
    expect(result.materials[1]?.result.plans.map(plan => plan.stockId)).toEqual(['b-pooled']);
    expect(result.pools?.[0]).toMatchObject({ ownedUsed: 0, purchased: 1 });
    expect(verifyProjectPools(problem, result)).toEqual({ valid: true, errors: [] });
  });

  it('keeps a no-worse improvement when another requested part is unplaceable', () => {
    const result = optimizeProject({ materials: [{ id: 'boards', kind: 'board', problem: {
      parts: [{ id: 'a1', length: 300, quantity: 1 }, { id: 'a2', length: 300, quantity: 1 }, { id: 'oversize', length: 2000, quantity: 1 }],
      stock: [{ id: 'a-0-long', length: 1000, price: 1 }, { id: 'a-1-short', length: 800, price: 1 }],
      kerf: 0, trim: 0,
    } }] });

    expect(result.verification.valid).toBe(false);
    const boards = result.materials[0];
    expect(boards?.kind).toBe('board');
    if (boards?.kind === 'board') {
      expect(boards.result.plans.map(plan => plan.stockId)).toEqual(['a-1-short']);
      expect(boards.result.plans[0]?.wasteLength).toBe(200);
    }
  });

  it.each([
    ['materials is not an array', { materials: null }],
    ['a material has malformed parts', { materials: [{ id: 'broken', kind: 'board', problem: { parts: null, stock: [], kerf: 0, trim: 0 } }] }],
  ])('preserves validation output when %s', (_label, problem) => {
    expect(() => optimizeProject(problem as unknown as ProjectProblem)).not.toThrow();
    const result = optimizeProject(problem as unknown as ProjectProblem);
    expect(result.verification.valid).toBe(false);
    expect(result.verification.errors.length).toBeGreaterThan(0);
    if (problem.materials === null) {
      expect(result.materials).toEqual([]);
      expect(result.warnings).toContainEqual(expect.objectContaining({ code: 'invalid-input' }));
    } else {
      expect(result.materials[0]?.result.verification.valid).toBe(false);
      expect(result.materials[0]?.result.warnings).toContainEqual(expect.objectContaining({ code: 'invalid-input' }));
    }
  });
});

describe('project unknown cross-section ranking', () => {
  const problem: ProjectProblem = { materials: [{ id: 'boards', kind: 'board', problem: {
    parts: [{ id: 'p0', length: 18, quantity: 2 }, { id: 'p1', length: 3, quantity: 1, crossSection: { width: 3, thickness: 1 } }],
    stock: [
      { id: 's0', length: 26, price: 12, ownedQuantity: 2 },
      { id: 's1', length: 19, price: 16, ownedQuantity: 2, width: 2, thickness: 3 },
    ],
    kerf: 0, trim: 0,
  } }] };

  it('prefers a verifiable fit over lower waste at equal placement and cost', () => {
    const result = optimizeProject(problem);
    expect(result.totalCost).toBe(0);
    expect(result.verification).toEqual({ valid: true, errors: [] });
  });
});
