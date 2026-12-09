import { describe, expect, it } from 'vitest';
import { validateBoardProblem, validateProjectProblem, validateSheetProblem } from '../src/validate.js';

const board = (stock: unknown[]) => ({ kerf: 0, trim: 0, parts: [], stock });
const project = (materials: unknown[], stockPools?: unknown[]) => ({ materials, ...(stockPools === undefined ? {} : { stockPools }) });
const material = (problem: unknown, kind: 'board' | 'sheet' = 'board') => ({ id: 'm', kind, problem });
const stock = (id: string, extra: Record<string, unknown> = {}) => ({ id, length: 100, ...extra });
const codes = (value: unknown) => validateProjectProblem(value).map(({ code }) => code);

describe('project stock pool validation', () => {
  it('reports duplicate pool ids at the later index', () => {
    expect(codes(project([], [{ id: 'p', kind: 'board' }, { id: 'p', kind: 'sheet' }]))).toEqual(['duplicate-pool']);
  });

  it('reports unknown pools and kind mismatches', () => {
    expect(codes(project([material(board([stock('s', { poolId: 'missing' })]))], []))).toEqual(['unknown-pool']);
    expect(codes(project([material(board([stock('s', { poolId: 'missing' })]))]))).toEqual(['unknown-pool']);
    expect(codes(project([material(board([stock('s', { poolId: 'p' })]))], [{ id: 'p', kind: 'sheet' }]))).toEqual(['pool-kind-mismatch']);
  });

  it('rejects local count fields even at zero and duplicate references per material', () => {
    expect(codes(project([material(board([stock('s', { poolId: 'p', ownedQuantity: 0 })]))], [{ id: 'p', kind: 'board' }]))).toEqual(['pool-stock-conflict']);
    expect(codes(project([material(board([stock('s', { poolId: 'missing', quantityLimit: 2 })]))]))).toEqual(['unknown-pool', 'pool-stock-conflict']);
    expect(codes(project([material(board([stock('a', { poolId: 'p' }), stock('b', { poolId: 'p' })]))], [{ id: 'p', kind: 'board' }]))).toEqual(['pool-stock-conflict']);
  });

  it('keeps stable error ordering: duplicate pools, then materials and stock indices', () => {
    const input = project([
      material(board([stock('a', { poolId: 'unknown' }), stock('b', { poolId: 'shared' }), stock('c', { poolId: 'shared' })])),
      { ...material(board([stock('d', { poolId: 'wrong' })]), 'sheet'), id: 'm2' },
    ], [{ id: 'shared', kind: 'board' }, { id: 'shared', kind: 'board' }, { id: 'wrong', kind: 'board' }]);
    expect(codes(input)).toEqual(['duplicate-pool', 'unknown-pool', 'pool-stock-conflict', 'pool-kind-mismatch']);
  });

  it('skips malformed stock defensively and does not throw', () => {
    expect(() => validateProjectProblem(project([material(board([null, 3, stock('s', { poolId: 'p' })]))], [{ id: 'p', kind: 'board' }]))).not.toThrow();
  });

  it('leaves unused pools and projects without pools valid', () => {
    expect(codes(project([material(board([stock('s')]))], [{ id: 'unused', kind: 'board' }]))).toEqual([]);
    expect(codes(project([material(board([stock('s')]))]))).toEqual([]);
  });

  it('validates poolId as a non-empty string on standalone inputs without resolving it', () => {
    expect(validateBoardProblem(board([stock('s', { poolId: 'p' })]))).toEqual([]);
    expect(validateBoardProblem(board([stock('s', { poolId: '  ' })]))[0]?.code).toBe('invalid-input');
    const sheet = { parts: [], stock: [{ id: 's', length: 100, width: 50, poolId: 'p' }], kerf: 0, trim: 0 };
    expect(validateSheetProblem(sheet)).toEqual([]);
    expect(validateSheetProblem({ ...sheet, stock: [{ ...sheet.stock[0], poolId: '' }] })[0]?.code).toBe('invalid-input');
  });

  it('uses invalid-input for malformed pool structure and skips pool semantics', () => {
    expect(codes(project([material(board([stock('s', { poolId: 'p' })]))], [{ id: 'p', kind: 'bad' }]))).toEqual(['invalid-input']);
    const inheritedPool = Object.assign(Object.create({ inherited: true }), { id: 'p', kind: 'board' });
    expect(codes(project([], [inheritedPool]))).toEqual(['invalid-input']);
  });
});
