---
name: cutlist-skip-exhausted-sheet-stock
type: orc-plan
status: COMPLETED
source_brainstorm: none
planner: gpt-6.3-astra/low
implementer: codex gpt-6.1-terra medium
dispatch: ctx_5c68e4ca8e65
created: 2026-12-14
phases: 2/2
size: S
files: 2
plan_time: pending
plan_usage: pending
review: clean
reviewer: antigravity/gemini-4-hydrogen
review_rounds: 1
findings: 0
fixed: 0
dropped: 0
fix_cats: {}
fix_roots: {}
---

# Plan: cutlist-skip-exhausted-sheet-stock

## Plan (approved)

### Scope and preconditions

Work Queue 29 · calculation review I3 ([report](../cutlist-calc-review/cutlist-calc-review-report.md), [triage](../cutlist-calc-review/cutlist-calc-review-triage.md)). Aligned, not in current strategy. Reduce redundant packing while retaining every observable result and independent verification. The 0.2.0 strategy prioritizes vectors, schemas and adoption blockers.

At dev 8ccd9db group 1 is complete and groups 2 and 3 are approved. Schedule after [group 3](../cutlist-packing-efficiency/cutlist-packing-efficiency-orc-plan.md), which follows group 2. Re-read the F9 measurement and conditional strip changes and P5 F4 changes to `runGreedy`. F4 adds horizontal-first packing in best cheapest mode only. This ordering avoids conflicting edits. The optimization itself needs no new API or item 28 fixtures.

### Overview

| ID | Goal | Files | Steps | parallel_safe | Effort | Size |
|---|---|---:|---:|---|---|---|
| P1 | Establish output and work baselines | 1 | 3 | no | low | S |
| P2 | Check availability before layout enumeration | 1 | 4 | no | medium | S |

Size S · 2 phases · 2 files · 0 parallel_safe · longest chain P1 → P2 · risk medium (warning and selection parity).

### Design decisions

Check eligibility afresh each round because purchases and owned use change after each selection. Compare deterministic call counts because runtime varies across machines.

### Phases

#### P1 · Capture exhaustion and fallback behavior

depends_on: group 3 settled · parallel_safe: no · effort: low · docs: none

Modify `tests/sheet.test.ts`. Keep the current missing-price, oversize, empty stock and capacity assertions intact.

1. Exercise cheapest and simplestCuts with identical 10×10 full-sheet parts, zero kerf and trim. Supply a priced zero-limit option with one owned, a price-3 option limited to one purchase, and an unlimited price-7 fallback. For four parts assert owned then 3, 7, 7, total 17, zero waste, clean verification. Cover missing and zero price with remaining owned stock. Confirm no purchase after ownership runs out.
2. Test a fitting priced zero-limit sheet with no owned quantity alongside a smaller unlimited sheet that cannot fit. Require capacity then invalid-plan, failed quantity verification, no oversize or no-stock. Compare to existing unpriced cases with and without zero limit. Capture full results including warning order, errors, placements and cut trees for before/after comparison. In P2 replay both the P1 commit and the working source in memory using separate bundles (read the baseline with git show). This avoids carrying process state between phases.
3. Profile the actual source with Node inspector precise coverage (callCount and detailed enabled, fresh session per case, no committed instrumentation). Use ten 10×10 parts, twenty distinct fitting priced sheets limited to zero at price 1 and one identical unlimited sheet at 7. Compare with the unlimited-only control. Count entry ranges for sheet `pack`, `packStrips`, `isValidPacked` and `verifySheetPlan`, identifying the sheet function by source location if bundled. For example, a bundle may rename sheet pack to pack2 because board packing also defines pack. Record both layout modes and legacy alone versus public best in the run log.

**Acceptance.** Tests pass before optimization. The stress case buys ten sheets for 70 and verifies cleanly. At 8ccd9db public cheapest measured 840 candidate validations and 842 verifier calls including two final checks. Each pass wastes 20 × 2 × 10 = 400 layouts. Rebaseline after F4 because best may attempt a third layout per stock and discard ties before verification.

**Checks and ripple tests.** `npx vitest run --maxWorkers=2 tests/sheet.test.ts tests/sheet.scoring.test.ts` and the count comparison above.

#### P2 · Skip only unavailable candidates

depends_on: P1 · parallel_safe: no · effort: medium · docs: none

Modify only `src/sheet.ts` in the candidate generation and selection portion of `runGreedy`.

1. For each stock each round read current used counts (default zero) and `priceOf`. Eligible means owned used below ownedQuantity (default zero) OR positive price with quantityLimit absent or bought below quantityLimit. Compare counters separately. A zero purchase limit still permits owned use.
2. Return an empty candidate list for ineligible stock before invoking any packer or candidate verifier. Preserve sorted stock order, owned-first marginal cost, F4 layout ordering and area guard, both comparators and usage updates. Select the first sorted eligible candidate, eliminating redundant late filters once parity is established.
3. Keep the complete stock list for validation, no-stock, oversize, remaining fit, missing-price and capacity checks. Preserve the no-selection break, candidate verification for eligible layouts and final verification against the original problem. Keep state local to each pass and respect project-supplied remaining pool limits.
4. Repeat P1 comparisons. Require exact output parity with the pre-change run and equal packing and candidate verification counts to the unlimited-only control for the stress case. Check a stock usable in round one disappears from work once depleted. Confirm the original version fails the count comparison. Avoid timing thresholds and global counters.

