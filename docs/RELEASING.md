# Releasing

## First release

1. Confirm ownership of the `@chefmooon` npm scope and enable 2FA on the publishing account.
2. Move the release entries in `CHANGELOG.md` out of Unreleased, update the status in `README.md`, and commit and push `main` to GitHub.
3. Run `npm login`, then publish the first version by hand with `npm publish --access public`, completing the 2FA prompt.
4. Do not push a tag for that version afterward: the publish workflow would attempt to publish the same version again.

## Subsequent releases

1. Before the second release, configure a trusted publisher in the package settings on npmjs.com. Select GitHub Actions and enter organization or user `ChefMooon`, repository `cutlist-core`, and workflow filename `publish.yml`; leave the environment empty. Enable the `npm publish` action, which is off by default.
2. A new trusted publisher configuration expires if it does not publish successfully within two days. If it expires, delete and recreate it before publishing.
3. Update the version, changelog, and release status as appropriate, commit and push `main`, then push the matching `v<version>` tag. The workflow checks, packs, and publishes the package with automatic provenance.
4. After the first successful workflow publish, set the package's publishing access to **Require two-factor authentication and disallow tokens**.

See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) for configuration details.
