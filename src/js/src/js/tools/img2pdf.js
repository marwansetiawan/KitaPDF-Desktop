const { PDFDocument } = PDFLib;

export default {
  id: 'img2pdf', 
  title: 'JPG to PDF', 
  desc: 'Convert JPG, PNG, and WebP images into a PDF document.', 
  category: 'convert-to', 
  multiple: true, 
  accept: 'image/*', 
  icon: '🖼️',
  async run({ files }) {
    const out = await PDFDocument.create();
    for (const file of files) {
      const img = file.type === 'image/png' ? await out.embedPng(file.buffer) : await out.embedJpg(file.buffer);
      const page = out.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
    return { bytes: await out.save(), name: 'Images_to_PDF.pdf' };
  }
};
