import type { SheetProblem } from '../../src/types.js';

/** Buy one cheapest fitting sheet for each part, without nesting pieces. */
export function naiveSheetCost(problem: SheetProblem): number {
  return problem.parts.reduce((total, part) => {
    const prices = problem.stock.flatMap(stock => {
      if (stock.price === undefined) return [];
      const width = stock.width - 2 * problem.trim, length = stock.length - 2 * problem.trim;
      const fits = part.width <= width && part.length <= length || (!part.grainLocked && part.length <= width && part.width <= length);
      return fits ? [stock.price] : [];
    });
    return prices.length ? total + Math.min(...prices) * part.quantity : Number.POSITIVE_INFINITY;
  }, 0);
}
