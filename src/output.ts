import type {
  BoardPlan,
  BoardProblem,
  BoardResult,
  CsvInput,
  JsonFormatOptions,
  ProjectResult,
  SheetPlan,
  SheetProblem,
  SheetResult,
} from './types.js';

const CSV_HEADER = [
  'Material',
  'Stock',
  'Stock count',
  'Owned',
  'Buy cost',
  'Part',
  'Length',
  'Width',
  'X',
  'Y',
  'Rotated',
] as const;

type CsvCell = string | number;

export interface CutRow {
  material: string; stock: string; stockCount: number; owned: number; buyCost: number;
  part: string; length: number | ''; width: number | ''; x: number | ''; y: number | ''; rotated: boolean | '';
}

function escapeCsvCell(value: CsvCell): string {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function appendBoardRows(
  rows: CsvCell[][],
  problem: BoardProblem,
  plans: BoardPlan[],
  materialLabel: string,
): void {
  const stockNames = new Map(problem.stock.map(stock => [stock.id, stock.name ?? stock.id]));
  const partNames = new Map(problem.parts.map(part => [part.id, part.name ?? part.id]));

  for (const plan of plans) {
    const stockLabel = stockNames.get(plan.stockId) ?? plan.stockId;
    for (const cut of plan.cuts) {
      const partLabel = partNames.get(cut.partId) ?? cut.partId;
      rows.push([
        materialLabel,
        stockLabel,
        plan.stockCount,
        plan.ownedUsed,
        plan.cost,
        partLabel,
        cut.length,
        '',
        '',
        '',
        '',
      ]);
    }
  }
}

function appendSheetRows(
  rows: CsvCell[][],
  problem: SheetProblem,
  plans: SheetPlan[],
  materialLabel: string,
): void {
  const stockNames = new Map(problem.stock.map(stock => [stock.id, stock.name ?? stock.id]));
  const partsById = new Map(problem.parts.map(part => [part.id, part]));

  for (const plan of plans) {
    const stockLabel = stockNames.get(plan.stockId) ?? plan.stockId;
    for (const placement of plan.placements) {
      const part = partsById.get(placement.partId);
      const partLabel = part?.name ?? placement.partId;
      rows.push([
        materialLabel,
        stockLabel,
        plan.stockCount,
        plan.ownedUsed,
        plan.cost,
        partLabel,
        part?.length ?? '',
        part?.width ?? '',
        placement.rect.x,
        placement.rect.y,
        placement.rotated ? 'yes' : 'no',
      ]);
    }
  }
}

export function cutRows(input: CsvInput): CutRow[] {
  const rows: CsvCell[][] = [];

  if (input.kind === 'board') {
    appendBoardRows(rows, input.problem, input.plans, input.materialName ?? '');
  } else if (input.kind === 'sheet') {
    appendSheetRows(rows, input.problem, input.plans, input.materialName ?? '');
  } else {
    const problemMaterials = new Map(input.problem.materials.map(material => [material.id, material]));
    for (const material of input.result.materials) {
      const source = problemMaterials.get(material.id);
      const materialLabel = material.name ?? material.id;
      if (material.kind === 'board') {
        const problem: BoardProblem = source?.kind === 'board'
          ? source.problem
          : { parts: [], stock: [], kerf: 0, trim: 0 };
        appendBoardRows(rows, problem, material.result.plans, materialLabel);
      } else {
        const problem: SheetProblem = source?.kind === 'sheet'
          ? source.problem
          : { parts: [], stock: [], kerf: 0, trim: 0 };
        appendSheetRows(rows, problem, material.result.plans, materialLabel);
      }
    }
  }

  return rows.map(([material, stock, stockCount, owned, buyCost, part, length, width, x, y, rotated]) => ({
    material: material as string, stock: stock as string, stockCount: stockCount as number,
    owned: owned as number, buyCost: buyCost as number, part: part as string,
    length: length as number | '', width: width as number | '', x: x as number | '', y: y as number | '',
    rotated: rotated === '' ? '' : rotated === 'yes',
  }));
}

export function formatCutCsv(input: CsvInput): string {
  const rows = cutRows(input).map(row => [row.material, row.stock, row.stockCount, row.owned, row.buyCost, row.part, row.length, row.width, row.x, row.y, row.rotated === '' ? '' : row.rotated ? 'yes' : 'no']);
  return [[...CSV_HEADER], ...rows].map(row => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function formatResultJson(
  result: BoardResult | SheetResult | ProjectResult,
  options?: JsonFormatOptions,
): string {
  const indent = options?.indent ?? 2;
  return indent === 0 ? JSON.stringify(result) : JSON.stringify(result, null, indent);
}
