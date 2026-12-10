# Releasing

## First release

Version 0.1.0 was published manually. Do not push a tag for that version: the workflow would attempt to publish it again.

## Subsequent releases

1. Just before the next release, configure a trusted publisher in the package settings on npmjs.com. Select GitHub Actions and enter organization or user `ChefMooon`, repository `cutlist-core`, and workflow filename `publish.yml`; leave the environment empty. Enable the `npm publish` action, which is off by default.
2. A new trusted publisher configuration expires if it does not publish successfully within two days. If it expires, delete and recreate it before publishing.
3. Update the version, changelog, and release status as appropriate, commit and push `main`, then push the matching `v<version>` tag. The workflow checks, packs, and publishes the package with automatic provenance.
4. Check the registry for the actual version. If it is waiting as a staged release, review and approve it on npmjs.com under **Staged Packages** with 2FA; do not publish again. Alternatively, use `npm stage list` and `npm stage approve <stage-id>` (npm 11.15.0 or later and Node 22.14.0 or later). See [npm staged publishing](https://docs.npmjs.com/staged-publishing/).
5. After the first successful workflow publish, set the package's publishing access to **Require two-factor authentication and disallow tokens**.

See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) for configuration details.
