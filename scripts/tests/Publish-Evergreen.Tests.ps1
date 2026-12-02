#Requires -Modules @{ ModuleName = 'Pester'; ModuleVersion = '5.0' }
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSUseDeclaredVarsMoreThanAssignments', '',
    Justification = 'Pester: variables set in BeforeAll/BeforeEach are read in It blocks, which the analyzer cannot see.')]
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSReviewUnusedParameter', '',
    Justification = 'Stand-ins for PnP cmdlets declare parameters only so Mock -ParameterFilter can read them.')]
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSUseShouldProcessForStateChangingFunctions', '',
    Justification = 'Test helpers and PnP stand-ins change nothing.')]
param()
# Run: Invoke-Pester ./scripts/tests -Output Detailed

BeforeAll {
    $ScriptPath  = Join-Path $PSScriptRoot '..' 'Publish-Evergreen.ps1'
    $RepoRoot    = (Resolve-Path (Join-Path $PSScriptRoot '..' '..')).Path
    . $ScriptPath   # loads the functions; the entry point is skipped when dot-sourced

    $SampleText  = Get-Content -Raw (Join-Path $RepoRoot 'samples' 'evergreen.sample.json')
    $Sample      = Read-EvergreenJsonText $SampleText
    $Graph       = @((Get-Content -Raw (Join-Path $PSScriptRoot 'fixtures' 'graph-messages.sample.json') | ConvertFrom-Json -Depth 64).value)
    $SampleNow   = ConvertTo-EvergreenUtc $Sample.meta.generated          # 2026-11-30T15:00:00Z
    $GraphById   = @{}; foreach ($g in $Graph) { $GraphById[$g.id] = $g }

    function New-TestDocument([object[]]$GraphMessages) {
        $msgs = foreach ($g in $GraphMessages) { ConvertFrom-GraphMessage -Message $g }
        ConvertTo-EvergreenDocument -Messages @($msgs) -Generated $Sample.meta.generated -DaysBack 90
    }
    # Round-trips a document through JSON text, the way it comes back from SharePoint.
    function ConvertTo-StoredDocument($Document) { Read-EvergreenJsonText (ConvertTo-EvergreenJson $Document) }
    function New-IndexEntry($g, [string]$LastModified) {
        [pscustomobject]@{ id = $g.id; lastModifiedDateTime = ($LastModified ? $LastModified : $g.lastModifiedDateTime); services = $g.services }
    }
}

Describe 'ConvertTo-EvergreenDate' {
    It 'normalizes <In> to <Out>' -TestCases @(
        @{ In = '2026-11-29T09:00:00.0000000-06:00'; Out = '2026-11-29T15:00:00Z' }
        @{ In = '2026-09-09T11:46:18.7270000-05:00'; Out = '2026-09-09T16:46:18.727Z' }
        @{ In = '2026-01-01T00:00:00Z';              Out = '2026-01-01T00:00:00Z' }
        @{ In = '2026-01-01T00:00:00.1234567+00:00'; Out = '2026-01-01T00:00:00.1234567Z' }
    ) {
        ConvertTo-EvergreenDate $In | Should -Be $Out
    }
    It 'accepts DateTime and DateTimeOffset values' {
        ConvertTo-EvergreenDate ([DateTime]::SpecifyKind([DateTime]'2026-03-01 12:00:00', 'Utc')) | Should -Be '2026-03-01T12:00:00Z'
        ConvertTo-EvergreenDate ([DateTimeOffset]::Parse('2026-03-01T12:00:00+02:00')) | Should -Be '2026-03-01T10:00:00Z'
    }
    It 'returns $null for empty input' {
        ConvertTo-EvergreenDate $null | Should -BeNullOrEmpty
        ConvertTo-EvergreenDate ''    | Should -BeNullOrEmpty
    }
}

