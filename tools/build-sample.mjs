#!/usr/bin/env node
// Builds samples/evergreen.sample.json — SYNTHETIC Message Center data.
//
//   node tools/build-sample.mjs
//
// Every message here is fictional: invented titles, bodies and ids (MC99xxxxx, far
// beyond real Message Center numbering). Real service names are used so filters and
// grouping look realistic. Inputs are written in Graph's shape (raw tags + category)
// and run through the same derivation rules as the real sync, so the sample also
// exercises those rules. Dates are fixed so the output is reproducible; the demo
// mode in Publish-Evergreen.ps1 shifts them relative to "now".

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDocument, deriveTags, messageUrl } from './lib/evergreen-data.mjs';

const GENERATED = '2026-11-30T15:00:00Z';
const DAYS_BACK = 90;

// ---- body helpers: same section layout Microsoft uses ----
const p = (s) => `<p>${s}</p>`;
const ul = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
const body = ({ intro, when, how, prepare, extra = '' }) =>
  [
    p(intro),
    p('[When this will happen:]'),
    ul(when),
    p('[How this will affect your organization:]'),
    p(how),
    extra,
    p('[What you need to do to prepare:]'),
    p(prepare)
  ].join('');
const updated = (note, b) => p(`<b>Updated ${note}:</b> We have updated the rollout timeline below. Thank you for your patience.`) + b;
const roadmap = (n) =>
  p(`This message is associated with Microsoft 365 Roadmap ID <a href="https://www.microsoft.com/microsoft-365/roadmap?searchterms=${n}" target="_blank" rel="noopener noreferrer">${n}</a>.`);

