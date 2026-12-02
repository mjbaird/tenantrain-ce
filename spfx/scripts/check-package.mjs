// After a build: the .sppkg must carry exactly one Copilot agent package, named for the agent in
// config/copilot-agent.json, and that package's manifest and declarative agent must use the
// agent's name. Guards against stale agent packages riding along (which made an old agent name
// show up after deployment). Dependency-free zip reading (stored or deflated entries).
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = (p) => fileURLToPath(new URL('../' + p, import.meta.url));

function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let n = 0; n < count; n++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    entries.set(name, () => {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      return method === 0 ? data : inflateRawSync(data);
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const agentName = JSON.parse(readFileSync(root('config/copilot-agent.json'), 'utf8')).agents[0].name.default;
const pkgPath = JSON.parse(readFileSync(root('config/package-solution.json'), 'utf8')).paths.zippedPackage;
const sppkg = readZip(readFileSync(root('sharepoint/' + pkgPath)));

const agentZips = [...sppkg.keys()].filter((n) => /^ClientSideAssets\/[^/]+\.zip$/i.test(n));
const problems = [];
const expected = `ClientSideAssets/${slug(agentName)}.zip`;
if (agentZips.length !== 1 || agentZips[0] !== expected) {
  problems.push(`expected exactly one agent package (${expected}), found: ${agentZips.join(', ') || 'none'}`);
}
if (sppkg.has(expected)) {
  const agent = readZip(sppkg.get(expected)());
  const json = (n) => JSON.parse(agent.get(n)().toString('utf8'));
  const manifest = json('manifest.json');
  const declarative = json('declarativeAgent.json');
  if (manifest.name.short !== agentName) problems.push(`manifest.json short name is "${manifest.name.short}", expected "${agentName}"`);
  if (declarative.name !== agentName) problems.push(`declarativeAgent.json name is "${declarative.name}", expected "${agentName}"`);
  if (!problems.length) console.log(`check-package: OK - one agent package, "${agentName}" v${manifest.version}`);
}
if (problems.length) {
  console.error('check-package: FAILED\n  - ' + problems.join('\n  - '));
  process.exit(1);
}
