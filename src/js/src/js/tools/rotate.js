const { PDFDocument, degrees } = PDFLib;

export default {
  id: 'rotate', 
  title: 'Rotate PDF', 
  desc: 'Rotate PDF pages by 90°, 180°, or 270°.', 
  category: 'edit', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🔄',
  async run({ files, options }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const angle = parseInt(options.angle || '90');
    pdf.getPages().forEach(page => { 
      page.setRotation(degrees((page.getRotation().angle + angle) % 360)); 
    });
    return { bytes: await pdf.save(), name: 'Rotated_Document.pdf' };
  }
};
