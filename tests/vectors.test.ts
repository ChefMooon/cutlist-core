import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  optimizeBoards,
  optimizeProject,
  optimizeSheets,
  verifyBoardPlan,
  verifyProjectPools,
  verifySheetPlan,
} from '../src/index.js';
import type {
  BoardPlan,
  BoardProblem,
  BoardResult,
  ProjectProblem,
  ProjectResult,
  SheetPlan,
  SheetProblem,
  SheetResult,
  VerificationResult,
} from '../src/index.js';

type OptimizerVector<TInput, TExpected> = {
  description: string;
  input: TInput;
  expected: TExpected;
};

type VerificationFailureVector =
  | {
      description: string;
      kind: 'verify-board';
      input: { problem: BoardProblem; plans: BoardPlan[] };
      expected: VerificationResult;
    }
  | {
      description: string;
      kind: 'verify-sheet';
      input: { problem: SheetProblem; plans: SheetPlan[] };
      expected: VerificationResult;
    }
  | {
      description: string;
      kind: 'verify-project-pools';
      input: { problem: ProjectProblem; result: ProjectResult };
      expected: VerificationResult;
    };

const vectorsRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'vectors');

function loadVectors<T>(category: string): { file: string; data: T }[] {
  const dir = join(vectorsRoot, category);
  const files = readdirSync(dir)
    .filter((entry) => entry.endsWith('.json'))
    .sort();
  return files.map((file) => ({
    file,
    data: JSON.parse(readFileSync(join(dir, file), 'utf8')) as T,
  }));
}

describe('golden vectors: board', () => {
  const vectors = loadVectors<OptimizerVector<BoardProblem, BoardResult>>('board');

  it('contains at least one board vector', () => {
    expect(vectors.length).toBeGreaterThan(0);
  });

  for (const { file, data } of vectors) {
    it(`${file}: ${data.description}`, () => {
      const actual = optimizeBoards(data.input);
      expect(actual).toEqual(data.expected);
      expect(JSON.parse(JSON.stringify(actual))).toStrictEqual(actual);
    });
  }
});

describe('golden vectors: sheet', () => {
  const vectors = loadVectors<OptimizerVector<SheetProblem, SheetResult>>('sheet');

  it('contains at least one sheet vector', () => {
    expect(vectors.length).toBeGreaterThan(0);
  });

  for (const { file, data } of vectors) {
    it(`${file}: ${data.description}`, () => {
      const actual = optimizeSheets(data.input);
      expect(actual).toEqual(data.expected);
      expect(JSON.parse(JSON.stringify(actual))).toStrictEqual(actual);
    });
  }
});

describe('golden vectors: project', () => {
  const vectors = loadVectors<OptimizerVector<ProjectProblem, ProjectResult>>('project');

  it('contains at least one project vector', () => {
    expect(vectors.length).toBeGreaterThan(0);
  });

  for (const { file, data } of vectors) {
    it(`${file}: ${data.description}`, () => {
      const actual = optimizeProject(data.input);
      expect(actual).toEqual(data.expected);
      expect(JSON.parse(JSON.stringify(actual))).toStrictEqual(actual);
    });
  }
});

describe('golden vectors: verification-failure', () => {
  const vectors = loadVectors<VerificationFailureVector>('verification-failure');

  it('contains at least one verification-failure vector', () => {
    expect(vectors.length).toBeGreaterThan(0);
  });

  for (const { file, data } of vectors) {
    it(`${file}: ${data.description}`, () => {
      const actual =
        data.kind === 'verify-board'
          ? verifyBoardPlan(data.input.problem, data.input.plans)
          : data.kind === 'verify-sheet'
            ? verifySheetPlan(data.input.problem, data.input.plans)
            : verifyProjectPools(data.input.problem, data.input.result);
      expect(actual).toEqual(data.expected);
    });
  }
});
