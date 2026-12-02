#Requires -Version 7.2
<#
.SYNOPSIS
    Installs Evergreen (TenantRain Community Edition) and keeps evergreen.json current by editing it in place
    in a SharePoint document library.

.DESCRIPTION
    Evergreen publishes Microsoft 365 Message Center to a SharePoint site as one JSON file that
    the Evergreen web part and Copilot component read.

    Default run (schedule this):
        Reads evergreen.json from the library into memory, asks Microsoft Graph which Message
        Center items changed, fetches only those, merges, and writes the file back - only if
        something changed, and only if nobody else wrote it in the meantime (If-Match on the eTag).
        The file lives in the site's Site Pages library; each write is published as a major version
        so site readers see it at once. Nothing is written to local disk, so it runs anywhere: Azure Automation, a container,
        a GitHub Actions runner, your laptop.

    -Install (run once, interactively, as a SharePoint admin):
        Creates the site (default /sites/TenantRainCE, shared by future TenantRain community editions),
        the page SitePages/evergreen.aspx, optional read access, an optional Sites.Selected grant for
        the scheduled identity, and the first SitePages/evergreen.json.

    See docs/publish-evergreen.md for app registration, permissions and scheduling.

.PARAMETER Tenant
    Tenant short name, e.g. 'contoso' for contoso.sharepoint.com. Used to build the default site
    URL and, with certificate auth, the tenant domain (contoso.onmicrosoft.com).
.PARAMETER SiteUrl
    Full site URL. Overrides the default https://<Tenant>.sharepoint.com/sites/TenantRainCE.
.PARAMETER LibraryName
    Library that holds the data file. Default 'SitePages' (Site Pages, which every site has).
    A custom library that doesn't exist is created by -Install, with -MaxVersions major versions.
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
    sync. It is granted Write on this site only (Sites.Selected).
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
    ./Publish-Evergreen.ps1 -Install -Tenant contoso -ClientId <app-id> -Readers Everyone -SyncAppId <sync-app-id>
    One-time setup as a SharePoint admin.

.EXAMPLE
    ./Publish-Evergreen.ps1 -Tenant contoso -ManagedIdentity
    Scheduled sync from Azure Automation.

.OUTPUTS
    A summary object: Status (Created | Updated | Unchanged | WrittenToFile), Added, Updated,
    Removed, Total, Location.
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
    [string]$LibraryName = 'SitePages',
    [string]$FileName = 'evergreen.json',
    [ValidateRange(1, 3650)][int]$DaysBack = 90,
    [string[]]$Services,

    [switch]$Install,
    [switch]$Rebuild,
    [switch]$UseSampleData,
    [string]$OutFile,

    [string[]]$Readers = @(),
    [string]$SyncAppId,
    [string]$SyncAppDisplayName = 'TenantRain CE sync',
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
function Get-EvergreenVersion { '0.1.0' }
function Get-EvergreenSchemaVersion { 1 }
# Manifest id of the Evergreen web part (spfx/src/webparts/evergreen/EvergreenWebPart.manifest.json).
function Get-EvergreenWebPartId { '16e9b84d-23e2-4670-abc9-73ef55a7d534' }
$script:GetGraphToken = $null   # scriptblock set by Connect-Evergreen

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
            throw "Graph $Method $Uri failed: HTTP $code $($resp.Content)"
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

