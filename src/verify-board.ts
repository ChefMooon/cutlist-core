import { safeProduct, safeSum } from './exact.js';
import type { BoardPlan, BoardProblem, BoardStock, VerificationError, VerificationResult } from './types.js';
import { boardFootPriceExact } from './units.js';
import { validateBoardProblem } from './validate.js';

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

const error = (code: VerificationError['code'], message: string, partId?: string): VerificationError => ({
  code,
  message,
  ...(partId ? { partId } : {}),
});

/** Independently checks board plan quantities, dimensions, inventory, and costs. */
export function verifyBoardPlan(problem: BoardProblem, plans: BoardPlan[]): VerificationResult {
  const inputErrors = validateBoardProblem(problem).filter(
    e => !(e.code === 'invalid-input' && e.message.startsWith('Price is not representable: ')),
  );
  if (inputErrors.length) return { valid: false, errors: inputErrors };
  if (!Array.isArray(plans)) {
    return { valid: false, errors: [{ code: 'invalid-input', message: 'Plans must be an array' }] };
  }

  const errors: VerificationError[] = [];
  const parts = new Map(problem.parts.map(part => [part.id, part]));
  const expected = new Map(problem.parts.map(part => [part.id, part.quantity]));
  const missingLengthPartIds = new Set(problem.parts.filter(part => part.length === undefined || part.length <= 0).map(part => part.id));
  const reportedMissing = new Set<string>();
  const stocks = new Map(problem.stock.map(stock => [stock.id, stock]));
  const seen = new Map<string, number>();
  const usage = new Map<string, { owned: number; purchased: number }>();
  const planCosts: number[] = [];
  const minOffcut = problem.minOffcut ?? 0;

  for (const plan of plans) {
    if (
      !isRecord(plan) ||
      typeof plan.stockId !== 'string' ||
      !Array.isArray(plan.cuts) ||
      !plan.cuts.every(
        cut => isRecord(cut) && typeof cut.partId === 'string' && Number.isSafeInteger(cut.length),
      )
    ) {
      errors.push(error('invalid-input', 'Malformed board plan'));
      continue;
    }
    const stock = stocks.get(plan.stockId);
    if (!stock) {
      errors.push(error('unknown-stock', `Unknown stock: ${plan.stockId}`));
      continue;
    }
    if (plan.stockCount !== 1) errors.push(error('invalid-stock-count', `Stock count must be 1: ${stock.name ?? stock.id}`));

    let used = problem.trim;
    const cuts = Array.isArray(plan.cuts) ? plan.cuts : [];
    for (const cut of cuts) {
      const part = parts.get(cut.partId);
      if (!part) {
        errors.push(error('unexpected-part', `Unexpected part cut: ${cut.partId}`, cut.partId));
      } else if (missingLengthPartIds.has(part.id)) {
        if (!reportedMissing.has(part.id)) errors.push(error('missing-length', `Part is missing a usable length: ${part.name ?? part.id}`, part.id));
        reportedMissing.add(part.id);
      } else if (cut.length !== part.length) {
        errors.push(error('cut-length-mismatch', `Cut length mismatch: ${part.name ?? part.id}`, part.id));
      } else {
        seen.set(part.id, (seen.get(part.id) ?? 0) + 1);
        if (part.crossSection) {
          if (stock.width === undefined || stock.thickness === undefined) {
            errors.push(error('cross-section-unverified', `Stock cross-section is unverified: ${stock.name ?? stock.id} for ${part.name ?? part.id}`, part.id));
          } else {
            const fits = (part.crossSection.width <= stock.width && part.crossSection.thickness <= stock.thickness) ||
              (part.crossSection.thickness <= stock.width && part.crossSection.width <= stock.thickness);
            if (!fits) errors.push(error('cross-section-undersize', `Stock cross-section is undersized: ${stock.name ?? stock.id} for ${part.name ?? part.id}`, part.id));
          }
        }
      }
      used += cut.length;
    }
    used += Math.max(0, cuts.length - 1) * problem.kerf;
    if (used > stock.length) errors.push(error('stock-length-exceeded', `Stock length exceeded: ${stock.name ?? stock.id}`));
    const waste = stock.length - used;
    if (plan.usedLength !== used || plan.wasteLength !== waste) errors.push(error('length-totals-mismatch', `Length totals mismatch: ${stock.name ?? stock.id}`));
    const expectedOffcuts = waste > 0 && waste >= minOffcut ? [waste] : [];
    if (!Array.isArray(plan.offcuts) || plan.offcuts.length !== expectedOffcuts.length || plan.offcuts.some((item, index) => item !== expectedOffcuts[index])) {
      errors.push(error('offcut-mismatch', `Offcuts mismatch: ${stock.name ?? stock.id}`));
    }
    if (!Number.isInteger(plan.ownedUsed) || (plan.ownedUsed !== 0 && plan.ownedUsed !== 1)) {
      errors.push(error('owned-count-invalid', `Owned count must be 0 or 1: ${stock.name ?? stock.id}`));
    }
    const ownedUsed = Number.isInteger(plan.ownedUsed) ? plan.ownedUsed : 0;
    const purchased = Math.max(0, plan.stockCount - ownedUsed);
    const prior = usage.get(stock.id) ?? { owned: 0, purchased: 0 };
    prior.owned += ownedUsed;
    prior.purchased += purchased;
    usage.set(stock.id, prior);

    const unitPrice = boardPrice(stock, problem);
    if (purchased > 0 && unitPrice === undefined) {
      if (stock.priceBasis === 'board-foot' && stock.price !== undefined && stock.price > 0) {
        errors.push(error('missing-price', `Purchase price is not representable: ${stock.name ?? stock.id}`));
      } else {
        errors.push(error('missing-price', `Missing positive price: ${stock.name ?? stock.id}`));
      }
    }
    const expectedCost = safeProduct(unitPrice ?? 0, purchased);
    if (expectedCost === undefined) {
      errors.push(error('cost-mismatch', `Cost is not a safe integer: ${stock.name ?? stock.id}`));
    } else if (plan.cost !== expectedCost) {
      errors.push(error('cost-mismatch', `Cost mismatch: ${stock.name ?? stock.id}`));
    }
    planCosts.push(plan.cost);
  }
  if (safeSum(planCosts) === undefined) {
    errors.push(error('cost-mismatch', 'Total cost is not a safe integer'));
  }

  for (const [partId, quantity] of expected) {
    if (missingLengthPartIds.has(partId)) {
      const part = parts.get(partId)!;
      if (quantity > 0 && !reportedMissing.has(partId)) errors.push(error('missing-length', `Part is missing a usable length: ${part.name ?? part.id}`, partId));
    } else if ((seen.get(partId) ?? 0) !== quantity) errors.push(error('part-quantity-mismatch', `Part quantity mismatch: ${parts.get(partId)?.name ?? partId}`, partId));
  }
  for (const [stockId, counts] of usage) {
    const stock = stocks.get(stockId)!;
    if (counts.owned > (stock.ownedQuantity ?? 0)) errors.push(error('owned-stock-exceeded', `Owned stock exceeded: ${stock.name ?? stock.id}`));
    if (stock.quantityLimit !== undefined && counts.purchased > stock.quantityLimit) errors.push(error('stock-limit-exceeded', `Stock limit exceeded: ${stock.name ?? stock.id}`));
  }
  return { valid: errors.length === 0, errors };
}

function boardPrice(stock: BoardStock, problem: BoardProblem): number | undefined {
  if (stock.price === undefined || stock.price <= 0) return undefined;
  if (stock.priceBasis === 'board-foot') {
    return boardFootPriceExact({ length: stock.length, width: stock.width!, thickness: stock.thickness!, price: stock.price }, problem.unitsPerInch!);
  }
  return stock.price;
}
