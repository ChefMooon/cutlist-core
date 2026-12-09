# Vision

<!-- vision: author-approved 2026-12-09 -->

`cutlist-core` (published as `@chefmooon/cutlist-core`) exists so that any JavaScript program can turn a list of parts and stock into the cheapest way to cut it, and trust the answer.
It serves developers who need cutlist math without a user interface, starting with PlankPlan Studio.
It owns exactly one thing: optimizing board and sheet cutlists and independently verifying every plan.

## A plan is only returned with its verification
Every optimizer result carries the result of an independent verifier, which is part of the public API.
A plan that fails verification is reported as failed and is never presented as valid.

## The caller owns every number
The library reads prices, stock and quantities from its input and never looks anything up.
It has no network access, no storage and no global state.

## The core is plain data in, plain data out
Public inputs and results are JSON-serializable: no classes, functions or Map values.
Measures are integers in one unit chosen by the caller, so results do not depend on floating-point behavior.
A shared set of golden test vectors (JSON input with expected output) defines correct behavior, so a port to another language, or a wrapper such as an MCP server, can be checked against the same files.

## The library depends on nothing from its users
Dependencies point from the application to the library, never the reverse.
The library has no knowledge of React, the DOM, 3D design types or persistence.

## Small and honest
The public API stays small, and every export is a promise.
Versions start at 0.x and follow semantic versioning; breaking changes are named in the changelog.

## Scope
It is not a user interface, a store, a price tracker, a CAD tool or a hosted service.
Out of scope for v0.1: an SVG renderer, a command line, a hosted endpoint, and ports to other languages.
A change aligns when it helps a caller get a cheaper, correctly verified cut plan, keeps the API plain and small, and keeps the library free of its users' concerns.
A change should be resisted when it adds a dependency on an application, performs I/O, prefills or looks up prices, hides a failed verification, or grows into a product.
