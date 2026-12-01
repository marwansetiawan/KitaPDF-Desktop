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
    const link = slot.link || globalCfg.url || '#';
    const title = slot.title || globalCfg.title || 'Rekomendasi Mitra Sponsor KitaPDF';
    const desc = slot.description || globalCfg.description || 'Dukung pengembangan KitaPDF tetap 100% gratis.';
    const label = slot.label || globalCfg.buttonLabel || 'Buka Sponsor';

    // Jika tipe berupa gambar
    if (slot.type === 'image' || slot.image) {
      const maxH = slot.height ? `max-height:${slot.height}px;` : 'max-height:250px;';
      wrapper.innerHTML = `
        <div class="w-full flex flex-col items-center gap-1">
          <span class="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-1">Sponsor</span>
          <a href="${link}" target="_blank" class="block w-full rounded-xl overflow-hidden border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:shadow-md transition">
            <img src="${slot.image}" alt="${slot.alt || 'Sponsor'}" class="sponsor-img" style="${maxH}width:auto;" />
          </a>
        </div>
      `;
      return;
    }

    // Desain Khusus V5 (Teks Card)
    if (slotId === 'top') {
      wrapper.innerHTML = `
        <div class="w-full flex flex-col items-center">
          <span class="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-1">Sponsor</span>
          <div class="w-full rounded-2xl border border-gray-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div class="flex items-center gap-3 text-center sm:text-left">
              <div class="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
              </div>
              <div>
                <p class="text-xs sm:text-sm font-bold text-gray-800 dark:text-slate-100">${title}</p>
                <p class="text-[11px] text-gray-500">${desc}</p>
              </div>
            </div>
            <a href="${link}" target="_blank" class="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold">${label} ↗</a>
          </div>
        </div>
      `;
    } else if (slotId === 'infeed') {
      wrapper.innerHTML = `
        <div class="w-full flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-r from-amber-50/90 via-white to-amber-50/90 dark:from-slate-900 dark:via-slate-800/90 dark:to-slate-900 shadow-sm my-2">
          <div class="flex items-center gap-3 text-center sm:text-left">
            <span class="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase tracking-wider shrink-0">Sponsor</span>
            <div>
              <p class="text-xs sm:text-sm font-bold text-gray-900 dark:text-white">${title}</p>
              <p class="text-[11px] text-gray-500 dark:text-slate-400">${desc}</p>
            </div>
          </div>
          <a href="${link}" target="_blank" class="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold">${label} →</a>
        </div>
      `;
    } else if (slotId === 'sidebar') {
      wrapper.innerHTML = `
        <div class="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200/80 dark:border-slate-800 p-4 shadow-sm flex flex-col items-center">
          <span class="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-2">Sponsor</span>
          <div class="w-full rounded-xl border border-gray-100 dark:border-slate-700 bg-[#F5F5FA] dark:bg-slate-800/70 flex flex-col items-center justify-center p-5 text-center space-y-2.5">
            <span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">Mitra Sponsor</span>
            <p class="text-xs font-bold text-gray-800 dark:text-white">${title}</p>
            <p class="text-[11px] text-gray-500">${desc}</p>
            <a href="${link}" target="_blank" class="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold mt-1">${label} ↗</a>
          </div>
        </div>
      `;
    } else {
      // Result slot
      wrapper.innerHTML = `
        <div class="w-full flex flex-col items-center">
          <span class="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-1">Sponsor</span>
          <div class="w-full rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 flex flex-col items-center justify-center p-4 text-center shadow-sm space-y-2.5">
            <p class="text-xs font-extrabold text-gray-800 dark:text-white">${title}</p>
            <p class="text-[11px] text-gray-500 leading-relaxed">${desc}</p>
            <a href="${link}" target="_blank" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold">${label} ↗</a>
          </div>
        </div>
      `;
    }
  });
}
