# Roadmap

Planned work, in order. Nothing here is a promise or has a date.
Shipped changes are in [CHANGELOG.md](../CHANGELOG.md).

## 0.1.1: Better results and release pipeline
No API changes.
- Add a benchmark for cost and waste, then make one round of optimizer improvements against it
- Publish from a version tag, with provenance
- Run typecheck, build and tests on every push and pull request

## 0.2.0: Ready for wrappers
- Fix gaps found while PlankPlan Studio adopts the library
- Ship the test vectors and JSON Schemas for inputs in the package

Early work may ship as `0.2.0-beta.N`. The final 0.2.0 waits until PlankPlan Studio runs on the library.

## Later
- SVG cut diagrams (0.3.0 or 0.4.0): feasibility to be assessed first

## Not scheduled
- Grouping identical layouts
- Using sheet thickness when fitting parts
