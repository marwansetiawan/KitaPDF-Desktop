const { app, BrowserWindow, Menu, session } = require('electron');
const path = require('path');

function createWindow() {
  // 1. Jendela (win) DIBUAT DI SINI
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

  // 2. BUKA DEVTOOLS (Harus di DALAM fungsi createWindow, setelah win dibuat)
  win.webContents.openDevTools();

  // 3. LOAD FILE
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

Menu.setApplicationMenu(null);

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
