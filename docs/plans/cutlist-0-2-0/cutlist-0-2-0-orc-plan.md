---
name: cutlist-0-2-0
type: orc-plan
status: APPROVED
source_brainstorm: none
planner: gpt-6.3-astra/low
implementer: none
dispatch: none
created: 2026-12-14
phases: 0/4
size: L
files: 14
plan_time: n/a
plan_usage: approx +17% session, +2% weekly
review: none
reviewer: n/a
review_rounds: 0
findings: 0
fixed: 0
dropped: 0
fix_cats: {}
fix_roots: {}
---
# Plan: cutlist-0-2-0

## Plan (approved)

### Scope and owner decisions

Aligned and in strategy. Ship discoverable problem schemas and a versioned replay corpus, then qualify one 0.2.0 candidate in Node 20 and Studio. Preserve integer measures, caller pricing, plain JSON and independent verification. All file access belongs to development tools or consumers. No application imports, new runtime dependencies, result schemas, rendering, goals, wrappers or speculative optimizer changes.

The owner confirmed the following scope for this [review](release-review.md) and [roadmap](../../ROADMAP.md). The owner approved this plan and its acceptance criteria. Implementation and release require separate authorization.

- **Release membership.** Carry completed item 24. Include only [item 25 P1](../cutlist-verification-and-selection/cutlist-verification-and-selection-orc-plan.md) (F3) as an explicit exception to the roadmap rule limiting fixes to reproduced Studio blockers. Its existing plan owns the fix, regression tests, code catalog and changelog entry. Keep item 25 P2 (F6) and items 26–29 separate. The four phases and 14 files below exclude the external prerequisite.
- **Public contract.** Publish JSON Schema 2020-12 at package subpaths `./schemas/board.schema.json`, `./schemas/sheet.schema.json` and `./schemas/project.schema.json`. Publish the versioned vector index at `./vectors/manifest.json` with relative paths, preserving the existing envelopes.
- **Studio evidence.** Qualify the same tarball in Node 20 and all four roadmap Studio scenarios. Full Studio adoption is outside the release criteria. Record the tested Studio revision during qualification. No Studio edits are included.

### Overview

| ID | Goal | Files | Steps | parallel_safe | Effort | Size |
|---|---|---:|---:|---|---|---|
| P1 | Define input schemas | 8 | 3 | no | heavy | L |
| P2 | Package and index assets | 6 | 3 | no | medium | L |
| P3 | Prove clean installation and replay | 3 | 3 | no | medium | M |
| P4 | Prepare and qualify the candidate | 5 | 3 | no | medium | M |

Size L · 4 phases · 14 files · 0 parallel_safe · longest chain P1 → P2 → P3 → P4 · risk high (public asset contract and external qualification)

### P1 · Define input schemas

depends_on: none · parallel_safe: no · effort: heavy (three related contracts, validator tooling and diagnostic parity)

Files: create schemas/{board,sheet,project}.schema.json and tests/schemas.test.ts. Modify package.json, package-lock.json, CHANGELOG.md and docs/ARCHITECTURE.md.

docs: Unreleased additions and architecture §2 schema ownership.

1. Compare src/types.ts with src/validate.ts. Give each schema a unique absolute identifier under one common base. Project material kind selects the matching nested problem by relative reference. Register all three locally with a dev-only 2020-12 validator such as Ajv. Disable coercion, default injection and remote loading.
2. Allow additional properties throughout. Encode required arrays, ids, enums, integer bounds, positive stock measures, optional diagnostic dimensions and fractional positive unitsPerInch. Cover board-foot prerequisites. Leave duplicate IDs, pool relationships and arithmetic safety to runtime.
3. Test accepted requests, omitted/zero dimensions, zero and 10,000 quantities, fractional scale and extra nested keys. Reject null dimensions, fractional measures, 10,001 quantities, malformed arrays and invalid kinds. For schema-valid duplicate IDs, missing pools and conflicting quantities assert actual optimizer diagnostics and failed verification.

Acceptance and ripple checks: compile all references offline and demonstrate both schema rejection and schema-valid runtime failures without mutating input. Run `npx vitest run tests/schemas.test.ts tests/pools-validation.test.ts tests/units.test.ts`.

### P2 · Package and index assets

depends_on: P1 and completed item 25 P1 only · parallel_safe: no · effort: medium

Files: create vectors/manifest.json. Modify tests/vectors.test.ts, package.json, README.md, CHANGELOG.md and docs/ARCHITECTURE.md.

docs: README discovery and replay example, Unreleased assets, architecture §2 vectors and §5 qualification wording.

