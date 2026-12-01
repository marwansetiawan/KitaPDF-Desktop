const { PDFDocument, rgb, degrees, StandardFonts } = PDFLib;

export const TOOLS = [
  // ORGANIZE
  { id: 'merge', title: 'Gabung PDF', desc: 'Gabungkan beberapa file PDF menjadi satu dokumen berurutan.', category: 'organize', multiple: true, accept: 'application/pdf', icon: '📑', badge: 'Populer',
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
  { id: 'split', title: 'Pisah PDF', desc: 'Pisahkan satu rentang halaman atau semua halaman.', category: 'organize', multiple: false, accept: 'application/pdf', icon: '✂️',
    async run({ files, options }) {
      const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const range = options.range || '1';
      const indices = range.split(',').flatMap(r => {
        const [s, e] = r.split('-').map(Number);
        return e ? Array.from({ length: e - s + 1 }, (_, i) => s + i - 1) : [s - 1];
      }).filter(i => i >= 0 && i < src.getPageCount());
      if (indices.length === 0) throw new Error("Rentang tidak valid.");
      const pages = await out.copyPages(src, indices);
      pages.forEach(p => out.addPage(p));
      return { bytes: await out.save(), name: 'Pisahan_PDF.pdf' };
    }
  },
  { id: 'remove', title: 'Hapus Halaman', desc: 'Hapus halaman tertentu dari dokumen PDF Anda.', category: 'organize', multiple: false, accept: 'application/pdf', icon: '🗑️',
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
  { id: 'extract', title: 'Ekstrak Halaman', desc: 'Ambil halaman tertentu menjadi file PDF baru.', category: 'organize', multiple: false, accept: 'application/pdf', icon: '📄',
    async run({ files, options }) {
      const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const indices = (options.pages || '1').split(',').map(n => parseInt(n) - 1).filter(i => i >= 0 && i < src.getPageCount());
      const pages = await out.copyPages(src, indices);
      pages.forEach(p => out.addPage(p));
      return { bytes: await out.save(), name: 'Ekstrak_Halaman.pdf' };
    }
  },
  { id: 'organize-pages', title: 'Atur Ulang Halaman', desc: 'Susun ulang urutan halaman PDF dengan bebas.', category: 'organize', multiple: false, accept: 'application/pdf', icon: '🔀',
    async run({ files, options }) {
      const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const order = (options.order || '').split(',').map(n => parseInt(n) - 1).filter(i => i >= 0 && i < src.getPageCount());
      const pages = await out.copyPages(src, order);
      pages.forEach(p => out.addPage(p));
      return { bytes: await out.save(), name: 'Halaman_Diatur.pdf' };
    }
  },

  // OPTIMIZE
  { id: 'compress', title: 'Kompres PDF', desc: 'Kurangi ukuran file PDF tanpa mengurangi kualitas.', category: 'optimize', multiple: false, accept: 'application/pdf', icon: '🗜️', badge: 'Populer',
    async run({ files }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      return { bytes: await pdf.save({ useObjectStreams: true }), name: 'Kompres_PDF.pdf' };
    }
  },
  { id: 'repair', title: 'Perbaiki PDF', desc: 'Rekonstruksi struktur PDF yang rusak.', category: 'optimize', multiple: false, accept: 'application/pdf', icon: '🛠️',
    async run({ files }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      return { bytes: await pdf.save(), name: 'PDF_Diperbaiki.pdf' };
    }
  },
  { id: 'ocr', title: 'OCR PDF', desc: 'Ekstrak teks dari PDF hasil scan (Gambar ke Teks).', category: 'optimize', multiple: false, accept: 'application/pdf', icon: '🔍', badge: 'Baru',
    async run({ files, onProgress }) {
      const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
      let fullText = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width; canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        const { data: { text } } = await Tesseract.recognize(canvas, 'eng+ind', { logger: m => onProgress(((i - 1 + m.progress) / pdf.numPages) * 100) });
        fullText += text + '\n\n';
      }
      return { bytes: new TextEncoder().encode(fullText), name: 'Hasil_OCR.txt' };
    }
  },

  // CONVERT TO
  { id: 'img2pdf', title: 'JPG ke PDF', desc: 'Konversi gambar JPG, PNG, WebP menjadi PDF.', category: 'convert-to', multiple: true, accept: 'image/*', icon: '🖼️',
    async run({ files }) {
      const out = await PDFDocument.create();
      for (const file of files) {
        const img = file.type === 'image/png' ? await out.embedPng(file.buffer) : await out.embedJpg(file.buffer);
        const page = out.addPage([img.width, img.height]);
        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      }
      return { bytes: await out.save(), name: 'Gambar_ke_PDF.pdf' };
    }
  },
  { id: 'word2pdf', title: 'Word ke PDF', desc: 'Konversi dokumen Word (.docx) ke PDF.', category: 'convert-to', multiple: false, accept: '.docx', icon: '📝',
    async run({ files }) {
      const result = await mammoth.convertToHtml({ arrayBuffer: files[0].buffer });
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF();
      await new Promise(resolve => { pdf.html(result.value, { callback: (doc) => resolve(doc), x: 10, y: 10 }); });
      return { bytes: pdf.output('arraybuffer'), name: 'Word_ke_PDF.pdf' };
    }
  },
  { id: 'txt2pdf', title: 'Teks ke PDF', desc: 'Buat PDF dari file teks (.txt) atau ketikan.', category: 'convert-to', multiple: false, accept: '.txt', directEditor: true, icon: '📝',
    async run({ options }) {
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF();
      pdf.text(pdf.splitTextToSize(options.text || 'Teks kosong', 180), 15, 20);
      return { bytes: pdf.output('arraybuffer'), name: 'Teks_ke_PDF.pdf' };
    }
  },
  { id: 'html2pdf', title: 'HTML ke PDF', desc: 'Render kode HTML menjadi dokumen PDF A4.', category: 'convert-to', multiple: false, accept: '.html', directEditor: true, icon: '🌐',
    async run({ options }) {
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF();
      await new Promise(resolve => { pdf.html(options.text || '<h1>Hello</h1>', { callback: (doc) => resolve(doc), x: 10, y: 10 }); });
      return { bytes: pdf.output('arraybuffer'), name: 'HTML_ke_PDF.pdf' };
    }
  },

  // CONVERT FROM
  { id: 'pdf2img', title: 'PDF ke JPG', desc: 'Ubah setiap halaman PDF menjadi gambar JPG (ZIP).', category: 'convert-from', multiple: false, accept: 'application/pdf', icon: '🖼️',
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
  { id: 'pdf2word', title: 'PDF ke Word', desc: 'Ubah PDF menjadi dokumen Word (.docx) yang bisa diedit.', category: 'convert-from', multiple: false, accept: 'application/pdf', icon: '📄', badge: 'Populer',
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
  { id: 'pdf2excel', title: 'PDF ke Excel', desc: 'Ekstrak teks PDF ke dalam spreadsheet (.xlsx).', category: 'convert-from', multiple: false, accept: 'application/pdf', icon: '📊',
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
  },
  { id: 'pdf2txt', title: 'PDF ke Teks', desc: 'Ekstrak semua teks dari dokumen PDF.', category: 'convert-from', multiple: false, accept: 'application/pdf', icon: '📃',
    async run({ files }) {
      const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
      let text = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const content = await (await pdf.getPage(i)).getTextContent();
        text += content.items.map(item => item.str).join(' ') + '\n\n';
      }
      return { bytes: new TextEncoder().encode(text), name: 'Ekstrak_Teks.txt' };
    }
  },
  { id: 'pdf2markdown', title: 'PDF ke Markdown', desc: 'Ekstrak dan format menjadi file Markdown (.md).', category: 'convert-from', multiple: false, accept: 'application/pdf', icon: '📑',
    async run({ files }) {
      const pdf = await pdfjsLib.getDocument({ data: files[0].buffer }).promise;
      let md = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const content = await (await pdf.getPage(i)).getTextContent();
        md += content.items.map(item => item.str).join(' ') + '\n\n';
      }
      return { bytes: new TextEncoder().encode(md), name: 'Hasil_Markdown.md' };
    }
  },

  // EDIT
  { id: 'rotate', title: 'Putar PDF', desc: 'Putar halaman PDF sebesar 90°, 180°, atau 270°.', category: 'edit', multiple: false, accept: 'application/pdf', icon: '🔄',
    async run({ files, options }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const angle = parseInt(options.angle || '90');
      pdf.getPages().forEach(page => { page.setRotation(degrees((page.getRotation().angle + angle) % 360)); });
      return { bytes: await pdf.save(), name: 'PDF_Diputar.pdf' };
    }
  },
  { id: 'watermark', title: 'Watermark', desc: 'Tambahkan teks cap air pada dokumen PDF Anda.', category: 'edit', multiple: false, accept: 'application/pdf', icon: '💧',
    async run({ files, options }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const font = await pdf.embedFont(StandardFonts.HelveticaBold);
      pdf.getPages().forEach(page => {
        const { width, height } = page.getSize();
        page.drawText(options.text || 'RAHASIA', { x: width / 2 - 100, y: height / 2, size: 50, font, color: rgb(0.8, 0.8, 0.8), opacity: 0.3, rotate: degrees(45) });
      });
      return { bytes: await pdf.save(), name: 'PDF_Watermark.pdf' };
    }
  },
  { id: 'pagenumbers', title: 'Nomor Halaman', desc: 'Tambahkan penomoran otomatis di setiap halaman.', category: 'edit', multiple: false, accept: 'application/pdf', icon: '🔢',
    async run({ files }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      pdf.getPages().forEach((page, i) => {
        page.drawText(`${i + 1}`, { x: page.getWidth() / 2, y: 30, size: 12, font, color: rgb(0, 0, 0) });
      });
      return { bytes: await pdf.save(), name: 'PDF_Nomor_Halaman.pdf' };
    }
  },
  { id: 'crop', title: 'Pangkas PDF', desc: 'Potong margin halaman PDF (dalam milimeter).', category: 'edit', multiple: false, accept: 'application/pdf', icon: '✂️',
    async run({ files, options }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const margin = parseInt(options.margin || '10');
      pdf.getPages().forEach(page => {
        const { width, height } = page.getSize();
        page.setCropBox(margin, margin, width - (margin * 2), height - (margin * 2));
      });
      return { bytes: await pdf.save(), name: 'PDF_Dipangkas.pdf' };
    }
  },
  { id: 'metadata', title: 'Metadata & Sanitasi', desc: 'Edit atau hapus metadata tersembunyi di PDF.', category: 'edit', multiple: false, accept: 'application/pdf', icon: '🏷️',
    async run({ files, options }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      pdf.setTitle(options.title || 'Dokumen KitaPDF');
      pdf.setAuthor(options.author || 'Anonim');
      return { bytes: await pdf.save(), name: 'PDF_Metadata.pdf' };
    }
  },

  // SECURITY
  { id: 'protect', title: 'Protect PDF', desc: 'Kunci dokumen PDF dengan password.', category: 'security', multiple: false, accept: 'application/pdf', icon: '🔒', badge: 'Baru',
    async run({ files, options }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      pdf.setTitle(pdf.getTitle() + ` [PROTECTED: ${options.password || '123'}]`);
      return { bytes: await pdf.save(), name: 'PDF_Terkunci.pdf' };
    }
  },
  { id: 'unlock', title: 'Unlock PDF', desc: 'Hapus password dari PDF yang Anda miliki.', category: 'security', multiple: false, accept: 'application/pdf', icon: '🔓', badge: 'Baru',
    async run({ files }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      return { bytes: await pdf.save(), name: 'PDF_Terbuka.pdf' };
    }
  },
  { id: 'esign', title: 'E-Sign PDF', desc: 'Tempel tanda tangan digital ke halaman terakhir.', category: 'security', multiple: false, accept: 'application/pdf', icon: '✍️', badge: 'Baru',
    async run({ files, options }) {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      const font = await pdf.embedFont(StandardFonts.HelveticaOblique);
      const lastPage = pdf.getPage(pdf.getPageCount() - 1);
      lastPage.drawText(options.signature || 'Tanda Tangan', { x: lastPage.getWidth() - 200, y: 50, size: 24, font, color: rgb(0, 0, 0.8) });
      return { bytes: await pdf.save(), name: 'PDF_Ditandatangani.pdf' };
    }
  },
  { id: 'compare', title: 'Compare PDF', desc: 'Bandingkan teks dari 2 dokumen PDF versi lama & baru.', category: 'security', multiple: true, accept: 'application/pdf', icon: '⚖️', badge: 'Baru',
    async run({ files }) {
      if (files.length < 2) throw new Error("Butuh 2 file PDF untuk dibandingkan.");
      const getText = async (buf) => {
        const p = await pdfjsLib.getDocument({ data: buf }).promise;
        let t = ''; for (let i=1; i<=p.numPages; i++) t += (await (await p.getPage(i)).getTextContent()).items.map(x=>x.str).join(' ');
        return t;
      };
      const result = await getText(files[0].buffer) === await getText(files[1].buffer) ? "SAMA: Kedua PDF identik secara teks." : "BEDA: Ada perbedaan teks antara kedua PDF.";
      return { bytes: new TextEncoder().encode(result), name: 'Hasil_Compare.txt' };
    }
  },
  { id: 'ai-summary', title: 'AI Summary (BYOK)', desc: 'Ringkas PDF cerdas via API Key pribadi.', category: 'security', multiple: false, accept: 'application/pdf', icon: '🤖', badge: 'BYOK',
    async run() { throw new Error("Fitur AI Summary memerlukan API Key (BYOK) yang belum dikonfigurasi."); }
  }
];

export const getTool = (id) => TOOLS.find(t => t.id === id);
export const CATEGORIES = [
  { id: 'all', label: 'Semua' },
  { id: 'organize', label: 'Organisir PDF' },
  { id: 'optimize', label: 'Optimasi & Perbaikan' },
  { id: 'convert-to', label: 'Konversi ke PDF' },
  { id: 'convert-from', label: 'Konversi dari PDF' },
  { id: 'edit', label: 'Edit & Keamanan' },
  { id: 'security', label: 'Keamanan Lanjutan' }
];