Describe 'Get-EvergreenTag (same cases as tools/test)' {
    It 'drops Major tags, keeps order, appends the category' {
        Get-EvergreenTag -Tags 'Major change', 'Admin impact', 'User impact' -Title 'x' -Category 'planForChange' |
            Should -Be @('Admin impact', 'User impact', 'Plan for change')
    }
    It '<Title> -> <Expected>' -TestCases @(
        @{ Title = 'Retirement of X';                       Tags = @();             Expected = @('Retirement') }
        @{ Title = 'Deprecating Y';                         Tags = @();             Expected = @('Retirement') }
        @{ Title = 'End of support for Z';                  Tags = @();             Expected = @('Retirement') }
        @{ Title = 'Sunset of Y';                           Tags = @('Retirement'); Expected = @('Retirement') }
        @{ Title = 'Introducing X';                         Tags = @();             Expected = @('New feature') }
        @{ Title = 'X is now available';                    Tags = @('New feature'); Expected = @('New feature') }
        @{ Title = 'A new view for files';                  Tags = @();             Expected = @('New feature') }
        @{ Title = 'Action required to renew certificates'; Tags = @();             Expected = @() }
        @{ Title = 'Newsletter templates';                  Tags = @();             Expected = @() }
    ) {
        $r = @(Get-EvergreenTag -Tags $Tags -Title $Title)
        $r.Count | Should -Be $Expected.Count
        if ($Expected.Count) { $r | Should -Be $Expected }
    }
}

Describe 'Select-EvergreenService' {
    It 'keeps Graph order when no filter is given' {
        $r = Select-EvergreenService -MessageServices 'B', 'A'
        $r | Should -Be @('B', 'A')
    }
    It 'puts the first wanted service first and drops unwanted ones' {
        $r = Select-EvergreenService -MessageServices 'Exchange Online', 'Microsoft Teams', 'Planner' -Wanted 'Microsoft Teams', 'Exchange Online'
        $r | Should -Be @('Microsoft Teams', 'Exchange Online')
    }
    It 'returns an empty array when nothing is wanted' {
        # Returns its array as one object (leading comma), so no @() here - that would nest it.
        (Select-EvergreenService -MessageServices 'Planner' -Wanted 'Microsoft Teams').Count | Should -Be 0
    }
}

Describe 'Golden: Graph fixture -> same document as the JS-built sample' {
    BeforeAll {
        $msgs = foreach ($g in $Graph) { ConvertFrom-GraphMessage -Message $g }
        $Doc = ConvertTo-EvergreenDocument -Messages @($msgs) -Generated $Sample.meta.generated -DaysBack 90 -Generator 'tools/build-sample.mjs' -Sample
    }
    It 'has the same meta' {
        $Doc.meta.generated     | Should -Be (ConvertTo-EvergreenDate $Sample.meta.generated)
        $Doc.meta.daysBack      | Should -Be $Sample.meta.daysBack
        $Doc.meta.totalMessages | Should -Be $Sample.meta.totalMessages
        $Doc.meta.majorCount    | Should -Be $Sample.meta.majorCount
        $Doc.meta.servicesCount | Should -Be $Sample.meta.servicesCount
        $Doc.meta.sample        | Should -BeTrue
    }
    It 'has the same services in the same order' {
        $Doc.services | Should -Be @($Sample.services)
    }
    It 'has the same tabs and counts' {
        ($Doc.tabDefs | ForEach-Object { "$($_.key)|$($_.label)|$($_.count)" }) |
            Should -Be @($Sample.tabDefs | ForEach-Object { "$($_.key)|$($_.label)|$($_.count)" })
    }
    It 'has identical messages in the same order' {
        $Doc.messages.Count | Should -Be $Sample.messages.Count
        for ($i = 0; $i -lt $Doc.messages.Count; $i++) {
            $actual   = $Doc.messages[$i] | ConvertTo-Json -Depth 5 -Compress
            $expected = ConvertTo-EvergreenStoredMessage $Sample.messages[$i] | ConvertTo-Json -Depth 5 -Compress
            $actual | Should -Be $expected -Because "message $i ($($Doc.messages[$i].id))"
        }
    }
    It 'never serializes tags or services as null or a bare string' {
        $json = ConvertTo-EvergreenJson $Doc
        $json | Should -Not -Match '"tags":null'
        $json | Should -Not -Match '"services":"'
        $json | Should -Not -Match '"tags":"'
    }
}

