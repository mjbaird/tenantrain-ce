// The build copies every zip in teams/ into the .sppkg, and `heft clean` doesn't empty that
// folder - so agent packages from earlier builds (e.g. under an old agent name) ended up in the
// package. Remove them before building. Keeps teams/.copilot-agent-hotfix.json, which the
// build uses to bump the agent's fourth version digit when its content changes.
import { readdirSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../teams/', import.meta.url));
if (existsSync(dir)) {
  for (const f of readdirSync(dir)) {
    if (f.toLowerCase().endsWith('.zip')) {
      rmSync(dir + f);
      console.log(`clean-agent-packages: removed teams/${f}`);
    }
  }
}
