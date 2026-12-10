# cutlist-core Strategy

<!-- strategy: author-approved 2026-12-09 -->

Serves `VISION.md`. The vision decides what is allowed; this file decides what is wanted now.

## Current focus
Publish 0.1.0: the board and sheet optimizers and verifiers are extracted into this package; finish pre-release behaviour fixes and documentation, then publish the first 0.x version to npm.

## Bets
### Define narrow public types
Serves: "The library depends on nothing from its users".
Why now: the optimizer currently imports an application model that pulls in the 3D design schema and persistence code.
Done when: the library builds and passes its tests with no import from PlankPlan Studio.

### Move the tests and add golden vectors
Serves: "The core is plain data in, plain data out".
Why now: the moved tests prove the extraction kept behavior, and JSON vectors keep future ports and wrappers honest.
Done when: the existing optimizer tests pass in the library and a vector set covers board, sheet and verification-failure cases.

### Publish 0.1.0
Serves: "Small and honest".
Why now: publishing makes the library usable by PlankPlan Studio and by the later MCP server.
Done when: `npm pack --dry-run` lists only intended files, a first 0.x version is on npm with a README example and changelog, and provenance is used if practical.

## Not now
- SVG renderer: valuable for agents, but v0.2 at the earliest.
- MCP server: a separate project, held until this library is published.
- PlankPlan Studio adopting the library: a later bet on that project.
- Ports to other languages: the portability rules keep the door open; no port is planned.
- Hosted endpoint: deferred until its limits are understood.

## Change triggers
- The app cannot map its project data to the narrow types without loss: revisit the type design before publishing.
- Provenance publishing proves impractical: publish manually and record the limit.

## Current facts
- The optimizers, verifiers, golden vectors and tests are implemented and committed in this repository.
- The package has not been published to npm.
- A tag-triggered publish workflow exists; the first release is manual (see `docs/RELEASING.md`).
- The package name `@chefmooon/cutlist-core` returned 404 on the npm registry on 2026-12-09; npm account ownership of the scope is unconfirmed.
