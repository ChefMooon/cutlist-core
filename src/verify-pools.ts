import { safeSum } from './exact.js';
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
    const problemMaterialKeys = new Set<string>();
    for (const material of problem.materials) {
      problemMaterialKeys.add(`${material.kind}:${material.id}`);
    }
    const materialResults = isRecord(result) && Array.isArray(result.materials) ? result.materials : [];
    const materialResultCounts = new Map<string, number>();
    for (let i = 0; i < materialResults.length; i++) {
      const materialResult = materialResults[i];
      if (!isRecord(materialResult) || typeof materialResult.kind !== 'string' || typeof materialResult.id !== 'string') {
        errors.push({ code: 'pool-total-mismatch', message: `Invalid material result at index ${i}` });
        continue;
      }
      const key = `${materialResult.kind}:${materialResult.id}`;
      materialResultCounts.set(key, (materialResultCounts.get(key) ?? 0) + 1);
    }
    const reportedMaterialKeys = new Set<string>();
    for (let i = 0; i < materialResults.length; i++) {
      const materialResult = materialResults[i];
      if (!isRecord(materialResult) || typeof materialResult.kind !== 'string' || typeof materialResult.id !== 'string') continue;
      const key = `${materialResult.kind}:${materialResult.id}`;
      if (reportedMaterialKeys.has(key)) continue;
      reportedMaterialKeys.add(key);
      if ((materialResultCounts.get(key) ?? 0) > 1) {
        errors.push({ code: 'pool-total-mismatch', message: `Duplicate material result: ${materialResult.id}` });
      }
      if (!problemMaterialKeys.has(key)) {
        errors.push({ code: 'pool-total-mismatch', message: `Unexpected material result: ${materialResult.id}` });
      }
      if (!isRecord(materialResult.result) || !Array.isArray(materialResult.result.plans)) {
        errors.push({ code: 'pool-total-mismatch', message: `Invalid material result payload: ${materialResult.id}` });
      }
    }
    for (const material of problem.materials) {
      const key = `${material.kind}:${material.id}`;
      if (!reportedMaterialKeys.has(key)) {
        errors.push({ code: 'pool-total-mismatch', message: `Missing material result: ${material.id}` });
      }
    }
    if (errors.length > 0) return { valid: false, errors };

    const pools = problem.stockPools ?? [];
    const poolUsage = pools.map(pool => ({
      id: pool.id,
      kind: pool.kind,
      ownedUsed: 0,
      purchased: 0,
      materials: [] as { materialId: string; ownedUsed: number; purchased: number }[],
    }));
    const poolExactTotals = pools.map(() => ({ ownedUsed: 0n, purchased: 0n }));
    let poolCountOverflow = false;

    for (const material of problem.materials) {
      if (!isRecord(material) || !isRecord(material.problem) || !Array.isArray(material.problem.stock)) continue;
      const usage = poolUsage.flatMap((pool, poolIndex) => {
        const entries = material.problem.stock.filter(stock => isRecord(stock) && stock.poolId === pool.id);
        return entries.length ? [{ pool, poolIndex, stockIds: entries.filter(isRecord).map(stock => stock.id).filter(id => typeof id === 'string' && id.length > 0) }] : [];
      });
      for (const { pool, poolIndex, stockIds } of usage) {
        const materialResult = materialResults.find(candidate => isRecord(candidate) && candidate.id === material.id && candidate.kind === material.kind);
        const candidatePlans = isRecord(materialResult) && isRecord(materialResult.result) && Array.isArray(materialResult.result.plans)
          ? materialResult.result.plans
          : [];
        const plans = candidatePlans.filter(plan => isRecord(plan) && typeof plan.stockId === 'string' && plan.stockId.length > 0 && stockIds.includes(plan.stockId));
        const ownedValues = plans.map(plan => planCount(plan.ownedUsed));
        const purchasedValues = plans.map(plan => Math.max(0, planCount(plan.stockCount) - planCount(plan.ownedUsed)));
        for (const value of ownedValues) poolExactTotals[poolIndex]!.ownedUsed += BigInt(value);
        for (const value of purchasedValues) poolExactTotals[poolIndex]!.purchased += BigInt(value);
        const ownedUsed = safeSum(ownedValues);
        const purchased = safeSum(purchasedValues);
        const nextOwnedUsed = ownedUsed === undefined ? undefined : safeSum([pool.ownedUsed, ownedUsed]);
        const nextPurchased = purchased === undefined ? undefined : safeSum([pool.purchased, purchased]);
        if (ownedUsed === undefined || purchased === undefined || nextOwnedUsed === undefined || nextPurchased === undefined) {
          poolCountOverflow = true;
          continue;
        }
        pool.ownedUsed = nextOwnedUsed;
        pool.purchased = nextPurchased;
        pool.materials.push({ materialId: material.id, ownedUsed, purchased });
      }
    }

    poolExactTotals.forEach((totals, index) => {
      const source = pools[index]!;
      if (totals.ownedUsed > BigInt(source.ownedQuantity ?? 0)) {
        errors.push({ code: 'pool-owned-exceeded', message: `Stock pool ${source.id} uses more owned stock than available` });
      }
      if (source.quantityLimit !== undefined && totals.purchased > BigInt(source.quantityLimit)) {
        errors.push({ code: 'pool-limit-exceeded', message: `Stock pool ${source.id} exceeds its purchase limit` });
      }
    });

    const reported = isRecord(result) ? result.pools : undefined;
    const matches = !poolCountOverflow && (problem.stockPools === undefined
      ? reported === undefined
      : Array.isArray(reported) && stableJson(reported) === stableJson(poolUsage));
    if (!matches) errors.push({ code: 'pool-total-mismatch', message: 'Reported stock pool usage does not match the material plans' });
    return { valid: errors.length === 0, errors };
  } catch {
    return { valid: false, errors: [{ code: 'invalid-input', message: 'Project result could not be verified' }] };
  }
}
