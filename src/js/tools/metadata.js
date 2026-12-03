const { PDFDocument, PDFName } = PDFLib;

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

    if (options.metaMode === 'sanitize') {
      const infoRef = pdf.context.trailerInfo.Info;
      if (infoRef) {
        const info = pdf.context.lookup(infoRef);
        for (const key of info.keys()) info.delete(key);
        delete pdf.context.trailerInfo.Info;
      }
      pdf.catalog.delete(PDFName.of('Metadata'));
      return { bytes: await pdf.save(), name: 'Sanitized_Document.pdf' };
    }

    pdf.setTitle(options.title || 'KitaPDF Document');
    pdf.setAuthor(options.author || 'Anonymous');
    return { bytes: await pdf.save(), name: 'Metadata_Updated.pdf' };
  }
};
