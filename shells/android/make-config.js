// يكتب capacitor.config.json من shell.json: إن ضُبط appUrl يفتح التطبيق الرابط المستضاف فتصله التحديثات تلقائياً.
const fs = require('fs');
const shell = JSON.parse(fs.readFileSync(__dirname + '/../desktop/shell.json', 'utf8'));
const cfg = { appId: 'com.nbtel.bonline.hr', appName: 'الموارد البشرية', webDir: 'www', android: { allowMixedContent: false, webContentsDebuggingEnabled: false } };
let host = null;
try { const u = new URL(shell.appUrl); if (u.protocol === 'https:') host = u.host; } catch (e) {}
if (host) cfg.server = { url: shell.appUrl, allowNavigation: [host], cleartext: false };
fs.writeFileSync(__dirname + '/capacitor.config.json', JSON.stringify(cfg, null, 2));
console.log('appUrl:', host ? shell.appUrl : '(النسخة المحفوظة داخل التطبيق)');
