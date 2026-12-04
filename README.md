# TenantRain Community Edition

**TenantRain CE** is a set of free, open-source Microsoft 365 admin dashboards for SharePoint and
Microsoft 365 Copilot. They all live on one SharePoint site (`/sites/TenantRainCE`) and ship as one SPFx
package and one Copilot agent.

| Dashboard | Status |
|---|---|
| **Evergreen**: Microsoft 365 Message Center (`SitePages/evergreen.aspx`) | Available (this README) |
| **Pulse**: Microsoft 365 service health | Planned |
| Home page | Planned |

<img src="docs/images/truffle.png" alt="Truffle, the TenantRain hound" width="160" align="right">

In Microsoft 365 Copilot they all come together in **Truffle**, TenantRain's Microsoft 365 hound: *"Truffle digs up what's changing,
and what's broken, in Microsoft 365."*

The rest of this README covers **Evergreen**.

> **Status:** v0.2.7, in use on a live tenant. See the [roadmap](docs/roadmap.md) for what's next.

## Screenshots

All screenshots use the synthetic sample data.

| | |
|---|---|
| ![Evergreen web part](docs/images/evergreen-web-part.png) | ![Message detail](docs/images/evergreen-detail.png) |
| **Web part:** grouped by service, filters on the left, act-by dates on the right | **Detail:** the full message, sanitized, with a link to the admin center |
| ![Share menu](docs/images/evergreen-share.png) | ![Dark theme](docs/images/evergreen-dark.png) |
| **Share:** copy link, copy summary for Teams, Admin Center link, email | **Themes:** eight looks, remembered per browser |
| ![Copilot inline card](docs/images/copilot-inline.png) | ![Copilot full screen](docs/images/copilot-fullscreen.png) |
| **Copilot:** "Anything urgent or retiring?" as a summary card | **Copilot, expanded:** the full dashboard, plus *Ask Copilot about this* |

## What's in the box

| Piece | What it does |
|---|---|
| [`scripts/Publish-Evergreen.ps1`](scripts/) | Creates the TenantRain CE site and the Evergreen page, then keeps `evergreen.json` current by editing it **in place** in SharePoint — no local files, so it runs happily on a schedule (Azure Automation, managed identity, etc.) |
| [SPFx web part](spfx/) | Full-page Message Center dashboard: filters, tabs, search, sharing, and a detail view for every message. In `tenantrain-ce.sppkg` |
| [Copilot component](spfx/) | The same dashboard inside Microsoft 365 Copilot, through **Truffle**, the TenantRain agent that digs up what's changing (and, with Pulse, what's wrong) — a compact summary inline, the full experience when expanded |

## How it works

```
Microsoft Graph (Message Center)
        │   Publish-Evergreen.ps1 (scheduled)
        ▼   read → merge changes in memory → write back
/sites/TenantRainCE/TenantRainData/evergreen.json
        │
        ├──► SPFx web part (SharePoint page)
        └──► Copilot component (Microsoft 365 Copilot)
```

No SharePoint lists and no tenant-wide settings are required. Your personal preferences
(theme, "new since last visit") are stored in your browser.

## Get started

1. Download `tenantrain-ce.sppkg` and `Publish-Evergreen.ps1` from the
   [latest release](https://github.com/mjbaird/tenantrain-ce/releases/latest).
2. Upload the package to your tenant app catalog, enable it, and choose **Sync to Teams** so Truffle appears in
   Copilot.
3. Run `Publish-Evergreen.ps1 -Install` to create the site, page and data file, then schedule the sync. Both are in
   [docs/publish-evergreen.md](docs/publish-evergreen.md).

To build the package yourself, see [spfx/README.md](spfx/README.md). Release steps are in
[docs/releasing.md](docs/releasing.md).

## What CE doesn't include

TenantRain CE is intentionally simple. Review tracking, service owners and assignments, Planner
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

TenantRain CE sends nothing outside your tenant: no telemetry, no analytics, no external fonts or CDNs.

- The script reads Message Center through Microsoft Graph and writes one file to your SharePoint site.
- The web part and Copilot component read that file with the signed-in user's permissions.
- Preferences (theme, grouping, seen messages) stay in the user's browser.
- In Copilot, the messages on screen are shared with Copilot as conversation context.

## License

[MIT](LICENSE)
