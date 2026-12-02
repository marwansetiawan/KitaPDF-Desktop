const { PDFDocument } = PDFLib;
export default {
  id: 'extract', title: 'Ekstrak Halaman', desc: 'Ambil halaman tertentu menjadi file PDF baru.', category: 'organize', multiple: false, accept: 'application/pdf', icon: '📄',
  async run({ files, options }) {
    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const out = await PDFDocument.create();
    const indices = (options.pages || '1').split(',').map(n => parseInt(n) - 1).filter(i => i >= 0 && i < src.getPageCount());
    const pages = await out.copyPages(src, indices);
    pages.forEach(p => out.addPage(p));
    return { bytes: await out.save(), name: 'Ekstrak_Halaman.pdf' };
  }
};
