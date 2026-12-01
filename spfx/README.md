# spfx

SPFx solution (Phases 3–4):

- **Evergreen web part** — full-page app (`SharePointFullPage`) or a regular web part.
- **Evergreen Copilot component** — compact summary inline; the full dashboard when expanded
  to fullscreen in the Microsoft 365 Copilot canvas.

Both read `evergreen.json` in this order: explicit `dataUrl` → convention path
`/sites/TR-Evergreen-CE/Evergreen/evergreen.json` (tenant origin resolved at runtime) →
bundled sample data with a "not configured" banner.

See [`../docs/plan.md`](../docs/plan.md).
