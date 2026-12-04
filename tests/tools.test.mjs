import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
globalThis.PDFLib = require('../src/libs/pdf-lib.min.js');
globalThis.JSZip = require('../src/libs/jszip.min.js');
const PptxGenJS = require('pptxgenjs');
const createQpdfModule = require('@neslinesli93/qpdf-wasm');

const { PDFDocument, PDFName } = globalThis.PDFLib;
const { TOOLS, getTool } = await import('../src/js/tools.js');
const { parsePageRanges } = await import('../src/js/page-ranges.js');
const { extractiveSummary, splitTextIntoChunks } = await import('../src/js/tools/ai-text.js');
const { getQpdf } = await import('../src/js/tools/qpdf-runner.js?initialization-retry-test');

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
  assert.equal(getTool('translate-pdf').title, 'Translate PDF');
  assert.equal(getTool('pdf2pptx').title, 'PDF to PowerPoint');
});

test('local extractive summary ranks informative sentences and preserves their source order', () => {
  const summary = extractiveSummary([
    'KitaPDF processes files locally. The app supports PDF tools. KitaPDF processes files locally for privacy.'
  ], 'short');
  assert.match(summary, /^KitaPDF processes files locally\./);
  assert.match(summary, /for privacy\.$/);
  assert.deepEqual(splitTextIntoChunks('first\n\nsecond\n\nthird', 13), ['first\n\nsecond', 'third']);
});

test('AI Summary creates an offline extractive summary from PDF text', async () => {
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getPage: async () => ({
            getTextContent: async () => ({
              items: [{ str: 'Local summary keeps this PDF on the device. Local summary selects useful sentences.', hasEOL: true }]
            })
          }),
          destroy: async () => {}
        })
      })
    }
  });
  try {
    const result = await getTool('ai-summary').run({
      files: [{ name: 'Local.pdf', buffer: new Uint8Array([1]) }],
      options: { aiProvider: 'local', summaryLength: 'short' }
    });
    const summary = new TextDecoder().decode(result.bytes);
    assert.equal(result.name, 'PDF_Summary.txt');
    assert.match(summary, /Local summary/);
    assert.doesNotMatch(summary, /API key/i);
  } finally {
    restore();
  }
});

test('AI Summary uses local OCR for scanned pages with the selected language', async () => {
  let ocrLanguage;
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getPage: async () => ({
            getTextContent: async () => ({ items: [] }),
            getViewport: () => ({ width: 100, height: 100 }),
            render: () => ({ promise: Promise.resolve() })
          }),
          destroy: async () => {}
        })
      })
    },
    document: {
      createElement: () => ({ getContext: () => ({}) })
    },
    Tesseract: {
      recognize: async (_canvas, language) => {
        ocrLanguage = language;
        return { data: { text: 'OCR summary finds readable text on this scanned page.' } };
      }
    }
  });
  try {
    const result = await getTool('ai-summary').run({
      files: [{ name: 'Scan.pdf', buffer: new Uint8Array([1]) }],
      options: { aiProvider: 'local', summaryLength: 'short', ocrLang: 'ind' }
    });
    assert.equal(ocrLanguage, 'ind');
    assert.match(new TextDecoder().decode(result.bytes), /OCR summary finds readable text/);
  } finally {
    restore();
  }
});

test('Translate PDF sends extracted text to the selected provider and keeps page dimensions', async () => {
  const calls = [];
  const context = {
    measureText: text => ({ width: text.length * 5 }),
    fillRect: () => {},
    fillText: (...args) => calls.push(args)
  };
  const originalLoad = PDFDocument.load;
  const originalCreate = PDFDocument.create;
  PDFDocument.load = async () => ({
    getPages: () => [{ getSize: () => ({ width: 200, height: 300 }) }]
  });
  PDFDocument.create = async () => ({
    addPage: size => {
      calls.push(size);
      return { drawImage: () => {} };
    },
    embedPng: async () => ({}),
    save: async () => new Uint8Array([9, 8, 7])
  });
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getPage: async () => ({
            getTextContent: async () => ({
              items: [{ str: 'Hello, this is a source PDF page.', hasEOL: true }]
            })
          }),
          destroy: async () => {}
        })
      })
    },
    document: {
      createElement: () => ({
        getContext: () => context,
        toDataURL: () => 'data:image/png;base64,AQID'
      })
    },
    fetch: async (url, init) => {
      assert.equal(url, 'https://api.openai.com/v1/chat/completions');
      assert.equal(init.headers.Authorization, 'Bearer test-key');
      assert.match(init.body, /Hello, this is a source PDF page/);
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'Halo, ini halaman PDF.' } }] })
      };
    }
  });

  try {
    const result = await getTool('translate-pdf').run({
      files: [{ name: 'Source.pdf', buffer: new Uint8Array([1]) }],
      options: {
        aiProvider: 'openai',
        apiKey: 'test-key',
        sourceLanguage: 'English',
        targetLanguage: 'Indonesian',
        ocrLang: 'eng'
      }
    });
    assert.equal(result.name, 'Translated_Document.pdf');
    assert.deepEqual(Array.from(result.bytes), [9, 8, 7]);
    assert.deepEqual(calls[0], [200, 300]);
    assert.ok(calls.some(call => call[0] === 'Halo, ini halaman PDF.'));
  } finally {
    PDFDocument.load = originalLoad;
    PDFDocument.create = originalCreate;
    restore();
  }
});

