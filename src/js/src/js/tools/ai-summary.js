export default {
  id: 'ai-summary', title: 'AI Summary (BYOK)', desc: 'Ringkas PDF cerdas via API Key pribadi.', category: 'security', multiple: false, accept: 'application/pdf', icon: '🤖', badge: 'BYOK',
  async run() { throw new Error("Fitur AI Summary memerlukan API Key (BYOK) yang belum dikonfigurasi."); }
};
