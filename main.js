const { app, BrowserWindow, Menu, session, shell } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 850,
    minWidth: 900,
    minHeight: 650,
    title: 'KitaPDF Portable',
    icon: path.join(__dirname, 'src', 'assets', 'kitapdf-icon.ico'),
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

  // Buka tautan eksternal (sponsor, mailto, wa.me) di browser default sistem, bukan jendela Electron baru
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:|mailto:)/i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Cegah navigasi tidak sengaja (mis. saat drop file di luar dropzone)
  win.webContents.on('will-navigate', (event, url) => {
    const appUrl = `file://${path.join(__dirname, 'src', 'index.html')}`;
    if (!url.startsWith(appUrl)) {
      event.preventDefault();
      if (/^(https?:|mailto:)/i.test(url)) {
        shell.openExternal(url);
      }
    }
  });

  if (!app.isPackaged) win.webContents.openDevTools();

  const loadOptions = app.isPackaged ? {} : { query: { commerceTest: '1' } };
  win.loadFile(path.join(__dirname, 'src', 'index.html'), loadOptions);
}

Menu.setApplicationMenu(null);

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
