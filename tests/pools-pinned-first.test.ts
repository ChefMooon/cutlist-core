import { describe, expect, it } from 'vitest';
import { optimizeBoards, optimizeProject } from '../src/index.js';
import type { BoardProblem, ProjectMaterial, ProjectMaterialResult, ProjectProblem, ProjectResult } from '../src/index.js';

function stablePinnedFirst(materials: ProjectMaterial[]): ProjectMaterial[] {
  return materials
    .map((material, index) => ({ material, index }))
    .sort((left, right) => {
      const leftPriority = left.material.id.startsWith('pinned-') ? 0 : 1;
      const rightPriority = right.material.id.startsWith('pinned-') ? 0 : 1;
      return leftPriority - rightPriority || left.index - right.index;
    })
    .map(({ material }) => material);
}

const makeProblem = (order: 'pinned-first' | 'general-first'): ProjectProblem => {
  const materials: ProjectMaterial[] = [
    {
      id: 'pinned-a',
      kind: 'board',
      problem: {
        parts: [{ id: 'pinned-part', length: 900, quantity: 1 }],
        stock: [{ id: 'pinned-stock', length: 1000, price: 100, poolId: 'shared' }],
        kerf: 0,
        trim: 0,
      },
    },
    {
      id: 'general-b',
      kind: 'board',
      problem: {
        parts: [{ id: 'general-part', length: 900, quantity: 2 }],
        stock: [{ id: 'general-stock', length: 1000, price: 100, poolId: 'shared' }],
        kerf: 0,
        trim: 0,
      },
    },
  ];
  return {
    stockPools: [{ id: 'shared', kind: 'board', ownedQuantity: 1, quantityLimit: 2 }],
    materials: order === 'pinned-first' ? materials : [...materials].reverse(),
  };
};

// Independent reservation oracle: follow the supplied order, optimize each
// material directly, and reserve quantities as it goes.
function reservationOracle(problem: ProjectProblem): ProjectMaterialResult[] {
  const pool = problem.stockPools?.[0];
  if (!pool) throw new Error('Expected shared pool');
  let owned = pool.ownedQuantity ?? 0;
  let limit = pool.quantityLimit;
  const results: ProjectMaterialResult[] = [];

  for (const material of problem.materials) {
    if (material.kind !== 'board') throw new Error('Expected board material');
    const boardProblem: BoardProblem = {
      ...material.problem,
      stock: material.problem.stock.map(({ poolId: _poolId, ...stock }) => ({
        ...stock,
        ownedQuantity: owned,
        ...(limit === undefined ? {} : { quantityLimit: limit }),
      })),
    };
    const result = optimizeBoards(boardProblem);
    const ownedUsed = result.plans.reduce((sum, plan) => sum + plan.ownedUsed, 0);
    const purchased = result.plans.reduce((sum, plan) => sum + plan.stockCount - plan.ownedUsed, 0);
    owned = Math.max(0, owned - ownedUsed);
    if (limit !== undefined) limit = Math.max(0, limit - purchased);
    results.push({ id: material.id, ...(material.name === undefined ? {} : { name: material.name }), kind: 'board', result });
  }
  return results;
}

function byMaterial(result: ProjectResult): Map<string, ProjectMaterialResult> {
  return new Map(result.materials.map(material => [material.id, material]));
}

describe('shared pool pinned-first reservation', () => {
  it('matches full independent results for pinned-first and general-first order', () => {
    const generalFirst = makeProblem('general-first');
    const pinnedFirst = { ...generalFirst, materials: stablePinnedFirst(generalFirst.materials) };
    for (const [problem, costs] of [[pinnedFirst, [0, 200]], [generalFirst, [100, 100]]] as const) {
      const actual = optimizeProject(problem);
      expect(actual.verification.valid).toBe(true);
      expect(byMaterial(actual)).toEqual(new Map(reservationOracle(problem).map(material => [material.id, material])));
      expect(actual.totalCost).toBe(200);
      expect(actual.materials.map(material => material.result.totalCost)).toEqual(costs);
      expect(actual.pools).toEqual([{
        id: 'shared',
        kind: 'board',
        ownedUsed: 1,
        purchased: 2,
        materials: problem.materials.map(material => ({
          materialId: material.id,
          ownedUsed: material.id === 'pinned-a' ? (costs[0] === 0 ? 1 : 0) : (costs[0] === 0 ? 0 : 1),
          purchased: material.id === 'pinned-a' ? (costs[0] === 0 ? 0 : 1) : (costs[0] === 0 ? 2 : 1),
        })),
      }]);
    }
  });
});
