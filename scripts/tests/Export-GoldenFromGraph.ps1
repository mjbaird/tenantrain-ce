# CI helper: converts the Graph-shaped fixture with Publish-Evergreen.ps1's own rules and
# writes the document, so tools/test/compare-golden.mjs can assert it holds exactly the
# same data as the JS-built samples/evergreen.sample.json.
param([Parameter(Mandatory)][string]$OutFile)
$ErrorActionPreference = 'Stop'
# Resolve first: dot-sourcing Publish-Evergreen.ps1 also runs its param block, which resets
# same-named variables in this scope (it has an -OutFile parameter too).
$goldenPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutFile)
. (Join-Path $PSScriptRoot '..' 'Publish-Evergreen.ps1')
$graph = @((Get-Content -Raw (Join-Path $PSScriptRoot 'fixtures' 'graph-messages.sample.json') | ConvertFrom-Json -Depth 64).value)
$sample = Read-EvergreenJsonText (Get-Content -Raw (Join-Path $PSScriptRoot '..' '..' 'samples' 'evergreen.sample.json'))
$msgs = foreach ($g in $graph) { ConvertFrom-GraphMessage -Message $g }
$doc = ConvertTo-EvergreenDocument -Messages @($msgs) -Generated (ConvertTo-EvergreenDate $sample.meta.generated) -DaysBack 90 -Generator 'tools/build-sample.mjs' -Sample
[IO.File]::WriteAllText($goldenPath, (ConvertTo-EvergreenJson $doc), [Text.UTF8Encoding]::new($false))