test('PDF to Excel creates page sheets and separates aligned text columns', async () => {
  let workbook;
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getPage: async () => ({
            getViewport: () => ({ width: 400 }),
            getTextContent: async () => ({
              items: [
                { str: 'Item', transform: [1, 0, 0, 10, 20, 700], width: 25, height: 10 },
                { str: 'Amount', transform: [1, 0, 0, 10, 240, 700], width: 40, height: 10 },
                { str: 'Notebook', transform: [1, 0, 0, 10, 20, 680], width: 55, height: 10 },
                { str: '12.50', transform: [1, 0, 0, 10, 240, 680], width: 30, height: 10 }
              ]
            })
          }),
          destroy: async () => {}
        })
      })
    },
    XLSX: {
      utils: {
        book_new: () => (workbook = { sheets: [] }),
        aoa_to_sheet: rows => rows,
        book_append_sheet: (book, sheet, name) => book.sheets.push({ name, sheet })
      },
      write: () => new Uint8Array([5, 6, 7])
    }
  });
  try {
    const result = await getTool('pdf2excel').run({
      files: [{ name: 'table.pdf', buffer: new Uint8Array([1]) }]
    });
    assert.equal(result.name, 'PDF_to_Excel.xlsx');
    assert.deepEqual(Array.from(result.bytes), [5, 6, 7]);
    assert.deepEqual(workbook.sheets, [{
      name: 'Page 1',
      sheet: [['Item', 'Amount'], ['Notebook', '12.50']]
    }]);
  } finally {
    restore();
  }
});

test('Word to PDF converts DOCX HTML and removes its temporary render element', async () => {
  let renderedOptions;
  let temporaryElement;
  const restore = replaceGlobals({
    mammoth: { convertToHtml: async () => ({ value: '<h1>Report</h1><p>Document text</p>' }) },
    window: {
      jspdf: {
        jsPDF: class {
          async html(element, options) {
            renderedOptions = options;
            assert.match(element.innerHTML, /Document text/);
          }
          output(type) {
            assert.equal(type, 'arraybuffer');
            return new Uint8Array([8, 9]).buffer;
          }
        }
      }
    },
    document: {
      body: { appendChild: element => { temporaryElement = element; } },
      createElement: () => ({
        style: {},
        querySelectorAll: () => [],
        remove() { this.removed = true; }
      })
    }
  });
  try {
    const result = await getTool('word2pdf').run({
      files: [{ name: 'report.docx', buffer: new Uint8Array([1]) }]
    });
    assert.equal(result.name, 'Word_to_PDF.pdf');
    assert.deepEqual(Array.from(new Uint8Array(result.bytes)), [8, 9]);
    assert.equal(renderedOptions.autoPaging, 'text');
    assert.equal(temporaryElement.removed, true);
  } finally {
    restore();
  }
});

test('PDF to Text keeps line breaks and supports selected pages', async () => {
  const destroyed = { value: false };
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 2,
          getPage: async pageNumber => ({
            getTextContent: async () => ({
              items: pageNumber === 1
                ? [
                  { str: 'Second line', transform: [1, 0, 0, 12, 0, 680], height: 12 },
                  { str: 'world', transform: [1, 0, 0, 12, 35, 700], height: 12 },
                  { str: 'Hello', transform: [1, 0, 0, 12, 0, 700], height: 12 }
                ]
                : [{ str: 'Page two only', transform: [1, 0, 0, 12, 0, 700], height: 12 }]
            }),
            cleanup() {}
          }),
          destroy: async () => { destroyed.value = true; }
        })
      })
    }
  });
  try {
    const result = await getTool('pdf2txt').run({
      files: [{ buffer: new Uint8Array([1]) }],
      options: { pages: '1-2' }
    });
    assert.equal(result.name, 'Extracted_Text.txt');
    assert.equal(new TextDecoder().decode(result.bytes), 'Hello world\nSecond line\n\nPage two only');
    assert.equal(destroyed.value, true);
  } finally {
    restore();
  }
});

test('Text to PDF wraps long text across pages with the chosen page options', async () => {
  let pageCount = 1;
  const writtenLines = [];
  let constructorOptions;
  const restore = replaceGlobals({
    window: {
      jspdf: {
        jsPDF: class {
          constructor(options) { constructorOptions = options; }
          setFont() {}
          setFontSize() {}
          splitTextToSize(text) { return [text]; }
          text(line) { writtenLines.push(line); }
          addPage() { pageCount += 1; }
          output() { return new Uint8Array([1, 2]).buffer; }
        }
      }
    }
  });
  try {
    const result = await getTool('txt2pdf').run({
      options: {
        text: Array.from({ length: 60 }, (_line, index) => `Line ${index + 1}`).join('\n'),
        txtPageSize: 'letter',
        txtOrientation: 'landscape',
        txtFontSize: 12,
        txtMargin: 15
      }
    });
    assert.equal(result.name, 'Text_to_PDF.pdf');
    assert.deepEqual(constructorOptions, {
      unit: 'mm',
      format: 'letter',
      orientation: 'landscape',
      compress: true
    });
    assert.equal(writtenLines.length, 60);
    assert.ok(pageCount > 1);
  } finally {
    restore();
  }
});

