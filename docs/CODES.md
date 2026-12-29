# Warning and verification codes

Use `code` for program logic and `message` for display. The public TypeScript types `PlanWarningCode` and `VerificationErrorCode` are importable from `@chefmooon/cutlist-core`. Codes and part IDs may be persisted by callers, so changing or removing one is a compatibility change.

## Reading results

- Read optimizer diagnostics in `warnings` and check `verification.valid` before using a plan. Standalone verifiers return `{ valid, errors }`. A returned plan can be incomplete or fail verification even when it contains cuts.
- When present, `partId` identifies the referenced part within its material. For `unexpected-part` it is the unknown ID from the plan. Project warnings and errors are aggregated, so use each material's nested result when you need to identify which material produced a diagnostic.
- Structural or field validation failures use `invalid-input`. There is no public standalone validation function or field-level code. Use the message to show the caller which input needs attention and rerun after correction.
- Project-level validation failures return no material plans. Pool input errors retain their specific codes in `verification.errors` and appear as `invalid-input` in `warnings`. If a material's board or sheet input fails validation, look for `invalid-input` in that material's result.
- `verifyProjectPools` checks the shared inventory limits and pool report. Use `optimizeProject(...).verification` for the combined material and pool verdict. Each material is verified with the pool quantities available at that point in the project, so checking its plans against unadjusted material stock can report `owned-stock-exceeded`.

## Wording rules

- Keep message wording neutral, concise, and specific to the library operation.
- Do not end messages with a trailing period.
- A verifier message that identifies a stock or part uses `Label: <subject>`, where the subject is `stock.name ?? stock.id` or `part.name ?? part.id`.
- Keep machine associations in `partId`; do not require callers to parse labels or messages.

## Partial plans

If a part with usable dimensions is left unplaced, expect a `part-quantity-mismatch` error and an `invalid-plan` warning. The optimizer also reports why it could not place the part when it can identify the cause. An empty stock list with usable parts produces `no-stock`. With stock available, `oversize` identifies a part that fits none of the options and `capacity` indicates that a part which could fit remains unplaced. Unpriced stock (missing price or price 0) can be used from owned inventory. `missing-price` can accompany `capacity` when unpriced stock could have fit a remaining part after its owned inventory ran out and its purchase limit is not 0.

Missing or zero part dimensions produce `missing-length` or `missing-width` for parts with positive requested quantity. The remaining usable parts are still planned. These warnings have corresponding verification errors. A board cut with an unverifiable stock cross-section produces an `unverified-fit` warning and a `cross-section-unverified` error. In these cases the specific warning already describes the failure.

## `PlanWarningCode` table

| Code | Emitted by | partId | Meaning | Caller action |
| --- | --- | --- | --- | --- |
| `invalid-input` | Board, sheet, and project optimizers | No | Input could not be used to produce a plan (including unrepresentable board-foot prices or unsafe sheet/part areas) | Correct the input and rerun. For projects, check `verification.errors` for details, including any specific pool code. |
| `no-stock` | Board and sheet optimizers | No | The stock list is empty and there are parts with usable dimensions to plan | Supply stock options for parts with usable dimensions. |
| `oversize` | Board and sheet optimizers | Yes | A part cannot fit any available stock; other parts are still planned | Choose stock with a larger usable size or revise the part dimensions or trim. |
| `missing-price` | Board and sheet optimizers | No | Parts are left unplaced and stock without a positive price, with no owned quantity remaining and no purchase limit of 0, could have fit one of them | Supply a positive price for suitable stock or add owned inventory. |
| `capacity` | Board and sheet optimizers | No | A geometrically fitting part remains unplaced after planning with the available stock | Review inventory, purchase limits, and pricing for stock that can fit the remaining parts. |
| `unverified-fit` | Board optimizer | Yes | Length fits, but stock cross-section dimensions are unavailable | Supply the stock width and thickness or choose stock with a known cross-section. |
| `missing-width` | Sheet optimizer | Yes | A part width is required for a fit check but is missing | Supply a positive sheet part width. |
| `missing-length` | Board and sheet optimizers | Yes | A part length is required for a fit check but is missing | Supply a positive part length. |
| `invalid-plan` | Board, sheet, and project optimizers | Maybe | Independent verification found an error in the generated plan or project pool report | Inspect `verification.errors` and resolve the underlying failure before using the plan. |

## `VerificationErrorCode` table

