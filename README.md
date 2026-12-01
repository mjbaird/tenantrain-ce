# Evergreen Community Edition

**Evergreen CE** is a free, open-source Microsoft 365 **Message Center** dashboard for
SharePoint and Microsoft 365 Copilot, by TenantRain.

> **Status:** early development. The script, web part and Copilot component are built and tested locally, but not
> yet in a live tenant. See the [plan](docs/plan.md).

## What's in the box

| Piece | What it does |
|---|---|
| [`scripts/Publish-Evergreen.ps1`](scripts/) | Creates the Evergreen site and library, then keeps `evergreen.json` current by editing it **in place** in SharePoint — no local files, so it runs happily on a schedule (Azure Automation, managed identity, etc.) |
| [SPFx web part](spfx/) | Full-page Message Center dashboard: filters, tabs, search, and a detail view for every message |
| [Copilot component](spfx/) | The same dashboard inside Microsoft 365 Copilot — a compact summary inline, the full experience when expanded |

## How it works

```
Microsoft Graph (Message Center)
        │   Publish-Evergreen.ps1 (scheduled)
        ▼   read → merge changes in memory → write back
/sites/TR-Evergreen-CE/Evergreen/evergreen.json
        │
        ├──► SPFx web part (SharePoint page)
        └──► Copilot component (Microsoft 365 Copilot)
```

No SharePoint lists and no tenant-wide settings are required. Your personal preferences
(theme, "new since last visit") are stored in your browser.

## What CE doesn't include

Evergreen CE is intentionally simple. Review tracking, service owners and assignments, Planner
integration, and assignee alerts are part of the full TenantRain suite.

## Before you deploy

Message Center is visible only to admin roles by default. Publishing it to a SharePoint site
makes it visible to whoever can read that site — decide that audience deliberately.

## Repo layout

```
docs/      plan, data contract and documentation
schema/    JSON Schema for evergreen.json
scripts/   Publish-Evergreen.ps1
spfx/      SPFx solution (web part + Copilot component)
samples/   synthetic sample data (never real tenant exports)
tools/     data-contract reference rules, sample builder, checker (Node, no dependencies)
```

## Data contract

`evergreen.json` is described in [docs/data-contract.md](docs/data-contract.md). Check any file with:

```bash
node tools/check-data.mjs path/to/evergreen.json
```

## Privacy

Evergreen CE sends nothing outside your tenant: no telemetry, no analytics, no external fonts or CDNs.

- The script reads Message Center through Microsoft Graph and writes one file to your SharePoint site.
- The web part and Copilot component read that file with the signed-in user's permissions.
- Preferences (theme, grouping, seen messages) stay in the user's browser.
- In Copilot, the messages on screen are shared with Copilot as conversation context.

## License

[MIT](LICENSE)
