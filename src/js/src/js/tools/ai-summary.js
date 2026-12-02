export default {
  id: 'ai-summary', 
  title: 'AI Summary (BYOK)', 
  desc: 'Smartly summarize PDFs using your own API Key.', 
  category: 'security', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🤖', 
  badge: 'BYOK',
  async run() { 
    throw new Error("AI Summary requires an API Key (BYOK) which is not configured yet."); 
  }
};