| Code | Emitted by | partId | Meaning | Caller action |
| --- | --- | --- | --- | --- |
| `invalid-input` | Board, sheet, and project pool verifiers, plus project input validation | No | Input or plan structure is invalid (including unrepresentable prices or unsafe areas in problem inputs), or project pool verification could not complete | Correct the problem or plan structure and rerun verification. |
| `unknown-stock` | Board and sheet verifiers | No | A plan refers to stock absent from the problem | Use the matching problem and stock ID, or regenerate. |
| `invalid-stock-count` | Board and sheet verifiers | No | A plan has a stock count other than 1 | Regenerate with one stock unit per plan. |
| `unexpected-part` | Board and sheet verifiers | Yes | A sheet cut-tree leaf or board cut references an unknown part | Use the matching problem and part IDs, or regenerate. |
| `cut-length-mismatch` | Board verifier | Yes | A cut length differs from the referenced part length | Regenerate with the requested cut length. |
| `cross-section-undersize` | Board verifier | Yes | Stock cross-section is too small for the part | Select stock with a cross-section that accommodates the part. |
| `cross-section-unverified` | Board verifier | Yes | Stock cross-section cannot be checked because dimensions are missing | Supply stock width and thickness and verify again. |
| `stock-length-exceeded` | Board verifier | No | Cuts, kerf, and trim exceed the stock length | Use longer stock or split the cuts across stock, allowing for kerf and trim. |
| `length-totals-mismatch` | Board verifier | No | Reported used or waste length does not match the cuts | Recompute board lengths from the cuts, trim, and kerf. |
| `offcut-mismatch` | Board and sheet verifiers | No | Reported offcuts do not match the verified remainder | Regenerate offcuts using the applicable minimum offcut rule. |
| `owned-count-invalid` | Board and sheet verifiers | No | Owned stock count per plan is neither 0 nor 1 | Record 0 or 1 owned units per plan. |
| `missing-price` | Board and sheet verifiers | No | Purchased stock has no usable or representable price | Supply a positive, representable price for purchased stock or use available owned stock. |
| `cost-mismatch` | Board and sheet verifiers | No | Reported cost does not match verified stock usage and price, or a plan or total cost exceeds the safe integer range | Recompute costs from purchased quantities and the applicable stock price within safe integer limits. |
| `part-quantity-mismatch` | Board and sheet verifiers | Yes | Planned quantity differs from requested quantity; diagnostic message names the part when `name` is set (`part.name ?? part.id`) | Compare planned and requested counts for this part and resolve missing or extra pieces. |
| `owned-stock-exceeded` | Board and sheet verifiers | No | Plan uses more owned stock than available | Reduce owned usage or correct the input inventory. |
| `stock-limit-exceeded` | Board and sheet verifiers | No | Plan exceeds a stock purchase limit | Reduce purchases or correct the purchase limit. |
| `cut-tree-region-mismatch` | Sheet verifier | No | A cut-tree node is invalid or a leaf differs from its assigned region | Regenerate the tree from the stock region and valid cuts. |
| `invalid-guillotine-cut` | Sheet verifier | No | A guillotine cut has invalid geometry or kerf | Regenerate cuts with valid offsets and the problem's kerf. |
| `invalid-placement-bounds` | Sheet verifier | Yes | Placement dimensions or position exceed valid bounds | Regenerate with the correct part size and orientation within the trimmed stock. |
| `grain-lock-violated` | Sheet verifier | Yes | A grain-locked part is rotated | Keep the part in its grain-locked orientation. |
| `placement-tree-mismatch` | Sheet verifier | Yes | A placement does not match a part leaf in the cut tree | Regenerate so each part leaf agrees with its placement. |
| `placement-count-mismatch` | Sheet verifier | No | Placement count differs from the part leaf count or placements remain unmatched | Resolve missing, extra, or unmatched placements. |
| `placements-overlap` | Sheet verifier | No | Two sheet placements overlap | Regenerate the sheet layout with disjoint placements. |
| `area-totals-mismatch` | Sheet verifier | No | Reported used or waste area does not match placements, or a sheet or area value is not a safe integer | Recompute used and waste area from the placements and stock within safe integer limits. |
| `missing-width` | Sheet verifier | Yes | A part width is required for verification but is missing | Supply a positive sheet part width and regenerate. |
| `missing-length` | Board and sheet verifiers | Yes | A part length is required for verification but is missing | Supply a positive part length and regenerate. |
| `duplicate-pool` | Project input validation and project pool verifier | No | A stock pool id duplicates an earlier pool id | Assign unique pool IDs and update references as needed. |
| `unknown-pool` | Project input validation and project pool verifier | No | A stock references a pool that is not defined | Define the referenced pool or correct the stock's `poolId`. |
| `pool-kind-mismatch` | Project input validation and project pool verifier | No | A stock pool kind differs from its material kind | Use a pool of the same kind as the material. |
| `pool-stock-conflict` | Project input validation and project pool verifier | No | A pooled stock also declares local counts or repeats a pool within one material | Put inventory and limits on the pool and reference it at most once per material. |
| `pool-owned-exceeded` | Project pool verifier | No | Combined plans use more owned stock than the pool provides | Reduce combined owned usage or correct the pool's inventory. |
| `pool-limit-exceeded` | Project pool verifier | No | Combined plans purchase more stock than the pool limit | Reduce combined purchases or correct the pool's limit. |
| `pool-total-mismatch` | Project pool verifier | No | Reported pool totals, breakdown, or ordering differ from the plans, or a material result is missing, unexpected, or duplicated | Regenerate the pool report from the material plans in input pool and material order. |

`partId` is marked “Maybe” where its presence depends on the underlying verification error; otherwise “Yes” and “No” describe whether the code is associated with a part by design.

## Other public helpers

`boardFootPrice` throws a `RangeError` for nonpositive or nonfinite dimensions or `unitsPerInch`, a price outside the nonnegative safe integer range, or when the exact rounded price exceeds the safe integer range. Positive prices return at least 1 per board. Validate those arguments before calling it. The exception carries no cutlist code.

Unit conversions and output helpers return their values directly. `cutRows` and `formatCutCsv` do not verify the supplied plans. `formatResultJson` serializes the diagnostics already present in the result.
