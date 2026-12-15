#Requires -Version 7.2
<#
.SYNOPSIS
    Installs Evergreen (TenantRain Community Edition) and keeps evergreen.json current by editing it in place
    in a SharePoint document library (TenantRainData).

.DESCRIPTION
    Evergreen publishes Microsoft 365 Message Center to a SharePoint site as one JSON file that
    the Evergreen web part and Copilot component read.

    Default run (schedule this):
        Reads evergreen.json from the library into memory, asks Microsoft Graph which Message
        Center items changed, fetches only those, merges, and writes the file back - only if
        something changed, and only if nobody else wrote it in the meantime (If-Match on the eTag).
        The file lives in its own library, TenantRainData, which keeps no drafts, so readers see each
        write at once. Nothing is written to local disk, so it runs anywhere: Azure Automation, a container,
        a GitHub Actions runner, your laptop.

    -Install (run once, interactively, as a SharePoint admin):
        Creates the site (default /sites/TenantRainCE, shared by future TenantRain community editions),
        the TenantRainData library, the page SitePages/evergreen.aspx, optional read access, the first
        TenantRainData/evergreen.json and, with -SyncAppId, a grant for the scheduled identity on that
        one file.

    See docs/publish-evergreen.md for app registration, permissions and scheduling.

.PARAMETER Tenant
    Tenant short name, e.g. 'contoso' for contoso.sharepoint.com. Used to build the default site
    URL and, with certificate auth, the tenant domain (contoso.onmicrosoft.com).
.PARAMETER SiteUrl
    Full site URL. Overrides the default https://<Tenant>.sharepoint.com/sites/TenantRainCE.
.PARAMETER LibraryName
    Library that holds the data file. Default 'TenantRainData', created by -Install with -MaxVersions
    major versions and no drafts. 'SitePages' (the location before 0.2.5) still works, through
    SharePoint REST with a publish after each write, but only a whole-site grant can cover it.
.PARAMETER FileName
    Data file name. Default 'evergreen.json'.
.PARAMETER DaysBack
    Keep messages updated within this many days. Default 90.
.PARAMETER Services
    Optional list of service names (e.g. 'Microsoft Teams','SharePoint Online'). When set, only
    messages for these services are kept. Default: all services.
.PARAMETER Install
    One-time setup (site, library, permissions, first file). Implies a full pull.
.PARAMETER Rebuild
    Ignore the existing file and do a full pull.
.PARAMETER UseSampleData
    Demo mode: publish the bundled synthetic sample (dates shifted to now) instead of calling
    Message Center. Combine with -OutFile to run with no tenant at all.
.PARAMETER OutFile
    Write the JSON to this local path instead of SharePoint (dry runs and testing). This is the
    only option that touches local disk.
.PARAMETER OutHtml
    Write a standalone HTML dashboard to this local path: one self-contained file with the data
    embedded (search, categories, services, detail panel, light and dark), which opens in any browser
    without SharePoint, Copilot or a network connection. It is a snapshot; run again to refresh it.
    Needs no app registration: with no -ClientId it signs in through Microsoft Graph PowerShell
    (Microsoft.Graph.Authentication) with the one delegated, read-only permission ServiceMessage.Read.All,
    and makes no other calls. Combine with -OutFile to write the JSON too, or with -UseSampleData
    to try it offline.
.PARAMETER Readers
    -Install only. Who can read the site: 'Everyone' (everyone except external users) and/or
    user or group login names / emails. Default: nobody added - Message Center is admin-only by
    default, so granting a wider audience is a deliberate choice.
.PARAMETER MaxVersions
    -Install only, for a custom -LibraryName it creates: version history cap. Default 10.
    Site Pages' own versioning is never changed.
.PARAMETER KeepSiteChrome
    -Install only. Leave the site header, navigation and footer as they are. By default the install
    makes room for the dashboard: minimal header, no site title, navigation or footer.
.PARAMETER SyncAppId
    -Install only. Client ID of the app registration or managed identity that runs the scheduled
    sync. It is granted Write on the data file only (see -SyncScope).
.PARAMETER SyncScope
    -Install only. What -SyncAppId is granted Write on: 'File' (default; the data file only, app
    permission Files.SelectedOperations.Selected), 'Library' (TenantRainData; Lists.SelectedOperations.Selected)
    or 'Site' (the whole site; Sites.Selected).
.PARAMETER DataFileId
    The data file's '<drive id>/<item id>', printed by -Install. Scheduled identities granted only the
    file pass it so they never need to look anything else up.
.PARAMETER ClientId
    Entra app registration used to connect (interactive, device code or certificate).
.PARAMETER CertificatePath
    App-only auth with a .pfx file. Use with -ClientId and -CertificatePassword.
.PARAMETER Thumbprint
    App-only auth with a certificate from the local store (Windows). Use with -ClientId.
.PARAMETER ManagedIdentity
    Connect with the managed identity of the host (Azure Automation, Functions, VM).
.PARAMETER UserAssignedManagedIdentityClientId
    Client ID of a user-assigned managed identity (with -ManagedIdentity).
.PARAMETER DeviceLogin
    Interactive sign-in with a device code (headless shells).

.EXAMPLE
    ./Publish-Evergreen.ps1 -UseSampleData -OutFile ./evergreen.json
    No tenant needed: writes the sample data file locally.

.EXAMPLE
    ./Publish-Evergreen.ps1 -OutHtml ./evergreen.html
    A standalone Message Center dashboard for your tenant, from one read-only Graph sign-in. No app
    registration, no SharePoint.

.EXAMPLE
    ./Publish-Evergreen.ps1 -Install -Tenant contoso -ClientId <app-id> -Readers Everyone -SyncAppId <sync-app-id>
    One-time setup as a SharePoint admin.

.EXAMPLE
    ./Publish-Evergreen.ps1 -Tenant contoso -ManagedIdentity -DataFileId <id-from-install>
    Scheduled sync from Azure Automation.

.EXAMPLE
    ./Publish-Evergreen.ps1 -Tenant contoso -ClientId <sync-app-id> -Thumbprint <thumbprint> -DataFileId <id-from-install>
    Scheduled sync with an app registration and a certificate (e.g. from Windows Task Scheduler).

.OUTPUTS
    A summary object: Status (Created | Updated | Unchanged | WrittenToFile), Added, Updated,
    Removed, Total, Location, Publication (Published | NotNeeded | Draft).
#>
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSAvoidUsingWriteHost', '',
    Justification = 'Coloured progress for people running -Install interactively; the summary object is the script output.')]
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSReviewUnusedParameter', 'ManagedIdentity',
    Justification = 'Selects the ManagedIdentity parameter set; read via $PSCmdlet.ParameterSetName.')]
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSReviewUnusedParameter', 'DeviceLogin',
    Justification = 'Selects the Device parameter set; read via $PSCmdlet.ParameterSetName.')]
[CmdletBinding(SupportsShouldProcess, DefaultParameterSetName = 'Interactive')]
param(
    [string]$Tenant,
    [string]$SiteUrl,
    [string]$LibraryName = 'TenantRainData',
    [string]$FileName = 'evergreen.json',
    [ValidateRange(1, 3650)][int]$DaysBack = 90,
    [string[]]$Services,

    [switch]$Install,
    [switch]$Rebuild,
    [switch]$UseSampleData,
    [string]$OutFile,
    [string]$OutHtml,

    [string[]]$Readers = @(),
    [string]$SyncAppId,
    [string]$SyncAppDisplayName = 'TenantRain CE sync',
    [ValidateSet('File', 'Library', 'Site')][string]$SyncScope = 'File',
    [string]$DataFileId,
    [ValidateRange(1, 50000)][int]$MaxVersions = 10,
    [string]$SiteTitle = 'TenantRain CE',
    [string]$PageName = 'evergreen',
    [switch]$KeepSiteChrome,

    [Parameter(ParameterSetName = 'Interactive')]
    [Parameter(ParameterSetName = 'Device')]
    [Parameter(ParameterSetName = 'CertFile', Mandatory)]
    [Parameter(ParameterSetName = 'CertStore', Mandatory)]
    [string]$ClientId,

    [Parameter(ParameterSetName = 'CertFile', Mandatory)][string]$CertificatePath,
    [Parameter(ParameterSetName = 'CertFile')][securestring]$CertificatePassword,
    [Parameter(ParameterSetName = 'CertStore', Mandatory)][string]$Thumbprint,

    [Parameter(ParameterSetName = 'ManagedIdentity', Mandatory)][switch]$ManagedIdentity,
    [Parameter(ParameterSetName = 'ManagedIdentity')][string]$UserAssignedManagedIdentityClientId,

    [Parameter(ParameterSetName = 'Device', Mandatory)][switch]$DeviceLogin
)

Set-StrictMode -Version 1   # catches typos in variable names; Graph objects may omit properties
$ErrorActionPreference = 'Stop'

# Settings as functions rather than $script: variables, so they resolve the same way when
# the script runs and when tests dot-source it.
function Get-EvergreenVersion { '0.2.8' }
function Get-EvergreenSchemaVersion { 1 }
# Manifest id of the Evergreen web part (spfx/src/webparts/evergreen/EvergreenWebPart.manifest.json).
function Get-EvergreenWebPartId { '16e9b84d-23e2-4670-abc9-73ef55a7d534' }
$script:GetGraphToken = $null        # scriptblocks set by Connect-Evergreen: Graph for Message Center,
$script:GetSharePointToken = $null   # SharePoint REST for the data file

function Get-EvergreenTabDefinition {
    @(
        @{ key = 'all';               label = 'All' }
        @{ key = 'critical-high';     label = 'Urgent' }
        @{ key = 'major';             label = 'Major update' }
        @{ key = 'admin impact';      label = 'Admin impact' }
        @{ key = 'user impact';       label = 'User impact' }
        @{ key = 'new feature';       label = 'New feature' }
        @{ key = 'retirement';        label = 'Retirement' }
        @{ key = 'updated message';   label = 'Updated message' }
        @{ key = 'plan for change';   label = 'Plan for change' }
        @{ key = 'prevent/fix issue'; label = 'Prevent/fix issue' }
        @{ key = 'stay informed';     label = 'Stay informed' }
    )
}

# =====================================================================================
# Pure functions - the data-contract rules (docs/data-contract.md). No I/O. These must
# match tools/lib/evergreen-data.mjs; scripts/tests checks both against the same sample.
# =====================================================================================

function ConvertTo-EvergreenDate {
    <# Normalizes a date (string, DateTime or DateTimeOffset) to UTC ISO 8601 with 'Z' and
       only as many fractional digits as needed. $null / '' -> $null. #>
    param($Value)
    if ($null -eq $Value -or ($Value -is [string] -and [string]::IsNullOrWhiteSpace($Value))) { return $null }
    $utc = switch ($Value) {
        { $_ -is [DateTimeOffset] } { $_.UtcDateTime; break }
        { $_ -is [DateTime] } {
            if ($_.Kind -eq [DateTimeKind]::Unspecified) { [DateTime]::SpecifyKind($_, [DateTimeKind]::Utc) } else { $_.ToUniversalTime() }
            break
        }
        default {
            [DateTimeOffset]::Parse([string]$_, [Globalization.CultureInfo]::InvariantCulture,
                [Globalization.DateTimeStyles]::AssumeUniversal).UtcDateTime
        }
    }
    $fraction = $utc.Ticks % [TimeSpan]::TicksPerSecond
    $text = $utc.ToString('yyyy-MM-ddTHH:mm:ss', [Globalization.CultureInfo]::InvariantCulture)
    if ($fraction -ne 0) { $text += '.' + $fraction.ToString('0000000').TrimEnd('0') }
    return $text + 'Z'
}

