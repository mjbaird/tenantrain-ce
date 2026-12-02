// Reference implementation of the Evergreen data-contract rules (docs/data-contract.md).
// Publish-Evergreen.ps1 must produce exactly what these functions produce; the sample
// builder and check-data.mjs both use them so the rules live in one place.
// No dependencies — runs on plain Node 18+.

export const SCHEMA_VERSION = 1;

/** Tabs in display order. Tag-keyed tabs match a message tag case-insensitively. */
export const TAB_DEFS = [
  { key: 'all', label: 'All' },
  { key: 'critical-high', label: 'Urgent' },
  { key: 'major', label: 'Major update' },
  { key: 'admin impact', label: 'Admin impact' },
  { key: 'user impact', label: 'User impact' },
  { key: 'new feature', label: 'New feature' },
  { key: 'retirement', label: 'Retirement' },
  { key: 'updated message', label: 'Updated message' },
  { key: 'plan for change', label: 'Plan for change' },
  { key: 'prevent/fix issue', label: 'Prevent/fix issue' },
  { key: 'stay informed', label: 'Stay informed' }
];

const CATEGORY_TAG = {
  planForChange: 'Plan for change',
  preventOrFixIssue: 'Prevent/fix issue',
  stayInformed: 'Stay informed'
};

/**
 * Display tags for a Graph serviceUpdateMessage:
 *   1. Microsoft's own tags, minus any starting with "Major" (isMajor carries that);
 *   2. 'Retirement' / 'New feature' when the TITLE matches keywords (body is ignored);
 *   3. the category bucket as a tag.
 * Order is preserved; duplicates are dropped (first wins, case-sensitive).
 */
export function deriveTags({ tags = [], title = '', category } = {}) {
  const out = [];
  const has = (re) => out.some((t) => re.test(t));
  for (const t of tags || []) {
    if (!/^major/i.test(t)) out.push(t);
  }
  const lower = String(title).toLowerCase();
  if (/retir|deprecat|sunset|end of support/.test(lower) && !has(/retire/i)) out.push('Retirement');
  // Whole-word match: the suite's original `new ` substring test also matched "renew ".
  if (/\b(introducing|now available|new)\b/.test(lower) && !has(/new feature/i)) out.push('New feature');
  if (CATEGORY_TAG[category]) out.push(CATEGORY_TAG[category]);
  return [...new Set(out)];
}

/** Admin center deep link for a message id. */
export const messageUrl = (id) =>
  `https://admin.microsoft.com/Adminportal/Home#/MessageCenter/:/messages/${id}`;

/** True when the message belongs in the given tab. */
export function inTab(message, key) {
  switch (key) {
    case 'all':
      return true;
    case 'major':
      return message.isMajor === true;
    case 'critical-high':
      return message.severity === 'high' || message.severity === 'critical' || !!message.actionRequired;
    default:
      return (message.tags || []).some((t) => t.toLowerCase() === key);
  }
}

const ordinal = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** OrdinalIgnoreCase, matching PowerShell's [StringComparer]::OrdinalIgnoreCase. */
export const ordinalIgnoreCase = (a, b) => ordinal(a.toUpperCase(), b.toUpperCase()) || ordinal(a, b);

/** Messages sorted newest-updated first, then id — the canonical on-disk order. */
export function sortMessages(messages) {
  return [...messages].sort(
    (a, b) => Date.parse(b.lastModified) - Date.parse(a.lastModified) || ordinal(a.id, b.id)
  );
}

/**
 * Builds the full file from messages + run info, recomputing every derived field
 * (services, tabDefs, meta counts). Callers never hand-maintain those.
 */
export function buildDocument(messages, { generated, daysBack, generator, sample } = {}) {
  const sorted = sortMessages(messages);
  const services = [...new Set(sorted.flatMap((m) => m.services))].sort(ordinalIgnoreCase);
  const meta = {
    generated,
    daysBack,
    totalMessages: sorted.length,
    majorCount: sorted.filter((m) => m.isMajor).length,
    servicesCount: services.length
  };
  if (generator) meta.generator = generator;
  if (sample) meta.sample = true;
  return {
    schemaVersion: SCHEMA_VERSION,
    meta,
    services,
    tabDefs: TAB_DEFS.map((t) => ({ ...t, count: sorted.filter((m) => inTab(m, t.key)).length })),
    messages: sorted
  };
}

/**
 * Checks the invariants JSON Schema can't express. Returns a list of problems
 * (empty = OK). Works on CE files and on full-suite files (a superset).
 */
export function checkInvariants(doc) {
  const problems = [];
  const msgs = Array.isArray(doc.messages) ? doc.messages : [];
  const services = new Set(doc.services || []);

  if (doc.schemaVersion !== SCHEMA_VERSION) problems.push(`schemaVersion is ${doc.schemaVersion}, expected ${SCHEMA_VERSION}`);

  const ids = new Set();
  for (const m of msgs) {
    if (ids.has(m.id)) problems.push(`duplicate message id ${m.id}`);
    ids.add(m.id);
    if (!Array.isArray(m.services) || m.services[0] !== m.service) problems.push(`${m.id}: service must equal services[0]`);
    for (const s of m.services || []) if (!services.has(s)) problems.push(`${m.id}: service "${s}" missing from top-level services`);
    for (const f of ['start', 'end', 'actionRequired', 'lastModified']) {
      if (m[f] != null && Number.isNaN(Date.parse(m[f]))) problems.push(`${m.id}: ${f} is not a parseable date`);
    }
  }

  const sortedServices = [...services].sort(ordinalIgnoreCase);
  if (JSON.stringify(sortedServices) !== JSON.stringify(doc.services)) problems.push('services must be unique and sorted ascending (ordinal, ignoring case)');

  const meta = doc.meta || {};
  if (meta.totalMessages !== msgs.length) problems.push(`meta.totalMessages ${meta.totalMessages} != ${msgs.length}`);
  const major = msgs.filter((m) => m.isMajor).length;
  if (meta.majorCount !== major) problems.push(`meta.majorCount ${meta.majorCount} != ${major}`);
  if (meta.servicesCount !== (doc.services || []).length) problems.push(`meta.servicesCount ${meta.servicesCount} != ${(doc.services || []).length}`);

  for (const t of doc.tabDefs || []) {
    const n = msgs.filter((m) => inTab(m, t.key)).length;
    if (t.count !== n) problems.push(`tab "${t.key}" count ${t.count} != ${n}`);
  }
  return problems;
}
