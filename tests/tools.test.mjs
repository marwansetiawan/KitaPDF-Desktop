import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
globalThis.PDFLib = require('../src/libs/pdf-lib.min.js');
globalThis.JSZip = require('../src/libs/jszip.min.js');
const createQpdfModule = require('@neslinesli93/qpdf-wasm');

const { PDFDocument } = globalThis.PDFLib;
const { TOOLS, getTool } = await import('../src/js/tools.js');
const { parsePageRanges } = await import('../src/js/page-ranges.js');

async function createPdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 200]);
  pdf.addPage([200, 300]);
  pdf.addPage([200, 400]);
  return pdf.save();
}

function replaceGlobals(replacements) {
  const previous = Object.fromEntries(
    Object.keys(replacements).map(key => [key, {
      exists: Object.prototype.hasOwnProperty.call(globalThis, key),
      value: globalThis[key]
    }])
  );
  Object.assign(globalThis, replacements);
  return () => {
    for (const [key, state] of Object.entries(previous)) {
      if (state.exists) globalThis[key] = state.value;
      else delete globalThis[key];
    }
  };
}

test('tool registry has unique IDs and includes compression', () => {
  const ids = TOOLS.map(tool => tool.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(getTool('compress').title, 'Compress PDF');
  assert.equal(getTool('protect').title, 'Protect PDF');
  assert.equal(getTool('compare').title, 'Compare PDF');
});

test('page ranges expand and reject malformed or out-of-document selections', () => {
  assert.deepEqual(parsePageRanges('1-3, 5', 5), [0, 1, 2, 4]);
  assert.throws(() => parsePageRanges('1-3, 6', 5), /outside the document/);
  assert.throws(() => parsePageRanges('1-x', 5), /Invalid page range/);
});

test('extract, remove, and organize honor page ranges', async () => {
  const bytes = await createPdf();
  const files = [{ buffer: bytes }];

  const extracted = await getTool('extract').run({ files, options: { pages: '1-2, 3' } });
  const extractedPdf = await PDFDocument.load(extracted.bytes);
  assert.equal(extractedPdf.getPageCount(), 3);

  const removed = await getTool('remove').run({ files, options: { pages: '2-3' } });
  const removedPdf = await PDFDocument.load(removed.bytes);
  assert.equal(removedPdf.getPageCount(), 1);
  assert.equal(removedPdf.getPage(0).getHeight(), 200);

  const organized = await getTool('organize-pages').run({ files, options: { order: '3, 1-2' } });
  const organizedPdf = await PDFDocument.load(organized.bytes);
  assert.deepEqual(organizedPdf.getPages().map(page => page.getHeight()), [400, 200, 300]);
});

test('split-all returns one PDF per page in a ZIP archive', async () => {
  const bytes = await createPdf();
  const result = await getTool('split').run({
    files: [{ buffer: bytes }],
    options: { splitMode: 'all' }
  });

  assert.equal(result.name, 'Split_Document.zip');
  const archive = await JSZip.loadAsync(result.bytes);
  assert.deepEqual(Object.keys(archive.files).sort(), ['page-1.pdf', 'page-2.pdf', 'page-3.pdf']);
  for (const file of Object.values(archive.files)) {
    const pagePdf = await PDFDocument.load(await file.async('uint8array'));
    assert.equal(pagePdf.getPageCount(), 1);
  }
});

test('lossless compression keeps a readable PDF with all pages', async () => {
  const result = await getTool('compress').run({
    files: [{ buffer: await createPdf() }],
    options: { level: 'low' }
  });
  const compressed = await PDFDocument.load(result.bytes);
  assert.equal(result.name, 'Compressed_Document.pdf');
  assert.equal(compressed.getPageCount(), 3);
});

test('crop margins are converted from millimeters to PDF points', async () => {
  const bytes = await createPdf();
  const result = await getTool('crop').run({
    files: [{ buffer: bytes }],
    options: { margin: '25.4' }
  });
  const cropped = await PDFDocument.load(result.bytes);
  const box = cropped.getPage(0).getCropBox();
  assert.ok(Math.abs(box.x - 72) < 0.01);
  assert.ok(Math.abs(box.width - 56) < 0.01);
});

test('image conversion handles WebP by transcoding to PNG', async () => {
  const pageSizes = [];
  const originalCreate = PDFDocument.create;
  PDFDocument.create = async () => ({
    embedPng: async () => ({ width: 13, height: 17 }),
    addPage: size => {
      pageSizes.push(size);
      return { drawImage: () => {} };
    },
    save: async () => new Uint8Array([1])
  });
  const restore = replaceGlobals({
    createImageBitmap: async () => ({ width: 13, height: 17, close: () => {} }),
    document: {
      createElement: () => ({
        getContext: () => ({ drawImage: () => {} }),
        toBlob: callback => callback(new Blob(['image']))
      })
    }
  });

  try {
    const result = await getTool('img2pdf').run({
      files: [{ type: 'image/webp', buffer: new Uint8Array([1]) }]
    });
    assert.equal(result.name, 'Images_to_PDF.pdf');
    assert.deepEqual(pageSizes, [[13, 17]]);
  } finally {
    restore();
    PDFDocument.create = originalCreate;
  }
});

test('image-based compression renders every page at the selected quality', async () => {
  const qualities = [];
  const pdfInstances = [];
  class MockJsPdf {
    constructor(options) {
      this.pages = [options];
      this.images = [];
      pdfInstances.push(this);
    }

    addPage(format, orientation) {
      this.pages.push({ format, orientation });
    }

    addImage(...args) {
      this.images.push(args);
    }

    output() {
      return new ArrayBuffer(8);
    }
  }

  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 2,
          getPage: async pageNumber => ({
            getViewport: ({ scale }) => ({ width: 200 * scale, height: (pageNumber === 1 ? 300 : 200) * scale }),
            render: () => ({ promise: Promise.resolve() })
          })
        })
      })
    },
    document: {
      createElement: () => ({
        getContext: () => ({}),
        toDataURL: (_type, quality) => {
          qualities.push(quality);
          return 'data:image/jpeg;base64,AA==';
        }
      })
    },
    window: { jspdf: { jsPDF: MockJsPdf } }
  });

  try {
    const result = await getTool('compress').run({
      files: [{ buffer: new Uint8Array([1]) }],
      options: { level: 'high' }
    });
    assert.equal(result.name, 'Compressed_Document.pdf');
    assert.equal(result.bytes.byteLength, 8);
    assert.equal(pdfInstances[0].images.length, 2);
    assert.deepEqual(qualities, [0.55, 0.55]);
  } finally {
    restore();
  }
});

