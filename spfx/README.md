# spfx — Evergreen web part (and, next, the Copilot component)

SharePoint Framework **1.24.2** solution, React 18.

| Component | What it is |
|---|---|
| **Evergreen — Message Center** web part | The full Evergreen dashboard: masthead search, filter rail (group, sort, dates, categories, services), service-grouped message list, detail drawer, eight themes, "new since your last visit". Runs as a **full-page app** (`SharePointFullPage`), a normal web part, or a Teams tab. |

Every message has a **share menu** (⋮ on the row and in the detail drawer), the same one as the TenantRain dashboard:

| Action | What it does |
|---|---|
| Copy link | Copies `<this page>#mc=MC123456`. Opening it filters the page to that message and opens it. |
| Copy summary | Copies rich text (bold `MC id \| title \| (services)` line, the message, a *View on dashboard* link) that pastes cleanly into Teams and Outlook. Images inside lists are moved so Teams doesn't drop them. |
| Copy link to Admin Center | Copies the message's Microsoft 365 admin center link. |
| Share to Teams | Copies the summary and opens your Teams channel to paste it. Shown only when **Teams channel link** is set in the web part settings. |
| Share via email | Opens a new email with the message details and both links. |

The dashboard's *Chat with assignees* and *Discuss at admin call* need assignments and the review list, so they are suite-only.

No SharePoint lists. Preferences (theme, grouping, sort, rail state, seen messages) stay in the browser's local storage.

## Where the data comes from

The web part looks for `evergreen.json` (written by [`Publish-Evergreen.ps1`](../scripts/)) in this order:

1. **Data file URL** in the web part settings, if set. It can be a full URL, a server-relative URL (`/sites/...`) or a path relative to the current site.
2. **`/sites/TR-Evergreen-CE/Evergreen/evergreen.json`** on the current tenant. The tenant address is filled in at runtime, so the package contains no tenant URL.
3. **The bundled sample**, with a notice explaining what to do.

The file is read with the signed-in user's permissions, so a user who can't read the Evergreen site sees the sample plus the notice.

## Build and deploy

```bash
cd spfx
npm ci
npm run build        # lint, typecheck, unit tests, bundle -> sharepoint/solution/evergreen-ce.sppkg
```

1. Upload `sharepoint/solution/evergreen-ce.sppkg` to your tenant app catalog and choose **Enable this app and add it to all sites** (the package uses `skipFeatureDeployment`).
2. On the Evergreen site, create a page. Either:
   - **Full page app:** New ▸ *App* ▸ **Evergreen — Message Center**.
   - **Normal page:** add the web part from the *Advanced* group, ideally in a full-width section.

`npm start` serves the debug bundle for the SharePoint hosted workbench (`/_layouts/workbench.aspx`).

## Preview without SharePoint

```bash
npm run harness      # bundles scripts/harness -> temp/harness/index.html
npx http-server temp/harness   # or any static server
```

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
  evergreen/               shared app (reused by the Copilot component)
    contract.ts            evergreen.json types (docs/data-contract.md)
    model.ts               filtering, grouping, sorting — pure, unit tested
    dataSource.ts          lookup order above — unit tested
    sanitize.ts            DOMPurify for message bodies (untrusted HTML)
    share.ts               deep links, summary/email builders, clipboard — unit tested
    prefs.ts               themes + local-storage preferences
    portedCss.ts           dashboard stylesheet, scoped under .evg-ce (generated once, see below)
    styles.ts              injects the CSS once; CE-only additions
    icons.ts               the dashboard's inline SVG icons
    components/            Masthead, FilterRail, MessageGroup, MessageRow, DetailDrawer, EvergreenApp
    evergreen.sample.json  copy of ../samples/evergreen.sample.json (npm run sync-sample; CI checks it)
scripts/
  sync-sample.mjs, build-harness.mjs, harness/
```

### About `portedCss.ts`

The look comes from the TenantRain Evergreen dashboard stylesheet:
- Only the rules for the classes this UI renders are kept (about 425 of them).
- Each rule is rescoped from `:root`/`body` to `.evg-ce`, so nothing leaks into the SharePoint page or Copilot.
- The components emit the same markup and class names as the dashboard, so the styles apply unchanged.
- CE-specific tweaks go in `styles.ts`, never in `portedCss.ts`.
