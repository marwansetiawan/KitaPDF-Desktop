const { PDFDocument } = PDFLib;

export default {
  id: 'unlock', 
  title: 'Unlock PDF', 
  desc: 'Remove the password from your own PDF.', 
  category: 'security', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🔓', 
  badge: 'New',
  async run({ files }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    return { bytes: await pdf.save(), name: 'Unlocked_Document.pdf' };
  }
};
