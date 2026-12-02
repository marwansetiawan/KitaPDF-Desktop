const { PDFDocument } = PDFLib;
export default {
  id: 'img2pdf', title: 'JPG ke PDF', desc: 'Konversi gambar JPG, PNG, WebP menjadi PDF.', category: 'convert-to', multiple: true, accept: 'image/*', icon: '🖼️',
  async run({ files }) {
    const out = await PDFDocument.create();
    for (const file of files) {
      const img = file.type === 'image/png' ? await out.embedPng(file.buffer) : await out.embedJpg(file.buffer);
      const page = out.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
    return { bytes: await out.save(), name: 'Gambar_ke_PDF.pdf' };
  }
};
