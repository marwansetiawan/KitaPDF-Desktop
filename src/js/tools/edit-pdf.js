import { EditPDFWebEditor } from './edit-pdf-web-editor.js';

class EditPDFEditor {
  constructor(pdfBuffer) {
    this.pdfBuffer = pdfBuffer;
    this.edits = [];
  }

  async initialize() {
    // Pindahin destructuring ke dalam fungsi biar aman
    const { PDFDocument } = window.PDFLib;
    this.pdfDoc = await PDFDocument.load(this.pdfBuffer, { ignoreEncryption: true });
    this.pages = this.pdfDoc.getPages();
  }

  getEditsForPage(pageIndex) {
    return this.edits.filter(e => e.pageIndex === pageIndex);
  }

  hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!result) return { r: 0, g: 0, b: 0 };
    return {
      r: parseInt(result[1], 16) / 255,
      g: parseInt(result[2], 16) / 255,
      b: parseInt(result[3], 16) / 255
    };
  }

  async savePDF() {
    const { PDFDocument, rgb } = window.PDFLib;
    const output = await PDFDocument.create();

    for (let pageIndex = 0; pageIndex < this.pages.length; pageIndex++) {
      const [copiedPage] = await output.copyPages(this.pdfDoc, [pageIndex]);
      output.addPage(copiedPage);

      const pageEdits = this.getEditsForPage(pageIndex);
      const dimensions = this.pages[pageIndex];
      const pageHeight = dimensions.getHeight();

      for (const edit of pageEdits) {
        const color = this.hexToRgb(edit.color || '#000000');
        
        if (edit.type === 'text') {
          copiedPage.drawText(edit.text, { 
            x: edit.x, 
            y: pageHeight - edit.y - edit.size, 
            size: edit.size, 
            color: rgb(color.r, color.g, color.b) 
          });
        }
      }
    }
    return await output.save();
  }
}

export default {
  id: 'edit-pdf',
  title: 'Edit PDF',
  desc: 'Add and edit text, shapes, annotations, forms, and more directly in your PDF.',
  category: 'edit',
  multiple: false,
  accept: 'application/pdf',
  icon: '✏️',
  async run({ files, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to edit.');
    onProgress(10);

    if (typeof window !== 'undefined' && window.pdfjsLib && window.PDFLib) {
      // Panggil UI iLovePDF
      const webEditor = new EditPDFWebEditor(files[0].buffer);
      await webEditor.initialize();
      onProgress(30);

      // TUNGGU USER KLIK "SAVE CHANGES" DI UI
      const editedObjects = await webEditor.waitForSave();
      onProgress(70);

      const editor = new EditPDFEditor(files[0].buffer);
      await editor.initialize();

      // Masukkan data teks dari UI ke PDF
      editedObjects.forEach(obj => {
        editor.edits.push({ ...obj, pageIndex: obj.page - 1 });
      });

      const bytes = await editor.savePDF();
      onProgress(100);

      document.getElementById('ws-options').innerHTML = ''; // Bersihkan UI

      return { bytes, name: 'Edited_Document.pdf' };
    } else {
      throw new Error("Library PDF.js atau pdf-lib gagal dimuat.");
    }
  }
};
