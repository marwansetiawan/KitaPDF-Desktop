const { PDFDocument } = PDFLib;

export default {
  id: 'compress', 
  title: 'Compress PDF', 
  desc: 'Reduce PDF file size while maintaining the best possible quality.', 
  category: 'optimize', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🗜️', 
  badge: 'Popular',
  async run({ files }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    return { bytes: await pdf.save({ useObjectStreams: true }), name: 'Compressed_Document.pdf' };
  }
};
