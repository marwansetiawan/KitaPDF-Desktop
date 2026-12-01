import { TOOLS, getTool, CATEGORIES } from './tools.js';
import { syncRemoteSponsor, applySponsors } from './sponsor.js';
import { trackEvent } from './tracker.js';

let activeTool = null;
let uploadedFiles = [];
let latestResult = null;
let currentCategory = 'all';

function initApp() {
  document.getElementById('total-tools-nav').textContent = TOOLS.length;
  document.getElementById('total-tools-hero').textContent = TOOLS.length;
  
  renderCategories();
  renderTools();
  setupDropzone();
  
  // Memastikan iklan di-render SETELAH data dimuat
  syncRemoteSponsor().then(() => {
    applySponsors();
  });
  
  trackEvent('app_launched'); 
}

function renderCategories() {
  const bar = document.getElementById('category-bar');
  bar.innerHTML = CATEGORIES.map(c => `
    <button onclick="filterCategory('${c.id}')" 
      class="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors ${currentCategory === c.id ? 'bg-gray-900 text-white dark:bg-brand-red' : 'bg-white dark:bg-slate-900 border text-gray-700 hover:border-gray-300'}">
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
  const query = document.getElementById('search-input').value.toLowerCase();
  const filtered = TOOLS.filter(t => 
    (currentCategory === 'all' || t.category === currentCategory) &&
    (t.title.toLowerCase().includes(query) || t.desc.toLowerCase().includes(query))
  );

  if (filtered.length === 0) {
    grid.innerHTML = `<p class="col-span-full text-center text-gray-500 py-10">Tidak ada alat ditemukan.</p>`;
    return;
  }

  // 1. Buat array kartu alat PDF
  const cards = filtered.map(t => `
    <button onclick="openTool('${t.id}')" class="tool-card relative bg-white dark:bg-slate-900 p-6 rounded-2xl border border-gray-200/80 dark:border-slate-800 text-left focus:outline-none">
      ${t.badge ? `<span class="absolute top-4 right-4 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-red-950 text-brand-red border border-red-100 dark:border-red-900">${t.badge}</span>` : ''}
      <div class="w-12 h-12 rounded-xl bg-gray-50 dark:bg-slate-800 flex items-center justify-center text-3xl mb-4">${t.icon}</div>
      <h3 class="text-lg font-bold text-gray-900 dark:text-white mb-1">${t.title}</h3>
      <p class="text-sm text-gray-500 dark:text-slate-400 leading-relaxed line-clamp-2">${t.desc}</p>
    </button>
  `);

  // 2. Selipkan kotak sponsor In-Feed di urutan ke-8 (setelah 2 baris pertama)
  if (cards.length > 8) {
    cards.splice(8, 0, `
      <div id="sponsor-wrapper-infeed" class="hidden col-span-full my-2 w-full flex justify-center"></div>
    `);
  }

  // 3. Render ke layar
  grid.innerHTML = cards.join('');
  
  // 4. Panggil fungsi sponsor agar iklan langsung muncul
  applySponsors(); 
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

  if (toolId === 'merge') {
    box.innerHTML = `<p class="text-xs text-gray-500">Gunakan tombol panah naik/turun untuk mengatur urutan penggabungan file PDF.</p>`;
  } else if (['split', 'remove', 'extract'].includes(toolId)) {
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
  renderFileList();
}

function renderFileList() {
  document.getElementById('file-count').textContent = uploadedFiles.length;
  document.getElementById('file-list').innerHTML = uploadedFiles.map((f, i) => `
    <li class="flex justify-between items-center p-3 bg-white dark:bg-slate-800 rounded-lg border">
      <div class="flex items-center gap-3 truncate">
        ${activeTool.multiple ? `
          <div class="flex flex-col gap-1">
            <button onclick="moveFile(${i}, -1)" class="text-gray-400 hover:text-brand-red text-xs">▲</button>
            <button onclick="moveFile(${i}, 1)" class="text-gray-400 hover:text-brand-red text-xs">▼</button>
          </div>
        ` : ''}
        <span class="text-sm font-semibold truncate max-w-[200px] sm:max-w-xs">${f.name}</span>
        <span class="text-xs text-gray-400">(${(f.size/1024).toFixed(1)} KB)</span>
      </div>
      <button onclick="removeFile(${i})" class="text-red-500 hover:text-red-700 text-xs font-bold bg-red-50 px-2 py-1 rounded">Hapus</button>
    </li>
  `).join('');
}

function moveFile(index, dir) {
  if (index + dir < 0 || index + dir >= uploadedFiles.length) return;
  const temp = uploadedFiles[index];
  uploadedFiles[index] = uploadedFiles[index + dir];
  uploadedFiles[index + dir] = temp;
  renderFileList();
}

function removeFile(index) {
  uploadedFiles.splice(index, 1);
  if (uploadedFiles.length === 0) document.getElementById('ws-file-section').classList.add('hidden');
  else renderFileList();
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
    
    const sizeKB = (result.bytes.byteLength / 1024).toFixed(2);
    let metaText = `File siap diunduh (${sizeKB} KB)`;
    if (activeTool.id === 'merge') metaText = `${uploadedFiles.length} file PDF digabung menjadi ${sizeKB} KB`;
    
    document.getElementById('result-meta').textContent = metaText;
    document.getElementById('result-section').classList.remove('hidden');
    trackEvent('tool_success', activeTool.id);

    if (document.getElementById('auto-download').checked) {
      downloadResult();
    }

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
window.moveFile = moveFile;
