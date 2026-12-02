const { PDFDocument } = PDFLib;

export default {
  id: 'extract', 
  title: 'Extract Pages', 
  desc: 'Extract specific pages into a new PDF file.', 
  category: 'organize', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '📄',
  async run({ files, options }) {
    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const out = await PDFDocument.create();
    const indices = (options.pages || '1').split(',').map(n => parseInt(n) - 1).filter(i => i >= 0 && i < src.getPageCount());
    
    if (indices.length === 0) throw new Error("Invalid page selection.");
    
    const pages = await out.copyPages(src, indices);
    pages.forEach(p => out.addPage(p));
    return { bytes: await out.save(), name: 'Extracted_Pages.pdf' };
  }
};
