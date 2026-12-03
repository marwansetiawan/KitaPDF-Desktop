export default {
  id: 'ocr', 
  title: 'OCR PDF', 
  desc: 'Extract text from scanned PDFs using Optical Character Recognition.', 
  category: 'optimize', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🔍', 
  badge: 'New',
  async run({ files, options, onProgress }) {
    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
    let fullText = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width; canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      
      const { data: { text } } = await Tesseract.recognize(canvas, options.ocrLang || 'eng', {
        logger: m => onProgress(((i - 1 + m.progress) / pdf.numPages) * 100) 
      });
      fullText += text + '\n\n';
    }
    return { bytes: new TextEncoder().encode(fullText), name: 'OCR_Result.txt' };
  }
};
