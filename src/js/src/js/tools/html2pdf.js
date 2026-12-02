export default {
  id: 'html2pdf', title: 'HTML ke PDF', desc: 'Render kode HTML menjadi dokumen PDF A4.', category: 'convert-to', multiple: false, accept: '.html', directEditor: true, icon: '🌐',
  async run({ options }) {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF();
    await new Promise(resolve => { pdf.html(options.text || '<h1>Hello</h1>', { callback: (doc) => resolve(doc), x: 10, y: 10 }); });
    return { bytes: pdf.output('arraybuffer'), name: 'HTML_ke_PDF.pdf' };
  }
};
