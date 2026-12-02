const { PDFDocument, rgb, StandardFonts } = PDFLib;

export default {
  id: 'pagenumbers', 
  title: 'Page Numbers', 
  desc: 'Add automatic page numbering to every page.', 
  category: 'edit', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🔢',
  async run({ files }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    pdf.getPages().forEach((page, i) => {
      page.drawText(`${i + 1}`, { x: page.getWidth() / 2, y: 30, size: 12, font, color: rgb(0, 0, 0) });
    });
    return { bytes: await pdf.save(), name: 'Numbered_Document.pdf' };
  }
};
