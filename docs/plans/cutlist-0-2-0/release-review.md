# Cutlist Core 0.2.0 readiness review

14 December 2026 · Static review of dev at f73ab2e. Clean before this review, ten commits ahead of the local origin/dev reference. No fetch or registry check. Queue item 30 is a candidate originating before several of these commits.

**Recommendation — hold the release.** The owner selected three JSON Schema 2020-12 subpaths and a versioned vector index, detailed in the [approved plan](cutlist-0-2-0-orc-plan.md). The six replay operations exist, but packaging, installed-consumer proof, the duplicate-result fix and Studio qualification remain pending.

## Evidence from this checkout

1. **Installation.** package.json and its lockfile still describe 0.1.1. The files list excludes vectors and there is no schema directory. Only the ESM root is exported. Adding files alone would leave package subpaths inaccessible through Node package resolution. Keep the root intact and test public asset resolution from outside the repository.
2. **Replay.** tests/vectors.test.ts reads 7 board, 10 sheet, 7 project and 8 verification-failure JSON files from disk against src/index.ts. Directory names select optimizers. Failure cases select verifiers by kind and pass either plans or a project result. Its final ternary treats any unmatched kind as project pools. An installed runner should reject unknown operations explicitly. Existing source tests cannot establish what npm ships.
3. **Schema fidelity.** src/validate.ts accepts zero or omitted board length and sheet width/length, quantities from 0 through 10,000 and positive fractional unitsPerInch. Stock dimensions and supplied board cross sections have stricter rules. tests/units.test.ts covers fractional conversion. A generic positive-integer schema would discard legitimate diagnostic and conversion cases. Project pool conflicts and unsafe computed totals still require runtime checks. See tests/pools-validation.test.ts and vectors/project/pool-stock-conflict.json.
4. **Candidate identity.** CI builds and runs tests on Node 22/24. The tag workflow checks main ancestry and version, dry-packs and publishes from a fresh build. Neither workflow proves Node 20 installation or Studio behavior. A fresh publish build could differ from a qualified tarball. Record candidate digest and compare packed contents before publishing. No difference has been observed or tested here.
5. **Scope drift.** Architecture §5 still mentions goal options and waiting for Studio adoption. The owner chose the [roadmap](../../ROADMAP.md) scenarios on the same tarball tested in Node 20. Neither full adoption nor new goals are release conditions. Align the architecture wording in release plan P2.

## Prior work and remaining risks

Read alongside the [calculation report](../cutlist-calc-review/cutlist-calc-review-report.md) and [triage](../cutlist-calc-review/cutlist-calc-review-triage.md). Queue status, plan frontmatter and local history agree. Prior reproductions are historical evidence. This review did not rerun them.

| Queue and plan | Current evidence and release implication |
|---|---|
| [24](../cutlist-numeric-integrity/cutlist-numeric-integrity-orc-plan.md) | COMPLETED, ed73249 and 8ccd9db. F1/F2/F7/F10 cover numeric safety, rounding and labels. src/exact.ts, unit tests and Unreleased notes are present. Carry these changes through compatibility review. |
| [25](../cutlist-verification-and-selection/cutlist-verification-and-selection-orc-plan.md) | APPROVED, pending. Only P1 (F3) belongs in 0.2.0, before release plan P2. First-match lookup in src/verify-pools.ts can miss duplicated external results. The owner included this fix as a roadmap exception without claiming Studio reproduces it. P2 (F6) stays separate. |
| [26](../cutlist-packing-efficiency/cutlist-packing-efficiency-orc-plan.md) | APPROVED, pending after 25. Board permutations still allocate before slicing for more than five stocks. Recursive sheet trees remain. F9 requires measurement before a conditional fix. F8/F5/F4 belong here. No fresh overflow or integration blocker established. |
| [27](../cutlist-project-scoring-tradeoff/cutlist-project-scoring-tradeoff-orc-plan.md) | APPROVED, pending. Existing project.noworse test covers fallback. The planned paired cost/waste evidence is separate from the seven current project vectors. |
| [28](../cutlist-paired-golden-vectors/cutlist-paired-golden-vectors-orc-plan.md) | APPROVED, pending separately. Its duplicate-result vector depends on 25 P1. The verifier regression required for this release belongs to 25 P1 and does not require 28. |
| [29](../cutlist-skip-exhausted-sheet-stock/cutlist-skip-exhausted-sheet-stock-orc-plan.md) | APPROVED, pending. src/sheet.ts still packs before availability filtering. Schedule after 26 to avoid overlapping edits. |

The remaining historical orc plans are marked COMPLETED. No separate 0.2.0 implementation plan appeared in the baseline. Items 26–29 retain their existing dependencies outside this release. No scope decisions remain open. Requalify any changed candidate.