Describe 'Get-EvergreenChangeSet' {
    BeforeAll {
        $Existing = @((New-TestDocument $Graph[0..2]).messages)
        $Cutoff = $SampleNow.AddDays(-90)
    }
    It 'keeps unchanged, fetches new + newer, removes vanished' {
        $index = @(
            New-IndexEntry $Graph[0]                                        # unchanged
            New-IndexEntry $Graph[1] '2026-11-30T14:59:00Z'                 # newer
            New-IndexEntry $Graph[3]                                        # new
        )                                                                   # Graph[2] vanished
        $r = Get-EvergreenChangeSet -Existing $Existing -Index $index -CutoffUtc $Cutoff
        @($r.Keep).id | Should -Be @($Graph[0].id)
        $r.ToFetch    | Should -Be @($Graph[1].id, $Graph[3].id)
        $r.Removed    | Should -Be @($Graph[2].id)
        $r.Added      | Should -Be 1
        $r.Updated    | Should -Be 1
    }
    It 'treats the same instant in another offset as unchanged' {
        $index = @(New-IndexEntry $Graph[0])     # fixture uses -06:00, stored is Z
        (Get-EvergreenChangeSet -Existing $Existing[0] -Index $index -CutoffUtc $Cutoff).ToFetch.Count | Should -Be 0
    }
    It 'drops messages older than the retention window' {
        $index = @(New-IndexEntry $Graph[0] '2026-01-01T00:00:00Z')
        $r = Get-EvergreenChangeSet -Existing @() -Index $index -CutoffUtc $Cutoff
        $r.ToFetch.Count | Should -Be 0
    }
    It 'honours the service filter' {
        $teams = $Graph | Where-Object { $_.services -contains 'Microsoft Teams' }
        $r = Get-EvergreenChangeSet -Existing @() -Index @($Graph | ForEach-Object { New-IndexEntry $_ }) -CutoffUtc $Cutoff -Wanted 'Microsoft Teams'
        $r.ToFetch | Should -Be @($teams.id)
    }
}

Describe 'Get-EvergreenContentHash' {
    It 'ignores generated and generator but sees real changes' {
        $a = New-TestDocument $Graph[0..3]
        $b = ConvertTo-EvergreenDocument -Messages @($a.messages) -Generated '2030-01-01T00:00:00Z' -DaysBack 90 -Generator 'other'
        Get-EvergreenContentHash $a | Should -Be (Get-EvergreenContentHash $b)
        $c = New-TestDocument $Graph[0..2]
        Get-EvergreenContentHash $a | Should -Not -Be (Get-EvergreenContentHash $c)
    }
}

Describe 'Move-EvergreenSampleDate' {
    It 'moves generated to now and keeps the gaps between dates' {
        $now = [DateTime]::SpecifyKind([DateTime]'2031-06-15 10:00:00', 'Utc')
        $moved = Move-EvergreenSampleDate -Document $Sample -Now $now
        $moved.meta.generated | Should -Be '2031-06-15T10:00:00Z'
        $moved.meta.sample | Should -BeTrue
        $origGap  = $SampleNow - (ConvertTo-EvergreenUtc $Sample.messages[0].lastModified)
        $movedGap = $now - (ConvertTo-EvergreenUtc $moved.messages[0].lastModified)
        $movedGap | Should -Be $origGap
        $moved.messages.Count | Should -Be $Sample.messages.Count
    }
}

