import { parsePageRanges } from '../page-ranges.js';

const { PDFDocument } = PDFLib;

export default {
  id: 'split',
  title: 'Split PDF',
  desc: 'Separate a specific page range or all pages into independent files.',
  category: 'organize',
  multiple: false,
  accept: 'application/pdf',
  icon: '✂️',
  async run({ files, options }) {
    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const indices = options.splitMode === 'all'
      ? src.getPageIndices()
      : parsePageRanges(options.pages || '1', src.getPageCount());

    if (options.splitMode === 'all') {
      const zip = new JSZip();
      for (const index of indices) {
        const pagePdf = await PDFDocument.create();
        const [page] = await pagePdf.copyPages(src, [index]);
        pagePdf.addPage(page);
        zip.file(`page-${index + 1}.pdf`, await pagePdf.save());
      }
      return { bytes: await zip.generateAsync({ type: 'uint8array' }), name: 'Split_Document.zip' };
    }

    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, indices);
    pages.forEach(p => out.addPage(p));
    return { bytes: await out.save(), name: 'Split_Document.pdf' };
  }
};
