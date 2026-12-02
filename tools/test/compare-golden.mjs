#!/usr/bin/env node
// CI: asserts the PowerShell-built document equals the JS-built sample, value for value.
//   node tools/test/compare-golden.mjs <ps-output.json>
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (f) => JSON.parse(readFileSync(f, 'utf8').replace(/^﻿/, ''));
const ps = read(process.argv[2]);
const js = read(new URL('../../samples/evergreen.sample.json', import.meta.url));
assert.deepStrictEqual(ps, js);
console.log(`PowerShell output matches the JS sample (${js.messages.length} messages)`);
