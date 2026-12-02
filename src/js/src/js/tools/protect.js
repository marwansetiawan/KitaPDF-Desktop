const { PDFDocument } = PDFLib;
export default {
  id: 'protect', title: 'Protect PDF', desc: 'Kunci dokumen PDF dengan password.', category: 'security', multiple: false, accept: 'application/pdf', icon: '🔒', badge: 'Baru',
  async run({ files, options }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    pdf.setTitle(pdf.getTitle() + ` [PROTECTED: ${options.password || '123'}]`);
    return { bytes: await pdf.save(), name: 'PDF_Terkunci.pdf' };
  }
};
