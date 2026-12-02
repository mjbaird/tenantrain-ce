# Publish-Evergreen.ps1

Installs Evergreen (TenantRain CE) and keeps `evergreen.json` current **by editing it in place** in a
SharePoint library. Nothing is written to local disk, so the scheduled run works anywhere:
Azure Automation, Azure Functions, a GitHub Actions runner, or your own machine.

> **Status:** v0.1.0. The offline path and all sync logic are covered by tests in CI (Graph and
> SharePoint mocked). It has **not yet been run against a live tenant**; expect rough edges in
> `-Install` until it has.

## Try it with no tenant

```powershell
./scripts/Publish-Evergreen.ps1 -UseSampleData -OutFile ./evergreen.json
```

This writes the synthetic sample, with dates shifted to today, to a local file.

## Requirements

- PowerShell 7.2+ (7.4 recommended; PnP.PowerShell 3.x needs 7.4.6+).
- `Install-Module PnP.PowerShell -Scope CurrentUser`
- **For `-Install`:** a SharePoint administrator, plus an Entra app registration you sign in
  through (the shared PnP multi-tenant app was retired in 2024, so every tenant needs its own).
- **For the scheduled sync:** an identity with **application** permissions
  `ServiceMessage.Read.All` (**Microsoft Graph**, to read Message Center) and `Sites.Selected`
  (**SharePoint**, to write the data file, which happens through SharePoint's REST API, like
  `Add-PnPFile`). That's either a managed identity or an app registration with a certificate.
  `-Install -SyncAppId` then grants it Write on the TenantRainCE site only.

## 1. One-time setup

### Register an app for interactive sign-in

```powershell
Register-PnPEntraIDAppForInteractiveLogin -ApplicationName 'TenantRain CE setup' `
  -Tenant contoso.onmicrosoft.com `
  -GraphDelegatePermissions 'ServiceMessage.Read.All', 'Sites.FullControl.All' `
  -SharePointDelegatePermissions 'AllSites.FullControl'
```

Keep the client ID it prints. Why these delegated permissions:
- **`AllSites.FullControl`** creates the site and library.
- **`Sites.FullControl.All`** grants the sync identity access to that one site.
- **`ServiceMessage.Read.All`** does the first pull. Your account also needs a role that can
  read Message Center, e.g. Message Center Reader.

### Run the install

Deploy `tenantrain-ce.sppkg` to the tenant app catalog first (see [`spfx/README.md`](../spfx/README.md#build-and-deploy)),
so the install can create the Evergreen page in the same run. If you install first, run `-Install` again after
deploying. It finishes the page and leaves everything else as it is.

```powershell
./scripts/Publish-Evergreen.ps1 -Install -Tenant contoso -ClientId <setup-app-id> `
  -Readers Everyone -SyncAppId <sync-identity-app-id>
```

