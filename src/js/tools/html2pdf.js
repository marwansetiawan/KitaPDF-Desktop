export default {
  id: 'html2pdf', 
  title: 'HTML to PDF', 
  desc: 'Render HTML code into an A4 PDF document.', 
  category: 'convert-to', 
  multiple: false, 
  accept: '.html', 
  directEditor: true, 
  icon: '🌐',
  async run({ options }) {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF();
    await new Promise(resolve => { pdf.html(options.text || '<h1>Hello</h1>', { callback: (doc) => resolve(doc), x: 10, y: 10 }); });
    return { bytes: pdf.output('arraybuffer'), name: 'HTML_to_PDF.pdf' };
  }
};
