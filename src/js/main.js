import { TOOLS, getTool, CATEGORIES } from './tools.js';
import { syncRemoteSponsor, applySponsors } from './sponsor.js';
import { trackEvent } from './tracker.js'; // <-- TAMBAHKAN BARIS INI
import { TOOLS, getTool, CATEGORIES } from './tools.js';
import { syncRemoteSponsor, applySponsors } from './sponsor.js';

let activeTool = null;
let uploadedFiles = [];
let latestResult = null;
let currentCategory = 'all';

function initApp() {
  renderCategories();
  renderTools();
  setupDropzone();
  syncRemoteSponsor();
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
    grid.innerHTML = `<p class="col-span-full text-center text-gray-500">Tidak ada alat ditemukan.</p>`;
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

  document.getElementById('dropzone').classList.remove('hidden');
  document.getElementById('ws-file-section').classList.add('hidden');
  document.getElementById('result-section').classList.add('hidden');
  document.getElementById('progress-wrapper').classList.add('hidden');
  
  window.scrollTo(0, 0);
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
  
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('border-brand-red'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('border-brand-red'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault(); dz.classList.remove('border-brand-red');
    handleFiles(e.dataTransfer.files);
  });
}

async function handleFiles(fileList) {
  const files = Array.from(fileList);
  if (!files.length) return;

  for (const f of files) {
    const buffer = await f.arrayBuffer();
    uploadedFiles.push({ name: f.name, type: f.type, buffer, size: f.size });
  }

  document.getElementById('ws-file-section').classList.remove('hidden');
  document.getElementById('file-count').textContent = uploadedFiles.length;
  document.getElementById('file-list').innerHTML = uploadedFiles.map((f, i) => `
    <li class="flex justify-between items-center p-3 bg-white dark:bg-slate-800 rounded-lg border">
      <span class="text-sm font-semibold truncate">${f.name} (${(f.size/1024).toFixed(1)} KB)</span>
      <button onclick="removeFile(${i})" class="text-red-500 hover:text-red-700 text-sm">Hapus</button>
    </li>
  `).join('');
}

function removeFile(index) {
  uploadedFiles.splice(index, 1);
  document.getElementById('file-count').textContent = uploadedFiles.length;
  if (uploadedFiles.length === 0) document.getElementById('ws-file-section').classList.add('hidden');
  else handleFiles([]);
}

async function runTool() {
  if (!activeTool || uploadedFiles.length === 0) return;
  
  const btn = document.getElementById('process-btn');
  const spinner = document.getElementById('btn-spinner');
  const label = document.getElementById('btn-label');
  
  btn.disabled = true;
  spinner.classList.remove('hidden');
  label.textContent = 'Memproses...';
  document.getElementById('result-section').classList.add('hidden');
  document.getElementById('progress-wrapper').classList.remove('hidden');

  try {
    const result = await activeTool.run({
      files: uploadedFiles,
      options: {},
      onProgress: (pct) => updateProgress(pct)
    });
    
    latestResult = result;
    updateProgress(100);
    document.getElementById('result-meta').textContent = `File siap: ${result.name || 'hasil.pdf'}`;
    document.getElementById('result-section').classList.remove('hidden');
  } catch (err) {
    alert('Gagal memproses: ' + err.message);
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

function showToast(msg) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `px-4 py-3 rounded-xl text-white font-bold text-sm shadow-lg transition-all bg-gray-800`;
  toast.textContent = msg;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

initApp();

window.filterCategory = filterCategory;
window.openTool = openTool;
window.goHome = goHome;
window.runTool = runTool;
window.downloadResult = downloadResult;
window.toggleDarkMode = toggleDarkMode;
window.removeFile = removeFile;
