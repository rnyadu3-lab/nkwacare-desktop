'use strict';
// NkwaCare desktop: the hospital staff system (client.nkwacare.app, or a hospital's own address) in its own window.
// Everything NkwaCare does comes from the server, so every NkwaCare update shows here at once. This shell adds:
// a window and icon of its own, printing straight to the chosen receipt printer, and updates of the shell itself.
const path = require('path');
const { app, BrowserWindow, Menu, dialog, ipcMain, shell, session } = require('electron');
const settings = require('./settings');

let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch (_) { /* running unpackaged without it */ }

const isMac = process.platform === 'darwin';
let win = null; let cfg = settings.load();

// One NkwaCare window: opening it again brings the running one forward.
if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch (_) { return ''; } };
const home = () => cfg.address;
// Pages that may open inside the window: the chosen NkwaCare address, and Paystack checkout for payments.
function inside(url) {
  const h = hostOf(url);
  if (!h || !/^https:/i.test(url)) return false;
  return h === hostOf(home()) || h === 'checkout.paystack.com' || h.endsWith('.paystack.com') || h.endsWith('.paystack.co');
}

function offlinePage(err) {
  const html = `<!doctype html><meta charset="utf-8"><title>NkwaCare</title><style>body{font-family:system-ui,Segoe UI,Arial,sans-serif;background:#f4f7f6;color:#17211f;display:grid;place-items:center;height:100vh;margin:0}main{background:#fff;border:1px solid #dfe6e4;border-radius:16px;padding:2rem;max-width:420px;text-align:center}button{background:#0b5d57;color:#fff;border:0;border-radius:10px;padding:.7rem 1.2rem;font-weight:600;cursor:pointer}p{color:#4b5a57}</style><main><h1>Cannot reach NkwaCare</h1><p>Check the internet connection on this computer, then try again.</p><p style="font-size:.8rem">${String(err || '').replace(/[<>&]/g, '')}</p><button onclick="location.href='${home()}/'">Try again</button></main>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function createWindow() {
  const b = cfg.bounds || { width: 1360, height: 860 };
  win = new BrowserWindow({
    ...b, minWidth: 900, minHeight: 600, title: 'NkwaCare', backgroundColor: '#f4f7f6', show: false,
    icon: path.join(__dirname, '..', 'build', isMac ? 'icon.png' : 'icon.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
  });
  if (cfg.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.webContents.setUserAgent(`${win.webContents.getUserAgent()} NkwaCareDesktop/${app.getVersion()}`);
  win.loadURL(`${home()}/`);

  // Links elsewhere open in the normal browser; NkwaCare pages and payments stay here.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (inside(url) && hostOf(url) === hostOf(home())) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } } };
    if (/^https?:|^mailto:|^tel:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!inside(url) && !url.startsWith('data:')) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  win.webContents.on('did-fail-load', (_e, code, desc, url, isMain) => { if (isMain && code !== -3) win.loadURL(offlinePage(desc)); });

  const keep = () => { if (!win.isMaximized() && !win.isMinimized()) cfg.bounds = win.getBounds(); cfg.maximized = win.isMaximized(); settings.save(cfg); };
  win.on('resize', keep); win.on('move', keep); win.on('close', keep);
  win.on('closed', () => { win = null; });
}

// Printing: receipts go straight to the chosen printer when "Print without asking" is on; otherwise the usual dialog.
ipcMain.handle('nk:print', (event) => new Promise((resolve) => {
  const wc = event.sender;
  if (!inside(wc.getURL())) { resolve({ ok: false }); return; }
  const silent = !!(cfg.printWithoutAsking && cfg.receiptPrinter);
  wc.print({ silent, printBackground: true, deviceName: cfg.receiptPrinter || undefined }, (ok, why) => resolve({ ok, reason: ok ? null : why }));
}));
ipcMain.handle('nk:info', () => ({ version: app.getVersion(), platform: process.platform, printer: cfg.receiptPrinter || null, silent: !!cfg.printWithoutAsking }));

async function choosePrinter() {
  const printers = await win.webContents.getPrintersAsync();
  if (!printers.length) { dialog.showMessageBox(win, { type: 'info', message: 'No printers found on this computer.', detail: 'Install the receipt printer in Windows Settings or macOS System Settings, then try again.' }); return; }
  const list = printers.slice(0, 12);
  const r = await dialog.showMessageBox(win, {
    type: 'question', title: 'Receipt printer', message: 'Which printer should NkwaCare use for receipts and slips?',
    detail: `Now: ${cfg.receiptPrinter || 'ask each time'}`, buttons: [...list.map((p) => p.displayName || p.name), 'Ask each time', 'Cancel'], cancelId: list.length + 1, noLink: true,
  });
  if (r.response === list.length + 1) return;
  if (r.response === list.length) { cfg.receiptPrinter = ''; cfg.printWithoutAsking = false; settings.save(cfg); buildMenu(); return; }
  cfg.receiptPrinter = list[r.response].name;
  const q = await dialog.showMessageBox(win, { type: 'question', message: `Print to ${list[r.response].displayName || list[r.response].name} without asking?`, detail: 'Yes: receipts print at once. No: the print window opens with this printer chosen.', buttons: ['Yes, print at once', 'No, show the print window'], noLink: true });
  cfg.printWithoutAsking = q.response === 0; settings.save(cfg); buildMenu();
}

// Address: NkwaCare's own, or the hospital's own address (from Settings → Web address).
async function chooseAddress() {
  const r = await dialog.showMessageBox(win, {
    type: 'question', title: 'NkwaCare address', message: 'Which address should this computer open?', detail: `Now: ${home()}`,
    buttons: ['client.nkwacare.app (standard)', 'Our hospital\'s own address…', 'Cancel'], cancelId: 2, noLink: true,
  });
  if (r.response === 2) return;
  if (r.response === 0) { setAddress(settings.DEFAULTS.address); return; }
  const prompt = new BrowserWindow({ parent: win, modal: true, width: 460, height: 230, resizable: false, minimizable: false, title: 'Hospital address', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'prompt-preload.js'), contextIsolation: true, sandbox: true } });
  prompt.loadFile(path.join(__dirname, 'prompt.html'));
}
ipcMain.handle('nk:set-address', (_e, raw) => {
  const a = settings.cleanAddress(raw);
  if (!a) return { ok: false, error: 'Enter an address like ridge.nkwacare.app or portal.yourhospital.com.gh' };
  setAddress(a); return { ok: true };
});
function setAddress(a) { cfg.address = a; settings.save(cfg); if (win) win.loadURL(`${a}/`); buildMenu(); }

function buildMenu() {
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [
      { label: 'Home', accelerator: 'CmdOrCtrl+Shift+H', click: () => win && win.loadURL(`${home()}/`) },
      { label: 'Receipt printer…', click: choosePrinter },
      { label: 'NkwaCare address…', click: chooseAddress },
      { type: 'separator' },
      { label: 'Open in browser', click: () => win && shell.openExternal(win.webContents.getURL().startsWith('data:') ? home() : win.webContents.getURL()) },
      { type: 'separator' }, isMac ? { role: 'close' } : { role: 'quit', label: 'Exit' },
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'forceReload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
    { label: 'Help', submenu: [
      { label: 'Check for updates', click: () => checkUpdates(true) },
      { label: 'NkwaCare support', click: () => shell.openExternal('mailto:support@nkwacare.app') },
      { label: `About NkwaCare desktop ${app.getVersion()}`, enabled: false },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Updates of this desktop shell (NkwaCare itself updates from the server). Downloaded quietly, installed on restart.
function checkUpdates(byHand) {
  if (!autoUpdater || !app.isPackaged) { if (byHand) dialog.showMessageBox(win, { message: 'Updates are checked in the installed app.' }); return; }
  autoUpdater.checkForUpdates().then((r) => {
    if (byHand && (!r || !r.updateInfo || r.updateInfo.version === app.getVersion())) dialog.showMessageBox(win, { message: 'NkwaCare is up to date.' });
  }).catch((e) => { if (byHand) dialog.showMessageBox(win, { type: 'warning', message: 'Could not check for updates.', detail: String(e.message || e) }); });
}
function setupUpdates() {
  if (!autoUpdater || !app.isPackaged) return;
  autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-downloaded', async (info) => {
    const r = await dialog.showMessageBox(win, { type: 'info', message: `NkwaCare desktop ${info.version} is ready.`, detail: 'Restart now to use it, or it installs the next time NkwaCare closes.', buttons: ['Restart now', 'Later'], noLink: true });
    if (r.response === 0) autoUpdater.quitAndInstall();
  });
  checkUpdates(false);
  setInterval(() => checkUpdates(false), 4 * 3600 * 1000);
}

app.whenReady().then(() => {
  // Camera (ID and document scanning), notifications and clipboard for NkwaCare pages only.
  session.defaultSession.setPermissionRequestHandler((wc, permission, done) => {
    done(inside(wc.getURL()) && ['media', 'notifications', 'clipboard-sanitized-write', 'clipboard-read', 'fullscreen'].includes(permission));
  });
  buildMenu(); createWindow(); setupUpdates();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (!isMac) app.quit(); });
// No other code runs in NkwaCare windows: block any attempt to attach webviews.
app.on('web-contents-created', (_e, wc) => { wc.on('will-attach-webview', (e) => e.preventDefault()); });
