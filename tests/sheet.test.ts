import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { optimizeSheets } from '../src/sheet.js';
import { validateSheetProblem } from '../src/validate.js';
import { verifySheetPlan } from '../src/verify-sheet.js';
import type { SheetPlan, SheetProblem } from '../src/types.js';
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
  it('keeps a valid strips plan when kerf consumes the remaining edge', () => {
    const input: SheetProblem = { parts: [{ id: 'panel', length: 50, width: 97, quantity: 1, grainLocked: true }], stock: [{ id: 'sheet', length: 100, width: 100, price: 1 }], kerf: 5, trim: 0, layout: 'cheapest' };
    const result = optimizeSheets(input);
    expect(result.verification).toEqual({ valid: true, errors: [] });
    expect(result.plans).toHaveLength(1);
    expect(result.plans[0]!.layout).toBe('strips');
  });
  it('keeps a valid guillotine plan when kerf consumes an edge remainder', () => {
    const input: SheetProblem = { parts: [
      { id: 'top', length: 50, width: 97, quantity: 1, grainLocked: true },
      { id: 'right', length: 42, width: 49, quantity: 1, grainLocked: true },
      { id: 'left', length: 42, width: 40, quantity: 1, grainLocked: true },
    ], stock: [{ id: 'sheet', length: 100, width: 100, price: 1 }], kerf: 5, trim: 0, layout: 'cheapest' };
    const result = optimizeSheets(input);
    expect(result.verification).toEqual({ valid: true, errors: [] });
    expect(result.plans).toHaveLength(1);
    expect(result.plans[0]!.layout).toBe('guillotine');
  });
  it('beats a deterministic one-sheet-per-part baseline when larger stock nests more cheaply', () => {
    const input:SheetProblem={parts:Array.from({length:4},(_,i)=>({id:`p${i}`,length:10,width:10,quantity:1})),stock:[{id:'small',length:10,width:10,price:500},{id:'large',length:20,width:20,price:1500}],kerf:0,trim:0};
    expect(naiveSheetCost(input)).toBe(2000);const result=optimizeSheets(input);expect(result.verification.valid).toBe(true);expect(result.totalCost).toBe(1500);expect(result.plans[0]!.stockId).toBe('large');
  });
  it('reports oversize without capacity and validates missing width without quantity noise', () => {
    const missing={...problem,parts:[{id:'bad',length:20,width:undefined,quantity:1}]} as unknown as SheetProblem;
    const missingResult = optimizeSheets(missing);
    expect(missingResult.verification.valid).toBe(false);
    expect(missingResult.warnings.filter(w => w.code === 'missing-width')).toHaveLength(1);
    expect(missingResult.verification.errors.map(e => e.code)).toEqual(['missing-width']);
    expect(missingResult.warnings.some(w => w.code === 'invalid-plan')).toBe(false);
    const negative = optimizeSheets({...problem,parts:[{id:'bad',length:20,width:-1,quantity:1}]} as SheetProblem);
    expect(negative.verification.errors[0]!.code).toBe('invalid-input');
    const tiny={...problem,stock:[{id:'tiny',length:8,width:8,price:1}]};
    expect(optimizeSheets(tiny).warnings.some(w=>w.code==='oversize')).toBe(true);expect(optimizeSheets(tiny).warnings.some(w=>w.code==='capacity')).toBe(false);
  });
  it('skips missing dimensions and optimizes remaining parts with specific diagnostics', () => {
    const input: SheetProblem = { ...problem, parts: [
      { id: 'good', length: 10, width: 10, quantity: 1 },
      { id: 'bad-width', length: 10, width: 0, quantity: 1 },
    ] };
    const result = optimizeSheets(input);
    expect(result.plans.flatMap(p => p.placements.map(x => x.partId))).toEqual(['good']);
    expect(result.warnings.filter(w => w.code === 'missing-width')).toEqual([{ code: 'missing-width', message: 'bad-width is missing a usable width', partId: 'bad-width' }]);
    expect(result.verification).toEqual({ valid: false, errors: [{ code: 'missing-width', message: 'Part is missing a usable width: bad-width', partId: 'bad-width' }] });
  });
  it('reports missing length and both dimensions once each', () => {
    const input: SheetProblem = { ...problem, parts: [
      { id: 'bad-length', length: 0, width: 10, quantity: 1 },
      { id: 'both', length: 0, width: 0, quantity: 1 },
    ] };
    const result = optimizeSheets(input);
    expect(result.warnings.map(w => w.code)).toEqual(['missing-length', 'missing-length', 'missing-width']);
    expect(result.verification.errors.map(e => e.code)).toEqual(['missing-length', 'missing-length', 'missing-width']);
    expect(result.verification.valid).toBe(false);
    const undefinedLength = optimizeSheets({ ...problem, parts: [{ id: 'undefined-length', length: undefined as unknown as number, width: 10, quantity: 1 }] });
    expect(undefinedLength.warnings.map(w => w.code)).toEqual(['missing-length']);
    expect(undefinedLength.verification.errors.map(e => e.code)).toEqual(['missing-length']);
  });
  it('accepts zero quantity with missing width when unplaced and rejects it when placed', () => {
    const input: SheetProblem = { parts: [{ id: 'zero', length: 10, width: 0, quantity: 0 }], stock: [{ id: 's', length: 20, width: 20, price: 1 }], kerf: 0, trim: 0 };
    expect(optimizeSheets(input).verification).toEqual({ valid: true, errors: [] });
    const plan: SheetPlan = { stockId: 's', stockCount: 1, ownedUsed: 0, cost: 1, usedArea: 100, wasteArea: 300, layout: 'guillotine', placements: [{ partId: 'zero', rect: { x: 0, y: 0, width: 10, height: 10 }, rotated: false }], cutTree: { type: 'part', partId: 'zero', rect: { x: 0, y: 0, width: 10, height: 10 }, rotated: false }, offcuts: [] };
    expect(verifySheetPlan(input, [plan]).errors.map(e => e.code)).toContain('missing-width');
  });
  it('rejects an independently tampered placement of a zero-width part', () => {
    const input: SheetProblem = { parts: [{ id: 'bad', length: 10, width: 0, quantity: 1 }], stock: [{ id: 's', length: 20, width: 20, price: 1 }], kerf: 0, trim: 0 };
    const plan: SheetPlan = { stockId: 's', stockCount: 1, ownedUsed: 0, cost: 1, usedArea: 100, wasteArea: 300, layout: 'guillotine', placements: [{ partId: 'bad', rect: { x: 0, y: 0, width: 10, height: 10 }, rotated: false }], cutTree: { type: 'part', partId: 'bad', rect: { x: 0, y: 0, width: 10, height: 10 }, rotated: false }, offcuts: [] };
    expect(verifySheetPlan(input, [plan]).errors.map(e => e.code)).toContain('missing-width');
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
    for (const dimension of [-1, 1.5, Number.NaN, '10']) {
      for (const key of ['length', 'width'] as const) {
        const invalid = optimizeSheets({ ...problem, parts: [{ id: 'invalid', length: 10, width: 10, [key]: dimension as number, quantity: 1 }] });
        expect(invalid.verification.errors[0]!.code).toBe('invalid-input');
      }
    }
    const result=optimizeSheets(problem);expect(JSON.parse(JSON.stringify(result))).toStrictEqual(result);
  });
});

