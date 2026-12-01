import { TOOLS, getTool, CATEGORIES } from './tools.js';
import { syncRemoteSponsor, applySponsors } from './sponsor.js';
import { trackEvent } from './tracker.js';

let activeTool = null;
let uploadedFiles = [];
let latestResult = null;
let currentCategory = 'all';

function initApp() {
  renderCategories();
  renderTools();
  setupDropzone();
  syncRemoteSponsor();
  trackEvent('app_launched'); 
}

function renderCategories() {
  const bar = document.getElementById('category-bar');
  bar.innerHTML = CATEGORIES.map(c => `
    <button onclick="filterCategory('${c.id}')" 
      class="px-4 py-2 rounded-full text-sm font-semibold transition-colors ${currentCategory === c.id ? 'bg-gray-900 text-white dark:bg-brand-red' : 'bg-white dark:bg-slate-900 border hover:border-gray-300'}">
      ${c.label}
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
  const query = document.getElementById('search-input').value.toLowerCase();
  const filtered = TOOLS.filter(t => 
    (currentCategory === 'all' || t.category === currentCategory) &&
    (t.title.toLowerCase().includes(query) || t.desc.toLowerCase().includes(query))
  );

  if (filtered.length === 0) {
    grid.innerHTML = `<p class="col-span-full text-center text-gray-500 py-10">Tidak ada alat ditemukan.</p>`;
    return;
  }

  grid.innerHTML = filtered.map(t => `
    <button onclick="openTool('${t.id}')" class="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-gray-200 dark:border-slate-800 text-left hover:-translate-y-1 hover:shadow-lg transition-all">
      <div class="text-3xl mb-3">${t.icon}</div>
      <h3 class="font-bold text-lg mb-1">${t.title}</h3>
      <p class="text-sm text-gray-500 line-clamp-2">${t.desc}</p>
    </button>
  `).join('');
}

function openTool(id) {
  activeTool = getTool(id);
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
  
  // Pengaturan Direct Editor (Teks/HTML)
  if (activeTool.directEditor) {
    document.getElementById('dropzone').classList.add('hidden');
    document.getElementById('direct-editor').classList.remove('hidden');
    document.getElementById('direct-textarea').value = '';
    document.getElementById('ws-options').innerHTML = '<p class="text-xs text-gray-500">Masukkan konten di kotak teks di atas.</p>';
  } else {
    document.getElementById('dropzone').classList.remove('hidden');
    document.getElementById('direct-editor').classList.add('hidden');
    renderOptions(activeTool.id);
  }
  
  window.scrollTo(0, 0);
}

function renderOptions(toolId) {
  const box = document.getElementById('ws-options');
  box.innerHTML = '';

  if (['split', 'remove', 'extract'].includes(toolId)) {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Halaman (Contoh: 1-3, 5)</label>
      <input type="text" id="opt-pages" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="1" />`;
  } else if (toolId === 'organize-pages') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Urutan Baru (Contoh: 3,1,2)</label>
      <input type="text" id="opt-order" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="3,1,2" />`;
  } else if (toolId === 'rotate') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Sudut Rotasi</label>
      <select id="opt-angle" class="w-full p-2.5 rounded-lg border dark:bg-slate-700">
        <option value="90">90°</option><option value="180">180°</option><option value="270">270°</option>
      </select>`;
  } else if (toolId === 'watermark') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Teks Watermark</label>
      <input type="text" id="opt-text" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="RAHASIA" />`;
  } else if (toolId === 'crop') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Margin (mm)</label>
      <input type="number" id="opt-margin" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="10" />`;
  } else if (toolId === 'metadata') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Judul PDF</label>
      <input type="text" id="opt-title" class="w-full p-2.5 rounded-lg border dark:bg-slate-700 mb-2" value="Dokumen Saya" />
      <label class="block text-sm font-bold mb-2">Penulis</label>
      <input type="text" id="opt-author" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="Anonim" />`;
  } else if (toolId === 'protect') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Password</label>
      <input type="password" id="opt-password" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="123456" />`;
  } else if (toolId === 'esign') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Teks Tanda Tangan</label>
      <input type="text" id="opt-signature" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="Tanda Tangan Anda" />`;
  } else {
    box.innerHTML = `<p class="text-xs text-gray-500">Alat ini tidak memerlukan pengaturan tambahan.</p>`;
  }
}

function goHome() {
  document.getElementById('workspace-view').classList.add('hidden');
  document.getElementById('home-view').classList.remove('hidden');
}

function setupDropzone() {
  const dz = document.getElementById('dropzone');
  const fi = document.getElementById('file-input');
  
  dz.addEventListener('click', () => fi.click());
  fi.addEventListener('change', (e) => handleFiles(e.target.files));
  
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dropzone-active'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dropzone-active'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault(); dz.classList.remove('dropzone-active');
    handleFiles(e.dataTransfer.files);
  });
}

async function handleFiles(fileList) {
  const files = Array.from(fileList);
  if (!files.length) return;

  const toProcess = activeTool.multiple ? files : [files[0]];

  for (const f of toProcess) {
    const buffer = await f.arrayBuffer();
    uploadedFiles.push({ name: f.name, type: f.type, buffer, size: f.size });
  }

  document.getElementById('ws-file-section').classList.remove('hidden');
  document.getElementById('file-count').textContent = uploadedFiles.length;
  document.getElementById('file-list').innerHTML = uploadedFiles.map((f, i) => `
    <li class="flex justify-between items-center p-3 bg-white dark:bg-slate-800 rounded-lg border">
      <span class="text-sm font-semibold truncate max-w-[80%]">${f.name} (${(f.size/1024).toFixed(1)} KB)</span>
      <button onclick="removeFile(${i})" class="text-red-500 hover:text-red-700 text-xs font-bold bg-red-50 p-1.5 rounded">Hapus</button>
    </li>
  `).join('');
}

function removeFile(index) {
  uploadedFiles.splice(index, 1);
  document.getElementById('file-count').textContent = uploadedFiles.length;
  if (uploadedFiles.length === 0) document.getElementById('ws-file-section').classList.add('hidden');
  else handleFiles([]); // Re-render UI
}

function clearWorkspaceFiles() {
  uploadedFiles = [];
  document.getElementById('ws-file-section').classList.add('hidden');
  document.getElementById('file-list').innerHTML = '';
}

async function runTool() {
  if (!activeTool) return;
  if (!activeTool.directEditor && uploadedFiles.length === 0) return;
  
  const btn = document.getElementById('process-btn');
  const spinner = document.getElementById('btn-spinner');
  const label = document.getElementById('btn-label');
  
  btn.disabled = true;
  spinner.classList.remove('hidden');
  label.textContent = 'Memproses...';
  document.getElementById('result-section').classList.add('hidden');
  document.getElementById('progress-wrapper').classList.remove('hidden');

  // Kumpulkan semua nilai opsi
  const options = {};
  if (document.getElementById('opt-pages')) options.pages = document.getElementById('opt-pages').value;
  if (document.getElementById('opt-order')) options.order = document.getElementById('opt-order').value;
  if (document.getElementById('opt-angle')) options.angle = document.getElementById('opt-angle').value;
  if (document.getElementById('opt-text')) options.text = document.getElementById('opt-text').value;
  if (document.getElementById('opt-margin')) options.margin = document.getElementById('opt-margin').value;
  if (document.getElementById('opt-title')) options.title = document.getElementById('opt-title').value;
  if (document.getElementById('opt-author')) options.author = document.getElementById('opt-author').value;
  if (document.getElementById('opt-password')) options.password = document.getElementById('opt-password').value;
  if (document.getElementById('opt-signature')) options.signature = document.getElementById('opt-signature').value;
  
  // Khusus alat Direct Editor (Teks/HTML)
  if (activeTool.directEditor) {
    options.text = document.getElementById('direct-textarea').value;
    if (!options.text) { alert("Teks tidak boleh kosong!"); btn.disabled = false; spinner.classList.add('hidden'); return; }
  }

  trackEvent('tool_used', activeTool.id);

  try {
    const result = await activeTool.run({
      files: uploadedFiles,
      options: options,
      onProgress: (pct) => updateProgress(pct)
    });
    
    latestResult = result;
    updateProgress(100);
    document.getElementById('result-meta').textContent = `File siap: ${result.name || 'hasil.pdf'}`;
    document.getElementById('result-section').classList.remove('hidden');
    trackEvent('tool_success', activeTool.id);

  } catch (err) {
    alert('Gagal memproses: ' + err.message);
    trackEvent('tool_error', activeTool.id);
  } finally {
    btn.disabled = false;
    spinner.classList.add('hidden');
    label.textContent = activeTool.title;
    document.getElementById('progress-wrapper').classList.add('hidden');
  }
}

function updateProgress(pct) {
  document.getElementById('progress-bar').style.width = `${pct}%`;
  document.getElementById('progress-pct').textContent = `${Math.round(pct)}%`;
}

function downloadResult() {
  if (!latestResult) return;
  const blob = new Blob([latestResult.bytes], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = latestResult.name || 'hasil.pdf';
  a.click();
  URL.revokeObjectURL(url);
}

function toggleDarkMode() {
  document.documentElement.classList.toggle('dark');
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
