const { PDFDocument } = PDFLib;

export default {
  id: 'remove', 
  title: 'Remove Pages', 
  desc: 'Delete specific pages from your PDF document.', 
  category: 'organize', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🗑️',
  async run({ files, options }) {
    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const indicesToRemove = (options.pages || '').split(',').map(n => parseInt(n) - 1);
    const out = await PDFDocument.create();
    
    const validIndices = src.getPageIndices().filter(i => !indicesToRemove.includes(i));
    if (validIndices.length === 0) throw new Error("You cannot remove all pages.");
    
    const pages = await out.copyPages(src, validIndices);
    pages.forEach(p => out.addPage(p));
    return { bytes: await out.save(), name: 'Pages_Removed.pdf' };
  }
};
