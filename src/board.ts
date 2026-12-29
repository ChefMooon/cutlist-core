import type { BoardPart, BoardPlan, BoardProblem, BoardResult, BoardStock, PlanWarning } from './types.js';
import { boardFootPriceExact } from './units.js';
import { compareIds, validateBoardProblem } from './validate.js';
import { verifyBoardPlan } from './verify-board.js';

type Piece = { id: string; length: number; crossSection?: { width: number; thickness: number } };

function priceOf(stock: BoardStock, problem: BoardProblem): number | undefined {
  if (stock.price === undefined || stock.price <= 0) return undefined;
  if (stock.priceBasis === 'board-foot') {
    return boardFootPriceExact({ length: stock.length, width: stock.width!, thickness: stock.thickness!, price: stock.price }, problem.unitsPerInch!);
  }
  return stock.price;
}

function sectionFit(part: BoardPart, stock: BoardStock): 'fit' | 'unverified' | 'undersize' {
  if (!part.crossSection) return 'fit';
  if (stock.width === undefined || stock.thickness === undefined) return 'unverified';
  const { width, thickness } = part.crossSection;
  return (width <= stock.width && thickness <= stock.thickness) || (thickness <= stock.width && width <= stock.thickness)
    ? 'fit'
    : 'undersize';
}

function fits(cuts: Piece[], stock: BoardStock, kerf: number, trim: number): boolean {
  return trim + cuts.reduce((sum, part) => sum + part.length, 0) + Math.max(0, cuts.length - 1) * kerf <= stock.length &&
    cuts.every(part => {
      if (!part.crossSection) return true;
      const fit = sectionFit({ id: part.id, length: part.length, quantity: 1, crossSection: part.crossSection }, stock);
      return fit !== 'undersize';
    });
}

function usedLength(cuts: Piece[], kerf: number, trim: number): number {
  return trim + cuts.reduce((sum, part) => sum + part.length, 0) + Math.max(0, cuts.length - 1) * kerf;
}

function pack(pieces: Piece[], stock: BoardStock, kerf: number, trim: number): Piece[][] {
  const bins: Piece[][] = [];
  for (const part of [...pieces].sort((a, b) => b.length - a.length || compareIds(a.id, b.id))) {
    const bin = bins.find(items => fits([...items, part], stock, kerf, trim));
    if (bin) bin.push(part);
    else if (fits([part], stock, kerf, trim)) bins.push([part]);
  }
  return bins;
}

const MAX_REBALANCE_BINS = 16;
const MAX_REBALANCE_PIECES = 14;
// Split attempts allowed per optimizer call. A count, never a clock, keeps results deterministic.
const MAX_SPLIT_ATTEMPTS = 200_000;

// Internal work counter shared by every rebalance in one optimizer call; not re-exported from index.ts.
export type SplitBudget = { used: number; readonly limit: number; readonly failed: Set<string> };

export function createSplitBudget(limit = MAX_SPLIT_ATTEMPTS): SplitBudget {
  return { used: 0, limit, failed: new Set() };
}

function byPackOrder(a: Piece, b: Piece): number {
  return b.length - a.length || compareIds(a.id, b.id);
}

// Internal module export for bounded-behavior tests; not re-exported from index.ts.
export function rebalanceLastBin(bins: Piece[][], available: number, stock: BoardStock, kerf: number, trim: number, budget = createSplitBudget()): Piece[][] {
  const original = bins;
  if (available < 1) return original;
  if (bins.length > available) {
    // Every piece must end up in `available` bins, so their total length is a lower bound.
    const pieces = bins.flat();
    const needed = available * trim + pieces.reduce((sum, piece) => sum + piece.length, 0) + (pieces.length - available) * kerf;
    if (needed > available * stock.length) return original;
  }
  const result = bins.map(bin => [...bin]);
  while (result.length > available) {
    const lastIndex = result.length - 1;
    const last = result[lastIndex]!;
    let rebalanced = false;
    for (let i = 0; i < Math.min(lastIndex, MAX_REBALANCE_BINS) && !rebalanced; i++) {
      for (let j = i + 1; j < Math.min(lastIndex, MAX_REBALANCE_BINS) && !rebalanced; j++) {
        const union = [...result[i]!, ...result[j]!, ...last].sort(byPackOrder);
        const count = union.length;
        if (count > MAX_REBALANCE_PIECES) continue;
        const twoBinMinimum = 2 * trim + union.reduce((sum, piece) => sum + piece.length, 0) + Math.max(0, count - 2) * kerf;
        if (twoBinMinimum > 2 * stock.length) continue;
        if (budget.used >= budget.limit) return original;
        budget.used++;
        const keys = union.map(piece => `${piece.length},${piece.crossSection?.width},${piece.crossSection?.thickness}`);
        const signature = `${stock.length},${stock.width},${stock.thickness}:${keys.join(';')}`;
        if (budget.failed.has(signature)) continue;
        // The nearest earlier identical piece, excluding union[0], which always stays in the first bin.
        const twins = keys.map((key, index) => Math.max(0, keys.lastIndexOf(key, index - 1)));
        const limit = 2 ** (count - 1);
        for (let mask = 1; mask < limit; mask++) {
          if (budget.used >= budget.limit) return original;
          budget.used++;
          // A split that takes a later identical piece but not its earlier twin repeats one already tried.
          if (twins.some((twin, index) => twin > 0 && (mask & (2 ** (index - 1))) !== 0 && (mask & (2 ** (twin - 1))) === 0)) continue;
          const first: Piece[] = [union[0]!];
          const second: Piece[] = [];
          for (let index = 1; index < count; index++) {
            ((mask & (2 ** (index - 1))) !== 0 ? second : first).push(union[index]!);
          }
          if (fits(first, stock, kerf, trim) && fits(second, stock, kerf, trim)) {
            result[i] = first;
            result[j] = second;
            result.splice(lastIndex, 1);
            rebalanced = true;
            break;
          }
        }
        if (!rebalanced) budget.failed.add(signature);
      }
    }
    if (!rebalanced) return original;
  }
  return result;
}

