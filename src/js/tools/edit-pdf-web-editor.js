/**
 * Edit PDF Interactive Web Editor
 * Provides canvas-based interactive editing for PDFs
 */

class EditPDFWebEditor {
  constructor(pdfBuffer) {
    this.pdfBuffer = pdfBuffer;
    this.editor = null;
    this.canvas = null;
    this.ctx = null;
    this.pdfViewer = null;
    this.currentPageNum = 1;
    this.scale = 1.5;
    this.selectedTool = 'pointer';
    this.selectedColor = '#000000';
    this.selectedSize = 12;
    this.isDrawing = false;
    this.startX = 0;
    this.startY = 0;
    this.objects = [];
    this.selectedObject = null;
    this.initializing = false;
  }

  async initialize() {
    try {
      this.initializing = true;

      // Create container
      const container = document.getElementById('edit-pdf-container');
      if (!container) {
        throw new Error('Edit PDF container not found in DOM');
      }

      this.createEditorHTML();

      // Initialize PDF.js viewer
      await this.initializePDFViewer();

      // Setup canvas for drawing
      this.setupCanvas();

      // Setup event listeners
      this.setupEventListeners();

      // Setup toolbar
      this.setupToolbar();
      
      // Setup save button
      this.setupSaveButton();

      this.initializing = false;
      return true;
    } catch (error) {
      this.initializing = false;
      throw error;
    }
  }

  createEditorHTML() {
    const container = document.getElementById('edit-pdf-container');
    if (!container) return;

    // Clear existing content
    container.innerHTML = `
      <div class="edit-pdf-editor">
        <!-- Toolbar -->
        <div class="edit-toolbar" id="edit-toolbar">
          <div class="tool-group">
            <button class="tool-btn active" data-tool="pointer" title="Pointer">🔍</button>
            <button class="tool-btn" data-tool="text" title="Add Text">📝</button>
            <button class="tool-btn" data-tool="highlight" title="Highlight">🔆</button>
            <button class="tool-btn" data-tool="underline" title="Underline">_</button>
            <button class="tool-btn" data-tool="strikethrough" title="Strikethrough">~~</button>
          </div>

          <div class="tool-group">
            <button class="tool-btn" data-tool="rectangle" title="Rectangle">▭</button>
            <button class="tool-btn" data-tool="circle" title="Circle">●</button>
            <button class="tool-btn" data-tool="line" title="Line">∼</button>
            <button class="tool-btn" data-tool="arrow" title="Arrow">→</button>
          </div>

          <div class="tool-group">
            <input type="color" id="color-picker" value="#000000" title="Color" />
            <input type="number" id="size-picker" value="12" min="1" max="100" style="width: 50px;" title="Size/Width" />
          </div>

          <div class="tool-group">
            <button class="tool-btn" id="undo-btn" title="Undo">↶</button>
            <button class="tool-btn" id="redo-btn" title="Redo">↷</button>
            <button class="tool-btn" id="clear-btn" title="Clear All">🗑️</button>
          </div>

          <div class="tool-group">
            <span id="page-info" style="padding: 0 10px; font-size: 12px;">Page <span id="current-page">1</span> of <span id="total-pages">0</span></span>
            <button class="tool-btn" id="prev-page-btn" title="Previous Page">◀</button>
            <button class="tool-btn" id="next-page-btn" title="Next Page">▶</button>
          </div>
        </div>

        <!-- Viewer Container -->
        <div class="edit-viewer-container" id="edit-viewer-container">
          <div id="pdf-container" style="position: relative; display: inline-block; margin: 0 auto;">
            <canvas id="pdf-canvas" style="border: 1px solid #ccc; display: block;"></canvas>
            <canvas id="draw-canvas" style="position: absolute; top: 0; left: 0; cursor: crosshair;"></canvas>
          </div>
        </div>

        <!-- Status Bar -->
        <div class="edit-status-bar" id="edit-status-bar">
          <span id="status-message" style="font-size: 12px; color: #666;">Ready</span>
        </div>
      </div>

      <style>
        .edit-pdf-editor {
          display: flex;
          flex-direction: column;
          height: 600px;
          border: 1px solid #ddd;
          border-radius: 8px;
          overflow: hidden;
          background: #f9f9f9;
        }

        .edit-toolbar {
          display: flex;
          gap: 10px;
          padding: 10px;
          background: white;
          border-bottom: 1px solid #ddd;
          flex-wrap: wrap;
          align-items: center;
          overflow-y: auto;
        }

        .tool-group {
          display: flex;
          gap: 5px;
          align-items: center;
          padding: 0 10px;
          border-right: 1px solid #eee;
        }

        .tool-group:last-child {
          border-right: none;
        }

        .tool-btn {
          padding: 6px 12px;
          border: 1px solid #ccc;
          border-radius: 4px;
          background: white;
          cursor: pointer;
          font-size: 14px;
          transition: all 0.2s;
        }

        .tool-btn:hover {
          background: #f0f0f0;
          border-color: #999;
        }

        .tool-btn.active {
          background: #E5322D;
          color: white;
          border-color: #E5322D;
        }

        #color-picker {
          width: 40px;
          height: 36px;
          border: 1px solid #ccc;
          border-radius: 4px;
          cursor: pointer;
        }

        #size-picker {
          padding: 6px;
          border: 1px solid #ccc;
          border-radius: 4px;
        }

        .edit-viewer-container {
          flex: 1;
          overflow: auto;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #eee;
          padding: 20px;
        }

        #pdf-container {
          position: relative;
        }

        #pdf-canvas {
          background: white;
          box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }

        #draw-canvas {
          cursor: crosshair;
        }

        .edit-status-bar {
          padding: 8px 10px;
          background: white;
          border-top: 1px solid #ddd;
          font-size: 12px;
          color: #666;
        }
      </style>
    `;
  }

