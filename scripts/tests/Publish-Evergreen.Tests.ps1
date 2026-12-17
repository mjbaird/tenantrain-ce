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
        Should -Invoke Publish-EvergreenFile -Times 1 -Exactly -ParameterFilter { $Location.File -eq '/sites/TenantRainCE/SitePages/evergreen.json' }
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

Describe 'Standalone HTML dashboard (-OutHtml)' {
    It 'writes one self-contained file with the data embedded, and the JSON too' {
        $html = Join-Path $TestDrive 'evergreen.html'
        $json = Join-Path $TestDrive 'evergreen.json'
        $r = & $ScriptPath -UseSampleData -OutHtml $html -OutFile $json
        $r.Status | Should -Be 'WrittenToFile'
        $r.Location | Should -Be "$json, $html"
        $text = [IO.File]::ReadAllText($html)
        $text | Should -BeLike '<!DOCTYPE html>*'
        $text | Should -Not -Match '\{\{(DATA|NONCE|TITLE|GENERATOR)\}\}'
        $text | Should -Not -Match '<(link|script)[^>]+(src|href)=' -Because 'nothing is loaded from elsewhere'
        $m = [regex]::Match($text, '<script type="application/json" id="evergreen-data">(.*?)</script>', 'Singleline')
        $m.Success | Should -BeTrue
        (Read-EvergreenJsonText $m.Groups[1].Value).meta.totalMessages | Should -Be $Sample.meta.totalMessages
        Test-Path $json | Should -BeTrue
    }

    It 'keeps message text from ending the data block or running script' {
        $msg = ConvertTo-EvergreenStoredMessage ([pscustomobject]@{
            id = 'MC1'; title = 'Bad </script><script>alert(1)</script>'; service = 'X'; services = @('X'); severity = 'normal'
            isMajor = $false; tags = @(); lastModified = '2026-11-01T00:00:00Z'; url = 'https://example.invalid/'
            body = '<img src=x onerror=alert(1)><!-- <script>alert(2)</script>' })
        $doc = ConvertTo-EvergreenDocument -Messages @($msg) -Generated '2026-11-02T00:00:00Z' -DaysBack 90
        $text = ConvertTo-EvergreenHtml -Document $doc -Title 'A <b>title</b>'
        ([regex]::Matches($text, '<script')).Count | Should -Be 2 -Because 'only the data block and the dashboard script'
        $text | Should -Match '<title>A &lt;b&gt;title&lt;/b&gt;</title>'
        $nonce = [regex]::Match($text, "script-src 'nonce-([^']+)'").Groups[1].Value
        $nonce | Should -Not -BeNullOrEmpty
        $text | Should -Match ([regex]::Escape("<script nonce=`"$nonce`">"))
        $m = [regex]::Match($text, '<script type="application/json" id="evergreen-data">(.*?)</script>', 'Singleline')
        (Read-EvergreenJsonText $m.Groups[1].Value).messages[0].title | Should -Be $msg.title
    }

    It 'uses a new nonce for every file' {
        $doc = ConvertTo-EvergreenDocument -Messages @() -Generated '2026-11-02T00:00:00Z' -DaysBack 90
        $a = [regex]::Match((ConvertTo-EvergreenHtml -Document $doc), "nonce-([^']+)").Groups[1].Value
        $b = [regex]::Match((ConvertTo-EvergreenHtml -Document $doc), "nonce-([^']+)").Groups[1].Value
        $a | Should -Not -Be $b
    }

    It 'signs in without an app registration only when no -ClientId is given' {
        Test-EvergreenGraphOnly -Auth @{ Mode = 'Interactive'; ClientId = $null } | Should -BeTrue
        Test-EvergreenGraphOnly -Auth @{ Mode = 'Device'; ClientId = '' } | Should -BeTrue
        Test-EvergreenGraphOnly -Auth @{ Mode = 'Interactive'; ClientId = 'abc' } | Should -BeFalse
        Test-EvergreenGraphOnly -Auth @{ Mode = 'ManagedIdentity'; ClientId = $null } | Should -BeFalse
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


Describe 'The data file through SharePoint REST (Site Pages)' {
    BeforeAll {
        $Site = 'https://contoso.sharepoint.com/sites/TenantRainCE'
        $Loc = Get-EvergreenFileLocation -SiteUrl $Site -LibraryName 'SitePages' -FileName 'evergreen.json'
        function Reply([int]$Code, $Obj) { [pscustomobject]@{ StatusCode = $Code; Text = $(if ($null -ne $Obj) { $Obj | ConvertTo-Json -Depth 5 } else { '' }) } }
        # SharePoint stand-in. $script:File = $null (missing) or @{ Level; ETag; Body };
        # $script:CanPublish = $false makes Publish/CheckIn leave the draft.
        function Use-FakeSharePoint {
            Mock Invoke-EvergreenSharePoint {
                if ($Uri -match '/Publish\(') {
                    if ($script:CanPublish) { $script:File.Level = 1 }
                    return Reply 200 $null
                }
                if ($Uri -match '/CheckIn\(') { if ($script:CanPublish) { $script:File.Level = 2 }; return Reply 200 $null }
                if ($Uri -match 'AddUsingPath') { $script:File = @{ Level = 2; ETag = '"{F},1"'; Body = [Text.Encoding]::UTF8.GetString($Body) }; return Reply 200 @{} }
                if ($Uri -match '/\$value$' -and $Method -eq 'POST') {
                    if ($Headers['IF-MATCH'] -ne $script:File.ETag) { return Reply 412 $null }
                    $script:File.Body = [Text.Encoding]::UTF8.GetString($Body); $script:File.Level = 2; $script:File.ETag = '"{F},9"'
                    return Reply 204 $null
                }
                if (-not $script:File) { return Reply 404 $null }
                if ($Uri -match '/\$value$') { return [pscustomobject]@{ StatusCode = 200; Text = $script:File.Body } }
                return Reply 200 @{ ETag = $script:File.ETag; Level = $script:File.Level }
            }
        }
    }
    BeforeEach { $script:CanPublish = $true; $script:File = $null; Use-FakeSharePoint }

    It 'builds server-relative paths and escapes quotes and spaces' {
        $Loc.File | Should -Be '/sites/TenantRainCE/SitePages/evergreen.json'
        $Loc.FileApi | Should -Be "$Site/_api/web/GetFileByServerRelativePath(decodedurl='%2Fsites%2FTenantRainCE%2FSitePages%2Fevergreen.json')"
        $Loc.Url | Should -Be "$Site/SitePages/evergreen.json"
        (Get-EvergreenFileLocation -SiteUrl $Site -LibraryName "Bob's Docs" -FileName 'e.json').FileApi | Should -Match "Bob%27%27s%20Docs"
    }
    It 'reads a missing file as not existing' {
        (Read-EvergreenFile -Location $Loc).Exists | Should -BeFalse
    }
    It 'reads ETag, draft state and content' {
        $script:File = @{ Level = 2; ETag = '"{F},3"'; Body = '{"schemaVersion":1,"messages":[]}' }
        $f = Read-EvergreenFile -Location $Loc
        $f.Exists | Should -BeTrue
        $f.ETag | Should -Be '"{F},3"'
        $f.NeedsPublish | Should -BeTrue
        $f.Document.schemaVersion | Should -Be 1
    }
    It 'creates a new file with AddUsingPath (overwrite)' {
        Write-EvergreenFile -Location $Loc -Json '{"a":1}' | Should -BeTrue
        Should -Invoke Invoke-EvergreenSharePoint -Times 1 -Exactly -ParameterFilter { $Uri -match "AddUsingPath\(decodedurl='evergreen\.json',overwrite=true\)" }
        $script:File.Body | Should -Be '{"a":1}'
    }
    It 'replaces an existing file only if its ETag still matches (IF-MATCH)' {
        $script:File = @{ Level = 1; ETag = '"{F},3"'; Body = 'old' }
        Write-EvergreenFile -Location $Loc -Json 'new' -ETag '"{F},3"' | Should -BeTrue
        Should -Invoke Invoke-EvergreenSharePoint -Times 1 -Exactly -ParameterFilter { $Headers['X-HTTP-Method'] -eq 'PUT' -and $Headers['IF-MATCH'] -eq '"{F},3"' }
        Write-EvergreenFile -Location $Loc -Json 'newer' -ETag '"{F},3"' | Should -BeFalse   # someone else wrote it
        $script:File.Body | Should -Be 'new'
    }
    It 'recognises levels: 1 published, 2 draft, 255 checked out' {
        Test-EvergreenNeedsPublish 1 | Should -BeFalse
        Test-EvergreenNeedsPublish 2 | Should -BeTrue
        Test-EvergreenNeedsPublish 255 | Should -BeTrue
        Test-EvergreenNeedsPublish $null | Should -BeFalse
    }
    It 'does nothing when the file is already published' {
        $script:File = @{ Level = 1; ETag = 'x'; Body = '' }
        Publish-EvergreenFile -Location $Loc | Should -Be 'NotNeeded'
        Should -Invoke Invoke-EvergreenSharePoint -Times 0 -Exactly -ParameterFilter { $Method -eq 'POST' }
    }
    It 'publishes a draft as a major version' {
        $script:File = @{ Level = 2; ETag = 'x'; Body = '' }
        Publish-EvergreenFile -Location $Loc | Should -Be 'Published'
        Should -Invoke Invoke-EvergreenSharePoint -Times 1 -Exactly -ParameterFilter { $Method -eq 'POST' -and $Uri -match '/Publish\(comment=' }
    }
    It 'checks in (major) then publishes a checked-out file' {
        $script:File = @{ Level = 255; ETag = 'x'; Body = '' }
        Publish-EvergreenFile -Location $Loc | Should -Be 'Published'
        Should -Invoke Invoke-EvergreenSharePoint -Times 1 -Exactly -ParameterFilter { $Uri -match '/CheckIn\(comment=.*,checkintype=1\)' }
    }
    It 'reports a draft and warns when publishing does not take' {
        $script:File = @{ Level = 2; ETag = 'x'; Body = '' }; $script:CanPublish = $false
        $out = Publish-EvergreenFile -Location $Loc 3>&1
        ($out | Where-Object { $_ -is [string] }) | Should -Be 'Draft'
        ($out | Where-Object { $_ -is [System.Management.Automation.WarningRecord] } | ForEach-Object Message) -join ' ' | Should -Match 'still a draft'
    }
    It 'end to end: create, publish, then an unchanged sync leaves it alone' {
        Mock Get-EvergreenMessageList { @() }
        Mock Get-EvergreenMessageIndex { @() }
        $r = Sync-Evergreen -SiteUrl $Site -LibraryName 'SitePages' -FileName 'evergreen.json' -DaysBack 90 -NowUtc ([datetime]'2026-12-01')
        $r.Status | Should -Be 'Created'
        $r.Publication | Should -Be 'Published'
        $script:File.Level | Should -Be 1
        $r2 = Sync-Evergreen -SiteUrl $Site -LibraryName 'SitePages' -FileName 'evergreen.json' -DaysBack 90 -NowUtc ([datetime]'2026-12-01')
        $r2.Status | Should -Be 'Unchanged'
        $r2.Publication | Should -Be 'NotNeeded'
    }
}

Describe 'The data file through Microsoft Graph (TenantRainData)' {
    BeforeAll {
        $Site = 'https://contoso.sharepoint.com/sites/TenantRainCE'
        $AppId = '11111111-2222-3333-4444-555555555555'
        function Reply([int]$Code, $Obj) { [pscustomobject]@{ StatusCode = $Code; Text = $(if ($null -ne $Obj) { $Obj | ConvertTo-Json -Depth 8 } else { '' }) } }
        # Graph stand-in: one site, one TenantRainData drive. $script:File = $null or @{ ETag; Body };
        # $script:SiteDenied = $true answers site lookups with 403 (an identity granted only the file);
        # $script:Perms holds grants; $script:BetaOnly makes v1.0 refuse permission calls.
        function Use-FakeGraph {
            Mock Invoke-EvergreenGraph {
                $u = $Uri -replace '^https://graph\.microsoft\.com/(v1\.0|beta)/', ''
                $isBeta = $Uri -match '/beta/'
                if ($u -match '/permissions$') {
                    if ($script:BetaOnly -and -not $isBeta) { return Reply 400 @{ error = @{ code = 'invalidRequest' } } }
                    if ($Method -eq 'POST') { $script:Perms += , (ConvertFrom-Json $Body); $script:PermUri = $u; return Reply 201 @{ id = 'p1' } }
                    return Reply 200 @{ value = @($script:Perms) }
                }
                if ($u -like 'sites/*' -and $script:SiteDenied) { return $(throw "Graph GET $Uri failed: HTTP 403") }
                if ($u -like 'sites/contoso.sharepoint.com:/sites/TenantRainCE*') { return Reply 200 @{ id = 'site1' } }
                if ($u -like 'sites/site1/drives*') {
                    return Reply 200 @{ value = @(@{ id = 'drvPages'; name = 'Site Pages'; webUrl = "$Site/SitePages" },
                                                  @{ id = 'drv1'; name = 'TenantRainData'; webUrl = "$Site/TenantRainData" }) }
                }
                if ($u -like 'shares/u!*') {
                    if (-not $script:File) { return $(throw "Graph GET $Uri failed: HTTP 404") }
                    return Reply 200 @{ id = 'item1'; parentReference = @{ driveId = 'drv1' } }
                }
                if ($u -like 'drives/drv1/list*') { return Reply 200 @{ id = 'list1' } }
                if ($u -like 'drives/drv1/root:/evergreen.json:/content' -and $Method -eq 'PUT') {
                    $script:File = @{ ETag = '"{I},1"'; Body = [Text.Encoding]::UTF8.GetString($Body) }
                    return Reply 201 @{ id = 'item1' }
                }
                if ($u -like 'drives/drv1/root:/evergreen.json*') { if ($script:File) { return Reply 200 @{ id = 'item1' } } else { return Reply 404 $null } }
                if ($u -like 'drives/drv1/items/item1/content' -and $Method -eq 'PUT') {
                    if ($Headers['If-Match'] -and $Headers['If-Match'] -ne $script:File.ETag) { return Reply 412 $null }
                    $script:File.Body = [Text.Encoding]::UTF8.GetString($Body); $script:File.ETag = '"{I},9"'
                    return Reply 200 @{ id = 'item1' }
                }
                if ($u -like 'drives/drv1/items/item1/createUploadSession') {
                    if ($Headers['If-Match'] -and $Headers['If-Match'] -ne $script:File.ETag) { return Reply 412 $null }
                    $script:Upload = [Collections.Generic.List[byte]]::new()
                    return Reply 200 @{ uploadUrl = 'https://upload.example/session1' }
                }
                if ($u -like 'drives/drv1/items/item1/content') { return [pscustomobject]@{ StatusCode = 200; Text = $script:File.Body } }
                if ($u -like 'drives/drv1/items/item1*') { if ($script:File) { return Reply 200 @{ id = 'item1'; eTag = $script:File.ETag } } else { return Reply 404 $null } }
                throw "Unexpected Graph call in test: $Method $Uri"
            }
            Mock Send-EvergreenUploadChunk {
                $script:Upload.AddRange($Chunk)
                $total = [int]($Range -replace '^.*/', '')
                if ($script:Upload.Count -lt $total) { return [pscustomobject]@{ StatusCode = 202; Text = '{}' } }
                $script:File.Body = [Text.Encoding]::UTF8.GetString($script:Upload.ToArray()); $script:File.ETag = '"{I},10"'
                [pscustomobject]@{ StatusCode = 200; Text = '{"id":"item1"}' }
            }
        }
        function New-Loc([string]$Id) { Get-EvergreenDataLocation -SiteUrl $Site -LibraryName 'TenantRainData' -FileName 'evergreen.json' -DataFileId $Id }
    }
    BeforeEach { $script:File = $null; $script:SiteDenied = $false; $script:Perms = @(); $script:BetaOnly = $false; $script:PermUri = $null; Use-FakeGraph }

    It 'uses Graph for its own library and SharePoint REST for Site Pages' {
        (New-Loc).Kind | Should -Be 'Graph'
        (New-Loc).Url | Should -Be "$Site/TenantRainData/evergreen.json"
        (Get-EvergreenDataLocation -SiteUrl $Site -LibraryName 'SitePages' -FileName 'evergreen.json').Kind | Should -Be 'SharePoint'
    }
    It 'takes -DataFileId as drive/item and rejects anything else' {
        $l = New-Loc 'b!abc/01XYZ'
        $l.DriveId | Should -Be 'b!abc'; $l.ItemId | Should -Be '01XYZ'; $l.Resolved | Should -BeTrue
        { New-Loc 'nonsense' } | Should -Throw '*DataFileId*'
    }
    It 'ignores quotes passed through literally from a scheduled task' {
        foreach ($id in "'b!abc/01XYZ'", '"b!abc/01XYZ"', " 'b!abc/01XYZ' ") {
            $l = New-Loc $id
            $l.DriveId | Should -Be 'b!abc'; $l.ItemId | Should -Be '01XYZ'
        }
    }
    It 'encodes a URL for /shares as unpadded base64url' {
        ConvertTo-EvergreenShareToken 'https://a/b?c' | Should -Be 'u!aHR0cHM6Ly9hL2I_Yw'
    }
    It 'reads a missing file as not existing, then creates it in the library' {
        $l = New-Loc
        (Read-EvergreenFile -Location $l).Exists | Should -BeFalse
        Write-EvergreenFile -Location $l -Json '{"a":1}' | Should -BeTrue
        $l.ItemId | Should -Be 'item1'
        $script:File.Body | Should -Be '{"a":1}'
    }
    It 'reads eTag and content, and never needs publishing' {
        $script:File = @{ ETag = '"{I},3"'; Body = '{"schemaVersion":1,"messages":[]}' }
        $f = Read-EvergreenFile -Location (New-Loc)
        $f.Exists | Should -BeTrue; $f.ETag | Should -Be '"{I},3"'; $f.NeedsPublish | Should -BeFalse
        $f.Document.schemaVersion | Should -Be 1
        Publish-EvergreenFile -Location (New-Loc) | Should -Be 'NotNeeded'
    }
    It 'replaces the file only if its eTag still matches (If-Match)' {
        $script:File = @{ ETag = '"{I},3"'; Body = 'old' }
        $l = New-Loc 'drv1/item1'
        Write-EvergreenFile -Location $l -Json 'new' -ETag '"{I},3"' | Should -BeTrue
        Write-EvergreenFile -Location $l -Json 'newer' -ETag '"{I},3"' | Should -BeFalse
        $script:File.Body | Should -Be 'new'
    }
    It 'uploads a large file in chunks through an upload session, still conditional' {
        $script:File = @{ ETag = '"{I},3"'; Body = 'old' }
        $json = '{"pad":"' + ('x' * 5000) + '"}'
        Write-EvergreenGraphFile -Location (New-Loc 'drv1/item1') -Json $json -ETag '"{I},3"' -SimpleUploadLimit 1000 -ChunkSize 2048 | Should -BeTrue
        $script:File.Body | Should -Be $json
        Should -Invoke Send-EvergreenUploadChunk -Times 3 -Exactly
        Write-EvergreenGraphFile -Location (New-Loc 'drv1/item1') -Json $json -ETag '"stale"' -SimpleUploadLimit 1000 | Should -BeFalse
    }
    It 'with only the file granted: finds it through its URL instead of the site' {
        $script:File = @{ ETag = '"{I},3"'; Body = '{"schemaVersion":1}' }
        $script:SiteDenied = $true
        $l = New-Loc
        (Read-EvergreenFile -Location $l).Exists | Should -BeTrue
        $l.DriveId | Should -Be 'drv1'; $l.ItemId | Should -Be 'item1'
    }
    It 'with only the file granted and no way to find it: says to pass -DataFileId' {
        $script:SiteDenied = $true
        { Read-EvergreenFile -Location (New-Loc) } | Should -Throw '*-DataFileId*'
    }
    It 'grants the app Write on the file only, once' {
        $script:File = @{ ETag = '"{I},1"'; Body = '{}' }
        $g = Grant-EvergreenSyncAccess -Location (New-Loc) -AppId $AppId
        $g.Status | Should -Be 'Granted'; $g.Target | Should -Be "$Site/TenantRainData/evergreen.json"
        $script:PermUri | Should -Be 'drives/drv1/items/item1/permissions'
        $script:Perms[0].roles | Should -Be @('write')
        $script:Perms[0].grantedTo.application.id | Should -Be $AppId
        # Graph lists the grant back with grantedToV2; a second run leaves it alone.
        $script:Perms = @([pscustomobject]@{ roles = @('write'); grantedToV2 = [pscustomobject]@{ application = [pscustomobject]@{ id = $AppId } } })
        (Grant-EvergreenSyncAccess -Location (New-Loc) -AppId $AppId).Status | Should -Be 'AlreadyGranted'
    }
    It 'falls back to the beta endpoint when v1.0 refuses the grant' {
        $script:File = @{ ETag = '"{I},1"'; Body = '{}' }; $script:BetaOnly = $true
        (Grant-EvergreenSyncAccess -Location (New-Loc) -AppId $AppId).Status | Should -Be 'Granted'
        Should -Invoke Invoke-EvergreenGraph -ParameterFilter { $Method -eq 'POST' -and $Uri -like 'https://graph.microsoft.com/beta/drives/drv1/items/item1/permissions' }
    }
    It 'can grant the whole library instead' {
        $script:File = @{ ETag = '"{I},1"'; Body = '{}' }
        $g = Grant-EvergreenSyncAccess -Location (New-Loc) -AppId $AppId -Scope Library
        $g.Target | Should -Be "$Site/TenantRainData"
        $script:PermUri | Should -Be 'sites/site1/lists/list1/permissions'
    }
    It 'refuses a file grant before the file exists, and for Site Pages' {
        { Grant-EvergreenSyncAccess -Location (New-Loc) -AppId $AppId } | Should -Throw "*doesn't exist yet*"
        $pages = Get-EvergreenDataLocation -SiteUrl $Site -LibraryName 'SitePages' -FileName 'evergreen.json'
        { Grant-EvergreenSyncAccess -Location $pages -AppId $AppId } | Should -Throw '*-SyncScope Site*'
    }
    It 'end to end: create, then an unchanged sync writes nothing' {
        Mock Get-EvergreenMessageList { @() }
        Mock Get-EvergreenMessageIndex { @() }
        $r = Sync-Evergreen -SiteUrl $Site -LibraryName 'TenantRainData' -FileName 'evergreen.json' -DaysBack 90 -NowUtc ([datetime]'2026-12-01')
        $r.Status | Should -Be 'Created'; $r.Publication | Should -Be 'NotNeeded'
        $r.Location | Should -Be "$Site/TenantRainData/evergreen.json"
        $r2 = Sync-Evergreen -SiteUrl $Site -LibraryName 'TenantRainData' -FileName 'evergreen.json' -DaysBack 90 -NowUtc ([datetime]'2026-12-01') -DataFileId 'drv1/item1'
        $r2.Status | Should -Be 'Unchanged'
        Should -Invoke Invoke-EvergreenGraph -Times 1 -Exactly -ParameterFilter { $Method -eq 'PUT' }
    }
}
