export default {
  id: 'pdf2markdown', 
  title: 'PDF to Markdown', 
  desc: 'Extract and format into a Markdown file (.md).', 
  category: 'convert-from', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '📑',
  async run({ files }) {
    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
    let md = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      md += content.items.map(item => item.str).join(' ') + '\n\n';
    }
    return { bytes: new TextEncoder().encode(md), name: 'Result_Markdown.md' };
  }
};
