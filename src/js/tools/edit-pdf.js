const { PDFDocument, PDFPage, rgb, degrees } = PDFLib;
import { EditPDFWebEditor } from './edit-pdf-web-editor.js';

class EditPDFEditor {
  constructor(pdfBuffer) {
    this.pdfBuffer = pdfBuffer;
    this.currentPageIndex = 0;
    this.scale = 1;
    this.selectedTool = 'pointer';
    this.selectedColor = '#000000';
    this.selectedSize = 12;
    this.isDrawing = false;
    this.startX = 0;
    this.startY = 0;
    this.edits = []; // Array of edit operations
    this.undoStack = [];
    this.redoStack = [];
  }

  async initialize() {
    try {
      this.pdfDoc = await PDFDocument.load(this.pdfBuffer, { ignoreEncryption: true });
      this.pages = this.pdfDoc.getPages();
      if (this.pages.length === 0) {
        throw new Error('PDF contains no pages');
      }
      return true;
    } catch (error) {
      throw new Error(`Failed to load PDF: ${error.message}`);
    }
  }

  getCurrentPage() {
    if (this.currentPageIndex >= this.pages.length) {
      this.currentPageIndex = this.pages.length - 1;
    }
    return this.pages[this.currentPageIndex];
  }

  getCurrentPageDimensions() {
    const page = this.getCurrentPage();
    return {
      width: page.getWidth(),
      height: page.getHeight()
    };
  }

  getTotalPages() {
    return this.pages.length;
  }

  goToPage(pageNum) {
    if (pageNum >= 0 && pageNum < this.pages.length) {
      this.currentPageIndex = pageNum;
      return true;
    }
    return false;
  }

  nextPage() {
    if (this.currentPageIndex < this.pages.length - 1) {
      this.currentPageIndex++;
      return true;
    }
    return false;
  }

  previousPage() {
    if (this.currentPageIndex > 0) {
      this.currentPageIndex--;
      return true;
    }
    return false;
  }

  setSelectedTool(toolName) {
    this.selectedTool = toolName;
  }

  setSelectedColor(color) {
    this.selectedColor = color;
  }

  setSelectedSize(size) {
    this.selectedSize = Math.max(1, Math.min(100, size));
  }

  // Text operations
  addText(pageIndex, x, y, text, fontSize = 12, color = '#000000') {
    if (pageIndex < 0 || pageIndex >= this.pages.length) {
      throw new Error('Invalid page index');
    }

    const edit = {
      type: 'text',
      pageIndex,
      x,
      y,
      text,
      fontSize,
      color,
      id: `text_${Date.now()}_${Math.random()}`
    };

    this.edits.push(edit);
    this.undoStack.push(edit);
    this.redoStack = [];
    return edit.id;
  }

  updateText(textId, newText, newFontSize = null, newColor = null) {
    const edit = this.edits.find(e => e.type === 'text' && e.id === textId);
    if (!edit) {
      throw new Error('Text not found');
    }

    const undo = {
      type: 'update',
      targetId: textId,
      oldText: edit.text,
      oldFontSize: edit.fontSize,
      oldColor: edit.color,
      newText,
      newFontSize: newFontSize ?? edit.fontSize,
      newColor: newColor ?? edit.color
    };

    edit.text = newText;
    if (newFontSize !== null) edit.fontSize = newFontSize;
    if (newColor !== null) edit.color = newColor;

    this.undoStack.push(undo);
    this.redoStack = [];
  }

  deleteEdit(editId) {
    const index = this.edits.findIndex(e => e.id === editId);
    if (index === -1) {
      throw new Error('Edit not found');
    }

    const deleted = this.edits[index];
    this.edits.splice(index, 1);

    this.undoStack.push({
      type: 'delete',
      edit: deleted
    });
    this.redoStack = [];
  }

  // Shape operations
  drawRectangle(pageIndex, x, y, width, height, color = '#000000', strokeWidth = 2, fill = false) {
    const edit = {
      type: 'rectangle',
      pageIndex,
      x,
      y,
      width,
      height,
      color,
      strokeWidth,
      fill,
      id: `rect_${Date.now()}_${Math.random()}`
    };

    this.edits.push(edit);
    this.undoStack.push(edit);
    this.redoStack = [];
    return edit.id;
  }

  drawCircle(pageIndex, x, y, radius, color = '#000000', strokeWidth = 2, fill = false) {
    const edit = {
      type: 'circle',
      pageIndex,
      x,
      y,
      radius,
      color,
      strokeWidth,
      fill,
      id: `circle_${Date.now()}_${Math.random()}`
    };

    this.edits.push(edit);
    this.undoStack.push(edit);
    this.redoStack = [];
    return edit.id;
  }