export function permutations<T>(items: T[], limit = 720): T[][] {
  if (items.length > 5) {
    const bounded: T[][] = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = 0; j < items.length; j++) {
        if (i === j) continue;
        bounded.push([items[i]!, items[j]!, ...items.filter((_, k) => k !== i && k !== j)]);
        if (bounded.length >= limit) return bounded;
      }
    }
    return bounded;
  }
  const result: T[][] = [];
  const visit = (left: T[], built: T[]): void => {
    if (result.length >= limit) return;
    if (!left.length) { result.push(built); return; }
    left.forEach((item, index) => visit([...left.slice(0, index), ...left.slice(index + 1)], [...built, item]));
  };
  visit(items, []);
  return result;
}

type Bin = { stock: BoardStock; pieces: Piece[] };
type Selection = { plans: BoardPlan[]; unplaced: Piece[]; cost: number; unknownFits: number; bins: Bin[] };

function unknownFits(bins: Bin[]): number {
  return bins.reduce((sum, bin) => sum + bin.pieces.filter(piece =>
    piece.crossSection && (bin.stock.width === undefined || bin.stock.thickness === undefined)).length, 0);
}

function materialize(bins: Bin[], unplaced: Piece[], problem: BoardProblem): Selection {
  const counts = new Map<string, number>();
  const plans = bins.map(({ stock, pieces }) => {
    const count = counts.get(stock.id) ?? 0;
    counts.set(stock.id, count + 1);
    const ownedUsed = count < (stock.ownedQuantity ?? 0) ? 1 : 0;
    const used = usedLength(pieces, problem.kerf, problem.trim);
    const waste = stock.length - used;
    return { stockId: stock.id, stockCount: 1, ownedUsed, cost: ownedUsed ? 0 : (priceOf(stock, problem) ?? 0),
      usedLength: used, wasteLength: waste,
      offcuts: waste > 0 && waste >= (problem.minOffcut ?? 0) ? [waste] : [],
      cuts: pieces.map(part => ({ partId: part.id, length: part.length })) };
  });
  return { bins, plans, unplaced, unknownFits: unknownFits(bins), cost: plans.reduce((sum, plan) => sum + plan.cost, 0) };
}

function planForOrder(pieces: Piece[], order: BoardStock[], problem: BoardProblem, budget?: SplitBudget): Selection {
  let remaining = [...pieces];
  const result: Bin[] = [];
  for (const stock of order) {
    const unitPrice = priceOf(stock, problem);
    const purchaseAllowance = unitPrice === undefined ? 0 : (stock.quantityLimit ?? Number.MAX_SAFE_INTEGER);
    const available = (stock.ownedQuantity ?? 0) + purchaseAllowance;
    const packed = pack(remaining, stock, problem.kerf, problem.trim);
    const bins = (budget && packed.length > available
      ? rebalanceLastBin(packed, available, stock, problem.kerf, problem.trim, budget)
      : packed).slice(0, available);
    result.push(...bins.map(bin => ({ stock, pieces: bin })));
    const picked = new Set(bins.flat());
    remaining = remaining.filter(piece => !picked.has(piece));
    if (!remaining.length) break;
  }
  return materialize(result, remaining, problem);
}

function isBetter(a: Selection, b: Selection): boolean {
  if (a.unplaced.length !== b.unplaced.length) return a.unplaced.length < b.unplaced.length;
  if (a.cost !== b.cost) return a.cost < b.cost;
  if (a.unknownFits !== b.unknownFits) return a.unknownFits < b.unknownFits;
  return a.plans.length < b.plans.length;
}

