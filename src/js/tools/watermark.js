const { PDFDocument, rgb, degrees, StandardFonts } = PDFLib;

export default {
  id: 'watermark', 
  title: 'Watermark', 
  desc: 'Add a text watermark to your PDF document.', 
  category: 'edit', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '💧',
  async run({ files, options }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const font = await pdf.embedFont(StandardFonts.HelveticaBold);
    const opacity = Number(options.opacity);
    const watermarkOpacity = Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 0.3;
    pdf.getPages().forEach(page => {
      const { width, height } = page.getSize();
      page.drawText(options.text || 'CONFIDENTIAL', { 
        x: width / 2 - 100, y: height / 2, size: 50, font, 
        color: rgb(0.8, 0.8, 0.8), opacity: watermarkOpacity, rotate: degrees(45)
      });
    });
    return { bytes: await pdf.save(), name: 'Watermarked_Document.pdf' };
  }
};