Describe 'Sync-Evergreen (Graph and SharePoint mocked)' {
    BeforeAll {
        $Site = 'https://contoso.sharepoint.com/sites/TenantRainCE'
        $SyncArgs = @{ SiteUrl = $Site; LibraryName = 'SitePages'; FileName = 'evergreen.json'; DaysBack = 90; NowUtc = $SampleNow }
        $Stored = ConvertTo-StoredDocument (New-TestDocument $Graph)
    }
    BeforeEach {
        Mock Resolve-EvergreenDrive { 'drive-1' }
        Mock Get-EvergreenMessageIndex { @($Graph | ForEach-Object { New-IndexEntry $_ }) }
        Mock Get-EvergreenMessageList { $Graph }
        Mock Get-EvergreenOneMessage { $GraphById[$Id] }
        Mock Write-EvergreenFile { $true }
        Mock Publish-EvergreenFile { 'Published' }
    }

    It 'publishes after every write, so site readers see it' {
        Mock Read-EvergreenFile { [pscustomobject]@{ Exists = $false; ETag = $null; Document = $null; NeedsPublish = $false } }
        $r = Sync-Evergreen @SyncArgs
        $r.Publication | Should -Be 'Published'
        Should -Invoke Publish-EvergreenFile -Times 1 -Exactly -ParameterFilter { $LibraryName -eq 'SitePages' -and $FileName -eq 'evergreen.json' }
    }

    It 'publishes a draft left by an earlier run even when nothing changed' {
        Mock Read-EvergreenFile { [pscustomobject]@{ Exists = $true; ETag = '"e1"'; Document = $Stored; NeedsPublish = $true } }
        $r = Sync-Evergreen @SyncArgs
        $r.Status | Should -Be 'Unchanged'
        $r.Publication | Should -Be 'Published'
        Should -Invoke Write-EvergreenFile -Times 0 -Exactly
        Should -Invoke Publish-EvergreenFile -Times 1 -Exactly
    }

    It 'leaves an already published file alone when nothing changed' {
        Mock Read-EvergreenFile { [pscustomobject]@{ Exists = $true; ETag = '"e1"'; Document = $Stored; NeedsPublish = $false } }
        $r = Sync-Evergreen @SyncArgs
        $r.Publication | Should -Be 'NotNeeded'
        Should -Invoke Publish-EvergreenFile -Times 0 -Exactly
    }

    It 'creates the file with a full pull when it does not exist' {
        Mock Read-EvergreenFile { [pscustomobject]@{ Exists = $false; ETag = $null; Document = $null } }
        $r = Sync-Evergreen @SyncArgs
        $r.Status | Should -Be 'Created'
        $r.Added  | Should -Be $Graph.Count
        $r.Total  | Should -Be $Graph.Count
        Should -Invoke Get-EvergreenMessageList -Times 1 -Exactly
        Should -Invoke Get-EvergreenMessageIndex -Times 0 -Exactly
        Should -Invoke Write-EvergreenFile -Times 1 -Exactly -ParameterFilter { -not $ETag }
    }

    It 'does not write when nothing changed' {
        Mock Read-EvergreenFile { [pscustomobject]@{ Exists = $true; ETag = '"e1"'; Document = $Stored } }
        $r = Sync-Evergreen @SyncArgs
        $r.Status | Should -Be 'Unchanged'
        Should -Invoke Write-EvergreenFile -Times 0 -Exactly
        Should -Invoke Get-EvergreenOneMessage -Times 0 -Exactly
        Should -Invoke Get-EvergreenMessageList -Times 0 -Exactly
    }

    It 'fetches only the changed message and writes with If-Match' {
        Mock Read-EvergreenFile { [pscustomobject]@{ Exists = $true; ETag = '"e1"'; Document = $Stored } }
        $changedId = $Graph[5].id
        Mock Get-EvergreenMessageIndex {
            @($Graph | ForEach-Object { if ($_.id -eq $changedId) { New-IndexEntry $_ '2026-11-30T14:00:00Z' } else { New-IndexEntry $_ } })
        }
        Mock Get-EvergreenOneMessage {
            $g = $GraphById[$Id] | ConvertTo-Json -Depth 10 | ConvertFrom-Json -Depth 10
            $g.lastModifiedDateTime = '2026-11-30T14:00:00Z'; $g.title = 'Changed title'; $g
        }
        $r = Sync-Evergreen @SyncArgs
        $r.Status  | Should -Be 'Updated'
        $r.Updated | Should -Be 1
        $r.Added   | Should -Be 0
        Should -Invoke Get-EvergreenOneMessage -Times 1 -Exactly -ParameterFilter { $Id -eq $changedId }
        Should -Invoke Write-EvergreenFile -Times 1 -Exactly -ParameterFilter {
            $ETag -eq '"e1"' -and $Json -match 'Changed title' -and $Json.StartsWith('{"schemaVersion":1,')
        }
    }

    It 'removes messages Microsoft no longer publishes' {
        Mock Read-EvergreenFile { [pscustomobject]@{ Exists = $true; ETag = '"e1"'; Document = $Stored } }
        Mock Get-EvergreenMessageIndex { @($Graph | Select-Object -Skip 1 | ForEach-Object { New-IndexEntry $_ }) }
        $r = Sync-Evergreen @SyncArgs
        $r.Removed | Should -Be 1
        $r.Total   | Should -Be ($Graph.Count - 1)
        Should -Invoke Write-EvergreenFile -Times 1 -Exactly -ParameterFilter { $Json -notmatch $Graph[0].id }
    }

    It 're-reads and retries when someone else wrote the file (HTTP 412)' {
        Mock Read-EvergreenFile { [pscustomobject]@{ Exists = $true; ETag = '"e1"'; Document = $Stored } }
        Mock Get-EvergreenMessageIndex { @($Graph | Select-Object -Skip 1 | ForEach-Object { New-IndexEntry $_ }) }
        $script:writes = 0
        Mock Write-EvergreenFile { $script:writes++; $script:writes -gt 1 }
        $r = Sync-Evergreen @SyncArgs
        $r.Status | Should -Be 'Updated'
        Should -Invoke Read-EvergreenFile -Times 2 -Exactly
        Should -Invoke Write-EvergreenFile -Times 2 -Exactly
    }

    It 'gives up after repeated conflicts' {
        Mock Read-EvergreenFile { [pscustomobject]@{ Exists = $true; ETag = '"e1"'; Document = $Stored } }
        Mock Get-EvergreenMessageIndex { @($Graph | Select-Object -Skip 1 | ForEach-Object { New-IndexEntry $_ }) }
        Mock Write-EvergreenFile { $false }
        { Sync-Evergreen @SyncArgs -WarningAction SilentlyContinue } | Should -Throw '*Gave up*'
    }

    It 'falls back to a full pull when the light index listing fails' {
        Mock Read-EvergreenFile { [pscustomobject]@{ Exists = $true; ETag = '"e1"'; Document = $Stored } }
        Mock Get-EvergreenMessageIndex { $null }
        $r = Sync-Evergreen @SyncArgs
        $r.Status | Should -Be 'Unchanged'
        Should -Invoke Get-EvergreenMessageList -Times 1 -Exactly
    }

    It 'rebuilds when the stored file has an unknown schemaVersion' {
        $old = ConvertTo-StoredDocument (New-TestDocument $Graph); $old.schemaVersion = 99
        Mock Read-EvergreenFile { [pscustomobject]@{ Exists = $true; ETag = '"e1"'; Document = $old } }
        $r = Sync-Evergreen @SyncArgs
        $r.Status | Should -Be 'Updated'
        Should -Invoke Get-EvergreenMessageList -Times 1 -Exactly
        Should -Invoke Write-EvergreenFile -Times 1 -Exactly -ParameterFilter { $Json.StartsWith('{"schemaVersion":1,') }
    }
}

