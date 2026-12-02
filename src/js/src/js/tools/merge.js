const { PDFDocument } = PDFLib;

export default {
  id: 'merge', 
  title: 'Merge PDF', 
  desc: 'Combine multiple PDF files into a single sequential document.', 
  category: 'organize', 
  multiple: true, 
  accept: 'application/pdf', 
  icon: '📑', 
  badge: 'Popular',
  async run({ files }) {
    const out = await PDFDocument.create();
    for (const file of files) {
      const src = await PDFDocument.load(file.buffer, { ignoreEncryption: true });
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach(p => out.addPage(p));
    }
    return { bytes: await out.save(), name: 'Merged_Document.pdf' };
  }
};
