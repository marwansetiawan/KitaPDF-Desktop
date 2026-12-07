const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist', 'web');
const assets = [
  'src',
  'node_modules/@neslinesli93/qpdf-wasm/dist',
  'node_modules/pptxgenjs/dist/pptxgen.bundle.js',
  'node_modules/dompurify/dist/purify.min.js',
  'node_modules/html2canvas/dist/html2canvas.min.js'
];

for (const asset of assets) {
  const source = path.join(root, asset);
  const target = path.join(output, asset);
  if (!fs.existsSync(source)) {
    throw new Error(`Missing web asset: ${asset}. Install the project dependencies first.`);
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(source, target, { recursive: true, force: true });
}

fs.writeFileSync(path.join(output, '.nojekyll'), '');
console.log(`Web draft built at ${path.join(output, 'src', 'index.html')}`);
