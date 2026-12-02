export default {
  id: 'word2pdf', title: 'Word ke PDF', desc: 'Konversi dokumen Word (.docx) ke PDF.', category: 'convert-to', multiple: false, accept: '.docx', icon: '📝',
  async run({ files }) {
    const result = await mammoth.convertToHtml({ arrayBuffer: files[0].buffer });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF();
    await new Promise(resolve => { pdf.html(result.value, { callback: (doc) => resolve(doc), x: 10, y: 10 }); });
    return { bytes: pdf.output('arraybuffer'), name: 'Word_ke_PDF.pdf' };
  }
};
