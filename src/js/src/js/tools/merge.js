const { PDFDocument } = PDFLib;
export default {
  id: 'merge', title: 'Gabung PDF', desc: 'Gabungkan beberapa file PDF menjadi satu dokumen berurutan.', category: 'organize', multiple: true, accept: 'application/pdf', icon: '📑', badge: 'Populer',
  async run({ files }) {
    const out = await PDFDocument.create();
    for (const file of files) {
      const src = await PDFDocument.load(file.buffer, { ignoreEncryption: true });
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach(p => out.addPage(p));
    }
    return { bytes: await out.save(), name: 'Gabungan_PDF.pdf' };
  }
};