function ConvertTo-EvergreenUtc {
    <# Any date value -> UTC [DateTime] (or $null). #>
    param($Value)
    $s = ConvertTo-EvergreenDate $Value
    if ($s) { [DateTime]::Parse($s, [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::RoundtripKind) } else { $null }
}

function Get-EvergreenTag {
    <# Display tags: Microsoft's tags minus 'Major...', title keywords, then the category. #>
    param([string[]]$Tags, [string]$Title, [string]$Category)
    $out = [Collections.Generic.List[string]]::new()
    foreach ($t in @($Tags)) {
        if ($t -and $t -notmatch '^(?i)major') { $out.Add($t) }
    }
    $lower = ([string]$Title).ToLowerInvariant()
    if ($lower -match 'retir|deprecat|sunset|end of support' -and -not ($out | Where-Object { $_ -match '(?i)retire' })) {
        $out.Add('Retirement')
    }
    # Whole words: the suite's original 'new ' substring test also matched "renew ".
    if ($lower -match '\b(introducing|now available|new)\b' -and -not ($out | Where-Object { $_ -match '(?i)new feature' })) {
        $out.Add('New feature')
    }
    switch ($Category) {
        'planForChange'     { $out.Add('Plan for change') }
        'preventOrFixIssue' { $out.Add('Prevent/fix issue') }
        'stayInformed'      { $out.Add('Stay informed') }
    }
    # Unique, first wins, case-sensitive (like JS Set).
    $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    # Callers wrap in @(): an empty or one-item result must still become an array.
    $out | Where-Object { $seen.Add($_) }
}

function Get-EvergreenMessageUrl {
    param([string]$Id)
    "https://admin.microsoft.com/Adminportal/Home#/MessageCenter/:/messages/$Id"
}

function Select-EvergreenService {
    <# Returns the message's services, primary first. With a -Wanted list, only wanted services
       are kept and the primary is the first wanted service (in -Wanted order) the message has.
       Returns an empty array when the message has none of the wanted services. #>
    param([string[]]$MessageServices, [string[]]$Wanted)
    $svcs = @($MessageServices | Where-Object { $_ })
    if (-not $Wanted -or $Wanted.Count -eq 0) { return , $svcs }
    $primary = $Wanted | Where-Object { $svcs -ccontains $_ } | Select-Object -First 1
    if (-not $primary) { return , @() }
    return , (@($primary) + @($svcs | Where-Object { $_ -cne $primary -and $Wanted -ccontains $_ }))
}

function ConvertFrom-GraphMessage {
    <# Graph serviceUpdateMessage -> contract message (ordered). $null if filtered out. #>
    param([Parameter(Mandatory)]$Message, [string[]]$Wanted)
    $svcs = Select-EvergreenService -MessageServices @($Message.services) -Wanted $Wanted
    if ($svcs.Count -eq 0) { return $null }
    $body = if ($Message.body) { [string]$Message.body.content } else { '' }
    [ordered]@{
        id             = [string]$Message.id
        title          = [string]$Message.title
        service        = $svcs[0]
        services       = $svcs
        severity       = ([string]$Message.severity).ToLowerInvariant()
        isMajor        = [bool]$Message.isMajorChange
        tags           = @(Get-EvergreenTag -Tags @($Message.tags) -Title $Message.title -Category $Message.category)
        actionRequired = ConvertTo-EvergreenDate $Message.actionRequiredByDateTime
        start          = ConvertTo-EvergreenDate $Message.startDateTime
        end            = ConvertTo-EvergreenDate $Message.endDateTime
        lastModified   = ConvertTo-EvergreenDate $Message.lastModifiedDateTime
        body           = $body
        url            = Get-EvergreenMessageUrl $Message.id
    }
}

function ConvertTo-EvergreenStoredMessage {
    <# A message read back from evergreen.json -> normalized contract message (ordered). #>
    param([Parameter(Mandatory)]$Message)
    [ordered]@{
        id             = [string]$Message.id
        title          = [string]$Message.title
        service        = [string]$Message.service
        services       = @($Message.services | ForEach-Object { [string]$_ })
        severity       = [string]$Message.severity
        isMajor        = [bool]$Message.isMajor
        tags           = @($Message.tags | Where-Object { $null -ne $_ } | ForEach-Object { [string]$_ })
        actionRequired = ConvertTo-EvergreenDate $Message.actionRequired
        start          = ConvertTo-EvergreenDate $Message.start
        end            = ConvertTo-EvergreenDate $Message.end
        lastModified   = ConvertTo-EvergreenDate $Message.lastModified
        body           = [string]$Message.body
        url            = [string]$Message.url
    }
}

function Test-EvergreenInTab {
    param([Parameter(Mandatory)]$Message, [Parameter(Mandatory)][string]$Key)
    switch ($Key) {
        'all'           { return $true }
        'major'         { return [bool]$Message.isMajor }
        'critical-high' { return ($Message.severity -in 'high', 'critical') -or [bool]$Message.actionRequired }
        default         { return [bool](@($Message.tags) | Where-Object { $_.ToLowerInvariant() -ceq $Key }) }
    }
}

function Get-EvergreenSortedServiceName {
    <# Unique, ordinal ignoring case (ties broken ordinally) - matches the JS reference. #>
    param([string[]]$Names)
    $set = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($n in @($Names)) { if ($n) { [void]$set.Add($n) } }
    $list = [Collections.Generic.List[string]]::new($set)
    $list.Sort([Comparison[string]] {
        param($a, $b)
        $c = [string]::Compare($a, $b, [StringComparison]::OrdinalIgnoreCase)
        if ($c -ne 0) { $c } else { [string]::CompareOrdinal($a, $b) }
    })
    return , $list.ToArray()
}

function Get-EvergreenSortedMessage {
    <# Newest lastModified first, then id (ordinal). #>
    param([object[]]$Messages)
    $list = [Collections.Generic.List[object]]::new()
    foreach ($m in @($Messages)) { if ($null -ne $m) { $list.Add($m) } }
    $list.Sort([Comparison[object]] {
        param($a, $b)
        $c = (ConvertTo-EvergreenUtc $b.lastModified).CompareTo((ConvertTo-EvergreenUtc $a.lastModified))
        if ($c -ne 0) { $c } else { [string]::CompareOrdinal($a.id, $b.id) }
    })
    return , $list.ToArray()
}

function ConvertTo-EvergreenDocument {
    <# Builds the whole file, recomputing every derived field (services, tabDefs, meta counts). #>
    param(
        [object[]]$Messages,
        [Parameter(Mandatory)][string]$Generated,
        [Parameter(Mandatory)][int]$DaysBack,
        [string]$Generator,
        [switch]$Sample
    )
    $sorted = Get-EvergreenSortedMessage -Messages $Messages
    $services = Get-EvergreenSortedServiceName -Names @($sorted | ForEach-Object { $_.services })

    $meta = [ordered]@{
        generated     = ConvertTo-EvergreenDate $Generated
        daysBack      = $DaysBack
        totalMessages = $sorted.Count
        majorCount    = @($sorted | Where-Object { $_.isMajor }).Count
        servicesCount = $services.Count
    }
    if ($Generator) { $meta.generator = $Generator }
    if ($Sample) { $meta.sample = $true }

    $tabs = foreach ($t in Get-EvergreenTabDefinition) {
        [ordered]@{
            key   = $t.key
            label = $t.label
            count = @($sorted | Where-Object { Test-EvergreenInTab -Message $_ -Key $t.key }).Count
        }
    }
    [ordered]@{
        schemaVersion = (Get-EvergreenSchemaVersion)
        meta          = $meta
        services      = $services
        tabDefs       = @($tabs)
        messages      = $sorted
    }
}

function ConvertTo-EvergreenJson {
    param([Parameter(Mandatory)]$Document, [switch]$Pretty)
    $Document | ConvertTo-Json -Depth 20 -Compress:(-not $Pretty)
}

function Get-EvergreenContentHash {
    <# Hash of the content that matters: everything except meta.generated / meta.generator. #>
    param([Parameter(Mandatory)]$Document)
    $copy = [ordered]@{}
    foreach ($k in $Document.Keys) { $copy[$k] = $Document[$k] }
    $meta = [ordered]@{}
    foreach ($k in $Document.meta.Keys) { if ($k -notin 'generated', 'generator') { $meta[$k] = $Document.meta[$k] } }
    $copy.meta = $meta
    $bytes = [Text.Encoding]::UTF8.GetBytes((ConvertTo-EvergreenJson -Document $copy))
    [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes))
}

function Get-EvergreenChangeSet {
    <# Compares what's stored with Message Center's current index.
       -Existing : contract messages from the file
       -Index    : objects with id + lastModifiedDateTime (+ services) from Graph
       Returns ToFetch (new or newer ids), Keep (stored messages still current), Removed (ids). #>
    param([object[]]$Existing, [object[]]$Index, [Parameter(Mandatory)][DateTime]$CutoffUtc, [string[]]$Wanted)
    $stored = @{}
    foreach ($m in @($Existing)) { if ($m) { $stored[$m.id] = $m } }

    $toFetch = [Collections.Generic.List[string]]::new()
    $keep = [Collections.Generic.List[object]]::new()
    $current = [Collections.Generic.HashSet[string]]::new()
    foreach ($i in @($Index)) {
        if (-not $i) { continue }
        $lm = ConvertTo-EvergreenDate $i.lastModifiedDateTime
        if (-not $lm -or (ConvertTo-EvergreenUtc $lm) -lt $CutoffUtc) { continue }
        if ($Wanted -and $Wanted.Count -gt 0 -and ($i.PSObject.Properties.Name -contains 'services' -or $i -is [Collections.IDictionary])) {
            if ((Select-EvergreenService -MessageServices @($i.services) -Wanted $Wanted).Count -eq 0) { continue }
        }
        $id = [string]$i.id
        [void]$current.Add($id)
        $have = $stored[$id]
        if ($have -and $have.lastModified -eq $lm) { $keep.Add($have) } else { $toFetch.Add($id) }
    }
    $removed = @($stored.Keys | Where-Object { -not $current.Contains($_) } | Sort-Object)
    [pscustomobject]@{
        ToFetch = $toFetch.ToArray()
        Keep    = $keep.ToArray()
        Removed = $removed
        Added   = @($toFetch | Where-Object { -not $stored.ContainsKey($_) }).Count
        Updated = @($toFetch | Where-Object { $stored.ContainsKey($_) }).Count
    }
}

