# Publish-Evergreen.ps1

Installs Evergreen (TenantRain CE) and keeps `evergreen.json` current **by editing it in place** in SharePoint, in the
site's `TenantRainData` library. Nothing is written to local disk, so the scheduled run works anywhere: Azure
Automation, Azure Functions, a GitHub Actions runner, or your own machine.

> **Status:** v0.2.7. `-Install`, interactive syncs and a scheduled run with a certificate and the file-only grant
> are tested on a live tenant, and all sync logic is covered by tests in CI with Graph and SharePoint mocked. The
> managed identity route (Option B) is not yet confirmed on a tenant.

## Try it with no tenant

```powershell
./scripts/Publish-Evergreen.ps1 -UseSampleData -OutFile ./evergreen.json
```

This writes the synthetic sample, with dates shifted to today, to a local file. Add `-OutHtml ./evergreen.html` for
the standalone dashboard below.

## A standalone HTML dashboard

```powershell
./scripts/Publish-Evergreen.ps1 -OutHtml ./evergreen.html
```

This signs you in, reads Message Center once, and writes one self-contained HTML file: search, categories, services,
grouping by service or category (groups start collapsed) and sorting, the detail panel with deep links
(`#mc=MC123456`), light and dark. It opens in any browser, makes no network requests of its own and needs no SharePoint
site, package or Copilot.

- **No app registration.** Without `-ClientId` the script signs in with Microsoft Graph PowerShell
  (`Install-Module Microsoft.Graph.Authentication -Scope CurrentUser`), asking for one delegated, read-only
  permission: `ServiceMessage.Read.All`. The first time, an admin consents to that for the Microsoft Graph Command Line
  Tools app. You need a role that can read Message Center (e.g. Message Center Reader). `-DeviceLogin` signs in with a
  device code; `-Tenant` picks the tenant.
- **With your own app** (`-ClientId`, a certificate or a managed identity, plus `-Tenant`), the same sign-in as the
  sync is used, so it can run on a schedule.
- `-DaysBack` and `-Services` apply. Add `-OutFile` to write `evergreen.json` alongside.
- It's a **snapshot**: run it again to refresh. Anyone you give the file to can read those messages, so share it the
  way you would share Message Center itself.
- Message bodies are cleaned before display, and a Content-Security-Policy lets only the dashboard's own script run.

## Requirements

- PowerShell 7.2+ (7.4 recommended; PnP.PowerShell 3.x needs 7.4.6+).
- `Install-Module PnP.PowerShell -Scope CurrentUser`
- **For `-Install`:** a SharePoint administrator, plus an Entra app registration you sign in through (the shared PnP
  multi-tenant app was retired in 2024, so every tenant needs its own).
