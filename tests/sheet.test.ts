import { describe, expect, it } from 'vitest';
import { optimizeSheets } from '../src/sheet.js';
import { verifySheetPlan } from '../src/verify-sheet.js';
import type { SheetProblem } from '../src/types.js';
import { naiveSheetCost } from './helpers/sheet-baselines.js';

const problem: SheetProblem = {
  parts: [{ id: 'a', name: 'Top', length: 30, width: 18, quantity: 1 }, { id: 'b', name: 'Side', length: 20, width: 12, quantity: 2, grainLocked: true }],
  stock: [{ id: 's', name: 'Sheet', length: 48, width: 48, price: 2500, ownedQuantity: 0 }], kerf: 1, trim: 0,
};

describe('sheet optimizer', () => {
  it('packs repeated parts and returns verified cut tree, costs and offcuts', () => {
    const result = optimizeSheets(problem);
    expect(result.verification).toEqual({ valid: true, errors: [] });
    expect(result.plans).toHaveLength(1);
    expect(result.plans[0]!.placements).toHaveLength(3);
    expect(result.totalCost).toBe(2500);
    expect(result.plans[0]!.offcuts.length).toBeGreaterThan(0);
  });
  it('independently rejects overlap and grain locked rotation', () => {
    const plan = optimizeSheets(problem).plans[0]!;
    const altered = { ...plan, placements: plan.placements.map((p,i)=>({...p,rotated:p.partId==='b'?true:p.rotated,rect:i===1?plan.placements[0]!.rect:p.rect})) };
    const result=verifySheetPlan(problem,[altered]);
    expect(result.valid).toBe(false);
    expect(result.errors.map(e=>e.code)).toEqual(expect.arrayContaining(['placements-overlap','grain-lock-violated']));
  });
  it('uses full-length strips in simplest mode and preserves grain locks', () => {
    const input={...problem,layout:'simplestCuts' as const};const result=optimizeSheets(input);
    expect(result.verification.valid).toBe(true);expect(result.plans.every(p=>p.layout==='strips')).toBe(true);
    expect(result.plans.flatMap(p=>p.placements).filter(p=>p.partId==='b').every(p=>!p.rotated)).toBe(true);
  });
  it('rotates an unlocked part when that is the only fitting orientation', () => {
    const input:SheetProblem={parts:[{id:'turn',length:18,width:30,quantity:1}],stock:[{id:'narrow',length:40,width:20,price:1}],kerf:0,trim:0};
    const result=optimizeSheets(input);expect(result.verification.valid).toBe(true);expect(result.plans[0]!.placements[0]!.rotated).toBe(true);
  });
  it('beats a deterministic one-sheet-per-part baseline when larger stock nests more cheaply', () => {
    const input:SheetProblem={parts:Array.from({length:4},(_,i)=>({id:`p${i}`,length:10,width:10,quantity:1})),stock:[{id:'small',length:10,width:10,price:500},{id:'large',length:20,width:20,price:1500}],kerf:0,trim:0};
    expect(naiveSheetCost(input)).toBe(2000);const result=optimizeSheets(input);expect(result.verification.valid).toBe(true);expect(result.totalCost).toBe(1500);expect(result.plans[0]!.stockId).toBe('large');
  });
  it('reports oversize/capacity and validates missing width without quantity noise', () => {
    const missing={...problem,parts:[{id:'bad',length:20,width:undefined,quantity:1}]} as unknown as SheetProblem;
    expect(optimizeSheets(missing).verification.errors[0]!.code).toBe('invalid-input');
    const tiny={...problem,stock:[{id:'tiny',length:8,width:8,price:1}]};
    expect(optimizeSheets(tiny).warnings.some(w=>w.code==='oversize')).toBe(true);expect(optimizeSheets(tiny).warnings.some(w=>w.code==='capacity')).toBe(true);
  });
  it('removes exact duplicate part quantities across strip sheets', () => {
    const input:SheetProblem={parts:[{id:'repeat',length:6,width:6,quantity:5}],stock:[{id:'s',length:12,width:12,price:1,quantityLimit:5}],kerf:0,trim:0,layout:'simplestCuts'};
    const result=optimizeSheets(input);expect(result.plans.length).toBeGreaterThan(1);expect(result.plans.flatMap(p=>p.placements)).toHaveLength(5);expect(result.verification).toEqual({valid:true,errors:[]});
  });
  it('detects tampered cut tree, cost, and offcuts with exact codes', () => {
    const plan=optimizeSheets(problem).plans[0]!;
    const cutTampered={...plan,cutTree:{type:'offcut' as const,rect:{x:1,y:0,width:48,height:48}}};
    expect(verifySheetPlan(problem,[cutTampered]).errors.map(e=>e.code)).toContain('cut-tree-region-mismatch');
    expect(verifySheetPlan(problem,[{...plan,cost:plan.cost+1}]).errors.map(e=>e.code)).toContain('cost-mismatch');
    expect(verifySheetPlan(problem,[{...plan,offcuts:[]}]).errors.map(e=>e.code)).toContain('offcut-mismatch');
  });
  it('rejects out-of-bounds guillotine cuts and handles malformed plans', () => {
    const input={...problem,kerf:2};const plan=optimizeSheets(input).plans[0]!;
    expect(plan.cutTree.type).toBe('cut');
    const tree=plan.cutTree as Extract<typeof plan.cutTree,{type:'cut'}>;
    const outOfBounds={...plan,cutTree:{...tree,at:48}};
    expect(verifySheetPlan(input,[outOfBounds]).errors.map(e=>e.code)).toContain('invalid-guillotine-cut');
    expect(()=>verifySheetPlan(problem,[{} as never])).not.toThrow();
    expect(verifySheetPlan(problem,[{} as never]).errors.map(e=>e.code)).toContain('invalid-input');
    expect(()=>verifySheetPlan(problem,[null as never])).not.toThrow();
    expect(verifySheetPlan(problem,[null as never]).errors.map(e=>e.code)).toContain('invalid-input');
  });
  it('accepts strips plans where the last cut kerf reaches the sheet edge', () => {
    const edge: SheetProblem = {
      parts: [{ id: 'p', length: 100, width: 50, quantity: 1 }],
      stock: [{ id: 's', length: 101, width: 200, price: 1000 }],
      kerf: 3,
      trim: 0,
      layout: 'simplestCuts',
    };
    const result = optimizeSheets(edge);
    expect(result.verification).toEqual({ valid: true, errors: [] });
    expect(result.plans).toHaveLength(1);
    expect(result.plans[0]!.layout).toBe('strips');
  });
  it('treats price 0 as missing price instead of free stock', () => {
    const freeStock: SheetProblem = {
      parts: [{ id: 'p', length: 20, width: 10, quantity: 1 }],
      stock: [{ id: 's', length: 48, width: 48, price: 0, ownedQuantity: 0 }],
      kerf: 1,
      trim: 0,
    };
    const result = optimizeSheets(freeStock);
    expect(result.plans).toEqual([]);
    expect(result.warnings.map(w => w.code)).toContain('missing-price');
    expect(result.warnings.map(w => w.code)).toContain('capacity');
    expect(result.verification.valid).toBe(false);
    expect(JSON.parse(JSON.stringify(result))).toStrictEqual(result);

    const ownedZeroPrice = optimizeSheets({
      ...freeStock,
      stock: [{ id: 's', length: 48, width: 48, price: 0, ownedQuantity: 1 }],
    });
    expect(ownedZeroPrice.verification).toEqual({ valid: true, errors: [] });
    expect(ownedZeroPrice.totalCost).toBe(0);
    expect(ownedZeroPrice.plans[0]!.ownedUsed).toBe(1);
  });
  it('returns invalid input instead of throwing and supports JSON round-tripping', () => {
    const bad=optimizeSheets({...problem,kerf:-1});expect(bad.verification.valid).toBe(false);expect(bad.verification.errors[0]!.code).toBe('invalid-input');
    expect(JSON.parse(JSON.stringify(bad))).toStrictEqual(bad);
    const huge=optimizeSheets({...problem,parts:[{...problem.parts[0]!,quantity:2**40}]});expect(huge.verification.valid).toBe(false);expect(huge.verification.errors[0]!.code).toBe('invalid-input');
    const result=optimizeSheets(problem);expect(JSON.parse(JSON.stringify(result))).toStrictEqual(result);
  });
});

it('reports a matched rotated grain-locked part once', () => {
  const input: SheetProblem = { parts: [{ id: 'a', length: 10, width: 10, quantity: 1, grainLocked: true }], stock: [{ id: 's', length: 10, width: 10, price: 1 }], kerf: 0, trim: 0 };
  const plan = optimizeSheets(input).plans[0]!;
  const changed = { ...plan, placements: plan.placements.map(p => ({ ...p, rotated: true })), cutTree: { type: 'part' as const, partId: 'a', rect: { x: 0, y: 0, width: 10, height: 10 }, rotated: true } };
  expect(verifySheetPlan(input, [changed]).errors.filter(e => e.code === 'grain-lock-violated')).toHaveLength(1);
});