function Move-EvergreenSampleDate {
    <# Shifts every date in a sample document so meta.generated becomes -Now. #>
    param([Parameter(Mandatory)]$Document, [Parameter(Mandatory)][DateTime]$Now)
    $delta = $Now.ToUniversalTime() - (ConvertTo-EvergreenUtc $Document.meta.generated)
    $shift = { param($d) if ($d) { ConvertTo-EvergreenDate ((ConvertTo-EvergreenUtc $d).Add($delta)) } else { $null } }
    $messages = foreach ($m in @($Document.messages)) {
        $n = ConvertTo-EvergreenStoredMessage $m
        foreach ($f in 'actionRequired', 'start', 'end', 'lastModified') { $n[$f] = & $shift $n[$f] }
        $n
    }
    ConvertTo-EvergreenDocument -Messages @($messages) -Generated (ConvertTo-EvergreenDate $Now) -DaysBack ([int]$Document.meta.daysBack) `
        -Generator "Publish-Evergreen.ps1 $(Get-EvergreenVersion) (sample)" -Sample
}

function Read-EvergreenJsonText {
    <# Parses JSON text (BOM tolerated). ConvertFrom-Json may turn dates into DateTime; every
       consumer runs values through ConvertTo-EvergreenDate, so that's harmless. #>
    param([Parameter(Mandatory)][string]$Text)
    $Text.TrimStart([char]0xFEFF) | ConvertFrom-Json -Depth 64
}

# =====================================================================================
# Microsoft Graph I/O (messages and the data file). All requests go through
# Invoke-EvergreenGraph, which adds the token and retries throttling.
# =====================================================================================

function Invoke-EvergreenGraph {
    param(
        [Parameter(Mandatory)][string]$Uri,
        [string]$Method = 'GET',
        $Body,
        [string]$ContentType,
        [hashtable]$Headers = @{},
        [int[]]$AllowStatus = @()
    )
    if (-not $script:GetGraphToken) { throw 'Not connected. Connect-Evergreen must run first.' }
    if ($Uri -notmatch '^https://') { $Uri = "https://graph.microsoft.com/v1.0/$($Uri.TrimStart('/'))" }
    for ($attempt = 1; ; $attempt++) {
        $h = @{ Authorization = "Bearer $(& $script:GetGraphToken)" }
        foreach ($k in $Headers.Keys) { $h[$k] = $Headers[$k] }
        $params = @{ Uri = $Uri; Method = $Method; Headers = $h; SkipHttpErrorCheck = $true; UseBasicParsing = $true }
        if ($PSBoundParameters.ContainsKey('Body')) { $params.Body = $Body }
        if ($ContentType) { $params.ContentType = $ContentType }
        $resp = Invoke-WebRequest @params
        $code = [int]$resp.StatusCode
        if ($code -in 429, 503, 504 -and $attempt -lt 6) {
            $wait = 5 * $attempt
            if ($resp.Headers.ContainsKey('Retry-After')) { $wait = [int](@($resp.Headers['Retry-After'])[0]) }
            Write-Verbose "Graph $code on $Method $Uri - retrying in $wait s"
            Start-Sleep -Seconds ([Math]::Min($wait, 120))
            continue
        }
        if ($code -ge 400 -and $code -notin $AllowStatus) {
            $hint = if ($code -notin 401, 403) { '' }
                elseif ($Uri -match 'serviceAnnouncement') { ' (the identity needs ServiceMessage.Read.All; app-only sign-in needs it as an application permission with admin consent - see docs/publish-evergreen.md)' }
                else { ' (the identity can''t reach the data file. Scheduled identities are granted it by -Install -SyncAppId; see docs/publish-evergreen.md)' }
            throw "Graph $Method $Uri failed: HTTP $code$hint $($resp.Content)"
        }
        $text = if ($resp.Content -is [byte[]]) { [Text.Encoding]::UTF8.GetString($resp.Content) } else { [string]$resp.Content }
        return [pscustomobject]@{ StatusCode = $code; Headers = $resp.Headers; Text = $text }
    }
}

function Get-EvergreenGraphCollection {
    <# Every item of a Graph collection. For serviceAnnouncement/messages, $top caps the TOTAL
       returned (no @odata.nextLink beyond it), so asking for pages of 100 silently returned only
       100 messages. This asks for large chunks, follows any nextLink Graph does send, and also
       steps on with $skip while a chunk comes back full - so it works whichever way Graph pages.
       Items are de-duplicated by id. #>
    param([Parameter(Mandatory)][string]$Uri, [int]$PageSize = 999, [int]$MaxRequests = 200)
    $sep = if ($Uri.Contains('?')) { '&' } else { '?' }
    $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    $requests = 0
    for ($skip = 0; ; $skip += $PageSize) {
        $next = "$Uri$sep`$top=$PageSize&`$skip=$skip"
        $new = 0
        while ($next) {
            if (++$requests -gt $MaxRequests) { throw "Stopped after $MaxRequests Graph requests while listing $Uri." }
            $page = Read-EvergreenJsonText (Invoke-EvergreenGraph -Uri $next).Text
            foreach ($v in @($page.value)) {
                if ($null -eq $v) { continue }
                $key = if ($v.PSObject.Properties.Name -contains 'id') { [string]$v.id } else { [guid]::NewGuid().ToString() }
                if ($seen.Add($key)) { $new++; $v }
            }
            $next = if ($page.PSObject.Properties.Name -contains '@odata.nextLink') { $page.'@odata.nextLink' } else { $null }
        }
        if ($new -lt $PageSize) { break }   # a short (or all-duplicate) chunk means we have everything
    }
}

function Get-EvergreenMessageIndex {
    <# Light listing (no bodies). Falls back to $null if $select isn't honored, in which case
       the caller does a full pull. #>
    try {
        @(Get-EvergreenGraphCollection -Uri 'admin/serviceAnnouncement/messages?$select=id,lastModifiedDateTime,services')
    } catch {
        Write-Verbose "Index listing failed, falling back to a full pull: $_"
        $null
    }
}

function Get-EvergreenMessageList {
    @(Get-EvergreenGraphCollection -Uri 'admin/serviceAnnouncement/messages')
}

function Get-EvergreenOneMessage {
    param([Parameter(Mandatory)][string]$Id)
    Read-EvergreenJsonText (Invoke-EvergreenGraph -Uri "admin/serviceAnnouncement/messages/$([Uri]::EscapeDataString($Id))").Text
}

# =====================================================================================
# The data file - read, conditional write and publish through SharePoint's REST API, with the
# token from the PnP connection (the same API behind Add-PnPFile and File.Publish). Works for any
# library, including Site Pages, which Microsoft Graph doesn't expose.
# =====================================================================================

function Invoke-EvergreenSharePoint {
    <# One SharePoint REST call with the PnP connection's token. Retries throttling (429/503). #>
    param(
        [Parameter(Mandatory)][string]$Uri,
        [string]$Method = 'GET',
        $Body,
        [string]$ContentType,
        [hashtable]$Headers = @{},
        [int[]]$AllowStatus = @()
    )
    if (-not $script:GetSharePointToken) { throw 'Not connected. Connect-Evergreen must run first.' }
    for ($attempt = 1; ; $attempt++) {
        $h = @{ Authorization = "Bearer $(& $script:GetSharePointToken)"; Accept = 'application/json;odata=nometadata' }
        foreach ($k in $Headers.Keys) { $h[$k] = $Headers[$k] }
        $params = @{ Uri = $Uri; Method = $Method; Headers = $h; SkipHttpErrorCheck = $true; UseBasicParsing = $true }
        if ($PSBoundParameters.ContainsKey('Body')) { $params.Body = $Body }
        if ($ContentType) { $params.ContentType = $ContentType }
        $resp = Invoke-WebRequest @params
        $code = [int]$resp.StatusCode
        if ($code -in 429, 503 -and $attempt -lt 6) {
            $wait = 5 * $attempt
            if ($resp.Headers.ContainsKey('Retry-After')) { $wait = [int](@($resp.Headers['Retry-After'])[0]) }
            Start-Sleep -Seconds ([Math]::Min($wait, 120))
            continue
        }
        if ($code -ge 400 -and $code -notin $AllowStatus) {
            $hint = if ($code -in 401, 403) { ' (the signed-in identity needs Write on this site; app-only sign-in also needs SharePoint''s Sites.Selected permission - see docs/publish-evergreen.md)' } else { '' }
            throw "SharePoint $Method $Uri failed: HTTP $code$hint $($resp.Content)"
        }
        $text = if ($resp.Content -is [byte[]]) { [Text.Encoding]::UTF8.GetString($resp.Content) } else { [string]$resp.Content }
        return [pscustomobject]@{ StatusCode = $code; Headers = $resp.Headers; Text = $text }
    }
}

function Get-EvergreenFileLocation {
    <# Where the data file lives: the site's REST root and server-relative folder and file paths. #>
    param([Parameter(Mandatory)][string]$SiteUrl, [Parameter(Mandatory)][string]$LibraryName, [Parameter(Mandatory)][string]$FileName)
    $site = $SiteUrl.TrimEnd('/')
    $folder = ([Uri]$site).AbsolutePath.TrimEnd('/') + '/' + $LibraryName.Trim('/')
    $enc = { param($path) [Uri]::EscapeDataString($path.Replace("'", "''")) }
    [pscustomobject]@{
        Kind     = 'SharePoint'
        Api      = "$site/_api/web"
        Folder   = $folder
        File     = "$folder/$FileName"
        FileApi  = "$site/_api/web/GetFileByServerRelativePath(decodedurl='$(& $enc "$folder/$FileName")')"
        AddApi   = "$site/_api/web/GetFolderByServerRelativePath(decodedurl='$(& $enc $folder)')/Files/AddUsingPath(decodedurl='$(& $enc $FileName)',overwrite=true)"
        Url      = "$site/$($LibraryName.Trim('/'))/$FileName"
        FileName = $FileName
    }
}

function Test-EvergreenNeedsPublish {
    <# True when site readers can't see the latest content yet: SharePoint file Level 2 (draft
       minor version) or 255 (checked out). Level 1 is published; libraries without minor
       versions always report 1. #>
    param($Level)
    return ($null -ne $Level -and "$Level" -ne '' -and [int]$Level -ne 1)
}

function Read-EvergreenFile {
    <# Returns Exists, ETag, NeedsPublish and Document. The ETag is read BEFORE the content, so a
       write by anyone after this point changes it and the conditional write fails safely. #>
    param([Parameter(Mandatory)]$Location)
    if ($Location.Kind -eq 'Graph') { return Read-EvergreenGraphFile -Location $Location }
    $meta = Invoke-EvergreenSharePoint -Uri "$($Location.FileApi)?`$select=ETag,Level" -AllowStatus 404
    if ($meta.StatusCode -eq 404) { return [pscustomobject]@{ Exists = $false; ETag = $null; Document = $null; NeedsPublish = $false } }
    $info = Read-EvergreenJsonText $meta.Text
    $content = Invoke-EvergreenSharePoint -Uri "$($Location.FileApi)/`$value"
    $doc = $null
    try { $doc = Read-EvergreenJsonText $content.Text } catch { Write-Warning "Existing $($Location.FileName) is not valid JSON; it will be rebuilt." }
    [pscustomobject]@{ Exists = $true; ETag = $info.ETag; Document = $doc; NeedsPublish = (Test-EvergreenNeedsPublish $info.Level) }
}

function Write-EvergreenFile {
    <# Writes the JSON. With -ETag it replaces the file only if it is unchanged since it was read
       (IF-MATCH; HTTP 412 otherwise). Without -ETag it creates or overwrites the file.
       Returns $true on success, $false on a 412 conflict. #>
    param([Parameter(Mandatory)]$Location, [Parameter(Mandatory)][string]$Json, [string]$ETag)
    if ($Location.Kind -eq 'Graph') { return Write-EvergreenGraphFile -Location $Location -Json $Json -ETag $ETag }
    $bytes = [Text.Encoding]::UTF8.GetBytes($Json)
    if ($ETag) {
        $resp = Invoke-EvergreenSharePoint -Method POST -Uri "$($Location.FileApi)/`$value" -Body $bytes `
            -ContentType 'application/octet-stream' -Headers @{ 'X-HTTP-Method' = 'PUT'; 'IF-MATCH' = $ETag } -AllowStatus 412
        return $resp.StatusCode -ne 412
    }
    [void](Invoke-EvergreenSharePoint -Method POST -Uri $Location.AddApi -Body $bytes -ContentType 'application/octet-stream')
    return $true
}

function Publish-EvergreenFile {
    <# Makes the data file visible to site readers. Site Pages keeps draft (minor) versions, so a
       written file stays an unpublished draft until it is published as a major version - the
       step the TenantRain dashboard does after Add-PnPFile. Checks the result by reading the
       file's level back. Returns NotNeeded, Published or Draft; Draft also writes a warning. #>
    param([Parameter(Mandatory)]$Location)
    # A TenantRainData-style library keeps no drafts: every write is already what readers see.
    if ($Location.Kind -eq 'Graph') { return 'NotNeeded' }
    $level = { (Read-EvergreenJsonText (Invoke-EvergreenSharePoint -Uri "$($Location.FileApi)?`$select=Level").Text).Level }
    $now = & $level
    if (-not (Test-EvergreenNeedsPublish $now)) { return 'NotNeeded' }

    $comment = [Uri]::EscapeDataString("Published by Publish-Evergreen.ps1 $(Get-EvergreenVersion)".Replace("'", "''"))
    $why = 'it stayed a draft'
    try {
        if ([int]$now -eq 255) {   # checked out (libraries that require check-out): major check-in
            [void](Invoke-EvergreenSharePoint -Method POST -Uri "$($Location.FileApi)/CheckIn(comment='$comment',checkintype=1)")
        }
        if (Test-EvergreenNeedsPublish (& $level)) {
            [void](Invoke-EvergreenSharePoint -Method POST -Uri "$($Location.FileApi)/Publish(comment='$comment')")
        }
        if (-not (Test-EvergreenNeedsPublish (& $level))) { return 'Published' }
    } catch {
        $why = $_.Exception.Message
    }
    Write-Warning ("$($Location.FileName) was written but is still a draft ($why). Site readers - the dashboard and Truffle - see " +
        "the previous published version until it is published. Publish it in the library, or see docs/publish-evergreen.md " +
        "(Keeping the data file in Site Pages).")
    return 'Draft'
}

# =====================================================================================
# The data file in its own library (default TenantRainData) - through Microsoft Graph, by drive
# and item id. That's what a file-only grant (Files.SelectedOperations.Selected) covers, so the
# scheduled identity needs access to this one file and nothing else. Site Pages, which Graph
# doesn't expose, keeps using the SharePoint REST functions above.
# =====================================================================================

function Get-EvergreenDataLocation {
    <# Where the data file lives and how to reach it. Site Pages: SharePoint REST. Any other
       library: Graph, resolved on first use (see Resolve-EvergreenGraphLocation). -DataFileId
       ('<drive id>/<item id>', printed by -Install) skips the lookup. #>
    param([Parameter(Mandatory)][string]$SiteUrl, [Parameter(Mandatory)][string]$LibraryName,
          [Parameter(Mandatory)][string]$FileName, [string]$DataFileId)
    if ($LibraryName.Trim('/') -eq 'SitePages') {
        return Get-EvergreenFileLocation -SiteUrl $SiteUrl -LibraryName $LibraryName -FileName $FileName
    }
    $site = $SiteUrl.TrimEnd('/')
    $driveId = $null; $itemId = $null
    if ($DataFileId) {
        # Quotes typed into a scheduled task's arguments reach -File literally: ignore them.
        $parts = $DataFileId.Trim().Trim("'", '"').Trim() -split '/'
        if ($parts.Count -ne 2 -or -not $parts[0] -or -not $parts[1]) {
            throw "-DataFileId must look like '<drive id>/<item id>', as printed by -Install. Got '$DataFileId'."
        }
        $driveId, $itemId = $parts
    }
    [pscustomobject]@{
        Kind = 'Graph'; SiteUrl = $site; LibraryName = $LibraryName.Trim('/'); FileName = $FileName
        Url = "$site/$($LibraryName.Trim('/'))/$FileName"
        SiteId = $null; DriveId = $driveId; ItemId = $itemId; Resolved = [bool]$DataFileId
    }
}

function ConvertTo-EvergreenShareToken {
    <# Graph's /shares id for an absolute URL: 'u!' + unpadded base64url. #>
    param([Parameter(Mandatory)][string]$Url)
    'u!' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Url)).TrimEnd('=').Replace('/', '_').Replace('+', '-')
}