function Resolve-EvergreenDrive {
    <# Site URL + library name -> Graph drive id. Normal document libraries are listed under the
       site's /drives. Site Pages (a page library) is not, so the library is then looked up among
       the site's lists - by URL name (SitePages), name or title - and its drive read from
       /lists/{id}/drive. #>
    param([Parameter(Mandatory)][string]$SiteUrl, [Parameter(Mandatory)][string]$LibraryName)
    $u = [Uri]$SiteUrl
    $site = Read-EvergreenJsonText (Invoke-EvergreenGraph -Uri "sites/$($u.Host):$($u.AbsolutePath.TrimEnd('/'))?`$select=id").Text
    $lastSegment = { param($url) if ($url) { ([Uri]::UnescapeDataString([string]$url).TrimEnd('/') -split '/')[-1] } else { '' } }
    $isLibrary = { param($x) $x.name -eq $LibraryName -or (& $lastSegment $x.webUrl) -eq $LibraryName -or
                 ($x.PSObject.Properties.Name -contains 'displayName' -and $x.displayName -eq $LibraryName) }

    $drives = Read-EvergreenJsonText (Invoke-EvergreenGraph -Uri "sites/$($site.id)/drives?`$select=id,name,webUrl").Text
    $drive = @($drives.value) | Where-Object { & $isLibrary $_ } | Select-Object -First 1
    if ($drive) { return $drive.id }

    $list = $null
    $next = "sites/$($site.id)/lists?`$select=id,name,displayName,webUrl"
    while ($next -and -not $list) {
        $page = Read-EvergreenJsonText (Invoke-EvergreenGraph -Uri $next).Text
        $list = @($page.value) | Where-Object { & $isLibrary $_ } | Select-Object -First 1
        $next = if ($page.PSObject.Properties.Name -contains '@odata.nextLink') { $page.'@odata.nextLink' } else { $null }
    }
    if (-not $list) { throw "Library '$LibraryName' not found on $SiteUrl. Run with -Install first, or check -LibraryName." }
    $resp = Invoke-EvergreenGraph -Uri "sites/$($site.id)/lists/$($list.id)/drive?`$select=id" -AllowStatus 400, 403, 404
    if ($resp.StatusCode -ge 400) {
        throw ("Found the '$($list.displayName)' library on $SiteUrl, but Microsoft Graph returned HTTP $($resp.StatusCode) " +
               "for its files, so the data file can't be stored there. Use a document library instead with -LibraryName.")
    }
    (Read-EvergreenJsonText $resp.Text).id
}

function Read-EvergreenFile {
    <# Returns Exists, ETag and Document. Metadata (eTag) is read BEFORE content, so any write
       after this point changes the eTag and the conditional write fails safely. #>
    param([Parameter(Mandatory)][string]$DriveId, [Parameter(Mandatory)][string]$FileName)
    $path = "drives/$DriveId/root:/$([Uri]::EscapeDataString($FileName))"
    $meta = Invoke-EvergreenGraph -Uri "$path`?`$select=id,eTag,publication" -AllowStatus 404
    if ($meta.StatusCode -eq 404) { return [pscustomobject]@{ Exists = $false; ETag = $null; Document = $null; NeedsPublish = $false } }
    $item = Read-EvergreenJsonText $meta.Text
    $content = Invoke-EvergreenGraph -Uri "$path`:/content"
    $doc = $null
    try { $doc = Read-EvergreenJsonText $content.Text } catch { Write-Warning "Existing $FileName is not valid JSON; it will be rebuilt." }
    [pscustomobject]@{ Exists = $true; ETag = $item.eTag; Document = $doc; NeedsPublish = (Test-EvergreenNeedsPublish $item) }
}