test('HTML to PDF sanitizes active content before rendering', async () => {
  const removedAttributes = [];
  let removedScript = false;
  let renderedOptions;
  let renderedElement;
  const script = { remove() { removedScript = true; } };
  let sanitizerOptions;
  const child = {
    attributes: [
      { name: 'onclick', value: 'run()' },
      { name: 'src', value: 'https://remote.example/image.png' },
      { name: 'style', value: 'background:url(https://remote.example/image.png)' },
      { name: 'href', value: 'javascript:run()' },
      { name: 'href', value: 'https://example.com' }
    ],
    removeAttribute(name) { removedAttributes.push(name); }
  };
  const container = {
    style: {},
    innerHTML: '',
    querySelectorAll(selector) {
      if (selector === 'style') return [];
      if (selector === '*') return [child];
      return [script];
    },
    remove() { this.removed = true; }
  };
  const restore = replaceGlobals({
    DOMPurify: {
      sanitize: (html, options) => {
        sanitizerOptions = options;
        return html;
      }
    },
    window: {
      jspdf: {
        jsPDF: class {
          async html(element, options) {
            renderedElement = element;
            renderedOptions = options;
          }
          output() { return new Uint8Array([4, 5]).buffer; }
        }
      }
    },
    document: {
      body: { appendChild() {} },
      createElement: () => container
    }
  });
  try {
    const result = await getTool('html2pdf').run({
      options: {
        text: '<h1 onclick="run()">Report</h1><img src="https://remote.example/image.png">',
        htmlPageSize: 'a4',
        htmlOrientation: 'portrait',
        htmlMargin: 10
      }
    });
    assert.equal(result.name, 'HTML_to_PDF.pdf');
    assert.deepEqual(Array.from(new Uint8Array(result.bytes)), [4, 5]);
    assert.equal(renderedElement, container);
    assert.equal(renderedOptions.autoPaging, 'text');
    assert.ok(sanitizerOptions.FORBID_TAGS.includes('iframe'));
    assert.equal(removedScript, true);
    assert.deepEqual(removedAttributes, ['onclick', 'src', 'style', 'href']);
    assert.equal(container.removed, true);
  } finally {
    restore();
  }
});

test('page ranges expand and reject malformed or out-of-document selections', () => {
  assert.deepEqual(parsePageRanges('1-3, 5', 5), [0, 1, 2, 4]);
  assert.deepEqual(parsePageRanges(' all ', 3), [0, 1, 2]);
  assert.throws(() => parsePageRanges('1-3, 6', 5), /outside the document/);
  assert.throws(() => parsePageRanges('1-x', 5), /Invalid page range/);
  assert.throws(() => parsePageRanges('all', 0), /contains no pages/);
});

test('extract, remove, and organize honor page ranges', async () => {
  const bytes = await createPdf();
  const files = [{ buffer: bytes }];

  const extracted = await getTool('extract').run({ files, options: { pages: '1-2, 3' } });
  const extractedPdf = await PDFDocument.load(extracted.bytes);
  assert.equal(extractedPdf.getPageCount(), 3);

  const separate = await getTool('extract').run({
    files,
    options: { pages: '2-3', extractionMode: 'separate' }
  });
  const extractedArchive = await JSZip.loadAsync(separate.bytes);
  assert.equal(separate.name, 'Extracted_Pages.zip');
  assert.deepEqual(Object.keys(extractedArchive.files).sort(), ['page-2.pdf', 'page-3.pdf']);
  const selectedPage = await PDFDocument.load(await extractedArchive.file('page-3.pdf').async('uint8array'));
  assert.equal(selectedPage.getPage(0).getHeight(), 400);

  const removed = await getTool('remove').run({ files, options: { pages: '2-3' } });
  const removedPdf = await PDFDocument.load(removed.bytes);
  assert.equal(removedPdf.getPageCount(), 1);
  assert.equal(removedPdf.getPage(0).getHeight(), 200);
  await assert.rejects(getTool('remove').run({ files, options: { pages: 'all' } }), /cannot remove all pages/);
  await assert.rejects(getTool('remove').run({ files, options: {} }), /Enter the pages to remove/);

  const organized = await getTool('organize-pages').run({ files, options: { order: '3, 1-2' } });
  const organizedPdf = await PDFDocument.load(organized.bytes);
  assert.deepEqual(organizedPdf.getPages().map(page => page.getHeight()), [400, 200, 300]);

  const repeated = await getTool('organize-pages').run({ files, options: { order: '3, 1, 1' } });
  const repeatedPdf = await PDFDocument.load(repeated.bytes);
  assert.deepEqual(repeatedPdf.getPages().map(page => page.getHeight()), [400, 200, 200]);
  const unchanged = await getTool('organize-pages').run({ files, options: {} });
  const unchangedPdf = await PDFDocument.load(unchanged.bytes);
  assert.deepEqual(unchangedPdf.getPages().map(page => page.getHeight()), [200, 300, 400]);
});