**Acceptance.** Exhausted stock causes zero layout attempts across all enabled paths. No fixture, benchmark, pool allocation, warning, verification or public type changes. Two final verifier calls remain for a normal public two-pass run.

**Checks and ripple tests.** `npx vitest run --maxWorkers=2 tests/sheet.test.ts tests/sheet.scoring.test.ts tests/pools-allocation.test.ts tests/project.noworse.test.ts tests/vectors.test.ts`. Include group 3 depth and layout regressions by their landed filenames.

### Risks and open questions

No open owner decision. Filtering the diagnostic list would incorrectly turn capacity into oversize or no-stock. Filtering only once would miss mid-run depletion. Compare against the same post-group-3 revision to isolate this change.

### Acceptance criteria (overall)

Exhausted options add no packing or candidate checks. All results match the pre-change source including failed verification, diagnostics and ordering. Leave scoring, pool accounting, layout algorithms and public exports unchanged.

### Checks (overall)

On Node 22 with dependencies installed, run commands serially. Run `npm run typecheck`, `npm run build`, `npm test -- --maxWorkers=2`, then `npm pack --dry-run`. Require clean compilation, all tests including benchmark comparisons passing and unchanged package scope. Leave benchmark baselines intact.

### Manual checks (owner)

None. Approval and implementation remain separate. No release, publishing or vault changes.

## Run log
### 2. Implementer started (2026-12-16)
Re-checked against dev 1b0ce06: group 3 (cutlist-packing-efficiency) completed, runGreedy at src/sheet.ts:133 matches the plan; no conflict. Requested implementer: codex gpt-6.1-terra medium; reviewer antigravity gemini-4-hydrogen. Pre-start usage: codex session 27%, weekly 48%. Run in two stages: P1 then P2, one commit each after review.
### 3. P1 implementer report and fix round (2026-12-16)
STATUS partial then fixed. FILES: tests/sheet.test.ts (4 new tests). CHECKS: focused vitest pass, typecheck pass, full suite 233 pass (agent report), git diff --check pass. Inspector counts (pack/packStrips/isValidPacked/verifySheetPlan, control to stress): legacy cheapest 10/10/20/21 to 210/210/420/421; legacy simplestCuts 0/10/10/11 to 0/210/210/211; best cheapest 30/20/50/52 to 630/420/1050/1052; best simplestCuts 0/20/20/22 to 0/420/420/422; stress cost 70, verified. Fix round: owned zero-limit fixture now priced 5 (plan step 1). Luna runtime model unverified (requested gpt-6-luna low).
cost: stage=implement harness=codex model=gpt-6.1-terra/medium time=n/a usage=n/a
### 4. P1 review and commit; P2 stopped (2026-12-16)
Hydrogen (antigravity gemini-4-hydrogen high, dispatch ctx_04bb5746b7cf) reviewed P1: clean. P1 committed as 39f4b81. P2 started (ctx_c22605daf8cc) but coordinator ordered a wind-down before its checks and parity replay ran; worker stopped, partial src/sheet.ts edit (3 insertions, 1 deletion) reverted. Resume at P2 from 39f4b81 with a fresh Codex dispatch. Codex usage at stop: session 56%, weekly 52%.
### 5. Resumed at P2 (2026-12-16)
Owner approval via Gina (item 474): Resume. Run status set back to IMPLEMENTING. Fresh Codex gpt-6.1-terra medium dispatch for P2 only from 39f4b81; reviewer antigravity gemini-4-hydrogen. Pre-start usage: codex session 0%, weekly 53%.
Implementer started: codex gpt-6.1-terra medium, dispatch ctx_5c68e4ca8e65 (P2 only).
### 6. P2 implementer report (2026-12-16)
STATUS done. PHASES: P2 luna_phase_2 (gpt-6-luna medium requested, runtime unverified). FILES: src/sheet.ts (+6/-4: eligibility gate before packing, selection takes first sorted candidate). CHECKS (agent report): 7-file focused vitest 112 pass, typecheck, build, full suite 233, npm pack --dry-run, diff check and EOL pass; in-memory baseline parity and counts pass both modes and layouts, original fails count comparison, depletion verified, best keeps two final checks. DEVIATIONS: transient counters only; no lint script. Coordinator read the diff: matches plan.
cost: stage=implement harness=codex model=gpt-6.1-terra/medium time=6m26s usage=+9% session, +1% weekly (Codex session 9%, weekly 54%)
### 7. P2 review and commit (2026-12-16)
Hydrogen (antigravity gemini-4-hydrogen high, dispatch ctx_8ba6c4151600) reviewed P2: clean, no findings; parity and counts verified by its own inspector replay vs 39f4b81. Coordinator re-ran typecheck, build, npm test (233 pass) and npm pack --dry-run (8 files): all pass. P2 committed as 756f03d (src/sheet.ts only). Codex at finish: session 9%, weekly 54%.
cost: stage=review harness=antigravity model=gemini-4-hydrogen/high usage=n/a
<!-- run-log-end -->
