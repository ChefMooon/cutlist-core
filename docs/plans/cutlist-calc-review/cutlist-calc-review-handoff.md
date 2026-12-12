# Triage handoff: cutlist-core calculation review

Date: 2026-12-12 · Source report: docs/plans/cutlist-calc-review/cutlist-calc-review-report.md (commit 97ad164) · Current commit: 97ad164 · Triage record: docs/plans/cutlist-calc-review/cutlist-calc-review-triage.md

## Summary
Astra reviewed the cutlist calculation. The owner chose to plan all ten findings in three groups and to send the three improvement ideas to the backlog. No implementation is planned today; plans only.
Findings: 10 act · 0 investigate · 0 deferred findings · 0 rejected. Ideas: 3 deferred to the Work Queue.

## Plan groups (in order)
| # | Group | Scope file | Findings | Size | Depends on | Next command |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | cutlist-numeric-integrity | docs/plans/cutlist-numeric-integrity/cutlist-numeric-integrity-orc-brainstorm.md | F1, F2, F7, F10 | L | none | /orc-plan <path> |
| 2 | cutlist-verification-and-selection | docs/plans/cutlist-verification-and-selection/cutlist-verification-and-selection-orc-brainstorm.md | F3, F6 | M | group 1 implemented first | /orc-plan <path> |
| 3 | cutlist-packing-efficiency | docs/plans/cutlist-packing-efficiency/cutlist-packing-efficiency-orc-brainstorm.md | F9 (first phase), F4, F5, F8 | L | groups 1 and 2 implemented first | /orc-plan <path> |

## Not actioned
- Deferred: I1 project scoring tradeoff vector; I2 paired golden vectors (price tie, duplicate pool result, limited inventory); I3 skip exhausted sheet stock before packing (about 40 layouts per round).
- Rejected: none.
- Investigation pending: none (F9 became a measurement phase).

## Open checks
- F9 verdict was unresolved: the stack threshold is not measured. Phase 1 of group 3 settles it.
- Sizes are estimates by the coordinator; the report gave none.
