# Evergreen data contract — `evergreen.json`, schemaVersion 1

The one file that connects the pieces: `Publish-Evergreen.ps1` writes it, the web part and the
Copilot component read it.

| | |
|---|---|
| Default location | `/sites/TenantRainCE/TenantRainData/evergreen.json` (before 0.2.5: `SitePages/evergreen.json`) |
| JSON Schema | [`schema/evergreen.schema.json`](../schema/evergreen.schema.json) |
| Reference rules (JS) | [`tools/lib/evergreen-data.mjs`](../tools/lib/evergreen-data.mjs) |
| Sample | [`samples/evergreen.sample.json`](../samples/evergreen.sample.json) (synthetic) |

## Compatibility principle

This contract is a **strict subset** of the file the full TenantRain suite writes. Every field
here has the same name, type and meaning there, so:

- the CE web part can read a suite file, and
- a suite dashboard can read a CE file (it treats suite-only features as switched off).

Both rules follow from two requirements:

- **Readers** must ignore fields they don't know. The schema allows extra properties everywhere.
- **Writers** must not change the meaning of an existing field. Adding a field is a minor
  change. Removing or redefining one requires a new `schemaVersion`.

## Top level

| Field | Type | Notes |
|---|---|---|
| `schemaVersion` | `1` | Readers refuse unknown versions; the sync script rebuilds from scratch |
| `meta` | object | Run information and counts — see below |
| `services` | string[] | Every service used by any message, unique, sorted ascending by **ordinal ignoring case** (PowerShell `[StringComparer]::OrdinalIgnoreCase`) |
| `tabDefs` | object[] | Category tabs in display order with precomputed counts |
| `messages` | object[] | Sorted newest `lastModified` first, then `id` |

## `meta`

| Field | Req. | Type | Notes |
|---|---|---|---|
| `generated` | ✔ | date-time | When the data last changed (runs that change nothing don't rewrite the file) |
| `daysBack` | ✔ | int | Retention window in days |
| `totalMessages` | ✔ | int | `= messages.length` |
| `majorCount` | ✔ | int | Messages with `isMajor` |
| `servicesCount` | ✔ | int | `= services.length` |
| `generator` | | string | e.g. `Publish-Evergreen.ps1 0.2.7` |
| `sample` | | bool | `true` for synthetic data; readers may show a "Sample data" badge |
| `generatedDisplay` | | string | Suite legacy. Readers should format `generated` themselves |

CE never writes tenant-identifying fields (`tenantId`, `account`, `spSiteUrl`, …). Suite files
may contain them; CE readers ignore them.

## `messages[]`

| Field | Type | Graph source (`serviceUpdateMessage`) | Notes |
|---|---|---|---|
| `id` | string | `id` | `MC` + digits |
| `title` | string | `title` | |
| `service` | string | `services` | Primary service = `services[0]`; the group it's listed under |
| `services` | string[] | `services` | Primary first, then the rest in Graph order |
| `severity` | `normal` \| `high` \| `critical` | `severity` | |
| `isMajor` | bool | `isMajorChange` | |
| `tags` | string[] | `tags`, `title`, `category` | Derived — see below |
| `actionRequired` | date-time \| null | `actionRequiredByDateTime` | Act-by date |
| `start` | date-time \| null | `startDateTime` | Shown as **Published** |
| `end` | date-time \| null | `endDateTime` | Expiry |
| `lastModified` | date-time | `lastModifiedDateTime` | Shown as **Updated**. Drives sort, retention and merge |
| `body` | string (HTML) | `body.content` | **Untrusted** — readers must sanitize before rendering |
| `url` | string | — | `https://admin.microsoft.com/Adminportal/Home#/MessageCenter/:/messages/{id}` |

**Date-times** are ISO 8601 with an offset. CE writers emit UTC with `Z`. Readers must accept any
offset and up to 7 fractional digits (suite files look like `2026-09-09T11:46:18.7270000-05:00`).
Always compare dates as dates, never as strings.

## Derived fields

### `tags`

Built in this order, with duplicates removed (first one wins):

1. Microsoft's `tags`, except any starting with `Major` (`isMajor` already carries that).
2. **Title** keywords (the body is ignored):
   - `retir` / `deprecat` / `sunset` / `end of support` → `Retirement`, unless a tag containing
     "retire" is already present.
   - whole words `introducing` / `now available` / `new` → `New feature`, unless already present.
3. The category: `planForChange` → `Plan for change`, `preventOrFixIssue` →
   `Prevent/fix issue`, `stayInformed` → `Stay informed`.

> **Deviation from the suite:** CE matches whole words for `new`. The suite's substring test
> also tags titles containing "renew" as `New feature`.

### `tabDefs`

| key | label | A message is counted when |
|---|---|---|
| `all` | All | always |
| `critical-high` | Urgent | `severity` is `high` or `critical`, **or** `actionRequired` is set |
| `major` | Major update | `isMajor` |
| `admin impact`, `user impact`, `new feature`, `retirement`, `updated message`, `plan for change`, `prevent/fix issue`, `stay informed` | Same words, title-cased | a tag equals the key, ignoring case |

Writers recompute `services`, `tabDefs` and the `meta` counts on **every** write, never
incrementally. `buildDocument()` in the reference module is the canonical implementation.

## Sync semantics

Implemented by `Publish-Evergreen.ps1` ([docs/publish-evergreen.md](publish-evergreen.md)):

- **Identity:** messages are merged by `id`. A message whose `lastModified` differs from Message
  Center's (compared as instants) is re-fetched and replaced entirely.
- **Reconciliation:** each run lists every Message Center id + `lastModifiedDateTime` (no
  bodies), so new, changed **and withdrawn** messages are all detected. Only new/changed
  messages are fetched in full; above 20 changes it does one paged full pull instead.
- **Retention:** a message is kept while Message Center still lists it **and** its
  `lastModified` is within `daysBack` days of the run.
- **No-op runs don't write.** If the content (everything except `meta.generated` and
  `meta.generator`) is unchanged, the file isn't touched, so `meta.generated` means "last time
  the data changed".
- **Concurrency:** the file is written with `If-Match: <eTag>` read *before* its content; on HTTP
  412 the run re-reads and retries (3 attempts).
- **Rebuild:** a missing file, invalid JSON, an unknown `schemaVersion` or `-Rebuild` triggers a
  full pull.

## File format

- UTF-8. Writers emit **no BOM**; readers strip one if present.
- Production files may be compact. The committed sample is pretty-printed for readable diffs.
- Size: about 4 KB per message (mostly `body`). 500 messages ≈ 2 MB.

## Checking a file

```bash
npm test                                         # rule unit tests
node tools/check-data.mjs path/to/evergreen.json # structure + invariants
npm run check                                    # the committed sample, incl. tenant-data guard
npx ajv-cli@5 validate --spec=draft2020 \
  -s schema/evergreen.schema.json -d path/to/evergreen.json
```

`--sample` mode additionally requires `meta.sample: true` and rejects tenant fields, GUIDs and any
SharePoint host other than `contoso`. CI runs it on every push.

## Regenerating the sample

Edit the message list in `tools/build-sample.mjs`, then run `npm run sample`. CI fails if the
committed sample doesn't match the builder's output.