function waste(selection: Selection): number {
  return selection.plans.reduce((sum, plan) => sum + plan.wasteLength, 0);
}

function rank(a: Selection, b: Selection): number {
  return a.unplaced.length - b.unplaced.length || a.cost - b.cost || a.unknownFits - b.unknownFits || waste(a) - waste(b) || a.plans.length - b.plans.length;
}

function canUse(stock: BoardStock, count: number, problem: BoardProblem): boolean {
  const price = priceOf(stock, problem);
  return count < (stock.ownedQuantity ?? 0) + (price === undefined ? 0 : (stock.quantityLimit ?? Number.MAX_SAFE_INTEGER));
}

// Internal module export for regression tests; this is not re-exported from index.ts.
export function marginal(stock: BoardStock, count: number, problem: BoardProblem): number {
  return count < (stock.ownedQuantity ?? 0) ? 0 : priceOf(stock, problem)!;
}

function targetOptions(bins: Bin[], removed: number[], pieces: Piece[], stocks: BoardStock[], problem: BoardProblem): { stock: BoardStock; pieces: Piece[]; cost: number }[] {
  const remaining = bins.filter((_, index) => !removed.includes(index));
  return stocks.flatMap(stock => {
    const count = remaining.filter(bin => bin.stock.id === stock.id).length;
    if (!canUse(stock, count, problem)) return [];
    const packed = pack(pieces, stock, problem.kerf, problem.trim);
    if (packed.length !== 1 || packed[0].length !== pieces.length) return [];
    return [{ stock, pieces: packed[0], cost: marginal(stock, count, problem) }];
  }).sort((a, b) => a.cost - b.cost || unknownFits([a]) - unknownFits([b]) || a.stock.length - b.stock.length || compareIds(a.stock.id, b.stock.id));
}

function downgrade(selection: Selection, stocks: BoardStock[], problem: BoardProblem): Selection {
  const bins = [...selection.bins];
  for (let i = 0; i < bins.length; i++) {
    const current = materialize(bins, selection.unplaced, problem);
    const target = targetOptions(bins, [i], bins[i].pieces, stocks, problem)[0];
    if (target) {
      const next = [...bins];
      next[i] = { stock: target.stock, pieces: target.pieces };
      const candidate = materialize(next, selection.unplaced, problem);
      if (candidate.cost < current.cost || (candidate.cost === current.cost && (candidate.unknownFits < current.unknownFits ||
        (candidate.unknownFits === current.unknownFits && waste(candidate) < waste(current))))) {
        bins[i] = next[i]!;
      }
    }
  }
  return materialize(bins, selection.unplaced, problem);
}

function mergePairs(selection: Selection, stocks: BoardStock[], problem: BoardProblem): Selection {
  if (selection.bins.length > 64) return selection;
  let bins = [...selection.bins];
  let changed = true;
  while (changed) {
    changed = false;
    const current = materialize(bins, selection.unplaced, problem);
    outer: for (let i = 0; i < bins.length; i++) for (let j = i + 1; j < bins.length; j++) {
      const target = targetOptions(bins, [i, j], [...bins[i].pieces, ...bins[j].pieces], stocks, problem)[0];
      if (target) {
        const next = bins.filter((_, index) => index !== j);
        next[i] = { stock: target.stock, pieces: target.pieces };
        if (materialize(next, selection.unplaced, problem).cost < current.cost) {
          bins = next;
          changed = true;
          break outer;
        }
      }
    }
  }
  return materialize(bins, selection.unplaced, problem);
}

function selectStockMix(pieces: Piece[], stocks: BoardStock[], problem: BoardProblem, mode: 'legacy' | 'best', budget: SplitBudget): Selection {
  let legacy: Selection | undefined;
  const improved: Selection[] = [];
  for (const order of permutations(stocks)) {
    const legacyCandidate = planForOrder(pieces, order, problem);
    if (!legacy || isBetter(legacyCandidate, legacy)) legacy = legacyCandidate;
    if (mode === 'best') {
      const candidate = planForOrder(pieces, order, problem, budget);
      improved.push(downgrade(candidate, stocks, problem));
    }
  }
  if (mode === 'legacy') return legacy!;
  improved.sort(rank);
  const candidates = improved.slice(0, 8).map(candidate => mergePairs(candidate, stocks, problem));
  candidates.push(...improved);
  candidates.sort(rank);
  const best = candidates[0];
  return best.unplaced.length <= legacy!.unplaced.length && best.cost <= legacy!.cost &&
    (best.unplaced.length !== legacy!.unplaced.length || best.cost !== legacy!.cost || best.unknownFits <= legacy!.unknownFits) &&
    (best.unplaced.length < legacy!.unplaced.length || best.cost < legacy!.cost || best.unknownFits < legacy!.unknownFits || waste(best) < waste(legacy!)) ? best : legacy!;
}