test('Merge PDF preserves uploaded file order and requires multiple valid PDFs', async () => {
  const second = await PDFDocument.create();
  second.addPage([180, 125]);
  const result = await getTool('merge').run({
    files: [
      { name: 'first.pdf', buffer: await createPdf() },
      { name: 'second.pdf', buffer: await second.save() }
    ]
  });
  const merged = await PDFDocument.load(result.bytes);
  assert.equal(result.name, 'Merged_Document.pdf');
  assert.deepEqual(merged.getPages().map(page => page.getHeight()), [200, 300, 400, 125]);
  await assert.rejects(
    getTool('merge').run({ files: [{ buffer: await createPdf() }] }),
    /at least two/
  );
  await assert.rejects(
    getTool('merge').run({ files: [{ buffer: await createPdf() }, { name: 'missing.pdf' }] }),
    /Could not read missing\.pdf/
  );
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

  const grouped = await getTool('split').run({
    files: [{ buffer: bytes }],
    options: { splitMode: 'groups', groups: '1-2; 3' }
  });
  const groupArchive = await JSZip.loadAsync(grouped.bytes);
  assert.deepEqual(Object.keys(groupArchive.files).sort(), [
    'part-1-pages-1_2.pdf',
    'part-2-pages-3.pdf'
  ]);
  const firstGroup = await PDFDocument.load(
    await groupArchive.file('part-1-pages-1_2.pdf').async('uint8array')
  );
  assert.deepEqual(firstGroup.getPages().map(page => page.getHeight()), [200, 300]);
  await assert.rejects(
    getTool('split').run({ files: [{ buffer: bytes }], options: { splitMode: 'groups', groups: '1-2;' } }),
    /separated by semicolons/
  );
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

  const selected = await getTool('crop').run({
    files: [{ buffer: bytes }],
    options: {
      cropPages: '2',
      topMarginMm: 25.4,
      rightMarginMm: 0,
      bottomMarginMm: 0,
      leftMarginMm: 12.7
    }
  });
  const selectedPdf = await PDFDocument.load(selected.bytes);
  assert.deepEqual(selectedPdf.getPage(0).getCropBox(), { x: 0, y: 0, width: 200, height: 200 });
  const selectedBox = selectedPdf.getPage(1).getCropBox();
  assert.ok(Math.abs(selectedBox.x - 36) < 0.01);
  assert.ok(Math.abs(selectedBox.y - 0) < 0.01);
  assert.ok(Math.abs(selectedBox.width - 164) < 0.01);
  assert.ok(Math.abs(selectedBox.height - 228) < 0.01);
});

test('crop margins follow the visible orientation of rotated pages', async () => {
  const source = await PDFDocument.create();
  source.addPage([200, 300]).setRotation(globalThis.PDFLib.degrees(90));
  source.addPage([200, 300]).setRotation(globalThis.PDFLib.degrees(180));
  source.addPage([200, 300]).setRotation(globalThis.PDFLib.degrees(270));
  const result = await getTool('crop').run({
    files: [{ buffer: await source.save() }],
    options: {
      topMarginMm: 10,
      rightMarginMm: 20,
      bottomMarginMm: 30,
      leftMarginMm: 40
    }
  });
  const cropped = await PDFDocument.load(result.bytes);
  const page90 = cropped.getPage(0).getCropBox();
  const page180 = cropped.getPage(1).getCropBox();
  const page270 = cropped.getPage(2).getCropBox();
  const pointsPerMm = 72 / 25.4;

  assert.ok(Math.abs(page90.x - 10 * pointsPerMm) < 0.01);
  assert.ok(Math.abs(page90.y - 40 * pointsPerMm) < 0.01);
  assert.ok(Math.abs(page90.width - (200 - 10 * pointsPerMm - 30 * pointsPerMm)) < 0.01);
  assert.ok(Math.abs(page90.height - (300 - 20 * pointsPerMm - 40 * pointsPerMm)) < 0.01);
  assert.ok(Math.abs(page180.x - 20 * pointsPerMm) < 0.01);
  assert.ok(Math.abs(page180.y - 10 * pointsPerMm) < 0.01);
  assert.ok(Math.abs(page180.width - (200 - 20 * pointsPerMm - 40 * pointsPerMm)) < 0.01);
  assert.ok(Math.abs(page180.height - (300 - 30 * pointsPerMm - 10 * pointsPerMm)) < 0.01);
  assert.ok(Math.abs(page270.x - 30 * pointsPerMm) < 0.01);
  assert.ok(Math.abs(page270.y - 20 * pointsPerMm) < 0.01);
  assert.ok(Math.abs(page270.width - (200 - 30 * pointsPerMm - 10 * pointsPerMm)) < 0.01);
  assert.ok(Math.abs(page270.height - (300 - 40 * pointsPerMm - 20 * pointsPerMm)) < 0.01);
});

