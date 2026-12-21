// أزرار «الخطط والاستراحات» و«معلومات سيارتي» داخل نظام الموارد البشرية — تظهر بعد تسجيل الدخول فقط
(function () {
  function logged() {
    try { return !!localStorage.getItem('hr.cloud.token'); } catch (e) { return false; }
  }
  function loginScreen() {
    var r = document.getElementById('root');
    return !r || !!r.querySelector('input[type=password]');
  }
  var BTN = 'display:block;margin-top:8px;color:#fff;font-weight:700;font-size:15px;line-height:1;font-family:inherit;padding:13px 18px;border-radius:999px;text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.25);text-align:center';
  // زر «الحضور بالبصمة» للموارد البشرية فقط (يتحقق الخادم من الصلاحية)
  var hrTok = null, hrOk = false, hrBusy = false;
  function checkHr() {
    var t = ''; try { t = localStorage.getItem('hr.cloud.token') || ''; } catch (e) {}
    if (!t) { hrTok = null; hrOk = false; return; }
    if (t === hrTok || hrBusy) return;
    hrBusy = true;
    var c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {}
    var url = ((c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co').replace(/\/$/, ''), key = (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o';
    fetch(url + '/rest/v1/rpc/hr_bio_can', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: t }) })
      .then(function (r) { return r.ok ? r.json() : false; })
      .then(function (v) { hrOk = v === true; hrTok = t; hrBusy = false; var b = document.getElementById('hrExtraBtns'); if (b) b.remove(); tick(); })
      .catch(function () { hrBusy = false; });
  }
  function tick() {
    checkHr();
    var box = document.getElementById('hrExtraBtns'), show = logged() && !loginScreen();
    if (show && !box) {
      box = document.createElement('nav');
      box.id = 'hrExtraBtns'; box.setAttribute('aria-label', 'صفحات إضافية');
      box.setAttribute('style', 'position:fixed;left:16px;bottom:16px;z-index:99999');
      var a = document.createElement('a'); a.href = 'plan.html'; a.textContent = 'الخطط والتقييم'; a.setAttribute('style', BTN + ';background:#e0702a');
      var c = document.createElement('a'); c.href = 'car.html'; c.textContent = 'معلومات سيارتي'; c.setAttribute('style', BTN + ';background:#2e6db4');
      var f = document.createElement('a'); f.href = 'bio.html'; f.textContent = 'الحضور بالبصمة'; f.setAttribute('style', BTN + ';background:#1f8a4c');
      if (hrOk) box.appendChild(f);
      box.appendChild(a); box.appendChild(c); document.body.appendChild(box);
    } else if (!show && box) box.remove();
  }
  setInterval(tick, 1500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick); else tick();
})();

// إلزام كل موظف بإضافة بريده الإلكتروني ورقم موبايل ثانٍ (نافذة لا تُغلق حتى يُحفظا)
(function () {
  var CFG = (function () { var c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {} return { url: (c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co', key: (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o' }; })();
  function tok() { try { return localStorage.getItem('hr.cloud.token') || ''; } catch (e) { return ''; } }
  function api(fn, args) {
    args = args || {}; args.p_token = tok();
    return fetch(CFG.url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify(args) })
      .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {} if (!r.ok) throw new Error(((j && (j.message || j.error)) || t || ('HTTP ' + r.status)).replace(/^.*HR_[A-Z0-9]+:\s*/, '')); return j; }); });
  }
  var next = 0, done = false, open = false;
  function onLogin() { var r = document.getElementById('root'); return !r || !!r.querySelector('input[type=password]'); }
  function show(info) {
    if (open) return; open = true;
    var o = document.createElement('div');
    o.id = 'hrContactGate'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'hcgT');
    o.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;background:rgba(14,26,43,.94);display:grid;place-items:center;padding:16px;direction:rtl;font-family:inherit');
    o.innerHTML = '<form style="background:#fff;color:#10213a;border-radius:14px;padding:22px;max-width:440px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,.4)" novalidate>' +
      '<h2 id="hcgT" style="margin:0 0 6px;font-size:22px">أكمل معلومات التواصل</h2>' +
      '<p style="margin:0 0 14px;color:#4a5b72;font-size:14px">مطلوب من جميع الموظفين بقرار الموارد البشرية. لا يمكن متابعة استخدام النظام قبل الحفظ.</p>' +
      '<label for="hcgE" style="display:block;font-weight:700;font-size:14px;margin-bottom:4px">البريد الإلكتروني</label>' +
      '<input id="hcgE" type="email" dir="ltr" autocomplete="email" placeholder="name@gmail.com" style="width:100%;box-sizing:border-box;min-height:46px;font-size:16px;padding:8px 10px;border:1px solid #c9d6e6;border-radius:8px">' +
      '<label for="hcgP" style="display:block;font-weight:700;font-size:14px;margin:12px 0 4px">رقم موبايل ثانٍ</label>' +
      '<input id="hcgP" type="tel" dir="ltr" inputmode="tel" autocomplete="tel" placeholder="07XXXXXXXXX" style="width:100%;box-sizing:border-box;min-height:46px;font-size:16px;padding:8px 10px;border:1px solid #c9d6e6;border-radius:8px">' +
      '<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:15px;min-height:40px"><input id="hcgN" type="checkbox" style="width:20px;height:20px"> لا أملك رقماً ثانياً</label>' +
      '<p id="hcgErr" role="alert" style="color:#c0392b;font-weight:700;min-height:1.4em;margin:8px 0 0"></p>' +
      '<button type="submit" style="margin-top:6px;width:100%;min-height:48px;border:0;border-radius:10px;background:#2e6db4;color:#fff;font-weight:700;font-size:17px;cursor:pointer">حفظ ومتابعة</button></form>';
    document.body.appendChild(o);
    var E = o.querySelector('#hcgE'), P = o.querySelector('#hcgP'), N = o.querySelector('#hcgN'), err = o.querySelector('#hcgErr');
    if (info && info.email) E.value = info.email;
    N.addEventListener('change', function () { P.disabled = N.checked; if (N.checked) P.value = ''; });
    o.querySelector('form').addEventListener('submit', function (ev) {
      ev.preventDefault(); err.textContent = '';
      var b = o.querySelector('button[type=submit]'); b.disabled = true; b.textContent = 'جارٍ الحفظ…';
      api('hr_set_contact', { p_email: E.value.trim(), p_phone2: P.value.trim(), p_no_phone2: N.checked })
        .then(function () { done = true; o.remove(); open = false; })
        .catch(function (e) { err.textContent = e.message; b.disabled = false; b.textContent = 'حفظ ومتابعة'; });
    });
    setTimeout(function () { E.focus(); }, 50);
  }
  function check() {
    if (done || open || Date.now() < next || !tok() || onLogin()) return;
    next = Date.now() + 20000;
    api('hr_email_status', {}).then(function (s) {
      if (s && (s.need_email || s.need_phone2)) show(s); else done = true;
    }).catch(function () { /* مثلاً: لم تُغيَّر كلمة المرور بعد؛ يُعاد الفحص لاحقاً */ });
  }
  setInterval(check, 2000);
})();

