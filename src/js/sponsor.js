export const SPONSOR_SLOTS = ['top', 'infeed', 'sidebar', 'result'];
let runtimeConfig = null;

// GANTI URL INI DENGAN URL RAW GITHUB SPONSOR.JSON ANDA
const DEFAULT_REMOTE_JSON = 'https://raw.githubusercontent.com/username-anda/KitaPDF-Desktop/main/sponsor.json';

export function getSponsorConfig() {
  if (runtimeConfig) return runtimeConfig;
  const savedUrl = localStorage.getItem('kitapdf_remote_sponsor_url') || DEFAULT_REMOTE_JSON;
  return { remoteJsonUrl: savedUrl };
}

export async function syncRemoteSponsor() {
  const cfg = getSponsorConfig();
  if (!cfg.remoteJsonUrl || !cfg.remoteJsonUrl.startsWith('http')) return;

  try {
    const url = cfg.remoteJsonUrl + (cfg.remoteJsonUrl.includes('?') ? '&' : '?') + '_t=' + Date.now();
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('Gagal fetch JSON');
    
    const data = await res.json();
    runtimeConfig = data;
    applySponsors();
  } catch (err) {
    console.warn('Gagal memuat sponsor remote (offline?):', err);
  }
}

export function applySponsors() {
  if (!runtimeConfig || runtimeConfig.active === false) {
    SPONSOR_SLOTS.forEach(id => document.getElementById(`sponsor-wrapper-${id}`)?.classList.add('hidden'));
    return;
  }

  const globalCfg = runtimeConfig.global || {};
  const slots = runtimeConfig.slots || {};

  SPONSOR_SLOTS.forEach(slotId => {
    const wrapper = document.getElementById(`sponsor-wrapper-${slotId}`);
    if (!wrapper) return;

    const slot = slots[slotId];
    if (!slot || slot.active === false) {
      wrapper.classList.add('hidden');
      return;
    }

    wrapper.classList.remove('hidden');
    
    if (slot.type === 'image' || slot.image) {
      const maxH = slot.height ? `max-height:${slot.height}px;` : 'max-height:300px;';
      wrapper.innerHTML = `
        <div class="w-full flex flex-col items-center gap-1">
          <span class="text-[10px] uppercase tracking-widest text-gray-400 font-semibold">Sponsor</span>
          <a href="${slot.link || globalCfg.url || '#'}" target="_blank" class="block w-full rounded-xl overflow-hidden border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:shadow-md transition">
            <img src="${slot.image}" alt="${slot.alt || 'Sponsor'}" class="sponsor-img" style="${maxH}width:auto;" />
          </a>
        </div>
      `;
    } else {
      wrapper.innerHTML = `
        <div class="w-full rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white p-4 shadow-sm flex flex-col items-center text-center gap-3">
          <div class="flex flex-col items-center gap-1">
            <span class="px-2 py-1 rounded-lg bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase">Mitra Sponsor</span>
            <p class="text-sm font-bold text-gray-900 mt-1">${slot.title || globalCfg.title || 'Rekomendasi Sponsor'}</p>
            <p class="text-xs text-gray-500">${slot.description || globalCfg.description || 'Dukung KitaPDF tetap gratis.'}</p>
          </div>
          <a href="${slot.link || globalCfg.url || '#'}" target="_blank" class="shrink-0 px-5 py-2 rounded-lg bg-gray-900 text-white text-xs font-bold hover:bg-gray-800">${slot.label || globalCfg.buttonLabel || 'Buka Sponsor'} ↗</a>
        </div>
      `;
    }
  });
}