  async initializePDFViewer() {
    // Load PDF document
    const pdf = await pdfjsLib.getDocument({ data: this.pdfBuffer }).promise;

    this.pdfDoc = pdf;
    document.getElementById('total-pages').textContent = pdf.numPages;

    // Render first page
    await this.renderPage(1);
  }

  async renderPage(pageNum) {
    if (pageNum < 1 || pageNum > this.pdfDoc.numPages) return false;

    this.currentPageNum = pageNum;
    document.getElementById('current-page').textContent = pageNum;

    const canvas = document.getElementById('pdf-canvas');
    const ctx = canvas.getContext('2d');

    const page = await this.pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: this.scale });

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    const renderContext = {
      canvasContext: ctx,
      viewport: viewport
    };

    await page.render(renderContext).promise;

    // Setup draw canvas with same dimensions
    const drawCanvas = document.getElementById('draw-canvas');
    drawCanvas.width = canvas.width;
    drawCanvas.height = canvas.height;

    // Redraw objects for this page
    this.redrawObjects();

    return true;
  }

  setupCanvas() {
    this.canvas = document.getElementById('draw-canvas');
    if (!this.canvas) {
      throw new Error('Draw canvas element not found');
    }
    this.ctx = this.canvas.getContext('2d');
    if (!this.ctx) {
      throw new Error('Failed to get 2D context from canvas');
    }
  }

  setupEventListeners() {
    // Tool buttons
    document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedTool = btn.dataset.tool;
        this.updateCursor();
      });
    });

    // Color and size pickers
    document.getElementById('color-picker').addEventListener('change', (e) => {
      this.selectedColor = e.target.value;
    });

    document.getElementById('size-picker').addEventListener('change', (e) => {
      this.selectedSize = parseInt(e.target.value) || 12;
    });

    // Undo/Redo
    document.getElementById('undo-btn').addEventListener('click', () => this.undo());
    document.getElementById('redo-btn').addEventListener('click', () => this.redo());
    document.getElementById('clear-btn').addEventListener('click', () => this.clearPage());

    // Page navigation
    document.getElementById('prev-page-btn').addEventListener('click', () => this.prevPage());
    document.getElementById('next-page-btn').addEventListener('click', () => this.nextPage());

    // Canvas events
    this.canvas.addEventListener('mousedown', (e) => this.onCanvasMouseDown(e));
    this.canvas.addEventListener('mousemove', (e) => this.onCanvasMouseMove(e));
    this.canvas.addEventListener('mouseup', (e) => this.onCanvasMouseUp(e));
    this.canvas.addEventListener('mouseleave', (e) => this.onCanvasMouseLeave(e));
  }

  setupToolbar() {
    // Show draw canvas when needed
    const drawCanvas = document.getElementById('draw-canvas');
    const tools = ['text', 'highlight', 'underline', 'strikethrough', 'rectangle', 'circle', 'line', 'arrow'];

    document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (tools.includes(this.selectedTool)) {
          drawCanvas.style.display = 'block';
        } else {
          drawCanvas.style.display = 'none';
        }
      });
    });
  }

  updateCursor() {
    if (['rectangle', 'circle', 'line', 'arrow'].includes(this.selectedTool)) {
      this.canvas.style.cursor = 'crosshair';
    } else {
      this.canvas.style.cursor = 'pointer';
    }
  }

  onCanvasMouseDown(e) {
    if (this.selectedTool === 'pointer') return;

    const rect = this.canvas.getBoundingClientRect();
    this.startX = (e.clientX - rect.left) / this.scale;
    this.startY = (e.clientY - rect.top) / this.scale;
    this.isDrawing = true;

    if (this.selectedTool === 'text') {
      const text = prompt('Enter text:');
      if (text) {
        this.objects.push({
          type: 'text',
          x: this.startX,
          y: this.startY,
          text,
          size: this.selectedSize,
          color: this.selectedColor,
          page: this.currentPageNum
        });
        this.redrawObjects();
      }
      this.isDrawing = false;
    }
  }

  onCanvasMouseMove(e) {
    if (!this.isDrawing || this.selectedTool === 'pointer' || this.selectedTool === 'text') return;

    const rect = this.canvas.getBoundingClientRect();
    const currentX = (e.clientX - rect.left) / this.scale;
    const currentY = (e.clientY - rect.top) / this.scale;

    // Clear and redraw
    this.redrawObjects();

    // Draw preview
    this.ctx.strokeStyle = this.selectedColor;
    this.ctx.fillStyle = this.selectedColor;
    this.ctx.lineWidth = this.selectedSize;

    switch (this.selectedTool) {
      case 'rectangle':
        const width = currentX - this.startX;
        const height = currentY - this.startY;
        this.ctx.strokeRect(this.startX, this.startY, width, height);
        break;

      case 'circle':
        const radius = Math.sqrt((currentX - this.startX) ** 2 + (currentY - this.startY) ** 2);
        this.ctx.beginPath();
        this.ctx.arc(this.startX, this.startY, radius, 0, 2 * Math.PI);
        this.ctx.stroke();
        break;

      case 'line':
      case 'arrow':
        this.ctx.beginPath();
        this.ctx.moveTo(this.startX, this.startY);
        this.ctx.lineTo(currentX, currentY);
        this.ctx.stroke();

        if (this.selectedTool === 'arrow') {
          this.drawArrowhead(this.startX, this.startY, currentX, currentY);
        }
        break;

      case 'highlight':
        this.ctx.globalAlpha = 0.3;
        this.ctx.fillStyle = '#FFFF00';
        const hWidth = currentX - this.startX;
        const hHeight = currentY - this.startY;
        this.ctx.fillRect(this.startX, this.startY, hWidth, hHeight);
        this.ctx.globalAlpha = 1;
        break;

      case 'underline':
      case 'strikethrough':
        this.ctx.beginPath();
        this.ctx.moveTo(this.startX, this.startY);
        this.ctx.lineTo(currentX, this.startY);
        this.ctx.stroke();
        break;
    }
  }

  onCanvasMouseUp(e) {
    if (!this.isDrawing || this.selectedTool === 'pointer' || this.selectedTool === 'text') return;

    const rect = this.canvas.getBoundingClientRect();
    const endX = (e.clientX - rect.left) / this.scale;
    const endY = (e.clientY - rect.top) / this.scale;

    // Add object
    switch (this.selectedTool) {
      case 'rectangle':
        this.objects.push({
          type: 'rectangle',
          x: this.startX,
          y: this.startY,
          width: endX - this.startX,
          height: endY - this.startY,
          color: this.selectedColor,
          strokeWidth: this.selectedSize,
          page: this.currentPageNum
        });
        break;

      case 'circle':
        const radius = Math.sqrt((endX - this.startX) ** 2 + (endY - this.startY) ** 2);
        this.objects.push({
          type: 'circle',
          x: this.startX,
          y: this.startY,
          radius,
          color: this.selectedColor,
          strokeWidth: this.selectedSize,
          page: this.currentPageNum
        });
        break;

      case 'line':
        this.objects.push({
          type: 'line',
          x1: this.startX,
          y1: this.startY,
          x2: endX,
          y2: endY,
          color: this.selectedColor,
          strokeWidth: this.selectedSize,
          page: this.currentPageNum
        });
        break;

      case 'arrow':
        this.objects.push({
          type: 'arrow',
          x1: this.startX,
          y1: this.startY,
          x2: endX,
          y2: endY,
          color: this.selectedColor,
          strokeWidth: this.selectedSize,
          page: this.currentPageNum
        });
        break;

      case 'highlight':
        this.objects.push({
          type: 'highlight',
          x: this.startX,
          y: this.startY,
          width: endX - this.startX,
          height: endY - this.startY,
          color: '#FFFF00',
          opacity: 0.3,
          page: this.currentPageNum
        });
        break;

      case 'underline':
        this.objects.push({
          type: 'underline',
          x: this.startX,
          y: this.startY,
          width: endX - this.startX,
          color: this.selectedColor,
          strokeWidth: this.selectedSize,
          page: this.currentPageNum
        });
        break;

      case 'strikethrough':
        this.objects.push({
          type: 'strikethrough',
          x: this.startX,
          y: this.startY,
          width: endX - this.startX,
          color: this.selectedColor,
          strokeWidth: this.selectedSize,
          page: this.currentPageNum
        });
        break;
    }

    this.isDrawing = false;
    this.redrawObjects();
  }

  onCanvasMouseLeave(e) {
    if (this.isDrawing) {
      this.isDrawing = false;
      this.redrawObjects();
    }
  }

  drawArrowhead(fromX, fromY, toX, toY) {
    const headlen = 15;
    const angle = Math.atan2(toY - fromY, toX - fromX);

    this.ctx.beginPath();
    this.ctx.moveTo(toX, toY);
    this.ctx.lineTo(toX - headlen * Math.cos(angle - Math.PI / 6), toY - headlen * Math.sin(angle - Math.PI / 6));
    this.ctx.moveTo(toX, toY);
    this.ctx.lineTo(toX - headlen * Math.cos(angle + Math.PI / 6), toY - headlen * Math.sin(angle + Math.PI / 6));
    this.ctx.stroke();
  }

  redrawObjects() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    const pageObjects = this.objects.filter(obj => obj.page === this.currentPageNum);

    pageObjects.forEach(obj => {
      this.ctx.strokeStyle = obj.color || '#000000';
      this.ctx.fillStyle = obj.color || '#000000';
      this.ctx.lineWidth = obj.strokeWidth || this.selectedSize;

      switch (obj.type) {
        case 'rectangle':
          this.ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);
          break;

        case 'circle':
          this.ctx.beginPath();
          this.ctx.arc(obj.x, obj.y, obj.radius, 0, 2 * Math.PI);
          this.ctx.stroke();
          break;

        case 'line':
          this.ctx.beginPath();
          this.ctx.moveTo(obj.x1, obj.y1);
          this.ctx.lineTo(obj.x2, obj.y2);
          this.ctx.stroke();
          break;

        case 'arrow':
          this.ctx.beginPath();
          this.ctx.moveTo(obj.x1, obj.y1);
          this.ctx.lineTo(obj.x2, obj.y2);
          this.ctx.stroke();
          this.drawArrowhead(obj.x1, obj.y1, obj.x2, obj.y2);
          break;

        case 'text':
          this.ctx.font = `${obj.size}px Arial`;
          this.ctx.fillText(obj.text, obj.x, obj.y);
          break;

        case 'highlight':
          this.ctx.globalAlpha = obj.opacity || 0.3;
          this.ctx.fillStyle = obj.color || '#FFFF00';
          this.ctx.fillRect(obj.x, obj.y, obj.width, obj.height);
          this.ctx.globalAlpha = 1;
          break;

        case 'underline':
          this.ctx.beginPath();
          this.ctx.moveTo(obj.x, obj.y);
          this.ctx.lineTo(obj.x + obj.width, obj.y);
          this.ctx.stroke();
          break;

        case 'strikethrough':
          this.ctx.beginPath();
          this.ctx.moveTo(obj.x, obj.y - 5);
          this.ctx.lineTo(obj.x + obj.width, obj.y - 5);
          this.ctx.stroke();
          break;
      }
    });
  }

  undo() {
    if (this.objects.length === 0) return;
    this.objects.pop();
    this.redrawObjects();
  }

  redo() {
    // Implement if needed
  }

  clearPage() {
    if (confirm('Clear all edits on this page?')) {
      this.objects = this.objects.filter(obj => obj.page !== this.currentPageNum);
      this.redrawObjects();
    }
  }

  async prevPage() {
    if (this.currentPageNum > 1) {
      await this.renderPage(this.currentPageNum - 1);
    }
  }

  async nextPage() {
    if (this.currentPageNum < this.pdfDoc.numPages) {
      await this.renderPage(this.currentPageNum + 1);
    }
  }

  async getEditedPDF() {
    // Convert canvas edits to PDF edits via the editor module
    return this.objects;
  }

  setupSaveButton() {
    // Create save button in toolbar if not exists
    const toolbar = document.getElementById('edit-toolbar');
    if (!toolbar || document.getElementById('save-btn')) return;

    const toolGroup = document.createElement('div');
    toolGroup.className = 'tool-group' ;
    toolGroup.innerHTML = `
      <button class="tool-btn" id="save-btn" title="Save & Download" style="background: #4CAF50; color: white; font-weight: bold;">💾 Save PDF</button>
    `;
    toolbar.appendChild(toolGroup);

    document.getElementById('save-btn')?.addEventListener('click', async () => {
      this.updateStatusMessage('Saving PDF...');
      try {
        await this.savePDFWithEdits();
        this.updateStatusMessage('PDF saved successfully!');
      } catch (error) {
        this.updateStatusMessage(`Error: ${error.message}`);
      }
    });
  }

  updateStatusMessage(message) {
    const statusEl = document.getElementById('status-message');
    if (statusEl) {
      statusEl.textContent = message;
      if (message.includes('successfully')) {
        statusEl.style.color = '#4CAF50';
      } else if (message.includes('Error')) {
        statusEl.style.color = '#f44336';
      } else {
        statusEl.style.color = '#666';
      }
    }
  }

  async savePDFWithEdits() {
    if (!this.objects || this.objects.length === 0) {
      alert('No edits made. Please add some edits before saving.');
      return;
    }

    // Trigger download via parent tool
    if (window.editPDFSave) {
      window.editPDFSave(this.objects);
    }
  }
}

export { EditPDFWebEditor };
