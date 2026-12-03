const { app, BrowserWindow, Menu, session } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 850,
    title: "KitaPDF Portable",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false, 
      contextIsolation: true
    }
  });

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Access-Control-Allow-Origin': ['*']
      }
    });
  });

  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}
  // TAMBAHKAN BARIS INI UNTUK MEMBUKA CONSOLE
  win.webContents.openDevTools();
  
  // Memuat file UI lokal (offline)
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
Menu.setApplicationMenu(null);

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
