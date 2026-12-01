# scripts

`Publish-Evergreen.ps1` (Phase 2) — installs Evergreen CE and keeps `evergreen.json` current
by editing it in place in the SharePoint library (no local files, schedule-friendly).

| Mode | What it does |
|---|---|
| `-Install` | Creates `/sites/TR-Evergreen-CE`, the `Evergreen` library, permissions, the first `evergreen.json`, and the app page |
| _(default)_ | Scheduled sync: read JSON from the library → merge Message Center changes in memory → write back with `If-Match` (skipped if unchanged) |
| `-Rebuild` | Full pull (missing file or schema change) |
| `-UseSampleData` | Demo mode — no tenant calls |

See [`../docs/plan.md`](../docs/plan.md#phase-2--publish-evergreenps1).
