# Releasing

Manual steps required before the first publish of `@chefmooon/cutlist-core`:

1. **Confirm npm scope and 2FA:** verify ownership of the `@chefmooon` scope on npm and confirm 2FA is enabled on the publishing account.
2. **Create the GitHub remote and set `repository` in `package.json`:** create the GitHub repository, add it as `origin`, and add a matching `"repository": { "type": "git", "url": "git+https://github.com/<owner>/<repo>.git" }` entry to `package.json` (required for `npm publish --provenance` attestation).
3. **Configure publishing credentials:** add a granular `NPM_TOKEN` secret to the GitHub repository (or configure npm Trusted Publishing / OIDC for `.github/workflows/publish.yml`).
4. **Stamp, tag, and publish:** move `[Unreleased]` entries in `CHANGELOG.md` to the release version, update the status line in `README.md`, commit and push `main`, and push the matching `v<version>` tag (for example `v0.1.0`) to trigger `.github/workflows/publish.yml`.
