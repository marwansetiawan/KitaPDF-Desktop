const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist', 'web');

test('web build contains the page, referenced assets and modular tools', () => {
  execFileSync(process.execPath, [path.join(root, 'scripts', 'build-web.cjs')]);
  const page = path.join(output, 'src', 'index.html');
  const html = fs.readFileSync(page, 'utf8');
  const assets = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)];
  assert.ok(assets.length > 0);
  for (const [, asset] of assets) {
    assert.ok(fs.existsSync(path.resolve(path.dirname(page), asset)), `Missing ${asset}`);
  }
  for (const asset of [
    '.nojekyll',
    'src/js/tools/merge.js',
    'src/js/tools/qpdf-runner.js',
    'src/libs/pdf.worker.min.js',
    'node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm'
  ]) {
    assert.ok(fs.existsSync(path.join(output, asset)), `Missing ${asset}`);
  }
});
