# TenantRain Community Edition — Evergreen plan

_Drafted 2026-12-01. Status: planning. (Internal notes on porting from the private TenantRain repos are kept there, not here.)_

A pared-down, open-source Evergreen (Microsoft 365 Message Center dashboard) for the
Microsoft 365 community: a PowerShell publish/sync script, a full-screen SPFx web part, and a
SharePoint Copilot component. The rest of the TenantRain suite stays private; CE is a strict
subset so the suite remains a drop-in upgrade.

**Target:** demo on the Microsoft 365 community call (date TBD) + a contribution to the PnP
community sample repos.

## Name

**TenantRain Community Edition** ("TenantRain CE") is the umbrella: one site, one SPFx package, one Copilot
agent. **Evergreen** is its first dashboard; Pulse and a home page come later.

| Artifact | Name |
|---|---|
| Site | `/sites/TenantRainCE` (title "TenantRain CE"); Evergreen page `SitePages/evergreen.aspx` |
| SPFx package | `tenantrain-ce.sppkg`; web parts in the toolbox group "TenantRain CE" |
| Copilot agent | **Truffle** — "Truffle by TenantRain" (**T**enant**R**ain **U**pdates, **F**eatures, **F**ixes & **L**ifecycle **E**xpert): what's changing (Evergreen) and, with Pulse, what's wrong (service health). `teams/truffle.zip`; Evergreen's tool is `ShowEvergreenMessages` |
| Repo | `tenantrain-ce` (renamed from `tr-evergreen-community`; one repo for all TenantRain community editions; starts **private**, made public later — MIT, no tenant data ever committed) |
| PnP sample folder | `react-copilot-evergreen-message-center` |
| Script | `Publish-Evergreen.ps1` (one script per dashboard) |

## Scope

**In:** Message Center items (last `DaysBack` days), tabs/categories, service filters, search,
sort, detail drawer with published/updated dates, theme picker, "new since last visit",
compact + fullscreen Copilot views.

**Out (suite only):** MCNotes review tracking, service owners / assignments, Planner,
assignee alerts / Power Automate flow, dashboard prefs list, RSS news panel (easy later add —
no lists needed), Pulse / Tempest / Chinook.

Per-user state (theme, last visit) lives in `localStorage` — **no SharePoint lists**.

## Data location — convention, not configuration

Goal: **no tenant-wide settings** in the default path, and **no recompiling or patching the
`.sppkg`** per tenant.

- One site for all TenantRain community editions: **`/sites/TenantRainCE`**. Each product gets its own library and
  page (Evergreen now; Pulse and a home page later).
- The data file lives at a fixed **server-relative** path:
  `/sites/TenantRainCE/SitePages/evergreen.json`.
- The dashboard page is `/sites/TenantRainCE/SitePages/evergreen.aspx`. Shared links from the web part and Copilot
  open it.
- The tenant origin is resolved at runtime, so the package never contains `contoso.sharepoint.com`:
  ```ts
  const origin = new URL(this.context.pageContext.web.absoluteUrl).origin;
  ```
- `Publish-Evergreen.ps1 -Install` creates the site at that path, which is what makes the
  convention reliable.

**Lookup order (web part and Copilot component):**

1. Explicit `dataUrl` — web part property pane, or a Copilot tool argument.
2. Convention path `/sites/TenantRainCE/SitePages/evergreen.json`.
3. Bundled sample data + a "Not configured — run `Publish-Evergreen.ps1 -Install`" banner.

**Optional, documented only:** for people who relocate the data _and_ want Copilot to find it,
`Set-PnPStorageEntity -Key 'EvergreenCE.DataUrl'` (tenant property, set once from the app
catalog site) can be inserted as step 1b. Nothing depends on it.

