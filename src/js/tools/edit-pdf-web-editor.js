export class EditPDFWebEditor {
  constructor(pdfBuffer) {
    this.pdfBuffer = pdfBuffer;
    this.canvas = null;
    this.ctx = null;
    this.pdfDoc = null;
    this.currentPageNum = 1;
    this.scale = 1.5;
    this.selectedTool = 'pointer';
    this.selectedColor = '#000000';
    this.selectedSize = 12;
    this.isDrawing = false;
    this.startX = 0;
    this.startY = 0;
    this.objects = [];
    
    // Promise buat nunggu user klik Save
    this.savePromise = new Promise((resolve) => {
      this.resolveSave = resolve;
    });
  }

  async initialize() {
    this.createEditorHTML();
    await this.initializePDFViewer();
    this.setupCanvas();
    this.setupEventListeners();
    this.setupToolbar();
    return true;
  }

  waitForSave() {
    return this.savePromise;
  }

  createEditorHTML() {
    // FIX BUG 3: Inject ke ws-options, bukan direct-editor
    const container = document.getElementById('ws-options');
    if (!container) return;
    container.innerHTML = ''; // Bersihkan opsi sebelumnya

    container.innerHTML = `
      <div class="edit-pdf-editor" style="margin-top: 10px;">
        <div class="edit-toolbar" id="edit-toolbar" style="display: flex; gap: 10px; padding: 10px; background: #1e293b; border-radius: 8px; flex-wrap: wrap; align-items: center;">
          <div class="tool-group" style="display: flex; gap: 5px; border-right: 1px solid #334155; padding-right: 10px;">
            <button class="tool-btn active" data-tool="pointer" title="Pointer">🔍</button>
            <button class="tool-btn" data-tool="text" title="Add Text">📝</button>
            <button class="tool-btn" data-tool="highlight" title="Highlight">🔆</button>
            <button class="tool-btn" data-tool="underline" title="Underline">_</button>
            <button class="tool-btn" data-tool="strikethrough" title="Strikethrough">~~</button>
          </div>
          <div class="tool-group" style="display: flex; gap: 5px; border-right: 1px solid #334155; padding-right: 10px;">
            <button class="tool-btn" data-tool="rectangle" title="Rectangle">▭</button>
            <button class="tool-btn" data-tool="circle" title="Circle">●</button>
            <button class="tool-btn" data-tool="line" title="Line">∼</button>
            <button class="tool-btn" data-tool="arrow" title="Arrow">→</button>
          </div>
          <div class="tool-group" style="display: flex; gap: 5px; align-items: center; border-right: 1px solid #334155; padding-right: 10px;">
            <input type="color" id="color-picker" value="#000000" title="Color" style="width: 30px; height: 30px; border: none; cursor: pointer;" />
            <input type="number" id="size-picker" value="12" min="1" max="100" style="width: 50px; padding: 4px; border-radius: 4px;" title="Size" />
          </div>
          <div class="tool-group" style="display: flex; gap: 5px; border-right: 1px solid #334155; padding-right: 10px;">
            <button class="tool-btn" id="undo-btn" title="Undo">↶</button>
            <button class="tool-btn" id="clear-btn" title="Clear">🗑️</button>
          </div>
          <div class="tool-group" style="display: flex; gap: 5px; align-items: center; margin-left: auto;">
             <span id="page-info" style="font-size: 12px; color: #cbd5e1; margin-right: 10px;">Page <span id="current-page">1</span> / <span id="total-pages">0</span></span>
             <button class="tool-btn" id="prev-page-btn">◀</button>
             <button class="tool-btn" id="next-page-btn">▶</button>
          </div>
          <div class="tool-group" style="margin-left: 10px;">
            <button class="tool-btn" id="save-edits-btn" style="background: #E5322D; color: white; font-weight: bold; border: none; padding: 8px 16px;">Save & Finish</button>
          </div>
        </div>

        <div class="edit-viewer-container" style="overflow: auto; max-height: 500px; display: flex; justify-content: center; background: #0f172a; padding: 20px; border-radius: 0 0 8px 8px;">
          <div id="pdf-container" style="position: relative; display: inline-block;">
            <canvas id="pdf-canvas" style="border: 1px solid #334155; display: block;"></canvas>
            <canvas id="draw-canvas" style="position: absolute; top: 0; left: 0; cursor: crosshair; display: block;"></canvas>
          </div>
        </div>
      </div>
      <style>
        .tool-btn { padding: 6px 10px; border: 1px solid #475569; border-radius: 4px; background: #1e293b; color: white; cursor: pointer; }
        .tool-btn:hover { background: #334155; }
        .tool-btn.active { background: #E5322D; border-color: #E5322D; }
      </style>
    `;
  }

  async initializePDFViewer() {
    const pdf = await pdfjsLib.getDocument({ data: this.pdfBuffer }).promise;
    this.pdfDoc = pdf;
    document.getElementById('total-pages').textContent = pdf.numPages;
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

    await page.render({ canvasContext: ctx, viewport: viewport }).promise;

    const drawCanvas = document.getElementById('draw-canvas');
    drawCanvas.width = canvas.width;
    drawCanvas.height = canvas.height;

    this.redrawObjects();
    return true;
  }

  setupCanvas() {
    this.canvas = document.getElementById('draw-canvas');
    this.ctx = this.canvas.getContext('2d');
  }

  setupEventListeners() {
    document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedTool = btn.dataset.tool;
      });
    });

    document.getElementById('color-picker').addEventListener('change', (e) => this.selectedColor = e.target.value);
    document.getElementById('size-picker').addEventListener('change', (e) => this.selectedSize = parseInt(e.target.value) || 12);
    
    document.getElementById('undo-btn').addEventListener('click', () => this.undo());
    document.getElementById('clear-btn').addEventListener('click', () => this.clearPage());
    
    document.getElementById('prev-page-btn').addEventListener('click', () => this.prevPage());
    document.getElementById('next-page-btn').addEventListener('click', () => this.nextPage());

    // TOMBOL SAVE UNTUK MEMBERHENTIKAN LOADING DI main.js
    document.getElementById('save-edits-btn').addEventListener('click', () => {
      this.resolveSave(this.objects);
    });

    this.canvas.addEventListener('mousedown', (e) => this.onCanvasMouseDown(e));
    this.canvas.addEventListener('mousemove', (e) => this.onCanvasMouseMove(e));
    this.canvas.addEventListener('mouseup', (e) => this.onCanvasMouseUp(e));
    this.canvas.addEventListener('mouseleave', (e) => this.isDrawing = false);
  }

  setupToolbar() {
    // Sudah digabung ke setupEventListeners
  }

  onCanvasMouseDown(e) {
    if (this.selectedTool === 'pointer') return;

    const rect = this.canvas.getBoundingClientRect();
    // Simpan dalam satuan PDF (titik)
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
          text: text,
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

    this.redrawObjects();

    this.ctx.strokeStyle = this.selectedColor;
    this.ctx.fillStyle = this.selectedColor;
    this.ctx.lineWidth = this.selectedSize * this.scale; // PERBAIKAN SCALE

    switch (this.selectedTool) {
      case 'rectangle':
        this.ctx.strokeRect(this.startX * this.scale, this.startY * this.scale, (currentX - this.startX) * this.scale, (currentY - this.startY) * this.scale);
        break;
      case 'circle':
        const radius = Math.sqrt((currentX - this.startX) ** 2 + (currentY - this.startY) ** 2);
        this.ctx.beginPath();
        this.ctx.arc(this.startX * this.scale, this.startY * this.scale, radius * this.scale, 0, 2 * Math.PI);
        this.ctx.stroke();
        break;
      case 'line':
      case 'arrow':
        this.ctx.beginPath();
        this.ctx.moveTo(this.startX * this.scale, this.startY * this.scale);
        this.ctx.lineTo(currentX * this.scale, currentY * this.scale);
        this.ctx.stroke();
        if (this.selectedTool === 'arrow') this.drawArrowhead(this.startX * this.scale, this.startY * this.scale, currentX * this.scale, currentY * this.scale);
        break;
      case 'highlight':
        this.ctx.globalAlpha = 0.3;
        this.ctx.fillStyle = '#FFFF00';
        this.ctx.fillRect(this.startX * this.scale, this.startY * this.scale, (currentX - this.startX) * this.scale, (currentY - this.startY) * this.scale);
        this.ctx.globalAlpha = 1;
        break;
      case 'underline':
      case 'strikethrough':
        this.ctx.beginPath();
        this.ctx.moveTo(this.startX * this.scale, this.startY * this.scale);
        this.ctx.lineTo(currentX * this.scale, this.startY * this.scale);
        this.ctx.stroke();
        break;
    }
  }

  onCanvasMouseUp(e) {
    if (!this.isDrawing || this.selectedTool === 'pointer' || this.selectedTool === 'text') return;

    const rect = this.canvas.getBoundingClientRect();
    const endX = (e.clientX - rect.left) / this.scale;
    const endY = (e.clientY - rect.top) / this.scale;

    const baseObj = { color: this.selectedColor, strokeWidth: this.selectedSize, page: this.currentPageNum };

    switch (this.selectedTool) {
      case 'rectangle':
        this.objects.push({ ...baseObj, type: 'rectangle', x: this.startX, y: this.startY, width: endX - this.startX, height: endY - this.startY });
        break;
      case 'circle':
        const radius = Math.sqrt((endX - this.startX) ** 2 + (endY - this.startY) ** 2);
        this.objects.push({ ...baseObj, type: 'circle', x: this.startX, y: this.startY, radius: radius });
        break;
      case 'line':
      case 'arrow':
        this.objects.push({ ...baseObj, type: this.selectedTool, x1: this.startX, y1: this.startY, x2: endX, y2: endY });
        break;
      case 'highlight':
        this.objects.push({ type: 'highlight', x: this.startX, y: this.startY, width: endX - this.startX, height: endY - this.startY, color: '#FFFF00', opacity: 0.3, page: this.currentPageNum });
        break;
      case 'underline':
      case 'strikethrough':
        this.objects.push({ ...baseObj, type: this.selectedTool, x: this.startX, y: this.startY, width: endX - this.startX });
        break;
    }

    this.isDrawing = false;
    this.redrawObjects();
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
      this.ctx.lineWidth = (obj.strokeWidth || this.selectedSize) * this.scale; // PERBAIKAN SCALE

      switch (obj.type) {
        case 'rectangle':
          this.ctx.strokeRect(obj.x * this.scale, obj.y * this.scale, obj.width * this.scale, obj.height * this.scale);
          break;
        case 'circle':
          this.ctx.beginPath();
          this.ctx.arc(obj.x * this.scale, obj.y * this.scale, obj.radius * this.scale, 0, 2 * Math.PI);
          this.ctx.stroke();
          break;
        case 'line':
        case 'arrow':
          this.ctx.beginPath();
          this.ctx.moveTo(obj.x1 * this.scale, obj.y1 * this.scale);
          this.ctx.lineTo(obj.x2 * this.scale, obj.y2 * this.scale);
          this.ctx.stroke();
          if (obj.type === 'arrow') this.drawArrowhead(obj.x1 * this.scale, obj.y1 * this.scale, obj.x2 * this.scale, obj.y2 * this.scale);
          break;
        case 'text':
          this.ctx.font = `${obj.size * this.scale}px Arial`; // PERBAIKAN SCALE
          this.ctx.fillText(obj.text, obj.x * this.scale, obj.y * this.scale);
          break;
        case 'highlight':
          this.ctx.globalAlpha = obj.opacity || 0.3;
          this.ctx.fillStyle = obj.color || '#FFFF00';
          this.ctx.fillRect(obj.x * this.scale, obj.y * this.scale, obj.width * this.scale, obj.height * this.scale);
          this.ctx.globalAlpha = 1;
          break;
        case 'underline':
          this.ctx.beginPath();
          this.ctx.moveTo(obj.x * this.scale, obj.y * this.scale);
          this.ctx.lineTo((obj.x + obj.width) * this.scale, obj.y * this.scale);
          this.ctx.stroke();
          break;
        case 'strikethrough':
          this.ctx.beginPath();
          this.ctx.moveTo(obj.x * this.scale, (obj.y - 6) * this.scale);
          this.ctx.lineTo((obj.x + obj.width) * this.scale, (obj.y - 6) * this.scale);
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

  clearPage() {
    if (confirm('Clear all edits on this page?')) {
      this.objects = this.objects.filter(obj => obj.page !== this.currentPageNum);
      this.redrawObjects();
    }
  }

  async prevPage() {
    if (this.currentPageNum > 1) await this.renderPage(this.currentPageNum - 1);
  }

  async nextPage() {
    if (this.currentPageNum < this.pdfDoc.numPages) await this.renderPage(this.currentPageNum + 1);
  }
}
