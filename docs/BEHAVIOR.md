# Behavior

## Design rules

- **Plain JSON:** public inputs and results are JSON-serializable, with no classes, functions or Map values.
- **Integer units:** measures are integers in one unit chosen by the caller, so results do not depend on floating-point behavior.
- **Golden vectors:** shared JSON test vectors (input with expected output) define correct behavior, so a port or wrapper can be checked against the same files.
- **Bounded, non-throwing validation:** optimizers and verifiers validate inputs and return `invalid-input` errors instead of throwing, with a per-part `quantity` cap of `10,000`.
- **Stable diagnostics:** optimizers and verifiers emit documented warning and verification error codes ([codes](CODES.md)); callers should branch on `code` rather than message text. Parts missing a usable width or length receive per-part `missing-width` / `missing-length` diagnostics while remaining parts are optimized, and verification reports `valid: false`.
- **Explicit shared stock:** projects may define optional `stockPools` and opt material stock into a pool with `poolId`; matching stock ids alone do not share inventory. Pooled stock entries must not declare their own `ownedQuantity` or `quantityLimit`, and a material may reference each pool at most once. `poolId` is a project-only field: standalone board and sheet optimizers validate it as a non-empty string, then ignore it when planning.
- **Order-based pool allocation:** pooled owned stock and purchase limits are consumed in project material array order. `ProjectResult.pools` reports usage, and `verifyProjectPools` independently checks that report and the aggregate pool limits; its diagnostics are listed in [codes](CODES.md). Check pooled material plans through the `optimizeProject` result and `verifyProjectPools`: each material is verified against a copy with the pool's remaining owned and limit counts, so checking it alone against the original material can report `owned-stock-exceeded`.

## Behavior notes

- **Partial plans:** both optimizers return plans for what fits, with `oversize` warnings for parts that fit no stock and `capacity` (and `missing-price` when applicable) warnings when parts that do fit are left over because stock ran out; `verification.valid` is false whenever a requested part is not placed, so check it before using a result.
  - Board planning tries cheaper stock sizes and merges compatible boards, then ranks candidates by unplaced parts, cost, unknown cross-section fits, waste, and plan count.
  - Sheet planning ranks one-sheet trials by marginal cost per placed area, with deterministic tie-breaks. It plans once with and once without the horizontal-first layout and keeps the better of those runs and the original algorithm.
  - Board redistribution of leftover pieces has a fixed limit on split attempts per optimizer call, so results stay deterministic and do not depend on machine speed.
  - For each material, an improved result is kept when it places at least as many parts and costs no more, with either placed count or cost strictly better; when both tie, board plans must not increase unknown fits and must reduce unknown fits or waste, while sheet plans must reduce waste. Cheaper or higher-placement results may have more waste.
  - Projects use a separate rule: aggregate unplaced count, cost, board waste, and sheet waste must all be no worse, with at least one strictly better. Unknown cross-section fits rank after unplaced count and cost and ahead of waste: when unplaced count and cost tie, the plan with fewer unknown fits is kept, whatever its waste. This remains a heuristic, not a guaranteed optimum.
- **Price:** missing or 0 means the stock cannot be bought; only owned quantity is used. A positive board-foot price rounds half-up to an integer per board and is at least 1.
- **Trim:** board `trim` is reserved once per board; sheet `trim` is taken from each of the four edges.
- Sheet `thickness` is informational and not used for fitting.
- `stockCount` is always 1 in 0.x; verifiers reject other values.
