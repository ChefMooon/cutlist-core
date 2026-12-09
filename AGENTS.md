# cutlist-core Agent Instructions

Before planning or implementing a change, read `VISION.md` (and `STRATEGY.md` if present) and check the change against its aligns and resist tests. If a change conflicts with them, stop and ask the owner. When this file changes, keep it consistent with `VISION.md`.

## Project boundaries
- Public inputs and results are plain JSON-serializable data: no classes, functions or Map values.
- Measures are integers in one unit chosen by the caller; do not introduce floating-point measures.
- Every optimizer result carries its independent verification result; never hide or skip a failed verification.
- No network access, storage, global state or price lookups. The caller supplies every number.
- Dependencies point from the application to the library. The library must not import from PlankPlan Studio or know about React, the DOM, 3D design types or persistence.
- Do not claim anything is implemented or published until it is. Mark planned items as planned.
- Never push, tag or publish to npm without the owner's explicit instruction.

## Validation
- No build or test commands exist yet. Once they do, they live in the README Development section; link it, do not copy.

## Documentation
- [VISION.md](VISION.md): what the library is and refuses; read before planning any change
- [STRATEGY.md](STRATEGY.md): what is wanted now; read after the vision to see if a change is in the current bets
- [README](README.md): status, install, rules, contributing
- [Architecture](docs/ARCHITECTURE.md): the planned shape; read before structural changes
- [Changelog](CHANGELOG.md): released changes; follow its format when adding an entry
