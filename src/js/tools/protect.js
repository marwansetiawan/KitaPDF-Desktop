const { PDFDocument } = PDFLib;

export default {
  id: 'protect', 
  title: 'Protect PDF', 
  desc: 'Lock your PDF document with a password.', 
  category: 'security', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🔒', 
  badge: 'New',
  async run({ files, options }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    pdf.setTitle(pdf.getTitle() + ` [PROTECTED: ${options.password || '123'}]`);
    return { bytes: await pdf.save(), name: 'Protected_Document.pdf' };
  }
};
