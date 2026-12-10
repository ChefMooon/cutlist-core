import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { jobs } from './benchmark/jobs.js';
import { measure, type BenchmarkMetrics } from './benchmark/metrics.js';

const baselinePath = resolve(dirname(fileURLToPath(import.meta.url)), 'benchmark', 'baseline.json');
function baselineById(data: BenchmarkMetrics[]): Map<string, BenchmarkMetrics> {
  return new Map(data.map((entry) => [entry.id, entry]));
}
function requireBaseline(id: string, data: Map<string, BenchmarkMetrics>): BenchmarkMetrics {
  const entry = data.get(id);
  if (!entry) throw new Error(`Benchmark job "${id}" is missing from baseline.json; regenerate with UPDATE_BENCHMARK=1 npx vitest run tests/benchmark.test.ts`);
  return entry;
}

describe('optimizer benchmarks', () => {
  if (process.env.UPDATE_BENCHMARK === '1') {
    it('writes the sorted benchmark baseline', () => {
      const measured = jobs.map((job) => {
        const result = measure(job);
        expect(result.verificationOk, `${job.id} verification expectation mismatch`).toBe(job.expectedVerification ?? true);
        return result;
      }).sort((a, b) => a.id.localeCompare(b.id));
      writeFileSync(baselinePath, `${JSON.stringify(measured, null, 2)}\n`, 'utf8');
    }, 15_000);
  } else {
    it('compares every job with the baseline and records runtime', () => {
      expect(existsSync(baselinePath), 'baseline.json is missing; regenerate it with UPDATE_BENCHMARK=1 npx vitest run tests/benchmark.test.ts').toBe(true);
      const baseline = baselineById(JSON.parse(readFileSync(baselinePath, 'utf8')) as BenchmarkMetrics[]);
      const rows: Array<Record<string, string | number | boolean>> = [];
      const expectImproved = ['mix-1800', 'area-vs-count'];
      const measuredById = new Map<string, BenchmarkMetrics>();
      for (const job of jobs) {
        const before = requireBaseline(job.id, baseline);
        const after = measure(job);
        measuredById.set(job.id, after);
        expect(after.verificationOk, `${job.id} verification expectation mismatch`).toBe(job.expectedVerification ?? true);
        expect(after.runMs, `${job.id} exceeded 2000 ms`).toBeLessThan(2_000);
        expect(after.placed, `${job.id} placed fewer parts`).toBeGreaterThanOrEqual(before.placed);
        expect(after.cost, `${job.id} costs more`).toBeLessThanOrEqual(before.cost);
        if (after.kind === 'project') {
          if (after.cost === before.cost) {
            expect(after.boardWaste, `${job.id} board waste increased at equal cost`).toBeLessThanOrEqual(before.boardWaste);
            expect(after.sheetWaste, `${job.id} sheet waste increased at equal cost`).toBeLessThanOrEqual(before.sheetWaste);
          }
        } else if (after.cost === before.cost) {
          expect(after.waste, `${job.id} waste increased at equal cost`).toBeLessThanOrEqual(before.waste);
        }
        rows.push({ id: job.id, placed: `${before.placed} → ${after.placed}`, cost: `${before.cost} → ${after.cost}`, waste: `${before.waste} → ${after.waste}`, runMs: after.runMs.toFixed(1), verified: after.verificationOk });
      }
      for (const id of expectImproved) {
        const before = requireBaseline(id, baseline);
        const after = measuredById.get(id)!;
        expect(after.cost < before.cost || after.waste < before.waste, `${id} must improve strictly`).toBe(true);
      }
      expect(measuredById.get('mix-1800')?.cost, 'mix-1800 must cost 1600').toBe(1600);
      expect(baseline.size).toBe(jobs.length);
      console.table(rows);
    }, 15_000);
  }

  it('fails clearly when a requested baseline job is absent', () => {
    expect(() => requireBaseline('missing-job', new Map())).toThrow(/UPDATE_BENCHMARK=1/);
  });
});
