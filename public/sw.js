// عامل خدمة الواجهة الجديدة، نطاقه هذا المجلد فقط (/v3/) فلا يتداخل مع النظام الحالي.
// الصفحة: من الشبكة أولاً ثم المحفوظ. الملفات الثابتة: من المحفوظ ثم تحديث بالخلفية. بيانات القاعدة لا تُخزَّن أبداً.
const CACHE = 'hr-v3-' + '3.24.1';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/config.js', 'js/i18n.js', 'js/rules.js', 'js/ui.js', 'js/api.js', 'js/docscan.js', 'js/hrx.js', 'js/xlsx-worker.js', 'js/app.js', 'img/logo.jpg', 'img/mark-64.png', 'img/mark-192.png', 'help/login.jpg', 'help/attendance.jpg', 'help/submit.jpg', 'help/myinfo.jpg',
  'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-500.woff2', 'fonts/plex-arabic-700.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('hr-v3-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const scope = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scope) || url.pathname.endsWith('version.json')) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put('index.html', c)); } return r; })
      .catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});

// إشعارات تصل والتطبيق مغلق (Web Push)
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (er) { d = { title: 'نظام الموارد البشرية', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'نظام الموارد البشرية', { body: d.body || '', icon: 'img/mark-192.png', badge: 'img/mark-192.png', dir: 'rtl', lang: 'ar', tag: 'hr-' + (d.view || 'note'), renotify: true, vibrate: [120, 60, 120], data: { view: d.view || '' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL('./' + (e.notification.data && e.notification.data.view ? '?v=' + e.notification.data.view : ''), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => { for (const c of cs) { if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); } } return self.clients.openWindow(url); }));
});
