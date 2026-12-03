export default {
  id: 'pdf2word', 
  title: 'PDF to Word', 
  desc: 'Convert PDF into an editable Word document (.docx).', 
  category: 'convert-from', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '📄', 
  badge: 'Popular',
  async run({ files }) {
    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
    let fullText = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      fullText += content.items.map(item => item.str).join(' ') + '\n\n';
    }
    const { Document, Packer, Paragraph } = docx;
    const doc = new Document({ sections: [{ properties: {}, children: fullText.split('\n').map(p => new Paragraph(p)) }] });
    const blob = await Packer.toBlob(doc);
    return { bytes: await blob.arrayBuffer(), name: 'PDF_to_Word.docx' };
  }
};