Describe 'Offline run: -UseSampleData -OutFile' {
    It 'writes a valid, current sample file with no tenant' {
        $out = Join-Path $TestDrive 'evergreen.json'
        $r = & $ScriptPath -UseSampleData -OutFile $out
        $r.Status | Should -Be 'WrittenToFile'
        $bytes = [IO.File]::ReadAllBytes($out)
        $bytes[0] | Should -Not -Be 0xEF -Because 'no UTF-8 BOM'
        $doc = Read-EvergreenJsonText ([Text.Encoding]::UTF8.GetString($bytes))
        $doc.meta.sample | Should -BeTrue
        $doc.meta.totalMessages | Should -Be $Sample.meta.totalMessages
        ((Get-Date).ToUniversalTime() - (ConvertTo-EvergreenUtc $doc.meta.generated)).TotalMinutes | Should -BeLessThan 5
    }
}

Describe 'Install-EvergreenPage (PnP mocked)' {
    BeforeAll {
        # PnP.PowerShell isn't installed in CI; stand-ins so Pester can mock them.
        function Get-PnPPage { param($Identity) }
        function Add-PnPPage { param($Name, $Title, $LayoutType) }
        function Get-PnPPageComponent { param($Page) }
        function Add-PnPPageWebPart { param($Page, $Component) }
        function Set-PnPPage { param($Identity, [switch]$Publish) }
        $Site = 'https://contoso.sharepoint.com/sites/TenantRainCE'
        $WpId = Get-EvergreenWebPartId
    }
    BeforeEach {
        Mock Add-PnPPage { [pscustomobject]@{ Name = $Name } }
        Mock Add-PnPPageWebPart { }
        Mock Set-PnPPage { }
    }

    It 'uses the same web part id as the SPFx manifest' {
        $raw = Get-Content -Raw (Join-Path $RepoRoot 'spfx' 'src' 'webparts' 'evergreen' 'EvergreenWebPart.manifest.json')
        ([regex]::Match($raw, '"id"\s*:\s*"([0-9a-f-]+)"')).Groups[1].Value | Should -Be $WpId
    }
    It 'creates evergreen.aspx as a full-page app, adds the web part and publishes' {
        Mock Get-PnPPage { $null }
        Mock Get-PnPPageComponent { @() }
        Install-EvergreenPage -SiteUrl $Site
        Should -Invoke Add-PnPPage -Times 1 -Exactly -ParameterFilter { $Name -eq 'evergreen' -and $LayoutType -eq 'SingleWebPartAppPage' }
        Should -Invoke Add-PnPPageWebPart -Times 1 -Exactly -ParameterFilter { $Component -eq $WpId }
        Should -Invoke Set-PnPPage -Times 1 -Exactly -ParameterFilter { $Publish }
    }
    It 'prints the page address with ?env=WebView (not an empty variable)' {
        Mock Get-PnPPage { [pscustomobject]@{ Name = 'evergreen' } }
        Mock Get-PnPPageComponent { @([pscustomobject]@{ WebPartId = $WpId }) }
        $info = Install-EvergreenPage -SiteUrl $Site 6>&1 | ForEach-Object { "$_" }
        ($info -join ' ') | Should -Match ([regex]::Escape("$Site/SitePages/evergreen.aspx?env=WebView"))
    }
    It 'leaves a finished page alone' {
        Mock Get-PnPPage { [pscustomobject]@{ Name = 'evergreen' } }
        Mock Get-PnPPageComponent { @([pscustomobject]@{ WebPartId = $WpId }) }
        Install-EvergreenPage -SiteUrl $Site
        Should -Invoke Add-PnPPage -Times 0 -Exactly
        Should -Invoke Add-PnPPageWebPart -Times 0 -Exactly
    }
    It 'adds the web part to an existing page that lacks it' {
        Mock Get-PnPPage { [pscustomobject]@{ Name = 'evergreen' } }
        Mock Get-PnPPageComponent { @() }
        Install-EvergreenPage -SiteUrl $Site
        Should -Invoke Add-PnPPage -Times 0 -Exactly
        Should -Invoke Add-PnPPageWebPart -Times 1 -Exactly
    }
    It 'warns (does not fail) when the package is not deployed yet' {
        Mock Get-PnPPage { $null }
        Mock Get-PnPPageComponent { @() }
        Mock Add-PnPPageWebPart { throw 'Component not found' }
        $out = Install-EvergreenPage -SiteUrl $Site 3>&1   # warning stream -> output; would throw if it failed
        ($out | Where-Object { $_ -is [System.Management.Automation.WarningRecord] } | ForEach-Object Message) -join ' ' |
            Should -Match 'Deploy tenantrain-ce.sppkg'
        Should -Invoke Set-PnPPage -Times 0 -Exactly
    }
}

