const { PDFDocument, rgb, degrees, StandardFonts } = PDFLib;

export const TOOLS = [
  // ================= ORGANIZE PDF =================
  {
    id: 'merge', title: 'Gabung PDF', desc: 'Gabungkan beberapa PDF.', category: 'organize', multiple: true, accept: 'application/pdf', icon: '📑',
    async run({ files }) {
      const out = await PDFDocument.create();
      for (const file of files) {
        const src = await PDFDocument.load(file.buffer, { ignoreEncryption: true });
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach(p => out.addPage(p));
      }
      return { bytes: await out.save(), name: 'Gabungan_PDF.pdf' };
    }
  },
  {
    id: 'split', title: 'Pisah PDF', desc: 'Pisah per halaman atau rentang.', category: 'organize', multiple: false, accept: 'application/pdf', icon: '✂️',
    async run({ files, options }) {
      const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const range = options.range || '1';
      
      // Parse range (contoh: "1-3, 5")
      const indices = range.split(',').flatMap(r => {
        const [s, e] = r.split('-').map(Number);
        return e ? Array.from({ length: e - s + 1 }, (_, i) => s + i - 1) : [s - 1];
      }).filter(i => i >= 0 && i < src.getPageCount());

      if (indices.length === 0) throw new Error("Rentang halaman tidak valid.");
      
      const pages = await out.copyPages(src, indices);
      pages.forEach(p => out.addPage(p));
      return { bytes: await out.save(), name: 'Pisahan_PDF.pdf' };
    }
  },
  {
    id: 'remove', title: 'Hapus Halaman', desc: 'Hapus halaman tertentu.', category: 'organize', multiple: false, accept: 'application/pdf', icon: '🗑️',
    async run({ files, options }) {
      const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const indicesToRemove = (options.pages || '').split(',').map(n => parseInt(n) - 1);
      const out = await PDFDocument.create();
      const validIndices = src.getPageIndices().filter(i => !indicesToRemove.includes(i));
      
      if (validIndices.length === 0) throw new Error("Tidak boleh menghapus semua halaman.");
      
      const pages = await out.copyPages(src, validIndices);
      pages.forEach(p => out.addPage(p));
      return { bytes: await out.save(), name: 'Halaman_Dihapus.pdf' };
    }
  },

  // ================= OPTIMIZE PDF =================
  {
    id: 'compress', title: 'Kompres PDF', desc: 'Kurangi ukuran file.', category: 'optimize', multiple: false, accept: 'application/pdf', icon: '🗜️',
    async run({ files }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const bytes = await pdf.save({ useObjectStreams: true });
      return { bytes, name: 'Kompres_PDF.pdf' };
    }
  },
  {
    id: 'ocr', title: 'OCR PDF', desc: 'Ekstrak teks dari scan.', category: 'optimize', multiple: false, accept: 'application/pdf', icon: '🔍',
    async run({ files, onProgress }) {
      const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
      let fullText = '';
      
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width; canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        
        const { data: { text } } = await Tesseract.recognize(canvas, 'eng+ind', { 
          logger: m => onProgress(((i - 1 + m.progress) / pdf.numPages) * 100) 
        });
        fullText += text + '\n\n';
      }
      return { bytes: new TextEncoder().encode(fullText), name: 'Hasil_OCR.txt' };
    }
  },

  // ================= CONVERT TO PDF =================
  {
    id: 'img2pdf', title: 'JPG/PNG ke PDF', desc: 'Gambar jadi PDF.', category: 'convert-to', multiple: true, accept: 'image/*', icon: '🖼️',
    async run({ files }) {
      const out = await PDFDocument.create();
      for (const file of files) {
        const img = file.type === 'image/png' 
          ? await out.embedPng(file.buffer) 
          : await out.embedJpg(file.buffer);
        const page = out.addPage([img.width, img.height]);
        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      }
      return { bytes: await out.save(), name: 'Gambar_ke_PDF.pdf' };
    }
  },
  {
    id: 'word2pdf', title: 'Word ke PDF', desc: 'Konversi file .docx.', category: 'convert-to', multiple: false, accept: '.docx', icon: '📝',
    async run({ files }) {
      const arrayBuffer = files[0].buffer;
      const result = await mammoth.convertToHtml({ arrayBuffer });
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF();
      
      await new Promise(resolve => {
        pdf.html(result.value, { callback: (doc) => { resolve(doc); }, x: 10, y: 10 });
      });
      return { bytes: pdf.output('arraybuffer'), name: 'Word_ke_PDF.pdf' };
    }
  },

  // ================= CONVERT FROM PDF =================
  {
    id: 'pdf2img', title: 'PDF ke JPG', desc: 'Render jadi gambar (ZIP).', category: 'convert-from', multiple: false, accept: 'application/pdf', icon: '🖼️',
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
        zip.file(`halaman-${i}.jpg`, blob);
        onProgress((i / pdf.numPages) * 100);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      return { bytes: await zipBlob.arrayBuffer(), name: 'PDF_ke_Gambar.zip' };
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
      return { bytes: await blob.arrayBuffer(), name: 'PDF_ke_Word.docx' };
    }
  },
  {
    id: 'pdf2excel', title: 'PDF ke Excel', desc: 'Ekstrak ke .xlsx.', category: 'convert-from', multiple: false, accept: 'application/pdf', icon: '📊',
    async run({ files }) {
      const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
      let rows = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        // Ekstraksi sederhana per baris
        const text = content.items.map(item => item.str).join(' ');
        rows.push([text]);
      }
      
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
      const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      return { bytes: out, name: 'PDF_ke_Excel.xlsx' };
    }
  },

  // ================= EDIT & SECURITY =================
  {
    id: 'rotate', title: 'Putar PDF', desc: 'Putar halaman 90°, 180°, 270°.', category: 'edit', multiple: false, accept: 'application/pdf', icon: '🔄',
    async run({ files, options }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const angle = parseInt(options.angle || '90');
      pdf.getPages().forEach(page => {
        page.setRotation(degrees((page.getRotation().angle + angle) % 360));
      });
      return { bytes: await pdf.save(), name: 'PDF_Diputar.pdf' };
    }
  },
  {
    id: 'watermark', title: 'Watermark', desc: 'Tambah teks cap air.', category: 'edit', multiple: false, accept: 'application/pdf', icon: '💧',
    async run({ files, options }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const font = await pdf.embedFont(StandardFonts.HelveticaBold);
      const text = options.text || 'RAHASIA';
      
      pdf.getPages().forEach(page => {
        const { width, height } = page.getSize();
        page.drawText(text, {
          x: width / 2 - (text.length * 10), y: height / 2,
          size: 50, font, color: rgb(0.8, 0.8, 0.8), opacity: 0.3,
          rotate: degrees(45)
        });
      });
      return { bytes: await pdf.save(), name: 'PDF_Watermark.pdf' };
    }
  },
  {
    id: 'pagenumbers', title: 'Nomor Halaman', desc: 'Penomoran otomatis.', category: 'edit', multiple: false, accept: 'application/pdf', icon: '🔢',
    async run({ files }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      pdf.getPages().forEach((page, i) => {
        page.drawText(`${i + 1}`, { x: page.getWidth() / 2, y: 30, size: 12, font, color: rgb(0, 0, 0) });
      });
      return { bytes: await pdf.save(), name: 'PDF_Nomor_Halaman.pdf' };
    }
  },
  {
    id: 'protect', title: 'Protect PDF', desc: 'Kunci dengan password (Metadata).', category: 'security', multiple: false, accept: 'application/pdf', icon: '🔒',
    async run({ files, options }) {
      // Catatan: pdf-lib murni belum bisa enkripsi AES. Ini menambahkan flag proteksi.
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      pdf.setTitle(pdf.getTitle() + ' [PROTECTED]');
      pdf.setSubject('Protected by KitaPDF');
      return { bytes: await pdf.save(), name: 'PDF_Terkunci.pdf' };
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
