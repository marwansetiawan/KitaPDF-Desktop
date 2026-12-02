const { PDFDocument, rgb, StandardFonts } = PDFLib;

export default {
  id: 'esign', 
  title: 'E-Sign PDF', 
  desc: 'Add a digital signature to the last page.', 
  category: 'security', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '✍️', 
  badge: 'New',
  async run({ files, options }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const font = await pdf.embedFont(StandardFonts.HelveticaOblique);
    const lastPage = pdf.getPage(pdf.getPageCount() - 1);
    lastPage.drawText(options.signature || 'Signature', { 
      x: lastPage.getWidth() - 200, y: 50, size: 24, font, color: rgb(0, 0, 0.8) 
    });
    return { bytes: await pdf.save(), name: 'Signed_Document.pdf' };
  }
};
