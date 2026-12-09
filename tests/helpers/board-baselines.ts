import type { BoardProblem, BoardStock } from '../../src/types.js';
import { boardFootPrice } from '../../src/units.js';

export type BaselinePiece = { id: string; length: number; crossSection?: { width: number; thickness: number } };

function priceOf(stock: BoardStock, problem: BoardProblem): number | undefined {
  if (stock.price === undefined || stock.price <= 0) return undefined;
  if (stock.priceBasis === 'board-foot') {
    return boardFootPrice({ length: stock.length, width: stock.width!, thickness: stock.thickness!, price: stock.price }, problem.unitsPerInch!);
  }
  return stock.price;
}

function fits(pieces: BaselinePiece[], stock: BoardStock, problem: BoardProblem): boolean {
  if (problem.trim + pieces.reduce((sum, piece) => sum + piece.length, 0) + Math.max(0, pieces.length - 1) * problem.kerf > stock.length) return false;
  return pieces.every(piece => !piece.crossSection || stock.width === undefined || stock.thickness === undefined ||
    ((piece.crossSection.width <= stock.width && piece.crossSection.thickness <= stock.thickness) ||
      (piece.crossSection.thickness <= stock.width && piece.crossSection.width <= stock.thickness)));
}

/** Exact cost oracle for small, unlimited-stock cases (at most 16 pieces). */
export function exactBoardCost(pieces: BaselinePiece[], stocks: BoardStock[], problem: BoardProblem): number {
  if (pieces.length > 16) throw new Error('Exact board benchmark is limited to 16 pieces');
  const memo = new Map<number, number>();
  const solve = (mask: number): number => {
    if (!mask) return 0;
    const cached = memo.get(mask);
    if (cached !== undefined) return cached;
    const first = 31 - Math.clz32(mask & -mask);
    let best = Number.POSITIVE_INFINITY;
    for (let subset = mask; subset; subset = (subset - 1) & mask) {
      if (!(subset & (1 << first))) continue;
      const cuts = pieces.filter((_, index) => subset & (1 << index));
      for (const stock of stocks) {
        const price = priceOf(stock, problem);
        if (price !== undefined && fits(cuts, stock, problem)) best = Math.min(best, price + solve(mask ^ subset));
      }
    }
    memo.set(mask, best);
    return best;
  };
  return solve((1 << pieces.length) - 1);
}

/** Buys one cheapest fitting board per piece and never combines cuts. */
export function naiveBoardCost(pieces: BaselinePiece[], stocks: BoardStock[], problem: BoardProblem): number {
  return pieces.reduce((sum, piece) => {
    const fitting = stocks.filter(stock => fits([piece], stock, problem)).map(stock => priceOf(stock, problem)).filter((price): price is number => price !== undefined);
    return sum + (fitting.length ? Math.min(...fitting) : Number.POSITIVE_INFINITY);
  }, 0);
}
