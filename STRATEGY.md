# cutlist-core Strategy

<!-- strategy: author-approved 2026-12-10 -->

Serves `VISION.md`. The vision decides what is allowed; this file decides what is wanted now.
Version order is in [docs/ROADMAP.md](docs/ROADMAP.md).

## Current focus
Version 0.3.0: prepare the library for wrappers with packaged schemas and vectors, and address reproduced Studio qualification blockers.

## Bets
### Ship schemas and vectors
Serves: "The core is plain data in, plain data out".
Done when: schemas and versioned vectors are discoverable in the installed package, with offline schema references and automated checks described in the roadmap.

### Support PlankPlan Studio's adoption
Serves: "The library depends on nothing from its users".
Done when: the candidate package passes the representative Studio scenarios in the roadmap, with reproduced library blockers fixed and covered by regression tests.

## Not now
- SVG renderer: assess feasibility for 0.4.0 or later.
- MCP server and CLI: separate projects that use the library.
- Ports to other languages and a hosted endpoint: no plans.

## Change triggers
- Adoption finds a gap that blocks PlankPlan Studio: fix it before more optimizer work.

## Current facts
- Version 0.1.0 was published to npm by hand.
- Version 0.1.1 was published to npm from tag `v0.1.1` with provenance using npm Trusted Publishing.
- A CI workflow runs typecheck, build, and tests on pushes and pull requests with Node 22 and 24.
- The published package does not include the test vectors.
