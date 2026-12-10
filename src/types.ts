export type CrossSection = { width: number; thickness: number };
export type PriceBasis = 'piece' | 'board-foot';

export type BoardPart = {
  id: string;
  name?: string;
  length: number;
  quantity: number;
  crossSection?: CrossSection;
};

export type BoardStock = {
  id: string;
  name?: string;
  length: number;
  width?: number;
  thickness?: number;
  /** Price in the caller's integer currency unit. Missing or 0 means this stock cannot be bought; only `ownedQuantity` is used. `priceBasis` decides whether it is per piece or per board foot. */
  price?: number;
  priceBasis?: PriceBasis;
  ownedQuantity?: number;
  quantityLimit?: number;
  poolId?: string;
};

export type BoardProblem = {
  parts: BoardPart[];
  stock: BoardStock[];
  kerf: number;
  /** Length reserved once per board. */
  trim: number;
  minOffcut?: number;
  unitsPerInch?: number;
};

export type BoardCut = { partId: string; length: number };

export type BoardPlan = {
  stockId: string;
  /** Always 1 in 0.x: each plan describes one board. Verifiers reject other values. */
  stockCount: number;
  ownedUsed: number;
  cost: number;
  usedLength: number;
  wasteLength: number;
  offcuts: number[];
  cuts: BoardCut[];
};

export const PLAN_WARNING_CODES = [
  'invalid-input',
  'no-stock',
  'oversize',
  'missing-price',
  'capacity',
  'unverified-fit',
  'missing-width',
  'missing-length',
  'invalid-plan',
] as const;
export type PlanWarningCode = (typeof PLAN_WARNING_CODES)[number];

export type PlanWarning = { code: PlanWarningCode; message: string; partId?: string };

export const VERIFICATION_ERROR_CODES = [
  'invalid-input',
  'unknown-stock',
  'invalid-stock-count',
  'unexpected-part',
  'cut-length-mismatch',
  'cross-section-undersize',
  'cross-section-unverified',
  'stock-length-exceeded',
  'length-totals-mismatch',
  'offcut-mismatch',
  'owned-count-invalid',
  'missing-price',
  'cost-mismatch',
  'part-quantity-mismatch',
  'owned-stock-exceeded',
  'stock-limit-exceeded',
  'cut-tree-region-mismatch',
  'invalid-guillotine-cut',
  'invalid-placement-bounds',
  'grain-lock-violated',
  'placement-tree-mismatch',
  'placement-count-mismatch',
  'placements-overlap',
  'area-totals-mismatch',
  'missing-width',
  'missing-length',
  'duplicate-pool',
  'unknown-pool',
  'pool-kind-mismatch',
  'pool-stock-conflict',
  'pool-owned-exceeded',
  'pool-limit-exceeded',
  'pool-total-mismatch',
] as const;
export type VerificationErrorCode = (typeof VERIFICATION_ERROR_CODES)[number];

export type VerificationError = { code: VerificationErrorCode; message: string; partId?: string };
export type VerificationResult = { valid: boolean; errors: VerificationError[] };

export type BoardResult = {
  /** Plans for the parts that could be placed. May be partial; check `verification.valid`. */
  plans: BoardPlan[];
  warnings: PlanWarning[];
  totalCost: number;
  verification: VerificationResult;
};

export type SheetLayoutPreference = 'cheapest' | 'simplestCuts';
export type SheetMinOffcut = { shortSide: number; longSide: number };

export type SheetPart = {
  id: string;
  name?: string;
  length: number;
  width: number;
  quantity: number;
  grainLocked?: boolean;
};

export type SheetStock = {
  id: string;
  name?: string;
  length: number;
  width: number;
  /** Informational only; not used for fitting. */
  thickness?: number;
  /** Price in the caller's integer currency unit. Missing or 0 means this stock cannot be bought; only `ownedQuantity` is used. */
  price?: number;
  ownedQuantity?: number;
  quantityLimit?: number;
  poolId?: string;
};

export type SheetProblem = {
  parts: SheetPart[];
  stock: SheetStock[];
  kerf: number;
  /** Margin removed from each of the four edges of every sheet. */
  trim: number;
  minOffcut?: SheetMinOffcut;
  layout?: SheetLayoutPreference;
};

export type Rect = { x: number; y: number; width: number; height: number };
export type SheetCutTree =
  | { type: 'part'; partId: string; rect: Rect; rotated: boolean }
  | { type: 'offcut'; rect: Rect }
  | { type: 'cut'; axis: 'x' | 'y'; at: number; kerf: number; before: SheetCutTree; after: SheetCutTree };
export type SheetPlacement = { partId: string; rect: Rect; rotated: boolean };

export type SheetPlan = {
  stockId: string;
  /** Always 1 in 0.x: each plan describes one sheet. Verifiers reject other values. */
  stockCount: number;
  ownedUsed: number;
  cost: number;
  usedArea: number;
  wasteArea: number;
  layout: 'guillotine' | 'strips';
  placements: SheetPlacement[];
  cutTree: SheetCutTree;
  offcuts: Rect[];
};

export type SheetResult = {
  /** Plans for the parts that could be placed. May be partial; check `verification.valid`. */
  plans: SheetPlan[];
  warnings: PlanWarning[];
  totalCost: number;
  verification: VerificationResult;
};

export type ProjectBoardMaterial = { id: string; name?: string; kind: 'board'; problem: BoardProblem };
export type ProjectSheetMaterial = { id: string; name?: string; kind: 'sheet'; problem: SheetProblem };
export type ProjectMaterial = ProjectBoardMaterial | ProjectSheetMaterial;
export type ProjectStockPool = { id: string; kind: 'board' | 'sheet'; ownedQuantity?: number; quantityLimit?: number };
export type ProjectProblem = { materials: ProjectMaterial[]; stockPools?: ProjectStockPool[] };
export type ProjectPoolMaterialUse = { materialId: string; ownedUsed: number; purchased: number };
export type ProjectPoolResult = { id: string; kind: 'board' | 'sheet'; ownedUsed: number; purchased: number; materials: ProjectPoolMaterialUse[] };
export type ProjectBoardMaterialResult = { id: string; name?: string; kind: 'board'; result: BoardResult };
export type ProjectSheetMaterialResult = { id: string; name?: string; kind: 'sheet'; result: SheetResult };
export type ProjectMaterialResult = ProjectBoardMaterialResult | ProjectSheetMaterialResult;
export type ProjectResult = {
  materials: ProjectMaterialResult[];
  pools?: ProjectPoolResult[];
  totalCost: number;
  warnings: PlanWarning[];
  verification: VerificationResult;
};

export type CsvInput =
  | { kind: 'board'; problem: BoardProblem; plans: BoardPlan[]; materialName?: string }
  | { kind: 'sheet'; problem: SheetProblem; plans: SheetPlan[]; materialName?: string }
  | { kind: 'project'; problem: ProjectProblem; result: ProjectResult };
export type JsonFormatOptions = { indent?: number };
