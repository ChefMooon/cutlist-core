import { describe, expect, it } from 'vitest';
import { cutRows, formatCutCsv, formatResultJson, optimizeBoards, optimizeProject } from '../src/index.js';
import type { BoardProblem, ProjectProblem, SheetPlan, SheetProblem } from '../src/index.js';

const EXPECTED_HEADER =
  '"Material","Stock","Stock count","Owned","Buy cost","Part","Length","Width","X","Y","Rotated"';

describe('formatCutCsv', () => {
  it('exports a quoted CSV with material, orientation, and placement coordinates', () => {
    const problem: SheetProblem = {
      parts: [{ id: 'a', name: 'Panel, "wide"', length: 600000, width: 300000, quantity: 1 }],
      stock: [{ id: 's', name: 'Stock', length: 1200000, width: 600000, ownedQuantity: 0 }],
      kerf: 3000,
      trim: 0,
      minOffcut: { shortSide: 150000, longSide: 300000 },
    };
    const plan: SheetPlan = {
      stockId: 's',
      stockCount: 1,
      ownedUsed: 0,
      cost: 0,
      usedArea: 180000000000,
      wasteArea: 540000000000,
      layout: 'strips',
      placements: [{ partId: 'a', rect: { x: 0, y: 0, width: 600000, height: 300000 }, rotated: false }],
      cutTree: { type: 'part', partId: 'a', rect: { x: 0, y: 0, width: 600000, height: 300000 }, rotated: false },
      offcuts: [],
    };

    const input = { kind: 'sheet' as const, problem, plans: [plan], materialName: 'Sheet' };
    const rows = cutRows(input);
    expect(JSON.parse(JSON.stringify(rows))).toStrictEqual(rows);
    expect(rows[0]).toStrictEqual({ material: 'Sheet', stock: 'Stock', stockCount: 1, owned: 0, buyCost: 0, part: 'Panel, \"wide\"', length: 600000, width: 300000, x: 0, y: 0, rotated: false });
    const csv = formatCutCsv(input);
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(EXPECTED_HEADER);
    expect(lines[1]).toBe('"Sheet","Stock","1","0","0","Panel, ""wide""","600000","300000","0","0","no"');
  });

  it('exports board plans with empty sheet-only columns', () => {
    const problem: BoardProblem = {
      parts: [{ id: 'rail', name: 'Rail', length: 48, quantity: 2 }],
      stock: [{ id: 'pine-8', name: '8ft Pine', length: 96, price: 800, ownedQuantity: 1 }],
      kerf: 0,
      trim: 0,
    };
    const result = optimizeBoards(problem);
    const rows = cutRows({ kind: 'board', problem, plans: result.plans, materialName: 'Pine' });
    expect(JSON.parse(JSON.stringify(rows))).toStrictEqual(rows);
    expect(rows[0]).toStrictEqual({ material: 'Pine', stock: '8ft Pine', stockCount: 1, owned: 1, buyCost: 0, part: 'Rail', length: 48, width: '', x: '', y: '', rotated: '' });
    const csv = formatCutCsv({ kind: 'board', problem, plans: result.plans, materialName: 'Pine' });
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(EXPECTED_HEADER);
    expect(lines[1]).toBe('"Pine","8ft Pine","1","1","0","Rail","48","","","",""');
    expect(lines[2]).toBe('"Pine","8ft Pine","1","1","0","Rail","48","","","",""');

    const unnamedCsv = formatCutCsv({ kind: 'board', problem, plans: result.plans });
    expect(unnamedCsv.split('\r\n')[1]).toBe('"","8ft Pine","1","1","0","Rail","48","","","",""');
  });

  it('exports mixed project results in material order', () => {
    const problem: ProjectProblem = {
      materials: [
        {
          id: 'mat-board',
          name: 'Maple',
          kind: 'board',
          problem: {
            parts: [{ id: 'leg', name: 'Leg', length: 30, quantity: 1 }],
            stock: [{ id: 'b1', name: 'Maple 8ft', length: 96, price: 1500 }],
            kerf: 0,
            trim: 0,
          },
        },
        {
          id: 'mat-sheet',
          name: 'Birch Ply',
          kind: 'sheet',
          problem: {
            parts: [{ id: 'shelf', name: 'Shelf', length: 40, width: 20, quantity: 1 }],
            stock: [{ id: 's1', name: 'Half Sheet', length: 24, width: 48, price: 3200 }],
            kerf: 0,
            trim: 0,
          },
        },
      ],
    };

    const result = optimizeProject(problem);
    const rows = cutRows({ kind: 'project', problem, result });
    expect(JSON.parse(JSON.stringify(rows))).toStrictEqual(rows);
    expect(rows.map(row => row.material)).toStrictEqual(['Maple', 'Birch Ply']);
    const csv = formatCutCsv({ kind: 'project', problem, result });
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(EXPECTED_HEADER);
    expect(lines[1]).toBe('"Maple","Maple 8ft","1","0","1500","Leg","30","","","",""');
    expect(lines[2]).toBe('"Birch Ply","Half Sheet","1","0","3200","Shelf","40","20","0","0","yes"');
  });

  it('falls back to IDs when material, stock, and part names are omitted', () => {
    const problem: ProjectProblem = {
      materials: [
        {
          id: 'mat-1',
          kind: 'board',
          problem: {
            parts: [{ id: 'part-1', length: 24, quantity: 1 }],
            stock: [{ id: 'stock-1', length: 96, price: 400 }],
            kerf: 0,
            trim: 0,
          },
        },
        {
          id: 'mat-2',
          kind: 'sheet',
          problem: {
            parts: [{ id: 'part-2', length: 24, width: 12, quantity: 1 }],
            stock: [{ id: 'stock-2', length: 48, width: 24, price: 900 }],
            kerf: 0,
            trim: 0,
          },
        },
      ],
    };

    const result = optimizeProject(problem);
    const csv = formatCutCsv({ kind: 'project', problem, result });
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe('"mat-1","stock-1","1","0","400","part-1","24","","","",""');
    expect(lines[2]).toBe('"mat-2","stock-2","1","0","900","part-2","24","12","0","0","no"');
  });
});

describe('formatResultJson', () => {
  it('formats results as pretty JSON by default and compact JSON when indent is 0', () => {
    const result = optimizeBoards({
      parts: [{ id: 'p', length: 12, quantity: 1 }],
      stock: [{ id: 's', length: 48, price: 100 }],
      kerf: 0,
      trim: 0,
    });

    const pretty = formatResultJson(result);
    expect(pretty).toBe(JSON.stringify(result, null, 2));
    expect(pretty).toContain('\n  "plans"');
    expect(JSON.parse(pretty)).toEqual(result);

    const custom = formatResultJson(result, { indent: 4 });
    expect(custom).toBe(JSON.stringify(result, null, 4));

    const compact = formatResultJson(result, { indent: 0 });
    expect(compact).toBe(JSON.stringify(result));
    expect(compact).not.toContain('\n');
    expect(JSON.parse(compact)).toEqual(result);
  });
});
