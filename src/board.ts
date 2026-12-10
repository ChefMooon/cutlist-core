import type { BoardPart, BoardPlan, BoardProblem, BoardResult, BoardStock, PlanWarning } from './types.js';
import { boardFootPrice } from './units.js';
import { compareIds, validateBoardProblem } from './validate.js';
import { verifyBoardPlan } from './verify-board.js';

type Piece = { id: string; length: number; crossSection?: { width: number; thickness: number } };

function priceOf(stock: BoardStock, problem: BoardProblem): number | undefined {
  if (stock.price === undefined || stock.price <= 0) return undefined;
  if (stock.priceBasis === 'board-foot') {
    return boardFootPrice({ length: stock.length, width: stock.width!, thickness: stock.thickness!, price: stock.price }, problem.unitsPerInch!);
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

function permutations<T>(items: T[], limit = 720): T[][] {
  if (items.length > 5) {
    const bounded: T[][] = [];
    items.forEach((first, i) => items.forEach((second, j) => {
      if (i !== j) bounded.push([first, second, ...items.filter((_, k) => k !== i && k !== j)]);
    }));
    return bounded.slice(0, limit);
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

type Selection = { plans: BoardPlan[]; unplaced: Piece[]; cost: number };

function planForOrder(pieces: Piece[], order: BoardStock[], problem: BoardProblem): Selection {
  let remaining = [...pieces];
  const plans: BoardPlan[] = [];
  for (const stock of order) {
    const unitPrice = priceOf(stock, problem);
    const purchaseAllowance = unitPrice === undefined ? 0 : (stock.quantityLimit ?? Number.MAX_SAFE_INTEGER);
    const available = (stock.ownedQuantity ?? 0) + purchaseAllowance;
    const bins = pack(remaining, stock, problem.kerf, problem.trim).slice(0, available);
    let ownedLeft = stock.ownedQuantity ?? 0;
    for (const bin of bins) {
      const ownedUsed = ownedLeft > 0 ? 1 : 0;
      ownedLeft -= ownedUsed;
      const used = usedLength(bin, problem.kerf, problem.trim);
      const waste = stock.length - used;
      plans.push({
        stockId: stock.id,
        stockCount: 1,
        ownedUsed,
        cost: ownedUsed ? 0 : (unitPrice ?? 0),
        usedLength: used,
        wasteLength: waste,
        offcuts: waste > 0 && waste >= (problem.minOffcut ?? 0) ? [waste] : [],
        cuts: bin.map(part => ({ partId: part.id, length: part.length })),
      });
    }
    const picked = new Set(bins.flat());
    remaining = remaining.filter(piece => !picked.has(piece));
    if (!remaining.length) break;
  }
  return { plans, unplaced: remaining, cost: plans.reduce((sum, plan) => sum + plan.cost, 0) };
}

function isBetter(a: Selection, b: Selection): boolean {
  if (a.unplaced.length !== b.unplaced.length) return a.unplaced.length < b.unplaced.length;
  if (a.cost !== b.cost) return a.cost < b.cost;
  return a.plans.length < b.plans.length;
}

function selectStockMix(pieces: Piece[], stocks: BoardStock[], problem: BoardProblem): Selection {
  let best: Selection | undefined;
  for (const order of permutations(stocks)) {
    const candidate = planForOrder(pieces, order, problem);
    if (!best || isBetter(candidate, best)) {
      best = candidate;
    }
  }
  return best!;
}

function emptyResult(warnings: PlanWarning[], verification: BoardResult['verification']): BoardResult {
  return { plans: [], warnings, totalCost: 0, verification };
}

/** Packs board parts using deterministic first-fit decreasing and stock-mix search. Returns the parts that can be placed, ranks orderings by pieces placed, then cost, then plan count, and verification fails when any requested piece is missing. */
export function optimizeBoards(problem: BoardProblem): BoardResult {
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
    const selection = selectStockMix(pieces.filter(piece => !oversizedIds.has(piece.id)), stocks, problem);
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
