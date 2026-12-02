const { PDFDocument } = PDFLib;
export default {
  id: 'split', title: 'Pisah PDF', desc: 'Pisahkan satu rentang halaman atau semua halaman.', category: 'organize', multiple: false, accept: 'application/pdf', icon: '✂️',
  async run({ files, options }) {
    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const out = await PDFDocument.create();
    const range = options.pages || '1';
    const indices = range.split(',').flatMap(r => {
      const [s, e] = r.split('-').map(Number);
      return e ? Array.from({ length: e - s + 1 }, (_, i) => s + i - 1) : [s - 1];
    }).filter(i => i >= 0 && i < src.getPageCount());
    if (indices.length === 0) throw new Error("Rentang tidak valid.");
    const pages = await out.copyPages(src, indices);
    pages.forEach(p => out.addPage(p));
    return { bytes: await out.save(), name: 'Pisahan_PDF.pdf' };
  }
};