function Resolve-EvergreenGraphLocation {
    <# Fills in DriveId and ItemId (ItemId stays $null if the file doesn't exist yet).
       1. Through the site: works for anyone with access to the site (you, during -Install).
       2. Through the file's URL (/shares): works for an identity granted only this file.
       If neither works, the identity needs -DataFileId. #>
    param([Parameter(Mandatory)]$Location)
    if ($Location.Resolved) { return }
    $uri = [Uri]$Location.SiteUrl
    $siteProblem = $null
    try {
        $site = Read-EvergreenJsonText (Invoke-EvergreenGraph -Uri "sites/$($uri.Host):$($uri.AbsolutePath.TrimEnd('/'))?`$select=id").Text
        $Location.SiteId = $site.id
        $drives = @((Read-EvergreenJsonText (Invoke-EvergreenGraph -Uri "sites/$($site.id)/drives?`$select=id,name,webUrl").Text).value)
        $want = $Location.LibraryName
        $drive = $drives | Where-Object { ([string]$_.webUrl).TrimEnd('/') -like "*/$want" -or $_.name -eq $want } | Select-Object -First 1
        if (-not $drive) {
            throw "Library '$want' not found on $($Location.SiteUrl). Run -Install (it creates it), or pass -LibraryName."
        }
        $Location.DriveId = $drive.id
        $item = Invoke-EvergreenGraph -Uri "drives/$($drive.id)/root:/$([Uri]::EscapeDataString($Location.FileName))?`$select=id" -AllowStatus 404
        if ($item.StatusCode -ne 404) { $Location.ItemId = (Read-EvergreenJsonText $item.Text).id }
        $Location.Resolved = $true
        return
    } catch {
        if ($_.Exception.Message -like "Library '*") { throw }
        $siteProblem = $_.Exception.Message
    }
    try {
        $item = Read-EvergreenJsonText (Invoke-EvergreenGraph -Uri "shares/$(ConvertTo-EvergreenShareToken $Location.Url)/driveItem?`$select=id,parentReference").Text
        $Location.DriveId = $item.parentReference.driveId
        $Location.ItemId = $item.id
        $Location.Resolved = $true
    } catch {
        throw ("Can't find $($Location.Url) with this identity. If it was granted only the data file, pass -DataFileId " +
               "'<drive id>/<item id>' as printed by -Install. Site lookup: $siteProblem. File lookup: $($_.Exception.Message)")
    }
}

function Read-EvergreenGraphFile {
    param([Parameter(Mandatory)]$Location)
    Resolve-EvergreenGraphLocation -Location $Location
    $missing = [pscustomobject]@{ Exists = $false; ETag = $null; Document = $null; NeedsPublish = $false }
    if (-not $Location.ItemId) { return $missing }
    $item = "drives/$($Location.DriveId)/items/$($Location.ItemId)"
    $meta = Invoke-EvergreenGraph -Uri "$($item)?`$select=id,eTag" -AllowStatus 404
    if ($meta.StatusCode -eq 404) { $Location.ItemId = $null; return $missing }
    $info = Read-EvergreenJsonText $meta.Text
    $content = Invoke-EvergreenGraph -Uri "$item/content"
    $doc = $null
    try { $doc = Read-EvergreenJsonText $content.Text } catch { Write-Warning "Existing $($Location.FileName) is not valid JSON; it will be rebuilt." }
    [pscustomobject]@{ Exists = $true; ETag = $info.eTag; Document = $doc; NeedsPublish = $false }
}

function Write-EvergreenGraphFile {
    <# Same contract as Write-EvergreenFile: $true when written, $false on a 412 (someone else
       wrote it since it was read). Small files go in one request; large ones (over 4 MB) through
       an upload session. Creating the file needs access to the library, so only -Install and
       runs with site access can create it; a file-only identity can only update it. #>
    param([Parameter(Mandatory)]$Location, [Parameter(Mandatory)][string]$Json, [string]$ETag,
          [int]$SimpleUploadLimit = 4MB, [int]$ChunkSize = 10 * 320KB)
    Resolve-EvergreenGraphLocation -Location $Location
    $bytes = [Text.Encoding]::UTF8.GetBytes($Json)
    $headers = @{}
    if ($ETag) { $headers['If-Match'] = $ETag }
    $target = if ($Location.ItemId) { "drives/$($Location.DriveId)/items/$($Location.ItemId)" }
              else { "drives/$($Location.DriveId)/root:/$([Uri]::EscapeDataString($Location.FileName)):" }

    if ($bytes.Length -le $SimpleUploadLimit) {
        $resp = Invoke-EvergreenGraph -Method PUT -Uri "$target/content" -Body $bytes -ContentType 'application/json' -Headers $headers -AllowStatus 412
        if ($resp.StatusCode -eq 412) { return $false }
        $Location.ItemId = (Read-EvergreenJsonText $resp.Text).id
        return $true
    }

    $session = Invoke-EvergreenGraph -Method POST -Uri "$target/createUploadSession" -Headers $headers -AllowStatus 412 `
        -ContentType 'application/json' -Body '{"item":{"@microsoft.graph.conflictBehavior":"replace"}}'
    if ($session.StatusCode -eq 412) { return $false }
    $uploadUrl = (Read-EvergreenJsonText $session.Text).uploadUrl
    for ($start = 0; $start -lt $bytes.Length; $start += $ChunkSize) {
        $end = [Math]::Min($start + $ChunkSize, $bytes.Length) - 1
        $chunk = [byte[]]::new($end - $start + 1)
        [Array]::Copy($bytes, $start, $chunk, 0, $chunk.Length)
        # The upload URL carries its own authorization; Graph rejects a bearer token on it.
        $r = Send-EvergreenUploadChunk -Uri $uploadUrl -Chunk $chunk -Range "bytes $start-$end/$($bytes.Length)"
        if ($r.StatusCode -eq 412) { return $false }
        if ($r.StatusCode -ge 400) { throw "Upload of $($Location.FileName) failed at bytes $($start)-$($end): HTTP $($r.StatusCode) $($r.Text)" }
        if ($r.StatusCode -in 200, 201) { $Location.ItemId = (Read-EvergreenJsonText $r.Text).id }
    }
    return $true
}

function Send-EvergreenUploadChunk {
    param([Parameter(Mandatory)][string]$Uri, [Parameter(Mandatory)][byte[]]$Chunk, [Parameter(Mandatory)][string]$Range)
    $resp = Invoke-WebRequest -Uri $Uri -Method PUT -Body $Chunk -Headers @{ 'Content-Range' = $Range } `
        -ContentType 'application/octet-stream' -SkipHttpErrorCheck -UseBasicParsing
    $text = if ($resp.Content -is [byte[]]) { [Text.Encoding]::UTF8.GetString($resp.Content) } else { [string]$resp.Content }
    [pscustomobject]@{ StatusCode = [int]$resp.StatusCode; Text = $text }
}

function Test-EvergreenAppGrant {
    <# True if a Graph permissions listing already gives this app write (or more). #>
    param($Permissions, [Parameter(Mandatory)][string]$AppId)
    foreach ($perm in @($Permissions)) {
        if ($null -eq $perm) { continue }
        $apps = foreach ($who in 'grantedToV2', 'grantedTo') {
            if ($perm.PSObject.Properties.Name -contains $who -and $perm.$who -and $perm.$who.PSObject.Properties.Name -contains 'application') { $perm.$who.application }
        }
        if ($perm.PSObject.Properties.Name -contains 'grantedToIdentitiesV2') { $apps = @($apps) + @($perm.grantedToIdentitiesV2 | ForEach-Object { $_.application }) }
        if (@($apps | Where-Object { $_ -and $_.id -eq $AppId }).Count -and
            @($perm.roles | Where-Object { $_ -in 'write', 'owner', 'fullcontrol', 'manage' }).Count) { return $true }
    }
    return $false
}

function Grant-EvergreenSyncAccess {
    <# Gives the scheduled identity Write on exactly what it needs.
         File    (default) - the data file only. App permission: Files.SelectedOperations.Selected (Graph).
         Library - the data file's library. App permission: Lists.SelectedOperations.Selected (Graph).
         Site    - the whole site. App permission: Sites.Selected (Graph, plus SharePoint for Site Pages).
       Safe to re-run: an existing grant is left alone. Returns what was granted. #>
    [CmdletBinding(SupportsShouldProcess)]
    param([Parameter(Mandatory)]$Location, [Parameter(Mandatory)][string]$AppId, [string]$DisplayName = 'TenantRain CE sync',
          [ValidateSet('File', 'Library', 'Site')][string]$Scope = 'File')
    if ($Location.Kind -ne 'Graph' -and $Scope -ne 'Site') {
        throw "A $($Scope.ToLower())-only grant needs the data file in its own library (default TenantRainData). Site Pages can only be granted with -SyncScope Site."
    }
    $body = @{ roles = @('write'); grantedTo = @{ application = @{ id = $AppId; displayName = $DisplayName } } } | ConvertTo-Json -Depth 5 -Compress
    switch ($Scope) {
        'File' {
            Resolve-EvergreenGraphLocation -Location $Location
            if (-not $Location.ItemId) { throw "$($Location.Url) doesn't exist yet, so it can't be granted. Run -Install, which creates it first." }
            $perms = "drives/$($Location.DriveId)/items/$($Location.ItemId)/permissions"
            $what = $Location.Url
        }
        'Library' {
            Resolve-EvergreenGraphLocation -Location $Location
            if (-not $Location.SiteId) { throw "Couldn't look up the site of $($Location.Url)." }
            $list = Read-EvergreenJsonText (Invoke-EvergreenGraph -Uri "drives/$($Location.DriveId)/list?`$select=id").Text
            $perms = "sites/$($Location.SiteId)/lists/$($list.id)/permissions"
            $what = "$($Location.SiteUrl)/$($Location.LibraryName)"
        }
        'Site' {
            $site = if ($Location.Kind -eq 'Graph') { $Location.SiteUrl } else { $Location.Url -replace '/[^/]+/[^/]+$', '' }
            if ($PSCmdlet.ShouldProcess($AppId, "Grant Write on $site (the whole site)")) {
                $grant = Get-Command Grant-PnPEntraIDAppSitePermission, Grant-PnPAzureADAppSitePermission -ErrorAction SilentlyContinue | Select-Object -First 1
                & $grant -AppId $AppId -DisplayName $DisplayName -Site $site -Permissions Write | Out-Null
            }
            return [pscustomobject]@{ Scope = 'Site'; Target = $site; Status = 'Granted' }
        }
    }
    # Granting an application on a file or list is newer than site grants; if v1.0 doesn't take it,
    # the same request goes to beta.
    $api = 'v1.0'
    $existing = Invoke-EvergreenGraph -Uri "https://graph.microsoft.com/$api/$perms" -AllowStatus 400, 404
    if ($existing.StatusCode -in 400, 404) {
        $api = 'beta'
        $existing = Invoke-EvergreenGraph -Uri "https://graph.microsoft.com/$api/$perms" -AllowStatus 404
    }
    if ($existing.StatusCode -ne 404 -and (Test-EvergreenAppGrant -Permissions (Read-EvergreenJsonText $existing.Text).value -AppId $AppId)) {
        return [pscustomobject]@{ Scope = $Scope; Target = $what; Status = 'AlreadyGranted' }
    }
    if ($PSCmdlet.ShouldProcess($AppId, "Grant Write on $what only")) {
        $r = Invoke-EvergreenGraph -Method POST -Uri "https://graph.microsoft.com/$api/$perms" -Body $body -ContentType 'application/json' -AllowStatus 400
        if ($r.StatusCode -eq 400 -and $api -eq 'v1.0') {
            $r = Invoke-EvergreenGraph -Method POST -Uri "https://graph.microsoft.com/beta/$perms" -Body $body -ContentType 'application/json' -AllowStatus 400
        }
        if ($r.StatusCode -eq 400) { throw "Graph refused the grant on $($what): $($r.Text)" }
    }
    [pscustomobject]@{ Scope = $Scope; Target = $what; Status = 'Granted' }
}

