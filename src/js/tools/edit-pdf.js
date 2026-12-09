const { PDFDocument, PDFPage, rgb, degrees } = PDFLib;
import { EditPDFWebEditor } from './edit-pdf-web-editor.js';

class EditPDFEditor {
  constructor(pdfBuffer) {
    this.pdfBuffer = pdfBuffer;
    this.currentPageIndex = 0;
    this.scale = 1;
    this.edits = [];
  }

  async initialize() {
    try {
      this.pdfDoc = await PDFDocument.load(this.pdfBuffer, { ignoreEncryption: true });
      this.pages = this.pdfDoc.getPages();
      if (this.pages.length === 0) throw new Error('PDF contains no pages');
      return true;
    } catch (error) {
      throw new Error(`Failed to load PDF: ${error.message}`);
    }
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
    try {
      const output = await PDFDocument.create();

      for (let pageIndex = 0; pageIndex < this.pages.length; pageIndex++) {
        const [copiedPage] = await output.copyPages(this.pdfDoc, [pageIndex]);
        output.addPage(copiedPage);

        const pageEdits = this.getEditsForPage(pageIndex);
        const dimensions = this.pages[pageIndex];

        for (const edit of pageEdits) {
          await this.applyEdit(copiedPage, edit, dimensions, output);
        }
      }
      return await output.save();
    } catch (error) {
      throw new Error(`Failed to save PDF: ${error.message}`);
    }
  }

  async applyEdit(page, edit, dimensions, pdfDoc) {
    const color = this.hexToRgb(edit.color || '#000000');
    const pageHeight = dimensions.getHeight();

    switch (edit.type) {
      case 'text':
        page.drawText(edit.text, {
          x: edit.x,
          y: pageHeight - edit.y - edit.fontSize,
          size: edit.fontSize,
          color: rgb(color.r, color.g, color.b)
        });
        break;

      case 'rectangle':
        page.drawRectangle({
          x: edit.x,
          y: pageHeight - edit.y - edit.height,
          width: edit.width,
          height: edit.height,
          borderColor: rgb(color.r, color.g, color.b),
          borderWidth: edit.strokeWidth
        });
        break;

      case 'circle':
        page.drawCircle({
          x: edit.x,
          y: pageHeight - edit.y,
          size: edit.radius,
          borderColor: rgb(color.r, color.g, color.b),
          borderWidth: edit.strokeWidth
        });
        break;

      case 'line':
        page.drawLine({
          start: { x: edit.x1, y: pageHeight - edit.y1 },
          end: { x: edit.x2, y: pageHeight - edit.y2 },
          color: rgb(color.r, color.g, color.b),
          thickness: edit.strokeWidth
        });
        break;
        
      case 'arrow':
        // Simple arrow representation (Line)
        page.drawLine({
          start: { x: edit.x1, y: pageHeight - edit.y1 },
          end: { x: edit.x2, y: pageHeight - edit.y2 },
          color: rgb(color.r, color.g, color.b),
          thickness: edit.strokeWidth
        });
        break;

      case 'highlight':
        page.drawRectangle({
          x: edit.x,
          y: pageHeight - edit.y - edit.height,
          width: edit.width,
          height: edit.height,
          color: rgb(1, 1, 0),
          opacity: edit.opacity || 0.3
        });
        break;

      case 'underline':
        page.drawLine({
          start: { x: edit.x, y: pageHeight - edit.y },
          end: { x: edit.x + edit.width, y: pageHeight - edit.y },
          color: rgb(color.r, color.g, color.b),
          thickness: edit.strokeWidth
        });
        break;

      case 'strikethrough':
        page.drawLine({
          start: { x: edit.x, y: pageHeight - edit.y - 6 },
          end: { x: edit.x + edit.width, y: pageHeight - edit.y - 6 },
          color: rgb(color.r, color.g, color.b),
          thickness: edit.strokeWidth
        });
        break;
    }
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
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to edit.');

    onProgress(10);

    try {
      if (typeof window !== 'undefined' && window.pdfjsLib && window.PDFLib) {
        const webEditor = new EditPDFWebEditor(files[0].buffer);
        await webEditor.initialize();
        onProgress(30);

        // TUNGGU USER KLIK TOMBOL "SAVE & FINISH" DI UI
        const editedObjects = await webEditor.waitForSave();
        onProgress(70);

        const editor = new EditPDFEditor(files[0].buffer);
        await editor.initialize();

        // Transfer data dari Canvas ke pdf-lib
        editedObjects.forEach(obj => {
          const pageIdx = obj.page - 1;
          const edit = { ...obj, pageIndex: pageIdx };
          editor.edits.push(edit);
        });

        const bytes = await editor.savePDF();
        onProgress(100);

        // Bersihkan UI Editor setelah selesai
        const container = document.getElementById('ws-options');
        if(container) container.innerHTML = '';

        return { bytes, name: 'Edited_Document.pdf' };
      } else {
        throw new Error("Library PDF.js atau pdf-lib tidak ditemukan.");
      }
    } catch (error) {
      throw new Error(`Edit PDF failed: ${error.message}`);
    }
  }
};
