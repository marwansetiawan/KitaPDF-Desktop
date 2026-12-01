// GANTI DENGAN URL DARI GOOGLE APPS SCRIPT ANDA
const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbzmB201EeFor67KwEw3-m0Vh_fuwbWjVktgIxD16HJMESIJOYz3MD55A26IlzT6ylck5w/exec';

// Buat ID anonim unik untuk tiap pengguna jika belum ada
function getUserId() {
  let uid = localStorage.getItem('kitapdf_uid');
  if (!uid) {
    uid = 'user_' + Math.random().toString(36).substr(2, 9);
    localStorage.setItem('kitapdf_uid', uid);
  }
  return uid;
}

// Deteksi OS pengguna
function getOS() {
  const userAgent = navigator.userAgent;
  if (userAgent.indexOf("Win") != -1) return "Windows";
  if (userAgent.indexOf("Mac") != -1) return "MacOS";
  if (userAgent.indexOf("Linux") != -1) return "Linux";
  return "Unknown";
}

// Fungsi utama untuk mengirim data ke Google Sheets
export function trackEvent(eventName, toolName = '-') {
  if (!WEB_APP_URL || WEB_APP_URL.includes('URL_DARI_GOOGLE_SCRIPT')) {
    console.warn("URL Tracker belum disetup di tracker.js");
    return;
  }

  const payload = {
    event: eventName,
    tool: toolName,
    os: getOS(),
    uid: getUserId(),
    version: '6.0.0'
  };

  // Kirim data secara diam-diam (background) tanpa mengganggu aplikasi
  fetch(WEB_APP_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: { 'Content-Type': 'text/plain;charset=utf-8' } // text/plain untuk menghindari CORS preflight
  }).catch(() => {
    // Abaikan error jika pengguna sedang offline
  });
}
