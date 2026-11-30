const { app, BrowserWindow, Menu, session } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 850,
    title: "KitaPDF Portable",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false, // Demi keamanan data user
      contextIsolation: true
    }
  });

  // Trik agar Electron mau mengambil data JSON Sponsor dari GitHub (Bypass CORS)
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Access-Control-Allow-Origin': ['*']
      }
    });
  });

  // Memuat file UI lokal (offline)
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

// Matikan menu bar bawaan Electron
Menu.setApplicationMenu(null);

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});