import type { Rect, SheetCutTree, SheetPart, SheetPlan, SheetProblem, SheetResult, SheetStock, VerificationResult } from './types.js';
import { compareIds, validateSheetProblem } from './validate.js';
import { verifySheetPlan } from './verify-sheet.js';

type Item = { part: SheetPart; index: number };
type Open = { rect: Rect; tree: SheetCutTree };
type Packed = { tree: SheetCutTree; placements: SheetPlan['placements']; offcuts: Rect[] };
const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const priceOf = (stock: SheetStock): number | undefined => stock.price !== undefined && stock.price > 0 ? stock.price : undefined;
export const cutCount = (t: SheetCutTree): number => {
  let count = 0;
  const stack = [t];
  while (stack.length) { const node = stack.pop()!; if (node.type === 'cut') { count++; stack.push(node.after, node.before); } }
  return count;
};

function computeSheetAreas(placements: SheetPlan['placements'], stock: SheetStock): { usedArea: number; wasteArea: number } | undefined {
  const usedAreaBig = placements.reduce((sum, p) => sum + BigInt(p.rect.width) * BigInt(p.rect.height), 0n);
  const stockAreaBig = BigInt(stock.width) * BigInt(stock.length);
  const wasteAreaBig = stockAreaBig - usedAreaBig;
  if (usedAreaBig > MAX_SAFE_BIGINT || stockAreaBig > MAX_SAFE_BIGINT || wasteAreaBig < 0n || wasteAreaBig > MAX_SAFE_BIGINT) {
    return undefined;
  }
  return { usedArea: Number(usedAreaBig), wasteArea: Number(wasteAreaBig) };
}
function replaceTree(root: SheetCutTree, target: SheetCutTree, replacement: SheetCutTree): SheetCutTree {
  if (root === target) return replacement;
  if (root.type !== 'cut') return root;
  return { ...root, before: replaceTree(root.before, target, replacement), after: replaceTree(root.after, target, replacement) };
}
function tryPlacement(open: Open, item: Item, kerf: number, rotationAllowed: boolean, horizontalFirst = false) {
  const p = item.part;
  const options = [{ width: p.width, height: p.length, rotated: false }, ...(p.grainLocked || !rotationAllowed ? [] : [{ width: p.length, height: p.width, rotated: true }])];
  for (const o of options) {
    const { x, y, width, height } = open.rect;
    if (o.width > width || o.height > height) continue;
    const rect = { x, y, width: o.width, height: o.height };
    const part: SheetCutTree = { type: 'part', partId: p.id, rect, rotated: o.rotated };
    const opens: Open[] = [];
    const rightWidth = width - o.width;
    const lowerHeight = height - o.height;
    let tree: SheetCutTree = part;
    if (horizontalFirst && rightWidth > 0) { const r = { x: x + o.width + kerf, y, width: Math.max(0, rightWidth - kerf), height: o.height }; const leaf: SheetCutTree = { type: 'offcut', rect: r }; tree = { type: 'cut', axis: 'x', at: o.width, kerf, before: tree, after: leaf }; if (r.width > 0) opens.push({ rect: r, tree: leaf }); }
    if (lowerHeight > 0) { const r = { x, y: y + o.height + kerf, width: horizontalFirst ? width : o.width, height: Math.max(0, lowerHeight - kerf) }; const leaf: SheetCutTree = { type: 'offcut', rect: r }; tree = { type: 'cut', axis: 'y', at: o.height, kerf, before: tree, after: leaf }; if (r.height > 0) opens.push({ rect: r, tree: leaf }); }
    if (!horizontalFirst && rightWidth > 0) { const r = { x: x + o.width + kerf, y, width: Math.max(0, rightWidth - kerf), height }; const leaf: SheetCutTree = { type: 'offcut', rect: r }; tree = { type: 'cut', axis: 'x', at: o.width, kerf, before: tree, after: leaf }; if (r.width > 0) opens.push({ rect: r, tree: leaf }); }
    return { tree, opens, rect, rotated: o.rotated };
  }
}
function pack(items: Item[], stock: SheetStock, kerf: number, trim: number, minShort: number, minLong: number, horizontalFirst = false): Packed | undefined {
  const width = stock.width - 2 * trim, height = stock.length - 2 * trim;
  if (width <= 0 || height <= 0) return;
  let tree: SheetCutTree = { type: 'offcut', rect: { x: trim, y: trim, width, height } };
  const opens: Open[] = [{ rect: tree.rect, tree }]; const placements: SheetPlan['placements'] = [];
  for (const item of items) {
    let choice: { index: number; result: NonNullable<ReturnType<typeof tryPlacement>> } | undefined;
    for (let i = 0; i < opens.length; i++) { const result = tryPlacement(opens[i]!, item, kerf, true, horizontalFirst); if (result) { choice = { index: i, result }; break; } }
    if (!choice) continue;
    const [open] = opens.splice(choice.index, 1); if (open!.tree === tree) tree = choice.result.tree; else tree = replaceTree(tree, open!.tree, choice.result.tree);
    opens.push(...choice.result.opens); placements.push({ partId: item.part.id, rect: choice.result.rect, rotated: choice.result.rotated });
  }
  if (!placements.length) return;
  return { tree, placements, offcuts: opens.map(o => o.rect).filter(r => r.width > 0 && r.height > 0 && Math.min(r.width, r.height) >= minShort && Math.max(r.width, r.height) >= minLong) };
}
function packStrips(items: Item[], stock: SheetStock, kerf: number, trim: number, minShort: number, minLong: number): Packed | undefined {
  const usableWidth = stock.width - 2 * trim, usableLength = stock.length - 2 * trim;
  if (usableWidth <= 0 || usableLength <= 0) return;
  type Strip = { width: number; usedLength: number; items: { item: Item; length: number; rotated: boolean }[] };
  const strips: Strip[] = [];
  const ordered = [...items].sort((a,b) => b.part.length*b.part.width-a.part.length*a.part.width || compareIds(a.part.id,b.part.id) || a.index-b.index);
  for (const item of ordered) {
    const p = item.part; const orientations = [{ stripWidth:p.width,length:p.length,rotated:false }, ...(p.grainLocked ? [] : [{stripWidth:p.length,length:p.width,rotated:true}])];
    const viable = orientations.filter(o => o.stripWidth<=usableWidth && o.length<=usableLength).map(o => ({...o, existing:strips.map((strip,index)=>({strip,index})).filter(x=>x.strip.width===o.stripWidth && x.strip.usedLength+kerf+o.length<=usableLength).sort((a,b)=>b.strip.usedLength-a.strip.usedLength)[0]})).sort((a,b)=>Number(!a.existing)-Number(!b.existing)||a.stripWidth-b.stripWidth||Number(a.rotated)-Number(b.rotated));
    const choice = viable.find(o=>o.existing || strips.reduce((s,x)=>s+x.width,0)+strips.length*kerf+o.stripWidth<=usableWidth); if(!choice) continue;
    const entry={item,length:choice.length,rotated:choice.rotated}; if(choice.existing){const s=strips[choice.existing.index]!;s.usedLength+=kerf+choice.length;s.items.push(entry);}else strips.push({width:choice.stripWidth,usedLength:choice.length,items:[entry]});
  }
  if(!strips.length)return;
  const placements:SheetPlan['placements']=[],offcuts:Rect[]=[];
  const buildStrip=(strip:Strip,x:number,y:number,width:number,height:number):SheetCutTree=>{
    const entries: { length:number; part:SheetCutTree }[]=[]; let cy=y, lastY=y, remaining=height;
    for (const c of strip.items) { lastY=cy; const rect={x,y:cy,width,height:c.length}; placements.push({partId:c.item.part.id,rect,rotated:c.rotated}); const part:SheetCutTree={type:'part',partId:c.item.part.id,rect,rotated:c.rotated}; entries.push({length:c.length,part}); const rest=remaining-c.length-kerf; if(remaining<=c.length){remaining=0;break;} if(rest<=0){remaining=rest;break;} cy+=c.length+kerf;remaining=rest; }
    let node:SheetCutTree;
    const last=entries[entries.length-1]!; const lastRemaining=height-(entries.slice(0,-1).reduce((sum,e)=>sum+e.length+kerf,0)); const tail=lastRemaining-last.length-kerf;
    if(lastRemaining<=last.length) node=last.part;
    else if(tail<=0) node={type:'cut',axis:'y',at:last.length,kerf,before:last.part,after:{type:'offcut',rect:{x,y:lastY+last.length+kerf,width,height:0}}};
    else { const rect={x,y:lastY+last.length+kerf,width,height:tail};offcuts.push(rect);node={type:'cut',axis:'y',at:last.length,kerf,before:last.part,after:{type:'offcut',rect}}; }
    for(let i=entries.length-2;i>=0;i--) node={type:'cut',axis:'y',at:entries[i]!.length,kerf,before:entries[i]!.part,after:node};
    return node;
  };
  const rips=(i:number,x:number,remaining:number):SheetCutTree=>{const entries:{width:number;tree:SheetCutTree;x:number}[]=[];let cx=x,resting=remaining;for(;i<strips.length;i++){const s=strips[i]!,stripX=cx,before=buildStrip(s,cx,trim,s.width,usableLength);entries.push({width:s.width,tree:before,x:stripX});const rest=resting-s.width-kerf;if(resting<=s.width){resting=0;break;}if(rest<=0){resting=rest;break;}cx+=s.width+kerf;resting=rest;}const last=entries[entries.length-1]!;const prior=entries.slice(0,-1).reduce((sum,e)=>sum+e.width+kerf,0);const lastRemaining=remaining-prior;const rest=lastRemaining-last.width-kerf;let node:SheetCutTree;if(lastRemaining<=last.width)node=last.tree;else if(rest<=0)node={type:'cut',axis:'x',at:last.width,kerf,before:last.tree,after:{type:'offcut',rect:{x:entries[entries.length-1]!.x+last.width+kerf,y:trim,width:0,height:usableLength}}};else{const rect={x:entries[entries.length-1]!.x+last.width+kerf,y:trim,width:rest,height:usableLength};offcuts.push(rect);node={type:'cut',axis:'x',at:last.width,kerf,before:last.tree,after:{type:'offcut',rect}};}for(let j=entries.length-2;j>=0;j--)node={type:'cut',axis:'x',at:entries[j]!.width,kerf,before:entries[j]!.tree,after:node};return node;};
  const tree=rips(0,trim,usableWidth);return{tree,placements,offcuts:offcuts.filter(r=>r.width>0&&r.height>0&&Math.min(r.width,r.height)>=minShort&&Math.max(r.width,r.height)>=minLong)};
}