test('Rotate PDF applies angles only to the selected pages', async () => {
  const source = await PDFDocument.create();
  source.addPage([200, 200]).setRotation(globalThis.PDFLib.degrees(270));
  source.addPage([200, 200]).setRotation(globalThis.PDFLib.degrees(90));
  source.addPage([200, 200]);
  const result = await getTool('rotate').run({
    files: [{ buffer: await source.save() }],
    options: { angle: 90, rotatePages: '1-2' }
  });
  const rotated = await PDFDocument.load(result.bytes);
  assert.deepEqual(rotated.getPages().map(page => page.getRotation().angle), [0, 180, 0]);
  await assert.rejects(
    getTool('rotate').run({ files: [{ buffer: result.bytes }], options: { angle: 45 } }),
    /rotation angle/
  );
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
    assert.deepEqual(pageSizes, [[595.28, 841.89]]);
  } finally {
    restore();
    PDFDocument.create = originalCreate;
  }
});

test('JPG to PDF fits image pages to paper size with margins and auto orientation', async () => {
  const pageSizes = [];
  const draws = [];
  const originalCreate = PDFDocument.create;
  PDFDocument.create = async () => ({
    embedJpg: async () => ({ width: 400, height: 200 }),
    embedPng: async () => ({ width: 200, height: 400 }),
    addPage: size => {
      pageSizes.push(size);
      return { drawImage: (_image, options) => draws.push(options) };
    },
    save: async () => new Uint8Array([3, 4])
  });
  try {
    const result = await getTool('img2pdf').run({
      files: [
        { name: 'landscape.jpg', type: 'image/jpeg', buffer: new Uint8Array([1]) },
        { name: 'portrait.png', type: 'image/png', buffer: new Uint8Array([2]) }
      ],
      options: { pageSize: 'a4', orientation: 'auto', margin: 10, fit: 'contain' }
    });
    assert.equal(result.name, 'Images_to_PDF.pdf');
    assert.deepEqual(Array.from(result.bytes), [3, 4]);
    assert.deepEqual(pageSizes, [[841.89, 595.28], [595.28, 841.89]]);
    assert.ok(Math.abs(draws[0].x - (10 * 72 / 25.4)) < 0.01);
    assert.ok(Math.abs(draws[1].y - (10 * 72 / 25.4)) < 0.01);
  } finally {
    PDFDocument.create = originalCreate;
  }
});

test('PDF to JPG applies selected DPI and quality, then packages pages in a ZIP', async () => {
  const zipFiles = [];
  const scales = [];
  const qualities = [];
  const canvasInstances = [];
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 2,
          getPage: async () => ({
            getViewport: ({ scale }) => {
              scales.push(scale);
              return { width: 72 * scale, height: 72 * scale };
            },
            render: () => ({ promise: Promise.resolve() }),
            cleanup() {}
          }),
          destroy: async () => {}
        })
      })
    },
    JSZip: class {
      file(name, blob) { zipFiles.push({ name, blob }); }
      async generateAsync(options, onUpdate) {
        assert.equal(options.compression, 'STORE');
        onUpdate({ percent: 100 });
        return new Uint8Array([6, 7, 8]);
      }
    },
    document: {
      createElement: () => {
        const canvas = {
          width: 0,
          height: 0,
          getContext: () => ({}),
          toBlob: (callback, type, quality) => {
            qualities.push([type, quality]);
            callback(new Blob(['jpg'], { type }));
          }
        };
        canvasInstances.push(canvas);
        return canvas;
      }
    }
  });
  try {
    const result = await getTool('pdf2img').run({
      files: [{ name: 'source.pdf', buffer: new Uint8Array([1]) }],
      options: { resolution: 200, quality: 0.85 }
    });
    assert.equal(result.name, 'PDF_to_Images.zip');
    assert.deepEqual(Array.from(result.bytes), [6, 7, 8]);
    assert.deepEqual(scales, [200 / 72, 200 / 72]);
    assert.deepEqual(zipFiles.map(file => file.name), ['page-1.jpg', 'page-2.jpg']);
    assert.deepEqual(qualities, [['image/jpeg', 0.85], ['image/jpeg', 0.85]]);
    assert.ok(canvasInstances.every(canvas => canvas.width === 0 && canvas.height === 0));
  } finally {
    restore();
  }
});

