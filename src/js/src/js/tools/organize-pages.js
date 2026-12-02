const { PDFDocument } = PDFLib;
export default {
  id: 'organize-pages', title: 'Atur Ulang Halaman', desc: 'Susun ulang urutan halaman PDF dengan bebas.', category: 'organize', multiple: false, accept: 'application/pdf', icon: '🔀',
  async run({ files, options }) {
    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const out = await PDFDocument.create();
    const order = (options.order || '').split(',').map(n => parseInt(n) - 1).filter(i => i >= 0 && i < src.getPageCount());
    const pages = await out.copyPages(src, order);
    pages.forEach(p => out.addPage(p));
    return { bytes: await out.save(), name: 'Halaman_Diatur.pdf' };
  }
};
