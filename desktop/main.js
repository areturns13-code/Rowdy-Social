// Rowdy Social — Mac desktop app (Electron). Loads the same website/ UI.
// No iPhone build here; Android is the Expo app (APK via EAS / Gradle).
const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const fs = require('fs');

function siteIndex() {
  const packaged = path.join(process.resourcesPath || '', 'website', 'index.html');
  if (app.isPackaged && fs.existsSync(packaged)) return packaged;
  return path.join(__dirname, '..', 'website', 'index.html');
}
function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 840, minWidth: 390, minHeight: 600,
    title: 'Rowdy Social', backgroundColor: '#000000',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadFile(siteIndex());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}
app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