test('PDF to PowerPoint creates one full-page image slide per PDF page', async () => {
  const cleanedPages = [];
  const canvasSizes = [];
  let destroyed = false;
  const restore = replaceGlobals({
    PptxGenJS,
    document: {
      createElement: () => {
        const canvas = {
          width: 0,
          height: 0,
          getContext: () => ({}),
          toDataURL: (type, quality) => {
            assert.equal(type, 'image/jpeg');
            assert.equal(quality, 0.94);
            canvasSizes.push([canvas.width, canvas.height]);
            return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/AAAAAElFTkSuQmCC';
          }
        };
        return canvas;
      }
    },
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 2,
          getPage: async pageNumber => ({
            getViewport: ({ scale }) => ({
              width: (pageNumber === 1 ? 720 : 540) * scale,
              height: (pageNumber === 1 ? 540 : 720) * scale
            }),
            render: () => ({ promise: Promise.resolve() }),
            cleanup: () => cleanedPages.push(pageNumber)
          }),
          destroy: async () => { destroyed = true; }
        })
      })
    }
  });

  try {
    const progress = [];
    const result = await getTool('pdf2pptx').run({
      files: [{ name: 'source.pdf', buffer: new Uint8Array([1, 2]) }],
      options: { presentationResolution: 100 },
      onProgress: value => progress.push(value)
    });
    const deck = await JSZip.loadAsync(result.bytes);
    const slideOne = await deck.file('ppt/slides/slide1.xml').async('string');
    const slideTwo = await deck.file('ppt/slides/slide2.xml').async('string');
    const presentation = await deck.file('ppt/presentation.xml').async('string');

    assert.equal(result.name, 'PDF_to_PowerPoint.pptx');
    assert.deepEqual(canvasSizes, [[1000, 750], [750, 1000]]);
    assert.deepEqual(cleanedPages, [2, 1]);
    assert.match(slideOne, /<p:pic>/);
    assert.match(slideTwo, /<p:pic>/);
    assert.match(presentation, /cx="9144000" cy="6858000"/);
    assert.equal(destroyed, true);
    assert.equal(progress.at(-1), 100);

    cleanedPages.length = 0;
    canvasSizes.length = 0;
    destroyed = false;
    const selectedResult = await getTool('pdf2pptx').run({
      files: [{ name: 'source.pdf', buffer: new Uint8Array([1, 2]) }],
      options: { presentationResolution: 100, pages: '2' }
    });
    const selectedDeck = await JSZip.loadAsync(selectedResult.bytes);
    const selectedPresentation = await selectedDeck.file('ppt/presentation.xml').async('string');
    assert.ok(selectedDeck.file('ppt/slides/slide1.xml'));
    assert.equal(selectedDeck.file('ppt/slides/slide2.xml'), null);
    assert.match(selectedPresentation, /cx="6858000" cy="9144000"/);
    assert.deepEqual(canvasSizes, [[750, 1000]]);
    assert.deepEqual(cleanedPages, [2]);
    assert.equal(destroyed, true);
  } finally {
    restore();
  }
});

test('compression preserves selectable pages and raster-compresses scanned pages only', async () => {
  const qualities = [];
  const copiedPages = [];
  const outputPages = [];
  const originalLoad = PDFDocument.load;
  const originalCreate = PDFDocument.create;
  PDFDocument.load = async () => ({ getPages: () => [{}, {}] });
  PDFDocument.create = async () => ({
    copyPages: async (_pdf, indices) => {
      copiedPages.push(...indices);
      return [{ copied: indices[0] }];
    },
    addPage: page => {
      outputPages.push(page);
      return { drawImage: () => {} };
    },
    embedJpg: async () => ({}),
    save: async () => new Uint8Array([1, 2, 3])
  });
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 2,
          getPage: async pageNumber => ({
            getViewport: ({ scale }) => ({ width: 200 * scale, height: (pageNumber === 1 ? 300 : 200) * scale }),
            getTextContent: async () => ({
              items: pageNumber === 1 ? [{ str: 'Selectable content' }] : []
            }),
            render: () => ({ promise: Promise.resolve() })
          })
          ,
          destroy: async () => {}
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
    }
  });

  try {
    const result = await getTool('compress').run({
      files: [{ buffer: new Uint8Array([1]) }],
      options: { level: 'high' }
    });
    assert.equal(result.name, 'Compressed_Document.pdf');
    assert.deepEqual(Array.from(result.bytes), [1, 2, 3]);
    assert.deepEqual(copiedPages, [0]);
    assert.deepEqual(outputPages, [{ copied: 0 }, [200, 200]]);
    assert.deepEqual(qualities, [0.55]);
  } finally {
    restore();
    PDFDocument.load = originalLoad;
    PDFDocument.create = originalCreate;
  }
});

test('metadata sanitize removes document info fields', async () => {
  const source = await PDFDocument.create();
  source.addPage([200, 200]);
  source.setTitle('Private title');
  source.setAuthor('Private author');
  source.setSubject('Private subject');
  source.setKeywords(['private', 'term']);
  source.setCreator('Private creator');
  source.setProducer('Private producer');
  source.catalog.set(
    PDFName.of('Metadata'),
    source.context.register(source.context.obj({}))
  );
  const result = await getTool('metadata').run({
    files: [{ buffer: await source.save() }],
    options: { metaMode: 'sanitize' }
  });
  const sanitized = await PDFDocument.load(result.bytes, { updateMetadata: false });
  assert.equal(sanitized.getTitle(), undefined);
  assert.equal(sanitized.getAuthor(), undefined);
  assert.equal(sanitized.getSubject(), undefined);
  assert.equal(sanitized.getKeywords(), undefined);
  assert.equal(sanitized.getCreator(), undefined);
  assert.equal(sanitized.getProducer(), undefined);
  assert.equal(sanitized.catalog.get(PDFName.of('Metadata')), undefined);
  assert.equal(result.name, 'Sanitized_Document.pdf');
});

