# Contributing to TenantRain CE

Thanks for helping! Issues and pull requests are welcome.

## Ground rules

- **No tenant data, ever.** Don't commit or paste real tenant names, site URLs, IDs, user names or Message Center
  exports, including in issues, screenshots and test fixtures. Use the synthetic sample (`samples/`) and
  `contoso.sharepoint.com` in examples. CI scans every push for secrets.
- **Keep it simple to install.** TenantRain CE needs no SharePoint lists and no tenant-wide settings. Features that
  would need them belong in the full TenantRain suite.
- **The data contract is shared.** `evergreen.json` is described in [docs/data-contract.md](docs/data-contract.md) and
  implemented twice: in JavaScript (`tools/lib/evergreen-data.mjs`) and in PowerShell (`scripts/Publish-Evergreen.ps1`).
  Change both, and keep the golden test passing.

## Getting set up

| Part | Needs | Check it |
|---|---|---|
| Repo tooling, data contract | Node 22 | `npm test`, `npm run check` |
| Script | PowerShell 7.2+, Pester 5 | `Invoke-Pester ./scripts/tests` |
| SPFx solution | Node 22 | `cd spfx && npm ci && npm run build` |
| UI without a tenant | the above | `cd spfx && npm run harness`, then serve `temp/harness/` |

CI runs all of this, plus PSScriptAnalyzer and a secret scan. Any PSScriptAnalyzer finding fails the build: fix it, or
suppress it with a written justification.

## Pull requests

Keep them focused, describe how you tested, and fill in the template. Screenshots of UI changes help a lot. Take them
from the harness, so they show sample data only.
