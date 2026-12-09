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

export function formatCutCsv(input: CsvInput): string {
  const rows: CsvCell[][] = [[...CSV_HEADER]];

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

  return rows.map(row => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function formatResultJson(
  result: BoardResult | SheetResult | ProjectResult,
  options?: JsonFormatOptions,
): string {
  const indent = options?.indent ?? 2;
  return indent === 0 ? JSON.stringify(result) : JSON.stringify(result, null, indent);
}
