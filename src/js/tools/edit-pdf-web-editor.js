export class EditPDFWebEditor {
  constructor(pdfBuffer) {
    this.pdfBuffer = pdfBuffer;
    this.currentPageNum = 1;
    this.scale = 1.2;
    this.objects = []; // Menyimpan semua teks/gambar yang ditambahkan
    this.savePromise = new Promise((resolve) => { this.resolveSave = resolve; });
  }

  async initialize() {
    this.createEditorHTML();
    const pdf = await pdfjsLib.getDocument({ data: this.pdfBuffer }).promise;
    this.pdfDoc = pdf;
    
    // Render halaman pertama
    await this.renderPage(1);
    await this.renderThumbnails();
    this.setupEventListeners();
  }

  waitForSave() { return this.savePromise; }

  createEditorHTML() {
    const container = document.getElementById('ws-options');
    
    // Layout Grid 3 Kolom (Kiri, Tengah, Kanan)
    container.innerHTML = `
      <div class="flex h-[700px] bg-[#f3f4f6] text-sm border border-gray-300 rounded-xl overflow-hidden">
        
        <!-- PANEL KIRI (Thumbnails) -->
        <div class="w-48 bg-white border-r border-gray-200 flex flex-col overflow-y-auto p-3 space-y-3 shadow-sm z-10">
          <h3 class="font-bold text-gray-700 text-xs uppercase">Halaman</h3>
          <div id="thumbnail-container" class="space-y-3"></div>
        </div>

        <!-- PANEL TENGAH (Canvas & Toolbar) -->
        <div class="flex-1 flex flex-col relative bg-gray-100 overflow-hidden">
          <!-- Toolbar Atas -->
          <div class="h-12 bg-white border-b border-gray-200 flex items-center justify-between px-4 z-10 shadow-sm">
            <div class="flex space-x-1 items-center">
              <button id="tool-select" class="px-3 py-1.5 rounded text-brand-red bg-red-50 font-bold border border-red-200">Pointer</button>
              <button id="tool-text" class="px-3 py-1.5 rounded text-gray-600 hover:bg-gray-100 font-bold transition">Tambah Teks</button>
              <div class="w-px h-6 bg-gray-300 mx-2"></div>
              <button class="p-2 text-gray-500 hover:text-gray-800" title="Undo" id="undo-btn">↶</button>
              <button class="p-2 text-gray-500 hover:text-gray-800" title="Redo" id="redo-btn">↷</button>
            </div>
            <div class="flex items-center space-x-3">
              <span class="text-xs font-bold text-gray-500" id="page-info">1 / ${this.pdfDoc?.numPages || 1}</span>
              <button class="px-4 py-1.5 bg-brand-red text-white rounded font-bold hover:bg-red-700 transition" id="save-edits-btn">Save changes</button>
            </div>
          </div>

          <!-- Area Canvas PDF -->
          <div class="flex-1 overflow-auto flex justify-center p-8 relative" id="canvas-wrapper">
             <div id="pdf-container" class="relative shadow-lg bg-white h-fit">
                <canvas id="pdf-canvas"></canvas>
                <!-- Layer interaktif untuk drag & drop / overlay -->
                <div id="overlay-layer" class="absolute top-0 left-0 w-full h-full z-10"></div>
             </div>
          </div>
        </div>

        <!-- PANEL KANAN (Properties) -->
        <div class="w-64 bg-white border-l border-gray-200 p-4 shadow-sm z-10 flex flex-col space-y-6">
          <div>
            <h3 class="font-bold text-gray-800 mb-3">Text Styles</h3>
            <div class="flex space-x-2 mb-3">
              <select id="font-size" class="w-full border border-gray-300 rounded px-2 py-1 text-xs">
                <option value="12">12 pt</option>
                <option value="16">16 pt</option>
                <option value="20">20 pt</option>
                <option value="24">24 pt</option>
                <option value="32">32 pt</option>
              </select>
            </div>
            <div class="flex space-x-2 mb-4">
              <input type="color" id="text-color" value="#000000" class="w-8 h-8 rounded cursor-pointer border border-gray-300" title="Text Color" />
              <span class="text-xs text-gray-500 py-2">Warna Teks</span>
            </div>
          </div>
          
          <div class="p-3 bg-blue-50 border border-blue-100 rounded-lg">
            <p class="text-xs text-blue-800 leading-relaxed">
              <strong>Info:</strong> Pilih alat <b>"Tambah Teks"</b>, lalu klik di area PDF untuk mulai mengetik.
            </p>
          </div>
        </div>
      </div>
      <style>
        /* Styling agar input teks di dalam PDF terlihat natural */
        .editable-text {
          position: absolute;
          min-width: 50px;
          padding: 2px 4px;
          border: 1px dashed transparent;
          outline: none;
          cursor: move;
          white-space: pre-wrap;
          word-break: break-word;
        }
        .editable-text:hover { border-color: #3b82f6; background: rgba(59,130,246,0.05); }
        .editable-text:focus { border-color: #3b82f6; background: rgba(59,130,246,0.1); }
      </style>
    `;
  }

  async renderPage(pageNum) {
    this.currentPageNum = pageNum;
    document.getElementById('page-info').textContent = `${pageNum} / ${this.pdfDoc.numPages}`;

    const canvas = document.getElementById('pdf-canvas');
    const page = await this.pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: this.scale });

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    this.redrawObjects();
  }

  async renderThumbnails() {
    const container = document.getElementById('thumbnail-container');
    container.innerHTML = '';
    for (let i = 1; i <= this.pdfDoc.numPages; i++) {
      const page = await this.pdfDoc.getPage(i);
      const viewport = page.getViewport({ scale: 0.2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.className = 'border-2 border-transparent hover:border-gray-300 cursor-pointer shadow-sm w-full';
      if (i === 1) canvas.classList.replace('border-transparent', 'border-brand-red');
      
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      
      const wrapper = document.createElement('div');
      wrapper.className = 'flex flex-col items-center gap-1';
      wrapper.innerHTML = `<span class="text-xs font-bold text-gray-500">${i}</span>`;
      wrapper.prepend(canvas);
      
      canvas.addEventListener('click', () => {
        document.querySelectorAll('#thumbnail-container canvas').forEach(c => c.classList.replace('border-brand-red', 'border-transparent'));
        canvas.classList.replace('border-transparent', 'border-brand-red');
        this.renderPage(i);
      });
      
      container.appendChild(wrapper);
    }
  }

  setupEventListeners() {
    const overlay = document.getElementById('overlay-layer');
    const btnSelect = document.getElementById('tool-select');
    const btnText = document.getElementById('tool-text');

    // Mode Selection
    btnSelect.addEventListener('click', () => {
      this.selectedTool = 'pointer';
      btnSelect.className = 'px-3 py-1.5 rounded text-brand-red bg-red-50 font-bold border border-red-200';
      btnText.className = 'px-3 py-1.5 rounded text-gray-600 hover:bg-gray-100 font-bold transition';
      overlay.style.cursor = 'default';
    });

    btnText.addEventListener('click', () => {
      this.selectedTool = 'text';
      btnText.className = 'px-3 py-1.5 rounded text-brand-red bg-red-50 font-bold border border-red-200';
      btnSelect.className = 'px-3 py-1.5 rounded text-gray-600 hover:bg-gray-100 font-bold transition';
      overlay.style.cursor = 'crosshair';
    });

    // Klik pada overlay untuk menambah teks baru
    overlay.addEventListener('click', (e) => {
      if (this.selectedTool !== 'text') return;
      
      // Cari posisi relatif terhadap PDF Canvas
      const rect = overlay.getBoundingClientRect();
      const x = (e.clientX - rect.left) / this.scale;
      const y = (e.clientY - rect.top) / this.scale;

      const fontSize = document.getElementById('font-size').value;
      const color = document.getElementById('text-color').value;

      // Buat objek data
      const newObj = {
        id: 'text_' + Date.now(),
        type: 'text',
        page: this.currentPageNum,
        x: x,
        y: y,
        text: 'Ketik di sini...',
        size: parseInt(fontSize),
        color: color
      };

      this.objects.push(newObj);
      this.renderTextDOM(newObj);
      
      // Otomatis balik ke pointer setelah menaruh teks
      btnSelect.click();
    });

    document.getElementById('save-edits-btn').addEventListener('click', () => {
      this.resolveSave(this.objects);
    });
  }

  redrawObjects() {
    const overlay = document.getElementById('overlay-layer');
    overlay.innerHTML = ''; // Bersihkan overlay
    // Render ulang semua objek teks untuk halaman ini
    this.objects.filter(obj => obj.page === this.currentPageNum).forEach(obj => {
      this.renderTextDOM(obj);
    });
  }

  // Render elemen DOM HTML untuk teks (supaya bisa diketik & digeser)
  renderTextDOM(obj) {
    const overlay = document.getElementById('overlay-layer');
    
    const div = document.createElement('div');
    div.className = 'editable-text';
    div.contentEditable = true;
    div.innerText = obj.text;
    div.dataset.id = obj.id;
    
    // Set posisi & style
    div.style.left = `${obj.x * this.scale}px`;
    div.style.top = `${obj.y * this.scale}px`;
    div.style.fontSize = `${obj.size * this.scale}px`;
    div.style.color = obj.color;
    div.style.fontFamily = 'Arial, sans-serif';

    // Event: Simpan text saat selesai edit
    div.addEventListener('blur', () => {
      obj.text = div.innerText;
    });

    // Event: Drag & Drop (Pindah posisi teks)
    let isDragging = false;
    let startX, startY, initialLeft, initialTop;

    div.addEventListener('mousedown', (e) => {
      if (this.selectedTool !== 'pointer' || div.contentEditable === 'true' && document.activeElement === div) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      initialLeft = parseFloat(div.style.left);
      initialTop = parseFloat(div.style.top);
      div.style.cursor = 'grabbing';
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      div.style.left = `${initialLeft + dx}px`;
      div.style.top = `${initialTop + dy}px`;
    });

    document.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        div.style.cursor = 'move';
        // Simpan koordinat baru ke objek (dibagi scale)
        obj.x = parseFloat(div.style.left) / this.scale;
        obj.y = parseFloat(div.style.top) / this.scale;
      }
    });

    overlay.appendChild(div);
  }
}
