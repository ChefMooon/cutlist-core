import { optimizeBoardsMode } from './board.js';
import { safeSum } from './exact.js';
import { optimizeSheetsMode } from './sheet.js';
import type { ProjectMaterialResult, ProjectPoolResult, ProjectProblem, ProjectResult } from './types.js';
import { validateProjectProblem } from './validate.js';
import { verifyProjectPools } from './verify-pools.js';

function runProject(problem: ProjectProblem, mode: 'legacy' | 'best'): ProjectResult {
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
      const result = optimizeBoardsMode({ ...material.problem, stock }, mode);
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
    const result = optimizeSheetsMode({ ...material.problem, stock }, mode);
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
  const totalCostSafe = safeSum(materials.map(material => material.result.totalCost)) !== undefined;
  const totalCostErrors = totalCostSafe
    ? []
    : [{ code: 'cost-mismatch' as const, message: 'Project total cost is not a safe integer' }];
  projectResult.verification = {
    valid: materials.every(material => material.result.verification.valid) && poolVerification.valid && totalCostSafe,
    errors: [...verificationErrors, ...poolErrors, ...totalCostErrors],
  };
  if (poolErrors.length > 0) {
    projectResult.warnings.push(...poolErrors.map(error => ({ code: 'invalid-plan' as const, message: error.message, ...(error.partId ? { partId: error.partId } : {}) })));
  }
  if (!totalCostSafe) {
    projectResult.warnings.push({ code: 'invalid-plan', message: 'Project total cost is not a safe integer' });
  }
  return projectResult;
}

function projectUnplaced(problem: ProjectProblem, result: ProjectResult): number {
  return problem.materials.reduce((sum, material) => {
    const planned = result.materials.find(candidate => candidate.id === material.id);
    if (!planned) return sum;
    const placed = new Map<string, number>();
    if (planned.kind === 'board') {
      for (const plan of planned.result.plans) for (const piece of plan.cuts) placed.set(piece.partId, (placed.get(piece.partId) ?? 0) + 1);
    } else {
      for (const plan of planned.result.plans) for (const placement of plan.placements) placed.set(placement.partId, (placed.get(placement.partId) ?? 0) + 1);
    }
    return sum + material.problem.parts.reduce((materialSum, part) => materialSum + Math.max(0, part.quantity - (placed.get(part.id) ?? 0)), 0);
  }, 0);
}

function boardWaste(result: ProjectResult): bigint {
  return result.materials.reduce((sum, material) => sum + (material.kind === 'board'
    ? material.result.plans.reduce((waste, plan) => waste + BigInt(plan.wasteLength), 0n) : 0n), 0n);
}

function sheetWaste(result: ProjectResult): bigint {
  return result.materials.reduce((sum, material) => sum + (material.kind === 'sheet'
    ? material.result.plans.reduce((waste, plan) => waste + BigInt(plan.wasteArea), 0n) : 0n), 0n);
}

// The board verifier reports one error per cut placed on stock with an unknown cross-section.
function projectUnknownFits(result: ProjectResult): number {
  return result.materials.reduce((sum, material) =>
    sum + material.result.verification.errors.filter(error => error.code === 'cross-section-unverified').length, 0);
}

export function optimizeProject(problem: ProjectProblem): ProjectResult {
  const legacy = runProject(problem, 'legacy');
  // The comparison walks material inputs, so preserve validation failures
  // before measuring malformed project data. Incomplete plans remain eligible.
  if (legacy.warnings.some(warning => warning.code === 'invalid-input')) return legacy;
  const best = runProject(problem, 'best');
  const oldUnplaced = projectUnplaced(problem, legacy);
  const newUnplaced = projectUnplaced(problem, best);
  const oldBoardWaste = boardWaste(legacy);
  const newBoardWaste = boardWaste(best);
  const oldSheetWaste = sheetWaste(legacy);
  const newSheetWaste = sheetWaste(best);
  // Unknown cross-section fits rank after unplaced parts and cost, ahead of waste.
  if (newUnplaced === oldUnplaced && best.totalCost === legacy.totalCost) {
    const unknownChange = projectUnknownFits(best) - projectUnknownFits(legacy);
    if (unknownChange !== 0) return unknownChange < 0 ? best : legacy;
  }
  const noWorse = newUnplaced <= oldUnplaced
    && best.totalCost <= legacy.totalCost
    && newBoardWaste <= oldBoardWaste
    && newSheetWaste <= oldSheetWaste;
  const strictlyBetter = newUnplaced < oldUnplaced
    || best.totalCost < legacy.totalCost
    || newBoardWaste < oldBoardWaste
    || newSheetWaste < oldSheetWaste;
  return noWorse && strictlyBetter ? best : legacy;
}