function fitsSheet(part: SheetPart, stock: SheetStock, trim: number): boolean {
  const orientations = [[part.width, part.length], ...(part.grainLocked ? [] : [[part.length, part.width]])];
  return orientations.some(([w, h]) => w! <= stock.width - 2 * trim && h! <= stock.length - 2 * trim);
}

function isValidPacked(problem: SheetProblem, stock: SheetStock, packed: Packed, layout: SheetPlan['layout']): boolean {
  const counts = new Map<string, number>();
  for (const placement of packed.placements) counts.set(placement.partId, (counts.get(placement.partId) ?? 0) + 1);
  const parts = problem.parts.flatMap(part => {
    const quantity = counts.get(part.id) ?? 0;
    return quantity ? [{ ...part, quantity }] : [];
  });
  const candidateProblem = { ...problem, parts, stock: [{ ...stock, ownedQuantity: Math.max(stock.ownedQuantity ?? 0, 1) }] };
  const areas = computeSheetAreas(packed.placements, stock);
  if (!areas) return false;
  const candidate: SheetPlan = {
    stockId: stock.id, stockCount: 1, ownedUsed: 1, cost: 0, usedArea: areas.usedArea,
    wasteArea: areas.wasteArea, layout,
    placements: packed.placements, cutTree: packed.tree, offcuts: packed.offcuts,
  };
  const checked = verifySheetPlan(candidateProblem, [candidate]);
  return checked.valid;
}

