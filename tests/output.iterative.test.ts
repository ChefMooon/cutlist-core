import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { optimizeBoards } from '../src/board.js';
import { formatResultJson, iterativeStringify } from '../src/output.js';
import { optimizeProject } from '../src/project.js';
import { optimizeSheets } from '../src/sheet.js';
import type { BoardProblem, BoardResult, ProjectProblem, SheetProblem } from '../src/types.js';

const vectorsRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'vectors');

describe('iterativeStringify', () => {
  it('matches native JSON.stringify for optimizer results and result vectors', () => {
    const results: unknown[] = [
      optimizeBoards({
        parts: [{ id: 'a', length: 4, quantity: 2 }, { id: 'b', length: 3, quantity: 1 }],
        stock: [{ id: 's', length: 10, price: 5 }], kerf: 1, trim: 0,
      }),
      optimizeSheets({
        parts: [{ id: 'a', length: 4, width: 2, quantity: 2 }],
        stock: [{ id: 's', length: 10, width: 5, price: 5 }], kerf: 1, trim: 0, layout: 'simplestCuts',
      }),
      optimizeSheets({
        parts: [{ id: 'a', length: 4, width: 2, quantity: 2 }],
        stock: [{ id: 's', length: 10, width: 5, price: 5 }], kerf: 1, trim: 0, layout: 'cheapest',
      }),
    ];

    for (const category of ['board', 'sheet', 'project']) {
      for (const file of readdirSync(join(vectorsRoot, category)).filter(name => name.endsWith('.json')).sort()) {
        const vector = JSON.parse(readFileSync(join(vectorsRoot, category, file), 'utf8')) as {
          input: BoardProblem | SheetProblem | ProjectProblem;
        };
        results.push(category === 'board'
          ? optimizeBoards(vector.input as BoardProblem)
          : category === 'sheet'
            ? optimizeSheets(vector.input as SheetProblem)
            : optimizeProject(vector.input as ProjectProblem));
      }
    }

    for (const result of results) {
      for (const indent of [0, 2, 4]) {
        expect(iterativeStringify(result, indent)).toBe(JSON.stringify(result, null, indent));
      }
    }
  });

  it('matches native behavior for omitted, transformed, and getter values', () => {
    const create = (reads: string[]) => ({
      omitted: undefined,
      removed: { toJSON: () => undefined },
      array: [undefined, { toJSON: (key: string) => ({ key }) }],
      first: Object.defineProperty({}, 'value', {
        enumerable: true,
        get: () => { reads.push('first'); return { toJSON: () => undefined }; },
      }),
    });
    for (const indent of [0, 2, 4]) {
      const nativeReads: string[] = [];
      const native = JSON.stringify(create(nativeReads), null, indent);
      const iterativeReads: string[] = [];
      expect(iterativeStringify(create(iterativeReads), indent)).toBe(native);
      expect(iterativeReads).toEqual(nativeReads);
    }
  });

  it('uses iterative fallback only for a call-stack RangeError', () => {
    const result = { plans: [], warnings: [], totalCost: 0, verification: { valid: true, errors: [] } };
    const nativeStringify = JSON.stringify;
    const stackError = new RangeError('Maximum call stack size exceeded');
    const stackSpy = vi.spyOn(JSON, 'stringify').mockImplementationOnce(() => { throw stackError; });
    expect(formatResultJson(result, { indent: 2 })).toBe(nativeStringify(result, null, 2));
    stackSpy.mockRestore();

    const lengthError = new RangeError('Invalid string length');
    const lengthSpy = vi.spyOn(JSON, 'stringify').mockImplementationOnce(() => { throw lengthError; });
    expect(() => formatResultJson(result)).toThrow(lengthError);
    expect(lengthSpy).toHaveBeenCalledTimes(1);
    lengthSpy.mockRestore();
  });

  it('preserves native undefined when the root toJSON returns undefined', () => {
    const result = { toJSON: () => undefined } as unknown as BoardResult;
    expect(formatResultJson(result)).toBeUndefined();
  });
});