  drawLine(pageIndex, x1, y1, x2, y2, color = '#000000', strokeWidth = 2) {
    const edit = {
      type: 'line',
      pageIndex,
      x1,
      y1,
      x2,
      y2,
      color,
      strokeWidth,
      id: `line_${Date.now()}_${Math.random()}`
    };

    this.edits.push(edit);
    this.undoStack.push(edit);
    this.redoStack = [];
    return edit.id;
  }

  drawArrow(pageIndex, x1, y1, x2, y2, color = '#000000', strokeWidth = 2) {
    const edit = {
      type: 'arrow',
      pageIndex,
      x1,
      y1,
      x2,
      y2,
      color,
      strokeWidth,
      id: `arrow_${Date.now()}_${Math.random()}`
    };

    this.edits.push(edit);
    this.undoStack.push(edit);
    this.redoStack = [];
    return edit.id;
  }

  // Markup operations
  addHighlight(pageIndex, x, y, width, height, color = '#FFFF00', opacity = 0.3) {
    const edit = {
      type: 'highlight',
      pageIndex,
      x,
      y,
      width,
      height,
      color,
      opacity,
      id: `highlight_${Date.now()}_${Math.random()}`
    };

    this.edits.push(edit);
    this.undoStack.push(edit);
    this.redoStack = [];
    return edit.id;
  }

  addUnderline(pageIndex, x, y, width, color = '#000000', strokeWidth = 2) {
    const edit = {
      type: 'underline',
      pageIndex,
      x,
      y,
      width,
      color,
      strokeWidth,
      id: `underline_${Date.now()}_${Math.random()}`
    };

    this.edits.push(edit);
    this.undoStack.push(edit);
    this.redoStack = [];
    return edit.id;
  }

  addStrikethrough(pageIndex, x, y, width, color = '#000000', strokeWidth = 2) {
    const edit = {
      type: 'strikethrough',
      pageIndex,
      x,
      y,
      width,
      color,
      strokeWidth,
      id: `strikethrough_${Date.now()}_${Math.random()}`
    };

    this.edits.push(edit);
    this.undoStack.push(edit);
    this.redoStack = [];
    return edit.id;
  }

  // Form field operations
  addFormField(pageIndex, x, y, width, height, fieldType = 'text', defaultValue = '') {
    if (!['text', 'checkbox', 'radio'].includes(fieldType)) {
      throw new Error('Invalid field type');
    }

    const edit = {
      type: 'formField',
      pageIndex,
      x,
      y,
      width,
      height,
      fieldType,
      defaultValue,
      id: `form_${Date.now()}_${Math.random()}`
    };

    this.edits.push(edit);
    this.undoStack.push(edit);
    this.redoStack = [];
    return edit.id;
  }

  // Annotation operations
  addAnnotation(pageIndex, x, y, text, type = 'comment') {
    if (!['comment', 'note', 'callout'].includes(type)) {
      throw new Error('Invalid annotation type');
    }

    const edit = {
      type: 'annotation',
      pageIndex,
      x,
      y,
      text,
      annotationType: type,
      id: `annot_${Date.now()}_${Math.random()}`
    };

    this.edits.push(edit);
    this.undoStack.push(edit);
    this.redoStack = [];
    return edit.id;
  }

  // Image insertion
  async addImage(pageIndex, x, y, width, height, imageData) {
    if (pageIndex < 0 || pageIndex >= this.pages.length) {
      throw new Error('Invalid page index');
    }

    const edit = {
      type: 'image',
      pageIndex,
      x,
      y,
      width,
      height,
      imageData,
      id: `image_${Date.now()}_${Math.random()}`
    };

    this.edits.push(edit);
    this.undoStack.push(edit);
    this.redoStack = [];
    return edit.id;
  }

  // Undo/Redo
  undo() {
    if (this.undoStack.length === 0) return false;

    const lastOperation = this.undoStack.pop();
    this.redoStack.push(lastOperation);

    if (lastOperation.type === 'delete') {
      this.edits.push(lastOperation.edit);
    } else if (lastOperation.type === 'update') {
      const edit = this.edits.find(e => e.id === lastOperation.targetId);
      if (edit) {
        edit.text = lastOperation.oldText;
        edit.fontSize = lastOperation.oldFontSize;
        edit.color = lastOperation.oldColor;
      }
    } else {
      const index = this.edits.findIndex(e => e.id === lastOperation.id);
      if (index !== -1) {
        this.edits.splice(index, 1);
      }
    }

    return true;
  }

