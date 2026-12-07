# TenantRain CE roadmap

TenantRain Community Edition is a set of free Microsoft 365 admin dashboards that live on one SharePoint site
(`/sites/TenantRainCE`), ship as one SPFx package, and come together in Microsoft 365 Copilot as **Truffle**.

Ideas and requests are welcome: open an issue.

## Now: Evergreen (Message Center)

Released as v0.2.7.

| Piece | |
|---|---|
| [`Publish-Evergreen.ps1`](publish-evergreen.md) | Installs the site and page, and keeps `TenantRainData/evergreen.json` current by editing it in place. Runs interactively or on a schedule (managed identity or certificate), with access to that one file only |
| Evergreen web part | Full-page Message Center dashboard: services, categories, search, sort, detail panel, sharing, light and dark themes, "new since your last visit" |
| Evergreen Copilot component | The same dashboard inside Microsoft 365 Copilot, as a summary card or full screen, with *Ask Copilot about this* |
| Truffle | The declarative agent that ties it together |
| [Data contract](data-contract.md) | `evergreen.json`, schemaVersion 1, with a JSON Schema and a synthetic sample |

Evergreen needs **no SharePoint lists**. Per-person settings (theme, last visit) stay in the browser.

## Next

- **Pulse:** Microsoft 365 service health (incidents and advisories) as a second dashboard and page on the same site,
  with Truffle answering "what's broken?" as well as "what's changing?".
- **A home page** for `/sites/TenantRainCE` linking the dashboards.
- **Standalone HTML dashboards:** generate a complete, self-contained HTML Message Center dashboard from a single
  read-only Microsoft Graph call. **No app registration required** to create a Message Center dashboard. The
  SharePoint and Copilot integration still needs single-file-scoped edit permissions, as it does today. The full
  tenantRain suite already does this for every dashboard; Pulse would follow.
- **Community samples:** submit the web part and Copilot component to the PnP SPFx samples, and the script to the PnP
  script samples.

## Later, maybe

- A news panel (Microsoft 365 blogs and roadmap feeds); it needs no lists, so it fits CE.
- Charts for the Message Center data.
- Splitting `evergreen.json` into an index plus lazily loaded message bodies, if large tenants find the Copilot card
  slow.

## Design decisions

These shape everything above, so changes to them need a good reason.

### Convention, not configuration

No tenant-wide settings and no per-tenant changes to the `.sppkg`.

- The data file lives at a fixed **server-relative** path, `/sites/TenantRainCE/TenantRainData/evergreen.json`, and the
  dashboard page at `/sites/TenantRainCE/SitePages/evergreen.aspx`. `-Install` creates the site, which is what makes
  the convention reliable.
- The tenant's address is worked out at runtime, so the package never contains a tenant name.
- Lookup order in the web part and the Copilot component:
  1. An explicit `dataUrl` (web part property, or a Copilot tool argument).
  2. The convention path.
  3. The bundled sample data, with a "not configured" notice.
- Multi-geo tenants whose data is on another geo's address can use a full `dataUrl`.
- **Rejected:** patching the default `dataUrl` inside the `.sppkg` from PowerShell. It's possible (the package is a
  zip), but the manifests are duplicated in the feature XML, it's undocumented, and it would break across SPFx
  versions.

### Edit the data file in place

The scheduled sync reads `evergreen.json` from SharePoint into memory with its eTag, merges Message Center changes,
skips the write when nothing changed, and writes back with `If-Match`. Nothing touches a local disk, so it runs
anywhere.

### Least privilege for the scheduled sync

The data file has its own library, `TenantRainData`, which keeps no drafts, so readers see every write at once. The
scheduled identity gets two Microsoft Graph permissions: read Message Center, and Write on **that one file**
(`Files.SelectedOperations.Selected`). It can't reach pages, other files or other sites. Pulse's data will live in
the same library, with its own file grant.

### Message Center visibility is a choice

Message Center is readable only by admin roles by default. Publishing it to a site makes it readable by whoever can
read that site, so `-Install` grants nobody access unless you choose with `-Readers`.

### Things to keep in mind

- **Version history:** each write keeps a version of a file around 2 MB. Unchanged runs don't write, so an hourly
  schedule adds a version only when Message Center changed.
- **Copilot:** the Copilot component needs Microsoft 365 Copilot and an admin-deployed agent. The web part stands
  alone.
- **No tenant data in this repository**, ever: no tenant names, addresses, IDs, people's names or Message Center
  exports. CI checks the sample and scans for secrets.
