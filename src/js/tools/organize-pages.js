const { PDFDocument, degrees } = PDFLib;

class OrganizePDFVisualizer {
  constructor(pdfBuffer) {
    this.pdfBuffer = pdfBuffer;
    this.pdfDoc = null;
    this.pages = []; // Array of { originalIndex, rotation, deleted }
    this.savePromise = new Promise((resolve) => { this.resolveSave = resolve; });
  }

  async initialize() {
    this.createUI();
    // 1. Load PDF pakai PDF.js untuk render
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(this.pdfBuffer.slice(0)) });
    this.pdfDoc = await loadingTask.promise;
    
    // 2. Inisialisasi state halaman
    for (let i = 0; i < this.pdfDoc.numPages; i++) {
      this.pages.push({ id: `page-${i}`, originalIndex: i, rotation: 0, deleted: false });
    }

    await this.renderThumbnails();
    this.setupEventListeners();
  }

  waitForSave() { return this.savePromise; }

  createUI() {
    const container = document.getElementById('ws-options');
    container.innerHTML = `
      <div class="organize-ui bg-[#f3f4f6] p-6 rounded-xl border border-gray-300">
        <div class="flex justify-between items-center mb-6">
          <div>
            <h3 class="text-lg font-bold text-gray-800">Organize PDF</h3>
            <p class="text-xs text-gray-500 mt-1">Drag & drop untuk mengubah urutan, atau gunakan tombol di setiap halaman.</p>
          </div>
          <button id="save-organize-btn" class="px-6 py-2.5 bg-brand-red text-white font-bold rounded-lg shadow-md hover:bg-red-700 transition">
            Save & Organize
          </button>
        </div>
        <div id="organize-grid" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          <!-- Thumbnails akan di-inject di sini -->
        </div>
      </div>
      <style>
        .page-thumb { cursor: grab; transition: transform 0.2s; position: relative; }
        .page-thumb:active { cursor: grabbing; }
        .page-thumb.dragging { opacity: 0.5; transform: scale(0.95); }
        .page-thumb.deleted { opacity: 0.3; pointer-events: none; }
        .page-thumb canvas { width: 100%; height: auto; display: block; border-radius: 4px; box-shadow: 0 2px 6px rgba(0,0,0,0.1); }
        .thumb-controls { position: absolute; bottom: 0; left: 0; right: 0; background: rgba(0,0,0,0.6); padding: 4px; display: flex; justify-content: space-around; opacity: 0; transition: opacity 0.2s; border-bottom-left-radius: 4px; border-bottom-right-radius: 4px; }
        .page-thumb:hover .thumb-controls { opacity: 1; }
        .thumb-controls button { background: none; border: none; color: white; cursor: pointer; font-size: 14px; padding: 2px 6px; }
        .thumb-controls button:hover { background: rgba(255,255,255,0.2); border-radius: 3px; }
      </style>
    `;
  }

  async renderThumbnails() {
    const grid = document.getElementById('organize-grid');
    grid.innerHTML = '';

    for (let i = 0; i < this.pdfDoc.numPages; i++) {
      const page = await this.pdfDoc.getPage(i + 1);
      const viewport = page.getViewport({ scale: 0.3 }); // Skala kecil buat thumbnail
      
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;

      const thumbDiv = document.createElement('div');
      thumbDiv.className = 'page-thumb bg-white p-2 rounded shadow-sm';
      thumbDiv.draggable = true;
      thumbDiv.dataset.id = this.pages[i].id;
      thumbDiv.innerHTML = `
        <div class="relative">
          ${canvas.outerHTML}
          <div class="thumb-controls">
            <button class="rotate-left" title="Rotate Left">↺</button>
            <button class="rotate-right" title="Rotate Right">↻</button>
            <button class="delete-page" title="Delete">🗑️</button>
          </div>
          <span class="absolute top-1 left-1 bg-black/50 text-white text-[10px] px-1.5 rounded">${i + 1}</span>
        </div>
      `;
      
      // Simpan rotasi ke UI (untuk preview)
      thumbDiv.querySelector('.rotate-left').addEventListener('click', (e) => {
        e.stopPropagation();
        this.pages[i].rotation = (this.pages[i].rotation - 90) % 360;
        this.applyRotationToCanvas(thumbDiv.querySelector('canvas'), this.pages[i].rotation);
      });

      thumbDiv.querySelector('.rotate-right').addEventListener('click', (e) => {
        e.stopPropagation();
        this.pages[i].rotation = (this.pages[i].rotation + 90) % 360;
        this.applyRotationToCanvas(thumbDiv.querySelector('canvas'), this.pages[i].rotation);
      });

      thumbDiv.querySelector('.delete-page').addEventListener('click', (e) => {
        e.stopPropagation();
        this.pages[i].deleted = true;
        thumbDiv.classList.add('deleted');
        // Sembunyikan tombol delete agar tidak double delete
        thumbDiv.querySelector('.thumb-controls').style.display = 'none';
      });

      grid.appendChild(thumbDiv);
    }
  }

  applyRotationToCanvas(canvas, deg) {
    // Ini cuma visual preview di thumbnail
    canvas.style.transform = `rotate(${deg}deg)`;
    // Karena rotasi mengubah layout, kita beri jarak
    if (deg === 90 || deg === 270) {
      canvas.style.margin = '20px 0';
    } else {
      canvas.style.margin = '0';
    }
  }

  setupEventListeners() {
    const grid = document.getElementById('organize-grid');
    
    // Drag & Drop logic
    let draggedItem = null;
    grid.addEventListener('dragstart', (e) => {
      draggedItem = e.target.closest('.page-thumb');
      if (!draggedItem) return;
      draggedItem.classList.add('dragging');
    });

    grid.addEventListener('dragend', () => {
      if (draggedItem) {
        draggedItem.classList.remove('dragging');
        draggedItem = null;
        // Update array urutan page setelah drop
        this.updatePageOrderFromDOM();
      }
    });

    grid.addEventListener('dragover', (e) => {
      e.preventDefault();
      const afterElement = getDragAfterElement(grid, e.clientX, e.clientY);
      const draggable = document.querySelector('.dragging');
      if (afterElement == null) {
        grid.appendChild(draggable);
      } else {
        grid.insertBefore(draggable, afterElement);
      }
    });

    // Save Button
    document.getElementById('save-organize-btn').addEventListener('click', async () => {
      this.updatePageOrderFromDOM();
      const activePages = this.pages.filter(p => !p.deleted);
      if (activePages.length === 0) {
        alert("Minimal harus ada 1 halaman yang tersisa!");
        return;
      }
      this.resolveSave(activePages);
    });
  }

  updatePageOrderFromDOM() {
    const domItems = Array.from(document.querySelectorAll('#organize-grid .page-thumb'));
    const newPages = [];
    domItems.forEach(item => {
      const pageData = this.pages.find(p => p.id === item.dataset.id);
      if (pageData) newPages.push(pageData);
    });
    // Ganti urutan array pages dengan urutan DOM
    this.pages = newPages;
  }
}