function Write-EvergreenFile {
    <# PUTs the JSON. With -ETag the write only succeeds if the file is unchanged (412 otherwise).
       Returns $true on success, $false on a 412 conflict. #>
    param([Parameter(Mandatory)][string]$DriveId, [Parameter(Mandatory)][string]$FileName,
          [Parameter(Mandatory)][string]$Json, [string]$ETag)
    $headers = @{}
    if ($ETag) { $headers['If-Match'] = $ETag }
    $resp = Invoke-EvergreenGraph -Method PUT -Uri "drives/$DriveId/root:/$([Uri]::EscapeDataString($FileName)):/content" `
        -Body ([Text.Encoding]::UTF8.GetBytes($Json)) -ContentType 'application/json' -Headers $headers -AllowStatus 412
    return $resp.StatusCode -ne 412
}

function Test-EvergreenNeedsPublish {
    <# True when a driveItem is a draft (minor version, e.g. 1.1) or checked out - i.e. site readers
       still see the previous published version. Libraries without minor versioning report a
       major version (or no publication facet) and never need publishing. #>
    param($Item)
    if (-not $Item -or $Item.PSObject.Properties.Name -notcontains 'publication' -or -not $Item.publication) { return $false }
    $pub = $Item.publication
    $level = if ($pub.PSObject.Properties.Name -contains 'level') { [string]$pub.level } else { '' }
    $ver = if ($pub.PSObject.Properties.Name -contains 'versionId') { [string]$pub.versionId } else { '' }
    return ($level -and $level -ne 'published') -or ($ver -match '^\d+\.(\d+)$' -and $Matches[1] -ne '0')
}

function Publish-EvergreenFile {
    <# Makes the data file visible to site readers. Site Pages keeps draft (minor) versions, so
       an upload stays an unpublished draft until it is published as a major version - the same
       step the TenantRain dashboard does after uploading. Tries Microsoft Graph first (check out,
       then check in as published: needs only the sync's Sites.Selected grant), then PnP's
       File.Publish (the dashboard's method; with app-only auth this needs SharePoint permissions
       too). Returns NotNeeded, Published or Draft; Draft also writes a warning. #>
    param([Parameter(Mandatory)][string]$DriveId, [Parameter(Mandatory)][string]$FileName,
          [Parameter(Mandatory)][string]$SiteUrl, [Parameter(Mandatory)][string]$LibraryName)
    $path = "drives/$DriveId/root:/$([Uri]::EscapeDataString($FileName))"
    $state = { Read-EvergreenJsonText (Invoke-EvergreenGraph -Uri "$path`?`$select=id,publication").Text }
    if (-not (Test-EvergreenNeedsPublish (& $state))) { return 'NotNeeded' }

    $comment = "Published by Publish-Evergreen.ps1 $(Get-EvergreenVersion)"
    try {
        [void](Invoke-EvergreenGraph -Method POST -Uri "$path`:/checkout" -AllowStatus 400, 409, 423)
        [void](Invoke-EvergreenGraph -Method POST -Uri "$path`:/checkin" -ContentType 'application/json' `
            -Body (@{ checkInAs = 'published'; comment = $comment } | ConvertTo-Json -Compress))
    } catch {
        Write-Verbose "Graph publish didn't complete: $($_.Exception.Message)"
    }
    if (-not (Test-EvergreenNeedsPublish (& $state))) { return 'Published' }

    $why = 'Graph check-in left it as a draft'
    try {
        $serverRelative = ([Uri]$SiteUrl).AbsolutePath.TrimEnd('/') + "/$LibraryName/$FileName"
        $file = Get-PnPFile -Url $serverRelative -AsFileObject -ErrorAction Stop
        $file.Publish($comment)
        Invoke-PnPQuery -ErrorAction Stop
        if (-not (Test-EvergreenNeedsPublish (& $state))) { return 'Published' }
    } catch {
        $why = $_.Exception.Message
    }
    Write-Warning ("$FileName was written but is still a draft ($why). Site readers - the dashboard and Truffle - see the " +
        "previous published version until it is published. Publish it in the $LibraryName library, or see " +
        "docs/publish-evergreen.md (Publishing the data file).")
    return 'Draft'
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
          [DateTime]$NowUtc = [DateTime]::UtcNow)
    $driveId = Resolve-EvergreenDrive -SiteUrl $SiteUrl -LibraryName $LibraryName
    $location = "$($SiteUrl.TrimEnd('/'))/$LibraryName/$FileName"
    $publish = @{ DriveId = $driveId; FileName = $FileName; SiteUrl = $SiteUrl; LibraryName = $LibraryName }

    for ($attempt = 1; $attempt -le $MaxWriteAttempts; $attempt++) {
        $file = Read-EvergreenFile -DriveId $driveId -FileName $FileName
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
                Publish-EvergreenFile @publish } else { 'NotNeeded' }
            return $summary
        }
        if (-not $PSCmdlet.ShouldProcess($location, 'Write evergreen.json')) {
            $summary.Status = 'WhatIf'
            return $summary
        }
        $etag = if ($file.Exists) { $file.ETag } else { $null }
        if (Write-EvergreenFile -DriveId $driveId -FileName $FileName -Json (ConvertTo-EvergreenJson $r.Document) -ETag $etag) {
            $summary.Status = if ($file.Exists) { 'Updated' } else { 'Created' }
            $summary.Publication = Publish-EvergreenFile @publish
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
          [Parameter(Mandatory)][string]$LibraryName, [Parameter(Mandatory)][string]$FileName)
    $driveId = Resolve-EvergreenDrive -SiteUrl $SiteUrl -LibraryName $LibraryName
    $location = "$($SiteUrl.TrimEnd('/'))/$LibraryName/$FileName"
    $publication = ''
    if ($PSCmdlet.ShouldProcess($location, 'Write evergreen.json')) {
        [void](Write-EvergreenFile -DriveId $driveId -FileName $FileName -Json (ConvertTo-EvergreenJson $Document))
        $publication = Publish-EvergreenFile -DriveId $driveId -FileName $FileName -SiteUrl $SiteUrl -LibraryName $LibraryName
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
}

function Install-Evergreen {
    [CmdletBinding(SupportsShouldProcess)]
    param([Parameter(Mandatory)][string]$SiteUrl, [Parameter(Mandatory)][string]$LibraryName,
          [Parameter(Mandatory)][hashtable]$Auth, [string]$SiteTitle, [int]$MaxVersions,
          [string[]]$Readers, [string]$SyncAppId, [string]$SyncAppDisplayName, [string]$PageName = 'evergreen',
          [switch]$KeepSiteChrome)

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
    # The data file lives in Site Pages by default, which every site has; its versioning also
    # governs the site's pages, so it's left as SharePoint set it. Only a custom -LibraryName that
    # doesn't exist yet is created, with its version history capped.
    if (-not (Get-PnPList -Identity $LibraryName -ErrorAction SilentlyContinue)) {
        if ($PSCmdlet.ShouldProcess($LibraryName, 'Create document library')) {
            New-PnPList -Title $LibraryName -Template DocumentLibrary -Url $LibraryName | Out-Null
            Set-PnPList -Identity $LibraryName -EnableVersioning $true -MajorVersions $MaxVersions | Out-Null
            Write-Host "Created library $LibraryName (version history capped at $MaxVersions)" -ForegroundColor Green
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

    if ($SyncAppId -and $PSCmdlet.ShouldProcess($SyncAppId, 'Grant Write on this site only (Sites.Selected)')) {
        $grant = Get-Command Grant-PnPEntraIDAppSitePermission, Grant-PnPAzureADAppSitePermission -ErrorAction SilentlyContinue | Select-Object -First 1
        & $grant -AppId $SyncAppId -DisplayName $SyncAppDisplayName -Site $SiteUrl -Permissions Write | Out-Null
        Write-Host "Granted $SyncAppDisplayName ($SyncAppId) Write on $SiteUrl" -ForegroundColor Green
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

if ($OutFile) {
    # Local output: sample needs no tenant at all; real data needs a Graph connection.
    $doc = if ($sample) { $sample } else {
        if (-not $SiteUrl) { throw 'Real data needs -Tenant (or -SiteUrl) to connect. Use -UseSampleData for an offline run.' }
        Connect-Evergreen -Url $SiteUrl -Auth $auth
        (Get-EvergreenMergedDocument -DaysBack $DaysBack -Wanted $Services -Full).Document
    }
    if ($PSCmdlet.ShouldProcess($OutFile, 'Write evergreen.json')) {
        $full = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutFile)
        [IO.File]::WriteAllText($full, (ConvertTo-EvergreenJson $doc -Pretty), [Text.UTF8Encoding]::new($false))
    }
    return [pscustomobject]@{ Status = 'WrittenToFile'; Added = $doc.meta.totalMessages; Updated = 0; Removed = 0
                              Total = $doc.meta.totalMessages; Location = $OutFile }
}

if (-not $SiteUrl) { throw 'Specify -Tenant (e.g. contoso) or -SiteUrl.' }

if ($Install) {
    Install-Evergreen -SiteUrl $SiteUrl -LibraryName $LibraryName -Auth $auth -SiteTitle $SiteTitle -MaxVersions $MaxVersions `
        -Readers $Readers -SyncAppId $SyncAppId -SyncAppDisplayName $SyncAppDisplayName -PageName $PageName -KeepSiteChrome:$KeepSiteChrome
} else {
    Connect-Evergreen -Url $SiteUrl -Auth $auth
}

$result = if ($sample) {
    Publish-EvergreenDocument -Document $sample -SiteUrl $SiteUrl -LibraryName $LibraryName -FileName $FileName
} else {
    Sync-Evergreen -SiteUrl $SiteUrl -LibraryName $LibraryName -FileName $FileName -DaysBack $DaysBack -Wanted $Services -Full:($Install -or $Rebuild)
}
Write-Host ("{0}: +{1} new, {2} updated, -{3} removed, {4} total -> {5}" -f $result.Status, $result.Added, $result.Updated, $result.Removed, $result.Total, $result.Location) -ForegroundColor Green
$result
