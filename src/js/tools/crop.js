const { PDFDocument } = PDFLib;

export default {
  id: 'crop', 
  title: 'Crop PDF', 
  desc: 'Crop PDF page margins (in millimeters).', 
  category: 'edit', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '✂️',
  async run({ files, options }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const margin = Number(options.margin || 10) * 72 / 25.4;
    if (!Number.isFinite(margin) || margin < 0) throw new Error('Enter a valid crop margin.');
    pdf.getPages().forEach(page => {
      const { width, height } = page.getSize();
      if (margin * 2 >= width || margin * 2 >= height) {
        throw new Error('Crop margin is too large for one or more pages.');
      }
      page.setCropBox(margin, margin, width - (margin * 2), height - (margin * 2));
    });
    return { bytes: await pdf.save(), name: 'Cropped_Document.pdf' };
  }
};
