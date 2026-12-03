const { PDFDocument } = PDFLib;

export default {
  id: 'img2pdf',
  title: 'JPG to PDF',
  desc: 'Convert JPG, PNG, and WebP images into a PDF document.',
  category: 'convert-to',
  multiple: true,
  accept: 'image/*',
  icon: '🖼️',
  async run({ files }) {
    const out = await PDFDocument.create();
    for (const file of files) {
      let img;
      if (file.type === 'image/png') {
        img = await out.embedPng(file.buffer);
      } else if (file.type === 'image/jpeg') {
        img = await out.embedJpg(file.buffer);
      } else {
        const bitmap = await createImageBitmap(new Blob([file.buffer], { type: file.type }));
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Could not create a canvas to convert this image.');
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        const png = await new Promise((resolve, reject) => {
          canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not convert this image.')), 'image/png');
        });
        img = await out.embedPng(await png.arrayBuffer());
      }
      const page = out.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
    return { bytes: await out.save(), name: 'Images_to_PDF.pdf' };
  }
};
