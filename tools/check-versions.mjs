// Every part of a release carries one version, X.Y.Z:
//   spfx/config/package-solution.json  X.Y.Z.0 (solution and feature)
//   spfx/copilot/manifest.json         X.Y.Z   (the Truffle agent; spfx/scripts/check-package.mjs also checks the built package)
//   spfx/package.json                  X.Y.Z
//   scripts/Publish-Evergreen.ps1      Get-EvergreenVersion returns 'X.Y.Z'
// Usage: node tools/check-versions.mjs [vX.Y.Z]   (with a tag, the version must also equal the tag)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (p) => readFileSync(fileURLToPath(new URL('../' + p, import.meta.url)), 'utf8');
const json = (p) => JSON.parse(read(p));

const solution = json('spfx/config/package-solution.json').solution;
const script = /function Get-EvergreenVersion \{ '([^']+)' \}/.exec(read('scripts/Publish-Evergreen.ps1'));
const found = {
  'package-solution.json solution': solution.version,
  ...Object.fromEntries((solution.features || []).map((f, i) => [`package-solution.json feature ${i + 1}`, f.version])),
  'copilot/manifest.json': json('spfx/copilot/manifest.json').version + '.0',
  'spfx/package.json': json('spfx/package.json').version + '.0',
  'Publish-Evergreen.ps1': (script ? script[1] : '?') + '.0'
};

const tag = process.argv[2];
const expected = tag ? tag.replace(/^v/, '') + '.0' : solution.version;
const problems = [];
if (!/^\d+\.\d+\.\d+\.0$/.test(expected)) problems.push(`version ${tag || expected} must be X.Y.Z (solution X.Y.Z.0)`);
for (const [where, v] of Object.entries(found)) {
  if (v !== expected) problems.push(`${where}: ${v.replace(/\.0$/, '')} (expected ${expected.replace(/\.0$/, '')})`);
}
if (problems.length) {
  console.error(`check-versions: FAILED${tag ? ` for tag ${tag}` : ''}\n  - ` + problems.join('\n  - '));
  process.exit(1);
}
console.log(`check-versions: OK - everything is ${expected.replace(/\.0$/, '')}${tag ? ` (tag ${tag})` : ''}`);
