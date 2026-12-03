const { PDFDocument } = PDFLib;

async function rasterizePdf(buffer, level) {
  const settings = level === 'high'
    ? { scale: 1.15, quality: 0.55 }
    : { scale: 1.5, quality: 0.75 };
  const source = await pdfjsLib.getDocument({ data: buffer }).promise;
  const { jsPDF } = window.jspdf;
  let output;

  for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber++) {
    const page = await source.getPage(pageNumber);
    const viewport = page.getViewport({ scale: settings.scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Could not create a canvas for PDF compression.');

    await page.render({
      canvasContext: context,
      viewport,
      background: 'rgb(255, 255, 255)'
    }).promise;

    const width = viewport.width / settings.scale;
    const height = viewport.height / settings.scale;
    if (!output) {
      output = new jsPDF({
        orientation: width > height ? 'landscape' : 'portrait',
        unit: 'pt',
        format: [width, height],
        compress: true
      });
    } else {
      output.addPage([width, height], width > height ? 'landscape' : 'portrait');
    }
    output.addImage(canvas.toDataURL('image/jpeg', settings.quality), 'JPEG', 0, 0, width, height, undefined, 'FAST');
    canvas.width = 0;
    canvas.height = 0;
  }

  return output.output('arraybuffer');
}

export default {
  id: 'compress',
  title: 'Compress PDF',
  desc: 'Reduce PDF file size with lossless or image-based compression.',
  category: 'optimize',
  multiple: false,
  accept: 'application/pdf',
  icon: '🗜️',
  async run({ files, options }) {
    const level = options.level || 'medium';
    let bytes;

    if (level === 'low') {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      bytes = await pdf.save({ useObjectStreams: true });
    } else if (level === 'medium' || level === 'high') {
      bytes = await rasterizePdf(files[0].buffer, level);
    } else {
      throw new Error('Select a valid compression level.');
    }

    return { bytes, name: 'Compressed_Document.pdf' };
  }
};
