const { PDFDocument } = PDFLib;
export default {
  id: 'unlock', title: 'Unlock PDF', desc: 'Hapus password dari PDF yang Anda miliki.', category: 'security', multiple: false, accept: 'application/pdf', icon: '🔓', badge: 'Baru',
  async run({ files }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    return { bytes: await pdf.save(), name: 'PDF_Terbuka.pdf' };
  }
};
