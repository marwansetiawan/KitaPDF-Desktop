const { PDFDocument } = PDFLib;
export default {
  id: 'compress', title: 'Kompres PDF', desc: 'Kurangi ukuran file PDF tanpa mengurangi kualitas.', category: 'optimize', multiple: false, accept: 'application/pdf', icon: '🗜️', badge: 'Populer',
  async run({ files }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    return { bytes: await pdf.save({ useObjectStreams: true }), name: 'Kompres_PDF.pdf' };
  }
};