type Candidate = { stock: SheetStock; packed: Packed; layout: SheetPlan['layout']; count: number; price: number | undefined; marginalCost: number };
type CandidateCompare = (a: Candidate, b: Candidate) => number;
const legacyCompare: CandidateCompare = (a,b) => a.marginalCost/a.count-b.marginalCost/b.count||cutCount(a.packed.tree)-cutCount(b.packed.tree)||(a.layout===b.layout?0:a.layout==='strips'?-1:1)||a.stock.length*a.stock.width-b.stock.length*b.stock.width;
const placedArea = (candidate: Candidate): bigint => candidate.packed.placements.reduce((sum, p) => sum + BigInt(p.rect.width) * BigInt(p.rect.height), 0n);
// Kept module-local to the public package surface, but exported for precise comparator tests.
export const areaCompare: CandidateCompare = (a,b) => {
  const aArea = placedArea(a), bArea = placedArea(b);
  const left = BigInt(a.marginalCost) * bArea, right = BigInt(b.marginalCost) * aArea;
  return (left < right ? -1 : left > right ? 1 : 0)
    || (aArea > bArea ? -1 : aArea < bArea ? 1 : 0)
    || cutCount(a.packed.tree)-cutCount(b.packed.tree)
    || (a.layout===b.layout?0:a.layout==='strips'?-1:1)
    || a.stock.length*a.stock.width-b.stock.length*b.stock.width
    || compareIds(a.stock.id,b.stock.id);
};