- **For the scheduled sync:** a managed identity or an app registration with a certificate, with two **Microsoft
  Graph application** permissions and nothing else. See [Schedule the sync](#2-schedule-the-sync).

## Permissions at a glance

| Who | Permissions | Reaches |
|---|---|---|
| **You, running `-Install`** (setup app, delegated) | Graph `ServiceMessage.Read.All`, `Sites.FullControl.All`; SharePoint `AllSites.FullControl` | What *you* can reach; delegated permissions never exceed your own rights. Nothing runs with these unattended |
| **The scheduled sync** (application) | Graph `ServiceMessage.Read.All` | Reading Message Center |
| | Graph `Files.SelectedOperations.Selected` | **Only the files it's granted:** `-Install -SyncAppId` grants Write on `TenantRainData/evergreen.json` and nothing else. It can't see pages, other files, other libraries or other sites |

No full control, no site-wide access, and no SharePoint permission at all for the scheduled identity. If the file-only
grant doesn't work in your tenant, `-SyncScope Library` grants the `TenantRainData` library instead
(`Lists.SelectedOperations.Selected`), and `-SyncScope Site` the whole site (`Sites.Selected`).

## 1. One-time setup

### Register an app for interactive sign-in

```powershell
Register-PnPEntraIDAppForInteractiveLogin -ApplicationName 'TenantRain CE setup' `
  -Tenant contoso.onmicrosoft.com `
  -GraphDelegatePermissions 'ServiceMessage.Read.All', 'Sites.FullControl.All' `
  -SharePointDelegatePermissions 'AllSites.FullControl'
```

Keep the client ID it prints. Why these delegated permissions:
- **`AllSites.FullControl`** creates the site, library and page.
- **`Sites.FullControl.All`** grants the sync identity access to the data file.
- **`ServiceMessage.Read.All`** does the first pull. Your account also needs a role that can
  read Message Center, e.g. Message Center Reader.

### Run the install

Deploy `tenantrain-ce.sppkg` to the tenant app catalog first (see [`spfx/README.md`](../spfx/README.md#build-and-deploy)),
so the install can create the Evergreen page in the same run. If you install first, run `-Install` again after
deploying. It finishes the page and leaves everything else as it is.

```powershell
./scripts/Publish-Evergreen.ps1 -Install -Tenant contoso -ClientId <setup-app-id> -Readers Everyone
```

| Step | Detail |
|---|---|
| Site | Creates `https://contoso.sharepoint.com/sites/TenantRainCE` (communication site, title `-SiteTitle`, default "TenantRain CE") if missing. `-SiteUrl` overrides. Future TenantRain community editions (Pulse, a home page) share this site |
| Data library | Creates `TenantRainData` if missing: a document library with no drafts (so readers see every write at once) and version history capped at `-MaxVersions` (default 10). Pulse will keep its data here too |
| Readers | `-Readers` adds to the site's Visitors group: `Everyone` (all internal users) and/or users/groups. **Default: nobody** — see below |
| Site chrome | Makes room for the dashboard: minimal header, no site title, no site navigation, no footer. Skip with `-KeepSiteChrome`. See [More room for the dashboard](#more-room-for-the-dashboard) |
| Page | Creates `SitePages/evergreen.aspx` (full-page app) with the Evergreen web part and publishes it. Shared links open here. `-PageName` overrides |
| Data | Full pull from Message Center, then writes `TenantRainData/evergreen.json` |
| Sync identity | With `-SyncAppId`: grants it **Write on `evergreen.json` only**, then prints the file's id (`-DataFileId`) for scheduled runs. Set up in [step 2](#2-schedule-the-sync) |

Every step is safe to re-run; anything that already exists is reused.

> **Who should see Message Center?** By default only admin roles can read it. Publishing it to
> a site makes it readable by whoever can read that site. `-Readers` is empty unless you choose.

For a demo without real data, add `-UseSampleData` to publish the sample instead.

## 2. Schedule the sync

Message Center changes a few times a day, so **hourly** is plenty. A run with no changes makes
about 10 light Graph calls and **doesn't write the file** (no version-history growth).

An unattended run can't sign in as you, so it needs its own identity with these **Microsoft Graph application**
permissions, and no others:

| Permission | Why |
|---|---|
| `ServiceMessage.Read.All` | Read Message Center |
| `Files.SelectedOperations.Selected` | Write the data file. On its own it gives access to **nothing**; `-Install -SyncAppId` grants it the one file |

Pick the option that fits where it will run:

| | Identity | Runs on | Secrets to manage |
|---|---|---|---|
| **A. Certificate** | App registration + certificate | Any machine: Windows Task Scheduler, a server, a CI runner | A certificate (renew before it expires) |
| **B. Managed identity** | Azure Automation account's identity | Azure Automation | None |

Option A is the quickest to try, and you can test it from your own machine before scheduling anything.

### Option A: app registration with a certificate

**1. Create the app.** This creates the app registration, makes a self-signed certificate, puts it in your
certificate store, and asks you to sign in and consent:

```powershell
Register-PnPEntraIDApp -ApplicationName 'TenantRain CE sync' -Tenant contoso.onmicrosoft.com `
  -Store CurrentUser -GraphApplicationPermissions 'ServiceMessage.Read.All', 'Files.SelectedOperations.Selected'
```

**Read the consent prompt before accepting.** It should list exactly two permissions, both Microsoft Graph: read
service messages, and access selected files. If it shows anything else, don't accept it.

Keep the **client ID** and **certificate thumbprint** it prints; it also saves `.pfx` and `.cer` files in the
current folder. Afterwards, the app's **API permissions** page in the Entra admin center should show only those two,
both with admin consent granted. If the command doesn't accept `Files.SelectedOperations.Selected`, leave it out and
add it on that page instead (**Add a permission → Microsoft Graph → Application permissions**), then **Grant admin
consent**.

**2. Grant it the file.** Run the install again with your setup app and the new client ID:

```powershell
./scripts/Publish-Evergreen.ps1 -Install -Tenant contoso -ClientId <setup-app-id> -SyncAppId <sync-app-id>
```

It prints `Granted TenantRain CE sync (...) Write on https://contoso.sharepoint.com/sites/TenantRainCE/TenantRainData/evergreen.json only`
and `Data file id for scheduled runs: -DataFileId '...'`. Keep that id.

**3. Test it from your machine.** This is exactly what the schedule will run:

```powershell
./scripts/Publish-Evergreen.ps1 -Tenant contoso -ClientId <sync-app-id> -Thumbprint <thumbprint> -DataFileId '<id>'
```

Expect `Status : Unchanged` (or `Updated`, if Message Center changed since your last run) and
`Publication : NotNeeded`. If it fails, see [Troubleshooting](#troubleshooting). Outside Windows, use
`-CertificatePath './TenantRain CE sync.pfx' -CertificatePassword (Read-Host -AsSecureString)` instead of
`-Thumbprint`.

**4. Schedule it.** On Windows, as the same user whose certificate store holds the certificate:

```powershell
$script = (Resolve-Path ./scripts/Publish-Evergreen.ps1).Path
$pwsh = 'C:\Program Files\PowerShell\7\pwsh.exe'   # full path: tasks don't search PATH
$action = New-ScheduledTaskAction -Execute $pwsh -WorkingDirectory (Split-Path $script) `
  -Argument "-NoProfile -NonInteractive -File `"$script`" -Tenant contoso -ClientId <sync-app-id> -Thumbprint <thumbprint> -DataFileId <id>"
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName 'TenantRain CE - Evergreen sync' -Action $action -Trigger $trigger `
  -User $env:USERNAME -Password (Read-Host 'Your Windows password')
```

Use the full path to `pwsh.exe`. With just `pwsh.exe` the task fails to start with *Launch Failure*, error
value `2147942402` (file not found). If `C:\Program Files\PowerShell\7\pwsh.exe` doesn't exist, PowerShell 7 came
from the Microsoft Store, whose `pwsh` a task can't start. Uninstall the Store version (the machine-wide
install fails with `0x80070005` while it's there), then, as administrator:
`winget install Microsoft.PowerShell --source winget --scope machine`.

Storing your Windows password lets the task run while you're signed out. Check it in **Task Scheduler**: the
*Last Run Result* should be `0x0`. The certificate never leaves your machine, and the app can only read Message
Center and write that one file.

The certificate `Register-PnPEntraIDApp` makes is valid for 10 years by default (`-ValidYears` changes it). Before it expires, make a new one,
upload it to the app (**Certificates & secrets**), and update the thumbprint in the task.

### Option B: Azure Automation with a managed identity (no secrets)

1. In the Azure portal, create an **Automation account**. Under **Identity**, turn on the **system-assigned**
   managed identity.
2. Give the identity its two Graph application permissions. Managed identities have no consent screen, so assign
   them with Microsoft Graph PowerShell (as a Global Administrator or Privileged Role Administrator):

   ```powershell
   Connect-MgGraph -Scopes 'AppRoleAssignment.ReadWrite.All', 'Application.Read.All'
   $mi    = Get-MgServicePrincipal -Filter "displayName eq '<automation-account-name>'"
   $graph = Get-MgServicePrincipal -Filter "appId eq '00000003-0000-0000-c000-000000000000'"
   foreach ($role in 'ServiceMessage.Read.All', 'Files.SelectedOperations.Selected') {
       $id = ($graph.AppRoles | Where-Object Value -eq $role).Id
       New-MgServicePrincipalAppRoleAssignment -ServicePrincipalId $mi.Id -PrincipalId $mi.Id -ResourceId $graph.Id -AppRoleId $id
   }
   $mi.AppId   # the identity's client ID
   ```

3. Grant it the file: `./scripts/Publish-Evergreen.ps1 -Install -Tenant contoso -ClientId <setup-app-id> -SyncAppId <identity-client-id>`.
   Keep the `-DataFileId` it prints.
4. In the Automation account, under **Runtime Environments**, create one with **PowerShell 7.4** and add
   **PnP.PowerShell** from the gallery.
5. Under **Runbooks**, create a PowerShell runbook on that runtime environment and paste in `Publish-Evergreen.ps1`.
   **Publish** it.
6. **Start** it once with parameters `TENANT = contoso`, `MANAGEDIDENTITY = True` and `DATAFILEID = <id>`. The job's
   **Output** tab should show the summary (`Status`, `Total`, `Publication`). The first run can take a minute while
   the module loads.
7. Under **Schedules**, add an hourly schedule and link it to the runbook with the same parameters.

### Wider grants, if you need them

Granting single files to applications is newer than site grants. If step 2 warns that the grant failed, or step 3
can't reach the file, run the install again with a wider scope, and give the identity the matching permission
instead of `Files.SelectedOperations.Selected`:

| `-SyncScope` | Grants Write on | Permission (Graph, application) |
|---|---|---|
| `File` (default) | `TenantRainData/evergreen.json` | `Files.SelectedOperations.Selected` |
| `Library` | The `TenantRainData` library | `Lists.SelectedOperations.Selected` |
| `Site` | The whole TenantRain CE site | `Sites.Selected` |

## Moving from 0.2.4 or earlier

Before 0.2.5 the data file lived in Site Pages, and `-SyncAppId` granted Write on the whole site.

1. Upload the 0.2.5 package and **Sync to Teams**. The web part and Truffle read `TenantRainData/evergreen.json` and
   fall back to `SitePages/evergreen.json`, so nothing breaks in between.
2. Run `-Install` again (with `-SyncAppId`, if you schedule the sync). It creates `TenantRainData`, writes the file
   there and grants the file.
3. Delete `SitePages/evergreen.json`.
4. If an earlier install granted an identity the whole site, remove that grant:

   ```powershell
   Connect-PnPOnline -Url https://contoso.sharepoint.com/sites/TenantRainCE -ClientId <setup-app-id> -Interactive
   Get-PnPAzureADAppSitePermission -AppIdentity <sync-app-id> | ForEach-Object {
       Revoke-PnPAzureADAppSitePermission -PermissionId $_.Id -Force
   }
   ```

   Then remove the `Sites.Selected` permission from the app, under its **API permissions**.

## How a sync works

1. Read the data file's **eTag**, then its content, into memory (Microsoft Graph).
2. List every Message Center id + `lastModifiedDateTime` (no bodies). Compare with the file:
   new, changed and **withdrawn** messages are all detected.
3. Fetch only the new/changed messages (one paged full pull above 20 changes).
4. Rebuild the derived fields (`services`, `tabDefs`, counts) and compare content hashes. **If
   nothing changed, stop** without writing.
5. `PUT` the file with `If-Match: <eTag>`. If someone else wrote it meanwhile (HTTP 412),
   re-read and retry, up to 3 times. Files over 4 MB go up in parts, with the same check.

A missing or invalid file, an unknown `schemaVersion`, or `-Rebuild` triggers a full pull. The
rules are in [data-contract.md](data-contract.md).

## Output

Every run returns a summary object, so runbook logs show what happened:

```
Status      : Updated            # Created | Updated | Unchanged | WrittenToFile | WhatIf
Added       : 2
Updated     : 1
Removed     : 0
Total       : 512
Location    : https://contoso.sharepoint.com/sites/TenantRainCE/TenantRainData/evergreen.json
Publication : NotNeeded          # NotNeeded | Published | Draft (the last two only with -LibraryName SitePages)
```

Failures throw, so the runbook or job is marked failed. `-WhatIf` shows what would be written
without writing.

## Parameters

| Parameter | Default | |
|---|---|---|
| `-Tenant` | | `contoso` → `contoso.sharepoint.com`, `contoso.onmicrosoft.com` |
| `-SiteUrl` | `https://<tenant>.sharepoint.com/sites/TenantRainCE` | |
| `-LibraryName` | `TenantRainData` | `SitePages` still works (see below) |
| `-FileName` | `evergreen.json` | |
| `-DataFileId` | | The file's id, printed by `-Install`. Scheduled identities pass it |
| `-DaysBack` | `90` | Retention by last update |
| `-Services` | all | Keep only these services, e.g. `'Microsoft Teams','SharePoint Online'` |
| `-Install` | | One-time setup (see above) |
| `-Rebuild` | | Ignore the stored file; full pull |
| `-UseSampleData` | | Publish the synthetic sample with dates shifted to now |
| `-OutFile` | | Write locally instead of to SharePoint |
| `-OutHtml` | | Write a standalone HTML dashboard (see above); no app registration needed |
| `-Readers`, `-SyncAppId`, `-SyncAppDisplayName`, `-SyncScope`, `-MaxVersions`, `-SiteTitle`, `-PageName`, `-KeepSiteChrome` | | `-Install` only (`-SyncScope` default `File`, `-SiteTitle` default "TenantRain CE", `-PageName` default `evergreen`) |
| `-ClientId` | | Interactive / device code / certificate sign-in |
| `-CertificatePath` + `-CertificatePassword`, or `-Thumbprint` | | App-only certificate auth |
| `-ManagedIdentity` [+ `-UserAssignedManagedIdentityClientId`] | | Managed identity |
| `-DeviceLogin` | | Device-code sign-in (headless) |

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `Graph GET .../serviceAnnouncement/messages failed: HTTP 403` | The identity lacks `ServiceMessage.Read.All`. App-only: it must be an **application** permission with **admin consent** granted. Delegated: your account also needs a role that can read Message Center |
| `Can't find .../evergreen.json with this identity` | The identity was granted only the file, so it can't look it up. Pass `-DataFileId` as printed by `-Install` |
| `Graph ... drives/... failed: HTTP 401/403` | The identity can't write the file: it needs `Files.SelectedOperations.Selected` with admin consent, *and* the grant from `-Install -SyncAppId`. If both are in place, try `-SyncScope Library` |
| `Couldn't grant ... Write (File)` during `-Install` | Graph refused the file grant. Run `-Install` again with `-SyncScope Library` (and give the identity `Lists.SelectedOperations.Selected`) |
| `AADSTS700027` or another certificate error when connecting | The certificate in use isn't the one uploaded to the app, or it expired. Check the thumbprint under the app's **Certificates & secrets** |
| Scheduled task's *Last Run Result* isn't `0x0` | Run the task's command yourself in `pwsh` to see the error. Check the task runs as the user whose certificate store holds the certificate |
| Azure Automation job: `PnP.PowerShell is required` | The runbook isn't on the runtime environment with PnP.PowerShell, or the module is still importing |
| `Library '...' not found` | Run `-Install` first (it creates `TenantRainData`), or pass `-LibraryName` |
| `Interactive sign-in needs -ClientId` | Register an app (step 1) and pass its client ID |
| Task Scheduler: *Launch Failure*, error value `2147942402` | The task can't find `pwsh.exe`. Use its full path, e.g. `C:\Program Files\PowerShell\7\pwsh.exe` (see Option A, step 4) |
| Warning `changed while syncing` | Another run wrote the file at the same time; it retries automatically |

## Keeping the data file in Site Pages

Before 0.2.5 the file lived in Site Pages, and `-LibraryName SitePages` still does that. Site Pages is a page library:
Graph doesn't expose it, it keeps drafts, and only a whole-site grant covers it. So the script then reads and writes
through SharePoint's REST API and **publishes a major version** after each write, so readers see it. The scheduled
identity needs SharePoint's `Sites.Selected` and `-SyncScope Site`. If your Site Pages library requires content
approval, a published file also waits for approval like a page does. `TenantRainData` avoids all of this.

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