  redo() {
    if (this.redoStack.length === 0) return false;

    const operation = this.redoStack.pop();

    if (operation.type === 'delete') {
      const index = this.edits.findIndex(e => e.id === operation.edit.id);
      if (index !== -1) {
        this.edits.splice(index, 1);
      }
    } else if (operation.type === 'update') {
      const edit = this.edits.find(e => e.id === operation.targetId);
      if (edit) {
        edit.text = operation.newText;
        edit.fontSize = operation.newFontSize;
        edit.color = operation.newColor;
      }
    } else {
      this.edits.push(operation);
    }

    this.undoStack.push(operation);
    return true;
  }

  // Get edits for current page
  getEditsForPage(pageIndex) {
    return this.edits.filter(e => e.pageIndex === pageIndex);
  }

  // Get all edits
  getAllEdits() {
    return this.edits;
  }

  // Clear all edits
  clearAllEdits() {
    this.undoStack.push({
      type: 'clearAll',
      edits: [...this.edits]
    });
    this.edits = [];
    this.redoStack = [];
  }

  // Helper: convert hex color to RGB
  hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!result) return { r: 0, g: 0, b: 0 };
    return {
      r: parseInt(result[1], 16) / 255,
      g: parseInt(result[2], 16) / 255,
      b: parseInt(result[3], 16) / 255
    };
  }

  // Apply edits and save PDF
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

    switch (edit.type) {
      case 'text':
        page.drawText(edit.text, {
          x: edit.x,
          y: dimensions.getHeight() - edit.y - edit.fontSize,
          size: edit.fontSize,
          color: rgb(color.r, color.g, color.b)
        });
        break;

      case 'rectangle':
        if (edit.fill) {
          page.drawRectangle({
            x: edit.x,
            y: dimensions.getHeight() - edit.y - edit.height,
            width: edit.width,
            height: edit.height,
            color: rgb(color.r, color.g, color.b),
            opacity: 0.5
          });
        } else {
          page.drawRectangle({
            x: edit.x,
            y: dimensions.getHeight() - edit.y - edit.height,
            width: edit.width,
            height: edit.height,
            borderColor: rgb(color.r, color.g, color.b),
            borderWidth: edit.strokeWidth
          });
        }
        break;

      case 'circle':
        try {
          page.drawCircle({
            x: edit.x + edit.radius,
            y: dimensions.getHeight() - edit.y - edit.radius,
            size: edit.radius * 2,
            borderColor: rgb(color.r, color.g, color.b),
            borderWidth: edit.strokeWidth
          });
        } catch (e) {
          // Fallback: draw as rectangle if circle not supported
          const r = edit.radius;
          page.drawRectangle({
            x: edit.x,
            y: dimensions.getHeight() - edit.y - r * 2,
            width: r * 2,
            height: r * 2,
            borderColor: rgb(color.r, color.g, color.b),
            borderWidth: edit.strokeWidth
          });
        }
        break;

      case 'line':
        page.drawLine({
          start: { x: edit.x1, y: dimensions.getHeight() - edit.y1 },
          end: { x: edit.x2, y: dimensions.getHeight() - edit.y2 },
          color: rgb(color.r, color.g, color.b),
          thickness: edit.strokeWidth
        });
        break;

      case 'arrow':
        // Draw arrow as line + arrowhead (simple approach)
        page.drawLine({
          start: { x: edit.x1, y: dimensions.getHeight() - edit.y1 },
          end: { x: edit.x2, y: dimensions.getHeight() - edit.y2 },
          color: rgb(color.r, color.g, color.b),
          thickness: edit.strokeWidth
        });
        // Arrowhead would require more complex drawing
        break;

      case 'highlight':
        page.drawRectangle({
          x: edit.x,
          y: dimensions.getHeight() - edit.y - edit.height,
          width: edit.width,
          height: edit.height,
          color: rgb(1, 1, 0),
          opacity: edit.opacity || 0.3
        });
        break;

      case 'underline':
        page.drawLine({
          start: { x: edit.x, y: dimensions.getHeight() - edit.y },
          end: { x: edit.x + edit.width, y: dimensions.getHeight() - edit.y },
          color: rgb(color.r, color.g, color.b),
          thickness: edit.strokeWidth
        });
        break;

      case 'strikethrough':
        const lineY = dimensions.getHeight() - edit.y - 6;
        page.drawLine({
          start: { x: edit.x, y: lineY },
          end: { x: edit.x + edit.width, y: lineY },
          color: rgb(color.r, color.g, color.b),
          thickness: edit.strokeWidth
        });
        break;

      case 'annotation':
        page.drawText(`[${edit.annotationType.toUpperCase()}] ${edit.text}`, {
          x: edit.x,
          y: dimensions.getHeight() - edit.y,
          size: 10,
          color: rgb(0.8, 0.2, 0.2)
        });
        break;

      case 'image':
        try {
          if (edit.imageData) {
            const image = await pdfDoc.embedPng(edit.imageData);
            page.drawImage(image, {
              x: edit.x,
              y: dimensions.getHeight() - edit.y - edit.height,
              width: edit.width,
              height: edit.height
            });
          }
        } catch (e) {
          console.warn('Could not embed image:', e.message);
        }
        break;

      case 'formField':
        // Simple form field representation as text box
        page.drawRectangle({
          x: edit.x,
          y: dimensions.getHeight() - edit.y - edit.height,
          width: edit.width,
          height: edit.height,
          borderColor: rgb(0, 0, 0),
          borderWidth: 1
        });
        if (edit.defaultValue) {
          page.drawText(edit.defaultValue, {
            x: edit.x + 2,
            y: dimensions.getHeight() - edit.y - 10,
            size: 10
          });
        }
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
  directEditor: false,
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) {
      throw new Error('Choose a PDF to edit.');
    }

    onProgress(10);

    try {
      // Check if running in browser (web editor) or Electron (fallback)
      if (typeof window !== 'undefined' && window.pdfjsLib && window.PDFLib) {
        // Web editor mode - interactive
        
        // Show edit-pdf-container div BEFORE initialization
        const editorContainer = document.getElementById('edit-pdf-container');
        if (editorContainer) {
          editorContainer.classList.remove('hidden');
        }
        
        const webEditor = new EditPDFWebEditor(files[0].buffer);
        await webEditor.initialize();
        onProgress(50);

        // Create a promise that resolves when user saves
        return new Promise((resolve, reject) => {
          // Store callback for save button
          window.editPDFSave = async (editedObjects) => {
            try {
              const editor = new EditPDFEditor(files[0].buffer);
              await editor.initialize();

              // Apply canvas-based edits to PDF
              editedObjects.forEach(obj => {
                if (obj.page !== undefined) {
                  const pageIdx = obj.page - 1;

                  switch (obj.type) {
                    case 'text':
                      editor.addText(pageIdx, obj.x, obj.y, obj.text, obj.size, obj.color);
                      break;
                    case 'rectangle':
                      editor.drawRectangle(pageIdx, obj.x, obj.y, obj.width, obj.height, obj.color, obj.strokeWidth);
                      break;
                    case 'circle':
                      editor.drawCircle(pageIdx, obj.x, obj.y, obj.radius, obj.color, obj.strokeWidth);
                      break;
                    case 'line':
                      editor.drawLine(pageIdx, obj.x1, obj.y1, obj.x2, obj.y2, obj.color, obj.strokeWidth);
                      break;
                    case 'arrow':
                      editor.drawArrow(pageIdx, obj.x1, obj.y1, obj.x2, obj.y2, obj.color, obj.strokeWidth);
                      break;
                    case 'highlight':
                      editor.addHighlight(pageIdx, obj.x, obj.y, obj.width, obj.height, obj.color, obj.opacity);
                      break;
                    case 'underline':
                      editor.addUnderline(pageIdx, obj.x, obj.y, obj.width, obj.color, obj.strokeWidth);
                      break;
                    case 'strikethrough':
                      editor.addStrikethrough(pageIdx, obj.x, obj.y, obj.width, obj.color, obj.strokeWidth);
                      break;
                  }
                }
              });

              const bytes = await editor.savePDF();
              onProgress(100);

              resolve({ bytes, name: 'Edited_Document.pdf' });

              // Clean up
              delete window.editPDFSave;

              // Hide editor
              const editorContainer = document.getElementById('edit-pdf-container');
              if (editorContainer) {
                editorContainer.classList.add('hidden');
              }
            } catch (error) {
              reject(error);
            }
          };

          // Set timeout for editor - user has 1 hour to save
          const timeout = setTimeout(() => {
            reject(new Error('Editor session timed out'));
            delete window.editPDFSave;
          }, 3600000);
        });
      } else {
        // Fallback: non-interactive mode
        const editor = new EditPDFEditor(files[0].buffer);
        await editor.initialize();
        onProgress(30);

        // Return the PDF without modifications for now
        // (In production, would apply batch edits from options)
        const bytes = await editor.savePDF();
        onProgress(100);

        return { bytes, name: 'Edited_Document.pdf' };
      }
    } catch (error) {
      throw new Error(`Edit PDF failed: ${error.message}`);
    }
  }
};
