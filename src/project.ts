import { optimizeBoards } from './board.js';
import { optimizeSheets } from './sheet.js';
import type { ProjectMaterialResult, ProjectPoolResult, ProjectProblem, ProjectResult } from './types.js';
import { validateProjectProblem } from './validate.js';
import { verifyProjectPools } from './verify-pools.js';

export function optimizeProject(problem: ProjectProblem): ProjectResult {
  const inputErrors = validateProjectProblem(problem);
  if (inputErrors.length) {
    return {
      materials: [],
      totalCost: 0,
      warnings: inputErrors.map(error => ({
        code: 'invalid-input',
        message: error.message,
        ...(error.partId ? { partId: error.partId } : {}),
      })),
      verification: { valid: false, errors: inputErrors },
    };
  }

  const poolState = new Map((problem.stockPools ?? []).map(pool => [pool.id, {
    owned: pool.ownedQuantity ?? 0,
    limit: pool.quantityLimit,
  }]));
  const poolUsage = new Map<string, ProjectPoolResult>();
  const materials: ProjectMaterialResult[] = problem.materials.map(material => {
    const nameField = material.name !== undefined ? { name: material.name } : {};
    if (material.kind === 'board') {
      const sourceStock = material.problem.stock;
      const stock = Array.isArray(sourceStock) ? sourceStock.map(item => {
        if (item === null || typeof item !== 'object' || !('poolId' in item) || typeof item.poolId !== 'string') return item;
        const state = poolState.get(item.poolId);
        if (!state) return item;
        const { poolId: _poolId, ...pooled } = item;
        return { ...pooled, ownedQuantity: state.owned, ...(state.limit === undefined ? {} : { quantityLimit: state.limit }) };
      }) : sourceStock;
      const result = optimizeBoards({ ...material.problem, stock });
      if (Array.isArray(sourceStock)) sourceStock.forEach(item => {
        if (item === null || typeof item !== 'object' || !('poolId' in item) || typeof item.poolId !== 'string') return;
        const pool = problem.stockPools?.find(candidate => candidate.id === item.poolId);
        const state = poolState.get(item.poolId);
        if (!pool || !state) return;
        const plans = result.plans.filter(candidate => candidate.stockId === item.id);
        const ownedUsed = plans.reduce((sum, plan) => sum + plan.ownedUsed, 0);
        const purchased = plans.reduce((sum, plan) => sum + plan.stockCount - plan.ownedUsed, 0);
        state.owned = Math.max(0, state.owned - ownedUsed);
        if (state.limit !== undefined) state.limit = Math.max(0, state.limit - purchased);
        const poolResult = poolUsage.get(pool.id) ?? { id: pool.id, kind: pool.kind, ownedUsed: 0, purchased: 0, materials: [] };
        poolResult.ownedUsed += ownedUsed;
        poolResult.purchased += purchased;
        poolResult.materials.push({ materialId: material.id, ownedUsed, purchased });
        poolUsage.set(pool.id, poolResult);
      });
      return {
        id: material.id,
        ...nameField,
        kind: 'board',
        result,
      };
    }
    const sourceStock = material.problem.stock;
    const stock = Array.isArray(sourceStock) ? sourceStock.map(item => {
      if (item === null || typeof item !== 'object' || !('poolId' in item) || typeof item.poolId !== 'string') return item;
      const state = poolState.get(item.poolId);
      if (!state) return item;
      const { poolId: _poolId, ...pooled } = item;
      return { ...pooled, ownedQuantity: state.owned, ...(state.limit === undefined ? {} : { quantityLimit: state.limit }) };
    }) : sourceStock;
    const result = optimizeSheets({ ...material.problem, stock });
    if (Array.isArray(sourceStock)) sourceStock.forEach(item => {
      if (item === null || typeof item !== 'object' || !('poolId' in item) || typeof item.poolId !== 'string') return;
      const pool = problem.stockPools?.find(candidate => candidate.id === item.poolId);
      const state = poolState.get(item.poolId);
      if (!pool || !state) return;
      const plans = result.plans.filter(candidate => candidate.stockId === item.id);
      const ownedUsed = plans.reduce((sum, plan) => sum + plan.ownedUsed, 0);
      const purchased = plans.reduce((sum, plan) => sum + plan.stockCount - plan.ownedUsed, 0);
      state.owned = Math.max(0, state.owned - ownedUsed);
      if (state.limit !== undefined) state.limit = Math.max(0, state.limit - purchased);
      const poolResult = poolUsage.get(pool.id) ?? { id: pool.id, kind: pool.kind, ownedUsed: 0, purchased: 0, materials: [] };
      poolResult.ownedUsed += ownedUsed;
      poolResult.purchased += purchased;
      poolResult.materials.push({ materialId: material.id, ownedUsed, purchased });
      poolUsage.set(pool.id, poolResult);
    });
    return {
      id: material.id,
      ...nameField,
      kind: 'sheet',
      result,
    };
  });

  const projectResult: ProjectResult = {
    materials,
    ...(problem.stockPools === undefined ? {} : { pools: problem.stockPools.map(pool => poolUsage.get(pool.id) ?? { id: pool.id, kind: pool.kind, ownedUsed: 0, purchased: 0, materials: [] }) }),
    totalCost: materials.reduce((sum, material) => sum + material.result.totalCost, 0),
    warnings: materials.flatMap(material => material.result.warnings),
    verification: { valid: false, errors: [] },
  };
  const verificationErrors = materials.flatMap(material => material.result.verification.errors);
  const poolVerification = verifyProjectPools(problem, projectResult);
  const poolErrors = poolVerification.errors;
  projectResult.verification = {
    valid: materials.every(material => material.result.verification.valid) && poolVerification.valid,
    errors: [...verificationErrors, ...poolErrors],
  };
  if (poolErrors.length > 0) {
    projectResult.warnings.push(...poolErrors.map(error => ({ code: 'invalid-plan' as const, message: error.message, ...(error.partId ? { partId: error.partId } : {}) })));
  }
  return projectResult;
}
