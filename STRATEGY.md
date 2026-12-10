# cutlist-core Strategy

<!-- strategy: author-approved 2026-12-10 -->

Serves `VISION.md`. The vision decides what is allowed; this file decides what is wanted now.
Version order is in [docs/ROADMAP.md](docs/ROADMAP.md).

## Current focus
Version 0.1.1: get better cut plans, prove it with a benchmark, and release through the tag workflow.

## Bets
### Measure, then improve the optimizers
Serves: "A plan is only returned with its verification".
Why now: board optimization is a heuristic search, and nothing yet measures how good its cost and waste are.
Done when: a benchmark records cost and waste, one round of improvements beats the baseline, and every plan still passes verification.

### Prove the release pipeline
Serves: "Small and honest".
Why now: 0.1.0 was published by hand and the publish workflow has never run.
Done when: 0.1.1 is on npm from a version tag with provenance, and checks run on every push and pull request.

### Support PlankPlan Studio's adoption
Serves: "The library depends on nothing from its users".
Why now: the app is moving onto the published package, which will show gaps in the API.
Done when: PlankPlan Studio runs on the library, with no dependency from the library back to the app.

## Not now
- Test vectors and input schemas in the package: planned for 0.2.0.
- SVG renderer: assess feasibility for 0.3.0 or 0.4.0.
- MCP server and CLI: separate projects that use the library.
- Ports to other languages and a hosted endpoint: no plans.

## Change triggers
- Adoption finds a gap that blocks PlankPlan Studio: fix it before more optimizer work.
- The improvement round shows no meaningful gain: ship the benchmark and release anyway.
- Provenance publishing proves impractical: publish manually and record the limit.

## Current facts
- Version 0.1.0 is published to npm and was released by hand.
- The tag-triggered publish workflow has never run.
- A CI workflow runs typecheck, build, and tests on pushes and pull requests with Node 22 and 24.
- The published package does not include the test vectors.