function emptyResult(warnings: PlanWarning[], verification: BoardResult['verification']): BoardResult {
  return { plans: [], warnings, totalCost: 0, verification };
}

export function optimizeBoardsMode(problem: BoardProblem, mode: 'legacy' | 'best', budget = createSplitBudget()): BoardResult {
  const inputErrors = validateBoardProblem(problem);
  if (inputErrors.length) {
    return emptyResult(inputErrors.map(item => ({ code: 'invalid-input', message: item.message, ...(item.partId ? { partId: item.partId } : {}) })), { valid: false, errors: inputErrors });
  }
  const requiredParts = problem.parts.filter(part => part.quantity > 0);
  const missingLengthParts = requiredParts.filter(part => part.length === undefined || part.length <= 0);
  const usableParts = requiredParts.filter(part => part.length >= 1);
  const warnings: PlanWarning[] = missingLengthParts.map(part => ({
    code: 'missing-length', message: `${part.name ?? part.id} is missing a usable length`, partId: part.id,
  }));
  const pieces: Piece[] = usableParts.flatMap(part =>
    Array.from({ length: part.quantity }, () => ({ id: part.id, length: part.length, ...(part.crossSection ? { crossSection: part.crossSection } : {}) })),
  );
  if (!pieces.length) {
    const verification = verifyBoardPlan(problem, []);
    if (!missingLengthParts.length) return { plans: [], warnings: [], totalCost: 0, verification };
    for (const item of verification.errors) {
      if (item.code !== 'cross-section-unverified' && item.code !== 'missing-length') warnings.push({ code: 'invalid-plan', message: item.message, ...(item.partId ? { partId: item.partId } : {}) });
    }
    return { plans: [], warnings, totalCost: 0, verification };
  }

  const stocks = [...problem.stock].sort((a, b) => compareIds(a.id, b.id));
  let plans: BoardPlan[] = [];
  if (!stocks.length) {
    warnings.push({ code: 'no-stock', message: 'No stock options are available' });
  } else {
    const oversized = usableParts.filter(part => !stocks.some(stock =>
      part.length + problem.trim <= stock.length && sectionFit(part, stock) !== 'undersize'));
    for (const part of oversized) warnings.push({ code: 'oversize', message: `${part.name ?? part.id} does not fit available stock length or cross-section`, partId: part.id });
    const oversizedIds = new Set(oversized.map(part => part.id));
    const selection = selectStockMix(pieces.filter(piece => !oversizedIds.has(piece.id)), stocks, problem, mode, budget);
    plans = selection.plans;
    if (selection.unplaced.length > 0) {
      if (stocks.some(stock => priceOf(stock, problem) === undefined && stock.quantityLimit !== 0 &&
        plans.filter(plan => plan.stockId === stock.id && plan.ownedUsed === 1).length >= (stock.ownedQuantity ?? 0) &&
        selection.unplaced.some(piece => fits([piece], stock, problem.kerf, problem.trim)))) {
        warnings.push({ code: 'missing-price', message: 'Stock requires a positive price or remaining owned quantity' });
      }
      warnings.push({ code: 'capacity', message: 'Available owned and limited stock quantities are insufficient' });
    }
    const stockById = new Map(stocks.map(stock => [stock.id, stock]));
    const unverifiedPartIds = new Set(plans.filter(plan => {
      const stock = stockById.get(plan.stockId)!;
      return stock.width === undefined || stock.thickness === undefined;
    }).flatMap(plan => plan.cuts.map(cut => cut.partId)));
    for (const part of problem.parts.filter(part => unverifiedPartIds.has(part.id) && part.crossSection)) {
      warnings.push({ code: 'unverified-fit', message: `${part.name ?? part.id} length fits, but stock cross-section is unverified`, partId: part.id });
    }
  }
  const verification = verifyBoardPlan(problem, plans);
  for (const item of verification.errors) {
    if (item.code !== 'cross-section-unverified' && item.code !== 'missing-length') warnings.push({ code: 'invalid-plan', message: item.message, ...(item.partId ? { partId: item.partId } : {}) });
  }
  return { plans, warnings, totalCost: plans.reduce((sum, plan) => sum + plan.cost, 0), verification };
}

/** Packs board parts using deterministic first-fit decreasing and stock-mix search. It tries cheaper single-bin downgrades and compatible pair merges, then ranks by placed pieces, cost, unknown cross-section fits, waste, and plan count. An improved result replaces legacy only when it places at least as many pieces, costs no more, and improves placed count, cost, unknown fits, or waste without increasing unknown fits when placed count and cost tie; otherwise the exact legacy result is kept. Every result includes independent verification, which fails when any requested piece is missing. */
export function optimizeBoards(problem: BoardProblem): BoardResult {
  return optimizeBoardsMode(problem, 'best');
}