# =====================================================================================
# Sync - read, merge, conditional write.
# =====================================================================================

function Get-EvergreenMergedDocument {
    <# Pulls from Graph and merges with -Existing. Returns the new document plus counts. #>
    param($ExistingDocument, [int]$DaysBack, [string[]]$Wanted, [switch]$Full, [DateTime]$NowUtc = [DateTime]::UtcNow,
          [int]$FullPullThreshold = 20)   # more changed messages than this -> one paged full pull
    $cutoff = $NowUtc.AddDays(-$DaysBack)
    $existing = @()
    if ($ExistingDocument -and -not $Full -and $ExistingDocument.schemaVersion -eq (Get-EvergreenSchemaVersion)) {
        $existing = @($ExistingDocument.messages | ForEach-Object { ConvertTo-EvergreenStoredMessage $_ })
    }

    $index = if ($Full) { $null } else { Get-EvergreenMessageIndex }
    $all = $null
    if ($null -eq $index) {
        $all = Get-EvergreenMessageList
        $index = $all
    }
    $changes = Get-EvergreenChangeSet -Existing $existing -Index $index -CutoffUtc $cutoff -Wanted $Wanted

    $fetched = [Collections.Generic.List[object]]::new()
    if ($changes.ToFetch.Count -gt 0) {
        if ($null -eq $all -and $changes.ToFetch.Count -gt $FullPullThreshold) { $all = Get-EvergreenMessageList }
        if ($null -ne $all) {
            $want = [Collections.Generic.HashSet[string]]::new([string[]]$changes.ToFetch)
            foreach ($g in $all) { if ($want.Contains([string]$g.id)) { $fetched.Add($g) } }
        } else {
            foreach ($id in $changes.ToFetch) { $fetched.Add((Get-EvergreenOneMessage -Id $id)) }
        }
    }
    $converted = foreach ($g in $fetched) { ConvertFrom-GraphMessage -Message $g -Wanted $Wanted }
    $messages = @($changes.Keep) + @($converted | Where-Object { $_ })

    $generated = ConvertTo-EvergreenDate $NowUtc
    $existingDoc = $null
    if ($ExistingDocument) { $existingDoc = ConvertTo-EvergreenDocument -Messages $existing -Generated $generated -DaysBack $DaysBack }
    [pscustomobject]@{
        Document = ConvertTo-EvergreenDocument -Messages $messages -Generated $generated -DaysBack $DaysBack `
                       -Generator "Publish-Evergreen.ps1 $(Get-EvergreenVersion)"
        Existing = $existingDoc
        Added    = $changes.Added
        Updated  = $changes.Updated
        Removed  = $changes.Removed.Count
    }
}

function Sync-Evergreen {
    <# The scheduled run. Returns a summary object. #>
    [CmdletBinding(SupportsShouldProcess)]
    param([Parameter(Mandatory)][string]$SiteUrl, [Parameter(Mandatory)][string]$LibraryName,
          [Parameter(Mandatory)][string]$FileName, [int]$DaysBack, [string[]]$Wanted, [switch]$Full,
          [int]$MaxWriteAttempts = 3,   # retries when someone else wrote the file (HTTP 412)
          [DateTime]$NowUtc = [DateTime]::UtcNow, [string]$DataFileId, $Location)
    $where = if ($Location) { $Location } else { Get-EvergreenDataLocation -SiteUrl $SiteUrl -LibraryName $LibraryName -FileName $FileName -DataFileId $DataFileId }
    $location = $where.Url

    for ($attempt = 1; $attempt -le $MaxWriteAttempts; $attempt++) {
        $file = Read-EvergreenFile -Location $where
        $full = $Full -or -not $file.Exists -or -not $file.Document -or $file.Document.schemaVersion -ne (Get-EvergreenSchemaVersion)
        $r = Get-EvergreenMergedDocument -ExistingDocument $file.Document -DaysBack $DaysBack -Wanted $Wanted -Full:$full -NowUtc $NowUtc

        $summary = [pscustomobject]@{
            Status = ''; Added = $r.Added; Updated = $r.Updated; Removed = $r.Removed
            Total = $r.Document.meta.totalMessages; Location = $location; Publication = ''
        }
        if ($file.Exists -and $file.Document -and $r.Existing -and
            (Get-EvergreenContentHash $r.Document) -eq (Get-EvergreenContentHash $r.Existing) -and
            $file.Document.meta.daysBack -eq $DaysBack) {
            $summary.Status = 'Unchanged'
            # A previous run may have written a draft it couldn't publish: finish the job.
            $summary.Publication = if ($file.NeedsPublish -and $PSCmdlet.ShouldProcess($location, 'Publish evergreen.json')) {
                Publish-EvergreenFile -Location $where } else { 'NotNeeded' }
            return $summary
        }
        if (-not $PSCmdlet.ShouldProcess($location, 'Write evergreen.json')) {
            $summary.Status = 'WhatIf'
            return $summary
        }
        $etag = if ($file.Exists) { $file.ETag } else { $null }
        if (Write-EvergreenFile -Location $where -Json (ConvertTo-EvergreenJson $r.Document) -ETag $etag) {
            $summary.Status = if ($file.Exists) { 'Updated' } else { 'Created' }
            $summary.Publication = Publish-EvergreenFile -Location $where
            return $summary
        }
        Write-Warning "$FileName changed while syncing (attempt $attempt of $MaxWriteAttempts); re-reading."
    }
    throw "Gave up after $MaxWriteAttempts attempts: $FileName keeps changing under us."
}

function Publish-EvergreenDocument {
    <# Writes a whole document (sample / install), unconditionally replacing the file. #>
    [CmdletBinding(SupportsShouldProcess)]
    param([Parameter(Mandatory)]$Document, [Parameter(Mandatory)][string]$SiteUrl,
          [Parameter(Mandatory)][string]$LibraryName, [Parameter(Mandatory)][string]$FileName, [string]$DataFileId, $Location)
    $where = if ($Location) { $Location } else { Get-EvergreenDataLocation -SiteUrl $SiteUrl -LibraryName $LibraryName -FileName $FileName -DataFileId $DataFileId }
    $location = $where.Url
    $publication = ''
    if ($PSCmdlet.ShouldProcess($location, 'Write evergreen.json')) {
        [void](Write-EvergreenFile -Location $where -Json (ConvertTo-EvergreenJson $Document))
        $publication = Publish-EvergreenFile -Location $where
    }
    [pscustomobject]@{ Status = 'Created'; Added = $Document.meta.totalMessages; Updated = 0; Removed = 0
                       Total = $Document.meta.totalMessages; Location = $location; Publication = $publication }
}

# =====================================================================================
# Connection and one-time install (PnP.PowerShell).
# =====================================================================================

function Connect-Evergreen {
    param([Parameter(Mandatory)][string]$Url, [Parameter(Mandatory)][hashtable]$Auth)
    if (-not (Get-Module -ListAvailable -Name PnP.PowerShell)) {
        throw 'PnP.PowerShell is required: Install-Module PnP.PowerShell -Scope CurrentUser'
    }
    Import-Module PnP.PowerShell -ErrorAction Stop
    $p = @{ Url = $Url }
    switch ($Auth.Mode) {
        'ManagedIdentity' {
            $p.ManagedIdentity = $true
            if ($Auth.UserAssignedManagedIdentityClientId) { $p.UserAssignedManagedIdentityClientId = $Auth.UserAssignedManagedIdentityClientId }
        }
        'CertFile' {
            $p.ClientId = $Auth.ClientId; $p.Tenant = $Auth.TenantDomain; $p.CertificatePath = $Auth.CertificatePath
            if ($Auth.CertificatePassword) { $p.CertificatePassword = $Auth.CertificatePassword }
        }
        'CertStore' { $p.ClientId = $Auth.ClientId; $p.Tenant = $Auth.TenantDomain; $p.Thumbprint = $Auth.Thumbprint }
        'Device'    { $p.ClientId = $Auth.ClientId; $p.Tenant = $Auth.TenantDomain; $p.DeviceLogin = $true }
        default {
            if (-not $Auth.ClientId) { throw 'Interactive sign-in needs -ClientId (your Entra app registration). See docs/publish-evergreen.md.' }
            $p.ClientId = $Auth.ClientId; $p.Interactive = $true
        }
    }
    Connect-PnPOnline @p
    $script:GetGraphToken = { Get-PnPAccessToken -ResourceTypeName Graph }
    $script:GetSharePointToken = { Get-PnPAccessToken -ResourceTypeName SharePoint }
}

function Test-EvergreenGraphOnly {
    <# Local output (-OutFile / -OutHtml) with no app registration of your own: sign in through
       Microsoft Graph PowerShell instead of PnP. #>
    param([Parameter(Mandatory)][hashtable]$Auth)
    $Auth.Mode -in 'Interactive', 'Device' -and -not $Auth.ClientId
}

function Connect-EvergreenGraph {
    <# Delegated sign-in with Microsoft Graph PowerShell's own app registration, asking only for
       ServiceMessage.Read.All (read Message Center). Nothing in SharePoint is touched. #>
    param([Parameter(Mandatory)][hashtable]$Auth)
    if (-not (Get-Module -ListAvailable -Name Microsoft.Graph.Authentication)) {
        throw 'Microsoft.Graph.Authentication is required: Install-Module Microsoft.Graph.Authentication -Scope CurrentUser'
    }
    Import-Module Microsoft.Graph.Authentication -ErrorAction Stop
    $p = @{ Scopes = 'ServiceMessage.Read.All'; NoWelcome = $true }
    if ($Auth.TenantDomain) { $p.TenantId = $Auth.TenantDomain }
    if ($Auth.Mode -eq 'Device') { $p.UseDeviceCode = $true }
    Connect-MgGraph @p
    # Microsoft Graph PowerShell doesn't hand out its token directly; it is on the request of a
    # Message Center read (which also checks the permission up front). Refreshed every 30 minutes.
    $script:EvergreenMgToken = $null
    $script:GetGraphToken = {
        if (-not $script:EvergreenMgToken -or [DateTime]::UtcNow -gt $script:EvergreenMgToken.At.AddMinutes(30)) {
            $r = Invoke-MgGraphRequest -Method GET -OutputType HttpResponseMessage `
                -Uri 'https://graph.microsoft.com/v1.0/admin/serviceAnnouncement/messages?$top=1&$select=id'
            $script:EvergreenMgToken = @{ Value = $r.RequestMessage.Headers.Authorization.Parameter; At = [DateTime]::UtcNow }
        }
        $script:EvergreenMgToken.Value
    }
}