// ---- synthetic messages (Graph-shaped input) ----
// d = days before GENERATED for lastModified; pub = days before GENERATED for start.
const RAW = [
  {
    id: 'MC9900101', d: 1, pub: 1, severity: 'normal', isMajor: true, category: 'planForChange',
    tags: ['Major change', 'New feature', 'User impact', 'Admin impact'],
    services: ['Microsoft Teams'],
    title: 'Microsoft Teams: Introducing shared meeting recaps for external participants',
    body: body({
      intro: 'Meeting organizers will be able to share an AI-generated meeting recap with external participants who attended the meeting.',
      when: ['Targeted Release: rollout begins early January 2027 and completes by mid-January 2027.', 'General Availability (Worldwide): rollout begins late January 2027 and completes by mid-February 2027.'],
      how: 'The feature is <b>on by default</b>. Organizers see a new <i>Share recap externally</i> option on the recap page. External participants receive a view-only link that expires after 30 days.',
      prepare: 'Review your external sharing policies and decide whether to disable the option with the <code>AllowExternalRecapSharing</code> meeting policy setting before rollout.',
      extra: roadmap(990101)
    })
  },
  {
    id: 'MC9900102', d: 2, pub: 40, severity: 'high', isMajor: true, category: 'planForChange',
    tags: ['Major change', 'Updated message', 'Admin impact', 'Retirement'],
    services: ['Exchange Online'],
    title: '(Updated) Exchange Online: Retirement of legacy client access rules',
    actionRequiredDays: -45,
    body: updated('November 28, 2026', body({
      intro: 'Legacy client access rules will be retired. Existing rules stop being evaluated after the retirement date.',
      when: ['Retirement date: <b>January 14, 2027</b> (previously December 1, 2026).'],
      how: 'Any organization still using legacy client access rules must migrate to Conditional Access before the retirement date, or the restrictions those rules enforce will stop applying.',
      prepare: 'Run <code>Get-ClientAccessRule</code> to find existing rules and recreate them as Conditional Access policies.',
      extra: '<table><thead><tr><th>Rule action</th><th>Conditional Access equivalent</th></tr></thead><tbody><tr><td>Block by protocol</td><td>Client apps condition</td></tr><tr><td>Block by IP range</td><td>Named locations</td></tr></tbody></table>'
    }))
  },
  {
    id: 'MC9900103', d: 3, pub: 3, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['Feature update', 'User impact'],
    services: ['Microsoft Copilot (Microsoft 365)', 'Microsoft Word'],
    title: 'Microsoft 365 Copilot: Draft from a template in Word now available',
    body: body({
      intro: 'Users can ask Copilot in Word to start a draft from any template stored in their organization\'s template libraries.',
      when: ['General Availability: rollout begins early December 2026 and completes by late December 2026.'],
      how: 'Users with a Microsoft 365 Copilot license see a <i>Start from a template</i> suggestion in the Copilot pane in Word.',
      prepare: 'No action is required. Consider letting template library owners know so they can tidy up template names and descriptions.'
    })
  },
  {
    id: 'MC9900104', d: 4, pub: 4, severity: 'critical', isMajor: true, category: 'preventOrFixIssue',
    tags: ['Major change', 'Admin impact', 'Data privacy'],
    services: ['Microsoft Entra'],
    title: 'Microsoft Entra: Action required to renew federation signing certificates',
    actionRequiredDays: -20,
    body: body({
      intro: 'Some federated domains are using a token signing certificate that expires soon. Sign-ins to those domains will fail once the certificate expires.',
      when: ['Action required by: <b>December 20, 2026</b>.'],
      how: 'Users in affected federated domains will be unable to sign in to Microsoft 365 after the certificate expires.',
      prepare: 'In the Microsoft Entra admin center, check <i>Federation</i> for any certificates flagged as expiring and roll them over. Organizations not using federation are not affected.'
    })
  },
  {
    id: 'MC9900105', d: 6, pub: 6, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['New feature', 'User impact'],
    services: ['SharePoint Online'],
    title: 'SharePoint: New page section layouts with flexible columns',
    body: body({
      intro: 'Page authors get new section layouts that let them resize columns freely instead of choosing from fixed ratios.',
      when: ['Targeted Release: mid-December 2026.', 'General Availability: early January 2027.'],
      how: 'Existing pages are unchanged. Authors see the new layouts when adding a section.',
      prepare: 'No action is required. You may want to update training for site owners.',
      extra: roadmap(990105)
    })
  },
  {
    id: 'MC9900106', d: 8, pub: 70, severity: 'normal', isMajor: false, category: 'planForChange',
    tags: ['Updated message', 'Admin impact', 'User impact'],
    services: ['Microsoft OneDrive', 'SharePoint Online'],
    title: '(Updated) OneDrive and SharePoint: Default sharing link expiration for new organizations',
    body: updated('November 22, 2026', body({
      intro: 'New organizations will have a default expiration of 180 days applied to <i>Anyone</i> links. Existing organizations keep their current settings.',
      when: ['Rollout begins mid-December 2026 (previously mid-November) and completes by late January 2027.'],
      how: 'Only organizations created after the rollout date get the new default.',
      prepare: 'No action is required for existing organizations.'
    }))
  },
  {
    id: 'MC9900107', d: 9, pub: 9, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['Feature update', 'User impact'],
    services: ['Planner'],
    title: 'Planner: Task dependencies in the board view',
    body: body({
      intro: 'Users can see and edit task dependencies directly from cards in the board view.',
      when: ['General Availability: rollout begins mid-December 2026 and completes by early January 2027.'],
      how: 'A dependency indicator appears on cards that have predecessors or successors.',
      prepare: 'No action is required.'
    })
  },
  {
    id: 'MC9900108', d: 11, pub: 11, severity: 'high', isMajor: false, category: 'preventOrFixIssue',
    tags: ['Admin impact'],
    services: ['Microsoft Intune'],
    title: 'Microsoft Intune: Update the Company Portal app before the minimum version change',
    actionRequiredDays: -30,
    body: body({
      intro: 'The minimum supported version of the Company Portal app on Android is increasing.',
      when: ['Minimum version enforced from <b>January 6, 2027</b>.'],
      how: 'Devices running an older Company Portal version will stop receiving policy updates until the app is updated.',
      prepare: 'Make sure managed Google Play is set to update apps automatically, or ask users to update the app.'
    })
  },
  {
    id: 'MC9900109', d: 13, pub: 13, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['New feature', 'Admin impact'],
    services: ['Microsoft Purview'],
    title: 'Microsoft Purview: Sensitivity label recommendations in Copilot chat',
    body: body({
      intro: 'When Copilot generates content from labeled files, it will recommend the most restrictive sensitivity label among the sources.',
      when: ['Public preview: early December 2026.', 'General Availability: February 2027.'],
      how: 'Users see a label recommendation banner. Applying the label stays optional unless mandatory labeling is configured.',
      prepare: 'Review your label priority order so recommendations match your intent.',
      extra: roadmap(990109)
    })
  },
  {
    id: 'MC9900110', d: 15, pub: 15, severity: 'normal', isMajor: true, category: 'planForChange',
    tags: ['Major change', 'User impact', 'Feature update'],
    services: ['Microsoft 365 apps'],
    title: 'Microsoft 365 apps: Updated File menu in Word, Excel and PowerPoint for Windows',
    body: body({
      intro: 'The File menu (Backstage) in Word, Excel and PowerPoint for Windows is being redesigned with a simpler layout and search.',
      when: ['Current Channel: February 2027.', 'Monthly Enterprise Channel: March 2027.', 'Semi-Annual Enterprise Channel: July 2027.'],
      how: 'All existing commands remain available. Some are grouped differently.',
      prepare: 'Update screenshots in internal training and help desk materials.'
    })
  },
  {
    id: 'MC9900111', d: 18, pub: 18, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['Feature update', 'User impact'],
    services: ['Microsoft Teams'],
    title: 'Microsoft Teams: Reorder pinned chats with drag and drop on mobile',
    body: body({
      intro: 'Users can reorder pinned chats on Teams for iOS and Android by dragging them.',
      when: ['General Availability: rollout begins early December 2026 and completes by mid-December 2026.'],
      how: 'This is a user-level change with no admin controls.',
      prepare: 'No action is required.'
    })
  },
  {
    id: 'MC9900112', d: 21, pub: 21, severity: 'normal', isMajor: false, category: 'planForChange',
    tags: ['Admin impact', 'Retirement'],
    services: ['Power Platform'],
    title: 'Power Platform: Legacy environment backup settings will be removed',
    body: body({
      intro: 'The legacy backup settings page in the Power Platform admin center is being removed. Backup retention is now managed per environment group.',
      when: ['The legacy page is removed on January 31, 2027.'],
      how: 'Existing retention settings are migrated automatically.',
      prepare: 'Confirm environment group retention matches your requirements.'
    })
  },
  {
    id: 'MC9900113', d: 24, pub: 24, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['New feature', 'User impact'],
    services: ['Microsoft Viva'],
    title: 'Viva Engage: Now available — answer suggestions in communities',
    body: body({
      intro: 'Community members will see suggested answers drawn from previous conversations when they post a question.',
      when: ['General Availability: mid-December 2026.'],
      how: 'Suggestions appear only to the person asking. Community admins can turn the feature off per community.',
      prepare: 'No action is required.'
    })
  },
  {
    id: 'MC9900114', d: 27, pub: 60, severity: 'normal', isMajor: false, category: 'planForChange',
    tags: ['Updated message', 'Admin impact'],
    services: ['Microsoft Defender XDR'],
    title: '(Updated) Microsoft Defender XDR: Unified alert queue becomes the default view',
    body: updated('November 3, 2026', body({
      intro: 'The unified alert queue will become the default view for incidents and alerts.',
      when: ['Rollout begins mid-December 2026 (previously early November).'],
      how: 'Analysts can still switch back to the classic view until June 2027.',
      prepare: 'Update any SOC runbooks that reference the classic queue.'
    }))
  },
  {
    id: 'MC9900115', d: 30, pub: 30, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['Feature update', 'User impact'],
    services: ['Microsoft Forms'],
    title: 'Microsoft Forms: Branching for quiz questions',
    body: body({
      intro: 'Quiz authors can add branching so respondents see different follow-up questions based on their answers.',
      when: ['General Availability: rollout begins early January 2027.'],
      how: 'Available to all users who can create forms.',
      prepare: 'No action is required.'
    })
  },
  {
    id: 'MC9900116', d: 34, pub: 34, severity: 'normal', isMajor: false, category: 'planForChange',
    tags: ['User impact', 'Admin impact'],
    services: ['Exchange Online', 'Microsoft Outlook'],
    title: 'Outlook: End of support for basic authentication in the Outlook add-in platform',
    body: body({
      intro: 'Outlook add-ins that rely on basic authentication tokens will stop working. Add-ins must use nested app authentication.',
      when: ['End of support: March 2027.'],
      how: 'Affected add-ins fail to load data after the change.',
      prepare: 'Contact your add-in vendors to confirm they support nested app authentication.'
    })
  },
  {
    id: 'MC9900117', d: 38, pub: 38, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['New feature', 'User impact'],
    services: ['Microsoft Copilot (Microsoft 365)'],
    title: 'Microsoft 365 Copilot: Notebook sharing with your team',
    body: body({
      intro: 'Users can share a Copilot Notebook with colleagues so the whole team can work from the same references.',
      when: ['General Availability: rollout begins late December 2026.'],
      how: 'Shared notebooks follow the sharing settings of the underlying storage.',
      prepare: 'No action is required.',
      extra: roadmap(990117)
    })
  },
  {
    id: 'MC9900118', d: 43, pub: 43, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['Feature update', 'Admin impact'],
    services: ['Microsoft Teams'],
    title: 'Microsoft Teams admin center: Bulk policy assignment report',
    body: body({
      intro: 'A new report shows the progress and results of bulk policy assignments.',
      when: ['General Availability: mid-December 2026.'],
      how: 'Admins can find the report under <i>Analytics &amp; reports</i>.',
      prepare: 'No action is required.'
    })
  },
  {
    id: 'MC9900119', d: 49, pub: 49, severity: 'normal', isMajor: false, category: 'planForChange',
    tags: ['Admin impact', 'Retirement'],
    services: ['SharePoint Online'],
    title: 'SharePoint: Classic site usage reports are being retired',
    body: body({
      intro: 'Classic site usage reports will be retired in favor of the modern site usage page.',
      when: ['Retirement: February 2027.'],
      how: 'Links to the classic reports will redirect to the modern page.',
      prepare: 'Export any classic report data you want to keep before retirement.'
    })
  },
  {
    id: 'MC9900120', d: 55, pub: 55, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['New feature', 'User impact'],
    services: ['Microsoft Clipchamp'],
    title: 'Clipchamp: Brand kits shared across your organization',
    body: body({
      intro: 'Brand kit owners can share logos, fonts and colors with everyone in the organization.',
      when: ['General Availability: January 2027.'],
      how: 'Users see shared brand kits in the Brand kit panel.',
      prepare: 'No action is required.'
    })
  },
  {
    id: 'MC9900121', d: 62, pub: 62, severity: 'normal', isMajor: false, category: 'preventOrFixIssue',
    tags: ['Admin impact'],
    services: ['Windows Autopatch'],
    title: 'Windows Autopatch: Reporting delay for quality update status (resolved)',
    body: body({
      intro: 'A reporting issue delayed quality update status by up to 48 hours. The issue has been resolved and data has been backfilled.',
      when: ['Resolved on September 30, 2026.'],
      how: 'Reports for the affected period now show complete data.',
      prepare: 'No action is required.'
    })
  },
  {
    id: 'MC9900122', d: 70, pub: 70, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['Feature update', 'User impact'],
    services: ['Microsoft 365 for the web'],
    title: 'Microsoft 365 for the web: Recent files filter by people',
    body: body({
      intro: 'Users can filter their recent files by the people they collaborate with.',
      when: ['General Availability: complete.'],
      how: 'A new <i>People</i> filter appears on the home page.',
      prepare: 'No action is required.'
    })
  },
  {
    id: 'MC9900123', d: 78, pub: 78, severity: 'normal', isMajor: true, category: 'planForChange',
    tags: ['Major change', 'Admin impact', 'User impact'],
    services: ['Microsoft 365 suite', 'Microsoft Teams', 'Microsoft OneDrive'],
    title: 'Microsoft 365: Sunset of the legacy file viewer for embedded links',
    body: body({
      intro: 'Embedded file links in Teams and OneDrive will open in the modern file viewer. The legacy viewer is being sunset.',
      when: ['Sunset date: April 2027.'],
      how: 'Users get a consistent viewing experience. Legacy viewer customizations stop applying.',
      prepare: 'Check whether any line-of-business apps depend on the legacy viewer URL format.'
    })
  },
  {
    id: 'MC9900124', d: 86, pub: 86, severity: 'normal', isMajor: false, category: 'stayInformed',
    tags: ['Feature update', 'Admin impact'],
    services: ['Microsoft Entra'],
    title: 'Microsoft Entra: Sign-in log retention view in the admin center',
    body: body({
      intro: 'Admins can now see how long each type of sign-in log is retained, directly in the admin center.',
      when: ['General Availability: complete.'],
      how: 'Informational view only; retention periods are not changed.',
      prepare: 'No action is required.'
    })
  }
];

