import { TOOLS, getTool, CATEGORIES } from './tools.js';
import { syncRemoteSponsor, applySponsors } from './sponsor.js';
import { commerce } from './commerce.js';
import {
  getAnalyticsConsent,
  isAnalyticsConfigured,
  setAnalyticsConsent,
  trackEvent
} from './tracker.js';

let activeTool = null;
let uploadedFiles = [];
let latestResult = null;
let currentCategory = 'all';
const esignPreview = { /* ... sama kayak aslinya ... */ };
const cropPreview = { /* ... sama kayak aslinya ... */ };

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const colors = { error: 'bg-red-600 text-white', success: 'bg-emerald-600 text-white', info: 'bg-gray-900 dark:bg-slate-800 text-white border border-gray-700' };
  const el = document.createElement('div');
  el.className = `px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-semibold transition-opacity duration-300 ${colors[type] || colors.info}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 3500);
}

function initTheme() {
  const saved = localStorage.getItem('kitapdf_theme');
  if (saved === 'dark') document.documentElement.classList.add('dark');
  const btn = document.getElementById('dark-mode-btn');
  if (btn) btn.textContent = document.documentElement.classList.contains('dark') ? '☀️' : '🌙';
}

function initApp() {
  initTheme();
  initAnalyticsConsent();
  ['total-tools-nav', 'total-tools-hero', 'total-tools-about'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = TOOLS.length;
  });

  renderCategories();
  renderTools();
  document.getElementById('search-input')?.addEventListener('input', renderTools);
  setupDropzone();
  setupCommerceTestUi();

  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  syncRemoteSponsor().then(() => applySponsors());
  trackEvent('app_launched');
}

function setupCommerceTestUi() {
  if (!commerce.isTestMode()) return;
  const openButton = document.getElementById('commerce-open');
  const modal = document.getElementById('commerce-modal');
  const region = document.getElementById('commerce-region');
  const status = document.getElementById('commerce-test-status');
  const providerLabel = document.getElementById('commerce-provider-label');
  if (!openButton || !modal || !region || !status || !providerLabel) return;

  openButton.classList.remove('hidden');
  const updateStatus = () => { status.textContent = commerce.isNoAdsActive() ? 'TEST: No Ads aktif. Tidak ada pembayaran sungguhan.' : 'TEST: No Ads belum aktif.'; };
  const updateProvider = () => { providerLabel.textContent = region.value === 'ID' ? 'Indonesia · Midtrans Sandbox' : 'International · Lemon Squeezy'; };
  const closeModal = () => modal.classList.add('hidden');

  openButton.addEventListener('click', () => { updateStatus(); updateProvider(); modal.classList.remove('hidden'); });
  document.getElementById('commerce-close')?.addEventListener('click', closeModal);
  modal.addEventListener('click', event => { if (event.target === modal) closeModal(); });
  region.addEventListener('change', updateProvider);
  document.getElementById('commerce-test-purchase')?.addEventListener('click', () => {
    const provider = region.value === 'ID' ? 'midtrans' : 'lemon-squeezy';
    commerce.activateTestPurchase(provider);
    applySponsors();
    updateStatus();
    showToast(`Simulasi ${providerLabel.textContent}: No Ads aktif untuk tes lokal.`, 'success');
  });
  document.getElementById('commerce-test-donation')?.addEventListener('click', () => showToast('Simulasi donasi saja—tidak ada pembayaran yang diproses.', 'info'));
  document.getElementById('commerce-test-reset')?.addEventListener('click', () => { commerce.clearTestPurchase(); applySponsors(); updateStatus(); showToast('Status No Ads simulasi sudah direset.', 'info'); });
}

function initAnalyticsConsent() {
  localStorage.removeItem('kitapdf_uid');
  const banner = document.getElementById('analytics-consent');
  const settings = document.getElementById('analytics-settings');
  const separator = document.getElementById('analytics-settings-separator');
  const accept = document.getElementById('analytics-accept');
  const decline = document.getElementById('analytics-decline');

  if (!isAnalyticsConfigured()) { settings?.classList.add('hidden'); separator?.classList.add('hidden'); banner?.classList.add('hidden'); return; }
  settings?.classList.remove('hidden'); separator?.classList.remove('hidden');
  if (getAnalyticsConsent() === 'granted' || getAnalyticsConsent() === 'denied') { banner?.classList.add('hidden'); } else { banner?.classList.remove('hidden'); }

  settings?.addEventListener('click', () => banner?.classList.remove('hidden'));
  accept?.addEventListener('click', () => { setAnalyticsConsent('granted'); banner?.classList.add('hidden'); });
  decline?.addEventListener('click', () => { setAnalyticsConsent('denied'); banner?.classList.add('hidden'); });
}

function renderCategories() {
  const bar = document.getElementById('category-bar');
  if (!bar) return;
  bar.innerHTML = CATEGORIES.map(c => `
    <button onclick="filterCategory('${c.id}')" class="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors ${currentCategory === c.id ? 'bg-gray-900 text-white dark:bg-brand-red' : 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-200 hover:border-gray-300'}">
      ${c.label} ${c.id === 'all' ? `(${TOOLS.length})` : ''}
    </button>
  `).join('');
}

function filterCategory(cat) { currentCategory = cat; renderCategories(); renderTools(); }

function renderTools() {
  const grid = document.getElementById('tools-grid');
  if (!grid) return;
  const searchInput = document.getElementById('search-input');
  const query = searchInput ? searchInput.value.trim().toLowerCase() : '';

  const filtered = TOOLS.filter(t => (currentCategory === 'all' || t.category === currentCategory) && (t.title.toLowerCase().includes(query) || t.desc.toLowerCase().includes(query)));

  if (filtered.length === 0) { grid.innerHTML = `<p class="col-span-full text-center text-gray-500 py-10">No tools found.</p>`; return; }

  const cards = filtered.map(t => `
    <button onclick="openTool('${t.id}')" class="tool-card relative bg-white dark:bg-slate-900 p-6 rounded-2xl border border-gray-200/80 dark:border-slate-800 text-left focus:outline-none">
      ${t.badge ? `<span class="absolute top-4 right-4 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-red-950 text-brand-red border border-red-100 dark:border-red-900">${t.badge}</span>` : ''}
      <div class="w-12 h-12 rounded-xl bg-gray-50 dark:bg-slate-800 flex items-center justify-center text-3xl mb-4">${t.icon}</div>
      <h3 class="text-lg font-bold text-gray-900 dark:text-white mb-1">${t.title}</h3>
      <p class="text-sm text-gray-500 dark:text-slate-400 leading-relaxed line-clamp-2">${t.desc}</p>
    </button>
  `);

  if (cards.length > 8 && currentCategory === 'all' && !query) cards.splice(8, 0, `<div id="sponsor-wrapper-infeed" class="hidden col-span-full my-2 w-full flex justify-center"></div>`);

  grid.innerHTML = cards.join('');
  applySponsors();
}

function openTool(id) {
  activeTool = getTool(id);
  if (!activeTool) return;

  if (activeTool.id !== 'esign') clearEsignDocumentPreview().catch(error => showToast(`Unable to close the E-Sign preview: ${error.message}`, 'error'));
  if (activeTool.id !== 'crop') clearCropDocumentPreview().catch(error => showToast(`Unable to close the Crop PDF preview: ${error.message}`, 'error'));
  
  uploadedFiles = []; latestResult = null;

  document.getElementById('home-view').classList.add('hidden');
  document.getElementById('workspace-view').classList.remove('hidden');
  document.getElementById('ws-title').textContent = activeTool.title;
  document.getElementById('ws-desc').textContent = activeTool.desc;
  document.getElementById('ws-icon').textContent = activeTool.icon;
  document.getElementById('btn-label').textContent = activeTool.title;
  
  const processingLabel = document.getElementById('ws-processing-label');
  if (processingLabel) {
    processingLabel.textContent = ['ai-summary', 'translate-pdf'].includes(activeTool.id) ? 'Local extraction; BYOK sends text to your selected AI provider' : '100% Processed Locally on Your Device';
  }

  const fi = document.getElementById('file-input');
  fi.accept = activeTool.accept; fi.multiple = !!activeTool.multiple; fi.value = '';

  document.getElementById('ws-file-section').classList.add('hidden');
  document.getElementById('result-section').classList.add('hidden');
  document.getElementById('progress-wrapper').classList.add('hidden');
  document.getElementById('ws-options').classList.add('hidden');

  // --- INI PERBAIKANNYA ---
  if (activeTool.directEditor && activeTool.id !== 'edit-pdf') {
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

// Fungsi raksasa renderOptions lu taruh di sini...
function renderOptions(toolId) {
   // (SILAKAN COPY-PASTE KODE renderOptions LU YANG ASLI DI SINI)
   // Kalau lu udah punya di file lu, biarin aja. Yang penting kodenya jangan dihapus.
   // Gua sengaja nggak tulis full di sini biar nggak kepanjangan, TAPI PASTIKAN FUNGSI INI ADA DI FILE LU.
}

// Lanjut ke bawah: setupSignaturePad, setupCropPlacement, handleFiles, runTool, dll.
// PASTIKAN SEMUA FUNGSI TERSEBUT ADA DI DALAM FILE LU.
