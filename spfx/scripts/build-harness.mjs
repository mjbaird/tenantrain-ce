// Bundles scripts/harness/main.tsx with esbuild into temp/harness/ (git-ignored).
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../temp/harness/', import.meta.url));
mkdirSync(out, { recursive: true });
for (const [entry, file] of [['main.tsx', 'app.js'], ['copilot.tsx', 'copilot.js']]) {
  await build({
    entryPoints: [fileURLToPath(new URL('./harness/' + entry, import.meta.url))],
    bundle: true, outfile: out + file, format: 'iife', target: 'es2019', sourcemap: true,
    // The Copilot SDK only supplies types to the harness; its runtime comes from the host.
    alias: { '@microsoft/sp-copilot-component': fileURLToPath(new URL('./harness/copilot-sdk-stub.ts', import.meta.url)) },
    define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'warning'
  });
}
writeFileSync(out + 'index.html', `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Evergreen (TenantRain CE) harness</title>
<style>html,body{margin:0;padding:0;min-height:100%}#app,.evg-ce{min-height:100vh}</style></head><body><div id="app"></div><script src="app.js"></script></body></html>`);
writeFileSync(out + 'copilot.html', `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>TenantRain CE - Copilot harness</title>
<style>html,body{margin:0;padding:0;font-family:Segoe UI,system-ui,sans-serif;background:#f5f5f5}
.chat{max-width:760px;margin:24px auto;padding:0 16px}.bubble{background:#fff;border-radius:12px;padding:12px 16px;margin-bottom:10px;box-shadow:0 1px 2px rgba(0,0,0,.08)}
#frame.inline{border-radius:12px;overflow:hidden}#frame.full{min-height:100vh}</style></head>
<body><div id="app"></div><script src="copilot.js"></script></body></html>`);
console.log('harness: ' + out + 'index.html, ' + out + 'copilot.html');
