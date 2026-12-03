const { PDFDocument, rgb, StandardFonts } = PDFLib;

export default {
  id: 'pagenumbers',
  title: 'Page Numbers',
  desc: 'Add automatic page numbering to every page.',
  category: 'edit',
  multiple: false,
  accept: 'application/pdf',
  icon: '🔢',
  async run({ files, options }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const total = pdf.getPageCount();
    const format = options.numFormat || 'number';
    const position = options.numPos || 'bottom-center';
    pdf.getPages().forEach((page, i) => {
      const label = format === 'slash'
        ? `${i + 1} / ${total}`
        : format === 'of'
          ? `Page ${i + 1} of ${total}`
          : `${i + 1}`;
      const width = font.widthOfTextAtSize(label, 12);
      const horizontal = position.endsWith('left')
        ? 20
        : position.endsWith('right')
          ? page.getWidth() - width - 20
          : (page.getWidth() - width) / 2;
      const y = position.startsWith('top') ? page.getHeight() - 30 : 30;
      page.drawText(label, { x: horizontal, y, size: 12, font, color: rgb(0, 0, 0) });
    });
    return { bytes: await pdf.save(), name: 'Numbered_Document.pdf' };
  }
};
