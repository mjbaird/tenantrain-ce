#!/usr/bin/env node
// Checks an evergreen.json against the data contract (docs/data-contract.md).
//
//   node tools/check-data.mjs <file> [--sample]
//
// --sample  also enforces the rules for files committed to this repo: meta.sample
//           must be true and no tenant-identifying fields may be present.
//
// This covers required fields, types and the cross-field invariants. For full JSON
// Schema validation run:  npx ajv-cli@5 validate --spec=draft2020 \
//                           -s schema/evergreen.schema.json -d <file>
// Exit code: 0 = OK, 1 = problems found, 2 = usage / unreadable file.

import { readFileSync } from 'node:fs';
import { checkInvariants } from './lib/evergreen-data.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const sampleMode = args.includes('--sample');
if (!file) {
  console.error('usage: node tools/check-data.mjs <evergreen.json> [--sample]');
  process.exit(2);
}

let doc;
try {
  doc = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''));
} catch (e) {
  console.error(`cannot read ${file}: ${e.message}`);
  process.exit(2);
}

const problems = [];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,7})?(Z|[+-]\d{2}:\d{2})$/;
const isDate = (v) => typeof v === 'string' && DATE_RE.test(v);

// ---- structure (mirrors schema/evergreen.schema.json) ----
for (const k of ['schemaVersion', 'meta', 'services', 'tabDefs', 'messages']) {
  if (!(k in doc)) problems.push(`missing top-level "${k}"`);
}
if (!isObj(doc.meta)) problems.push('meta must be an object');
else {
  if (!isDate(doc.meta.generated)) problems.push('meta.generated must be an ISO 8601 date-time with offset');
  for (const k of ['daysBack', 'totalMessages', 'majorCount', 'servicesCount']) {
    if (!Number.isInteger(doc.meta[k])) problems.push(`meta.${k} must be an integer`);
  }
}
if (!Array.isArray(doc.services) || doc.services.some((s) => typeof s !== 'string' || !s)) problems.push('services must be an array of non-empty strings');
if (!Array.isArray(doc.tabDefs) || doc.tabDefs.some((t) => !isObj(t) || typeof t.key !== 'string' || typeof t.label !== 'string' || !Number.isInteger(t.count))) {
  problems.push('tabDefs must be an array of { key, label, count }');
}
if (!Array.isArray(doc.messages)) problems.push('messages must be an array');
else {
  for (const [i, m] of doc.messages.entries()) {
    const at = (m && m.id) || `messages[${i}]`;
    if (!isObj(m)) { problems.push(`${at}: not an object`); continue; }
    if (!/^MC\d+$/.test(m.id || '')) problems.push(`${at}: id must look like MC123456`);
    if (typeof m.title !== 'string' || !m.title) problems.push(`${at}: title required`);
    if (typeof m.service !== 'string' || !m.service) problems.push(`${at}: service required`);
    if (!Array.isArray(m.services) || m.services.length === 0) problems.push(`${at}: services must be a non-empty array`);
    if (!['normal', 'high', 'critical'].includes(m.severity)) problems.push(`${at}: severity must be normal|high|critical`);
    if (typeof m.isMajor !== 'boolean') problems.push(`${at}: isMajor must be boolean`);
    if (!Array.isArray(m.tags)) problems.push(`${at}: tags must be an array`);
    for (const f of ['actionRequired', 'start', 'end']) {
      if (!(f in m)) problems.push(`${at}: ${f} required (may be null)`);
      else if (m[f] !== null && !isDate(m[f])) problems.push(`${at}: ${f} must be a date-time or null`);
    }
    if (!isDate(m.lastModified)) problems.push(`${at}: lastModified must be a date-time`);
    if (typeof m.body !== 'string') problems.push(`${at}: body must be a string`);
    if (typeof m.url !== 'string' || !m.url.startsWith('https://')) problems.push(`${at}: url must be https`);
  }
}

// ---- cross-field invariants ----
if (problems.length === 0) problems.push(...checkInvariants(doc));

// ---- committed-sample guard ----
if (sampleMode) {
  if (!doc.meta || doc.meta.sample !== true) problems.push('sample files must set meta.sample = true');
  for (const k of ['tenantId', 'account', 'spSiteUrl', 'teamsChannelUrl', 'plannerPlanId']) {
    if (doc.meta && doc.meta[k] != null && doc.meta[k] !== '') problems.push(`sample files must not contain meta.${k}`);
  }
  const raw = JSON.stringify(doc);
  const host = raw.match(/https:\/\/([a-z0-9-]+)(-my|-admin)?\.sharepoint\.com/i);
  if (host && !/^contoso$/i.test(host[1])) problems.push(`sample references a real-looking SharePoint host: ${host[0]}`);
  if (/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(raw)) problems.push('sample contains a GUID — tenant/app ids must not be committed');
}

if (problems.length) {
  console.error(`${file}: ${problems.length} problem(s)`);
  for (const p of problems.slice(0, 50)) console.error(`  - ${p}`);
  if (problems.length > 50) console.error(`  … and ${problems.length - 50} more`);
  process.exit(1);
}
const m = doc.meta;
console.log(`${file}: OK — ${m.totalMessages} messages, ${m.majorCount} major, ${m.servicesCount} services${m.sample ? ' (sample)' : ''}`);
