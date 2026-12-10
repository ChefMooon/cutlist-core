# Warning and verification codes

Warning and verification codes are stable machine-readable values. Applications should branch on `code`, not parse `message`. A `partId` is present when an emitted warning or error is tied to a specific part; it is the part's stable input `id`, independent of its display name. Codes and part IDs may be persisted by callers, so changing or removing one is a compatibility change.

Codes and `partId` describe machine-readable identity; messages are for people. `partId`, when present, is always the stable input part `id`, never the display name.

## Wording rules

- Keep message wording neutral, concise, and specific to the library operation.
- Do not end messages with a trailing period.
- A verifier message that identifies a stock or part uses `Label: <subject>`, where the subject is `stock.name ?? stock.id` or `part.name ?? part.id`.
- Keep machine associations in `partId`; do not require callers to parse labels or messages.

## Partial plans

Plans may be partial. Unplaced parts appear as `part-quantity-mismatch` verification errors and matching `invalid-plan` warnings. Unpriced stock (missing price or price 0) is never bought. Both optimizers report `capacity` only when a part that fits some stock is left unplaced, so parts that fit no stock are reported as `oversize` alone. With an empty stock list, both optimizers report `no-stock` without per-part `oversize`; independent verification still fails for unplaced parts and adds `invalid-plan` warnings.

For pooled material plans, use the `optimizeProject` result and `verifyProjectPools` for verification. `optimizeProject` verifies each material against a copy whose stock has the pool's remaining owned quantity and purchase limit; checking that plan alone against the original material can report `owned-stock-exceeded`.

## `PlanWarningCode` table

| Code | Emitted by | partId | Meaning |
| --- | --- | --- | --- |
| `invalid-input` | Board, sheet, and project optimizers | No | Input could not be used to produce a plan |
| `no-stock` | Board and sheet optimizers | No | No stock is available for the requested parts |
| `oversize` | Board and sheet optimizers | Yes | A part cannot fit any available stock; other parts are still planned |
| `missing-price` | Board and sheet optimizers | No | Parts are left unplaced and stock without a positive price, with no owned quantity remaining and no purchase limit of 0, could have fit one of them |
| `capacity` | Board and sheet optimizers | No | A part that fits the stock is left unplaced because owned and limited stock quantities ran out |
| `unverified-fit` | Board optimizer | Yes | Length fits, but stock cross-section dimensions are unavailable |
| `missing-width` | Sheet optimizer | Yes | A part width is required for a fit check but is missing |
| `missing-length` | Board and sheet optimizers | Yes | A part length is required for a fit check but is missing |
| `invalid-plan` | Board, sheet, and project optimizers | Maybe | Independent verification found an error in the generated plan or project pool report |

## `VerificationErrorCode` table

| Code | Emitted by | partId | Meaning |
| --- | --- | --- | --- |
| `invalid-input` | Board and sheet verifiers | No | Input or plan structure is invalid |
| `unknown-stock` | Board and sheet verifiers | No | A plan refers to stock absent from the problem |
| `invalid-stock-count` | Board and sheet verifiers | No | A plan has a stock count other than 1 |
| `unexpected-part` | Board and sheet verifiers | Yes | A sheet cut-tree leaf or board cut references an unknown part |
| `cut-length-mismatch` | Board verifier | Yes | A cut length differs from the referenced part length |
| `cross-section-undersize` | Board verifier | Yes | Stock cross-section is too small for the part |
| `cross-section-unverified` | Board verifier | Yes | Stock cross-section cannot be checked because dimensions are missing |
| `stock-length-exceeded` | Board verifier | No | Cuts and trim exceed the stock length |
| `length-totals-mismatch` | Board verifier | No | Reported used or waste length does not match the cuts |
| `offcut-mismatch` | Board and sheet verifiers | No | Reported offcuts do not match the verified remainder |
| `owned-count-invalid` | Board and sheet verifiers | No | Owned stock usage is not a valid count |
| `missing-price` | Board and sheet verifiers | No | Purchased stock has no usable price |
| `cost-mismatch` | Board and sheet verifiers | No | Reported cost does not match verified stock usage and price |
| `part-quantity-mismatch` | Board and sheet verifiers | Yes | Planned quantity differs from requested quantity |
| `owned-stock-exceeded` | Board and sheet verifiers | No | Plan uses more owned stock than available |
| `stock-limit-exceeded` | Board and sheet verifiers | No | Plan exceeds a stock purchase limit |
| `cut-tree-region-mismatch` | Sheet verifier | No | A cut-tree leaf does not match its assigned region |
| `invalid-guillotine-cut` | Sheet verifier | No | A guillotine cut has invalid geometry or kerf |
| `invalid-placement-bounds` | Sheet verifier | Yes | Placement dimensions or position exceed valid bounds |
| `grain-lock-violated` | Sheet verifier | Yes | A grain-locked part is rotated |
| `placement-tree-mismatch` | Sheet verifier | Yes | A placement does not match a part leaf in the cut tree |
| `placement-count-mismatch` | Sheet verifier | No | Placement count does not match cut-tree parts |
| `placements-overlap` | Sheet verifier | No | Two sheet placements overlap |
| `area-totals-mismatch` | Sheet verifier | No | Reported used or waste area does not match placements |
| `missing-width` | Sheet verifier | Yes | A part width is required for verification but is missing |
| `missing-length` | Board and sheet verifiers | Yes | A part length is required for verification but is missing |
| `duplicate-pool` | Project verifier | No | A stock pool id duplicates an earlier pool id |
| `unknown-pool` | Project verifier | No | A stock references a pool that is not defined |
| `pool-kind-mismatch` | Project verifier | No | A stock pool kind differs from its material kind |
| `pool-stock-conflict` | Project verifier | No | A pooled stock also declares local counts or repeats a pool within one material |
| `pool-owned-exceeded` | Project pool verifier | No | Combined plans use more owned stock than the pool provides |
| `pool-limit-exceeded` | Project pool verifier | No | Combined plans purchase more stock than the pool limit |
| `pool-total-mismatch` | Project pool verifier | No | Reported pool totals, breakdown, or ordering differ from the plans |

`partId` is marked “Maybe” where its presence depends on the underlying verification error; otherwise “Yes” and “No” describe whether the code is associated with a part by design.
