// عامل الخدمة: الملفات الثابتة تُفتح فوراً من النسخة المحفوظة وتُحدَّث في الخلفية (فتح سريع حتى مع إنترنت ضعيف)
// الصفحة الرئيسية: من الشبكة أولاً (3 ثوانٍ) ثم النسخة المحفوظة. البيانات لا تُخزَّن أبداً.
const CACHE = 'hr-app-v6';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const put = (key, r) => { if (r && r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(key, c)); } return r; };
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    const m = url.pathname.match(/(plan|car|bio)\.html$/); const page = m ? m[0] : 'index.html';
    const net = fetch(req, { cache: 'no-cache' }).then((r) => put(page, r));
    e.respondWith(Promise.race([net, new Promise((res) => setTimeout(() => caches.match(page).then((c) => c && res(c)), 3000))])
      .catch(() => caches.match(page)));
    return;
  }
  if (/\.apk$/.test(url.pathname)) return;
  // باقي الملفات: من المحفوظ فوراً، مع تحديث في الخلفية
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req, { cache: 'no-cache' }).then((r) => put(req, r)).catch(() => hit);
    return hit || net;
  }));
});