function Install-Evergreen {
    [CmdletBinding(SupportsShouldProcess)]
    param([Parameter(Mandatory)][string]$SiteUrl, [Parameter(Mandatory)][string]$LibraryName,
          [Parameter(Mandatory)][hashtable]$Auth, [string]$SiteTitle, [int]$MaxVersions,
          [string[]]$Readers, [string]$PageName = 'evergreen', [switch]$KeepSiteChrome)

    $root = ([Uri]$SiteUrl).GetLeftPart([UriPartial]::Authority)
    Write-Host "Connecting to $root ..." -ForegroundColor Cyan
    Connect-Evergreen -Url $root -Auth $Auth

    $existing = Get-PnPTenantSite -Identity $SiteUrl -ErrorAction SilentlyContinue
    if ($existing) {
        Write-Host "Site exists: $SiteUrl" -ForegroundColor DarkGray
    } elseif ($PSCmdlet.ShouldProcess($SiteUrl, 'Create communication site')) {
        Write-Host "Creating communication site $SiteUrl ..." -ForegroundColor Cyan
        New-PnPSite -Type CommunicationSite -Title $SiteTitle -Url $SiteUrl -Wait | Out-Null
    }

    Connect-Evergreen -Url $SiteUrl -Auth $Auth
    # The data file gets its own library (default TenantRainData): the scheduled identity can be
    # granted that one file, and the library keeps no drafts, so readers see every write at once.
    # Site Pages (before 0.2.5) already exists and is left as SharePoint set it.
    if (-not (Get-PnPList -Identity $LibraryName -ErrorAction SilentlyContinue)) {
        if ($PSCmdlet.ShouldProcess($LibraryName, 'Create document library')) {
            New-PnPList -Title $LibraryName -Template DocumentLibrary -Url $LibraryName | Out-Null
            Set-PnPList -Identity $LibraryName -EnableVersioning $true -MajorVersions $MaxVersions -EnableMinorVersions $false | Out-Null
            Write-Host "Created library $LibraryName (no drafts, version history capped at $MaxVersions)" -ForegroundColor Green
        }
    }

    if ($Readers.Count -gt 0) {
        $visitors = Get-PnPGroup -AssociatedVisitorGroup
        foreach ($r in $Readers) {
            $login = if ($r -eq 'Everyone') { "c:0-.f|rolemanager|spo-grid-all-users/$(Get-PnPTenantId)" } else { $r }
            if ($PSCmdlet.ShouldProcess($r, "Add to $($visitors.Title)")) {
                Add-PnPGroupMember -Group $visitors -LoginName $login
                Write-Host "Read access: $r" -ForegroundColor Green
            }
        }
    } else {
        Write-Host 'No readers added. Message Center is admin-only by default - grant site access deliberately (-Readers).' -ForegroundColor Yellow
    }

    if (-not $KeepSiteChrome) { Set-EvergreenSiteChrome -SiteUrl $SiteUrl }
    Install-EvergreenPage -SiteUrl $SiteUrl -PageName $PageName
}

function Set-EvergreenSiteChrome {
    <# Gives the dashboard the room: minimal site header, no site title, no site navigation, no
       footer (Settings > Change the look). Each setting is tried on its own; one that fails is
       reported with where to change it by hand. The SharePoint suite bar can't be hidden this
       way - see docs/publish-evergreen.md. Skip with -KeepSiteChrome. #>
    [CmdletBinding(SupportsShouldProcess)]
    param([Parameter(Mandatory)][string]$SiteUrl)
    $settings = @(
        @{ What = 'Minimal site header';  Command = 'Set-PnPWeb';    Params = @{ HeaderLayout = 'Minimal' };   Manual = 'Change the look > Header > Layout: Minimal' }
        @{ What = 'Hide the site title';  Command = 'Set-PnPWeb';    Params = @{ HideTitleInHeader = $true };  Manual = 'Change the look > Header > Site title visibility: Off' }
        @{ What = 'Hide site navigation'; Command = 'Set-PnPWeb';    Params = @{ QuickLaunchEnabled = $false }; Manual = 'Change the look > Navigation > Site navigation visibility: Off' }
        @{ What = 'Hide the site footer'; Command = 'Set-PnPFooter'; Params = @{ Enabled = $false };           Manual = 'Change the look > Footer > Enable: Off' }
    )
    foreach ($s in $settings) {
        if (-not $PSCmdlet.ShouldProcess($SiteUrl, $s.What)) { continue }
        try {
            $p = $s.Params
            & $s.Command @p -ErrorAction Stop | Out-Null
            Write-Host "$($s.What)" -ForegroundColor Green
        } catch {
            Write-Warning "Couldn't $($s.What.ToLower()) ($($_.Exception.Message)). In the site: Settings > $($s.Manual)."
        }
    }
}

function Install-EvergreenPage {
    <# SitePages/<PageName>.aspx as a full-page app hosting the Evergreen web part. Shared links
       (web part and Copilot) point here. Needs tenantrain-ce.sppkg deployed to the tenant app
       catalog first; without it, says so and carries on. Safe to re-run. #>
    [CmdletBinding(SupportsShouldProcess)]
    param([Parameter(Mandatory)][string]$SiteUrl, [string]$PageName = 'evergreen')
    $webPartId = Get-EvergreenWebPartId
    $pageUrl = "$($SiteUrl.TrimEnd('/'))/SitePages/$PageName.aspx"
    $hint = "Deploy tenantrain-ce.sppkg to the tenant app catalog (enable it for all sites), then run -Install again to create $pageUrl."
    try {
        $page = Get-PnPPage -Identity $PageName -ErrorAction SilentlyContinue
        if (-not $page) {
            if (-not $PSCmdlet.ShouldProcess($pageUrl, 'Create full-page app page')) { return }
            $page = Add-PnPPage -Name $PageName -Title 'Evergreen' -LayoutType SingleWebPartAppPage -ErrorAction Stop
            Write-Host "Created page $pageUrl" -ForegroundColor Green
        }
        $hasPart = @(Get-PnPPageComponent -Page $PageName -ErrorAction SilentlyContinue |
            Where-Object { [string]$_.WebPartId -eq $webPartId }).Count -gt 0
        if ($hasPart) {
            Write-Host "Page ready: $($pageUrl)?env=WebView" -ForegroundColor DarkGray
            return
        }
        if ($PSCmdlet.ShouldProcess($pageUrl, 'Add the Evergreen web part and publish')) {
            Add-PnPPageWebPart -Page $PageName -Component $webPartId -ErrorAction Stop | Out-Null
            Set-PnPPage -Identity $PageName -Publish -ErrorAction Stop | Out-Null
            Write-Host "Published $pageUrl with the Evergreen web part. Open it without SharePoint's bars: $($pageUrl)?env=WebView" -ForegroundColor Green
        }
    } catch {
        Write-Warning "Couldn't finish $pageUrl ($($_.Exception.Message)). $hint"
    }
}

# =====================================================================================
# Standalone HTML dashboard (-OutHtml): one self-contained file, the data embedded, no requests
# to anything once opened. Pure functions, so tests can render it without a tenant.
# =====================================================================================

function ConvertTo-EvergreenHtml {
    <# The whole dashboard as one HTML document. Message bodies stay as Microsoft sent them and are
       cleaned in the browser before display; a Content-Security-Policy with a per-file nonce
       means only the dashboard's own script runs. #>
    param([Parameter(Mandatory)]$Document, [string]$Title = 'Evergreen - M365 Message Center')
    # '<' can't occur outside JSON strings, so escaping it everywhere keeps '</script>' and
    # '<!--' in message text from ending the data block early.
    $json = (ConvertTo-EvergreenJson $Document).Replace('<', '\u003c')
    $nonce = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(18))
    $enc = { param([string]$t) [Net.WebUtility]::HtmlEncode($t) }
    $generator = "Publish-Evergreen.ps1 $(Get-EvergreenVersion)"
    # Data last: nothing inside it is ever treated as a placeholder.
    (Get-EvergreenHtmlTemplate).Replace('{{NONCE}}', $nonce).Replace('{{TITLE}}', (& $enc $Title)).
        Replace('{{GENERATOR}}', (& $enc $generator)).Replace('{{DATA}}', $json)
}