test('metadata edit updates standard document properties and keywords', async () => {
  const source = await PDFDocument.create();
  source.addPage([200, 200]);
  const result = await getTool('metadata').run({
    files: [{ buffer: await source.save() }],
    options: {
      title: 'Project Plan',
      author: 'A. User',
      subject: 'Planning',
      keywords: 'roadmap, launch, roadmap',
      creator: 'KitaPDF Desktop',
      producer: 'KitaPDF Desktop',
      creationDate: '2024-06-15'
    }
  });

  const updated = await PDFDocument.load(result.bytes, { updateMetadata: false });
  assert.equal(updated.getTitle(), 'Project Plan');
  assert.equal(updated.getAuthor(), 'A. User');
  assert.equal(updated.getSubject(), 'Planning');
  assert.equal(updated.getKeywords(), 'roadmap launch roadmap');
  assert.equal(updated.getCreator(), 'KitaPDF Desktop');
  assert.equal(updated.getProducer(), 'KitaPDF Desktop');
  assert.equal(updated.getCreationDate().toISOString(), '2024-06-15T00:00:00.000Z');
  await assert.rejects(
    getTool('metadata').run({
      files: [{ buffer: await source.save() }],
      options: { creationDate: '2024-02-31' }
    }),
    /Enter a valid creation date/
  );
});

test('PDF to Markdown infers headings, keeps line structure, and converts selected pages', async () => {
  const cleanedPages = [];
  let destroyed = false;
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 2,
          getPage: async pageNumber => ({
            getTextContent: async () => ({
              items: pageNumber === 1
                ? [{ str: 'Ignored page', height: 12, transform: [1, 0, 0, 1, 0, 700] }]
                : [
                    { str: 'Chapter One', height: 24, transform: [1, 0, 0, 1, 10, 700] },
                    { str: 'A paragraph line.', height: 12, transform: [1, 0, 0, 1, 10, 670] },
                    { str: '• First item', height: 12, transform: [1, 0, 0, 1, 10, 640] }
                  ],
            }),
            cleanup: () => cleanedPages.push(pageNumber)
          }),
          destroy: async () => { destroyed = true; }
        })
      })
    }
  });

  try {
    const progress = [];
    const result = await getTool('pdf2markdown').run({
      files: [{ buffer: new Uint8Array([1, 2]) }],
      options: { pages: '2' },
      onProgress: value => progress.push(value)
    });
    const markdown = new TextDecoder().decode(result.bytes);
    assert.match(markdown, /^# Chapter One/m);
    assert.match(markdown, /A paragraph line\.\n- First item/);
    assert.doesNotMatch(markdown, /Ignored page/);
    assert.deepEqual(cleanedPages, [2]);
    assert.equal(destroyed, true);
    assert.equal(progress.at(-1), 100);
  } finally {
    restore();
  }
});

test('protect and unlock report missing PDF inputs clearly', async () => {
  await assert.rejects(getTool('protect').run({ files: [] }), /Choose a PDF to protect/);
  await assert.rejects(getTool('unlock').run({ files: [] }), /Choose a PDF to unlock/);
});

test('QPDF initialization can retry after a transient failure', async () => {
  let attempts = 0;
  const runtime = { FS: {} };
  const restore = replaceGlobals({
    qpdfWasmFactory: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('temporary initialization failure');
      return runtime;
    }
  });
  try {
    await assert.rejects(getQpdf(), /temporary initialization failure/);
    assert.equal(await getQpdf(), runtime);
    assert.equal(attempts, 2);
  } finally {
    restore();
  }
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

test('repair rewrites a readable PDF and preserves its pages', async () => {
  const restore = replaceGlobals({ qpdfWasmFactory: createQpdfModule });
  try {
    const result = await getTool('repair').run({
      files: [{ name: 'readable.pdf', buffer: await createPdf() }]
    });
    const repaired = await PDFDocument.load(result.bytes);
    assert.equal(result.name, 'Repaired_Document.pdf');
    assert.equal(repaired.getPageCount(), 3);
  } finally {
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
      files: [{ buffer: new Uint8Array([1]) }],
      options: {
        text: 'Mark',
        opacity: '0.45',
        watermarkPages: '1',
        position: 'center',
        size: '30',
        angle: '0',
        color: 'red'
      }
    });
    assert.equal(calls[0].at(-1).text, 'Mark');
    assert.equal(calls[0].at(-1).options.opacity, 0.45);
    assert.equal(calls[0].at(-1).options.size, 30);
    assert.equal(calls[0].at(-1).options.rotate.angle, 0);
    assert.equal(calls[1].length + calls[2].length, 0);

    await getTool('pagenumbers').run({
      files: [{ buffer: new Uint8Array([1]) }],
      options: {
        numFormat: 'of',
        numPos: 'top-right',
        startNumber: '4',
        numMargin: '7',
        numPages: '2-3'
      }
    });
    assert.equal(calls[1].at(-1).text, 'Page 4 of 2');
    assert.equal(calls[2].at(-1).text, 'Page 5 of 2');
    assert.ok(Math.abs(calls[1].at(-1).options.x - 314.15748) < 0.01);
    assert.equal(calls[0].length, 2);
    assert.equal(calls[0].at(-1).options.y, 185);
  } finally {
    PDFDocument.load = originalLoad;
  }
});

