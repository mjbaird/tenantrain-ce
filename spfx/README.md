# spfx — TenantRain CE solution (Evergreen web part and Copilot component)

SharePoint Framework **1.24.2** solution, React 18.

| Component | What it is |
|---|---|
| **Evergreen — Message Center** web part | The full Evergreen dashboard: masthead search, filter rail (group, sort, dates, categories, services), service-grouped message list, detail drawer, eight themes, "new since your last visit". Runs as a **full-page app** (`SharePointFullPage`), a normal web part, or a Teams tab. |
| **Evergreen** Copilot component + agent | The same dashboard inside Microsoft 365 Copilot. Inline it's a summary card for the prompt; expanded it's the full dashboard. See [Copilot](#copilot) below. |

Every message has a **share menu** (⋮ on the row and in the detail drawer), the same one as the TenantRain dashboard:

| Action | What it does |
|---|---|
| Copy link | Copies `<this page>?env=WebView#mc=MC123456`. Opening it shows the page without SharePoint's suite bar and site header, filtered to that message with the message open. |
| Copy summary | Copies rich text (bold `MC id \| title \| (services)` line, the message, a *View on dashboard* link) that pastes cleanly into Teams and Outlook. Images inside lists are moved so Teams doesn't drop them. |
| Copy link to Admin Center | Copies the message's Microsoft 365 admin center link. |
| Share to Teams | Copies the summary and opens your Teams channel to paste it. Shown only when **Teams channel link** in the web part settings is a Teams link (teams.microsoft.com or teams.cloud.microsoft). |
| Share via email | Opens a new email with the message details and both links. |

The dashboard's *Chat with assignees* and *Discuss at admin call* need assignments and the review list, so they are suite-only.

No SharePoint lists. Preferences (theme, grouping, sort, rail state, seen messages) stay in the browser's local storage.

## Where the data comes from

The web part looks for `evergreen.json` (written by [`Publish-Evergreen.ps1`](../scripts/)) in this order:

1. **Data file URL** in the web part settings, if set. It can be a full URL, a server-relative URL (`/sites/...`) or a path relative to the current site.
2. **`/sites/TenantRainCE/TenantRainData/evergreen.json`** on the current tenant. The tenant address is filled in at runtime, so the package contains no tenant URL.
   Then `/sites/TenantRainCE/SitePages/evergreen.json`, where 0.2.4 and earlier kept it, until `-Install` has moved it.
3. **The bundled sample**, with a notice explaining what to do.

The file is read with the signed-in user's permissions, so a user who can't read the Evergreen site sees the sample plus the notice.

## Copilot

The **Truffle** agent ("Truffle by TenantRain") has one tool so far, `ShowEvergreenMessages`. Truffle digs up what's
changing in Microsoft 365 (Evergreen) and, once Pulse is built, what's wrong (service health). Until then its instructions
say that service health isn't set up yet, rather than guessing. The tool is rendered by the Copilot component. The agent itself is a
declarative agent defined in `copilot/`, with its instructions in `copilot/instruction.txt`. Copilot fills in the
tool's arguments from the prompt:

| Argument | Example prompt → value |
|---|---|
| `search` | "anything about Copilot agents?" → `"Copilot agents"` |
| `services` | "what's new for Teams and Exchange" → `["Teams", "Exchange"]` (loose names are resolved to the data's service names; unknown ones become search words) |
| `categories` | "upcoming retirements" → `["retirement"]`; "anything urgent" → `["urgent"]` |
| `updatedWithinDays` | "this month" → `30` |
| `messageId` | "tell me about MC1234567" → `"MC1234567"` |

What the user sees:

- **Inline card**:
  - the active filters as chips
  - four counts: messages, major, urgent, act within 30 days
  - the top five matches; clicking one opens the full dashboard on that message
  - an **Open full dashboard** button
- **Fullscreen**: the complete Evergreen dashboard (the same code as the web part), starting from the prompt's
  filters. The detail drawer adds **✦ Ask Copilot about this**. It hands the message's full text to Copilot and asks for
  a summary: what's changing, who's affected, and what to do.
- **Grounding**: up to 40 on-screen messages are shared with Copilot as model context (`updateModelContextAsync`).
  Follow-ups like "which of these need action?" are then answered from the real data. Sample data is labelled as such.
- **Links** open through the Copilot host (`openLinkAsync`).
- **Share** links point at `/sites/TenantRainCE/SitePages/evergreen.aspx?env=WebView`, because there's no page URL
  inside Copilot.

Data comes from the same `evergreen.json` as the web part (the convention path on the current tenant), read with the
user's permissions. The card renders immediately and shows **Loading…**. If there's no answer within 15 seconds, it
falls back to the sample with a notice, so the host never waits on the component.

## Build and deploy

```bash
cd spfx
npm ci
npm run build        # lint, typecheck, unit tests, bundle -> sharepoint/solution/tenantrain-ce.sppkg + teams/truffle.zip
```

The build first removes old agent packages from `teams/`: the `.sppkg` embeds every zip in that folder, so packages from
earlier builds (for example, under an old agent name) would ride along. It finishes with `scripts/check-package.mjs`,
which fails the build unless the `.sppkg` holds exactly one agent package named after the agent in
`config/copilot-agent.json`, with a version matching the solution's (see below).

**Releasing a new package** (full steps in [docs/releasing.md](../docs/releasing.md)): the agent's version moves in lockstep with the solution. Raise the third part of the
solution version in `config/package-solution.json` (both places, keeping the fourth part at 0), then set `version` in
`copilot/manifest.json` to the same first three parts: solution `0.2.5.0` → agent `0.2.5`. `check-package.mjs` fails the
build if they don't match. This matters even when the agent didn't change: **Sync to Teams** refuses an agent version
Teams already has, and the whole sync fails. Then upload the new `.sppkg` and use **Sync to Teams** again, so SharePoint
republishes the agent as an update.

1. Upload `sharepoint/solution/tenantrain-ce.sppkg` to your tenant app catalog and choose **Enable this app and add it to all sites** (the package uses `skipFeatureDeployment`).
2. On the Evergreen site, create a page. Either:
   - **Full page app:** New ▸ *App* ▸ **Evergreen — Message Center**.
   - **Normal page:** add the web part from the *TenantRain CE* group, ideally in a full-width section.

3. **Copilot:** in the app catalog, select the TenantRain CE app and use **Add to Teams**.
   - This syncs the **Truffle** agent to your tenant's agent catalog.
   - It also fills in the tenant's SharePoint MCP endpoint, which is the `{{TENANT_MCP_URL}}` placeholder in
     `teams/truffle.zip`.
   - Then make the agent available to users under your Copilot agent policies.
   - `teams/truffle.zip` is only for the manual-packaging route Microsoft documents for special cases.
   - In **Teams**, Truffle is also an app with an **Evergreen** personal tab: the full dashboard (the web part) without
     Copilot. Chatting with Truffle stays in Copilot. The tab is declared in `copilot/manifest.json` because SPFx 1.24's
     Sync to Teams uses the agent package instead of generating a Teams app for the web part; Microsoft's
     [deployment guidance](https://learn.microsoft.com/en-us/sharepoint/dev/spfx/deployment-spfx-teams-solutions) says to
     put the agent and the Teams parts in one package.
   - **"Failed to sync solution to Teams" can be wrong.** With SPFx 1.24, SharePoint reported this for the package
     with the tab although Teams took the new version and the tab works. Check the version in the Teams admin center
     (Teams apps ▸ Manage apps ▸ Truffle) before retrying: a second sync of the same version really does fail, because
     Teams refuses a version it already has. Raise the version to try again.

   > Copilot components are generally available with SPFx 1.24 (October 2026). These steps follow Microsoft's SPFx 1.24
   > documentation but **haven't been run against a tenant from this repo yet**. Confirm them on your first
   > deployment: [release notes](https://learn.microsoft.com/en-us/sharepoint/dev/spfx/release-1.24.0),
   > [manual packaging](https://learn.microsoft.com/en-us/sharepoint/dev/spfx/copilot/package-copilot-ux-component-as-plugin).

`npm start` serves the debug bundle. On your tenant, open `/_layouts/workbench.aspx` for the web part and
`/_layouts/CopilotWorkbench.aspx` for the Copilot component.

## Preview without SharePoint

```bash
npm run harness      # bundles scripts/harness -> temp/harness/index.html
npx http-server temp/harness   # or any static server
```

`temp/harness/copilot.html` hosts the Copilot view with a stand-in bridge that records every call in
`window.__bridgeCalls`. Query parameters: `?args=<tool arguments as JSON>`, `&theme=dark`, `&mode=fullscreen`.

The harness renders the real components with the bundled sample. Query parameters:
- `?data=<url>` loads another `evergreen.json`.
- `?q=<words>` starts with a search.
- `?open=MC123456` opens a message.
- `#mc=MC123456` tests a shared link.
- `?teams=<channel link>` enables *Share to Teams*.

The harness is how the UI is checked against the TenantRain dashboard in screenshots. It is not shipped.

## Layout

```
src/
  webparts/evergreen/      web part host: loads data via SPHttpClient, property pane
  copilotComponents/evergreen/  Copilot host: tool schema (zod), inline/fullscreen view, model context, Ask Copilot
  evergreen/               shared app (reused by the Copilot component)
    contract.ts            evergreen.json types (docs/data-contract.md)
    model.ts               filtering, grouping, sorting — pure, unit tested
    dataSource.ts          lookup order above — unit tested
    sanitize.ts            DOMPurify for message bodies (untrusted HTML)
    share.ts               deep links, summary/email builders, clipboard — unit tested
    copilotArgs.ts         tool arguments -> filters (loose service names, categories, days) — unit tested
    prefs.ts               themes + local-storage preferences
    portedCss.ts           dashboard stylesheet, scoped under .evg-ce (generated once, see below)
    styles.ts              injects the CSS once; CE-only additions
    icons.ts               the dashboard's inline SVG icons
    components/            Masthead, FilterRail, MessageGroup, MessageRow, DetailDrawer, EvergreenApp
    evergreen.sample.json  copy of ../samples/evergreen.sample.json (npm run sync-sample; CI checks it)
copilot/                 agent package sources: declarativeAgent.json, instruction.txt, ai-plugin.json (seed), manifest.json, icons
scripts/
  sync-sample.mjs, build-harness.mjs, harness/
```

### About `portedCss.ts`

The look comes from the TenantRain Evergreen dashboard stylesheet:
- Only the rules for the classes this UI renders are kept (about 425 of them).
- Each rule is rescoped from `:root`/`body` to `.evg-ce`, so nothing leaks into the SharePoint page or Copilot.
- The components emit the same markup and class names as the dashboard, so the styles apply unchanged.
- CE-specific tweaks go in `styles.ts`, never in `portedCss.ts`.
