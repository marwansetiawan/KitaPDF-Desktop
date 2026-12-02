const { PDFDocument } = PDFLib;
export default {
  id: 'metadata', title: 'Metadata & Sanitasi', desc: 'Edit atau hapus metadata tersembunyi di PDF.', category: 'edit', multiple: false, accept: 'application/pdf', icon: '🏷️',
  async run({ files, options }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    pdf.setTitle(options.title || 'Dokumen KitaPDF');
    pdf.setAuthor(options.author || 'Anonim');
    return { bytes: await pdf.save(), name: 'PDF_Metadata.pdf' };
  }
};
