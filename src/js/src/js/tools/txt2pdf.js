export default {
  id: 'txt2pdf', 
  title: 'Text to PDF', 
  desc: 'Create a PDF from a text file (.txt) or typed text.', 
  category: 'convert-to', 
  multiple: false, 
  accept: '.txt', 
  directEditor: true, 
  icon: '📝',
  async run({ options }) {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF();
    pdf.text(pdf.splitTextToSize(options.text || 'Empty text', 180), 15, 20);
    return { bytes: pdf.output('arraybuffer'), name: 'Text_to_PDF.pdf' };
  }
};