1. Before indexing, verify item 25 P1 landed and run `npx vitest run tests/pools-verify.test.ts`. A duplicated material result must fail with `pool-total-mismatch` while the original passes. Preserve the shared changelog entry. Keep root exports and types intact, package schemas and vectors and expose the four exact subpaths above. Document import.meta.resolve and reads relative to the manifest URL. No runtime loader.
2. Record formatVersion 1, packageVersion and sorted entries with relative path and operation. Map board/sheet/project to optimizeBoards/optimizeSheets/optimizeProject with input alone. Map verify-board and verify-sheet to their plan verifiers with problem and plans, verify-project-pools to verifyProjectPools with problem and result. Preserve description, input and complete expected output. Pair expectations with the installed version.
3. Compare manifest coverage with directory enumeration for all four categories. Reject missing, repeated, escaping or unknown entries, kind mismatches and version drift. Retain existing equality and JSON round-trip checks. Never regenerate expected values just to pass.

Acceptance and ripple checks: `npx vitest run tests/vectors.test.ts tests/codes.test.ts` covers every current file once, including failure cases. Use negative cases for a removed entry and unsupported operation. Check actual asset names with `npm pack --dry-run` after building.

### P3 · Prove clean installation and replay

depends_on: P2 · parallel_safe: no · effort: medium

Files: create scripts/check-package.mjs. Modify .github/workflows/ci.yml and README.md.

docs: README Development instructions for producing and checking a tarball. No architecture or changelog change.

1. Build and pack on Node 22 in CI. Transfer that tarball into a Node 20 job while retaining both existing 22/24 checks. Provide the validator from isolated development tooling, never through the library. Keep the consumer outside the checkout.
2. Accept a tarball path, create a clean temporary ESM consumer, install the absolute tarball offline with lifecycle scripts disabled and import by package name from that consumer. Resolve only documented subpaths. Check package version, local reference closure, diagnostic and invalid examples from P1 and all six operations against complete expected JSON including failures.
3. Return nonzero on any discrepancy with asset name and operation. Test a temporary copy missing a referenced schema and another with altered expected output. Ensure neither can fall back to source files.

Acceptance and ripple checks: under Node 20 run `node scripts/check-package.mjs <absolute-tgz-path>` against the good archive and both negative controls. Only the original passes. Record runtime, digest and category counts.

### P4 · Prepare and qualify the candidate

depends_on: P3 · parallel_safe: no · effort: medium

Files: modify package.json, package-lock.json, vectors/manifest.json and CHANGELOG.md. Create docs/plans/cutlist-0-2-0/qualification.md.

docs: prepare 0.2.0 changelog notes including numeric rejection changes, any breaking behavior and only work actually landed. Keep publication status explicit.

1. On dev synchronize candidate versions without tagging. Review the diff since v0.1.1 against release notes. Run overall checks, then pack once to an external directory. Record source revision, package version, SHA-256, tool versions and file inventory.
2. Run P3 against that archive. Record Studio evidence below against exactly the same digest, marking absent evidence pending. For a failure isolate a minimal public JSON case and distinguish application wiring from a library defect. Route reproduced library blockers to an existing plan or a separately scoped regression fix. Repack and repeat both qualifications after changes.
3. Record pass, failure or pending for each gate. Before release compare the main build's unpacked files against the qualified package, including metadata and assets. Requalify differences. Keep dev → main PR and passing CI mandatory. Push, merge, tag and publication remain separate owner actions or require explicit authorization.

Acceptance and ripple checks: `npx vitest run tests/vectors.test.ts tests/output.test.ts` and P3 on the candidate. The evidence record identifies every missing result. Release readiness requires all gates passing. A completed record with pending evidence cannot authorize release.

### Overall checks

On Node 22+ run `npm install`, `npm run typecheck`, `npm run build`, `npm test`, `npx vitest run tests/benchmark.test.ts` and `npm pack --dry-run`. Inspect lockfile drift and package inventory. Use `npm pack --pack-destination <external-directory>` for qualification. Require clean results and unchanged benchmark expectations. README watch mode is interactive. UPDATE_BENCHMARK=1 rewrites evidence and is reserved for intentional baseline changes. Verify hosted CI separately.

### Manual checks (owner)

Install the recorded tarball in an isolated Studio checkout and verify its resolved version and digest. Record Studio revision, inputs, expected and actual values and evidence for each scenario.

1. Optimize priced boards and a grain-locked sheet. Compare placed quantities, costs and verification with direct package results.
2. Run mixed board and sheet materials with two materials sharing a limited same-kind pool. Confirm allocation order, no double spending and matching totals.
3. Remove a required dimension or exceed capacity. Confirm visible failed verification, retained diagnostics and no valid presentation of a partial plan.
4. Export the successful cut list and compare CSV identifiers, dimensions, quantities and escaping against the displayed cuts and package output.

### Risks and open checks

No scope decisions remain open. Item 25 P1 is pending. No build, tests, tarball, hosted CI, registry, Studio revision or scenario results were verified during planning. Validator selection is an implementation detail. The tag workflow rebuilds from source. A passing local candidate alone cannot prove published byte identity.

## Run log
### 1. Planned (2026-12-14)

Owner approved the four-phase plan. Planner gpt-6.3-astra/low, no scouts. Planning time unavailable. Approximate account usage rose from 29% to 46% session and 34% to 36% weekly, including concurrent work and review time. No implementation started.

<!-- run-log-end -->