test('OCR preserves page appearance and adds invisible searchable text', async () => {
  let selectedLanguage;
  const drawnText = [];
  const pageSizes = [];
  const originalCreate = PDFDocument.create;
  PDFDocument.create = async () => ({
    embedFont: async () => ({}),
    embedJpg: async () => ({}),
    addPage: size => {
      pageSizes.push(size);
      return {
        drawImage: () => {},
        drawText: (text, options) => drawnText.push({ text, options })
      };
    },
    save: async () => new Uint8Array([5, 6, 7])
  });
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getPage: async () => ({
            getViewport: ({ scale }) => ({ width: 100 * scale, height: 100 * scale }),
            render: () => ({ promise: Promise.resolve() })
          }),
          destroy: async () => {}
        })
      })
    },
    document: {
      createElement: () => ({
        getContext: () => ({}),
        toDataURL: () => 'data:image/jpeg;base64,AQID'
      })
    },
    Tesseract: {
      recognize: async (_canvas, language) => {
        selectedLanguage = language;
        return {
          data: {
            words: [{ text: 'recognized', confidence: 99, bbox: { x0: 20, y0: 30, x1: 80, y1: 50 } }]
          }
        };
      }
    }
  });

  try {
    const result = await getTool('ocr').run({
      files: [{ name: 'Scan.pdf', buffer: new Uint8Array([1]) }],
      options: { ocrLang: 'ind' },
      onProgress: () => {}
    });
    assert.equal(selectedLanguage, 'ind');
    assert.equal(result.name, 'Searchable_OCR.pdf');
    assert.deepEqual(Array.from(result.bytes), [5, 6, 7]);
    assert.deepEqual(pageSizes[0], [100, 100]);
    assert.equal(drawnText[0].text, 'recognized');
    assert.equal(drawnText[0].options.opacity, 0);
    assert.equal(drawnText[0].options.x, 10);
    assert.equal(drawnText[0].options.y, 75);
  } finally {
    restore();
    PDFDocument.create = originalCreate;
  }
});

test('PDF comparison report highlights changed words and identifies pages', async () => {
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: ({ data }) => {
        const isOriginal = data[0] === 1;
        const pages = isOriginal ? ['hello world', 'same page'] : ['hello brave world', 'new page'];
        return {
          promise: Promise.resolve({
            numPages: pages.length,
            getPage: async pageNumber => ({
              getTextContent: async () => ({
                items: [{ str: pages[pageNumber - 1] }]
              })
            }),
            destroy: async () => {}
          })
        };
      }
    }
  });
  try {
    const result = await getTool('compare').run({
      files: [
        { name: 'original.pdf', buffer: new Uint8Array([1]) },
        { name: 'revised.pdf', buffer: new Uint8Array([2]) }
      ]
    });
    const report = new TextDecoder().decode(result.bytes);
    assert.equal(result.name, 'PDF_Comparison_Report.html');
    assert.match(report, /Page 1 — changes found/);
    assert.match(report, /<ins>brave ?<\/ins>/);
    assert.match(report, /Page 2 — changes found/);
    assert.match(report, /original\.pdf/);
    assert.match(report, /revised\.pdf/);
  } finally {
    restore();
  }
});

test('PDF to Word preserves page breaks, page dimensions, and positioned text runs', async () => {
  const documents = [];
  const paragraphs = [];
  class MockTextRun {
    constructor(options) { this.options = options; }
  }
  class MockParagraph {
    constructor(options) { paragraphs.push(options); }
  }
  class MockDocument {
    constructor(options) { documents.push(options); }
  }
  const restore = replaceGlobals({
    pdfjsLib: {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 2,
          getPage: async pageNumber => ({
            getViewport: () => ({ width: pageNumber === 1 ? 612 : 300, height: 792 }),
            getTextContent: async () => ({
              items: [{
                str: pageNumber === 1 ? 'Positioned title' : 'Second page',
                transform: [0, 0, 0, 12, 72, 720],
                width: 100,
                height: 12,
                fontName: pageNumber === 1 ? 'Arial-Bold' : 'Arial'
              }]
            })
          }),
          destroy: async () => {}
        })
      })
    },
    docx: {
      Document: MockDocument,
      Paragraph: MockParagraph,
      TextRun: MockTextRun,
      Packer: { toBlob: async () => new Blob(['docx']) }
    }
  });
  try {
    const result = await getTool('pdf2word').run({
      files: [{ buffer: new Uint8Array([1]) }]
    });
    assert.equal(result.name, 'PDF_to_Word.docx');
    assert.equal(documents[0].sections.length, 2);
    assert.equal(documents[0].sections[0].properties.page.size.width, 12240);
    assert.equal(documents[0].sections[1].properties.page.size.width, 6000);
    assert.equal(paragraphs.length, 2);
    assert.equal(paragraphs[0].children[0].options.text, 'Positioned title');
    assert.equal(paragraphs[0].children[0].options.bold, true);
    assert.equal(paragraphs[0].indent.left, 720);
    assert.ok(result.bytes.byteLength > 0);
  } finally {
    restore();
  }
});