function runGreedy(problem: SheetProblem, compare: CandidateCompare, horizontal: boolean): SheetResult {
  const validation = validateSheetProblem(problem);
  if (validation.length) return { plans: [], warnings: validation.map(e=>({code:'invalid-input',message:e.message,...(e.partId?{partId:e.partId}:{})})), totalCost:0, verification:{valid:false,errors:validation} };
  const plans: SheetPlan[]=[];const warnings:SheetResult['warnings']=[];
  const consideredParts = problem.parts.filter(part => part.quantity > 0);
  const usableParts = consideredParts.filter(part => part.length >= 1 && part.width >= 1);
  for (const part of consideredParts) {
    if (part.length === undefined || part.length <= 0) warnings.push({ code: 'missing-length', message: `${part.name ?? part.id} is missing a usable length`, partId: part.id });
    if (part.width === undefined || part.width <= 0) warnings.push({ code: 'missing-width', message: `${part.name ?? part.id} is missing a usable width`, partId: part.id });
  }
  const items=usableParts.flatMap(part=>Array.from({length:part.quantity},(_,index)=>({part,index}))).sort((a,b)=>Math.max(b.part.length,b.part.width)-Math.max(a.part.length,a.part.width)||compareIds(a.part.id,b.part.id)||a.index-b.index);
  if(!items.length){
    const verification=verifySheetPlan(problem,plans);
    verification.errors.filter(e => e.code !== 'missing-width' && e.code !== 'missing-length').forEach(e=>warnings.push({code:'invalid-plan',message:e.message,...(e.partId?{partId:e.partId}:{})}));
    return{plans,warnings,totalCost:0,verification};
  }
  const stocks=[...problem.stock].sort((a,b)=>a.length*a.width-b.length*b.width||compareIds(a.id,b.id));
  let remaining=[...items];const used=new Map<string,{owned:number;bought:number}>();const min=problem.minOffcut??{shortSide:0,longSide:0};
  if(!stocks.length)warnings.push({code:'no-stock',message:'No sheet stock options are available'});
  else {
  for(const part of usableParts)if(!stocks.some(s=>fitsSheet(part,s,problem.trim)))warnings.push({code:'oversize',message:`${part.name??part.id} does not fit available sheet stock`,partId:part.id});
  while (remaining.length) {
    const candidates = stocks.flatMap(stock => {
      const u = used.get(stock.id) ?? { owned: 0, bought: 0 };
      const price = priceOf(stock);
      const eligible = u.owned < (stock.ownedQuantity ?? 0)
        || (price !== undefined && (stock.quantityLimit === undefined || u.bought < stock.quantityLimit));
      if (!eligible) return [];
      const marginalCost = u.owned < (stock.ownedQuantity ?? 0) ? 0 : price ?? Number.POSITIVE_INFINITY;
      const makeCandidate = (packed: Packed | undefined, layout: SheetPlan['layout']): Candidate | undefined => {
        if (!packed || !isValidPacked(problem, stock, packed, layout)) return undefined;
        return { stock, packed, layout, count: packed.placements.length, price, marginalCost };
      };
      const candidates: Candidate[] = [];
      if (problem.layout !== 'simplestCuts') {
        const vertical = makeCandidate(pack(remaining, stock, problem.kerf, problem.trim, min.shortSide, min.longSide), 'guillotine');
        if (vertical) candidates.push(vertical);
        if (horizontal) {
          const alternative = makeCandidate(pack(remaining, stock, problem.kerf, problem.trim, min.shortSide, min.longSide, true), 'guillotine');
          if (alternative && placedArea(alternative) > (vertical ? placedArea(vertical) : 0n)) candidates.push(alternative);
        }
      }
      const strips = makeCandidate(packStrips(remaining, stock, problem.kerf, problem.trim, min.shortSide, min.longSide), 'strips');
      if (strips) candidates.push(strips);
      return candidates;
    });
    candidates.sort(compare);
    const selected=candidates[0];
    if(!selected){if(remaining.some(i=>stocks.some(s=>fitsSheet(i.part,s,problem.trim)))){if(stocks.some(s=>priceOf(s)===undefined&&s.quantityLimit!==0&&(used.get(s.id)?.owned??0)>=(s.ownedQuantity??0)&&remaining.some(i=>fitsSheet(i.part,s,problem.trim))))warnings.push({code:'missing-price',message:'Sheet stock requires a positive price or remaining owned quantity'});warnings.push({code:'capacity',message:'Available owned and limited sheet quantities are insufficient'});}break;}
    const u=used.get(selected.stock.id)??{owned:0,bought:0};const ownedUsed=u.owned<(selected.stock.ownedQuantity??0)?1:0;if(ownedUsed)u.owned++;else u.bought++;used.set(selected.stock.id,u);
    const placedCounts=new Map<string,number>();for(const p of selected.packed.placements)placedCounts.set(p.partId,(placedCounts.get(p.partId)??0)+1);
    remaining=remaining.filter(i=>{const count=placedCounts.get(i.part.id)??0;if(!count)return true;placedCounts.set(i.part.id,count-1);return false;});
    const areas=computeSheetAreas(selected.packed.placements,selected.stock);if(!areas)throw new RangeError('Sheet area is not a safe integer');plans.push({stockId:selected.stock.id,stockCount:1,ownedUsed,cost:(selected.price??0)*(1-ownedUsed),usedArea:areas.usedArea,wasteArea:areas.wasteArea,layout:selected.layout,placements:selected.packed.placements,cutTree:selected.packed.tree,offcuts:selected.packed.offcuts});
  }
  }
  const totalCost=plans.reduce((s,p)=>s+p.cost,0);const verification:VerificationResult=verifySheetPlan(problem,plans);verification.errors.filter(e => e.code !== 'missing-width' && e.code !== 'missing-length').forEach(e=>warnings.push({code:'invalid-plan',message:e.message,...(e.partId?{partId:e.partId}:{})}));return{plans,warnings,totalCost,verification};
}

