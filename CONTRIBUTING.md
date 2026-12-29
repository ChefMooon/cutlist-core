# Contributing to cutlist-core

Contributions, bug reports, and suggestions are welcome. For a bug, describe what you expected, what happened, and a minimal input that reproduces it. For security issues, follow [SECURITY.md](SECURITY.md).

The library is an early 0.x release. Bug reports, tested changes, and comments on the [vision](VISION.md), [strategy](STRATEGY.md) and [architecture](docs/ARCHITECTURE.md) are all useful.

## Make a change

Do daily work on `dev`. Release to `main` through a pull request from `dev`, and require CI to pass before merging.

1. Discuss substantial changes in an issue first, especially changes to public types, optimization behavior or verification.
2. Check the change against [VISION.md](VISION.md): it should help a caller get a cheaper, correctly verified cut plan, keep the API plain and small, and keep the library free of its users' concerns.
3. Follow [AGENTS.md](AGENTS.md). Keep inputs and results plain JSON with integer measures, and add or update golden vectors when behavior changes.
4. Run the checks listed in the [README](README.md#development) Development section. Describe the change and its verification in your pull request.
5. Update relevant documentation and the unreleased section of [CHANGELOG.md](CHANGELOG.md). Name breaking changes there.

Use Conventional Commits for commit messages.
