const f64 = new Float64Array(1);
const f64View = new DataView(f64.buffer);
const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_BIGINT = -MAX_SAFE_BIGINT;

/**
 * Converts a finite IEEE-754 double to an exact rational `{ num, den }`
 * with `den > 0n` such that `value = num / den` in exact arithmetic.
 */
export function doubleToRational(value: number): { num: bigint; den: bigint } {
  if (!Number.isFinite(value)) {
    throw new RangeError('value must be a finite number');
  }
  if (value === 0) {
    return { num: 0n, den: 1n };
  }
  if (Number.isSafeInteger(value)) {
    return { num: BigInt(value), den: 1n };
  }

  f64View.setFloat64(0, value, false);
  const bits = f64View.getBigUint64(0, false);
  const sign = (bits >> 63n) !== 0n;
  const expBits = Number((bits >> 52n) & 0x7ffn);
  const fracBits = bits & ((1n << 52n) - 1n);

  let mantissa: bigint;
  let exp: number;
  if (expBits === 0) {
    // Subnormal double: (-1)^sign * fracBits * 2^(-1074)
    mantissa = fracBits;
    exp = -1074;
  } else {
    // Normal double: (-1)^sign * (2^52 + fracBits) * 2^(expBits - 1075)
    mantissa = (1n << 52n) | fracBits;
    exp = expBits - 1075;
  }

  let num: bigint;
  let den: bigint;
  if (exp >= 0) {
    num = mantissa << BigInt(exp);
    den = 1n;
  } else {
    while ((mantissa & 1n) === 0n && exp < 0) {
      mantissa >>= 1n;
      exp += 1;
    }
    num = mantissa;
    den = 1n << BigInt(-exp);
  }

  return { num: sign ? -num : num, den };
}

/**
 * Multiplies two safe integers using exact BigInt arithmetic and returns the
 * product if it lies within `[-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]`.
 */
export function safeProduct(a: number, b: number): number | undefined {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) {
    return undefined;
  }
  const prod = BigInt(a) * BigInt(b);
  if (prod < MIN_SAFE_BIGINT || prod > MAX_SAFE_BIGINT) {
    return undefined;
  }
  return Number(prod);
}

/**
 * Sums an array of safe integers using exact BigInt arithmetic and returns the
 * total if every element is a safe integer and the sum is within safe integer bounds.
 */
export function safeSum(values: readonly number[]): number | undefined {
  let sum = 0n;
  for (const value of values) {
    if (!Number.isSafeInteger(value)) {
      return undefined;
    }
    sum += BigInt(value);
  }
  if (sum < MIN_SAFE_BIGINT || sum > MAX_SAFE_BIGINT) {
    return undefined;
  }
  return Number(sum);
}