Describe 'Set-EvergreenSiteChrome (PnP mocked)' {
    BeforeAll {
        function Set-PnPWeb { param($HeaderLayout, [switch]$HideTitleInHeader, $QuickLaunchEnabled) }
        function Set-PnPFooter { param($Enabled) }
        $Site = 'https://contoso.sharepoint.com/sites/TenantRainCE'
    }
    It 'sets a minimal header and hides title, navigation and footer' {
        Mock Set-PnPWeb { }
        Mock Set-PnPFooter { }
        Set-EvergreenSiteChrome -SiteUrl $Site 6>$null
        Should -Invoke Set-PnPWeb -Times 3 -Exactly
        Should -Invoke Set-PnPFooter -Times 1 -Exactly -ParameterFilter { $Enabled -eq $false }
        Should -Invoke Set-PnPWeb -Times 1 -Exactly -ParameterFilter { $HeaderLayout -eq 'Minimal' }
        Should -Invoke Set-PnPWeb -Times 1 -Exactly -ParameterFilter { $HideTitleInHeader }
        Should -Invoke Set-PnPWeb -Times 1 -Exactly -ParameterFilter { $QuickLaunchEnabled -eq $false }
    }
    It 'keeps going when one setting fails and says where to set it by hand' {
        Mock Set-PnPWeb { if ($QuickLaunchEnabled -eq $false) { throw 'not supported' } }
        Mock Set-PnPFooter { }
        $out = Set-EvergreenSiteChrome -SiteUrl $Site 3>&1 6>$null
        Should -Invoke Set-PnPWeb -Times 3 -Exactly
        Should -Invoke Set-PnPFooter -Times 1 -Exactly
        ($out | Where-Object { $_ -is [System.Management.Automation.WarningRecord] } | ForEach-Object Message) -join ' ' |
            Should -Match 'Site navigation visibility: Off'
    }
}

