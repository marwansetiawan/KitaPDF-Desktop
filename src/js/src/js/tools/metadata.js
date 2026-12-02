const { PDFDocument } = PDFLib;

export default {
  id: 'metadata', 
  title: 'Metadata & Sanitize', 
  desc: 'Edit or remove hidden metadata in PDF.', 
  category: 'edit', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🏷️',
  async run({ files, options }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    pdf.setTitle(options.title || 'KitaPDF Document');
    pdf.setAuthor(options.author || 'Anonymous');
    return { bytes: await pdf.save(), name: 'Metadata_Updated.pdf' };
  }
};
