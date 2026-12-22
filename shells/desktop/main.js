// غلاف الحاسوب: يفتح الواجهة من الرابط المستضاف (فتصله التحديثات تلقائياً)،
// وإن لم يُضبط الرابط أو تعذّر الوصول إليه يفتح النسخة المحفوظة داخل البرنامج.
'use strict';
const { app, BrowserWindow, shell, dialog, net, session } = require('electron');
const path = require('path');
const cfg = require('./shell.json');
const VERSION = require('./package.json').version;
const SUPABASE = 'https://bgrhqvjnftfiuctjubft.supabase.co';
const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJncmhxdmpuZnRmaXVjdGp1YmZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5MTM2NDEsImV4cCI6MjEwODQ4OTY0MX0.S-ApM_xG91E14ettfkFBukv0WnDs9SJ6eyL92-scqXo';

function appOrigin() {
  try { const u = new URL(cfg.appUrl); return u.protocol === 'https:' ? u.origin : null; } catch (e) { return null; }
}

function isNewer(a, b) {
  const pa = String(a).split(/[.-]/).map(n => parseInt(n, 10) || 0), pb = String(b).split(/[.-]/).map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
  return false;
}

async function checkShellUpdate(win) {
  if (!cfg.releaseCheck) return;
  try {
    const res = await net.fetch(SUPABASE + '/rest/v1/rpc/hr_release', { method: 'POST', headers: { apikey: ANON, Authorization: 'Bearer ' + ANON, 'Content-Type': 'application/json' }, body: '{}' });
    const r = await res.json();
    const ver = r && (r.desktop_version || r.version);
    const url = r && (r.desktop || r.exe);
    if (!ver || !url || !isNewer(ver, VERSION) || !/^https:\/\/(github\.com|[a-z0-9-]+\.pages\.dev)\//.test(url)) return;
    const { response } = await dialog.showMessageBox(win, { type: 'info', buttons: ['تنزيل', 'لاحقاً'], defaultId: 0, cancelId: 1, title: 'تحديث متوفر', message: 'يوجد إصدار أحدث من البرنامج (' + ver + '). هل تريد تنزيله؟' });
    if (response === 0) shell.openExternal(url);
  } catch (e) { /* بلا اتصال: نتجاهل */ }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 380, minHeight: 600, title: 'نظام الموارد البشرية', backgroundColor: '#f3f5f8', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: true }
  });
  const origin = appOrigin();
  const local = path.join(__dirname, 'app', 'index.html');

  // لا تنقّل إلا داخل الواجهة نفسها، وأي رابط خارجي يفتح في المتصفح
  win.webContents.on('will-navigate', (e, url) => {
    const ok = url.startsWith('file://') || (origin && url.startsWith(origin + '/'));
    if (!ok) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  // يُسمح فقط للنظام نفسه بالإشعارات والموقع (لتسجيل الحضور)، وكل شيء آخر مرفوض
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => {
    const from = String((details && details.requestingUrl) || wc.getURL() || '');
    cb(!!origin && from.startsWith(origin + '/') && (perm === 'notifications' || perm === 'geolocation'));
  });
  session.defaultSession.setPermissionCheckHandler((wc, perm, reqOrigin) => !!origin && reqOrigin === origin && (perm === 'notifications' || perm === 'geolocation'));

  if (origin) {
    win.loadURL(cfg.appUrl).catch(() => win.loadFile(local));
    win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => { if (isMain && !String(url).startsWith('file://')) win.loadFile(local); });
  } else {
    win.loadFile(local);
  }
  win.webContents.once('did-finish-load', () => checkShellUpdate(win));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}