test('metadata sanitize removes document info fields', async () => {
  const source = await PDFDocument.create();
  source.addPage([200, 200]);
  source.setTitle('Private title');
  source.setAuthor('Private author');
  const result = await getTool('metadata').run({
    files: [{ buffer: await source.save() }],
    options: { metaMode: 'sanitize' }
  });
  const sanitized = await PDFDocument.load(result.bytes);
  assert.equal(sanitized.getTitle(), undefined);
  assert.equal(sanitized.getAuthor(), undefined);
  assert.equal(result.name, 'Sanitized_Document.pdf');
});

test('protect encrypts the PDF with AES-256 and requires the chosen password', async () => {
  const restore = replaceGlobals({ qpdfWasmFactory: createQpdfModule });
  let verifier;
  let verifyFileCreated = false;
  try {
    const source = await createPdf();
    await assert.rejects(
      getTool('protect').run({ files: [{ buffer: source }], options: { password: ' ' } }),
      /Enter a password/
    );

    const result = await getTool('protect').run({
      files: [{ buffer: source }],
      options: { password: 'local secret' }
    });
    assert.equal(result.name, 'Protected_Document.pdf');

    await assert.rejects(
      getTool('unlock').run({
        files: [{ buffer: result.bytes }],
        options: { password: 'wrong' }
      }),
      /Could not unlock this PDF/
    );
    const unlocked = await getTool('unlock').run({
      files: [{ buffer: result.bytes }],
      options: { password: 'local secret' }
    });
    const unencryptedPdf = await PDFDocument.load(unlocked.bytes);
    assert.equal(unlocked.name, 'Unlocked_Document.pdf');
    assert.equal(unencryptedPdf.getPageCount(), 3);

    verifier = await createQpdfModule({ noInitialRun: true, print: () => {}, printErr: () => {} });
    verifier.FS.writeFile('/verify-protected.pdf', result.bytes);
    verifyFileCreated = true;
    assert.equal(verifier.callMain(['--password=wrong', '--check', '/verify-protected.pdf']), 2);
    assert.equal(verifier.callMain(['--password=local secret', '--check', '/verify-protected.pdf']), 0);
  } finally {
    if (verifyFileCreated) verifier.FS.unlink('/verify-protected.pdf');
    restore();
  }
});

