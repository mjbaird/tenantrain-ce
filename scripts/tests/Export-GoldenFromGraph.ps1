# CI helper: converts the Graph-shaped fixture with Publish-Evergreen.ps1's own rules and
# writes the document, so tools/test/compare-golden.mjs can assert it is byte-for-byte the
# same data as the JS-built samples/evergreen.sample.json.
param([Parameter(Mandatory)][string]$OutFile)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..' 'Publish-Evergreen.ps1')
$graph = @((Get-Content -Raw (Join-Path $PSScriptRoot 'fixtures' 'graph-messages.sample.json') | ConvertFrom-Json -Depth 64).value)
$sample = Read-EvergreenJsonText (Get-Content -Raw (Join-Path $PSScriptRoot '..' '..' 'samples' 'evergreen.sample.json'))
$msgs = foreach ($g in $graph) { ConvertFrom-GraphMessage -Message $g }
$doc = New-EvergreenDocument -Messages @($msgs) -Generated (ConvertTo-EvergreenDate $sample.meta.generated) -DaysBack 90 -Generator 'tools/build-sample.mjs' -Sample
$full = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutFile)
[IO.File]::WriteAllText($full, (ConvertTo-EvergreenJson $doc), [Text.UTF8Encoding]::new($false))
