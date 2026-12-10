import { optimizeBoards, optimizeProject, optimizeSheets, verifyBoardPlan, verifySheetPlan, verifyProjectPools } from '../../src/index.js';
import type { BenchmarkJob } from './jobs.js';

export type BenchmarkMetrics = {
  id: string;
  kind: BenchmarkJob['kind'];
  placed: number;
  cost: number;
  waste: number;
  boardWaste: number;
  sheetWaste: number;
  offcutCount: number;
  offcutTotal: number;
  cutCount: number;
  runMs: number;
  verificationOk: boolean;
};

function cutNodes(tree: import('../../src/index.js').SheetPlan['cutTree']): number {
  return tree.type === 'cut' ? 1 + cutNodes(tree.before) + cutNodes(tree.after) : 0;
}

export function measure(job: BenchmarkJob): BenchmarkMetrics {
  const started = performance.now();
  let placed = 0, cost = 0, waste = 0, boardWaste = 0, sheetWaste = 0;
  let offcutCount = 0, offcutTotal = 0, cutCount = 0, verificationOk = false;
  if (job.kind === 'board') {
    const result = optimizeBoards(job.input);
    verificationOk = result.verification.valid && verifyBoardPlan(job.input, result.plans).valid;
    placed = result.plans.reduce((n, p) => n + p.cuts.length, 0);
    cost = result.totalCost;
    waste = boardWaste = result.plans.reduce((n, p) => n + p.wasteLength, 0);
    offcutCount = result.plans.reduce((n, p) => n + p.offcuts.length, 0);
    offcutTotal = result.plans.reduce((n, p) => n + p.offcuts.reduce((a, v) => a + v, 0), 0);
    cutCount = placed;
  } else if (job.kind === 'sheet') {
    const result = optimizeSheets(job.input);
    verificationOk = result.verification.valid && verifySheetPlan(job.input, result.plans).valid;
    placed = result.plans.reduce((n, p) => n + p.placements.length, 0);
    cost = result.totalCost;
    waste = sheetWaste = result.plans.reduce((n, p) => n + p.wasteArea, 0);
    offcutCount = result.plans.reduce((n, p) => n + p.offcuts.length, 0);
    offcutTotal = result.plans.reduce((n, p) => n + p.offcuts.reduce((a, r) => a + r.width * r.height, 0), 0);
    cutCount = result.plans.reduce((n, p) => n + cutNodes(p.cutTree), 0);
  } else {
    const result = optimizeProject(job.input);
    verificationOk = result.verification.valid && verifyProjectPools(job.input, result).valid;
    cost = result.totalCost;
    for (const material of result.materials) {
      if (material.kind === 'board') {
        const plans = material.result.plans;
        placed += plans.reduce((n, p) => n + p.cuts.length, 0);
        boardWaste += plans.reduce((n, p) => n + p.wasteLength, 0);
        offcutCount += plans.reduce((n, p) => n + p.offcuts.length, 0);
        offcutTotal += plans.reduce((n, p) => n + p.offcuts.reduce((a, v) => a + v, 0), 0);
        cutCount += plans.reduce((n, p) => n + p.cuts.length, 0);
      } else {
        const plans = material.result.plans;
        placed += plans.reduce((n, p) => n + p.placements.length, 0);
        sheetWaste += plans.reduce((n, p) => n + p.wasteArea, 0);
        offcutCount += plans.reduce((n, p) => n + p.offcuts.length, 0);
        offcutTotal += plans.reduce((n, p) => n + p.offcuts.reduce((a, r) => a + r.width * r.height, 0), 0);
        cutCount += plans.reduce((n, p) => n + cutNodes(p.cutTree), 0);
      }
    }
    waste = boardWaste + sheetWaste;
  }
  return { id: job.id, kind: job.kind, placed, cost, waste, boardWaste, sheetWaste, offcutCount, offcutTotal, cutCount, runMs: performance.now() - started, verificationOk };
}