| Step | Detail |
|---|---|
| Site | Creates `https://contoso.sharepoint.com/sites/TenantRainCE` (communication site, title `-SiteTitle`, default "TenantRain CE") if missing. `-SiteUrl` overrides. Future TenantRain community editions (Pulse, a home page) share this site |
| Data file location | **Site Pages**, which every site already has, so there's no library to create and nothing new to secure. Site Pages' own versioning is left alone, because it also governs your pages. A custom `-LibraryName` that doesn't exist is created, with history capped at `-MaxVersions` |
| Readers | `-Readers` adds to the site's Visitors group: `Everyone` (all internal users) and/or users/groups. **Default: nobody** — see below |
| Sync identity | `-SyncAppId` is granted **Write on this site only** (Sites.Selected) |
| Site chrome | Makes room for the dashboard: minimal header, no site title, no site navigation, no footer. Skip with `-KeepSiteChrome`. See [More room for the dashboard](#more-room-for-the-dashboard) |
| Page | Creates `SitePages/evergreen.aspx` (full-page app) with the Evergreen web part and publishes it. Shared links open here. `-PageName` overrides |
| Data | Full pull from Message Center, then writes `evergreen.json` |

Every step is safe to re-run; anything that already exists is reused.

> **Who should see Message Center?** By default only admin roles can read it. Publishing it to
> a site makes it readable by whoever can read that site. `-Readers` is empty unless you choose.

For a demo without real data, add `-UseSampleData` to publish the sample instead.

## 2. Schedule the sync

Message Center changes a few times a day, so **hourly** is plenty. A run with no changes makes
about 10 light Graph calls and **doesn't write the file** (no version-history growth).

### Option A — Azure Automation with a managed identity (no secrets)

1. Create an Automation account and turn on its **system-assigned managed identity**.
2. Give the identity its application permissions: Graph's `ServiceMessage.Read.All` and SharePoint's `Sites.Selected`.
   Managed identities have no consent screen, so assign the roles with Microsoft Graph PowerShell:

   ```powershell
   Connect-MgGraph -Scopes 'AppRoleAssignment.ReadWrite.All', 'Application.Read.All'
   $mi    = Get-MgServicePrincipal -Filter "displayName eq '<automation-account-name>'"
   $roles = @{
       '00000003-0000-0000-c000-000000000000' = 'ServiceMessage.Read.All'   # Microsoft Graph
       '00000003-0000-0ff1-ce00-000000000000' = 'Sites.Selected'            # SharePoint
   }
   foreach ($api in $roles.Keys) {
       $sp = Get-MgServicePrincipal -Filter "appId eq '$api'"
       $id = ($sp.AppRoles | Where-Object Value -eq $roles[$api]).Id
       New-MgServicePrincipalAppRoleAssignment -ServicePrincipalId $mi.Id -PrincipalId $mi.Id -ResourceId $sp.Id -AppRoleId $id
   }
   $mi.AppId   # use as -SyncAppId in the install
   ```

3. Create a **PowerShell 7.4** runtime environment and add **PnP.PowerShell** from the gallery.
4. Create a runbook from `Publish-Evergreen.ps1` and schedule it hourly with parameters
   `Tenant = contoso`, `ManagedIdentity = true`.

### Option B — app registration with a certificate (any scheduler)

Register an app with **application** permissions `ServiceMessage.Read.All` (Microsoft Graph) and `Sites.Selected`
(SharePoint), with admin consent, upload a certificate, and pass its ID as `-SyncAppId` in the install. Then:

```powershell
./scripts/Publish-Evergreen.ps1 -Tenant contoso -ClientId <app-id> `
  -CertificatePath ./evergreen.pfx -CertificatePassword (Read-Host -AsSecureString)
```

On Windows, `-Thumbprint` uses the certificate store instead of a file.

## How a sync works

1. Read the data file's **ETag**, then its content, into memory (SharePoint REST).
2. List every Message Center id + `lastModifiedDateTime` (no bodies). Compare with the file:
   new, changed and **withdrawn** messages are all detected.
3. Fetch only the new/changed messages (one paged full pull above 20 changes).
4. Rebuild the derived fields (`services`, `tabDefs`, counts) and compare content hashes. **If
   nothing changed, stop** without writing. If a previous run left a draft, publish it now.
5. `PUT` the file with `If-Match: <eTag>`. If someone else wrote it meanwhile (HTTP 412),
   re-read and retry, up to 3 times.
6. **Publish** it as a major version, so site readers see it (see [Publishing the data file](#publishing-the-data-file)).

A missing or invalid file, an unknown `schemaVersion`, or `-Rebuild` triggers a full pull. The
rules are in [data-contract.md](data-contract.md).

## Output

Every run returns a summary object, so runbook logs show what happened:

```
Status   : Updated            # Created | Updated | Unchanged | WrittenToFile | WhatIf
Added    : 2
Updated  : 1
Removed  : 0
Total    : 512
Location : https://contoso.sharepoint.com/sites/TenantRainCE/SitePages/evergreen.json
Publication : Published      # Published | NotNeeded | Draft
```

Failures throw, so the runbook or job is marked failed. `-WhatIf` shows what would be written
without writing.

## Parameters

| Parameter | Default | |
|---|---|---|
| `-Tenant` | | `contoso` → `contoso.sharepoint.com`, `contoso.onmicrosoft.com` |
| `-SiteUrl` | `https://<tenant>.sharepoint.com/sites/TenantRainCE` | |
| `-LibraryName` | `Evergreen` | |
| `-FileName` | `evergreen.json` | |
| `-DaysBack` | `90` | Retention by last update |
| `-Services` | all | Keep only these services, e.g. `'Microsoft Teams','SharePoint Online'` |
| `-Install` | | One-time setup (see above) |
| `-Rebuild` | | Ignore the stored file; full pull |
| `-UseSampleData` | | Publish the synthetic sample with dates shifted to now |
| `-OutFile` | | Write locally instead of to SharePoint |
| `-Readers`, `-SyncAppId`, `-SyncAppDisplayName`, `-MaxVersions`, `-SiteTitle`, `-PageName`, `-KeepSiteChrome` | | `-Install` only (`-SiteTitle` default "TenantRain CE", `-PageName` default `evergreen`) |
| `-ClientId` | | Interactive / device code / certificate sign-in |
| `-CertificatePath` + `-CertificatePassword`, or `-Thumbprint` | | App-only certificate auth |
| `-ManagedIdentity` [+ `-UserAssignedManagedIdentityClientId`] | | Managed identity |
| `-DeviceLogin` | | Device-code sign-in (headless) |

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `Graph GET .../serviceAnnouncement/messages failed: HTTP 403` | The identity lacks `ServiceMessage.Read.All`, or (delegated) your account can't read Message Center |
| `SharePoint ... failed: HTTP 401/403` | The identity can't write to the site. App-only: it needs SharePoint's `Sites.Selected` permission *and* the site grant (`-Install -SyncAppId <id>`) |
| `Library 'Evergreen' not found` | Run `-Install` first, or pass `-LibraryName` |
| `Interactive sign-in needs -ClientId` | Register an app (step 1) and pass its client ID |
| Warning `changed while syncing` | Another run wrote the file at the same time; it retries automatically |

## Publishing the data file

Site Pages keeps **draft (minor) versions**, so a file written there stays an unpublished draft that only editors can see.
Site readers, which includes the dashboard and Truffle, would keep seeing the previous version. So after every write the
script **publishes a major version**:

1. If the file is checked out (libraries that require check-out), it checks it in as a **major** version.
2. Otherwise it **publishes** the draft: the same `File.Publish()` step the TenantRain dashboard uses after `Add-PnPFile`.

The data file is read and written through **SharePoint's REST API** with the PnP connection's token. Microsoft Graph doesn't
expose Site Pages, which is a page library. The write only replaces the file if it hasn't changed since it was read
(`IF-MATCH` on its ETag), so two runs can't overwrite each other.

It then reads the file's version back to confirm it is published. If a run still ends with a draft, the summary's
`Publication` is `Draft` and a warning explains why. The **next run publishes it** even when Message Center hasn't changed,
so a draft never lingers. Every published write also adds a version to Site Pages' history. The script only writes when
the content changed, which keeps that growth small.

If your Site Pages library requires **content approval**, a published file waits for approval like a page does. Either
approve it, or keep the data file in its own library with `-LibraryName`.

## More room for the dashboard

SharePoint draws three bands above the dashboard. Here's what each one allows.

| Band | What you can do |
|---|---|
| Site header (logo, title) and site navigation | `-Install` sets a minimal header and hides the title, navigation and footer. To change it later: ⚙ Settings → *Change the look* → *Header* / *Navigation* / *Footer*. Re-running `-Install` reapplies it; `-KeepSiteChrome` leaves it alone. |
| SharePoint suite bar (app launcher, search, settings) | No supported setting hides it on a normal page. Two clean ways around it: open Evergreen as a **Teams app** (the web part supports Teams, with no SharePoint chrome at all), or try the page with **`?env=WebView`** (see below). |
| Microsoft 365 app bar (left edge) | Controlled by Microsoft 365, not the site. |

`…/SitePages/evergreen.aspx?env=WebView` is the view SharePoint uses for embedded pages. It hides the suite bar and
site header. **Every link Evergreen creates uses it**: shared links, copied summaries, emails and Copilot. `-Install` prints
the page address with it too. Microsoft doesn't document it for this purpose; if it ever stops working, remove it in
one place, `DASHBOARD_LINK_PARAMS` in `spfx/src/evergreen/share.ts`. We avoid hiding
SharePoint's own elements with injected CSS: it breaks without warning when SharePoint changes.

## Not yet included

Deploying the `.sppkg` to the app catalog is a manual step, and so is **Add to Teams** for the Copilot agent. Both are
admin decisions that the script deliberately leaves to you.