**Rejected:** patching the default `dataUrl` inside the `.sppkg` from PowerShell. Technically
possible (it's a zip) but manifests are duplicated in the feature XML, undocumented, breaks
across SPFx versions, must be redone every upgrade, and will be flagged in PnP review.

**Caveat:** multi-geo tenants can have the data on a different geo's origin than the page —
handled by an explicit full `dataUrl` override.

## Phases

### Phase 0 — Setup
- Create the repo (now `tenantrain-ce`) as a **private** repo (MIT, README skeleton, `.gitignore` for configs and real JSON exports). Treat every commit as public: making it public exposes full history.
- Before going public: scan history for secrets/tenant IDs (e.g. gitleaks), add issue/PR templates, check no workflow exposes secrets to forked PRs.
- Lock the scope above.

### Phase 1 — Data contract (CE v1) ✅

Done — see [data-contract.md](data-contract.md), `schema/`, `tools/` and `samples/`.

- `schemaVersion`, `messages`, `services`, `tabDefs`, `meta { generated, daysBack, counts, generator, sample }`.
- Drop `planner`, `assignees`, `notify*`, `account`, `tenantId`, `spSiteUrl`.
- Must stay a **subset** of the suite's schema.
- Ship a generic sample fixture (not a real tenant export).

### Phase 2 — `Publish-Evergreen.ps1` ✅

Built — see [publish-evergreen.md](publish-evergreen.md). Tested in CI with mocks; first live
tenant run still to do. Deviations from the original plan are noted inline.

**`-Install`** (interactive, SharePoint admin; idempotent — reuses anything that exists):
1. Create `/sites/TenantRainCE` communication site (`New-PnPSite`); `-SiteUrl` overrides.
2. ~~Create the `Evergreen` library with a low major-version limit.~~ Changed: the data file lives in **Site Pages**, which
   every site has. Each write is published as a major version so readers see it; see `docs/publish-evergreen.md`.
3. Grant read to the chosen audience via `-Readers` (**default: nobody** — Message Center is
   admin-only by default, so widening it is a deliberate choice; `-Readers Everyone` for all
   internal users) — see "Message Center visibility" below.
4. Grant the sync identity write on _this site only_
   (`Grant-PnPAzureADAppSitePermission`, Sites.Selected).
5. Write the initial `evergreen.json` (full pull).
6. Create `SitePages/evergreen.aspx` (full-page app) with the Evergreen web part. ✅ Needs the `.sppkg` deployed to
   the tenant app catalog first; deploying it stays a manual admin step.

**Default run (scheduled sync)** — no local disk:
1. Read `evergreen.json` from the library into memory **with its eTag**.
2. List every Message Center id + `lastModifiedDateTime` (no bodies) and compare with the file —
   catches new, changed **and withdrawn** messages (better than a timestamp watermark).
3. Fetch only new/changed messages (one paged full pull above 20); drop items older than `DaysBack`.
4. Hash the result; **skip the write if unchanged** (keeps version history small).
5. `PUT` the content back with `If-Match: <eTag>`; on 412, re-read and retry.

> SharePoint can't patch bytes inside a file — "in place" means read → merge in memory → rewrite
> the same file. Same URL, no local storage, incremental and cheap.

**`-Rebuild`** — full pull (missing file or `schemaVersion` change).
**`-UseSampleData`** — demo mode, no tenant calls (use on the community call).

**Auth:** interactive, certificate (app-only), or **managed identity** (Azure Automation,
PowerShell 7.4 + PnP.PowerShell). Permissions: Graph `ServiceMessage.Read.All` (application) +
SharePoint `Sites.Selected`. The data file goes through SharePoint REST, because Graph doesn't expose Site Pages
(found on the first live install). Users must register their own Entra app (the shared PnP multi-tenant app is
retired) — provide a one-liner and least-privilege docs.

### Phase 3 — Full-screen SPFx web part ✅

Built on SPFx 1.24.2 (React 18) — see [`spfx/README.md`](../spfx/README.md). Checked against the dashboard in
screenshots via a local harness; not yet deployed to a tenant. Includes the dashboard's share menu (copy link /
summary / Admin Center link, share to Teams, email) and `#mc=` deep links. Deferred: the Reports drawer (charts), the
RSS news panel, and deploying the package / creating the page from `-Install`.

- `supportedHosts`: `SharePointFullPage` (single-part app page) + `SharePointWebPart`.
- Port the **current** Evergreen UI: masthead, left filter rail, grouped list, detail drawer
  (published/updated dates), theme picker.
- Port strategy: the current UI is vanilla HTML/CSS/JS generated by the TenantRain Evergreen dashboard.
  Lift its CSS verbatim under a root scope class and write React components that emit the same
  DOM/class names — pixel-faithful with minimal restyling.
- Sanitize Message Center body HTML (DOMPurify or equivalent).

### Phase 4 — Copilot component ✅

Built — see [`spfx/README.md`](../spfx/README.md#copilot). Not yet deployed to a tenant.

- **Spike answered:** Copilot components get `pageContext`, so the convention path works there too.
- **Beyond the plan:**
  - **Ask Copilot about this** sends the message's text as model context, plus a follow-up message.
  - On-screen messages are shared as model context, so follow-up questions are grounded in the real data.

- **Spike first (≈1 hour):**
  - Log `pageContext` in the Copilot host; confirm the tenant origin resolves and the
    convention path loads.
  - Confirm whether Copilot components/agents require the **tenant** app catalog (expected) or
    can work from a site collection app catalog. The web part alone can use a site collection
    app catalog on `/sites/TenantRainCE`.
- Inline: KPIs + top items; fullscreen: same app as the web part.
- **Sharing in Copilot:** there is no page URL to deep-link to, so copied links must point at the Evergreen page —
  default `/sites/TenantRainCE/SitePages/evergreen.aspx`, overridable (`shareBaseUrl`).
- **Tool arguments for filters** (service, tag, severity, text, date window) so prompts like
  "show me Teams retirements next quarter" open pre-filtered.
- Declarative agent with conversation starters.
- Watch payload size in the canvas (~2 MB today); if slow, split into an index file +
  lazy-loaded bodies.

### Phase 5 — Community packaging
- README, screenshots, demo script/recording.
- Submit the web part/Copilot sample to the PnP SPFx samples repo and the script to the PnP
  script samples repo (confirm preferred home with the community call hosts).

## Risks / things not to forget

1. **Custom script deprecation** — no generated `.aspx` shell; the "shell" is the `.sppkg` +
   an app page the script creates.
2. **Message Center visibility** — MC is admin-role-only by default; publishing it to a site is
   a policy decision. README must say so; `-Install` asks for the audience.
3. **Version-history bloat** — ~2 MB × up to 96 runs/day; mitigated by hash-skip + version limit.
4. **SPFx version** — done: 1.24.2 GA.
5. **Licensing** — Copilot component needs a Copilot license and an admin-deployed agent; the
   web part must stand alone.
6. **Scrubbing** — no tenant IDs, URLs, client IDs, or real names anywhere in the repo or its history.
7. **Demo safety** — use `-UseSampleData` on the call.

## Open questions
- Public repo owner when it goes public: personal account or a TenantRain org?
- Include the RSS news panel in CE v1, or keep it for v1.1?
- Default read audience for `/sites/TenantRainCE`?
