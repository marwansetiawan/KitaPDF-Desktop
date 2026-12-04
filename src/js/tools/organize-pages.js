import { parsePageRanges } from '../page-ranges.js';

const { PDFDocument } = PDFLib;

export default {
  id: 'organize-pages',
  title: 'Organize Pages',
  desc: 'Reorder, repeat, or keep all pages using page numbers and ranges.',
  category: 'organize',
  multiple: false,
  accept: 'application/pdf',
  icon: '🔀',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to organize.');
    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const order = parsePageRanges(String(options.order || 'all'), src.getPageCount());
    if (!order.length) throw new Error('Enter at least one page in the new order.');

    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, order);
    pages.forEach(page => out.addPage(page));
    onProgress(90);
    const bytes = await out.save({ useObjectStreams: true });
    onProgress(100);
    return { bytes, name: 'Organized_Pages.pdf' };
  }
};
