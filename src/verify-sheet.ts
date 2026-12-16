import { safeProduct, safeSum } from './exact.js';
import type { Rect, SheetCutTree, SheetPlan, SheetProblem, VerificationError, VerificationResult } from './types.js';
import { validateSheetProblem } from './validate.js';

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const rectKey = (r: Rect): string => `${r.x},${r.y},${r.width},${r.height}`;
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const isRect = (value: unknown): value is Rect => isRecord(value) &&
  Number.isSafeInteger(value.x) && Number.isSafeInteger(value.y) &&
  Number.isSafeInteger(value.width) && Number.isSafeInteger(value.height) &&
  (value.width as number) >= 0 && (value.height as number) >= 0;

export function verifySheetPlan(problem: SheetProblem, plans: SheetPlan[]): VerificationResult {
  const errors: VerificationError[] = validateSheetProblem(problem).filter(
    e => !(e.code === 'invalid-input' && e.message.startsWith('Area is not a safe integer: ')),
  );
  if (errors.length) return { valid: false, errors };
  if (!Array.isArray(plans)) return { valid: false, errors: [{ code: 'invalid-input', message: 'Plans must be an array' }] };
  const parts = new Map(problem.parts.map(p => [p.id, p]));
  const missingLengthIds = new Set(problem.parts.filter(p => p.length === undefined || p.length <= 0).map(p => p.id));
  const missingWidthIds = new Set(problem.parts.filter(p => p.width === undefined || p.width <= 0).map(p => p.id));
  const reportedMissingLength = new Set<string>();
  const reportedMissingWidth = new Set<string>();
  const reportMissingDimensions = (part: SheetProblem['parts'][number]): void => {
    if (missingLengthIds.has(part.id) && !reportedMissingLength.has(part.id)) {
      errors.push({ code: 'missing-length', message: `Part is missing a usable length: ${part.name ?? part.id}`, partId: part.id });
      reportedMissingLength.add(part.id);
    }
    if (missingWidthIds.has(part.id) && !reportedMissingWidth.has(part.id)) {
      errors.push({ code: 'missing-width', message: `Part is missing a usable width: ${part.name ?? part.id}`, partId: part.id });
      reportedMissingWidth.add(part.id);
    }
  };
  const stocks = new Map(problem.stock.map(s => [s.id, s]));
  const seen = new Map<string, number>();
  const usage = new Map<string, { owned: number; bought: number }>();
  const planCosts: number[] = [];
  for (const plan of plans) {
    if (!isRecord(plan) || typeof plan.stockId !== 'string' || !Array.isArray(plan.placements) ||
        !Array.isArray(plan.offcuts) || !isRecord(plan.cutTree) ||
        !plan.placements.every(p => isRecord(p) && typeof p.partId === 'string' && typeof p.rotated === 'boolean' && isRect(p.rect)) ||
        !plan.offcuts.every(isRect)) {
      errors.push({ code: 'invalid-input', message: 'Malformed sheet plan' });
      continue;
    }
    const stock = stocks.get(plan.stockId);
    if (!stock) { errors.push({ code: 'unknown-stock', message: `Unknown stock: ${plan.stockId}` }); continue; }
    if (plan.stockCount !== 1) errors.push({ code: 'invalid-stock-count', message: `Stock count must be 1: ${stock.name ?? stock.id}` });
    const bounds = { x: problem.trim, y: problem.trim, width: stock.width - 2 * problem.trim, height: stock.length - 2 * problem.trim };
    const leaves: { type: 'part' | 'offcut'; partId?: string; rect: Rect; rotated?: boolean }[] = [];
    const visit = (root: SheetCutTree, rootRegion: Rect): void => {
      const stack: { node: SheetCutTree; region: Rect }[] = [{ node: root, region: rootRegion }];
      while (stack.length) {
      const { node, region } = stack.pop()!;
      if (!node || typeof node !== 'object') { errors.push({ code: 'cut-tree-region-mismatch', message: 'Invalid cut tree node' }); continue; }
      if (node.type !== 'cut') {
        if (!isRect(node.rect) || rectKey(node.rect) !== rectKey(region)) errors.push({ code: 'cut-tree-region-mismatch', message: 'Cut tree leaf does not match its region' });
        const rect = isRect(node.rect) ? node.rect : region;
        if (node.type === 'part' && typeof node.partId === 'string' && typeof node.rotated === 'boolean') leaves.push({ type: 'part', partId: node.partId, rect, rotated: node.rotated });
        else if (node.type === 'offcut') leaves.push({ type: 'offcut', rect });
        else errors.push({ code: 'cut-tree-region-mismatch', message: 'Unknown cut tree leaf' });
        continue;
      }
      const horizontal = node.axis === 'y';
      const span = horizontal ? region.height : region.width;
      if ((node.axis !== 'x' && node.axis !== 'y') || !Number.isSafeInteger(node.at) || node.at <= 0 || node.at >= span || node.kerf !== problem.kerf) {
        errors.push({ code: 'invalid-guillotine-cut', message: 'Invalid guillotine cut or kerf' }); continue;
      }
      const before = horizontal ? { ...region, height: node.at } : { ...region, width: node.at };
      const afterSpan = span - node.at - node.kerf;
      const after = horizontal ? { ...region, y: region.y + node.at + node.kerf, height: Math.max(0, afterSpan) } : { ...region, x: region.x + node.at + node.kerf, width: Math.max(0, afterSpan) };
      stack.push({ node: node.after, region: after }, { node: node.before, region: before });
      }
    };
    visit(plan.cutTree, bounds);
    const unmatched = [...plan.placements];
    for (const placement of plan.placements) {
      const part = parts.get(placement.partId);
      if (part && (missingLengthIds.has(part.id) || missingWidthIds.has(part.id))) reportMissingDimensions(part);
      if (part?.grainLocked && placement.rotated) errors.push({ code: 'grain-lock-violated', message: 'Grain-locked part is rotated', partId: part.id });
    }
    for (const leaf of leaves.filter(l => l.type === 'part')) {
      const part = parts.get(leaf.partId!);
      const index = unmatched.findIndex(p => p.partId === leaf.partId && rectKey(p.rect) === rectKey(leaf.rect) && p.rotated === leaf.rotated);
      if (!part) { errors.push({ code: 'unexpected-part', message: `Unexpected part: ${leaf.partId}`, partId: leaf.partId }); continue; }
      if (index < 0) errors.push({ code: 'placement-tree-mismatch', message: 'Placement does not match cut tree', partId: part.id });
      else unmatched.splice(index, 1);
      if (missingLengthIds.has(part.id) || missingWidthIds.has(part.id)) {
        reportMissingDimensions(part);
        continue;
      }
      seen.set(part.id, (seen.get(part.id) ?? 0) + 1);
      const p = leaf.rect; const expectedWidth = leaf.rotated ? part.length : part.width; const expectedHeight = leaf.rotated ? part.width : part.length;
      if (p.width !== expectedWidth || p.height !== expectedHeight || p.x < bounds.x || p.y < bounds.y || p.x + p.width > bounds.x + bounds.width || p.y + p.height > bounds.y + bounds.height) errors.push({ code: 'invalid-placement-bounds', message: 'Placement dimensions or bounds are invalid', partId: part.id });
      if (index < 0 && leaf.rotated && part.grainLocked) errors.push({ code: 'grain-lock-violated', message: 'Grain-locked part is rotated', partId: part.id });
    }
    if (leaves.filter(l => l.type === 'part').length !== plan.placements.length || unmatched.length) errors.push({ code: 'placement-count-mismatch', message: 'Placement count does not match cut tree' });
    for (let i = 0; i < plan.placements.length; i++) for (let j = i + 1; j < plan.placements.length; j++) {
      const a = plan.placements[i]!.rect; const b = plan.placements[j]!.rect;
      if (a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y) errors.push({ code: 'placements-overlap', message: 'Sheet placements overlap' });
    }
    const usedAreaBig = plan.placements.reduce((sum, p) => sum + BigInt(p.rect.width) * BigInt(p.rect.height), 0n);
    const stockAreaBig = BigInt(stock.width) * BigInt(stock.length);
    const wasteAreaBig = stockAreaBig - usedAreaBig;
    if (
      usedAreaBig > MAX_SAFE ||
      stockAreaBig > MAX_SAFE ||
      wasteAreaBig > MAX_SAFE ||
      !Number.isSafeInteger(plan.usedArea) ||
      !Number.isSafeInteger(plan.wasteArea)
    ) {
      errors.push({ code: 'area-totals-mismatch', message: 'Sheet area is not a safe integer' });
    } else if (usedAreaBig !== BigInt(plan.usedArea) || wasteAreaBig !== BigInt(plan.wasteArea)) {
      errors.push({ code: 'area-totals-mismatch', message: 'Sheet area totals mismatch' });
    }
    const min = problem.minOffcut ?? { shortSide: 0, longSide: 0 };
    const expected = leaves.filter(l => l.type === 'offcut' && l.rect.width > 0 && l.rect.height > 0 && Math.min(l.rect.width, l.rect.height) >= min.shortSide && Math.max(l.rect.width, l.rect.height) >= min.longSide).map(l => rectKey(l.rect)).sort();
    const actual = Array.isArray(plan.offcuts) ? plan.offcuts.map(rectKey).sort() : [];
    if (expected.length !== actual.length || expected.some((key, i) => key !== actual[i])) errors.push({ code: 'offcut-mismatch', message: `Offcuts mismatch: ${stock.name ?? stock.id}` });
    if (!Number.isSafeInteger(plan.ownedUsed) || plan.ownedUsed < 0 || plan.ownedUsed > 1) errors.push({ code: 'owned-count-invalid', message: `Owned count must be 0 or 1: ${stock.name ?? stock.id}` });
    const bought = plan.stockCount - plan.ownedUsed;
    if (bought > 0 && (stock.price === undefined || stock.price <= 0)) errors.push({ code: 'missing-price', message: `Missing positive price: ${stock.name ?? stock.id}` });
    const expectedCost = safeProduct(stock.price ?? 0, bought);
    if (expectedCost === undefined) {
      errors.push({ code: 'cost-mismatch', message: `Cost is not a safe integer: ${stock.name ?? stock.id}` });
    } else if (plan.cost !== expectedCost) {
      errors.push({ code: 'cost-mismatch', message: `Cost mismatch: ${stock.name ?? stock.id}` });
    }
    planCosts.push(plan.cost);
    const u = usage.get(stock.id) ?? { owned: 0, bought: 0 }; u.owned += plan.ownedUsed; u.bought += bought; usage.set(stock.id, u);
  }
  if (safeSum(planCosts) === undefined) {
    errors.push({ code: 'cost-mismatch', message: 'Total cost is not a safe integer' });
  }
  for (const part of problem.parts) {
    if (missingLengthIds.has(part.id) || missingWidthIds.has(part.id)) {
      if (part.quantity > 0) reportMissingDimensions(part);
      if ((seen.get(part.id) ?? 0) === 0) continue;
    } else if ((seen.get(part.id) ?? 0) !== part.quantity) {
      errors.push({ code: 'part-quantity-mismatch', message: `Part quantity mismatch: ${part.name ?? part.id}`, partId: part.id });
    }
  }
  for (const [id, u] of usage) { const stock = stocks.get(id)!; if (u.owned > (stock.ownedQuantity ?? 0)) errors.push({ code: 'owned-stock-exceeded', message: `Owned stock exceeded: ${stock.name ?? stock.id}` }); if (stock.quantityLimit !== undefined && u.bought > stock.quantityLimit) errors.push({ code: 'stock-limit-exceeded', message: `Stock limit exceeded: ${stock.name ?? stock.id}` }); }
  return { valid: errors.length === 0, errors };
}
