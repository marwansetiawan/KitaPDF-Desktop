const { PDFDocument } = PDFLib;
export default {
  id: 'remove', title: 'Hapus Halaman', desc: 'Hapus halaman tertentu dari dokumen PDF Anda.', category: 'organize', multiple: false, accept: 'application/pdf', icon: '🗑️',
  async run({ files, options }) {
    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const indicesToRemove = (options.pages || '').split(',').map(n => parseInt(n) - 1);
    const out = await PDFDocument.create();
    const validIndices = src.getPageIndices().filter(i => !indicesToRemove.includes(i));
    if (validIndices.length === 0) throw new Error("Tidak boleh menghapus semua halaman.");
    const pages = await out.copyPages(src, validIndices);
    pages.forEach(p => out.addPage(p));
    return { bytes: await out.save(), name: 'Halaman_Dihapus.pdf' };
  }
};
