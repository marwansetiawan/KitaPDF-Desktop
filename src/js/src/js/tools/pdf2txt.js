export default {
  id: 'pdf2txt', title: 'PDF ke Teks', desc: 'Ekstrak semua teks dari dokumen PDF.', category: 'convert-from', multiple: false, accept: 'application/pdf', icon: '📃',
  async run({ files }) {
    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
    let text = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      text += content.items.map(item => item.str).join(' ') + '\n\n';
    }
    return { bytes: new TextEncoder().encode(text), name: 'Ekstrak_Teks.txt' };
  }
};