// تنبيه بوجود نسخة أحدث من البرنامج (من 3.9.16 فصاعداً): الموارد البشرية تحدد آخر نسخة من الخادم
(function () {
  var APP_V = '3.9.20';
  var CFG = (function () { var c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {} return { url: (c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co', key: (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o' }; })();
  function newer(a, b) { a = String(a).split('.').map(Number); b = String(b).split('.').map(Number); for (var i = 0; i < Math.max(a.length, b.length); i++) { var x = a[i] || 0, y = b[i] || 0; if (x !== y) return x > y; } return false; }
  function bar(rel) {
    if (document.getElementById('hrUpdBar')) return;
    var isAndroid = !!window.HRNative, isWin = !!(window.hrDesktop && window.hrDesktop.openExternal);
    var d = document.createElement('div'); d.id = 'hrUpdBar'; d.setAttribute('role', 'status');
    d.setAttribute('style', 'position:fixed;top:0;left:0;right:0;z-index:2147482000;background:#e0702a;color:#fff;font-family:inherit;font-weight:700;font-size:15px;padding:10px 14px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center;direction:rtl;box-shadow:0 4px 14px rgba(0,0,0,.25)');
    var t = document.createElement('span'); t.textContent = 'يتوفر تحديث جديد للنظام (النسخة ' + rel.version + ')' + (isWin ? ' — اطلب ملف التثبيت من الموارد البشرية أو استخدم الموقع.' : '');
    d.appendChild(t);
    var b = document.createElement('button'); b.type = 'button';
    b.setAttribute('style', 'min-height:40px;border:0;border-radius:8px;background:#fff;color:#c45a17;font-weight:800;padding:6px 16px;font-family:inherit;font-size:15px;cursor:pointer');
    if (isAndroid) { b.textContent = 'تنزيل التحديث'; b.onclick = function () { try { window.HRNative.openFile(rel.apk, 'text/html', false); } catch (e) { location.href = rel.apk; } }; }
    else if (isWin) { b.textContent = 'فتح الموقع'; b.onclick = function () { window.hrDesktop.openExternal(rel.web); }; }
    else { b.textContent = 'تحديث الصفحة'; b.onclick = function () { location.reload(); }; }
    d.appendChild(b);
    var x = document.createElement('button'); x.type = 'button'; x.textContent = 'لاحقاً'; x.setAttribute('aria-label', 'إخفاء تنبيه التحديث');
    x.setAttribute('style', 'min-height:40px;border:1px solid rgba(255,255,255,.7);border-radius:8px;background:transparent;color:#fff;padding:6px 12px;font-family:inherit;font-size:14px;cursor:pointer');
    x.onclick = function () { d.remove(); try { sessionStorage.setItem('hr.upd.later', rel.version); } catch (e) {} };
    d.appendChild(x);
    document.body.appendChild(d);
  }
  function check() {
    fetch(CFG.url.replace(/\/$/, '') + '/rest/v1/rpc/hr_release', { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' }, body: '{}' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rel) {
        var later = null; try { later = sessionStorage.getItem('hr.upd.later'); } catch (e) {}
        if (rel && rel.version && newer(rel.version, APP_V) && later !== rel.version) bar(rel);
      }).catch(function () {});
  }
  setTimeout(check, 4000); setInterval(check, 30 * 60 * 1000);
})();
