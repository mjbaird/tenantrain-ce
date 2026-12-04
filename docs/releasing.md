# Releasing

A release is a GitHub Release with the built package attached, so nobody has to build SPFx to use TenantRain CE.

## What a release contains

| File | |
|---|---|
| `tenantrain-ce.sppkg` | The SPFx package: the Evergreen web part, the Copilot component and the Truffle agent |
| `Publish-Evergreen.ps1` | The install and sync script |
| `evergreen.sample.json` | Synthetic sample data |
| `SHA256SUMS.txt` | Checksums of the files above |

The latest package always downloads from
`https://github.com/mjbaird/tenantrain-ce/releases/latest/download/tenantrain-ce.sppkg`.

## Steps

1. **Raise the version everywhere** to the new `X.Y.Z`:
   - `spfx/config/package-solution.json`: `X.Y.Z.0`, in both the solution and the feature.
   - `spfx/copilot/manifest.json`: `X.Y.Z`. Teams refuses an agent version it already has, so this must go up every
     release.
   - `spfx/package.json`: `X.Y.Z`.
   - `scripts/Publish-Evergreen.ps1`: `Get-EvergreenVersion` returns `'X.Y.Z'`.

   `node tools/check-versions.mjs` confirms they all match; CI runs it on every push.
2. Merge to `main` through a pull request and wait for CI to pass.
3. On GitHub: **Releases → Draft a new release**.
   - **Choose a tag:** type `vX.Y.Z` and choose **Create new tag on publish**, target `main`.
   - **Title:** `vX.Y.Z`. Click **Generate release notes**, then edit them.
   - Click **Publish release**.
4. The **Release** workflow (Actions tab) builds from the tag and attaches the files in about five minutes. If the tag
   doesn't match the versions in the repo, the workflow fails and attaches nothing: delete the release and its tag,
   fix the versions, and start again.

## After a release

- Upload `tenantrain-ce.sppkg` to the tenant app catalog, replacing the old one, then **Sync to Teams** so the
  Truffle agent updates.
- People running the scheduled sync replace their copy of `Publish-Evergreen.ps1` (for Azure Automation, the
  runbook's content) and publish it.
