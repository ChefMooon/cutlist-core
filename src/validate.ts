import { safeProduct } from './exact.js';
import type { VerificationError } from './types.js';
import { boardFootPriceExact } from './units.js';

type UnknownRecord = Record<string, unknown>;
type AddError = (message: string) => void;
type Check = (value: unknown, path: string, add: AddError) => void;
const MAX_PART_QUANTITY = 10_000;

function isRecord(value: unknown): value is UnknownRecord {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function safeInteger(value: unknown, minimum: number, maximum?: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && (maximum === undefined || value <= maximum);
}

function itemLabel(item: UnknownRecord): string {
  return typeof item.name === 'string' ? item.name : (item.id as string);
}

function runValidation(value: unknown, checks: Check[]): VerificationError[] {
  const errors: VerificationError[] = [];
  const add: AddError = (message: string): void => {
    errors.push({ code: 'invalid-input', message });
  };
  for (const check of checks) {
    try {
      check(value, 'problem', add);
    } catch (error) {
      add(error instanceof Error ? error.message : 'Invalid input');
    }
  }
  return errors;
}

function expectObject(value: unknown, path: string): asserts value is UnknownRecord {
  if (!isRecord(value)) throw new Error(`${path} must be a plain object`);
}

function expectArray(value: unknown, path: string): asserts value is unknown[] {
  if (!Array.isArray(value)) throw new Error(`${path} must be an array`);
}

function expectInt(value: unknown, path: string, minimum: number, maximum?: number): void {
  if (!safeInteger(value, minimum, maximum)) {
    throw new Error(
      maximum === undefined
        ? `${path} must be a safe integer >= ${minimum}`
        : `${path} must be a safe integer between ${minimum} and ${maximum}`,
    );
  }
}

function expectOptionalPartDimension(value: unknown, path: string): void {
  if (value === undefined || value === 0) return;
  if (!safeInteger(value, 1)) throw new Error(`${path} must be a safe integer >= 0`);
}

function expectPositiveFinite(value: unknown, path: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${path} must be a positive finite number`);
  }
}

function expectOptionalInt(record: UnknownRecord, key: string, path: string, minimum: number): void {
  if (record[key] !== undefined) expectInt(record[key], `${path}.${key}`, minimum);
}

function expectOptionalBoolean(record: UnknownRecord, key: string, path: string): void {
  if (record[key] !== undefined && typeof record[key] !== 'boolean') {
    throw new Error(`${path}.${key} must be a boolean`);
  }
}

function expectUniqueIds(items: unknown[], path: string): void {
  const ids = new Set<string>();
  items.forEach((item, index) => {
    const itemPath = `${path}[${index}]`;
    expectObject(item, itemPath);
    if (!validId(item.id)) throw new Error(`${itemPath}.id must be a non-empty string`);
    if (ids.has(item.id)) throw new Error(`${itemPath}.id must be unique`);
    ids.add(item.id);
  });
}

function validateBoard(value: unknown, _path: string, add: AddError): void {
  expectObject(value, 'problem');
  expectInt(value.kerf, 'problem.kerf', 0);
  expectInt(value.trim, 'problem.trim', 0);
  expectOptionalInt(value, 'minOffcut', 'problem', 0);
  if (value.unitsPerInch !== undefined) expectPositiveFinite(value.unitsPerInch, 'problem.unitsPerInch');
  expectArray(value.parts, 'problem.parts');
  expectUniqueIds(value.parts, 'problem.parts');
  value.parts.forEach((part, index) => {
    const path = `problem.parts[${index}]`;
    if (!isRecord(part)) return;
    expectOptionalPartDimension(part.length, `${path}.length`);
    expectInt(part.quantity, `${path}.quantity`, 0, MAX_PART_QUANTITY);
    if (part.crossSection !== undefined) {
      expectObject(part.crossSection, `${path}.crossSection`);
      expectInt(part.crossSection.width, `${path}.crossSection.width`, 1);
      expectInt(part.crossSection.thickness, `${path}.crossSection.thickness`, 1);
    }
  });
  expectArray(value.stock, 'problem.stock');
  expectUniqueIds(value.stock, 'problem.stock');
  value.stock.forEach((stock, index) => {
    const path = `problem.stock[${index}]`;
    if (!isRecord(stock)) return;
    expectInt(stock.length, `${path}.length`, 1);
    expectOptionalInt(stock, 'width', path, 1);
    expectOptionalInt(stock, 'thickness', path, 1);
    expectOptionalInt(stock, 'price', path, 0);
    expectOptionalInt(stock, 'ownedQuantity', path, 0);
    expectOptionalInt(stock, 'quantityLimit', path, 0);
    if (stock.poolId !== undefined && !validId(stock.poolId)) throw new Error(`${path}.poolId must be a non-empty string`);
    if (stock.priceBasis !== undefined && stock.priceBasis !== 'piece' && stock.priceBasis !== 'board-foot') {
      throw new Error(`${path}.priceBasis must be 'piece' or 'board-foot'`);
    }
    if (stock.priceBasis === 'board-foot' &&
        (stock.width === undefined || stock.thickness === undefined || value.unitsPerInch === undefined)) {
      throw new Error(`${path} board-foot pricing requires width, thickness, and problem.unitsPerInch`);
    }
  });
  for (const stock of value.stock) {
    if (!isRecord(stock)) continue;
    if (stock.priceBasis === 'board-foot' && typeof stock.price === 'number' && stock.price > 0) {
      const exactPrice = boardFootPriceExact(
        {
          length: stock.length as number,
          width: stock.width as number,
          thickness: stock.thickness as number,
          price: stock.price,
        },
        value.unitsPerInch as number,
      );
      if (exactPrice === undefined) {
        add(`Price is not representable: ${itemLabel(stock)}`);
      }
    }
  }
}

function validateSheet(value: unknown, _path: string, add: AddError): void {
  expectObject(value, 'problem');
  expectInt(value.kerf, 'problem.kerf', 0);
  expectInt(value.trim, 'problem.trim', 0);
  if (value.layout !== undefined && value.layout !== 'cheapest' && value.layout !== 'simplestCuts') {
    throw new Error("problem.layout must be 'cheapest' or 'simplestCuts'");
  }
  if (value.minOffcut !== undefined) {
    expectObject(value.minOffcut, 'problem.minOffcut');
    expectInt(value.minOffcut.shortSide, 'problem.minOffcut.shortSide', 0);
    expectInt(value.minOffcut.longSide, 'problem.minOffcut.longSide', 0);
    if ((value.minOffcut.shortSide as number) > (value.minOffcut.longSide as number)) {
      throw new Error('problem.minOffcut.shortSide must be <= longSide');
    }
  }
  expectArray(value.parts, 'problem.parts');
  expectUniqueIds(value.parts, 'problem.parts');
  value.parts.forEach((part, index) => {
    const path = `problem.parts[${index}]`;
    if (!isRecord(part)) return;
    expectOptionalPartDimension(part.length, `${path}.length`);
    expectOptionalPartDimension(part.width, `${path}.width`);
    expectInt(part.quantity, `${path}.quantity`, 0, MAX_PART_QUANTITY);
    expectOptionalBoolean(part, 'grainLocked', path);
  });
  expectArray(value.stock, 'problem.stock');
  expectUniqueIds(value.stock, 'problem.stock');
  value.stock.forEach((stock, index) => {
    const path = `problem.stock[${index}]`;
    if (!isRecord(stock)) return;
    expectInt(stock.length, `${path}.length`, 1);
    expectInt(stock.width, `${path}.width`, 1);
    expectOptionalInt(stock, 'thickness', path, 1);
    expectOptionalInt(stock, 'price', path, 0);
    expectOptionalInt(stock, 'ownedQuantity', path, 0);
    expectOptionalInt(stock, 'quantityLimit', path, 0);
    if (stock.poolId !== undefined && !validId(stock.poolId)) throw new Error(`${path}.poolId must be a non-empty string`);
  });
  for (const stock of value.stock) {
    if (!isRecord(stock)) continue;
    if (safeProduct(stock.width as number, stock.length as number) === undefined) {
      add(`Area is not a safe integer: ${itemLabel(stock)}`);
    }
  }
  for (const part of value.parts) {
    if (!isRecord(part)) continue;
    if (
      typeof part.width === 'number' &&
      typeof part.length === 'number' &&
      part.width > 0 &&
      part.length > 0 &&
      safeProduct(part.width, part.length) === undefined
    ) {
      add(`Area is not a safe integer: ${itemLabel(part)}`);
    }
  }
}

export function validateBoardProblem(problem: unknown): VerificationError[] {
  return runValidation(problem, [validateBoard]);
}

export function validateSheetProblem(problem: unknown): VerificationError[] {
  return runValidation(problem, [validateSheet]);
}

export function validateProjectProblem(problem: unknown): VerificationError[] {
  const errors = runValidation(problem, [(value, path) => {
    expectObject(value, path);
    expectArray(value.materials, `${path}.materials`);
    expectUniqueIds(value.materials, `${path}.materials`);
    if (value.stockPools !== undefined) {
      expectArray(value.stockPools, `${path}.stockPools`);
      value.stockPools.forEach((pool, index) => {
        const poolPath = `${path}.stockPools[${index}]`;
        expectObject(pool, poolPath);
        if (!validId(pool.id)) throw new Error(`${poolPath}.id must be a non-empty string`);
        if (pool.kind !== 'board' && pool.kind !== 'sheet') throw new Error(`${poolPath}.kind must be 'board' or 'sheet'`);
        expectOptionalInt(pool, 'ownedQuantity', poolPath, 0);
        expectOptionalInt(pool, 'quantityLimit', poolPath, 0);
      });
    }
    value.materials.forEach((material, index) => {
      const materialPath = `${path}.materials[${index}]`;
      if (!isRecord(material)) return;
      if (material.kind !== 'board' && material.kind !== 'sheet') {
        throw new Error(`${materialPath}.kind must be 'board' or 'sheet'`);
      }
      expectObject(material.problem, `${materialPath}.problem`);
    });
  }]);
  if (errors.length > 0 || !isRecord(problem)) return errors;

  const pools = problem.stockPools === undefined ? [] : problem.stockPools;
  if (!Array.isArray(pools)) return errors;
  if (!pools.every((pool) => isRecord(pool) && validId(pool.id) && (pool.kind === 'board' || pool.kind === 'sheet') &&
    (pool.ownedQuantity === undefined || safeInteger(pool.ownedQuantity, 0)) &&
    (pool.quantityLimit === undefined || safeInteger(pool.quantityLimit, 0)))) return errors;

  const poolIndices = new Map<string, number>();
  pools.forEach((pool, index) => {
    if (!isRecord(pool) || !validId(pool.id)) return;
    if (poolIndices.has(pool.id)) errors.push({ code: 'duplicate-pool', message: `Stock pool at index ${index} duplicates an earlier id` });
    else poolIndices.set(pool.id, index);
  });

  if (!Array.isArray(problem.materials)) return errors;
  problem.materials.forEach((material, materialIndex) => {
    if (!isRecord(material) || (material.kind !== 'board' && material.kind !== 'sheet') || !isRecord(material.problem)) return;
    const stock = material.problem.stock;
    if (!Array.isArray(stock)) return;
    const referenced = new Set<string>();
    stock.forEach((item, stockIndex) => {
      if (!isRecord(item)) return;
      if (item.poolId === undefined) return;
      const context = `Material ${materialIndex} stock ${stockIndex}`;
      if (!validId(item.poolId)) return; // The standalone validator reports the malformed identifier.
      const repeatedReference = referenced.has(item.poolId);
      referenced.add(item.poolId);
      const poolIndex = poolIndices.get(item.poolId);
      if (poolIndex === undefined) {
        errors.push({ code: 'unknown-pool', message: `${context} references an unknown stock pool` });
        if (item.ownedQuantity !== undefined || item.quantityLimit !== undefined || repeatedReference) {
          errors.push({ code: 'pool-stock-conflict', message: `${context} conflicts with shared stock pool rules` });
        }
        return;
      }
      const pool = pools[poolIndex];
      if (!isRecord(pool)) return;
      if (pool.kind !== material.kind) errors.push({ code: 'pool-kind-mismatch', message: `${context} uses a pool of another kind` });
      if (item.ownedQuantity !== undefined || item.quantityLimit !== undefined || repeatedReference) {
        errors.push({ code: 'pool-stock-conflict', message: `${context} conflicts with shared stock pool rules` });
      }
    });
  });
  return errors;
}

export function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
