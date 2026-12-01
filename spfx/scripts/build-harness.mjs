// Bundles scripts/harness/main.tsx with esbuild into temp/harness/ (git-ignored).
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../temp/harness/', import.meta.url));
mkdirSync(out, { recursive: true });
await build({
  entryPoints: [fileURLToPath(new URL('./harness/main.tsx', import.meta.url))],
  bundle: true, outfile: out + 'app.js', format: 'iife', target: 'es2019', sourcemap: true,
  define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'warning'
});
writeFileSync(out + 'index.html', `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Evergreen CE harness</title>
<style>html,body{margin:0;padding:0;min-height:100%}#app,.evg-ce{min-height:100vh}</style></head><body><div id="app"></div><script src="app.js"></script></body></html>`);
console.log('harness: ' + out + 'index.html');
