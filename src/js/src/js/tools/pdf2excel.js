export default {
  id: 'pdf2excel', title: 'PDF ke Excel', desc: 'Ekstrak teks PDF ke dalam spreadsheet (.xlsx).', category: 'convert-from', multiple: false, accept: 'application/pdf', icon: '📊',
  async run({ files }) {
    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
    let rows = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      rows.push([content.items.map(item => item.str).join(' ')]);
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Sheet1");
    return { bytes: XLSX.write(wb, { bookType: 'xlsx', type: 'array' }), name: 'PDF_ke_Excel.xlsx' };
  }
};
