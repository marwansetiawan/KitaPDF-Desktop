import { parsePageRanges } from '../page-ranges.js';

const { PDFDocument } = PDFLib;

function getPageGroups(mode, options, pageCount) {
  if (mode === 'all') return Array.from({ length: pageCount }, (_page, index) => [index]);
  if (mode === 'range') return [parsePageRanges(options.pages || '1', pageCount)];
  if (mode !== 'groups') throw new Error('Choose a supported split mode.');

  const groups = String(options.groups || '').split(';').map(group => group.trim());
  if (!groups.length || groups.some(group => !group)) {
    throw new Error('Enter page groups separated by semicolons, for example 1-3; 4-6.');
  }
  return groups.map(group => parsePageRanges(group, pageCount));
}

export default {
  id: 'split',
  title: 'Split PDF',
  desc: 'Split the whole PDF, extract a range, or create multiple page-range PDFs in a ZIP.',
  category: 'organize',
  multiple: false,
  accept: 'application/pdf',
  icon: '✂️',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to split.');
    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const mode = options.splitMode || 'range';
    const groups = getPageGroups(mode, options, src.getPageCount());

    if (mode === 'range') {
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, groups[0]);
      pages.forEach(page => out.addPage(page));
      onProgress(90);
      const bytes = await out.save({ useObjectStreams: true });
      onProgress(100);
      return { bytes, name: 'Split_Document.pdf' };
    }

    if (!globalThis.JSZip) throw new Error('The ZIP export engine is unavailable. Restart the app and try again.');
    const zip = new JSZip();
    for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
      const indices = groups[groupIndex];
      const pagePdf = await PDFDocument.create();
      const pages = await pagePdf.copyPages(src, indices);
      pages.forEach(page => pagePdf.addPage(page));
      const bytes = await pagePdf.save({ useObjectStreams: true });
      const name = mode === 'all'
        ? `page-${indices[0] + 1}.pdf`
        : `part-${groupIndex + 1}-pages-${indices.map(index => index + 1).join('_')}.pdf`;
      zip.file(name, bytes);
      onProgress(((groupIndex + 1) / groups.length) * 90);
    }
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    onProgress(100);
    return { bytes, name: 'Split_Document.zip' };
  }
};
