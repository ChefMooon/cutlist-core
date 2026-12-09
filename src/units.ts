export const UM_PER_INCH = 25_400;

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
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new RangeError(`${name} must be a positive finite number`);
    }
  }
  if (!Number.isSafeInteger(stock.price) || stock.price < 0) {
    throw new RangeError('price must be a non-negative safe integer');
  }

  return Math.round(
    stock.price * (((stock.width / unitsPerInch) * (stock.thickness / unitsPerInch) * (stock.length / unitsPerInch)) / 144),
  );
}
