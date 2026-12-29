import { doubleToRational } from './exact.js';

export const UM_PER_INCH = 25_400;
const MAX_SAFE_INTEGER_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function umFromInches(inches: number): number {
  return Math.round(inches * UM_PER_INCH);
}

export function umFromMillimeters(millimeters: number): number {
  return Math.round(millimeters * 1_000);
}

export function inchesFromUm(um: number): number {
  return um / UM_PER_INCH;
}

export function millimetersFromUm(um: number): number {
  return um / 1_000;
}

/**
 * Computes the exact round-half-up board-foot price using rational arithmetic.
 * Returns `undefined` if any input is invalid or the rounded price exceeds
 * `Number.MAX_SAFE_INTEGER`.
 */
export function boardFootPriceExact(
  stock: { length: number; width: number; thickness: number; price: number },
  unitsPerInch: number,
): number | undefined {
  if (
    !stock ||
    !isPositiveFiniteNumber(stock.length) ||
    !isPositiveFiniteNumber(stock.width) ||
    !isPositiveFiniteNumber(stock.thickness) ||
    !isPositiveFiniteNumber(unitsPerInch) ||
    !Number.isSafeInteger(stock.price) ||
    stock.price < 0
  ) {
    return undefined;
  }

  const { num: lNum, den: lDen } = doubleToRational(stock.length);
  const { num: wNum, den: wDen } = doubleToRational(stock.width);
  const { num: tNum, den: tDen } = doubleToRational(stock.thickness);
  const { num: uNum, den: uDen } = doubleToRational(unitsPerInch);

  const num = BigInt(stock.price) * wNum * tNum * lNum * uDen * uDen * uDen;
  const den = 144n * wDen * tDen * lDen * uNum * uNum * uNum;
  let q = num / den;
  const r = num % den;
  if (2n * r >= den) {
    q += 1n;
  }
  if (stock.price > 0 && q === 0n) {
    q = 1n;
  }
  if (q > MAX_SAFE_INTEGER_BIGINT) {
    return undefined;
  }
  return Number(q);
}

export function boardFootPrice(
  stock: { length: number; width: number; thickness: number; price: number },
  unitsPerInch: number,
): number {
  for (const [name, value] of [
    ['length', stock?.length],
    ['width', stock?.width],
    ['thickness', stock?.thickness],
    ['unitsPerInch', unitsPerInch],
  ] as const) {
    if (!isPositiveFiniteNumber(value)) {
      throw new RangeError(`${name} must be a positive finite number`);
    }
  }
  if (!Number.isSafeInteger(stock.price) || stock.price < 0) {
    throw new RangeError('price must be a non-negative safe integer');
  }

  const exact = boardFootPriceExact(stock, unitsPerInch);
  if (exact === undefined) {
    throw new RangeError('price is not representable as a safe integer');
  }
  return exact;
}
