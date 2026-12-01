// Copies the repo's synthetic sample into the SPFx source so it can be bundled as the
// fallback dataset. The repo root samples/ folder stays the single source of truth.
import { copyFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('../../samples/evergreen.sample.json', import.meta.url));
const to = fileURLToPath(new URL('../src/evergreen/evergreen.sample.json', import.meta.url));
if (!existsSync(to) || readFileSync(from, 'utf8') !== readFileSync(to, 'utf8')) {
  copyFileSync(from, to);
  console.log('sync-sample: updated src/evergreen/evergreen.sample.json');
}
