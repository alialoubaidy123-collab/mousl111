// أزرار «الخطط والاستراحات» و«معلومات سيارتي» داخل نظام الموارد البشرية — تظهر بعد تسجيل الدخول فقط
(function () {

  // دور المستخدم: زر الخطط والتقييم لقائد الفريق والموارد البشرية فقط
  var ROLE = null, ROLE_TOK = null;
  function myRole() {
    var t = ''; try { t = localStorage.getItem('hr.cloud.token') || ''; } catch (e) {}
    if (t && t !== ROLE_TOK) {
      ROLE_TOK = t; ROLE = null;
      var c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {}
      var url = ((c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co').replace(/\/$/, ''), key = (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o';
      fetch(url + '/rest/v1/rpc/hr_me', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: t }) })
        .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { ROLE = (j && j.role) || ''; var b = document.getElementById('hrExtraBtns'); if (b) b.remove(); }).catch(function () { ROLE_TOK = null; });
    }
    return ROLE;
  }
  function canPlan() { var r = myRole(); return r === 'leader' || r === 'admin' || r === 'hr' || r === 'hrmanager'; }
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
      if (canPlan()) box.appendChild(a); box.appendChild(c); var nv = document.createElement('a'); nv.href = 'v3/'; nv.textContent = 'الواجهة الجديدة'; nv.setAttribute('style', BTN + ';background:#0e5a6b'); box.appendChild(nv); document.body.appendChild(box);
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