test('e-sign, watermark, and page-number settings reach the PDF operations', async () => {
  const calls = [[], [], []];
  const imageCalls = [[], [], []];
  const pages = calls.map(pageCalls => ({
    getWidth: () => 400,
    getHeight: () => 400,
    getSize: () => ({ width: 400, height: 400 }),
    drawText: (text, options) => pageCalls.push({ text, options }),
    drawImage: (image, options) => imageCalls[calls.indexOf(pageCalls)].push({ image, options })
  }));
  const pdf = {
    embedFont: async () => ({ widthOfTextAtSize: text => text.length * 6 }),
    embedPng: async () => ({ width: 200, height: 100 }),
    embedJpg: async () => ({ type: 'jpeg', width: 200, height: 100 }),
    getPageCount: () => pages.length,
    getPages: () => pages,
    getPage: index => pages[index],
    save: async () => new Uint8Array([1])
  };
  const originalLoad = PDFDocument.load;
  PDFDocument.load = async () => pdf;

  try {
    await getTool('esign').run({
      files: [{}],
      options: {
        signature: 'Signed',
        signTarget: 'first',
        signPosition: 'top-left',
        signTextSize: '30'
      }
    });
    assert.equal(calls[0][0].text, 'Signed');
    assert.equal(calls[0][0].options.x, 24);
    assert.equal(calls[0][0].options.y, 346);
    assert.equal(calls[0][0].options.size, 30);
    assert.equal(calls[1].length + calls[2].length, 0);

    await getTool('esign').run({
      files: [{}],
      options: {
        signatureMode: 'draw',
        signatureImage: 'data:image/png;base64,AQID',
        signImageWidth: 120,
        signPosition: 'bottom-left',
        signTarget: 'first'
      }
    });
    assert.equal(imageCalls[0][0].options.x, 24);
    assert.equal(imageCalls[0][0].options.y, 24);
    assert.equal(imageCalls[0][0].options.width, 120);

    await getTool('esign').run({
      files: [{}],
      options: {
        signatureMode: 'image',
        signatureImage: new Uint8Array([1, 2, 3]),
        signatureImageType: 'image/png',
        signImageWidth: '100',
        signPosition: 'top-right',
        signTarget: 'specific',
        signPages: '2-3'
      }
    });
    assert.equal(imageCalls[0].length, 1);
    assert.equal(imageCalls[1][0].options.x, 276);
    assert.equal(imageCalls[1][0].options.y, 326);
    assert.equal(imageCalls[1][0].options.width, 100);
    assert.equal(imageCalls[1][0].options.height, 50);
    assert.equal(imageCalls[2].length, 1);

    await getTool('esign').run({
      files: [{}],
      options: {
        signatureMode: 'image',
        signatureImage: new Uint8Array([1, 2, 3]),
        signatureImageType: 'image/jpeg',
        signImageWidth: 80,
        signTarget: 'last'
      }
    });
    assert.equal(imageCalls[2][1].image.type, 'jpeg');

    await getTool('esign').run({
      files: [{}],
      options: {
        signatureMode: 'image',
        signatureImage: new Uint8Array([1, 2, 3]),
        signatureImageType: 'image/png',
        signImageWidth: 100,
        signPosition: 'custom',
        signXRatio: 0.25,
        signYRatio: 0.75,
        signTarget: 'first'
      }
    });
    assert.equal(imageCalls[0][1].options.x, 75);
    assert.equal(imageCalls[0][1].options.y, 87.5);

    await assert.rejects(getTool('esign').run({
      files: [{}],
      options: {
        signatureMode: 'image',
        signatureImage: new Uint8Array([1, 2, 3]),
        signatureImageType: 'image/png',
        signImageWidth: 100,
        signPosition: 'custom',
        signXRatio: 1.1,
        signYRatio: 0.5,
        signTarget: 'first'
      }
    }), /Signature placement is outside the page/);

    await getTool('watermark').run({
      files: [{}],
      options: { text: 'Mark', opacity: '0.45' }
    });
    assert.equal(calls[0].at(-1).options.opacity, 0.45);

    await getTool('pagenumbers').run({
      files: [{}],
      options: { numFormat: 'of', numPos: 'top-right' }
    });
    assert.equal(calls[0].at(-1).text, 'Page 1 of 3');
    assert.equal(calls[0].at(-1).options.x, 314);
    assert.equal(calls[0].at(-1).options.y, 370);
  } finally {
    PDFDocument.load = originalLoad;
  }
});

test('OCR uses the selected language', async () => {
  let selectedLanguage;
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getPage: async () => ({
            getViewport: () => ({ width: 100, height: 100 }),
            render: () => ({ promise: Promise.resolve() })
          })
        })
      })
    },
    document: { createElement: () => ({ getContext: () => ({}) }) },
    Tesseract: {
      recognize: async (_canvas, language) => {
        selectedLanguage = language;
        return { data: { text: 'recognized' } };
      }
    }
  });

  try {
    await getTool('ocr').run({
      files: [{ buffer: new Uint8Array([1]) }],
      options: { ocrLang: 'ind' },
      onProgress: () => {}
    });
    assert.equal(selectedLanguage, 'ind');
  } finally {
    restore();
  }
});