Describe 'Get-EvergreenGraphCollection (Message Center paging)' {
    BeforeAll {
        $All = 1..2500 | ForEach-Object { [pscustomobject]@{ id = "MC$(1000000 + $_)" } }
        function Get-Arg([string]$Uri, [string]$Name) { if ($Uri -match "[?&]\`$$Name=(\d+)") { [int]$Matches[1] } else { $null } }
        function New-Response($items, $next) {
            $o = [ordered]@{ value = @($items) }
            if ($next) { $o['@odata.nextLink'] = $next }
            [pscustomobject]@{ StatusCode = 200; Text = ($o | ConvertTo-Json -Depth 5) }
        }
    }

    It 'gets everything when $top caps the total (what Message Center does)' {
        Mock Invoke-EvergreenGraph {
            $top = Get-Arg $Uri 'top'; $skip = [int](Get-Arg $Uri 'skip')
            New-Response ($All | Select-Object -Skip $skip -First $top) $null
        }
        $r = @(Get-EvergreenGraphCollection -Uri 'admin/serviceAnnouncement/messages')
        $r.Count | Should -Be 2500
        @($r.id | Select-Object -Unique).Count | Should -Be 2500
        Should -Invoke Invoke-EvergreenGraph -Times 3 -Exactly   # 999 + 999 + 502
    }

    It 'gets everything when Graph ignores $top and pages with nextLink' {
        Mock Invoke-EvergreenGraph {
            $skip = if ($Uri -match 'skiptoken=(\d+)') { [int]$Matches[1] } else { 0 }
            $next = if ($skip + 100 -lt $All.Count) { "https://graph.microsoft.com/v1.0/admin/serviceAnnouncement/messages?`$skiptoken=$($skip + 100)" } else { $null }
            New-Response ($All | Select-Object -Skip $skip -First 100) $next
        }
        $r = @(Get-EvergreenGraphCollection -Uri 'admin/serviceAnnouncement/messages')
        $r.Count | Should -Be 2500
        @($r.id | Select-Object -Unique).Count | Should -Be 2500
    }

    It 'never asks for pages of 100 (the cause of only ~100 messages)' {
        Mock Invoke-EvergreenGraph { New-Response @([pscustomobject]@{ id = 'MC1' }) $null }
        $null = Get-EvergreenGraphCollection -Uri 'admin/serviceAnnouncement/messages?$select=id,lastModifiedDateTime,services'
        Should -Invoke Invoke-EvergreenGraph -Times 1 -Exactly -ParameterFilter {
            $Uri -match '\$select=id,lastModifiedDateTime,services&\$top=999&\$skip=0$'
        }
    }
}


Describe 'Publishing the data file (Site Pages drafts)' {
    BeforeAll {
        function Get-PnPFile { param($Url, [switch]$AsFileObject) }
        function Invoke-PnPQuery { }
        $PubArgs = @{ DriveId = 'drive-1'; FileName = 'evergreen.json'; SiteUrl = 'https://contoso.sharepoint.com/sites/TenantRainCE'; LibraryName = 'SitePages' }
        function New-FakeDriveItem([string]$Version, [string]$Level = 'published') {
            [pscustomobject]@{ id = 'item-1'; publication = [pscustomobject]@{ level = $Level; versionId = $Version } }
        }
        # Graph stand-in: the item's version lives in $script:Version; checkout/check-in publish it
        # unless $script:GraphPublishes is false.
        function Use-FakeGraph {
            Mock Invoke-EvergreenGraph {
                if ($Method -eq 'POST' -and $Uri -match ':/checkin$') {
                    if ($script:GraphPublishes) { $script:Version = "$([int]($script:Version -split '\.')[0] + 1).0" }
                    return [pscustomobject]@{ StatusCode = 200; Text = '{}' }
                }
                if ($Method -eq 'POST') { return [pscustomobject]@{ StatusCode = 200; Text = '{}' } }
                [pscustomobject]@{ StatusCode = 200; Text = (New-FakeDriveItem $script:Version | ConvertTo-Json -Depth 4) }
            }
        }
    }
    BeforeEach { $script:GraphPublishes = $true }

    It 'recognises drafts and published versions' {
        Test-EvergreenNeedsPublish (New-FakeDriveItem '1.0') | Should -BeFalse
        Test-EvergreenNeedsPublish (New-FakeDriveItem '3.0') | Should -BeFalse
        Test-EvergreenNeedsPublish (New-FakeDriveItem '0.1') | Should -BeTrue
        Test-EvergreenNeedsPublish (New-FakeDriveItem '2.3') | Should -BeTrue
        Test-EvergreenNeedsPublish (New-FakeDriveItem '2.0' 'checkout') | Should -BeTrue
        Test-EvergreenNeedsPublish ([pscustomobject]@{ id = 'x' }) | Should -BeFalse   # library without versioning
    }

    It 'does nothing when the file is already a published major version' {
        $script:Version = '4.0'; Use-FakeGraph
        Publish-EvergreenFile @PubArgs | Should -Be 'NotNeeded'
        Should -Invoke Invoke-EvergreenGraph -Times 0 -Exactly -ParameterFilter { $Method -eq 'POST' }
    }

    It 'publishes a draft through Graph: check out, then check in as published' {
        $script:Version = '0.1'; Use-FakeGraph
        Publish-EvergreenFile @PubArgs | Should -Be 'Published'
        Should -Invoke Invoke-EvergreenGraph -Times 1 -Exactly -ParameterFilter { $Method -eq 'POST' -and $Uri -match ':/checkout$' }
        Should -Invoke Invoke-EvergreenGraph -Times 1 -Exactly -ParameterFilter {
            $Method -eq 'POST' -and $Uri -match ':/checkin$' -and $Body -match '"checkInAs":"published"' }
    }

    It "falls back to PnP's File.Publish (the dashboard's method) when Graph leaves a draft" {
        $script:Version = '1.1'; $script:GraphPublishes = $false; Use-FakeGraph
        Mock Get-PnPFile {
            $f = [pscustomobject]@{}
            $f | Add-Member -MemberType ScriptMethod -Name Publish -Value { param($c) $script:Version = '2.0' }
            $f
        }
        Mock Invoke-PnPQuery { }
        Publish-EvergreenFile @PubArgs | Should -Be 'Published'
        Should -Invoke Get-PnPFile -Times 1 -Exactly -ParameterFilter { $Url -eq '/sites/TenantRainCE/SitePages/evergreen.json' }
    }

    It 'reports a draft and warns when nothing can publish it' {
        $script:Version = '1.1'; $script:GraphPublishes = $false; Use-FakeGraph
        Mock Get-PnPFile { throw 'Access denied' }
        $out = Publish-EvergreenFile @PubArgs 3>&1
        ($out | Where-Object { $_ -is [string] }) | Should -Be 'Draft'
        ($out | Where-Object { $_ -is [System.Management.Automation.WarningRecord] } | ForEach-Object Message) -join ' ' |
            Should -Match 'still a draft \(Access denied\)'
    }
}