// --- أرصدة الإجازات تراها الموارد البشرية فقط (أُضيف مع الواجهة 3.10) ---
(function () {
  var ROLE = null, TOK = null, HR = /^(admin|hr|hrmanager)$/, RX = /رصيد|الأرصدة|متجاوز/;
  function role() {
    var t = ''; try { t = localStorage.getItem('hr.cloud.token') || ''; } catch (e) {}
    if (!t) { ROLE = null; TOK = null; return null; }
    if (t !== TOK) {
      TOK = t; ROLE = null;
      var c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {}
      var url = ((c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co').replace(/\/$/, ''), key = (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o';
      fetch(url + '/rest/v1/rpc/hr_me', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: t }) })
        .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { ROLE = (j && j.role) || ''; sweep(); }).catch(function () { TOK = null; });
    }
    return ROLE;
  }
  function hide(el) { if (el && el.nodeType === 1 && !el.hasAttribute('data-nobal')) { el.setAttribute('data-nobal', '1'); el.style.setProperty('display', 'none', 'important'); } }
  function sweep() {
    var r = role(), b = document.body;
    if (!b || !r || HR.test(r)) return;
    b.querySelectorAll('[data-v="balances"],[data-v="over"],[data-act="export-balances"],[data-act="team-xlsx"]').forEach(hide);
    b.querySelectorAll('button,a,h2,h3,h4,dt,p,li,small,.error-box,.info-box,.me-banner,.mini-stats>div').forEach(function (el) {
      if (el.hasAttribute('data-nobal')) return;
      var t = el.textContent || '';
      if (t.length > 400 || !RX.test(t)) return;
      hide(el);
      if (el.tagName === 'DT') hide(el.nextElementSibling);
      if (el.tagName === 'H3' && el.classList.contains('me-h')) { var n = el.nextElementSibling; if (n && n.classList.contains('mini-stats')) hide(n); }
    });
    b.querySelectorAll('table').forEach(function (tb) {
      tb.querySelectorAll('thead th').forEach(function (th, i) {
        if (!/رصيد/.test(th.textContent || '')) return;
        hide(th); tb.querySelectorAll('tbody tr').forEach(function (tr) { if (tr.children.length > i) hide(tr.children[i]); });
      });
    });
  }
  var queued = false;
  function soon() { if (queued) return; queued = true; setTimeout(function () { queued = false; sweep(); }, 60); }
  function start() { sweep(); try { new MutationObserver(soon).observe(document.body, { childList: true, subtree: true }); } catch (e) {} setInterval(sweep, 2000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

// --- تحديث المعلومات الإجباري: حين تجعله الموارد البشرية إجبارياً لا يُستخدم الموقع قبل إرساله (أُضيف مع الواجهة 3.10) ---
(function () {
  var TOK = null, NEXT = 0, MUST = false, REQ = 'إجباري: ';
  function cfg() { var c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {} return { url: ((c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co').replace(/\/$/, ''), key: (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o' }; }
  function rpc(name, body) { var c = cfg(); return fetch(c.url + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: c.key, Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.ok ? r.json() : null; }); }
  function show() {
    var o = document.getElementById('hrMustUpd');
    if (!MUST) { if (o) o.remove(); return; }
    if (o || !document.body) return;
    o = document.createElement('div'); o.id = 'hrMustUpd';
    o.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;background:rgba(10,30,36,.92);display:flex;align-items:center;justify-content:center;padding:20px;direction:rtl;font-family:inherit');
    var card = document.createElement('div'); card.setAttribute('style', 'background:#fff;color:#1d2a2e;border-radius:14px;max-width:420px;width:100%;padding:22px;text-align:center;line-height:1.8');
    var t = document.createElement('h2'); t.textContent = 'تحديث المعلومات إجباري'; t.setAttribute('style', 'margin:0 0 8px;font-size:20px');
    var p = document.createElement('p'); p.textContent = 'طلبت الموارد البشرية تحديث معلوماتك، ولا يمكن استخدام البرنامج قبل إرسالها.';
    var a = document.createElement('a'); a.href = 'v3/?view=myinfo'; a.textContent = 'تحديث معلوماتي الآن';
    a.setAttribute('style', 'display:inline-block;margin-top:10px;background:#0e5a6b;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700');
    card.appendChild(t); card.appendChild(p); card.appendChild(a); o.appendChild(card); document.body.appendChild(o);
  }
  function check() {
    var t = ''; try { t = localStorage.getItem('hr.cloud.token') || ''; } catch (e) {}
    if (!t) { TOK = null; MUST = false; show(); return; }
    if (t === TOK && Date.now() < NEXT) { show(); return; }
    TOK = t; NEXT = Date.now() + 5 * 60 * 1000;
    rpc('hr_me', { p_token: t }).then(function (me) {
      if (!me || /^(admin|hr|hrmanager)$/.test(me.role || '') || !me.employee_id) { MUST = false; show(); return; }
      return rpc('hr_data', { p_token: t }).then(function (d) {
        var e = ((d && d.employees) || []).filter(function (x) { return x && x.id === me.employee_id; })[0];
        MUST = !!(e && e.upd && e.upd.open && String(e.upd.note || '').indexOf(REQ) === 0 && !e.upd_pending);
        show();
      });
    }).catch(function () { NEXT = 0; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check); else check();
  setInterval(check, 3000);
})();

// --- زر «حذف» على بطاقة السيارة للموارد البشرية (أُضيف مع الواجهة 3.10) ---
(function () {
  var ROLE = null, TOK = null;
  function cfg() { var c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {} return { url: ((c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co').replace(/\/$/, ''), key: (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o' }; }
  function tok() { try { return localStorage.getItem('hr.cloud.token') || ''; } catch (e) { return ''; } }
  function rpc(name, body) {
    var c = cfg();
    return fetch(c.url + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: c.key, Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { if (!r.ok) throw new Error((j && j.message) || 'تعذّر الحذف'); return j; }); });
  }
  function role() {
    var t = tok();
    if (!t) { ROLE = null; TOK = null; return null; }
    if (t !== TOK) { TOK = t; ROLE = null; rpc('hr_me', { p_token: t }).then(function (j) { ROLE = (j && j.role) || ''; }).catch(function () { TOK = null; }); }
    return ROLE;
  }
  function btn(text, style) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn xs' + (style ? ' ' + style : ''); b.textContent = text; return b; }
  function addButtons() {
    if (!/^(admin|hr|hrmanager)$/.test(role() || '')) return;
    document.querySelectorAll('.veh-card [data-act="veh-add-photo"][data-id]').forEach(function (photoBtn) {
      var foot = photoBtn.parentNode;
      if (!foot || foot.querySelector('[data-hr-del]')) return;
      var id = photoBtn.getAttribute('data-id'), card = photoBtn.closest('.veh-card');
      var del = btn('حذف', 'danger'); del.setAttribute('data-hr-del', '1');
      del.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var nameEl = card && card.querySelector('.veh-body h3, .veh-body strong, h3');
        var who = nameEl ? nameEl.textContent.trim() : 'هذا الموظف';
        var box = document.createElement('div'); box.setAttribute('style', 'flex-basis:100%;margin-top:8px;padding:10px;border-radius:10px;background:rgba(200,40,40,.12);line-height:1.7');
        var p = document.createElement('div'); p.textContent = 'حذف معلومات سيارة ' + who + ' نهائياً؟ لا يمكن التراجع.';
        var yes = btn('نعم، احذف', 'danger'), no = btn('إلغاء');
        no.addEventListener('click', function (e) { e.stopPropagation(); box.remove(); del.disabled = false; });
        yes.addEventListener('click', function (e) {
          e.stopPropagation(); yes.disabled = true; yes.textContent = 'جارٍ الحذف…';
          rpc('hr_op', { p_token: tok(), p_op: { table: 'vehicles', op: 'remove', row: {}, id: id } })
            .then(function () { if (card) card.remove(); })
            .catch(function (er) { yes.disabled = false; yes.textContent = 'نعم، احذف'; p.textContent = 'لم تُحذف: ' + er.message; });
        });
        box.appendChild(p); box.appendChild(yes); box.appendChild(document.createTextNode(' ')); box.appendChild(no);
        del.disabled = true; foot.appendChild(box);
      });
      foot.insertBefore(del, photoBtn.nextSibling);
    });
  }
  var q = false;
  function soon() { if (q) return; q = true; setTimeout(function () { q = false; addButtons(); }, 80); }
  function start() { addButtons(); try { new MutationObserver(soon).observe(document.body, { childList: true, subtree: true }); } catch (e) {} setInterval(addButtons, 2000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