// Logic Helper untuk menentukan posisi drop
function getDragAfterElement(container, x, y) {
  const draggableElements = [...container.querySelectorAll('.page-thumb:not(.dragging)')];
  return draggableElements.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) {
      return { offset: offset, element: child };
    } else {
      return closest;
    }
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

export default {
  id: 'organize-pages',
  title: 'Organize PDF',
  desc: 'Rearrange, rotate, and delete pages visually just like iLovePDF.',
  category: 'organize',
  multiple: false,
  accept: 'application/pdf',
  icon: '🗂️',
  async run({ files, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to organize.');
    onProgress(10);

    // 1. Munculkan UI Visual
    const visualizer = new OrganizePDFVisualizer(files[0].buffer);
    await visualizer.initialize();
    onProgress(40);

    // 2. Tunggu user selesai nge-drag/rotate/delete dan klik Save
    const finalPages = await visualizer.waitForSave();
    onProgress(70);

    // 3. Buat PDF baru pakai pdf-lib berdasarkan state visual
    const { PDFDocument, degrees } = PDFLib;
    const srcDoc = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const newDoc = await PDFDocument.create();

    for (const pageState of finalPages) {
      // Copy halaman asli berdasarkan originalIndex
      const [copiedPage] = await newDoc.copyPages(srcDoc, [pageState.originalIndex]);
      
      // Terapkan rotasi jika ada
      if (pageState.rotation !== 0) {
        copiedPage.setRotation(degrees(pageState.rotation));
      }
      
      newDoc.addPage(copiedPage);
    }

    const bytes = await newDoc.save();
    onProgress(100);

    // Bersihkan UI
    document.getElementById('ws-options').innerHTML = '';

    return { bytes, name: 'Organized_Document.pdf' };
  }
};
