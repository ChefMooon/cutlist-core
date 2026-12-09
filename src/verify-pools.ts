import type { ProjectProblem, ProjectResult, VerificationError, VerificationResult } from './types.js';
import { validateProjectProblem } from './validate.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function planCount(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (!isRecord(value)) return JSON.stringify(value) ?? 'undefined';
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
}

/** Independently verifies shared pool usage and its public report. */
export function verifyProjectPools(problem: ProjectProblem, result: ProjectResult): VerificationResult {
  try {
    const inputErrors = validateProjectProblem(problem);
    if (inputErrors.length > 0) return { valid: false, errors: inputErrors };

    const errors: VerificationError[] = [];
    const pools = problem.stockPools ?? [];
    const poolUsage = pools.map(pool => ({
      id: pool.id,
      kind: pool.kind,
      ownedUsed: 0,
      purchased: 0,
      materials: [] as { materialId: string; ownedUsed: number; purchased: number }[],
    }));

    for (const material of problem.materials) {
      if (!isRecord(material) || !isRecord(material.problem) || !Array.isArray(material.problem.stock)) continue;
      const usage = poolUsage.flatMap(pool => {
        const entries = material.problem.stock.filter(stock => isRecord(stock) && stock.poolId === pool.id);
        return entries.length ? [{ pool, stockIds: entries.filter(isRecord).map(stock => stock.id).filter(id => typeof id === 'string' && id.length > 0) }] : [];
      });
      for (const { pool, stockIds } of usage) {
        const materialResults = isRecord(result) && Array.isArray(result.materials) ? result.materials : [];
        const materialResult = materialResults.find(candidate => isRecord(candidate) && candidate.id === material.id && candidate.kind === material.kind);
        const candidatePlans = isRecord(materialResult) && isRecord(materialResult.result) && Array.isArray(materialResult.result.plans)
          ? materialResult.result.plans
          : [];
        const plans = candidatePlans.filter(plan => isRecord(plan) && typeof plan.stockId === 'string' && plan.stockId.length > 0 && stockIds.includes(plan.stockId));
        const ownedUsed = plans.reduce((sum, plan) => sum + planCount(plan.ownedUsed), 0);
        const purchased = plans.reduce((sum, plan) => sum + Math.max(0, planCount(plan.stockCount) - planCount(plan.ownedUsed)), 0);
        pool.ownedUsed += ownedUsed;
        pool.purchased += purchased;
        pool.materials.push({ materialId: material.id, ownedUsed, purchased });
      }
    }

    poolUsage.forEach((pool, index) => {
      const source = pools[index]!;
      if (pool.ownedUsed > (source.ownedQuantity ?? 0)) {
        errors.push({ code: 'pool-owned-exceeded', message: `Stock pool ${source.id} uses more owned stock than available` });
      }
      if (source.quantityLimit !== undefined && pool.purchased > source.quantityLimit) {
        errors.push({ code: 'pool-limit-exceeded', message: `Stock pool ${source.id} exceeds its purchase limit` });
      }
    });

    const reported = isRecord(result) ? result.pools : undefined;
    const matches = problem.stockPools === undefined
      ? reported === undefined
      : Array.isArray(reported) && stableJson(reported) === stableJson(poolUsage);
    if (!matches) errors.push({ code: 'pool-total-mismatch', message: 'Reported stock pool usage does not match the material plans' });
    return { valid: errors.length === 0, errors };
  } catch {
    return { valid: false, errors: [{ code: 'invalid-input', message: 'Project result could not be verified' }] };
  }
}