Describe 'Resolve-EvergreenDrive (document libraries and Site Pages)' {
    BeforeAll {
        $Site = 'https://contoso.sharepoint.com/sites/TenantRainCE'
        function Reply($obj) { [pscustomobject]@{ StatusCode = 200; Text = ($obj | ConvertTo-Json -Depth 5) } }
        function Use-FakeSite([int]$SitePagesDriveStatus = 200) {
            $script:SitePagesDriveStatus = $SitePagesDriveStatus
            Mock Invoke-EvergreenGraph {
                switch -Regex ($Uri) {
                    '^sites/contoso\.sharepoint\.com:/sites/TenantRainCE' { return Reply @{ id = 'site-1' } }
                    '^sites/site-1/drives' {
                        return Reply @{ value = @(@{ id = 'drive-docs'; name = 'Documents'; webUrl = "$Site/Shared%20Documents" }) }
                    }
                    '^sites/site-1/lists\?' {
                        return Reply @{ value = @(
                            @{ id = 'list-docs'; name = 'Shared Documents'; displayName = 'Documents'; webUrl = "$Site/Shared%20Documents" }
                            @{ id = 'list-pages'; name = 'SitePages'; displayName = 'Site Pages'; webUrl = "$Site/SitePages" }) }
                    }
                    '^sites/site-1/lists/list-pages/drive' {
                        if ($script:SitePagesDriveStatus -ne 200) { return [pscustomobject]@{ StatusCode = $script:SitePagesDriveStatus; Text = '{}' } }
                        return Reply @{ id = 'drive-pages' }
                    }
                    default { throw "unexpected $Uri" }
                }
            }
        }
    }

    It 'finds a normal document library in the site''s drives' {
        Use-FakeSite
        Resolve-EvergreenDrive -SiteUrl $Site -LibraryName 'Documents' | Should -Be 'drive-docs'
        Should -Invoke Invoke-EvergreenGraph -Times 0 -Exactly -ParameterFilter { $Uri -match '/lists' }
    }
    It 'finds Site Pages through the site''s lists (Graph leaves it out of /drives)' {
        Use-FakeSite
        Resolve-EvergreenDrive -SiteUrl $Site -LibraryName 'SitePages' | Should -Be 'drive-pages'
        Resolve-EvergreenDrive -SiteUrl $Site -LibraryName 'Site Pages' | Should -Be 'drive-pages'
    }
    It 'explains when Graph refuses the library''s files' {
        Use-FakeSite -SitePagesDriveStatus 404
        { Resolve-EvergreenDrive -SiteUrl $Site -LibraryName 'SitePages' } | Should -Throw '*returned HTTP 404*'
    }
    It 'explains when the library does not exist' {
        Use-FakeSite
        { Resolve-EvergreenDrive -SiteUrl $Site -LibraryName 'Nope' } | Should -Throw "*Library 'Nope' not found*"
    }
}