it('reports a matched rotated grain-locked part once', () => {
  const input: SheetProblem = { parts: [{ id: 'a', length: 10, width: 10, quantity: 1, grainLocked: true }], stock: [{ id: 's', length: 10, width: 10, price: 1 }], kerf: 0, trim: 0 };
  const plan = optimizeSheets(input).plans[0]!;
  const changed = { ...plan, placements: plan.placements.map(p => ({ ...p, rotated: true })), cutTree: { type: 'part' as const, partId: 'a', rect: { x: 0, y: 0, width: 10, height: 10 }, rotated: true } };
  expect(verifySheetPlan(input, [changed]).errors.filter(e => e.code === 'grain-lock-violated')).toHaveLength(1);
});

describe('sheet behavior fixes', () => {
  it.each(['cheapest', 'simplestCuts'] as const)('uses owned zero-limit stock before capped and unlimited fallback stock in %s mode', (layout) => {
    const input: SheetProblem = {
      parts: Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, length: 10, width: 10, quantity: 1 })),
      stock: [
        { id: 'owned', length: 10, width: 10, price: 5, ownedQuantity: 1, quantityLimit: 0 },
        { id: 'capped', length: 10, width: 10, price: 3, quantityLimit: 1 },
        { id: 'unlimited', length: 10, width: 10, price: 7 },
      ],
      kerf: 0,
      trim: 0,
      layout,
    };
    const result = optimizeSheets(input);
    expect(result.plans.map((plan) => [plan.stockId, plan.ownedUsed, plan.cost])).toEqual([
      ['owned', 1, 0], ['capped', 0, 3], ['unlimited', 0, 7], ['unlimited', 0, 7],
    ]);
    expect(result.totalCost).toBe(17);
    expect(result.plans.every((plan) => plan.wasteArea === 0)).toBe(true);
    expect(result.verification).toEqual({ valid: true, errors: [] });
  });

  it.each([undefined, 0] as const)('continues using remaining owned stock when purchase price is %s', (price) => {
    const input: SheetProblem = {
      parts: [{ id: 'p0', length: 10, width: 10, quantity: 1 }, { id: 'p1', length: 10, width: 10, quantity: 1 }],
      stock: [{ id: 'owned', length: 10, width: 10, ...(price === undefined ? {} : { price }), ownedQuantity: 1, quantityLimit: 0 }],
      kerf: 0,
      trim: 0,
    };
    const result = optimizeSheets(input);
    expect(result.plans.map((plan) => [plan.stockId, plan.ownedUsed, plan.cost])).toEqual([['owned', 1, 0]]);
    expect(result.totalCost).toBe(0);
    expect(result.warnings.map((warning) => warning.code)).toEqual(['capacity', 'invalid-plan']);
    expect(result.verification).toEqual({ valid: false, errors: [{ code: 'part-quantity-mismatch', message: 'Part quantity mismatch: p1', partId: 'p1' }] });
    expect(result.plans[0]).toEqual({
      stockId: 'owned', stockCount: 1, ownedUsed: 1, cost: 0, usedArea: 100, wasteArea: 0, layout: 'strips',
      placements: [{ partId: 'p0', rect: { x: 0, y: 0, width: 10, height: 10 }, rotated: false }],
      cutTree: { type: 'part', partId: 'p0', rect: { x: 0, y: 0, width: 10, height: 10 }, rotated: false },
      offcuts: [],
    });
  });

  it('keeps capacity and failed quantity verification when only fitting stock is priced with zero purchase limit', () => {
    const base: SheetProblem = {
      parts: [{ id: 'panel', length: 80, width: 80, quantity: 1 }],
      stock: [],
      kerf: 0,
      trim: 0,
    };
    const run = (stock: SheetProblem['stock']) => optimizeSheets({ ...base, stock });
    const pricedZeroLimit = run([{ id: 'blocked', length: 100, width: 100, price: 1, quantityLimit: 0 }, { id: 'too-small', length: 50, width: 50, price: 7 }]);
    expect(pricedZeroLimit.plans).toEqual([]);
    expect(pricedZeroLimit.warnings.map((warning) => warning.code)).toEqual(['capacity', 'invalid-plan']);
    expect(pricedZeroLimit.verification.valid).toBe(false);
    expect(pricedZeroLimit.verification.errors.map((error) => error.code)).toEqual(['part-quantity-mismatch']);
    expect(pricedZeroLimit.warnings.some((warning) => warning.code === 'oversize' || warning.code === 'no-stock')).toBe(false);
    expect(pricedZeroLimit).toEqual({
      plans: [],
      warnings: [
        { code: 'capacity', message: 'Available owned and limited sheet quantities are insufficient' },
        { code: 'invalid-plan', message: 'Part quantity mismatch: panel', partId: 'panel' },
      ],
      totalCost: 0,
      verification: { valid: false, errors: [{ code: 'part-quantity-mismatch', message: 'Part quantity mismatch: panel', partId: 'panel' }] },
    });

    const unpriced = run([{ id: 'blocked', length: 100, width: 100 }, { id: 'too-small', length: 50, width: 50, price: 7 }]);
    const unpricedZeroLimit = run([{ id: 'blocked', length: 100, width: 100, quantityLimit: 0 }, { id: 'too-small', length: 50, width: 50, price: 7 }]);
    expect(unpriced.plans).toEqual([]);
    expect(unpriced.warnings.map((warning) => warning.code)).toEqual(['missing-price', 'capacity', 'invalid-plan']);
    expect(unpricedZeroLimit.plans).toEqual([]);
    expect(unpricedZeroLimit.warnings.map((warning) => warning.code)).toEqual(['capacity', 'invalid-plan']);
    expect(unpriced.verification).toEqual({ valid: false, errors: [{ code: 'part-quantity-mismatch', message: 'Part quantity mismatch: panel', partId: 'panel' }] });
    expect(unpricedZeroLimit.verification).toEqual(unpriced.verification);
    expect(unpriced).toEqual({
      plans: [],
      warnings: [
        { code: 'missing-price', message: 'Sheet stock requires a positive price or remaining owned quantity' },
        { code: 'capacity', message: 'Available owned and limited sheet quantities are insufficient' },
        { code: 'invalid-plan', message: 'Part quantity mismatch: panel', partId: 'panel' },
      ],
      totalCost: 0,
      verification: { valid: false, errors: [{ code: 'part-quantity-mismatch', message: 'Part quantity mismatch: panel', partId: 'panel' }] },
    });
    expect(unpricedZeroLimit).toEqual({
      plans: [],
      warnings: [
        { code: 'capacity', message: 'Available owned and limited sheet quantities are insufficient' },
        { code: 'invalid-plan', message: 'Part quantity mismatch: panel', partId: 'panel' },
      ],
      totalCost: 0,
      verification: { valid: false, errors: [{ code: 'part-quantity-mismatch', message: 'Part quantity mismatch: panel', partId: 'panel' }] },
    });
  });

  it('buys and verifies ten unlimited fallback sheets after exhausting priced zero-limit candidates', () => {
    const parts = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, length: 10, width: 10, quantity: 1 }));
    const input: SheetProblem = {
      parts,
      stock: [
        ...Array.from({ length: 20 }, (_, i) => ({ id: `blocked-${i}`, length: 10, width: 10, price: 1, quantityLimit: 0 })),
        { id: 'fallback', length: 10, width: 10, price: 7 },
      ],
      kerf: 0,
      trim: 0,
    };
    const result = optimizeSheets(input);
    expect(result.plans).toHaveLength(10);
    expect(result.plans.every((plan) => plan.stockId === 'fallback')).toBe(true);
    expect(result.totalCost).toBe(70);
    expect(result.verification).toEqual({ valid: true, errors: [] });
  });

  it('skips unfit parts and keeps the guillotine layout', () => {
    const base = JSON.parse(readFileSync('vectors/sheet/basic-guillotine.json', 'utf8'));
    const input: SheetProblem = { ...base.input, parts: [...base.input.parts, { id: 'oversize', name: 'Oversize Panel', length: 3048000, width: 457200, quantity: 1, grainLocked: true }] };
    const result = optimizeSheets(input);
    expect(result.plans).toEqual(optimizeSheets(base.input).plans);
    expect(result.plans[0]!.layout).toBe('guillotine');
    expect(result.totalCost).toBe(6500);
    expect(result.verification).toEqual({ valid: false, errors: [{ code: 'part-quantity-mismatch', message: 'Part quantity mismatch: Oversize Panel', partId: 'oversize' }] });
  });

  it('emits missing-price only for purchasable fitting unpriced stock', () => {
    const base: SheetProblem = { kerf: 0, trim: 0, parts: [{ id: 'panel', length: 80, width: 80, quantity: 2, grainLocked: true }], stock: [
      { id: 'priced', length: 100, width: 100, price: 10, quantityLimit: 1 }, { id: 'unpriced', length: 50, width: 50 },
    ] };
    const codes = (stock: SheetProblem['stock'], parts = base.parts) => optimizeSheets({ ...base, stock, parts }).warnings.map(w => w.code);
    const pricedLimited = optimizeSheets({ ...base, stock: base.stock });
    expect(pricedLimited.plans).toHaveLength(1);
    expect(codes(base.stock)).toEqual(['capacity', 'invalid-plan']);
    const fittingUnpriced = optimizeSheets({ ...base, stock: [{ ...base.stock[0]!, id: 'priced' }, { id: 'unpriced', length: 100, width: 100 }] });
    expect(fittingUnpriced.plans).toHaveLength(1);
    expect(codes([{ ...base.stock[0]!, id: 'priced' }, { id: 'unpriced', length: 100, width: 100 }])).toEqual(['missing-price', 'capacity', 'invalid-plan']);
    const unavailableUnpriced = optimizeSheets({ ...base, stock: [{ ...base.stock[0]!, id: 'priced' }, { id: 'unpriced', length: 100, width: 100, quantityLimit: 0 }] });
    expect(unavailableUnpriced.plans).toHaveLength(1);
    expect(codes([{ ...base.stock[0]!, id: 'priced' }, { id: 'unpriced', length: 100, width: 100, quantityLimit: 0 }])).toEqual(['capacity', 'invalid-plan']);
    const ownedOnly = optimizeSheets({ ...base, stock: [{ id: 'unpriced', length: 100, width: 100, ownedQuantity: 1 }] });
    expect(ownedOnly.plans).toHaveLength(1);
    expect(ownedOnly.plans[0]?.ownedUsed).toBe(1);
    expect(codes([{ id: 'unpriced', length: 100, width: 100, ownedQuantity: 1 }])).toEqual(['missing-price', 'capacity', 'invalid-plan']);
    const oversize = optimizeSheets({ ...base, stock: [{ id: 'unpriced', length: 100, width: 100 }], parts: [{ id: 'big', length: 500, width: 500, quantity: 1 }] });
    expect(oversize.plans).toHaveLength(0);
    expect(codes([{ id: 'unpriced', length: 100, width: 100 }], [{ id: 'big', length: 500, width: 500, quantity: 1 }])).toEqual(['oversize', 'invalid-plan']);
  });

  it('reports oversize and capacity together, and omits capacity when no stock exists', () => {
    const input: SheetProblem = { kerf: 0, trim: 0, parts: [{ id: 'panel', length: 80, width: 80, quantity: 2, grainLocked: true }, { id: 'big', length: 500, width: 500, quantity: 1 }], stock: [{ id: 'priced', length: 100, width: 100, price: 10, quantityLimit: 1 }] };
    const result = optimizeSheets(input);
    expect(result.plans).toHaveLength(1);
    expect(result.warnings.map(w => w.code)).toEqual(['oversize', 'capacity', 'invalid-plan', 'invalid-plan']);
    const none = optimizeSheets({ ...problem, stock: [] });
    expect(none.plans).toEqual([]);
    expect(none.warnings.map(w => w.code)).toEqual(['no-stock', 'invalid-plan', 'invalid-plan']);
    expect(none.verification.valid).toBe(false);
  });

  it('checks allowed orientation when deciding whether unpriced stock fits', () => {
    const run = (grainLocked: boolean) => optimizeSheets({ kerf: 0, trim: 0, parts: [{ id: 'panel', length: 40, width: 90, quantity: 3, grainLocked }], stock: [
      { id: 'priced', length: 100, width: 100, price: 10, quantityLimit: 1 }, { id: 'unpriced', length: 90, width: 40 },
    ] }).warnings.map(w => w.code);
    expect(run(true)).not.toContain('missing-price');
    expect(run(false)).toContain('missing-price');
  });

  it('rejects a sheet whose area exceeds the safe integer range', () => {
    const oversizeArea: SheetProblem = {
      parts: [{ id: 'p1', name: 'Huge Part', length: 100_000_001, width: 100_000_001, quantity: 1 }],
      stock: [{ id: 's1', name: 'Huge Sheet', length: 100_000_001, width: 100_000_001, price: 100 }],
      kerf: 0,
      trim: 0,
    };
    const result = optimizeSheets(oversizeArea);
    expect(result.plans).toEqual([]);
    expect(result.verification.valid).toBe(false);
    expect(result.verification.errors).toEqual([
      { code: 'invalid-input', message: 'Area is not a safe integer: Huge Sheet' },
      { code: 'invalid-input', message: 'Area is not a safe integer: Huge Part' },
    ]);
    expect(result.warnings.map(w => w.code)).toEqual(['invalid-input', 'invalid-input']);

    const partOverflowOnly: SheetProblem = {
      parts: [{ id: 'big-part', length: 100_000_001, width: 100_000_001, quantity: 1 }],
      stock: [{ id: 'small-sheet', length: 100, width: 100, price: 100 }],
      kerf: 0,
      trim: 0,
    };
    const partResult = optimizeSheets(partOverflowOnly);
    expect(partResult.plans).toEqual([]);
    expect(partResult.verification).toEqual({
      valid: false,
      errors: [{ code: 'invalid-input', message: 'Area is not a safe integer: big-part' }],
    });

    expect(
      validateSheetProblem({
        ...partOverflowOnly,
        parts: [{ id: 'missing-w', length: 100_000_001, width: 0, quantity: 1 }],
      }),
    ).toEqual([]);
  });

  it('accepts a sheet at the largest safe-area size', () => {
    const maxSquareSide = 94_906_265;
    const safeSquare: SheetProblem = {
      parts: [{ id: 'p', length: maxSquareSide, width: maxSquareSide, quantity: 1 }],
      stock: [{ id: 's', length: maxSquareSide, width: maxSquareSide, price: 100 }],
      kerf: 0,
      trim: 0,
    };
    const squareResult = optimizeSheets(safeSquare);
    expect(squareResult.verification).toEqual({ valid: true, errors: [] });
    expect(squareResult.plans).toHaveLength(1);
    expect(squareResult.plans[0]!.usedArea).toBe(maxSquareSide * maxSquareSide);

    const maxStrip: SheetProblem = {
      parts: [{ id: 'p', length: Number.MAX_SAFE_INTEGER, width: 1, quantity: 1 }],
      stock: [{ id: 's', length: Number.MAX_SAFE_INTEGER, width: 1, price: 100 }],
      kerf: 0,
      trim: 0,
    };
    const stripResult = optimizeSheets(maxStrip);
    expect(stripResult.verification).toEqual({ valid: true, errors: [] });
    expect(stripResult.plans).toHaveLength(1);
    expect(stripResult.plans[0]!.usedArea).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('fails verification when total sheet cost exceeds safe integer range', () => {
    const unitPrice = 3_002_399_751_580_331;
    const largeTotal: SheetProblem = {
      parts: [{ id: 'p', length: 100, width: 100, quantity: 3 }],
      stock: [{ id: 's', name: 'Pricey Sheet', length: 100, width: 100, price: unitPrice }],
      kerf: 0,
      trim: 0,
    };
    const result = optimizeSheets(largeTotal);
    expect(result.plans).toHaveLength(3);
    expect(result.totalCost).toBeGreaterThan(Number.MAX_SAFE_INTEGER);
    expect(result.verification.valid).toBe(false);
    expect(result.verification.errors).toEqual([
      { code: 'cost-mismatch', message: 'Total cost is not a safe integer' },
    ]);
    expect(result.warnings).toEqual([
      { code: 'invalid-plan', message: 'Total cost is not a safe integer' },
    ]);
  });

  it('reports area-totals-mismatch independently when verifySheetPlan receives a side-100000001 plan', () => {
    const side = 100_000_001;
    const oversizeArea: SheetProblem = {
      parts: [{ id: 'p', name: 'Huge Part', length: side, width: side, quantity: 1 }],
      stock: [{ id: 's', name: 'Huge Sheet', length: side, width: side, price: 100 }],
      kerf: 0,
      trim: 0,
    };
    const rect = { x: 0, y: 0, width: side, height: side };
    const handBuilt: SheetPlan = {
      stockId: 's',
      stockCount: 1,
      ownedUsed: 0,
      cost: 100,
      usedArea: side * side,
      wasteArea: 0,
      layout: 'guillotine',
      placements: [{ partId: 'p', rect, rotated: false }],
      cutTree: { type: 'part', partId: 'p', rect, rotated: false },
      offcuts: [],
    };
    const verified = verifySheetPlan(oversizeArea, [handBuilt]);
    expect(verified.valid).toBe(false);
    expect(verified.errors).toEqual([
      { code: 'area-totals-mismatch', message: 'Sheet area is not a safe integer' },
    ]);
  });

  it('uses part name when present and falls back to id in part-quantity-mismatch', () => {
    const named = verifySheetPlan(
      { parts: [{ id: 'p', name: 'Rail', length: 100, width: 50, quantity: 1 }], stock: [], kerf: 0, trim: 0 },
      [],
    );
    expect(named.valid).toBe(false);
    expect(named.errors).toEqual([
      { code: 'part-quantity-mismatch', message: 'Part quantity mismatch: Rail', partId: 'p' },
    ]);

    const unnamed = verifySheetPlan(
      { parts: [{ id: 'p', length: 100, width: 50, quantity: 1 }], stock: [], kerf: 0, trim: 0 },
      [],
    );
    expect(unnamed.valid).toBe(false);
    expect(unnamed.errors).toEqual([
      { code: 'part-quantity-mismatch', message: 'Part quantity mismatch: p', partId: 'p' },
    ]);
  });
});
