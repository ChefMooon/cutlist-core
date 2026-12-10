---
name: cutlist-core roadmap after 0.1.0
type: brainstorm
status: DRAFT
ready_for_planning: yes
created: 2026-12-10
plans: []
---
# Brainstorm Scope: cutlist-core roadmap after 0.1.0

## Goal
- **Intended outcome:** an agreed order for the releases after 0.1.0.
- **Affected users:** developers using the library, starting with PlankPlan Studio, and authors of wrappers such as an MCP server or CLI.
- **Why it matters:** the current strategy bets are done apart from proving provenance publishing, so nothing yet says what comes next.
- **Fit with the project:** aligned; partly in the current strategy. Provenance publishing is the current focus. PlankPlan Studio adoption and the SVG renderer are listed under "Not now" (note only). Better results serves "a cheaper, correctly verified cut plan"; shipped vectors serve "plain data in, plain data out".

## In Scope

### 1. 0.1.1: better results and release pipeline, no API change
- **Better results:** add a benchmark set that records cost and waste, then make one bounded round of heuristic improvements against it. Name changed golden vector outputs in the changelog. Not yet ready for planning (see Authorization and Handoff).
- Configure npm Trusted Publishing just before tagging, following `docs/RELEASING.md` (a manual step on npmjs.com; a new configuration expires after two days without a successful publish).
- Publish through the tag workflow, confirm provenance, then disallow token publishing.
- Add CI that runs typecheck, build and tests on pushes and pull requests.
- Fix the outdated publishing status in `docs/ARCHITECTURE.md`.
- Refresh `STRATEGY.md` to match this roadmap, including that PlankPlan Studio adoption is under way.

### 2. 0.2.0: PlankPlan Studio adoption and wrapper readiness
- **Adoption (under way now):** PlankPlan Studio replaces its own cutlist logic with the library. That work lives in that project; the library fixes the gaps it shows (type mapping, result fields, diagnostics, performance), each with a test or vector.
- **Wrapper readiness:** include `vectors/` in the npm package and publish JSON Schemas for inputs, checked against the vectors so they cannot silently drift.

Work that is ready early can ship as `0.2.0-beta.N` prereleases under a separate npm tag. Breaking changes are allowed between betas and named in the changelog. `0.2.0` is released only once PlankPlan Studio runs on the library.

### 3. 0.3.0 or 0.4.0: SVG cut-diagram renderer
- First assess feasibility, including whether it belongs in this package or a separate one. No commitment to build it yet.

### Unscheduled, needs a real request
- Grouping identical layouts (`stockCount` is always 1 in 0.x).
- Using sheet `thickness` for fitting (informational today).

## Out of Scope
- MCP server and CLI inside this repository; they are separate projects that use the library.
- JSON Schemas for results.
- Ports to other languages, a hosted endpoint, price lookup, any I/O or application dependency.

## Repository Context
- Confirmed: `package.json` `files` does not include `vectors/`, and `exports` exposes only the root entry.
- Confirmed: `vectors/` covers board, sheet, project and verification-failure cases.
- From an earlier draft, not rechecked: npm lists `0.1.0`; the only workflow publishes on `v*` tags; `CHANGELOG.md` has one unreleased entry.
- Unknown: whether the publish workflow handles prerelease tags; what gaps the PlankPlan Studio integration will show (its code was not inspected).

## Acceptance Criteria
- 0.1.1 is on npm, published by the workflow with provenance, and token publishing is disallowed.
- CI runs on pushes and pull requests, and no project document says the package is unpublished.
- Before 0.1.1 is tagged, the benchmark shows an improvement in cost or waste, and every plan still passes verification.
- 0.1.1 changes no API, and the changelog names any changed golden vector outputs.
- The installed package contains the vectors and input schemas, and tests show the schemas accept the valid vector inputs.
- PlankPlan Studio runs on the library before `0.2.0` is tagged.

## Assumptions and Decisions
- **Settled:** 0.1.1 carries better results (benchmark and one improvement round) and the release pipeline, with no API change; changed golden vector outputs are named in the changelog; PlankPlan Studio adoption is happening now; input schemas only; early work ships as betas; adoption gates 0.2.0; the SVG renderer is looked at for 0.3.0 or 0.4.0.
- **Leaning (suggested, not separately confirmed):** no benchmark case may get more expensive.
- **Open, blocks planning the benchmark part of 0.1.1:** the optimization setup, including how large the improvement round is. The owner wants a separate brainstorm on it.
- **Open, not blocking:** whether the SVG renderer belongs in this package.
- **Open, not blocking:** adoption now overlaps the heuristic changes in 0.1.1, so results Studio sees may change mid-integration. Suggested handling: Studio stays pinned to 0.1.0 until it is ready to take 0.1.1.

## Authorization and Handoff
- No implementation, push, tag or publish is authorized by this brainstorm.
- Ready for planning: yes for the release pipeline part of 0.1.1 and for wrapper readiness in 0.2.0. 0.1.1 is not yet ready for planning on the benchmark part: it waits for a separate brainstorm on the optimization setup. Adoption fixes are planned as the integration reports them.

## Ledger
- **Settled:** release order (0.1.1, 0.2.0, then SVG assessment); better results in 0.1.1 with no API change; changed golden vector outputs named in the changelog; adoption under way and gating 0.2.0; input schemas only; betas for early work.
- **Leaning:** no benchmark case gets more expensive.
- **Open (blocks planning the benchmark part of 0.1.1):** optimization setup and size of the improvement round, to be settled in a separate brainstorm.
- **Open (not blocking):** SVG renderer packaging; timing of output changes relative to the ongoing integration.
- **Parked:** grouping identical layouts; thickness-aware fitting.
- **Assumptions:** the publish workflow can be made to handle prereleases.
