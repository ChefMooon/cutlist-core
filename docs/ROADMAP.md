# Roadmap

Planned work, in order. Nothing here is a promise or has a date.
Shipped changes are in [CHANGELOG.md](../CHANGELOG.md).

## 0.1.1: Better results and release pipeline
No API changes.
- Add a benchmark for cost and waste, then make one round of optimizer improvements against it
- Publish from a version tag, with provenance
- Run typecheck, build and tests on every push and pull request

## 0.2.0 — Ready for wrappers

- Ship JSON Schemas for BoardProblem, SheetProblem and ProjectProblem as package assets, with documented stable paths, a declared schema dialect and references that resolve offline from the installed package.
- Allow unknown fields and diagnostic inputs that runtime deliberately processes, including omitted or zero part dimensions. Document schema acceptance versus successful verification; runtime diagnostics remain authoritative for semantic rules such as duplicate IDs, invalid pool references and conflicting pool quantities.
- Ship board, sheet, project and verification-failure vectors as package assets with stable discovery paths and a versioned format describing operations, input envelopes and expected outputs. Outputs may change between library releases; pair the corpus with its package version.
- Fix only reproduced cutlist-core blockers found in Studio candidate qualification, with regression coverage and breaking contract changes called out in the changelog.

### Release criteria

- Install the candidate tarball in a clean Node 20 consumer, import the package entry point, discover the schemas and vectors and resolve schema references locally.
- Automated checks cover accepted, diagnostic and structurally invalid requests, runtime-only diagnostics and replay of packaged vectors against the installed build.
- The same candidate tarball passes representative Studio scenarios for board and sheet optimization, mixed-material projects with shared stock pools, failed-verification handling and display, and cut-list CSV export.
- Publish the full 0.2.0 release when checks pass.

### Outside this release

Result schemas, a CLI or MCP server, language ports, hosted services, SVG cut diagrams, identical-layout grouping, sheet-thickness-aware fitting and optimizer changes without a reproduced integration blocker.

## Later
- SVG cut diagrams (0.3.0 or 0.4.0): feasibility to be assessed first

## Not scheduled
- Grouping identical layouts
- Using sheet thickness when fitting parts