const DAY = 86400000;
const gen = Date.parse(GENERATED);
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const daysBefore = (n, hour = 0) => iso(gen - n * DAY + hour * 3600000);

const messages = RAW.map((r, i) => ({
  id: r.id,
  title: r.title,
  service: r.services[0],
  services: r.services,
  severity: r.severity,
  isMajor: r.isMajor,
  tags: deriveTags({ tags: r.tags, title: r.title, category: r.category }),
  // actionRequiredDays is negative = days AFTER generated
  actionRequired: r.actionRequiredDays == null ? null : daysBefore(r.actionRequiredDays),
  start: daysBefore(r.pub, -(i % 5) - 1), // published at least 1h before last update
  end: daysBefore(-120),
  lastModified: daysBefore(r.d, -(i % 5)),
  body: r.body,
  url: messageUrl(r.id)
}));

const doc = buildDocument(messages, {
  generated: GENERATED,
  daysBack: DAYS_BACK,
  generator: 'tools/build-sample.mjs',
  sample: true
});

const out = fileURLToPath(new URL('../samples/evergreen.sample.json', import.meta.url));
writeFileSync(out, JSON.stringify(doc, null, 2) + '\n', 'utf8');
console.log(`wrote ${out}: ${doc.meta.totalMessages} messages, ${doc.meta.majorCount} major, ${doc.meta.servicesCount} services`);

