# Releasing

## Trusted publishing

The npm trusted publisher uses GitHub Actions with organization or user `ChefMooon`, repository `cutlist-core`, and workflow filename `publish.yml`; the environment is empty and the `npm publish` action is enabled.

A new trusted publisher configuration expires if it does not publish successfully within two days. If it expires, delete and recreate it before publishing.

Set the package's publishing access to **Require two-factor authentication and disallow tokens**.

The publish workflow refuses tags whose commits are not contained in `main`.

## Release process

Obtain the owner's go-ahead for every push and merge.

1. Prepare the version, dated changelog entry and release documentation on `dev`.
2. Open a pull request from `dev` into `main` and wait for CI to pass.
3. With the owner's go-ahead, merge using a merge commit (no squash).
4. With the owner's go-ahead, push the `v<version>` tag on that merge commit on `main`. The workflow checks, packs, and publishes the package with automatic provenance.
5. Check the registry for the actual version. If it is waiting as a staged release, review and approve it on npmjs.com under **Staged Packages** with 2FA; do not publish again. Alternatively, use `npm stage list` and `npm stage approve <stage-id>` (npm 11.15.0 or later and Node 22.14.0 or later). See [npm staged publishing](https://docs.npmjs.com/staged-publishing/).
6. Fast-forward `dev` to `main` and, with the owner's go-ahead, push `dev`.

See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) for configuration details.
