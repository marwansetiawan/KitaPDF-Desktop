import { TOOLS, getTool, CATEGORIES } from './tools.js';
import { syncRemoteSponsor, applySponsors } from './sponsor.js';
import { trackEvent } from './tracker.js';

let activeTool = null;
let uploadedFiles = [];
let latestResult = null;
let currentCategory = 'all';

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const colors = {
    error: 'bg-red-600 text-white',
    success: 'bg-emerald-600 text-white',
    info: 'bg-gray-900 dark:bg-slate-800 text-white border border-gray-700'
  };
  const el = document.createElement('div');
  el.className = `px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-semibold transition-opacity duration-300 ${colors[type] || colors.info}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, 3500);
}

function initTheme() {
  const saved = localStorage.getItem('kitapdf_theme');
  if (saved === 'dark') document.documentElement.classList.add('dark');
  const btn = document.getElementById('dark-mode-btn');
  if (btn) btn.textContent = document.documentElement.classList.contains('dark') ? '☀️' : '🌙';
}

function initApp() {
  initTheme();
  ['total-tools-nav', 'total-tools-hero', 'total-tools-about'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = TOOLS.length;
  });

  renderCategories();
  renderTools();
  setupDropzone();

  // Cegah Electron menavigasi halaman jika file di-drop di luar dropzone
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  syncRemoteSponsor().then(() => applySponsors());
  trackEvent('app_launched');
}

function renderCategories() {
  const bar = document.getElementById('category-bar');
  if (!bar) return;
  bar.innerHTML = CATEGORIES.map(c => `
    <button onclick="filterCategory('${c.id}')" 
      class="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors ${currentCategory === c.id ? 'bg-gray-900 text-white dark:bg-brand-red' : 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-200 hover:border-gray-300'}">
      ${c.label} ${c.id === 'all' ? `(${TOOLS.length})` : ''}
    </button>
  `).join('');
}

function filterCategory(cat) {
  currentCategory = cat;
  renderCategories();
  renderTools();
}

function renderTools() {
  const grid = document.getElementById('tools-grid');
  if (!grid) return;

  const searchInput = document.getElementById('search-input');
  const query = searchInput ? searchInput.value.toLowerCase() : '';

  const filtered = TOOLS.filter(t =>
    (currentCategory === 'all' || t.category === currentCategory) &&
    (t.title.toLowerCase().includes(query) || t.desc.toLowerCase().includes(query))
  );

  if (filtered.length === 0) {
    grid.innerHTML = `<p class="col-span-full text-center text-gray-500 py-10">No tools found.</p>`;
    return;
  }

  const cards = filtered.map(t => `
    <button onclick="openTool('${t.id}')" class="tool-card relative bg-white dark:bg-slate-900 p-6 rounded-2xl border border-gray-200/80 dark:border-slate-800 text-left focus:outline-none">
      ${t.badge ? `<span class="absolute top-4 right-4 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-red-950 text-brand-red border border-red-100 dark:border-red-900">${t.badge}</span>` : ''}
      <div class="w-12 h-12 rounded-xl bg-gray-50 dark:bg-slate-800 flex items-center justify-center text-3xl mb-4">${t.icon}</div>
      <h3 class="text-lg font-bold text-gray-900 dark:text-white mb-1">${t.title}</h3>
      <p class="text-sm text-gray-500 dark:text-slate-400 leading-relaxed line-clamp-2">${t.desc}</p>
    </button>
  `);

  if (cards.length > 8 && currentCategory === 'all' && !query) {
    cards.splice(8, 0, `
      <div id="sponsor-wrapper-infeed" class="hidden col-span-full my-2 w-full flex justify-center"></div>
    `);
  }

  grid.innerHTML = cards.join('');
  applySponsors();
}

function openTool(id) {
  activeTool = getTool(id);
  if (!activeTool) return;

  uploadedFiles = [];
  latestResult = null;

  document.getElementById('home-view').classList.add('hidden');
  document.getElementById('workspace-view').classList.remove('hidden');
  document.getElementById('ws-title').textContent = activeTool.title;
  document.getElementById('ws-desc').textContent = activeTool.desc;
  document.getElementById('ws-icon').textContent = activeTool.icon;
  document.getElementById('btn-label').textContent = activeTool.title;

  const fi = document.getElementById('file-input');
  fi.accept = activeTool.accept;
  fi.multiple = !!activeTool.multiple;
  fi.value = '';

  document.getElementById('ws-file-section').classList.add('hidden');
  document.getElementById('result-section').classList.add('hidden');
  document.getElementById('progress-wrapper').classList.add('hidden');
  document.getElementById('ws-options').classList.add('hidden');

  if (activeTool.directEditor) {
    document.getElementById('dropzone').classList.add('hidden');
    document.getElementById('direct-editor').classList.remove('hidden');
    document.getElementById('direct-textarea').value = '';
  } else {
    document.getElementById('dropzone').classList.remove('hidden');
    document.getElementById('direct-editor').classList.add('hidden');
  }
  renderOptions(activeTool.id);
  window.scrollTo(0, 0);
}

function renderOptions(toolId) {
  const box = document.getElementById('ws-options');
  box.innerHTML = '';

  const inputCls = 'w-full p-2.5 rounded-lg border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-gray-900 dark:text-white text-sm';

  if (toolId === 'merge') {
    box.innerHTML = `<p class="text-xs text-gray-500 dark:text-slate-400">Use the up/down arrows to arrange the merging order of PDF files.</p>`;
  } else if (toolId === 'split') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Split Mode</label>
      <select id="opt-split-mode" class="${inputCls} mb-3" onchange="document.getElementById('split-range-wrap').classList.toggle('hidden', this.value === 'all')">
        <option value="range">Extract specific page range (1 PDF)</option>
        <option value="all">Split every page into separate PDFs (ZIP)</option>
      </select>
      <div id="split-range-wrap">
        <label class="block text-sm font-bold mb-2">Pages (e.g., 1-3, 5)</label>
        <input type="text" id="opt-pages" class="${inputCls}" value="1" />
      </div>`;
  } else if (['remove', 'extract'].includes(toolId)) {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Pages (e.g., 1-3, 5)</label>
      <input type="text" id="opt-pages" class="${inputCls}" value="1" />`;
  } else if (toolId === 'organize-pages') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">New Order (e.g., 3, 1, 2 or 1-3)</label>
      <input type="text" id="opt-order" class="${inputCls}" value="1" />`;
  } else if (toolId === 'compress') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Compression Level</label>
      <select id="opt-level" class="${inputCls}">
        <option value="low">Lossless (text stays selectable, small savings)</option>
        <option value="medium" selected>Balanced (pages become images, good savings)</option>
        <option value="high">Maximum (pages become images, smallest file)</option>
      </select>`;
  } else if (toolId === 'rotate') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Rotation Angle</label>
      <select id="opt-angle" class="${inputCls}">
        <option value="90">90°</option><option value="180">180°</option><option value="270">270°</option>
      </select>`;
  } else if (toolId === 'watermark') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Watermark Text</label>
      <input type="text" id="opt-text" class="${inputCls} mb-3" value="CONFIDENTIAL" />
      <label class="block text-sm font-bold mb-2">Opacity</label>
      <select id="opt-opacity" class="${inputCls}">
        <option value="0.15">Light (15%)</option>
        <option value="0.25" selected>Medium (25%)</option>
        <option value="0.45">Strong (45%)</option>
      </select>`;
  } else if (toolId === 'pagenumbers') {
    box.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-sm font-bold mb-2">Format</label>
          <select id="opt-num-format" class="${inputCls}">
            <option value="number">1, 2, 3</option>
            <option value="slash">1 / N</option>
            <option value="of">Page 1 of N</option>
          </select>
        </div>
        <div>
          <label class="block text-sm font-bold mb-2">Position</label>
          <select id="opt-num-pos" class="${inputCls}">
            <option value="bottom-center">Bottom Center</option>
            <option value="bottom-right">Bottom Right</option>
            <option value="bottom-left">Bottom Left</option>
            <option value="top-center">Top Center</option>
            <option value="top-right">Top Right</option>
          </select>
        </div>
      </div>`;
  } else if (toolId === 'crop') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Margin to Crop (mm)</label>
      <input type="number" id="opt-margin" min="1" class="${inputCls}" value="10" />`;
  } else if (toolId === 'metadata') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Action</label>
      <select id="opt-meta-mode" class="${inputCls} mb-3" onchange="document.getElementById('meta-fields').classList.toggle('hidden', this.value === 'sanitize')">
        <option value="edit">Edit Metadata</option>
        <option value="sanitize">Sanitize (Strip All Metadata)</option>
      </select>
      <div id="meta-fields">
        <label class="block text-sm font-bold mb-1">PDF Title</label>
        <input type="text" id="opt-title" class="${inputCls} mb-2" value="My Document" />
        <label class="block text-sm font-bold mb-1">Author</label>
        <input type="text" id="opt-author" class="${inputCls}" value="Anonymous" />
      </div>`;
  } else if (toolId === 'unlock') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">PDF Password (if required)</label>
      <input type="password" id="opt-unlock-password" class="${inputCls}" autocomplete="current-password" />
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">This tool only removes encryption from files you are authorized to unlock.</p>`;
  } else if (toolId === 'protect') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Password</label>
      <input type="password" id="opt-protect-password" class="${inputCls} mb-3" autocomplete="new-password" />
      <label class="block text-sm font-bold mb-2">Confirm Password</label>
      <input type="password" id="opt-protect-confirm" class="${inputCls}" autocomplete="new-password" />
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">AES-256 encryption is applied locally. Keep this password safe; it cannot be recovered.</p>`;
  } else if (toolId === 'esign') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Signature Method</label>
      <select id="opt-sign-mode" class="${inputCls} mb-3" onchange="
        document.getElementById('opt-sign-text-wrap').classList.toggle('hidden', this.value !== 'text');
        document.getElementById('opt-sign-draw-wrap').classList.toggle('hidden', this.value !== 'draw');
        document.getElementById('opt-sign-image-wrap').classList.toggle('hidden', this.value !== 'image');
        document.getElementById('opt-sign-text-size-wrap').classList.toggle('hidden', this.value !== 'text');
        document.getElementById('opt-sign-image-size-wrap').classList.toggle('hidden', this.value === 'text');
      ">
        <option value="text">Type signature</option>
        <option value="draw">Draw signature</option>
        <option value="image">Upload signature image</option>
      </select>
      <div id="opt-sign-text-wrap" class="mb-3">
        <label class="block text-sm font-bold mb-2">Signature Text</label>
        <input type="text" id="opt-signature" class="${inputCls}" value="Your Signature" />
      </div>
      <div id="opt-sign-draw-wrap" class="hidden mb-3">
        <label class="block text-sm font-bold mb-2">Draw Your Signature</label>
        <canvas id="signature-pad" width="600" height="180" aria-label="Draw signature here" style="touch-action:none" class="w-full h-auto rounded-lg border border-gray-300 bg-white"></canvas>
        <button type="button" id="clear-signature-pad" class="mt-2 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-slate-700 text-xs font-semibold">Clear drawing</button>
      </div>
      <div id="opt-sign-image-wrap" class="hidden mb-3">
        <label class="block text-sm font-bold mb-2">Upload Signature Image (PNG or JPEG)</label>
        <input type="file" id="opt-sign-image" accept="image/png,image/jpeg" class="${inputCls}" />
        <p class="mt-1 text-[11px] text-gray-500 dark:text-slate-400">The image is embedded locally in the PDF.</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
        <div>
          <label class="block text-sm font-bold mb-2">Position</label>
          <select id="opt-sign-position" class="${inputCls}">
            <option value="bottom-right">Bottom Right</option>
            <option value="bottom-left">Bottom Left</option>
            <option value="bottom-center">Bottom Center</option>
            <option value="top-right">Top Right</option>
            <option value="top-left">Top Left</option>
            <option value="top-center">Top Center</option>
            <option value="center">Center</option>
          </select>
        </div>
        <div id="opt-sign-text-size-wrap">
          <label class="block text-sm font-bold mb-2">Text Size (pt)</label>
          <input type="number" id="opt-sign-text-size" min="8" max="200" value="24" class="${inputCls}" />
        </div>
        <div id="opt-sign-image-size-wrap" class="hidden">
          <label class="block text-sm font-bold mb-2">Image Width (pt)</label>
          <input type="number" id="opt-sign-image-width" min="24" max="500" value="160" class="${inputCls}" />
        </div>
      </div>
      <label class="block text-sm font-bold mb-2">Apply to Pages</label>
      <select id="opt-sign-target" class="${inputCls}" onchange="document.getElementById('opt-sign-pages-wrap').classList.toggle('hidden', this.value !== 'specific')">
        <option value="last">Last Page</option>
        <option value="first">First Page</option>
        <option value="all">All Pages</option>
        <option value="specific">Specific Pages</option>
      </select>`;
    box.insertAdjacentHTML('beforeend', `
      <div id="opt-sign-pages-wrap" class="hidden mt-3">
        <label class="block text-sm font-bold mb-2">Pages (e.g., 1-3, 5)</label>
        <input type="text" id="opt-sign-pages" class="${inputCls}" value="1" />
      </div>`);
  } else if (toolId === 'ocr') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">OCR Language</label>
      <select id="opt-ocr-lang" class="${inputCls}">
        <option value="eng">English (eng)</option>
        <option value="ind">Indonesian (ind)</option>
        <option value="eng+ind">English + Indonesian (eng+ind)</option>
      </select>
      <p class="text-[11px] text-gray-500 dark:text-slate-400 mt-2">First-time OCR downloads language data (~2–15 MB) and caches it locally.</p>`;
  } else if (toolId === 'ai-summary') {
    const savedKey = localStorage.getItem('kitapdf_ai_key') || '';
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Summarization Engine</label>
      <select id="opt-ai-provider" class="${inputCls} mb-3" onchange="document.getElementById('ai-key-wrap').classList.toggle('hidden', this.value === 'local')">
        <option value="local">Local Extractive Summary (100% Offline, Free)</option>
        <option value="gemini">Google Gemini API (BYOK)</option>
        <option value="openai">OpenAI API (BYOK)</option>
      </select>
      <div id="ai-key-wrap" class="hidden">
        <label class="block text-sm font-bold mb-1">API Key (stored locally in your browser)</label>
        <input type="password" id="opt-ai-key" class="${inputCls}" value="${esc(savedKey)}" placeholder="Paste your API key..." />
      </div>`;
  } else {
    box.innerHTML = `<p class="text-xs text-gray-500 dark:text-slate-400">This tool does not require additional settings.</p>`;
  }
  if (toolId === 'esign') setupSignaturePad();
}

function setupSignaturePad() {
  const canvas = document.getElementById('signature-pad');
  const context = canvas?.getContext('2d');
  if (!canvas || !context) {
    showToast('Signature drawing is not available in this window.', 'error');
    return;
  }

  context.lineWidth = 3;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.strokeStyle = '#172033';
  let drawing = false;
  const pointFromEvent = event => {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * canvas.width / bounds.width,
      y: (event.clientY - bounds.top) * canvas.height / bounds.height
    };
  };

  canvas.addEventListener('pointerdown', event => {
    event.preventDefault();
    drawing = true;
    canvas.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event);
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    canvas.dataset.hasSignature = 'true';
  });
  canvas.addEventListener('pointermove', event => {
    if (!drawing) return;
    const point = pointFromEvent(event);
    context.lineTo(point.x, point.y);
    context.stroke();
  });
  const stopDrawing = () => { drawing = false; };
  canvas.addEventListener('pointerup', stopDrawing);
  canvas.addEventListener('pointercancel', stopDrawing);
  canvas.addEventListener('lostpointercapture', stopDrawing);

  document.getElementById('clear-signature-pad')?.addEventListener('click', () => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    delete canvas.dataset.hasSignature;
  });
}

function goHome(cat) {
  document.getElementById('workspace-view').classList.add('hidden');
  document.getElementById('home-view').classList.remove('hidden');
  if (cat === 'all') {
    currentCategory = 'all';
    const si = document.getElementById('search-input');
    if (si) si.value = '';
    renderCategories();
    renderTools();
  }
}

function setupDropzone() {
  const dz = document.getElementById('dropzone');
  const fi = document.getElementById('file-input');

  dz.addEventListener('click', () => fi.click());
  fi.addEventListener('change', (e) => {
    handleFiles(e.target.files);
    fi.value = '';
  });

  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dropzone-active'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dropzone-active'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('dropzone-active');
    handleFiles(e.dataTransfer.files);
  });
}

function isFileAccepted(file, accept) {
  if (!accept || accept === '*/*') return true;
  const rules = accept.split(',').map(s => s.trim().toLowerCase());
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return rules.some(r => {
    if (r.startsWith('.')) return name.endsWith(r);
    if (r.endsWith('/*')) return type.startsWith(r.slice(0, -1));
    return type === r || (r === 'application/pdf' && name.endsWith('.pdf'));
  });
}

async function handleFiles(fileList) {
  const files = Array.from(fileList);
  if (!files.length || !activeTool) return;

  if (activeTool.directEditor) {
    const f = files[0];
    const text = await f.text();
    document.getElementById('direct-textarea').value = text;
    showToast(`Loaded "${f.name}" into editor.`, 'success');
    return;
  }

  const valid = files.filter(f => isFileAccepted(f, activeTool.accept));
  if (valid.length < files.length) {
    showToast(`Skipped unsupported file(s). Expected: ${activeTool.accept}`, 'error');
  }
  if (!valid.length) return;

  const toProcess = activeTool.multiple ? valid : [valid[0]];
  if (!activeTool.multiple) uploadedFiles = [];

  for (const f of toProcess) {
    const buffer = await f.arrayBuffer();
    let pageCount = null;
    if (f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf') {
      try {
        const doc = await PDFLib.PDFDocument.load(buffer, { ignoreEncryption: true });
        pageCount = doc.getPageCount();
      } catch { /* ignore */ }
    }
    uploadedFiles.push({ name: f.name, type: f.type, buffer, size: f.size, pageCount });
  }

  document.getElementById('ws-file-section').classList.remove('hidden');
  document.getElementById('ws-options').classList.remove('hidden');
  document.getElementById('result-section').classList.add('hidden');
  renderFileList();
}

function renderFileList() {
  document.getElementById('file-count').textContent = uploadedFiles.length;
  document.getElementById('file-list').innerHTML = uploadedFiles.map((f, i) => `
    <li class="flex justify-between items-center p-3 bg-white dark:bg-slate-800 rounded-lg border border-gray-200 dark:border-slate-700">
      <div class="flex items-center gap-3 truncate">
        ${activeTool.multiple ? `
          <div class="flex flex-col gap-0.5">
            <button onclick="moveFile(${i}, -1)" class="text-gray-400 hover:text-brand-red text-xs">▲</button>
            <button onclick="moveFile(${i}, 1)" class="text-gray-400 hover:text-brand-red text-xs">▼</button>
          </div>
        ` : ''}
        <span class="text-sm font-semibold truncate max-w-[200px] sm:max-w-xs">${esc(f.name)}</span>
        <span class="text-xs text-gray-400">${f.pageCount ? `${f.pageCount} pages &bull; ` : ''}${(f.size / 1024).toFixed(1)} KB</span>
      </div>
      <button onclick="removeFile(${i})" class="text-red-500 hover:text-red-700 text-xs font-bold bg-red-50 dark:bg-red-950/50 px-2 py-1 rounded">Remove</button>
    </li>
  `).join('');
}

function moveFile(index, dir) {
  if (index + dir < 0 || index + dir >= uploadedFiles.length) return;
  [uploadedFiles[index], uploadedFiles[index + dir]] = [uploadedFiles[index + dir], uploadedFiles[index]];
  renderFileList();
}

function removeFile(index) {
  uploadedFiles.splice(index, 1);
  if (uploadedFiles.length === 0) {
    document.getElementById('ws-file-section').classList.add('hidden');
    document.getElementById('ws-options').classList.add('hidden');
  } else {
    renderFileList();
  }
}

function clearWorkspaceFiles() {
  uploadedFiles = [];
  document.getElementById('ws-file-section').classList.add('hidden');
  document.getElementById('ws-options').classList.add('hidden');
  document.getElementById('result-section').classList.add('hidden');
  document.getElementById('file-list').innerHTML = '';
}

async function runTool() {
  if (!activeTool) return;
  if (!activeTool.directEditor && uploadedFiles.length === 0) {
    showToast('Please select a file first.', 'error');
    return;
  }

  const options = {};
  const val = (id) => document.getElementById(id)?.value;
  if (val('opt-pages') !== undefined) options.pages = val('opt-pages');
  if (val('opt-split-mode') !== undefined) options.splitMode = val('opt-split-mode');
  if (val('opt-order') !== undefined) options.order = val('opt-order');
  if (val('opt-angle') !== undefined) options.angle = val('opt-angle');
  if (val('opt-text') !== undefined) options.text = val('opt-text');
  if (val('opt-opacity') !== undefined) options.opacity = val('opt-opacity');
  if (val('opt-num-format') !== undefined) options.numFormat = val('opt-num-format');
  if (val('opt-num-pos') !== undefined) options.numPos = val('opt-num-pos');
  if (val('opt-margin') !== undefined) options.margin = val('opt-margin');
  if (val('opt-meta-mode') !== undefined) options.metaMode = val('opt-meta-mode');
  if (val('opt-title') !== undefined) options.title = val('opt-title');
  if (val('opt-author') !== undefined) options.author = val('opt-author');
  if (val('opt-signature') !== undefined) options.signature = val('opt-signature');
  if (val('opt-sign-target') !== undefined) options.signTarget = val('opt-sign-target');
  if (val('opt-sign-mode') !== undefined) options.signatureMode = val('opt-sign-mode');
  if (val('opt-sign-position') !== undefined) options.signPosition = val('opt-sign-position');
  if (val('opt-sign-pages') !== undefined) options.signPages = val('opt-sign-pages');
  if (val('opt-sign-text-size') !== undefined) options.signTextSize = val('opt-sign-text-size');
  if (val('opt-sign-image-width') !== undefined) options.signImageWidth = val('opt-sign-image-width');
  if (activeTool.id === 'protect') {
    const password = val('opt-protect-password') || '';
    const confirmation = val('opt-protect-confirm') || '';
    if (!password.trim()) {
      showToast('Enter a password to protect the PDF.', 'error');
      return;
    }
    if (password !== confirmation) {
      showToast('Passwords do not match.', 'error');
      return;
    }
    options.password = password;
  }
  if (activeTool.id === 'unlock') {
    options.password = val('opt-unlock-password') || '';
  }
  if (activeTool.id === 'esign') {
    if (options.signatureMode === 'image') {
      const signatureFile = document.getElementById('opt-sign-image')?.files?.[0];
      if (!signatureFile || !['image/png', 'image/jpeg'].includes(signatureFile.type)) {
        showToast('Choose a PNG or JPEG signature image.', 'error');
        return;
      }
      options.signatureImage = signatureFile;
      options.signatureImageType = signatureFile.type;
    } else if (options.signatureMode === 'draw') {
      const canvas = document.getElementById('signature-pad');
      if (!canvas?.dataset.hasSignature) {
        showToast('Draw your signature first.', 'error');
        return;
      }
      const base64 = canvas.toDataURL('image/png').split(',')[1];
      const binary = atob(base64);
      options.signatureImage = Uint8Array.from(binary, character => character.charCodeAt(0));
      options.signatureImageType = 'image/png';
    } else {
      options.signatureText = options.signature || '';
    }
  }
  if (val('opt-level') !== undefined) options.level = val('opt-level');
  if (val('opt-ocr-lang') !== undefined) options.ocrLang = val('opt-ocr-lang');
  if (val('opt-ai-provider') !== undefined) options.aiProvider = val('opt-ai-provider');
  if (val('opt-ai-key') !== undefined) {
    options.apiKey = val('opt-ai-key');
    if (options.apiKey) localStorage.setItem('kitapdf_ai_key', options.apiKey);
  }

  if (activeTool.directEditor) {
    options.text = document.getElementById('direct-textarea').value;
    if (!options.text.trim()) {
      showToast('Text cannot be empty!', 'error');
      return;
    }
  }

  const btn = document.getElementById('process-btn');
  const spinner = document.getElementById('btn-spinner');
  const label = document.getElementById('btn-label');

  btn.disabled = true;
  spinner.classList.remove('hidden');
  label.textContent = 'Processing...';
  updateProgress(0);
  document.getElementById('result-section').classList.add('hidden');
  document.getElementById('progress-wrapper').classList.remove('hidden');

  trackEvent('tool_used', activeTool.id);

  try {
    const result = await activeTool.run({
      files: uploadedFiles.map(f => ({ ...f, buffer: f.buffer.slice(0) })),
      options,
      onProgress: (pct) => updateProgress(pct)
    });

    latestResult = result;
    updateProgress(100);

    const sizeKB = (result.bytes.byteLength / 1024).toFixed(2);
    let metaText = `${result.name} (${sizeKB} KB)`;
    if (activeTool.id === 'merge') {
      metaText = `${uploadedFiles.length} PDF files merged into ${sizeKB} KB`;
    } else if (activeTool.id === 'compress' && uploadedFiles[0]) {
      const origKB = (uploadedFiles[0].size / 1024).toFixed(2);
      const saved = Math.max(0, Math.round((1 - result.bytes.byteLength / uploadedFiles[0].size) * 100));
      metaText = `Compressed from ${origKB} KB to ${sizeKB} KB (${saved}% saved)`;
    }

    document.getElementById('result-meta').textContent = metaText;
    document.getElementById('result-section').classList.remove('hidden');
    trackEvent('tool_success', activeTool.id);
    showToast('Document processed successfully!', 'success');

    if (document.getElementById('auto-download').checked) {
      downloadResult();
    }
  } catch (err) {
    showToast('Failed: ' + err.message, 'error');
    trackEvent('tool_error', activeTool.id);
  } finally {
    btn.disabled = false;
    spinner.classList.add('hidden');
    label.textContent = activeTool.title;
    document.getElementById('progress-wrapper').classList.add('hidden');
  }
}

function updateProgress(pct) {
  const clamped = Math.min(100, Math.max(0, pct || 0));
  document.getElementById('progress-bar').style.width = `${clamped}%`;
  document.getElementById('progress-pct').textContent = `${Math.round(clamped)}%`;
}

function downloadResult() {
  if (!latestResult) return;
  const blob = new Blob([latestResult.bytes], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = latestResult.name || 'result.pdf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function toggleDarkMode() {
  const isDark = document.documentElement.classList.toggle('dark');
  localStorage.setItem('kitapdf_theme', isDark ? 'dark' : 'light');
  const btn = document.getElementById('dark-mode-btn');
  if (btn) btn.textContent = isDark ? '☀️' : '🌙';
}

initApp();

window.filterCategory = filterCategory;
window.openTool = openTool;
window.goHome = goHome;
window.runTool = runTool;
window.downloadResult = downloadResult;
window.toggleDarkMode = toggleDarkMode;
window.removeFile = removeFile;
window.clearWorkspaceFiles = clearWorkspaceFiles;
window.moveFile = moveFile;
