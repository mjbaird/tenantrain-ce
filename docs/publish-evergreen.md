# Publish-Evergreen.ps1

Installs Evergreen (TenantRain CE) and keeps `evergreen.json` current **by editing it in place** in a
SharePoint (in the site's Site Pages library). Nothing is written to local disk, so the scheduled run works anywhere:
Azure Automation, Azure Functions, a GitHub Actions runner, or your own machine.

> **Status:** v0.2.4. `-Install` and interactive syncs are tested on a live tenant, and all sync logic is covered by
> tests in CI with Graph and SharePoint mocked.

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

An unattended run can't sign in as you, so it needs its own identity with **application** permissions:

| Permission | API | Why |
|---|---|---|
| `ServiceMessage.Read.All` | Microsoft Graph | Read Message Center |
| `Sites.Selected` | SharePoint | Read and write files, but only on sites it's explicitly granted |

`Sites.Selected` alone gives access to nothing. `-Install -SyncAppId <id>` grants the identity **Write on the
TenantRain CE site only**. Re-running `-Install` with it is safe: everything that already exists is left as it is.

Pick the option that fits where it will run:

| | Identity | Runs on | Secrets to manage |
|---|---|---|---|
| **A. Certificate** | App registration + certificate | Any machine: Windows Task Scheduler, a server, a CI runner | A certificate (renew before it expires) |
| **B. Managed identity** | Azure Automation account's identity | Azure Automation | None |

Option A is the quickest to try, and you can test it from your own machine before scheduling anything.

### Option A: app registration with a certificate

**1. Create the app.** This creates the app registration, makes a self-signed certificate, puts it in your
certificate store, and opens the admin consent prompt:

```powershell
Register-PnPAzureADApp -ApplicationName 'TenantRain CE sync' -Tenant contoso.onmicrosoft.com `
  -Store CurrentUser -GraphApplicationPermissions 'ServiceMessage.Read.All' `
  -SharePointApplicationPermissions 'Sites.Selected' -Interactive
```

Keep the **client ID** (`AzureAppId/ClientId`) and **certificate thumbprint** it prints; it also saves `.pfx` and
`.cer` files in the current folder. Accept the consent prompt, or later choose **Grant admin consent** under the
app's **API permissions** in the Entra admin center. The cmdlet is also called `Register-PnPEntraIDApp`.

**2. Grant it the site.** Run the install again with your setup app and the new client ID:

```powershell
./scripts/Publish-Evergreen.ps1 -Install -Tenant contoso -ClientId <setup-app-id> -SyncAppId <sync-app-id>
```

It prints `Granted TenantRain CE sync (...) Write on https://contoso.sharepoint.com/sites/TenantRainCE`.

**3. Test it from your machine.** This is exactly what the schedule will run:

```powershell
./scripts/Publish-Evergreen.ps1 -Tenant contoso -ClientId <sync-app-id> -Thumbprint <thumbprint>
```

Expect `Status : Unchanged` (or `Updated`, if Message Center changed since your last run) and
`Publication : NotNeeded` or `Published`. If it fails, see [Troubleshooting](#troubleshooting). Outside Windows, use
`-CertificatePath ./TenantRain CE sync.pfx -CertificatePassword (Read-Host -AsSecureString)` instead of
`-Thumbprint`.

**4. Schedule it.** On Windows, as the same user whose certificate store holds the certificate:

```powershell
$script = (Resolve-Path ./scripts/Publish-Evergreen.ps1).Path
$action = New-ScheduledTaskAction -Execute 'pwsh.exe' `
  -Argument "-NoProfile -NonInteractive -File `"$script`" -Tenant contoso -ClientId <sync-app-id> -Thumbprint <thumbprint>"
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName 'TenantRain CE - Evergreen sync' -Action $action -Trigger $trigger `
  -User $env:USERNAME -Password (Read-Host 'Your Windows password')
```

Storing your Windows password lets the task run while you're signed out. Check it in **Task Scheduler**: the
*Last Run Result* should be `0x0`. The certificate never leaves your machine, and the app can only read Message
Center and write to the one site.

The certificate `Register-PnPAzureADApp` makes is valid for a year by default. Before it expires, make a new one,
upload it to the app (**Certificates & secrets**), and update the thumbprint in the task.

### Option B: Azure Automation with a managed identity (no secrets)

1. In the Azure portal, create an **Automation account**. Under **Identity**, turn on the **system-assigned**
   managed identity.
2. Give the identity its application permissions. Managed identities have no consent screen, so assign them with
   Microsoft Graph PowerShell (as a Global Administrator or Privileged Role Administrator):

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
   $mi.AppId   # the identity's client ID
   ```

3. Grant it the site: `./scripts/Publish-Evergreen.ps1 -Install -Tenant contoso -ClientId <setup-app-id> -SyncAppId <identity-client-id>`.
4. In the Automation account, under **Runtime Environments**, create one with **PowerShell 7.4** and add
   **PnP.PowerShell** from the gallery.
5. Under **Runbooks**, create a PowerShell runbook on that runtime environment and paste in `Publish-Evergreen.ps1`.
   **Publish** it.
6. **Start** it once with parameters `TENANT = contoso` and `MANAGEDIDENTITY = True`. The job's **Output** tab
   should show the summary (`Status`, `Total`, `Publication`). The first run can take a minute while the module loads.
7. Under **Schedules**, add an hourly schedule and link it to the runbook with the same parameters.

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
| `Graph GET .../serviceAnnouncement/messages failed: HTTP 403` | The identity lacks `ServiceMessage.Read.All`. App-only: it must be an **application** permission with **admin consent** granted. Delegated: your account also needs a role that can read Message Center |
| `SharePoint ... failed: HTTP 401/403` | The identity can't write to the site. App-only: it needs SharePoint's `Sites.Selected` application permission with admin consent, *and* the site grant (`-Install -SyncAppId <id>`) |
| `Publication : Draft` (with a warning) | The file was written but couldn't be published as a major version, so only site editors see the new data. The identity needs Write on the site, which `-SyncAppId` grants |
| `AADSTS700027` or another certificate error when connecting | The certificate in use isn't the one uploaded to the app, or it expired. Check the thumbprint under the app's **Certificates & secrets** |
| Scheduled task's *Last Run Result* isn't `0x0` | Run the task's command yourself in `pwsh` to see the error. Check the task runs as the user whose certificate store holds the certificate |
| Azure Automation job: `PnP.PowerShell is required` | The runbook isn't on the runtime environment with PnP.PowerShell, or the module is still importing |
| `Library '...' not found` | Only with a custom `-LibraryName`: run `-Install` with it first |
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