// ---- Graph-shaped twin of the same messages, for cross-language tests ----
// Publish-Evergreen.ps1 converts these with its own rules; its tests assert the result
// equals samples/evergreen.sample.json. Dates are re-expressed in Central time with 7
// fractional digits (how Graph and PowerShell often show them) so the PowerShell date
// normalization is exercised too.
const central = (isoZ) => {
  if (isoZ == null) return null;
  const t = new Date(Date.parse(isoZ) - 6 * 3600000).toISOString(); // fixed -06:00 offset
  return t.replace('.000Z', '.0000000-06:00');
};
const byId = new Map(doc.messages.map((m) => [m.id, m]));
const graph = RAW.map((r) => {
  const m = byId.get(r.id);
  return {
    id: r.id,
    title: r.title,
    services: r.services,
    severity: r.severity,
    isMajorChange: r.isMajor,
    tags: r.tags,
    category: r.category,
    actionRequiredByDateTime: central(m.actionRequired),
    startDateTime: central(m.start),
    endDateTime: central(m.end),
    lastModifiedDateTime: central(m.lastModified),
    body: { contentType: 'html', content: r.body }
  };
});
const gout = fileURLToPath(new URL('../scripts/tests/fixtures/graph-messages.sample.json', import.meta.url));
mkdirSync(dirname(gout), { recursive: true });
writeFileSync(gout, JSON.stringify({ value: graph }, null, 2) + '\n', 'utf8');
console.log(`wrote ${gout}: ${graph.length} Graph-shaped messages`);
