const { PDFDocument } = PDFLib;
export default {
  id: 'repair', title: 'Perbaiki PDF', desc: 'Rekonstruksi struktur PDF yang rusak.', category: 'optimize', multiple: false, accept: 'application/pdf', icon: '🛠️',
  async run({ files }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    return { bytes: await pdf.save(), name: 'PDF_Diperbaiki.pdf' };
  }
};
