export default {
  id: 'pdf2img', 
  title: 'PDF to JPG', 
  desc: 'Convert each PDF page into a JPG image (ZIP).', 
  category: 'convert-from', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🖼️',
  async run({ files, onProgress }) {
    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
    const zip = new JSZip();
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width; canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      zip.file(`page-${i}.jpg`, blob);
      onProgress((i / pdf.numPages) * 100);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    return { bytes: await zipBlob.arrayBuffer(), name: 'PDF_to_Images.zip' };
  }
};
