# Contributing to cutlist-core

Contributions, bug reports, and suggestions are welcome. For a bug, describe what you expected, what happened, and a minimal input that reproduces it. For security issues, follow [SECURITY.md](SECURITY.md).

The library is pre-release and its code has not been added to this repository yet, so most useful contributions today are comments on the [vision](VISION.md), [strategy](STRATEGY.md) and [planned architecture](docs/ARCHITECTURE.md).

## Make a change

1. Discuss substantial changes in an issue first, especially changes to public types, optimization behavior or verification.
2. Check the change against [VISION.md](VISION.md): it should help a caller get a cheaper, correctly verified cut plan, keep the API plain and small, and keep the library free of its users' concerns.
3. Follow [AGENTS.md](AGENTS.md). Keep inputs and results plain JSON with integer measures, and add or update golden vectors when behavior changes.
4. Run the project's checks once they exist; they will be listed in the [README](README.md) Development section. Describe the change and its verification in your pull request.
5. Update relevant documentation and the unreleased section of [CHANGELOG.md](CHANGELOG.md). Name breaking changes there.

Use Conventional Commits for commit messages.
