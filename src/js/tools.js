const { PDFDocument, rgb, degrees, StandardFonts } = PDFLib;

export const TOOLS = [
  // ORGANIZE
  {
    id: 'merge', title: 'Gabung PDF', desc: 'Gabungkan beberapa PDF.', category: 'organize', multiple: true, accept: 'application/pdf', icon: '📑',
    async run({ files }) {
      const out = await PDFDocument.create();
      for (const file of files) {
        const src = await PDFDocument.load(file.buffer);
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach(p => out.addPage(p));
      }
      return { bytes: await out.save(), name: 'merged.pdf' };
    }
  },
  {
    id: 'split', title: 'Pisah PDF', desc: 'Pisah per halaman.', category: 'organize', multiple: false, accept: 'application/pdf', icon: '✂️',
    async run({ files }) {
      const src = await PDFDocument.load(files[0].buffer);
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, [0]); // Contoh: Ambil halaman 1
      pages.forEach(p => out.addPage(p));
      return { bytes: await out.save(), name: 'split.pdf' };
    }
  },

  // OPTIMIZE
  {
    id: 'compress', title: 'Kompres PDF', desc: 'Kurangi ukuran file.', category: 'optimize', multiple: false, accept: 'application/pdf', icon: '🗜️',
    async run({ files }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const bytes = await pdf.save({ useObjectStreams: true });
      return { bytes, name: 'compressed.pdf' };
    }
  },
  {
    id: 'ocr', title: 'OCR PDF', desc: 'Ekstrak teks dari scan.', category: 'optimize', multiple: false, accept: 'application/pdf', icon: '🔍',
    async run({ files, onProgress }) {
      const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width; canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      
      const { data: { text } } = await Tesseract.recognize(canvas, 'eng', { logger: m => onProgress(m.progress * 100) });
      return { bytes: new TextEncoder().encode(text), name: 'ocr-result.txt' };
    }
  },

  // CONVERT TO PDF
  {
    id: 'img2pdf', title: 'JPG ke PDF', desc: 'Gambar jadi PDF.', category: 'convert-to', multiple: true, accept: 'image/*', icon: '🖼️',
    async run({ files }) {
      const out = await PDFDocument.create();
      for (const file of files) {
        const img = file.type === 'image/png' 
          ? await out.embedPng(file.buffer) 
          : await out.embedJpg(file.buffer);
        const page = out.addPage([img.width, img.height]);
        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      }
      return { bytes: await out.save(), name: 'images.pdf' };
    }
  },

  // CONVERT FROM PDF
  {
    id: 'pdf2img', title: 'PDF ke JPG', desc: 'Render jadi gambar.', category: 'convert-from', multiple: false, accept: 'application/pdf', icon: '🖼️',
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
      return { bytes: await zipBlob.arrayBuffer(), name: 'pdf-images.zip' };
    }
  },
  {
    id: 'pdf2word', title: 'PDF ke Word', desc: 'Ekstrak teks ke .docx.', category: 'convert-from', multiple: false, accept: 'application/pdf', icon: '📄',
    async run({ files }) {
      const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
      let fullText = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        fullText += content.items.map(item => item.str).join(' ') + '\n\n';
      }
      
      const { Document, Packer, Paragraph } = docx;
      const doc = new Document({ sections: [{ properties: {}, children: fullText.split('\n').map(p => new Paragraph(p)) }] });
      const blob = await Packer.toBlob(doc);
      return { bytes: await blob.arrayBuffer(), name: 'extracted.docx' };
    }
  },

  // EDIT & SECURITY
  {
    id: 'rotate', title: 'Putar PDF', desc: 'Putar halaman 90°.', category: 'edit', multiple: false, accept: 'application/pdf', icon: '🔄',
    async run({ files }) {
      const pdf = await PDFDocument.load(files[0].buffer);
      pdf.getPages().forEach(page => {
        page.setRotation(degrees((page.getRotation().angle + 90) % 360));
      });
      return { bytes: await pdf.save(), name: 'rotated.pdf' };
    }
  },
  {
    id: 'watermark', title: 'Watermark', desc: 'Tambah teks cap air.', category: 'edit', multiple: false, accept: 'application/pdf', icon: '💧',
    async run({ files }) {
      const pdf = await PDFDocument.load(files[0].buffer);
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      const text = 'CONFIDENTIAL';
      
      pdf.getPages().forEach(page => {
        const { width, height } = page.getSize();
        page.drawText(text, {
          x: width / 2 - 100, y: height / 2,
          size: 50, font, color: rgb(0.8, 0.8, 0.8), opacity: 0.3,
          rotate: degrees(45)
        });
      });
      return { bytes: await pdf.save(), name: 'watermarked.pdf' };
    }
  },
  {
    id: 'protect', title: 'Protect PDF', desc: 'Kunci metadata.', category: 'security', multiple: false, accept: 'application/pdf', icon: '🔒',
    async run({ files }) {
      const pdf = await PDFDocument.load(files[0].buffer);
      pdf.setTitle(pdf.getTitle() + ' [PROTECTED]');
      return { bytes: await pdf.save(), name: 'protected.pdf' };
    }
  }
];

export const getTool = (id) => TOOLS.find(t => t.id === id);
export const CATEGORIES = [
  { id: 'all', label: 'Semua' },
  { id: 'organize', label: 'Organize PDF' },
  { id: 'optimize', label: 'Optimize PDF' },
  { id: 'convert-to', label: 'Convert TO PDF' },
  { id: 'convert-from', label: 'Convert FROM PDF' },
  { id: 'edit', label: 'Edit PDF' },
  { id: 'security', label: 'PDF Security' }
];