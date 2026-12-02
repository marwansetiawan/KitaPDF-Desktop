const { PDFDocument } = PDFLib;

export default {
  id: 'repair', 
  title: 'Repair PDF', 
  desc: 'Reconstruct the structure of a damaged or corrupted PDF.', 
  category: 'optimize', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🛠️',
  async run({ files }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    return { bytes: await pdf.save(), name: 'Repaired_Document.pdf' };
  }
};
