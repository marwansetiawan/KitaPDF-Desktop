export default {
  id: 'txt2pdf', title: 'Teks ke PDF', desc: 'Buat PDF dari file teks (.txt) atau ketikan.', category: 'convert-to', multiple: false, accept: '.txt', directEditor: true, icon: '📝',
  async run({ options }) {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF();
    pdf.text(pdf.splitTextToSize(options.text || 'Teks kosong', 180), 15, 20);
    return { bytes: pdf.output('arraybuffer'), name: 'Teks_ke_PDF.pdf' };
  }
};