// 'vertical' omits the horizontal-first candidate; it is exported through this function for regression tests only.
export function optimizeSheetsMode(problem: SheetProblem, mode: 'legacy' | 'vertical' | 'best'): SheetResult {
  const legacy = runGreedy(problem, legacyCompare, false);
  if (mode === 'legacy') return legacy;
  const placed = (result: SheetResult) => result.plans.reduce((sum, plan) => sum + plan.placements.length, 0);
  const waste = (result: SheetResult): bigint => result.plans.reduce((sum, plan) => sum + BigInt(plan.wasteArea), 0n);
  const better = (current: SheetResult, candidate: SheetResult): SheetResult => {
    const oldPlaced = placed(current), newPlaced = placed(candidate);
    return newPlaced >= oldPlaced && candidate.totalCost <= current.totalCost
      && (newPlaced > oldPlaced || candidate.totalCost < current.totalCost || waste(candidate) < waste(current)) ? candidate : current;
  };
  // The horizontal-first choice is made sheet by sheet, so it can lose overall to the vertical-only run.
  const vertical = better(legacy, runGreedy(problem, areaCompare, false));
  return mode === 'vertical' ? vertical : better(vertical, runGreedy(problem, areaCompare, true));
}

export function optimizeSheets(problem: SheetProblem): SheetResult {
  return optimizeSheetsMode(problem, 'best');
}
