// src/js/tracker.js
const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbzmB201EeFor67KwEw3-m0Vh_fuwbWjVktgIxD16HJMESIJOYz3MD55A26IlzT6ylck5w/exec';

function getUserId() {
  let uid = localStorage.getItem('kitapdf_uid');
  if (!uid) {
    uid = 'user_' + Math.random().toString(36).substr(2, 9);
    localStorage.setItem('kitapdf_uid', uid);
  }
  return uid;
}

function getOS() {
  const ua = navigator.userAgent;
  if (ua.indexOf("Win") !== -1) return "Windows";
  if (ua.indexOf("Mac") !== -1) return "MacOS";
  if (ua.indexOf("Linux") !== -1) return "Linux";
  return "Unknown";
}

export function trackEvent(eventName, toolName = '-') {
  if (!WEB_APP_URL || WEB_APP_URL.includes('URL_DARI_GOOGLE_SCRIPT')) return;

  const payload = {
    event: eventName,
    tool: toolName,
    os: getOS(),
    uid: getUserId(),
    version: '6.0.0'
  };

  fetch(WEB_APP_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }
  }).catch(() => { /* Abaikan jika offline */ });
}

// === SISTEM DETAK JANTUNG (HEARTBEAT) ===
// Kirim sinyal "Online" setiap 3 menit
setInterval(() => {
  trackEvent('heartbeat');
}, 3 * 60 * 1000); // 3 menit = 180.000 ms
