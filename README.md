# cutlist-core

`cutlist-core` optimizes board and sheet cutlists and independently verifies every plan. It is a pure TypeScript library with no user interface, built for any JavaScript program that needs cutlist math. See [VISION.md](VISION.md) for the full picture.

> **AI disclosure:** This software was built with AI assistance under human design and review. Found a problem? Please report it.

**Status: pre-release.** The package is not published to npm and the code is not yet extracted into this repository. Nothing described under Install or Usage is available yet.

## Install

Planned, not yet available:

```sh
npm install @chefmooon/cutlist-core
```

## Usage

There is no public API yet. The planned shape is described in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Design rules

- **Plain JSON:** public inputs and results are JSON-serializable, with no classes, functions or Map values.
- **Integer units:** measures are integers in one unit chosen by the caller, so results do not depend on floating-point behavior.
- **Golden vectors:** shared JSON test vectors (input with expected output) define correct behavior, so a port or wrapper can be checked against the same files.

## Development

There is no build or test tooling in this repository yet. This section will list the core commands once the library is extracted.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and follow [AGENTS.md](AGENTS.md). Check changes against the [vision](VISION.md) and [strategy](STRATEGY.md), and update the relevant documentation.

## Documentation

- [Vision](VISION.md): what the library is and refuses.
- [Strategy](STRATEGY.md): what is wanted now.
- [Architecture](docs/ARCHITECTURE.md): the planned shape.
- [Changelog](CHANGELOG.md): what shipped.
- [Contributing](CONTRIBUTING.md) and [security](SECURITY.md).

## License

Licensed under the [MIT License](LICENSE).