function Get-EvergreenHtmlTemplate {
@'
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-{{NONCE}}'; img-src https: data:; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="generator" content="{{GENERATOR}}">
<title>{{TITLE}}</title>
<style>
:root{--mast-h:60px;--font:"IBM Plex Sans","Segoe UI",system-ui,sans-serif;--mono:"IBM Plex Mono",Consolas,monospace;--bg:#F3F4F7;--card:#fff;--line:#E7E9EE;--line-2:#DDE0E7;--ink:#191B21;--ink-2:#585F6C;--ink-3:#949AA6;--accent:#4B57DE;--accent-2:#3E49C4;--accent-ink:#fff;--accent-soft:#EDEEFD;--accent-line:#D3D7FA;--chip:#F1F3F6;--badge:#EDEFF3;--badge-ink:#727984;--nav:#161A27;--nav-ink:#fff;--risk:#D9553B;--ok:#1FB574;--warn:#9a6a08;--sh-sm:0 1px 2px rgba(17,24,39,.05),0 1px 3px rgba(17,24,39,.04);--sh-pop:0 18px 44px rgba(17,24,39,.18),0 6px 14px rgba(17,24,39,.08);--r:8px}
html.dark{--bg:#0b1220;--card:#121b2c;--line:#1e2a3d;--line-2:#27354b;--ink:#e6eaf2;--ink-2:#a6b0c2;--ink-3:#6f7b90;--accent:#7c86ff;--accent-2:#9aa2ff;--accent-ink:#0b1220;--accent-soft:#1b2342;--accent-line:#2c3768;--chip:#18233a;--badge:#1a2538;--badge-ink:#9aa6ba;--nav:#0d1522;--sh-pop:0 18px 44px rgba(0,0,0,.5)}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;font-family:var(--font);font-size:14px;line-height:1.55;color:var(--ink);background:var(--bg);-webkit-font-smoothing:antialiased}
button{font:inherit;color:inherit}
.mast{position:sticky;top:0;z-index:50;background:var(--nav);color:var(--nav-ink);box-shadow:0 2px 8px rgba(0,0,0,.22)}
.mast-in{max-width:1460px;margin:0 auto;padding:0 24px;height:var(--mast-h);display:flex;align-items:center;gap:16px}
.logo{font-weight:700;font-size:1.25rem;letter-spacing:-.01em;white-space:nowrap}.logo span{color:#7ea6ff}
.div{width:1px;height:22px;background:rgba(255,255,255,.18)}
.app{display:flex;align-items:center;gap:8px;white-space:nowrap}.app b{font-size:1.05rem}.app small{opacity:.7;font-size:.8rem}
.pulse{width:9px;height:9px;border-radius:50%;background:#34c178}
.search{flex:1;max-width:520px;margin-left:auto;position:relative}
.search input{width:100%;height:36px;border-radius:7px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:var(--nav-ink);padding:0 12px 0 34px;font:inherit;outline:none}
.search input::placeholder{color:rgba(255,255,255,.55)}.search input:focus{border-color:#7ea6ff;background:rgba(255,255,255,.12)}
.search svg{position:absolute;left:11px;top:11px;opacity:.6}
.updated{font-size:.8rem;opacity:.75;white-space:nowrap}
.icon-btn{border:1px solid rgba(255,255,255,.18);background:transparent;color:var(--nav-ink);border-radius:7px;height:32px;padding:0 10px;cursor:pointer;font-size:.8rem}
.icon-btn:hover{background:rgba(255,255,255,.1)}
.layout{max-width:1460px;margin:0 auto;padding:20px 24px;display:flex;gap:20px;align-items:flex-start}
.rail{position:sticky;top:calc(var(--mast-h) + 20px);flex:0 0 262px;max-height:calc(100vh - var(--mast-h) - 40px);overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--sh-sm);padding:12px}
.rail h3{margin:14px 4px 6px;font-size:.7rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3)}.rail h3:first-child{margin-top:2px}
.seg{display:flex;background:var(--chip);border-radius:7px;padding:3px;gap:3px}
.seg button{flex:1;border:0;background:none;border-radius:5px;padding:4px 6px;font-size:.78rem;cursor:pointer;color:var(--ink-2)}
.seg button.on{background:var(--card);color:var(--ink);box-shadow:var(--sh-sm);font-weight:600}
.facet{display:flex;align-items:center;gap:8px;width:100%;border:0;background:none;padding:5px 6px;border-radius:6px;cursor:pointer;text-align:left;font-size:.84rem;color:var(--ink)}
.facet:hover{background:var(--chip)}.facet.on{background:var(--accent-soft);color:var(--accent);font-weight:600}
.facet .n{margin-left:auto;font-size:.72rem;color:var(--ink-3);font-variant-numeric:tabular-nums}
.facet .box{width:14px;height:14px;flex:none;border:1.5px solid var(--line-2);border-radius:4px}
.facet.on .box{background:var(--accent);border-color:var(--accent)}
.reset{margin-top:12px;width:100%;border:1px solid var(--line-2);background:var(--card);border-radius:7px;padding:7px;cursor:pointer;font-size:.84rem;color:var(--ink-2)}
.reset:hover{border-color:var(--accent);color:var(--accent)}
.main{flex:1;min-width:0}
.summary{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:12px 16px;margin-bottom:16px;box-shadow:var(--sh-sm);color:var(--ink-2)}
.summary b{color:var(--ink)}
.sample{display:inline-block;margin-left:8px;padding:1px 8px;border-radius:999px;font-size:.68rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;background:var(--warn);color:#fff}
.group{margin-bottom:18px}
.ghead{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;padding:6px 2px;cursor:pointer;font-size:1rem;font-weight:600;color:var(--ink);text-align:left}
.ghead .car{font-size:.7rem;color:var(--ink-3);transition:transform .12s}.group.closed .car{transform:rotate(-90deg)}
.ghead .n{font-size:.72rem;font-weight:600;background:var(--badge);color:var(--badge-ink);border-radius:999px;padding:1px 8px}
.group.closed .rows{display:none}
.row{display:block;width:100%;text-align:left;border:1px solid var(--line);background:var(--card);border-radius:var(--r);padding:11px 16px;margin-top:8px;cursor:pointer;box-shadow:var(--sh-sm)}
.row:hover{border-color:var(--accent-line)}.row.sel{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-soft)}
.r1{display:flex;align-items:center;gap:10px;min-width:0}
.mid{font-family:var(--mono);font-size:.76rem;color:var(--ink-3);flex:none}
.sev{width:8px;height:8px;border-radius:50%;background:var(--ok);flex:none}.sev.high{background:#e8a33d}.sev.critical{background:var(--risk)}
.ttl{font-weight:600;font-size:.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.r2{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-top:4px;font-size:.78rem;color:var(--ink-2)}
.act{color:var(--risk);font-weight:600}
.badge{display:inline-block;padding:1px 6px;border-radius:3px;font-size:.62rem;font-weight:700;letter-spacing:.03em;text-transform:uppercase;line-height:1.55;white-space:nowrap;background:var(--badge);color:var(--badge-ink);border:1px solid var(--line-2)}
.badge.major{background:var(--nav);color:#fff;border-color:var(--nav)}
.svc{display:inline-block;font-size:.68rem;font-weight:600;padding:1px 6px;border-radius:3px;background:var(--chip);color:var(--ink-2);border:1px solid var(--line-2)}
.empty{padding:40px 12px;text-align:center;color:var(--ink-3)}
.foot{margin:28px 0 8px;font-size:.74rem;color:var(--ink-3);text-align:center}
.scrim{position:fixed;inset:var(--mast-h) 0 0 0;background:rgba(17,20,28,.42);z-index:60}
.drawer{position:fixed;top:var(--mast-h);right:0;bottom:0;width:min(920px,96vw);background:var(--card);box-shadow:var(--sh-pop);z-index:61;display:flex;flex-direction:column}
.dhead{display:flex;align-items:flex-start;gap:12px;padding:14px 18px;border-bottom:1px solid var(--line)}
.dhead h2{margin:3px 0 0;font-size:1.05rem;line-height:1.3}
.dhead .tools{margin-left:auto;display:flex;gap:8px}
.btn{height:32px;border-radius:7px;border:1px solid var(--line-2);background:var(--card);color:var(--ink-2);padding:0 10px;cursor:pointer;font-size:.8rem;white-space:nowrap}
.btn:hover{border-color:var(--accent);color:var(--accent)}
.dbody{overflow-y:auto;padding:16px 18px 28px}
.facts{display:flex;flex-wrap:wrap;gap:6px 16px;margin-bottom:10px;font-size:.82rem;color:var(--ink-2)}.facts b{color:var(--ink);font-weight:600}
.open{display:inline-flex;margin:6px 0 14px;font-size:.86rem;color:var(--accent);text-decoration:none;font-weight:500}.open:hover{text-decoration:underline}
.body{font-size:.9rem;overflow-wrap:anywhere}.body img{max-width:100%;height:auto}.body a{color:var(--accent)}
.body table{border-collapse:collapse;max-width:100%;display:block;overflow-x:auto;margin:4px 0 12px;font-size:.82rem}
.body th,.body td{padding:7px 9px;border-bottom:1px solid var(--line-2);text-align:left;vertical-align:top}.body th{background:var(--chip)}
.body pre{max-width:100%;overflow-x:auto}.body code{font-family:var(--mono);font-size:.82em}
.toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--nav);color:#fff;padding:9px 16px;border-radius:22px;font-size:.8rem;font-weight:600;z-index:90;opacity:0;transition:opacity .18s;pointer-events:none}.toast.show{opacity:1}
[hidden]{display:none!important}
@media (max-width:900px){.layout{flex-direction:column;padding:12px}.rail{position:static;width:100%;flex:none;max-height:none}.mast-in{padding:0 12px;gap:10px}.app small,.updated,.div{display:none}}
@media print{.mast,.rail,.scrim,.drawer,.toast{display:none!important}.layout{display:block}.group.closed .rows{display:block}.row{break-inside:avoid;box-shadow:none}}
</style>
</head>
<body>
<header class="mast"><div class="mast-in">
  <div class="logo">tenant<span>Rain</span></div><div class="div"></div>
  <div class="app"><i class="pulse"></i><b>Evergreen</b><small>M365 Message Center</small></div>
  <label class="search"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="q" type="search" placeholder="Search messages..." aria-label="Search messages" autocomplete="off"></label>
  <span class="updated" id="updated"></span>
  <button class="icon-btn" id="theme" type="button" title="Light or dark">Dark</button>
</div></header>
<div class="layout">
  <aside class="rail" aria-label="Filters">
    <h3>Group by</h3><div class="seg" id="group"><button type="button" data-v="service">Service</button><button type="button" data-v="category">Category</button><button type="button" data-v="none">None</button></div>
    <h3>Sort</h3><div class="seg" id="sort"><button type="button" data-v="newest">Newest</button><button type="button" data-v="oldest">Oldest</button><button type="button" data-v="actby">Act by</button></div>
    <h3>Categories</h3><div id="tabs"></div>
    <h3>Services</h3><div id="services"></div>
    <button class="reset" id="reset" type="button">Reset filters</button>
  </aside>
  <main class="main">
    <div class="summary" id="summary"></div>
    <div id="list"></div>
    <footer class="foot" id="foot"></footer>
  </main>
</div>
<div class="scrim" id="scrim" hidden></div>
<section class="drawer" id="drawer" hidden role="dialog" aria-modal="true" aria-labelledby="dtitle">
  <div class="dhead"><div><div class="mid" id="did"></div><h2 id="dtitle"></h2></div>
    <div class="tools"><button class="btn" id="copy" type="button">Copy link</button><button class="btn" id="close" type="button" aria-label="Close">&#x2715;</button></div></div>
  <div class="dbody"><div class="facts" id="dfacts"></div><div id="dbadges"></div><a class="open" id="dopen" target="_blank" rel="noopener noreferrer">Open in the Microsoft 365 admin center &#x2197;</a><div class="body" id="dbody"></div></div>
</section>
<div class="toast" id="toast" role="status"></div>
<script type="application/json" id="evergreen-data">{{DATA}}</script>
<script nonce="{{NONCE}}">
(function () {
  'use strict';
  var doc = JSON.parse(document.getElementById('evergreen-data').textContent);
  var msgs = doc.messages || [];
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function day(s) { return s ? String(s).slice(0, 10) : ''; }
  function longDate(s) { var d = new Date(s); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); }
  var store = { get: function (k, d) { try { return localStorage.getItem('evg-html-' + k) || d; } catch (e) { return d; } },
                set: function (k, v) { try { localStorage.setItem('evg-html-' + k, v); } catch (e) { /* private mode */ } } };

  // Message bodies are HTML from Microsoft: keep a small set of tags and attributes, drop the rest.
  var KEEP = /^(P|BR|B|STRONG|I|EM|U|S|SUB|SUP|UL|OL|LI|A|CODE|PRE|BLOCKQUOTE|HR|H[1-6]|TABLE|THEAD|TBODY|TFOOT|TR|TH|TD|CAPTION|SPAN|DIV|IMG|DL|DT|DD)$/;
  var DROP = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|FORM|INPUT|BUTTON|TEXTAREA|SELECT|TEMPLATE|SVG|MATH|LINK|META|NOSCRIPT|FRAME|FRAMESET|BASE)$/;
  function clean(html) {
    var src = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html').body;
    var out = document.createDocumentFragment();
    (function walk(from, to) {
      for (var n = from.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) { to.appendChild(document.createTextNode(n.nodeValue)); continue; }
        if (n.nodeType !== 1 || DROP.test(n.tagName)) continue;
        if (!KEEP.test(n.tagName)) { walk(n, to); continue; }
        var c = document.createElement(n.tagName.toLowerCase());
        if (n.tagName === 'A') {
          var href = n.getAttribute('href') || '';
          if (/^(https?:|mailto:)/i.test(href.trim())) { c.setAttribute('href', href.trim()); c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener noreferrer'); }
        } else if (n.tagName === 'IMG') {
          var s = (n.getAttribute('src') || '').trim();
          if (!/^https:/i.test(s)) continue;
          c.setAttribute('src', s); c.setAttribute('alt', n.getAttribute('alt') || ''); c.setAttribute('loading', 'lazy');
        } else if (/^T[HD]$/.test(n.tagName)) {
          ['colspan', 'rowspan'].forEach(function (a) { var v = n.getAttribute(a); if (v && /^\d{1,3}$/.test(v)) c.setAttribute(a, v); });
        }
        walk(n, c); to.appendChild(c);
      }
    })(src, out);
    return out;
  }

  var tabDefs = (doc.tabDefs || []).filter(function (t) { return t.key !== 'all'; });
  var state = { q: '', tabs: [], services: [], group: store.get('group', 'service'), sort: store.get('sort', 'newest'), open: null, toggled: {} };
  // Groups start collapsed, as in the web part, also while searching or filtering: the headers
  // and counts show where the matches are. A click opens one; opening a message opens its group.
  function isOpen(key) { return !!state.toggled[key]; }
  // One category per message, the web part's rule (model.ts categoryOf).
  function categoryOf(m) {
    if (inTab(m, 'critical-high')) return 'Urgent';
    if (m.isMajor) return 'Major update';
    var tags = m.tags || [];
    if (tags.some(function (t) { return String(t).toLowerCase() === 'user impact'; })) return 'User impact';
    return tags.length ? String(tags[0]) : 'Uncategorized';
  }
  function groupKey(m) { return state.group === 'category' ? categoryOf(m) : m.service; }
  function inTab(m, key) {
    if (key === 'major') return !!m.isMajor;
    if (key === 'critical-high') return m.severity === 'high' || m.severity === 'critical' || !!m.actionRequired;
    return (m.tags || []).some(function (t) { return String(t).toLowerCase() === key; });
  }
  var hay = {};
  msgs.forEach(function (m) {
    var tmp = new DOMParser().parseFromString(m.body || '', 'text/html').body.textContent || '';
    hay[m.id] = [m.id, m.title, (m.services || []).join(' '), (m.tags || []).join(' '), tmp].join(' ').toLowerCase();
  });
  function matches(m, skip) {
    if (state.q) { var words = state.q.toLowerCase().split(/\s+/).filter(Boolean); for (var i = 0; i < words.length; i++) if (hay[m.id].indexOf(words[i]) < 0) return false; }
    if (skip !== 'tabs' && state.tabs.length && !state.tabs.some(function (k) { return inTab(m, k); })) return false;
    if (skip !== 'services' && state.services.length && !(m.services || []).some(function (s) { return state.services.indexOf(s) >= 0; })) return false;
    return true;
  }
  function sorted(list) {
    var by = state.sort;
    return list.slice().sort(function (a, b) {
      if (by === 'actby') {
        var x = a.actionRequired || '9999', y = b.actionRequired || '9999';
        if (x !== y) return x < y ? -1 : 1;
      }
      var c = (a.lastModified || '') < (b.lastModified || '') ? -1 : (a.lastModified || '') > (b.lastModified || '') ? 1 : 0;
      return by === 'oldest' ? c : -c;
    });
  }

  function seg(id, key) {
    Array.prototype.forEach.call($(id).children, function (b) {
      b.classList.toggle('on', b.getAttribute('data-v') === state[key]);
      b.onclick = function () { state[key] = b.getAttribute('data-v'); store.set(key, state[key]); render(); };
    });
  }
  function facets(container, items, key, count) {
    var box = $(container); box.textContent = '';
    items.forEach(function (it) {
      var on = state[key].indexOf(it.value) >= 0;
      var b = el('button', 'facet' + (on ? ' on' : '')); b.type = 'button'; b.setAttribute('aria-pressed', String(on));
      b.appendChild(el('i', 'box')); b.appendChild(el('span', null, it.label)); b.appendChild(el('span', 'n', String(count(it.value))));
      b.onclick = function () { var a = state[key], i = a.indexOf(it.value); if (i >= 0) a.splice(i, 1); else a.push(it.value); render(); };
      box.appendChild(b);
    });
  }

  function row(m) {
    var r = el('button', 'row' + (state.open === m.id ? ' sel' : '')); r.type = 'button';
    var r1 = el('div', 'r1'); r1.appendChild(el('span', 'mid', m.id)); r1.appendChild(el('i', 'sev ' + (m.severity || ''))); r1.appendChild(el('span', 'ttl', m.title));
    var r2 = el('div', 'r2');
    r2.appendChild(el('span', null, 'Published ' + day(m.start || m.lastModified) + ' \u00b7 Updated ' + day(m.lastModified)));
    if (m.actionRequired) r2.appendChild(el('span', 'act', 'Act by ' + day(m.actionRequired)));
    if (m.isMajor) r2.appendChild(el('span', 'badge major', 'Major'));
    (m.services || []).slice(0, 3).forEach(function (s) { r2.appendChild(el('span', 'svc', s)); });
    r.appendChild(r1); r.appendChild(r2);
    r.onclick = function () { openMsg(m.id); };
    return r;
  }

  function render() {
    seg('group', 'group'); seg('sort', 'sort');
    facets('tabs', tabDefs.map(function (t) { return { value: t.key, label: t.label }; }), 'tabs',
      function (k) { return msgs.filter(function (m) { return matches(m, 'tabs') && inTab(m, k); }).length; });
    facets('services', (doc.services || []).map(function (s) { return { value: s, label: s }; }), 'services',
      function (s) { return msgs.filter(function (m) { return matches(m, 'services') && (m.services || []).indexOf(s) >= 0; }).length; });

    var shown = sorted(msgs.filter(function (m) { return matches(m); }));
    var svc = {}; shown.forEach(function (m) { svc[m.service] = 1; });
    var sum = $('summary'); sum.textContent = '';
    [['', String(msgs.length)], [' total messages \u00b7 showing ', null], ['', String(shown.length)], [' across ' + Object.keys(svc).length + ' services \u00b7 ', null],
     ['', String(shown.filter(function (m) { return m.isMajor; }).length)], [' major updates', null]].forEach(function (p) {
      sum.appendChild(p[1] === null ? document.createTextNode(p[0]) : el('b', null, p[1]));
    });
    if (doc.meta && doc.meta.sample) sum.appendChild(el('span', 'sample', 'Sample data'));

    var list = $('list'); list.textContent = '';
    var groups = [];
    if (state.group !== 'none') {
      var byKey = {};
      shown.forEach(function (m) { var k = groupKey(m); if (!byKey[k]) { byKey[k] = []; groups.push({ key: k, items: byKey[k] }); } byKey[k].push(m); });
      var order = ['Urgent', 'Major update', 'User impact'].concat(tabDefs.map(function (t) { return t.label; }));
      var rank = function (k) { if (state.group !== 'category') return 0; var i = order.indexOf(k); return k === 'Uncategorized' ? 1e6 : i < 0 ? 1e5 : i; };
      groups.sort(function (a, b) { return rank(a.key) - rank(b.key) || a.key.localeCompare(b.key); });
    } else groups.push({ key: '', items: shown });
    groups.forEach(function (g) {
      var open = !g.key || isOpen(g.key);
      var box = el('section', 'group' + (open ? '' : ' closed'));
      if (g.key) {
        var h = el('button', 'ghead'); h.type = 'button';
        h.appendChild(el('span', 'car', '\u25bc')); h.appendChild(el('span', null, g.key)); h.appendChild(el('span', 'n', String(g.items.length)));
        h.setAttribute('aria-expanded', String(open));
        h.onclick = function () { state.toggled[g.key] = !state.toggled[g.key]; var c = box.classList.toggle('closed'); h.setAttribute('aria-expanded', String(!c)); };
        box.appendChild(h);
      }
      var rows = el('div', 'rows'); g.items.forEach(function (m) { rows.appendChild(row(m)); }); box.appendChild(rows);
      list.appendChild(box);
    });
    if (!shown.length) list.appendChild(el('div', 'empty', 'No messages match these filters.'));
  }

  function openMsg(id) {
    var m = msgs.filter(function (x) { return x.id === id; })[0];
    state.open = m ? m.id : null;
    $('drawer').hidden = $('scrim').hidden = !m;
    if (!m) { if (location.hash) history.replaceState(null, '', location.pathname + location.search); render(); return; }
    if (state.group !== 'none') state.toggled[groupKey(m)] = true;
    $('did').textContent = m.id; $('dtitle').textContent = m.title;
    var f = $('dfacts'); f.textContent = '';
    [['Severity', m.severity], ['Published', day(m.start)], ['Updated', day(m.lastModified)], ['Act by', day(m.actionRequired)], ['Ends', day(m.end)], ['Services', (m.services || []).join(', ')]]
      .forEach(function (p) { if (!p[1]) return; var s = el('span', p[0] === 'Act by' ? 'act' : null, p[0] + ' '); s.appendChild(el('b', null, p[1])); f.appendChild(s); });
    var b = $('dbadges'); b.textContent = '';
    if (m.isMajor) b.appendChild(el('span', 'badge major', 'Major'));
    (m.tags || []).forEach(function (t) { b.appendChild(el('span', 'badge', t)); b.appendChild(document.createTextNode(' ')); });
    var a = $('dopen'); if (/^https:/i.test(m.url || '')) { a.href = m.url; a.hidden = false; } else a.hidden = true;
    var body = $('dbody'); body.textContent = ''; body.appendChild(clean(m.body));
    $('drawer').querySelector('.dbody').scrollTop = 0;
    history.replaceState(null, '', '#mc=' + encodeURIComponent(m.id));
    render();
    $('close').focus();
  }

  function toast(t) { var e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('show'); }, 1800); }
  function setTheme(t) { document.documentElement.classList.toggle('dark', t === 'dark'); $('theme').textContent = t === 'dark' ? 'Light' : 'Dark'; store.set('theme', t); }

  $('updated').textContent = doc.meta && doc.meta.generated ? 'Updated ' + longDate(doc.meta.generated) : '';
  $('foot').textContent = 'Evergreen \u00b7 TenantRain CE \u00b7 ' + msgs.length + ' messages from the last ' + ((doc.meta && doc.meta.daysBack) || '?') + ' days \u00b7 a snapshot: it does not update itself';
  setTheme(store.get('theme', window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  $('theme').onclick = function () { setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark'); };
  var qt; $('q').oninput = function (e) { clearTimeout(qt); qt = setTimeout(function () { state.q = e.target.value.trim(); render(); }, 120); };
  $('reset').onclick = function () { state.q = ''; state.tabs = []; state.services = []; $('q').value = ''; render(); };
  $('close').onclick = $('scrim').onclick = function () { openMsg(null); };
  $('copy').onclick = function () {
    var url = location.href.split('#')[0] + '#mc=' + encodeURIComponent(state.open || '');
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Link copied'); }, function () { toast(url); }); else toast(url);
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.open) openMsg(null);
    if (e.key === '/' && document.activeElement !== $('q')) { e.preventDefault(); $('q').focus(); }
  });
  function followLink() {
    var link = /^#mc=([A-Za-z0-9]+)$/.exec(location.hash);
    if (link && link[1] !== state.open) openMsg(decodeURIComponent(link[1]));
  }
  window.addEventListener('hashchange', followLink);
  render();
  followLink();
})();
</script>
</body>
</html>
'@
}

# =====================================================================================
# Entry point. Dot-sourcing the script (tests) loads the functions without running it.
# =====================================================================================

if ($MyInvocation.InvocationName -eq '.') { return }

$auth = @{ Mode = $PSCmdlet.ParameterSetName; ClientId = $ClientId; CertificatePath = $CertificatePath
           CertificatePassword = $CertificatePassword; Thumbprint = $Thumbprint
           UserAssignedManagedIdentityClientId = $UserAssignedManagedIdentityClientId
           TenantDomain = if ($Tenant) { if ($Tenant -match '\.') { $Tenant } else { "$Tenant.onmicrosoft.com" } } else { $null } }

if (-not $SiteUrl -and $Tenant) {
    $short = ($Tenant -split '\.')[0]
    $SiteUrl = "https://$short.sharepoint.com/sites/TenantRainCE"
}

$sample = $null
if ($UseSampleData) {
    $samplePath = Join-Path $PSScriptRoot '..' 'samples' 'evergreen.sample.json'
    $sample = Move-EvergreenSampleDate -Document (Read-EvergreenJsonText (Get-Content -Raw -LiteralPath $samplePath)) -Now ([DateTime]::UtcNow)
}

if ($OutFile -or $OutHtml) {
    # Local output: sample needs no tenant at all; real data is one full, read-only Message Center pull.
    $doc = if ($sample) { $sample } else {
        if (Test-EvergreenGraphOnly -Auth $auth) {
            Connect-EvergreenGraph -Auth $auth
        } else {
            if (-not $SiteUrl) { throw 'Signing in with -ClientId needs -Tenant (or -SiteUrl). Leave out -ClientId to sign in with Microsoft Graph PowerShell, or use -UseSampleData for an offline run.' }
            Connect-Evergreen -Url $SiteUrl -Auth $auth
        }
        (Get-EvergreenMergedDocument -DaysBack $DaysBack -Wanted $Services -Full).Document
    }
    foreach ($out in @(
            @{ Path = $OutFile; What = 'Write evergreen.json'; Text = { ConvertTo-EvergreenJson $doc -Pretty } }
            @{ Path = $OutHtml; What = 'Write the HTML dashboard'; Text = { ConvertTo-EvergreenHtml -Document $doc } })) {
        if (-not $out.Path -or -not $PSCmdlet.ShouldProcess($out.Path, $out.What)) { continue }
        $full = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($out.Path)
        [IO.File]::WriteAllText($full, (& $out.Text), [Text.UTF8Encoding]::new($false))
    }
    return [pscustomobject]@{ Status = 'WrittenToFile'; Added = $doc.meta.totalMessages; Updated = 0; Removed = 0
                              Total = $doc.meta.totalMessages; Location = (@($OutFile, $OutHtml) | Where-Object { $_ }) -join ', ' }
}

if (-not $SiteUrl) { throw 'Specify -Tenant (e.g. contoso) or -SiteUrl.' }

if ($Install) {
    Install-Evergreen -SiteUrl $SiteUrl -LibraryName $LibraryName -Auth $auth -SiteTitle $SiteTitle -MaxVersions $MaxVersions `
        -Readers $Readers -PageName $PageName -KeepSiteChrome:$KeepSiteChrome
} else {
    Connect-Evergreen -Url $SiteUrl -Auth $auth
}

$location = Get-EvergreenDataLocation -SiteUrl $SiteUrl -LibraryName $LibraryName -FileName $FileName -DataFileId $DataFileId
$result = if ($sample) {
    Publish-EvergreenDocument -Document $sample -SiteUrl $SiteUrl -LibraryName $LibraryName -FileName $FileName -Location $location
} else {
    Sync-Evergreen -SiteUrl $SiteUrl -LibraryName $LibraryName -FileName $FileName -DaysBack $DaysBack -Wanted $Services -Full:($Install -or $Rebuild) -Location $location
}
Write-Host ("{0}: +{1} new, {2} updated, -{3} removed, {4} total -> {5}" -f $result.Status, $result.Added, $result.Updated, $result.Removed, $result.Total, $result.Location) -ForegroundColor Green

if ($Install -and $SyncAppId) {
    # After the write: a file-only grant needs the file to exist.
    try {
        $grant = Grant-EvergreenSyncAccess -Location $location -AppId $SyncAppId -DisplayName $SyncAppDisplayName -Scope $SyncScope
        $verb = if ($grant.Status -eq 'AlreadyGranted') { 'Already granted' } else { 'Granted' }
        Write-Host "$verb $SyncAppDisplayName ($SyncAppId) Write on $($grant.Target) only" -ForegroundColor Green
    } catch {
        Write-Warning ("Couldn't grant $SyncAppDisplayName ($SyncAppId) Write ($SyncScope): $($_.Exception.Message) " +
            "Run -Install again with -SyncScope Library (or Site) for a wider grant; see docs/publish-evergreen.md.")
    }
}
if ($Install -and $location.Kind -eq 'Graph' -and $location.ItemId) {
    Write-Host "Data file id for scheduled runs: -DataFileId '$($location.DriveId)/$($location.ItemId)'" -ForegroundColor Cyan
}
$result
