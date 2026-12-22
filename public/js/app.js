// الواجهة الجديدة 3.10: الدخول، الإجازات، الموظفون.
(function () {
  'use strict';
  var h = HR.ui.h, R = HR.rules, api = HR.api, ui = HR.ui;
  var root = document.getElementById('app');

  var ROLE_LABEL = { admin: 'مدير النظام', hr: 'الموارد البشرية', hrmanager: 'مدير الموارد البشرية', manager: 'مسؤول مباشر', leader: 'قائد فريق', employee: 'موظف', management: 'الإدارة العليا', kiosk: 'جهاز الحضور' };
  var S = { profile: null, data: null, view: null, timer: null, pollTimer: null };

  function isStaff() { return S.profile && /^(admin|hr|hrmanager)$/.test(S.profile.role); }
  function role() { return S.profile ? S.profile.role : ''; }
  function settings() { return (S.data && S.data.settings && S.data.settings[0]) || {}; }
  // زر العين: يُظهر كلمة المرور أو يخفيها
  function eye(inp) {
    var b = h('button', { type: 'button', class: 'pw-eye', 'aria-label': 'إظهار كلمة المرور', title: 'إظهار كلمة المرور' }, '👁');
    b.addEventListener('click', function () { var show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.classList.toggle('on', show); b.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'); b.title = b.getAttribute('aria-label'); inp.focus(); });
    return h('div', { class: 'pw-wrap' }, inp, b);
  }
  function logoImg(cls) { var i = h('img', { alt: 'شعار الطائر الوطني', class: cls || 'logo' }); i.src = (cls === 'brand-logo' ? 'img/mark-64.png' : 'img/logo.jpg'); return i; }
  HR.logoImg = logoImg;
  function employees() { return (S.data && S.data.employees) || []; }
  function leaves() { return (S.data && S.data.leaves) || []; }
  function empById(id) { for (var i = 0, a = employees(); i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function empName(id) { var e = empById(id); return e ? R.cleanText(e.full_name) : '—'; }
  function today() { return R.fmtDate(new Date(Date.now() + 3 * 3600000)); } // توقيت بغداد
  function uuid() { return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2); }
  function debounce(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  function errMsg(e) { return (e && e.message) || 'حدث خطأ غير متوقع.'; }

  // ===================== الدخول =====================
  function loginScreen(prefill) {
    stopTimers();
    var ctx = { username: (prefill && prefill.username) || '', password: '', remember: false };
    var user = h('input', { type: 'text', autocomplete: 'username', required: true, value: ctx.username, maxlength: 64, dir: 'ltr' });
    var pass = h('input', { type: 'password', autocomplete: 'current-password', required: true, maxlength: 128, dir: 'ltr' });
    var remember = h('input', { type: 'checkbox' });
    var msg = h('div', { class: 'form-msg', role: 'alert' });
    var btn = h('button', { type: 'submit', class: 'btn primary' }, 'دخول');
    var stage = h('div');
    var form = h('form', { class: 'card login-card', onsubmit: function (ev) {
      ev.preventDefault();
      ctx.username = R.cleanText(user.value); ctx.password = pass.value; ctx.remember = remember.checked;
      doLogin(ctx, {}, msg, btn, stage, form);
    } },
      logoImg('login-logo'),
      h('h1', null, 'نظام الموارد البشرية'),
      h('p', { class: 'muted' }, 'الطائر الوطني — قسم بي اونلاين'),
      ui.field('اسم المستخدم', user), ui.field('كلمة المرور', eye(pass)),
      h('label', { class: 'check' }, remember, ' تذكّرني على هذا الجهاز'),
      msg, btn, stage,
      h('p', { class: 'muted small' }, 'الإصدار ' + HR.config.version));
    ui.mount(root, h('main', { class: 'login-wrap' }, form));
    user.focus();
  }

  function doLogin(ctx, extra, msg, btn, stage, form) {
    msg.textContent = '';
    ui.busy(btn, true, 'جارٍ الدخول...');
    var args = { username: ctx.username, password: ctx.password, remember: ctx.remember };
    for (var k in extra) args[k] = extra[k];
    api.login(args).then(function (res) {
      ui.busy(btn, false);
      handleLogin(res || {}, ctx, msg, btn, stage, form);
    }, function (e) { ui.busy(btn, false); msg.textContent = errMsg(e); });
  }

  function handleLogin(res, ctx, msg, btn, stage, form) {
    clearTimeout(S.pollTimer);
    if (res.token) {
      api.saveTrust(ctx.username, res.trust);
      api.setToken(res.token, ctx.remember);
      S.profile = res.profile;
      ctx.password = '';
      return afterLogin();
    }
    if (res.error) msg.textContent = res.error;
    if (res.req_gone || (res.error && !res.need_otp && !res.need_answer)) { ui.clear(stage); btn.hidden = false; return; }
    btn.hidden = true;
    if (res.need_otp) {
      var code = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 8, dir: 'ltr' });
      var b = h('button', { type: 'button', class: 'btn primary', onclick: function () { doLogin(ctx, { otp: R.cleanText(code.value) }, msg, b, stage, form); } }, 'تأكيد الرمز');
      ui.mount(stage, h('div', { class: 'stage' },
        h('p', null, res.hint ? 'أرسلنا رمز تحقق إلى ' + res.hint + '. اكتبه هنا.' : 'اكتب رمز التحقق من تطبيق المصادقة.'),
        ui.field('رمز التحقق', code), b));
      code.focus();
    } else if (res.need_answer) {
      var ans = h('input', { type: 'text', maxlength: 100 });
      var b2 = h('button', { type: 'button', class: 'btn primary', onclick: function () { doLogin(ctx, { answer: ans.value }, msg, b2, stage, form); } }, 'تأكيد');
      ui.mount(stage, h('div', { class: 'stage' }, h('p', null, 'سؤال الأمان:'), h('p', { class: 'q' }, res.question || ''), ui.field('الجواب', ans), b2));
      ans.focus();
    } else if (res.need_phone || res.need_hr) {
      var viaHr = !!res.need_hr;
      var hrBtn = viaHr ? null : h('button', { type: 'button', class: 'btn', onclick: function () { doLogin(ctx, { req: res.req, via: 'hr' }, msg, hrBtn, stage, form); } }, 'اطلب موافقة الموارد البشرية بدلاً من الهاتف');
      ui.mount(stage, h('div', { class: 'stage' },
        h('p', null, viaHr ? 'هذا جهاز جديد، وطلبنا موافقة الموارد البشرية على دخولك منه.' : 'هذا جهاز جديد. افتح التطبيق على هاتفك ووافق على الدخول.'),
        h('p', null, 'رقم الطلب للمطابقة: ', h('strong', { class: 'num' }, String(res.num || ''))),
        h('p', { class: 'muted small' }, 'سنتحقق تلقائياً كل بضع ثوانٍ.'),
        hrBtn,
        h('button', { type: 'button', class: 'btn ghost', onclick: function () { clearTimeout(S.pollTimer); loginScreen({ username: ctx.username }); } }, 'إلغاء')));
      S.pollTimer = setTimeout(function () { doLogin(ctx, { req: res.req }, msg, btn, stage, form); }, viaHr ? 10000 : 4000);
    }
  }

  function tfaSetupScreen() {
    var go = h('a', { class: 'btn primary' }, 'تفعيل الرمز الثاني الآن'); go.href = '../legacy.html';
    ui.mount(root, h('main', { class: 'login-wrap' }, h('div', { class: 'card login-card' }, logoImg('logo'),
      h('h2', null, 'فعّل الرمز الثاني لحسابك'),
      h('p', null, 'حسابات الموارد البشرية والإدارة يلزمها رمز ثانٍ عند الدخول حفاظاً على بيانات الموظفين. التفعيل يأخذ دقيقة: يصلك رمز على بريدك وتحفظ الرموز الاحتياطية.'),
      h('div', { class: 'actions' }, go, h('button', { type: 'button', class: 'btn ghost', onclick: logout }, 'خروج')))));
  }
  function afterLogin() {
    var p = S.profile || {};
    if (p.must_change || p.weak) return changePasswordScreen(true); // إلزام تغيير الرمز المؤقت أو الضعيف حفاظاً على أمان الحساب
    if (p.tfa_setup) return tfaSetupScreen(); // الرمز الثاني إلزامي لحسابات الموارد البشرية والإدارة
    ui.mount(root, h('main', { class: 'login-wrap' }, h('div', { class: 'card login-card' }, h('p', null, 'جارٍ تحميل البيانات...'))));
    loadData().then(function () { renderShell(defaultView()); }, function (e) {
      ui.mount(root, h('main', { class: 'login-wrap' }, h('div', { class: 'card login-card' }, h('p', { class: 'form-msg' }, errMsg(e)),
        h('button', { type: 'button', class: 'btn primary', onclick: afterLogin }, 'إعادة المحاولة'), h('button', { type: 'button', class: 'btn ghost', onclick: logout }, 'خروج'))));
    });
  }

  // ===================== تغيير كلمة المرور =====================
  function strength(pw) {
    var s = 0; if (pw.length >= 8) s++; if (/[A-Z]/.test(pw)) s++; if (/[a-z]/.test(pw)) s++; if (/[0-9]/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw)) s++;
    return s;
  }
  function changePasswordScreen(forced) {
    var old = h('input', { type: 'password', autocomplete: 'current-password', dir: 'ltr' });
    var nw = h('input', { type: 'password', autocomplete: 'new-password', dir: 'ltr' });
    var cf = h('input', { type: 'password', autocomplete: 'new-password', dir: 'ltr' });
    var meter = h('div', { class: 'meter' }, h('span'));
    nw.addEventListener('input', function () { meter.firstChild.style.width = (strength(nw.value) * 20) + '%'; });
    var msg = h('div', { class: 'form-msg', role: 'alert' });
    var btn = h('button', { type: 'submit', class: 'btn primary' }, 'حفظ كلمة المرور');
    var form = h('form', { class: 'card login-card', onsubmit: function (ev) {
      ev.preventDefault(); msg.textContent = '';
      if (nw.value !== cf.value) { msg.textContent = 'كلمتا المرور غير متطابقتين.'; return; }
      if (strength(nw.value) < 5) { msg.textContent = 'كلمة المرور ضعيفة: 8 أحرف على الأقل فيها حرف كبير وحرف صغير ورقم ورمز (مثل Mosul@2026).'; return; }
      ui.busy(btn, true);
      api.call('change_own_password', { p_old: old.value, p_new: nw.value }).then(function () {
        return api.me();
      }).then(function (me) {
        S.profile = me || S.profile; S.profile.must_change = false; S.profile.weak = false;
        ui.toast('تم تغيير كلمة المرور.', 'ok');
        return loadData().then(function () { renderShell(defaultView()); });
      }).catch(function (e) { ui.busy(btn, false); msg.textContent = errMsg(e); });
    } },
      h('h1', null, forced ? 'غيّر كلمة المرور أولاً' : 'تغيير كلمة المرور'),
      forced ? h('p', { class: 'muted' }, 'لحماية حسابك، اختر كلمة مرور جديدة قبل المتابعة.') : null,
      ui.field('كلمة المرور الحالية', eye(old)), ui.field('كلمة المرور الجديدة', eye(nw), { hint: '8 أحرف على الأقل: حرف كبير وحرف صغير ورقم ورمز' }), meter,
      ui.field('تأكيد كلمة المرور', eye(cf)), msg, btn,
      forced ? h('button', { type: 'button', class: 'btn ghost', onclick: logout }, 'خروج') :
        h('button', { type: 'button', class: 'btn ghost', onclick: function () { renderShell(S.view); } }, 'رجوع'));
    ui.mount(root, h('main', { class: 'login-wrap' }, form));
    old.focus();
  }

  // ===================== البيانات =====================
  var inflight = null;
  function fetchDataRetry(tries) {
    return api.data().catch(function (e) {
      if (tries > 0 && (e.status === 0 || e.status >= 500)) return new Promise(function (r) { setTimeout(r, 1500 * (3 - tries)); }).then(function () { return fetchDataRetry(tries - 1); });
      throw e;
    });
  }
  function loadData() {
    if (inflight) return inflight;
    inflight = fetchDataRetry(2).then(function (d) { inflight = null; S.lastLoad = Date.now(); return d; }, function (e) { inflight = null; throw e; });
    return inflight.then(function (d) {
      S.data = d || {};
      if (S.data.profiles && S.data.profiles.length && S.profile) {
        for (var i = 0; i < S.data.profiles.length; i++) if (S.data.profiles[i].id === S.profile.id) { S.profile = Object.assign({}, S.profile, S.data.profiles[i]); break; }
      }
    }).catch(function (e) { ui.toast(errMsg(e), 'err'); throw e; });
  }
  function startRefresh() {
    clearInterval(S.timer);
    liveStart(); X().advWatch(); X().absStart(); X().probeTrips(); X().trkStart(); X().probeStore(); setTimeout(pushSubscribe, 3000);
    var hv = (String(location.search).match(/[?&]v=([a-z]+)/) || [])[1]; if (hv) { try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) {} setTimeout(function () { if (tabs().indexOf(hv) >= 0) renderShell(hv); }, 300); } setTimeout(apprCheck, 1500);
    S.timer = setInterval(function () {
      X().advWatch();
      if (document.hidden || !api.getToken() || document.querySelector('.editing, .editing-soft')) return;
      loadData().then(function () { renderView(); }, function () {});
    }, HR.config.refreshSeconds * 1000);
  }
  // ===== الأصوات: رنين المكالمات، الرسائل، الإشعارات. كل مستخدم يختار النغمة ويشغّل أو يطفئ كل نوع (تُحفظ في جهازه). =====
  var TONES = {
    'جرس': [[880, 0, .18], [660, .22, .18], [880, .44, .18], [660, .66, .18]],
    'هادئة': [[523, 0, .25], [659, .3, .25], [784, .6, .4]],
    'سريعة': [[1200, 0, .08], [1200, .12, .08], [1200, .24, .08]],
    'نقرة': [[1500, 0, .05]],
    'نغمتان': [[740, 0, .15], [988, .18, .22]],
    'صاعدة': [[440, 0, .12], [554, .14, .12], [659, .28, .12], [880, .42, .2]],
    'هاتف قديم': [[440, 0, .9, 'square'], [480, 0, .9, 'square']]
  };
  var SND_KINDS = { note: 'الإشعارات الواردة', sent: 'الإشعارات الصادرة (عند الإرسال والحفظ)' }, SND_DEF = { note: { on: true, tone: 'هادئة' }, sent: { on: true, tone: 'نغمتان' }, vol: 0.6 };
  var actx = null;
  function sndCfg() { try { return Object.assign({}, SND_DEF, JSON.parse(localStorage.getItem('hr.snd') || '{}')); } catch (e) { return Object.assign({}, SND_DEF); } }
  function sndSave(c0) { try { localStorage.setItem('hr.snd', JSON.stringify(c0)); } catch (e) {} }
  function playTone(name, vol) {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { actx = actx || new AC(); if (actx.state === 'suspended') actx.resume(); } catch (e) { return; }
    var t0 = actx.currentTime + 0.02;
    (TONES[name] || TONES['جرس']).forEach(function (n) {
      var o = actx.createOscillator(), g = actx.createGain(); o.type = n[3] || 'sine'; o.frequency.value = n[0];
      g.gain.setValueAtTime(0, t0 + n[1]); g.gain.linearRampToValueAtTime(vol * 0.3, t0 + n[1] + 0.01); g.gain.linearRampToValueAtTime(0, t0 + n[1] + n[2]);
      o.connect(g); g.connect(actx.destination); o.start(t0 + n[1]); o.stop(t0 + n[1] + n[2] + 0.05);
    });
  }
  function sound(kind) { var c0 = sndCfg(), k = c0[kind]; if (k && k.on) playTone(k.tone, c0.vol == null ? 0.6 : c0.vol); if (kind !== 'ring' && navigator.vibrate) try { navigator.vibrate(120); } catch (e) {} }
  document.addEventListener('pointerdown', function () { var AC = window.AudioContext || window.webkitAudioContext; if (AC && !actx) try { actx = new AC(); } catch (e) {} }, { once: true, capture: true });
  HR.sound = { play: sound, tones: Object.keys(TONES), cfg: sndCfg };
  // كل إشعار وارد: صوت + إشعار الجهاز + شريط داخل النظام فيه زر إرساله على واتساب (يرسله المستخدم بضغطة)
  function notify(title, body, tag) {
    sound('note');
    if (window.Notification && Notification.permission === 'granted') try { new Notification(title, { body: body, icon: 'img/mark-192.png', tag: tag || 'hr' }); } catch (e) {}
    var bar = document.getElementById('notif-bar');
    if (!bar) { bar = h('div', { id: 'notif-bar', class: 'notif-bar no-print', role: 'status' }); document.body.appendChild(bar); }
    var txt = '*' + title + '*\n' + body + '\n— نظام الموارد البشرية، الطائر الوطني';
    var wa = h('a', { class: 'btn small wa-btn', href: 'https://wa.me/?text=' + encodeURIComponent(txt), target: '_blank', rel: 'noopener' }, 'إرسال على واتساب');
    var x = h('button', { type: 'button', class: 'btn small ghost', 'aria-label': 'إغلاق' }, '✕'); x.addEventListener('click', function () { bar.hidden = true; });
    bar.hidden = false; ui.mount(bar, [h('div', null, h('strong', null, '🔔 ' + title), h('div', { class: 'small' }, body)), h('div', { class: 'actions' }, wa, x)]);
    clearTimeout(notify.t); notify.t = setTimeout(function () { bar.hidden = true; }, 20000);
  }
  HR.notify = notify;
  // تسجيل الجهاز لإشعارات تصل حتى والتطبيق مغلق (بعد السماح بالإشعارات)
  var VAPID_PUBLIC = 'BDHxtFeCUhlC6vrfJSUxPytInjX6C-nZP5NZxh-AGfB75EJNfGSpF6ttAUSLOAcH42Kz4gPuj4Eb58KTzukoY2o';
  function b64u(s0) { var p = '='.repeat((4 - s0.length % 4) % 4), b = atob((s0 + p).replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function pushSubscribe() {
    if (!S.profile || !('serviceWorker' in navigator) || !('PushManager' in window) || !window.Notification || Notification.permission !== 'granted') return Promise.resolve(false);
    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) { return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUBLIC) }); });
    }).then(function (sub) { return api.push('subscribe', { p_sub: sub.toJSON(), p_ua: navigator.userAgent.slice(0, 120) }).then(function () { return true; }); }).catch(function () { return false; });
  }
  HR.pushSubscribe = pushSubscribe;
  function lookSettings() {
    var th = ui.select([{ value: 'auto', label: 'تلقائي (حسب الجهاز)' }, { value: 'light', label: 'نهاري' }, { value: 'dark', label: 'ليلي' }], HR.theme.get());
    th.addEventListener('change', function () { HR.theme.set(th.value); });
    var lg = ui.select([{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }], HR.i18n.lang());
    lg.addEventListener('change', function () { HR.i18n.set(lg.value); });
    return h('div', { class: 'card section form-grid' }, h('h3', { class: 'wide' }, 'المظهر واللغة'), ui.field('المظهر', th), ui.field('اللغة', lg),
      h('p', { class: 'muted small wide' }, 'الإنكليزية تترجم القوائم والأزرار والعناوين، وبيانات الموظفين تبقى كما كُتبت.'));
  }
  function soundSettings() {
    var c0 = sndCfg(), rows = Object.keys(SND_KINDS).map(function (k) {
      var on = h('input', { type: 'checkbox' }); on.checked = !!c0[k].on;
      var tone = ui.select(Object.keys(TONES), c0[k].tone), test = h('button', { type: 'button', class: 'btn small' }, 'تجربة');
      function upd() { c0[k] = { on: on.checked, tone: tone.value }; sndSave(c0); }
      on.addEventListener('change', upd); tone.addEventListener('change', function () { upd(); playTone(tone.value, c0.vol); });
      test.addEventListener('click', function () { playTone(tone.value, c0.vol); });
      return h('div', { class: 'snd-row' }, h('label', { class: 'check' }, on, h('strong', null, ' ' + SND_KINDS[k])), tone, test);
    });
    var vol = h('input', { type: 'range', min: 0.1, max: 1, step: 0.1, value: String(c0.vol == null ? 0.6 : c0.vol) });
    vol.addEventListener('change', function () { c0.vol = Number(vol.value); sndSave(c0); playTone(c0.note.tone, c0.vol); });
    var perm = null;
    if (window.Notification && Notification.permission !== 'granted') {
      perm = h('button', { type: 'button', class: 'btn small' }, 'السماح بإشعارات الجهاز');
      perm.addEventListener('click', function () { Notification.requestPermission().then(function (r) { if (r === 'granted') pushSubscribe(); ui.toast(r === 'granted' ? 'فُعّلت إشعارات الجهاز.' : 'لم يُسمح بالإشعارات من المتصفح.', r === 'granted' ? 'ok' : 'err'); }); });
    }
    return h('div', { class: 'card section' }, h('h3', null, 'الأصوات والإشعارات'), rows, ui.field('مستوى الصوت', vol), perm,
      h('p', { class: 'muted small' }, 'تُحفظ اختياراتك في هذا الجهاز. تسمع الصوت والنظام مفتوح. كل إشعار وارد يظهر معه زر «إرسال على واتساب»، والإرسال التلقائي بلا ضغطة يحتاج رقماً مربوطاً.'));
  }
  // ما يُسمع عند وصول تغيير مباشر: رسالة جديدة لك، تعميم جديد، أو طلب ينتظر موافقتك.
  var notifSeen = { appr: null };
  function notifCheck(tbl) {
    if (!S.profile) return;
    var me = S.profile.employee_id || S.profile.id;
    if (tbl === 'circulars') notify('تعميم جديد', 'صدر تعميم جديد من الموارد البشرية. افتح «التعاميم» لقراءته.', 'hr-circ');
  }
  function apprCheck() {
    var n = 0; try { n = myApprovals().length; } catch (e) { return; }
    if (notifSeen.appr !== null && n > notifSeen.appr) {
      notify('طلب ينتظر موافقتك', 'لديك ' + n + ' طلب بانتظار موافقتك في نظام الموارد البشرية.', 'hr-appr');
    }
    notifSeen.appr = n;
  }

  // تحديث فوري أثناء الاتصال: القاعدة تبث إشارة «تغيّر جدول كذا» على قناة hr-sync (بلا أي بيانات)،
  // فيعيد كل جهاز متصل جلب بياناته عبر دواله المحمية خلال ثوانٍ. إذا انقطع الاتصال يعود للتحديث الدوري.
  var live = { ws: null, hb: null, retry: 0, due: null, ref: 1, lastType: 0 };
  document.addEventListener('input', function () { live.lastType = Date.now(); }, true);
  // التدقيق الإملائي في حقول الكتابة العربية (النصوص فقط، لا الأرقام والرموز)
  document.addEventListener('focusin', function (ev) {
    var el = ev.target; if (!el || !/^(INPUT|TEXTAREA)$/.test(el.tagName)) return;
    if (el.tagName === 'INPUT' && !/^(text|search|)$/.test(el.type || '')) return;
    if (el.dir === 'ltr' || el.inputMode === 'numeric' || el.getAttribute('autocomplete') === 'username') return;
    if (!el.hasAttribute('spellcheck')) el.setAttribute('spellcheck', 'true');
    if (!el.hasAttribute('lang')) el.setAttribute('lang', 'ar');
  }, true);
  function liveBusy() {
    if (document.querySelector('.editing, .editing-soft')) return true;
    if (Date.now() - live.lastType < 20000) return true;
    var a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'button' && a.type !== 'checkbox');
  }
  function liveKick(tbl) {
    // حماية: إعادة جلب واحدة كل 10 ثوانٍ كحد أقصى، حتى لو وصلت إشارات كثيرة أو وهمية.
    var now = Date.now(), wait = Math.max(1200, (live.lastPull || 0) + 10000 - now);
    if (tbl && now - (live.lastNote || 0) > 10000) { live.lastNote = now; notifCheck(tbl); }
    if (live.due) return;
    live.due = setTimeout(function () {
      live.due = null; live.lastPull = Date.now();
      if (!api.getToken() || !S.profile) return;
      if (liveBusy()) { setTimeout(liveKick, 5000); return; }
      loadData().then(function () { apprCheck(); if (!liveBusy()) renderView(); }, function () {}); X().advWatch();
    }, wait);
  }
  function liveStart() {
    if (live.ws || !window.WebSocket || !HR.config.supabaseUrl) return;
    var u = HR.config.supabaseUrl.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(HR.config.anonKey) + '&vsn=1.0.0', ws;
    try { ws = new WebSocket(u); } catch (e) { return; }
    live.ws = ws;
    function send(topic, event, payload) { if (ws.readyState === 1) ws.send(JSON.stringify({ topic: topic, event: event, payload: payload || {}, ref: String(live.ref++) })); }
    ws.onopen = function () {
      live.retry = 0;
      send('realtime:hr-sync', 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], private: false }, access_token: HR.config.anonKey });
      clearInterval(live.hb); live.hb = setInterval(function () { send('phoenix', 'heartbeat'); }, 25000);
    };
    ws.onmessage = function (m) {
      var j; try { j = JSON.parse(m.data); } catch (e) { return; }
      if (j && j.event === 'broadcast' && j.payload && j.payload.event === 'changed') {
        var tb = j.payload.payload && j.payload.payload.table;
        // نبضات المواقع كثيرة: تُحدّث خريطة المتابعة فوراً بدون إعادة تحميل كل البيانات
        if (tb === 'track_pings') { try { window.dispatchEvent(new CustomEvent('hr-live-track')); } catch (e) {} return; }
        liveKick(tb);
      }
    };
    ws.onclose = function () {
      clearInterval(live.hb); live.ws = null;
      if (!api.getToken()) return;
      live.retry = Math.min(live.retry + 1, 6); setTimeout(liveStart, 1000 * Math.pow(2, live.retry));
    };
    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  }
  function liveStop() { clearInterval(live.hb); if (live.ws) { var w = live.ws; live.ws = null; w.onclose = null; try { w.close(); } catch (e) {} } }
  HR.live = { start: liveStart, stop: liveStop, _state: live };
  function refreshNow() {
    if (!api.getToken() || !S.profile || document.querySelector('.editing, .editing-soft')) return;
    if (S.lastLoad && Date.now() - S.lastLoad < 15000) return;
    loadData().then(function () { renderView(); }, function () {});
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshNow(); });
  window.addEventListener('online', function () { ui.toast('عاد الاتصال.', 'ok'); refreshNow(); });
  window.addEventListener('offline', function () { ui.toast('انقطع الإنترنت. ستُحدَّث البيانات عند عودته.', 'err'); });
  function stopTimers() { clearInterval(S.timer); clearTimeout(S.pollTimer); liveStop(); try { X().trkStop(); } catch (e) {} }

  window.addEventListener('popstate', function (ev) {
    var v = ev.state && ev.state.hrv;
    if (!v || !S.profile || !document.querySelector('.shell')) return;
    S.navDepth = Math.max(0, (S.navDepth || 0) - 1);
    S.navPopping = true; try { renderShell(v); } finally { S.navPopping = false; }
  });
  function logout() { stopTimers(); api.logout().then(function () { S.profile = null; S.data = null; loginScreen(); }); }
  api.onAuthLost = function () { stopTimers(); api.clearToken(); S.profile = null; ui.toast('انتهت الجلسة. سجّل الدخول من جديد.', 'err'); loginScreen(); };

  // ===================== الهيكل والقائمة =====================
  var ICONS = {
    home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
    approve: 'M9 12l2 2 4-4M12 3a9 9 0 100 18 9 9 0 000-18z',
    leaves: 'M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z',
    submit: 'M12 5v14M5 12h14',
    employees: 'M16 19v-1a4 4 0 00-4-4H6a4 4 0 00-4 4v1M9 10a3 3 0 100-6 3 3 0 000 6zM22 19v-1a4 4 0 00-3-3.8M16 4.2a3 3 0 010 5.6',
    evals: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    attendance: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z',
    vehicles: 'M5 17h14M6 17V12l2-5h8l2 5v5M7 17v2M17 17v2M8 13h.01M16 13h.01',
    balance: 'M4 7h16v12H4zM4 7l2-3h12l2 3M9 12h6',
    settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
    map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
    trips: 'M12 21s-7-6.5-7-11a7 7 0 0114 0c0 4.5-7 11-7 11zM12 12a2 2 0 100-4 2 2 0 000 4z',
    reports: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
    plans: 'M4 5h16M4 12h16M4 19h10',
    myinfo: 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5',
    mycar: 'M5 17h14M6 17V12l2-5h8l2 5v5M7 17v2M17 17v2',
    account: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z',
    alerts: 'M12 3l9 16H3zM12 10v4M12 17h.01',
    uniform: 'M8 3l-5 4 3 3 2-1v12h8V9l2 1 3-3-5-4a4 4 0 01-8 0z',
    payroll: 'M3 6h18v12H3zM3 10h18M7 15h4',
    coverage: 'M4 5h16v15H4zM4 10h16M9 5v15M15 5v15',
    dashboard: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 8h6V4h-6z',
    probation: 'M12 8v4l2 2M12 3a9 9 0 100 18 9 9 0 000-18zM18 3l3 3',
    exits: 'M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l-5-5 5-5M5 12h12',
    training: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5',
    eom: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    orders: 'M6 3h9l4 4v14H6zM9 9h6M9 13h6M9 17h4',
    audit: 'M9 12l2 2 4-4M4 4h16v16H4z',
    perms: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
    auditlog: 'M4 6h16M4 12h16M4 18h10M18 16v4M16 18h4',
    occasions: 'M4 10h16v10H4zM12 10v10M4 14h16M12 10c-2-4-6-4-6-1s4 1 6 1c2 0 6 2 6-1s-4-3-6 1',
    bio: 'M12 3a7 7 0 00-7 7v3M19 10a7 7 0 00-3-5.7M9 21c1-2 1-5 1-8a2 2 0 014 0c0 4-.5 6-1.5 8M16 20c.5-2 1-4 1-7',
    warnings: 'M12 3l10 18H2zM12 10v5M12 18h.01',
    archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
    devices: 'M7 2h10v20H7zM11 18h2M9 9l2 2 4-4',
    accounts: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21v-1a6 6 0 0112 0v1M18 8v6M15 11h6',
    org: 'M9 3h6v4H9zM12 7v4M5 11h14M5 11v3M19 11v3M12 11v3M2 14h6v4H2zM9 14h6v4H9zM16 14h6v4h-6z',
    teambio: 'M12 3a7 7 0 00-7 7v3M19 10a7 7 0 00-3-5.7M9 21c1-2 1-5 1-8a2 2 0 014 0c0 4-.5 6-1.5 8M16 20c.5-2 1-4 1-7',
    onboarding: 'M15 19v-1a4 4 0 00-4-4H6a4 4 0 00-4 4v1M8.5 10a3 3 0 100-6 3 3 0 000 6zM19 8v6M16 11h6',
    custody: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
    mycustody: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
    circulars: 'M4 8l12-5v18L4 16zM16 9h3a2 2 0 010 4h-3M7 16l1 5h3l-1-4',
    swaps: 'M4 7h13l-3-3M20 17H7l3 3',
    feedback: 'M4 4h16v12H9l-5 4zM12 7v4M12 13h.01',
    tosign: 'M4 20h16M6 16l9-9 3 3-9 9H6zM14 8l3 3',
    purchases: 'M6 6h15l-2 8H8zM6 6L5 3H2M9 20a1 1 0 100-2 1 1 0 000 2zM18 20a1 1 0 100-2 1 1 0 000 2z',
    help: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9a2.5 2.5 0 015 .5c0 1.5-2.5 2-2.5 3.5M12 17h.01',
    empdb: 'M4 5h16v14H4zM8 9a2 2 0 104 0 2 2 0 00-4 0M6 16c1-2 5-2 6 0M14 9h4M14 13h4'
  };
  function icon(name) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'ico'); svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(NS, 'path'); path.setAttribute('d', ICONS[name] || ICONS.home); svg.appendChild(path);
    return svg;
  }

  var TITLES = { home: 'الرئيسية', approve: 'بانتظار الاعتماد', leaves: 'الإجازات', submit: 'تقديم إجازة', employees: 'الموظفون', evals: 'تقييم الموظفين', attendance: 'الحضور', vehicles: 'المركبات', mycar: 'سيارتي', myinfo: 'معلوماتي', map: 'الخريطة', trips: 'الطلعات', reports: 'التقارير', plans: 'الخطط اليومية', balance: 'رصيدي', settings: 'الإعدادات', account: 'حسابي', alerts: 'تنبيهات المستمسكات', uniform: 'الزي الموحد', payroll: 'كشف الخصومات', coverage: 'الدوام والتغطية', dashboard: 'لوحة المؤشرات', probation: 'فترة التجربة', exits: 'ترك العمل', training: 'التدريب والدورات', eom: 'موظف الشهر', orders: 'الأوامر الإدارية', audit: 'تدقيق المعلومات', empdb: 'قاعدة بيانات الموظفين', perms: 'الصلاحيات', auditlog: 'سجل العمليات', help: 'دليل الاستخدام', occasions: 'المناسبات', purchases: 'طلبات الشراء', circulars: 'التعاميم', swaps: 'تبديل الدوام', feedback: 'الشكاوى والمقترحات', tosign: 'أوامر للتوقيع', store: 'ذمم المخزن', custody: 'ذمم الموظفين', mycustody: 'ذمتي', bio: 'تقرير البصمة الشهري', warnings: 'العقوبات والإنذارات', onboarding: 'تهيئة الموظف الجديد', archive: 'أرشيف الكتب الرسمية', teambio: 'بصمات الفريق', org: 'الهيكل التنظيمي', devices: 'توثيق الأجهزة', accounts: 'الحسابات', advances: 'السلف', track: 'متابعة الفرق', triprq: 'طلبات الطلعات', overtime: 'الأوفر تايم', rest: 'الاستراحة بدل الجمعة' };
  function canEvaluate() { return isStaff() || /^(manager|leader)$/.test(role()) || evalExtra(); }
  function evalExtra() { var x = settings().eval_evaluators; return Array.isArray(x) && S.profile && x.indexOf(S.profile.employee_id) >= 0; }

  function tabs() {
    var r = role(), t = [];
    if (isStaff()) t = ['home', 'approve', 'leaves', 'submit', 'employees', 'org', 'evals', 'attendance', 'teambio', 'trips', 'triprq', 'track', 'vehicles', 'custody', 'advances', 'bio', 'reports', 'plans', 'circulars', 'swaps', 'feedback', 'purchases', '-', 'audit', 'empdb', 'onboarding', 'warnings', 'occasions', 'alerts', 'orders', 'archive', 'payroll', 'coverage', 'dashboard', 'training', 'eom', 'uniform', 'probation', 'exits', '-', 'accounts', 'devices', 'perms', 'auditlog', 'settings', 'help', 'account'];
    else if (r === 'leader' || r === 'manager') t = ['home', 'attendance', 'teambio', 'approve', 'leaves', 'submit', 'evals', 'vehicles'].concat(r === 'leader' ? ['plans', 'triprq', 'track'] : ['plans', 'triprq']).concat(['circulars', 'swaps', 'tosign', 'feedback', 'advances', 'mycar', 'mycustody', 'myinfo', '-', 'help', 'account']);
    else if (r === 'management') t = ['home', 'dashboard', 'circulars', 'tosign', 'feedback', '-', 'help', 'account'];
    else {
      t = ['attendance', 'leaves', 'submit', 'circulars', 'swaps', 'feedback', 'advances', 'mycar', 'mycustody', 'myinfo', '-', 'help', 'account'];
      if (settings().emp_can_submit === false) t.splice(t.indexOf('submit'), 1);
      if (evalExtra()) t.splice(2, 0, 'evals');
      if (X().isDriver(empById(S.profile.employee_id))) t.splice(t.indexOf('chat') >= 0 ? 3 : 2, 0, 'triprq'); // السائق يقدّم الطلعات الخارجية
    }
    // حساب مسؤول الحسابات: يشوف واجهة السلف وطلباتها فقط
    if (!isStaff() && settings().accounts_officer_id && settings().accounts_officer_id === S.profile.employee_id) return ['advances', '-', 'account'];
    if (!S.advReady) t = t.filter(function (k) { return k !== 'advances'; });
    if (!S.tripReady) t = t.filter(function (k) { return k !== 'triprq'; });
    if (t.indexOf('submit') >= 0 && t.indexOf('rest') < 0) t.splice(t.indexOf('submit') + 1, 0, 'rest');
    var meX = S.profile && empById(S.profile.employee_id);
    if ((isStaff() || r === 'manager' || X().isBackOffice(meX)) && t.indexOf('overtime') < 0) t.splice(Math.max(0, t.indexOf('-')), 0, 'overtime');
    if (S.storeReady && !isStaff() && t.indexOf('store') < 0) t.splice(Math.max(0, t.indexOf('-')), 0, 'store');
    if (!S.trkReady) t = t.filter(function (k) { return k !== 'track'; }); // تظهر «السلف» بعد تفعيل جدولها في القاعدة فقط
    return t;
  }
  var REQ = 'إجباري: ';
  var _X = null;
  function X() {
    if (!_X) _X = HR.extras({ S: S, employees: employees, empById: empById, leaves: leaves, settings: settings, today: today, isStaff: isStaff, role: role, loadData: loadData, renderShell: renderShell,
      errMsg: errMsg, stat: stat, waLink: waLink, monthNow: monthNow, monthsBack: monthsBack, uuid: uuid, openEmployee: openEmployee });
    return _X;
  }
  function openEmployee(e) {
    if (S.view !== 'employees') renderShell('employees');
    window.scrollTo(0, 0); ui.mount(document.getElementById('view'), employeeView(e));
  }
  function employeeView(e) {
    var fresh = empById(e.id) || e;
    return h('div', { class: 'emp-view' }, employeeForm(fresh), X().employeePanels(fresh, function () { openEmployee(fresh); }));
  }
  function isRequired(u) { return !!(u && u.open && String(u.note || '').indexOf(REQ) === 0); }
  function noteText(u) { var n = String((u && u.note) || ''); return n.indexOf(REQ) === 0 ? n.slice(REQ.length) : n; }
  // إشعار للموظف عند فتح تحديث إجباري لمعلوماته (مرة لكل طلب): صوت + إشعار الجهاز + زر واتساب
  function updNotify() {
    var me = S.profile && !isStaff() && empById(S.profile.employee_id); if (!me || !isRequired(me.upd) || me.upd_pending) return;
    var key = 'hr.updn.' + (me.upd.at || me.upd.opened_at || noteText(me.upd));
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) { return; }
    notify('تحديث معلوماتك إجباري', 'طلبت الموارد البشرية تحديث معلوماتك' + (noteText(me.upd) ? ': ' + noteText(me.upd) : '') + '. لا يمكنك استخدام النظام قبل الإرسال.', 'hr-upd');
  }
  function mustUpdate() { var me = S.profile && !isStaff() && empById(S.profile.employee_id); return !!(me && isRequired(me.upd) && !me.upd_pending); }
  function defaultView() {
    if (mustUpdate()) return 'myinfo';
    var q = ''; try { q = new URLSearchParams(location.search).get('view') || ''; } catch (e) {}
    return q && tabs().indexOf(q) >= 0 ? q : tabs()[0];
  }

  function renderShell(view) {
    S.view = view || defaultView();
    if (tabs().indexOf(S.view) < 0 && S.view !== 'balance') S.view = defaultView(); // لا تُفتح شاشة ليست ضمن صلاحيات الحساب
    if (mustUpdate() && S.view !== 'myinfo' && S.view !== 'account') S.view = 'myinfo';
    // زر الرجوع: كل انتقال بين الشاشات يُسجَّل في سجل المتصفح، فيعمل زر «رجوع» وزر الرجوع في الهاتف والمتصفح.
    try {
      if (!S.navPopping && history.pushState) {
        if (S.lastView && S.lastView !== S.view) { history.pushState({ hrv: S.view }, '', '#' + S.view); S.navDepth = (S.navDepth || 0) + 1; }
        else if (!S.lastView) history.replaceState({ hrv: S.view }, '', '#' + S.view);
      }
    } catch (e) {}
    S.lastView = S.view;
    var p = S.profile || {};
    var pend = isStaff() || /^(manager|leader)$/.test(role()) ? myApprovals().length : 0;
    var side = h('nav', { class: 'side', 'aria-label': 'القائمة' },
      h('div', { class: 'brand' }, h('div', { class: 'mark mark-logo' }, logoImg('brand-logo')), h('div', null, h('strong', null, 'الطائر الوطني'), h('small', null, 'قسم بي اونلاين'))),
      tabs().map(function (k) {
        if (k === '-') return h('div', { class: 'nav-sep' });
        return h('button', { type: 'button', class: 'nav-btn' + (k === S.view ? ' active' : ''), 'aria-current': k === S.view ? 'page' : null, onclick: function () { renderShell(k); } },
          icon(k), h('span', null, TITLES[k]), k === 'approve' && pend ? h('span', { class: 'count' }, String(pend)) : null);
      }));
    var initials = String(p.full_name || p.username || '؟').trim().charAt(0);
    ui.mount(root, h('div', { class: 'shell' }, side,
      h('div', { class: 'main' },
        h('header', { class: 'topbar' },
          h('div', { class: 'top-title' }, S.navDepth > 0 ? h('button', { type: 'button', class: 'btn ghost small back-btn', 'aria-label': 'رجوع', onclick: function () { history.back(); } }, '→ رجوع') : null, h('h1', null, TITLES[S.view] || ''), h('span', { class: 'badge' }, 'الإصدار ' + HR.config.version)),
          h('div', { class: 'who' }, h('div', { class: 'name' }, h('div', null, p.full_name || p.username || ''), h('div', { class: 'muted small' }, ROLE_LABEL[p.role] || p.role || '')),
            h('button', { type: 'button', class: 'btn ghost small icon-btn', title: 'الوضع الليلي / النهاري', 'aria-label': 'الوضع الليلي / النهاري', onclick: function () { var d = document.documentElement.getAttribute('data-theme') === 'dark'; HR.theme.set(d ? 'light' : 'dark'); } }, '☾'),
            h('button', { type: 'button', class: 'btn ghost small', title: 'English / العربية', onclick: function () { HR.i18n.set(HR.i18n.lang() === 'en' ? 'ar' : 'en'); } }, HR.i18n.lang() === 'en' ? 'ع' : 'EN'),
            h('div', { class: 'avatar' }, initials), h('button', { type: 'button', class: 'btn ghost small', onclick: logout }, 'خروج'))),
        h('section', { id: 'view', class: 'view' }))));
    renderView();
    startRefresh();
  }

  function renderView() {
    var v = document.getElementById('view');
    if (!v) return;
    var fn = { home: viewHome, approve: viewApprove, leaves: viewLeaves, submit: viewSubmit, employees: viewEmployees, evals: viewEvals, attendance: viewAttendance, vehicles: viewVehicles, mycar: viewMyCar, myinfo: myInfoView, trips: viewTrips, reports: viewReports, plans: X().viewPlanDesigns, balance: viewBalance, settings: viewSettings, account: viewAccount, alerts: X().viewAlerts, uniform: X().viewUniform, payroll: X().viewPayroll, coverage: X().viewCoverage, dashboard: X().viewDashboard, probation: X().viewProbation, exits: X().viewExits, training: X().viewTraining, eom: X().viewEom, orders: X().viewOrders, audit: X().viewAudit, empdb: X().viewEmpDb, perms: X().viewPermissions, auditlog: X().viewAuditLog, help: X().viewHelp, occasions: X().viewOccasions, purchases: X().viewPurchases, circulars: X().viewCirculars, swaps: X().viewSwaps, feedback: X().viewFeedback, tosign: X().viewToSign, custody: X().viewCustody, mycustody: X().viewMyCustody, bio: X().viewBio, warnings: X().viewWarnings, onboarding: X().viewOnboarding, archive: X().viewArchive, teambio: X().viewTeamBio, org: X().viewOrg, devices: X().viewDevices, accounts: X().viewAccounts, advances: X().viewAdvances, track: X().viewTrack, triprq: X().viewTripRequests, store: X().viewStore, overtime: X().viewOvertime, rest: viewRest }[S.view] || viewLeaves;
    window.scrollTo(0, 0);
    var meE = S.profile && empById(S.profile.employee_id);
    var askBar = mustUpdate() ? h('div', { class: 'confirm' }, h('strong', null, 'التحديث إجباري: '), 'طلبت الموارد البشرية تحديث معلوماتك، ولا يمكن استخدام باقي البرنامج قبل إرسالها.') :
      !isStaff() && meE && meE.upd && meE.upd.open && S.view !== 'myinfo' ? h('div', { class: 'confirm row-between' }, h('span', null, 'طلبت الموارد البشرية تحديث معلوماتك.'), h('button', { type: 'button', class: 'btn small primary', onclick: function () { renderShell('myinfo'); } }, 'تحديث الآن')) : null;
    setTimeout(updNotify, 500);
    ui.mount(v, [askBar, exportBar(), /^(home|attendance)$/.test(S.view) ? [X().myGreeting(), X().eomBanner()] : null, fn()]);
  }

  // ===================== تصدير Excel لكل شاشة فيها جدول أو قائمة =====================
  // يصدّر ما تراه في الشاشة فقط، فلا يخرج من الملف إلا ما يسمح لك النظام برؤيته (تفاصيل الموظفين للموارد البشرية فقط).
  var NO_EXPORT = /^(submit|account|help|settings|myinfo|mycar|perms|devices)$/;
  function exportBar() {
    if (NO_EXPORT.test(S.view) || (!isStaff() && settings().accounts_officer_id && settings().accounts_officer_id === S.profile.employee_id)) return null;
    var b = h('button', { type: 'button', class: 'btn small export-xlsx no-print' }, '⬇️ تصدير Excel');
    b.addEventListener('click', function () { exportView(b); });
    return h('div', { class: 'actions export-row no-print' }, b);
  }
  function cellText(el) {
    var c = el.cloneNode(true); [].forEach.call(c.querySelectorAll('button, .no-print, script, style'), function (x) { x.remove(); });
    [].forEach.call(c.querySelectorAll('select'), function (x) { var o = x.options[x.selectedIndex]; x.replaceWith(document.createTextNode(o ? o.text : '')); });
    [].forEach.call(c.querySelectorAll('input, textarea'), function (x) { x.replaceWith(document.createTextNode(x.type === 'checkbox' ? (x.checked ? '✓' : '') : x.value || '')); });
    return String(c.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function exportView(btn) {
    var v = document.getElementById('view'); if (!v) return;
    var sheets = [];
    [].forEach.call(v.querySelectorAll('table'), function (t, i) {
      if (!t.offsetParent && !t.closest('details')) return;
      var rows = [].map.call(t.querySelectorAll('tr'), function (tr) { return [].map.call(tr.children, cellText); }).filter(function (r) { return r.some(Boolean); });
      if (rows.length > 1) { var cap = t.closest('.card, .section, details'), hd = cap && cap.querySelector('h2, h3, summary'); sheets.push({ name: (hd ? cellText(hd) : '') || 'جدول ' + (i + 1), rows: rows }); }
    });
    if (!sheets.length) {
      var items = [].filter.call(v.querySelectorAll('.cards > *, .emp-row, .leave-card, .list > .card, .chain-card'), function (x) { return !x.querySelector('table'); });
      if (items.length) sheets.push({ name: TITLES[S.view] || 'القائمة', rows: [['#', 'التفاصيل']].concat(items.map(function (x, i) {
        var parts = [].map.call(x.children, cellText).filter(Boolean); return [i + 1].concat(parts.length ? parts : [cellText(x)]); })) });
    }
    if (!sheets.length) { ui.toast('لا يوجد جدول أو قائمة لتصديرها في هذه الشاشة.', 'err'); return; }
    ui.busy(btn, true);
    ui.loadScript('vendor/xlsx/xlsx.full.min.js').then(function () {
      var XL = window.XLSX, wb = XL.utils.book_new(), used = {};
      sheets.forEach(function (sh) {
        var n = sh.name.replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 28) || 'ورقة', k = n, j = 2; while (used[k]) k = n.slice(0, 25) + ' ' + j++; used[k] = 1;
        var ws = XL.utils.aoa_to_sheet(sh.rows); ws['!cols'] = (sh.rows[0] || []).map(function (_, ci) { return { wch: Math.min(45, Math.max(8, Math.max.apply(null, sh.rows.map(function (r) { return String(r[ci] || '').length; })))) }; });
        XL.utils.book_append_sheet(wb, ws, k);
      });
      wb.Workbook = { Views: [{ RTL: true }] };
      XL.writeFile(wb, (TITLES[S.view] || 'تصدير') + '-' + today() + '.xlsx');
      ui.busy(btn, false); ui.toast('تم تنزيل ملف Excel.', 'ok');
    }, function (e) { ui.busy(btn, false); ui.toast(errMsg(e), 'err'); });
  }

  // ===================== الرئيسية =====================
  function viewHome() {
    var act = employees().filter(function (e) { return e.status !== 'منفك'; });
    var t = today();
    var onLeave = leaves().filter(function (l) { return l.status === R.STATUS.approved && l.type !== 'زمنية' && l.start_date <= t && (l.end_date || l.start_date) >= t; });
    var pend = leaves().filter(function (l) { return l.status === R.STATUS.pending; });
    return h('div', null,
      isStaff() ? X().hrBoard() : h('div', { class: 'stats' },
        stat('الموظفون المستمرون', act.length), stat('في إجازة اليوم', onLeave.length), stat('طلبات معلّقة', pend.length)),
      isStaff() && pend.length ? h('p', null, h('button', { type: 'button', class: 'btn', onclick: function () { renderShell('approve'); } }, 'طلبات معلّقة بانتظار الاعتماد: ' + pend.length)) : null,
      (function () { var open = employees().filter(function (e) { return e.clearance && e.clearance.status !== 'مكتملة'; }); return open.length && isStaff() ? h('div', { class: 'section' }, h('h2', null, 'براءات ذمة مفتوحة'), h('div', { class: 'cards' }, open.map(function (e) { return h('button', { type: 'button', class: 'card emp-row', onclick: function () { ui.mount(document.getElementById('view'), clearanceView(e)); } }, h('strong', null, R.cleanText(e.full_name)), h('span', { class: 'muted small' }, e.clearance.reason + ' · ' + ui.fmtDateAr(e.clearance.resign_date))); }))) : null; })(),
      isStaff() ? X().expiryCard(6) : null,
      role() === 'management' ? null : h('h2', null, 'في إجازة اليوم'),
      role() === 'management' ? null : onLeave.length ? leaveTable(onLeave) : h('p', { class: 'muted' }, 'لا أحد في إجازة اليوم.'));
  }
  function stat(label, n) { return h('div', { class: 'stat card' }, h('div', { class: 'stat-n' }, String(n)), h('div', { class: 'muted' }, label)); }

  // ===================== الموافقات =====================
  function hrmFinalActive() {
    return !!settings().hrm_final && ((S.data && S.data.profiles) || []).some(function (p) { return p.role === 'hrmanager'; });
  }
  function myApprovals() {
    var me = S.profile.employee_id, r = role();
    return leaves().filter(function (l) {
      if (l.status !== R.STATUS.pending) return false;
      if (isStaff()) {
        if (l.mgr_status !== 'موافق') return false;
        if (r === 'hrmanager' && hrmFinalActive()) return true;
        if (r === 'hr' && hrmFinalActive()) return !l.hr_checked;
        return true;
      }
      if (l.mgr_status || l.employee_id === me) return false;
      var e = empById(l.employee_id); if (!e) return false;
      if (e.team_leader_id === me && !l.lead_status) return true;
      if (e.direct_manager_id === me && (l.lead_status === 'موافق' || !e.team_leader_id || e.team_leader_id === me)) return true;
      return false;
    }).sort(function (a, b) { return String(a.created_at).localeCompare(String(b.created_at)); });
  }

  // الموارد البشرية تستطيع الاعتماد نيابةً عن الجميع: إجازات لم يوافق عليها القائد أو المسؤول المباشر بعد
  function earlierStage() {
    if (!isStaff()) return [];
    return leaves().filter(function (l) { return l.status === R.STATUS.pending && l.mgr_status !== 'موافق' && l.mgr_status !== 'مرفوض' && l.lead_status !== 'مرفوض'; })
      .sort(function (a, b) { return String(a.created_at).localeCompare(String(b.created_at)); });
  }
  // متابعة: أين متوقف كل طلب، ومن لم يوافق بعد
  function stuckTable(all) {
    if (!all.length) return null;
    var t = today();
    function waitingOn(l) {
      var e = empById(l.employee_id) || {};
      if (!l.lead_status && e.team_leader_id && e.team_leader_id !== e.id && l.mgr_status !== 'موافق') return ['قائد الفريق', empName(e.team_leader_id)];
      if (l.mgr_status !== 'موافق') return ['المسؤول المباشر', empName(e.direct_manager_id) || '—'];
      return ['الموارد البشرية', role() === 'hr' && hrmFinalActive() && l.hr_checked ? 'مدير الموارد البشرية' : 'أنت'];
    }
    function days(l) { var c0 = String(l.created_at || '').slice(0, 10); if (!c0) return ''; var d = Math.round((new Date(t) - new Date(c0)) / 864e5); return d <= 0 ? 'اليوم' : d + ' يوم'; }
    return h('details', { class: 'card section', open: true }, h('summary', null, h('strong', null, 'متابعة الطلبات: عند منو متوقفة (' + all.length + ')')),
      h('div', { class: 'table-wrap' }, h('table', { class: 'report' }, h('thead', null, h('tr', null, ['الموظف', 'الطلب', 'متوقف عند', 'الاسم', 'منذ'].map(function (x) { return h('th', null, x); }))),
        h('tbody', null, all.map(function (l) { var w = waitingOn(l); return h('tr', null, h('td', null, empName(l.employee_id)), h('td', null, l.type + ' ' + (l.start_date || '')), h('td', null, h('span', { class: 'pill wait' }, w[0])), h('td', null, w[1]), h('td', null, days(l))); })))),
      h('p', { class: 'muted small' }, 'تقدر تعتمد أي طلب في أي مرحلة وتسبق القائد والمسؤول المباشر من القسم أدناه.'));
  }
  function viewApprove() {
    var list = myApprovals(), early = earlierStage();
    if (!list.length && !early.length) return h('p', { class: 'muted empty' }, 'لا توجد طلبات بانتظارك الآن.');
    return h('div', null, isStaff() ? stuckTable(list.concat(early)) : null, list.length ? h('div', { class: 'cards' }, list.map(approvalCard)) : h('p', { class: 'muted' }, 'لا طلبات وصلت إلى مرحلة الموارد البشرية.'),
      early.length ? h('details', { class: 'section', open: !list.length }, h('summary', null, h('strong', null, 'بانتظار القائد أو المسؤول المباشر (' + early.length + ') — يمكنك الاعتماد عنهم')),
        h('p', { class: 'muted small' }, 'اعتمادك هنا يسجّل موافقة القائد والمسؤول المباشر باسمك «نيابةً عنهم» ثم يعتمد الإجازة، ويُحفظ في سجل العمليات.'),
        h('div', { class: 'cards' }, early.map(function (l) { return approvalCard(l, true); }))) : null);
  }

  // شريط مسار الموافقة: ما تم وما بقي
  function chainBar(l) {
    var e = empById(l.employee_id) || {}, steps = R.approvalChain(e);
    var state = { lead: l.lead_status, mgr: l.mgr_status, hr: l.status === R.STATUS.approved ? 'موافق' : l.status === R.STATUS.rejected && !l.mgr_status && !l.lead_status ? null : (l.status === R.STATUS.rejected ? 'مرفوض' : null) };
    if (steps.indexOf('lead') < 0 && l.lead_status) steps = ['lead'].concat(steps);
    return h('div', { class: 'chain', 'aria-label': 'مسار الموافقة' }, h('span', { class: 'chain-step done' }, 'الموظف'), steps.map(function (k) {
      var v = state[k];
      return [h('span', { class: 'chain-sep', 'aria-hidden': 'true' }, '←'), h('span', { class: 'chain-step ' + (v === 'موافق' ? 'done' : v === 'مرفوض' ? 'no' : '') }, R.STEP_LABEL[k])];
    }));
  }

  function approvalCard(l, onBehalf) {
    var note = h('input', { type: 'text', placeholder: 'ملاحظة (اختيارية)', maxlength: 200 });
    var e = empById(l.employee_id) || {};
    var bal = R.leaveBalance(e, leaves().filter(function (x) { return x.employee_id === l.employee_id; }), String(l.start_date).slice(0, 4));
    var r = role(), staffHr = isStaff();
    var okLabel = staffHr ? (onBehalf ? 'اعتماد نيابةً عن الجميع' : r === 'hr' && hrmFinalActive() ? 'تدقيق وإحالة للمدير' : 'اعتماد نهائي') : 'موافقة';
    var okBtn = h('button', { type: 'button', class: 'btn primary', onclick: function () { decide(l, true, note.value, okBtn, onBehalf); } }, okLabel);
    var noBtn = h('button', { type: 'button', class: 'btn danger', onclick: function () { decide(l, false, note.value, noBtn, onBehalf); } }, 'رفض');
    return h('article', { class: 'card leave-card' },
      h('div', { class: 'row-between' }, h('strong', null, empName(l.employee_id)), h('span', { class: 'pill' }, l.type)),
      h('div', null, leaveWhen(l)),
      chainBar(l),
      l.reason ? h('div', { class: 'muted' }, 'السبب: ', l.reason) : null,
      l.deceased_name ? h('div', { class: 'muted' }, 'المتوفى: ', l.deceased_name, l.relation ? ' (' + l.relation + ')' : '') : null,
      l.lead_status ? h('div', { class: 'muted small' }, 'قائد الفريق: ', l.lead_status, l.lead_name ? ' — ' + l.lead_name : '') : null,
      l.mgr_status ? h('div', { class: 'muted small' }, 'المسؤول المباشر: ', l.mgr_status, l.mgr_name ? ' — ' + l.mgr_name : '') : null,
      !staffHr ? null : bal.daily ? h('div', { class: 'warn small' }, 'أجر يومي: لا رصيد إجازة اعتيادية.') :
        h('div', { class: 'small' }, 'الرصيد المتبقي هذه السنة: ', h('strong', null, String(bal.remaining)), ' يوم'),
      note, h('div', { class: 'actions' }, okBtn, noBtn));
  }

  function decide(l, approve, note, btn, onBehalf) {
    ui.busy(btn, true);
    var p;
    if (!isStaff()) {
      p = api.call('manager_decide', { p_leave: l.id, p_approve: approve, p_note: R.cleanText(note) || null });
    } else {
      var now = new Date().toISOString(), row;
      if (!approve) row = { status: R.STATUS.rejected, decided_by: S.profile.id, decided_at: now, hr_note: R.cleanText(note) || null };
      else if (role() === 'hr' && hrmFinalActive()) row = { hr_checked: true, hr_checked_by: S.profile.id, hr_checked_name: S.profile.full_name, hr_checked_at: now, hr_note: R.cleanText(note) || null };
      else row = { status: R.STATUS.approved, decided_by: S.profile.id, decided_at: now, hr_note: R.cleanText(note) || null };
      if (onBehalf && approve) {
        var by = S.profile.full_name + ' (الموارد البشرية نيابةً)';
        row = Object.assign({ status: R.STATUS.approved, decided_by: S.profile.id, decided_at: now, hr_note: R.cleanText(note) || null }, { mgr_status: 'موافق', mgr_name: by, mgr_at: now, on_behalf_by: S.profile.full_name });
        var e = empById(l.employee_id) || {};
        if (e.team_leader_id && !l.lead_status) Object.assign(row, { lead_status: 'موافق', lead_name: by, lead_at: now });
      }
      p = api.op('leaves', 'update', row, l.id);
    }
    p.then(function () {
      ui.toast(approve ? 'تم.' : 'تم الرفض.', 'ok');
      return loadData();
    }).then(renderView).catch(function (e) { ui.busy(btn, false); ui.toast(errMsg(e), 'err'); });
  }

  // ===================== تعديل إجازة مسجّلة (للموارد البشرية) =====================
  // تعديل التاريخ أو النوع أو الساعات أو الملاحظة، أو إلغاء الإجازة. الرصيد يُعاد حسابه تلقائياً لأنه يُحسب من الإجازات المعتمدة،
  // وكل تعديل يُسجَّل في سجل العمليات بمن عدّل ومتى. الإجازة المعروضة فترةً واحدة (أيام متتالية) تُحفظ بعد التعديل إجازةً واحدة.
  function leaveEditor(l) {
    if (!isStaff()) return h('p', { class: 'muted empty' }, 'تعديل الإجازات للموارد البشرية فقط.');
    var ids = l._ids && l._ids.length ? l._ids : [l.id], e = empById(l.employee_id) || {};
    var type = ui.select(R.LEAVE_TYPES, l.type), start = h('input', { type: 'date', value: l.start_date }), end = h('input', { type: 'date', value: l.end_date || l.start_date }),
      hours = h('input', { type: 'number', min: 1, max: 8, step: 0.5, value: l.hours || 1 }), reason = h('input', { type: 'text', maxlength: 200, value: l.reason || '' }),
      note = h('input', { type: 'text', maxlength: 200, placeholder: 'سبب التعديل (يُحفظ في السجل)' }),
      status = ui.select([R.STATUS.approved, R.STATUS.pending, R.STATUS.rejected], l.status),
      info = h('p', { class: 'small' }), msg = h('div', { class: 'form-msg', role: 'alert' }),
      save = h('button', { type: 'button', class: 'btn primary' }, 'حفظ التعديل'), cancel = h('button', { type: 'button', class: 'btn danger' }, 'إلغاء الإجازة');
    var endF = ui.field('إلى', end), hrsF = ui.field('عدد الساعات', hours);
    function row() {
      var t = type.value, r = { type: t, start_date: start.value, reason: R.cleanText(reason.value) || null, status: status.value };
      if (t === 'زمنية') { r.end_date = start.value; r.hours = Number(hours.value); r.days = Math.round(r.hours / R.HOURS_PER_DAY * 100) / 100; }
      else { r.end_date = end.value || start.value; r.days = R.daysBetween(r.start_date, r.end_date); r.hours = null; }
      return r;
    }
    function calc() {
      var z = type.value === 'زمنية'; endF.hidden = z; hrsF.hidden = !z;
      var r = row(), others = leaves().filter(function (x) { return x.employee_id === l.employee_id && ids.indexOf(x.id) < 0; }), yr = String(r.start_date).slice(0, 4);
      var after = R.leaveBalance(e, r.status === R.STATUS.approved ? others.concat([Object.assign({ employee_id: l.employee_id }, r)]) : others, yr);
      info.textContent = 'المدة بعد التعديل: ' + (r.type === 'زمنية' ? r.hours + ' ساعة' : r.days + ' يوم') + (after.daily ? '' : ' — الرصيد الاعتيادي المتبقي بعد التعديل: ' + after.remaining + ' يوم');
    }
    [type, start, end, hours, status].forEach(function (x) { x.addEventListener('input', calc); x.addEventListener('change', calc); });
    function apply(first, restNote) {
      var now = new Date().toISOString(), n = R.cleanText(note.value);
      var ops = [api.op('leaves', 'update', Object.assign(first, { edited_by: S.profile.full_name, edited_at: now, edit_note: n || null }), ids[0])];
      ids.slice(1).forEach(function (id) { ops.push(api.op('leaves', 'update', { status: R.STATUS.rejected, hr_note: restNote, edited_by: S.profile.full_name, edited_at: now }, id)); });
      return Promise.all(ops);
    }
    save.addEventListener('click', function () {
      msg.textContent = ''; var r = row();
      if (r.end_date < r.start_date) { msg.textContent = 'تاريخ النهاية قبل تاريخ البداية.'; return; }
      var bad = R.validateLeave(Object.assign({}, l, { document: l.document || (r.type === 'مرضية' ? 'موجود' : null) }, r), '0000-01-01'); if (bad && !/الرصيد|رصيد|التقرير الطبي|تقرير طبي/.test(bad)) { msg.textContent = bad; return; }
      ui.busy(save, true);
      apply(r, 'دُمجت في إجازة واحدة من ' + r.start_date + ' إلى ' + r.end_date).then(function () { ui.toast('حُفظ التعديل.', 'ok'); return loadData(); }).then(function () { renderShell('leaves'); }, function (er) { ui.busy(save, false); msg.textContent = errMsg(er); });
    });
    cancel.addEventListener('click', function () {
      if (!window.confirm('إلغاء هذه الإجازة؟ تعود أيامها إلى رصيد الموظف، ويبقى أثرها في سجل العمليات.')) return;
      ui.busy(cancel, true);
      apply({ status: R.STATUS.rejected, hr_note: 'ألغتها الموارد البشرية' + (R.cleanText(note.value) ? ': ' + R.cleanText(note.value) : '') }, 'ألغتها الموارد البشرية')
        .then(function () { ui.toast('أُلغيت الإجازة.', 'ok'); return loadData(); }).then(function () { renderShell('leaves'); }, function (er) { ui.busy(cancel, false); msg.textContent = errMsg(er); });
    });
    setTimeout(calc, 0);
    return h('div', null,
      h('div', { class: 'row-between' }, h('h2', null, 'تعديل إجازة ' + empName(l.employee_id)), h('button', { type: 'button', class: 'btn ghost', onclick: function () { renderShell('leaves'); } }, 'رجوع')),
      h('div', { class: 'card form-grid' }, ui.field('النوع', type), ui.field('من', start), endF, hrsF, ui.field('الحالة', status), ui.field('السبب', reason, { wide: true }), ui.field('سبب التعديل', note, { wide: true }),
        h('div', { class: 'wide' }, info, ids.length > 1 ? h('p', { class: 'muted small' }, 'هذه الفترة مسجّلة ' + ids.length + ' أيام منفصلة، وستُحفظ بعد التعديل إجازةً واحدة.') : null, msg, h('div', { class: 'actions' }, save, cancel))));
  }

  // ===================== قائمة الإجازات =====================
  function leaveWhen(l) {
    if (l.type === 'زمنية') return ui.fmtDateAr(l.start_date) + ' — ' + (l.hours || 0) + ' ساعة';
    var d = l.days || R.daysBetween(l.start_date, l.end_date);
    return (l.end_date && l.end_date !== l.start_date ? 'من ' + ui.fmtDateAr(l.start_date) + ' إلى ' + ui.fmtDateAr(l.end_date) : ui.fmtDateAr(l.start_date)) + ' — ' + d + ' يوم';
  }

  // الإجازات المسجلة يوماً بيوم لنفس الموظف ونفس النوع والحالة تُعرض فترة واحدة «من ... إلى ...» (العطلة بينها لا تقطع الفترة)
  function mergeRuns(list) {
    var wk = (settings().weekend_days || [5]).map(Number), out = [], sorted = list.slice().sort(function (a, b) { return a.employee_id === b.employee_id ? (a.type === b.type ? String(a.start_date).localeCompare(String(b.start_date)) : String(a.type).localeCompare(String(b.type))) : String(a.employee_id).localeCompare(String(b.employee_id)); });
    function nextWork(d) { var x = R.addDays ? R.addDays(d, 1) : null; if (!x) { var t = new Date(Date.parse(d + 'T00:00:00Z') + 864e5); x = t.toISOString().slice(0, 10); } var g = 0; while (wk.indexOf(new Date(x + 'T00:00:00Z').getUTCDay()) >= 0 && g++ < 3) { x = new Date(Date.parse(x + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10); } return x; }
    sorted.forEach(function (l) {
      var last = out[out.length - 1];
      if (last && l.type !== 'زمنية' && last.type === l.type && last.employee_id === l.employee_id && last.status === l.status && (last.end_date || last.start_date) < l.start_date && nextWork(last.end_date || last.start_date) >= l.start_date) {
        last.end_date = l.end_date || l.start_date; last.days = (Number(last.days) || 1) + (Number(l.days) || 1); last._n = (last._n || 1) + 1; last._ids.push(l.id); return;
      }
      out.push(Object.assign({}, l, { end_date: l.end_date || l.start_date, days: Number(l.days) || R.daysBetween(l.start_date, l.end_date || l.start_date), _ids: [l.id] }));
    });
    return out.sort(function (a, b) { return String(b.start_date).localeCompare(String(a.start_date)); });
  }
  function leaveTable(list, withName) {
    list = mergeRuns(list);
    return h('div', { class: 'table-wrap' }, h('table', null,
      h('thead', null, h('tr', null, withName === false ? null : h('th', null, 'الموظف'), h('th', null, 'النوع'), h('th', null, 'المدة'), h('th', null, 'الحالة'), isStaff() ? h('th', null, '') : null)),
      h('tbody', null, list.map(function (l) {
        var st = R.leaveStage(l, empById(l.employee_id));
        return h('tr', null, withName === false ? null : h('td', null, empName(l.employee_id)), h('td', null, l.type), h('td', null, leaveWhen(l)),
          h('td', null, h('span', { class: 'pill ' + (l.status === R.STATUS.approved ? 'ok' : l.status === R.STATUS.rejected ? 'bad' : 'wait') }, st),
            l.granted_by_hr ? h('div', { class: 'muted small', title: 'منحتها الموارد البشرية مباشرة، والتعديل عليها للموارد البشرية فقط' }, '🔒 منح مباشر — التعديل للموارد البشرية فقط') : null),
          isStaff() ? h('td', null, h('button', { type: 'button', class: 'btn small', onclick: function () { window.scrollTo(0, 0); ui.mount(document.getElementById('view'), leaveEditor(l)); } }, 'تعديل')) : null);
      }))));
  }

  function viewLeaves() {
    var mine = role() === 'employee';
    var q = h('input', { type: 'search', placeholder: 'ابحث باسم الموظف' });
    var type = ui.select([{ value: '', label: 'كل الأنواع' }].concat(R.LEAVE_TYPES), '');
    var st = ui.select([{ value: '', label: 'كل الحالات' }, R.STATUS.pending, R.STATUS.approved, R.STATUS.rejected], '');
    var out = h('div');
    function draw() {
      var nq = R.normalize(q.value);
      var list = leaves().filter(function (l) {
        if (mine && l.employee_id !== S.profile.employee_id) return false;
        if (type.value && l.type !== type.value) return false;
        if (st.value && l.status !== st.value) return false;
        if (nq && R.normalize(empName(l.employee_id)).indexOf(nq) < 0) return false;
        return true;
      }).sort(function (a, b) { return String(b.start_date).localeCompare(String(a.start_date)); });
      list = mergeRuns(list);
      var shown = list.slice(0, 200);
      ui.mount(out, [h('p', { class: 'muted small' }, (list.length > 200 ? 'عرض أحدث 200 من ' + list.length : list.length + ' إجازة') + '. الأيام المتتالية من نفس النوع تظهر فترة واحدة.'), shown.length ? leaveTable(shown, !mine) : h('p', { class: 'muted empty' }, 'لا توجد إجازات.')]);
    }
    q.addEventListener('input', debounce(draw, 200)); [type, st].forEach(function (x) { x.addEventListener('input', draw); });
    draw();
    return h('div', null, h('div', { class: 'filters' }, mine ? null : q, type, st), out);
  }

  // ===================== تقديم إجازة =====================
  function submitTargets() {
    var me = S.profile.employee_id, r = role();
    return employees().filter(function (e) {
      if (e.status === 'منفك') return false;
      if (isStaff()) return true;
      if (r === 'employee') return e.id === me;
      return e.id === me || e.team_leader_id === me || e.direct_manager_id === me;
    }).sort(function (a, b) { return String(a.full_name).localeCompare(String(b.full_name), 'ar'); });
  }

  // الاستراحة بدل الجمعة: شاشة مستقلة ورصيد مستقل، وتمر بنفس مسار الموافقة
  function viewRest() {
    var targets = submitTargets();
    if (!targets.length) return h('p', { class: 'muted empty' }, 'لا يوجد موظفون يمكنك تقديم استراحة لهم.');
    var mineFirst = targets.some(function (e) { return e.id === S.profile.employee_id; }) ? S.profile.employee_id : targets[0].id;
    var emp = ui.select(targets.map(function (e) { return { value: e.id, label: R.cleanText(e.full_name) }; }), mineFirst);
    var fri = h('select'), manual = h('input', { type: 'date' }), day = h('input', { type: 'date', value: today() }), reason = h('input', { type: 'text', maxlength: 200, placeholder: 'ملاحظة (اختيارية)' });
    var info = h('div', { class: 'info card' }), msg = h('div', { class: 'form-msg', role: 'alert' }), btn = h('button', { type: 'button', class: 'btn primary' }, 'تقديم الاستراحة');
    var grant = isStaff() ? h('input', { type: 'checkbox', checked: true }) : null;
    function refresh() {
      var e = empById(emp.value) || { id: emp.value }, fb = friBal(e);
      ui.mount(fri, [h('option', { value: '' }, fb.free.length ? 'اختر الجمعة اللي عمل فيها' : 'لا جُمع في رصيده — اكتب التاريخ يدوياً')].concat(fb.free.map(function (d) { return h('option', { value: d }, ui.fmtDateAr(d) + ' (' + fb.from[d] + ')'); })));
      if (fb.free.length) fri.value = fb.free[0];
      ui.mount(info, isStaff() ? [h('div', null, 'رصيد الاستراحة: ', h('strong', null, String(fb.remaining)), ' (عمل ' + fb.earned + ' جمعة، استُخدم ' + fb.used + ')'), h('div', { class: 'small' }, 'مسار الموافقة: ', R.approvalChain(e).map(function (k) { return R.STEP_LABEL[k]; }).join(' ← '))]
        : h('div', { class: 'small' }, 'مسار الموافقة: ', R.approvalChain(e).map(function (k) { return R.STEP_LABEL[k]; }).join(' ← ')));
    }
    emp.addEventListener('change', refresh); refresh();
    btn.addEventListener('click', function () {
      msg.textContent = '';
      var wd = fri.value || manual.value, row = { id: uuid(), employee_id: emp.value, type: 'استراحة بدل الجمعة', start_date: day.value, end_date: day.value, days: 1, hours: null, worked_date: wd, reason: R.cleanText(reason.value) || null };
      var bad = R.validateLeave(row); if (!bad && friBal(empById(emp.value) || { id: emp.value }).usedOn[wd]) bad = 'هذه الجمعة استُخدمت في استراحة سابقة.';
      if (bad) { msg.textContent = bad; return; }
      ui.busy(btn, true);
      api.op('leaves', 'insert', row).then(function () {
        if (!grant || !grant.checked) return;
        var now = new Date().toISOString(), by = S.profile.full_name + ' (منح مباشر من الموارد البشرية)', ee = empById(row.employee_id) || {};
        var up = { status: R.STATUS.approved, decided_by: S.profile.id, decided_at: now, mgr_status: 'موافق', mgr_name: by, mgr_at: now, granted_by_hr: S.profile.full_name, hr_note: 'منح مباشر' };
        if (ee.team_leader_id) Object.assign(up, { lead_status: 'موافق', lead_name: by, lead_at: now });
        return api.op('leaves', 'update', up, row.id);
      }).then(function () { ui.toast(grant && grant.checked ? 'مُنحت الاستراحة.' : 'قُدّمت الاستراحة.', 'ok'); return loadData(); }).then(function () { renderView(); }, function (e) { ui.busy(btn, false); msg.textContent = errMsg(e); });
    });
    var mine = leaves().filter(function (l) { return l.type === 'استراحة بدل الجمعة' && (isStaff() || l.employee_id === S.profile.employee_id || targets.some(function (t) { return t.id === l.employee_id; })); })
      .sort(function (a, b) { return String(b.start_date).localeCompare(String(a.start_date)); }).slice(0, 60);
    return h('div', null, h('div', { class: 'card form-grid' }, h('h3', { class: 'wide' }, 'طلب استراحة بدل الجمعة'), ui.field('الموظف', emp, { wide: true }), ui.field('الجمعة اللي عمل فيها', fri), ui.field('أو اكتب تاريخ الجمعة', manual), ui.field('يوم الاستراحة', day), ui.field('ملاحظة', reason),
      h('div', { class: 'wide' }, info), grant ? h('label', { class: 'check wide' }, grant, ' منح مباشر من الموارد البشرية: تُعتمد فوراً') : null, h('div', { class: 'wide' }, msg, btn)),
      h('h2', null, 'الاستراحات'), mine.length ? leaveTable(mine) : h('p', { class: 'muted' }, 'لا استراحات بعد.'),
      h('p', { class: 'muted small' }, 'رصيد الاستراحة منفصل عن الإجازات: يُكسب بكل جمعة عمل فيها الموظف (خفر الجمعة، أو جمعة تضيفها الموارد البشرية من صفحة رصيده)، وكل جمعة تُستخدم مرة واحدة.'));
  }
  function viewSubmit() {
    var targets = submitTargets();
    if (!targets.length) return h('p', { class: 'muted empty' }, 'لا يوجد موظفون يمكنك تقديم إجازة لهم.');
    var emp = ui.select(targets.map(function (e) { return { value: e.id, label: R.cleanText(e.full_name) }; }), targets.length === 1 ? targets[0].id : (targets.some(function (e) { return e.id === S.profile.employee_id; }) && role() === 'employee' ? S.profile.employee_id : targets[0].id));
    var type = ui.select(R.LEAVE_TYPES.filter(function (t) { return t !== 'استراحة بدل الجمعة'; }), 'اعتيادية'); // الاستراحة بدل الجمعة لها شاشتها
    var start = h('input', { type: 'date', value: today() });
    var end = h('input', { type: 'date', value: today() });
    var hours = h('input', { type: 'number', min: 1, max: R.HOURS_PER_DAY, step: 1, value: 1 });
    var worked = h('input', { type: 'date' });
    var deceased = h('input', { type: 'text', maxlength: 100 });
    var relation = ui.select(['أب', 'أم', 'زوج', 'زوجة', 'ابن', 'ابنة', 'أخ', 'أخت', 'جد', 'جدة', 'أخرى'], 'أب');
    var docInput = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,application/pdf' });
    var reason = h('textarea', { rows: 2, maxlength: 300 });
    var info = h('div', { class: 'info card' });
    var msg = h('div', { class: 'form-msg', role: 'alert' });
    var btn = h('button', { type: 'submit', class: 'btn primary' }, 'تقديم الطلب');
    // الموارد البشرية تمنح الإجازة مباشرة: تُسجَّل معتمدة فوراً وتُخصم من الرصيد بلا طلب من الموظف
    var grant = isStaff() ? h('input', { type: 'checkbox', checked: true }) : null;
    if (grant) { var syncBtn = function () { btn.textContent = grant.checked ? 'منح الإجازة (معتمدة فوراً)' : 'تقديم الطلب'; }; grant.addEventListener('change', syncBtn); syncBtn(); }

    var fEnd = ui.field('تاريخ النهاية', end), fHours = ui.field('عدد الساعات', hours), fWorked = ui.field('يوم الجمعة الذي عمل فيه', worked),
      fDec = ui.field('اسم المتوفى', deceased), fRel = ui.field('صلة القرابة', relation), fDoc = ui.field('التقرير الطبي (صورة أو PDF، حتى 3 ميغابايت)', docInput, { wide: true });

    function refresh() {
      var t = type.value;
      fEnd.hidden = t === 'زمنية'; fHours.hidden = t !== 'زمنية'; fWorked.hidden = t !== 'استراحة بدل الجمعة';
      fDec.hidden = fRel.hidden = t !== 'وفاة'; fDoc.hidden = t !== 'مرضية';
      var e = empById(emp.value) || {}, ls = leaves().filter(function (l) { return l.employee_id === emp.value; });
      var bal = R.leaveBalance(e, ls, start.value.slice(0, 4) || today().slice(0, 4));
      var lines = [], seeBal = isStaff();
      if (!seeBal) {} else if (bal.daily) lines.push(h('div', { class: 'warn' }, 'هذا الموظف بأجر يومي، وليس له رصيد إجازة اعتيادية.'));
      else lines.push(h('div', null, 'الرصيد المتبقي: ', h('strong', null, String(bal.remaining)), ' من ' + bal.entitled + ' يوم'));
      if (t === 'استراحة بدل الجمعة' && e.id) {
        var fb = friBal(e);
        if (seeBal) lines.push(h('div', null, 'رصيد الاستراحة بدل الجمعة: ', h('strong', null, String(fb.remaining)), ' (عمل ' + fb.earned + ' جمعة، استُخدم ' + fb.used + ')'));
        if (fb.free.length && !worked.value) worked.value = fb.free[0];
        if (worked.value && fb.usedOn[worked.value]) lines.push(h('div', { class: 'warn' }, 'هذه الجمعة استُخدمت في طلب استراحة سابق.'));
        else if (worked.value && !fb.from[worked.value]) lines.push(h('div', { class: 'warn small' }, 'هذه الجمعة غير محسوبة في رصيده (لا خفر مسجّل فيها). تقدر الموارد البشرية تضيفها من رصيده.'));
      }
      if (t === 'زمنية') {
        var left = R.hourlyLeftThisMonth(ls, (start.value || today()).slice(0, 7));
        if (seeBal) lines.push(h('div', null, 'الساعات الزمنية المتبقية هذا الشهر بلا خصم: ', h('strong', null, String(left))));
        if (seeBal && Number(hours.value) > left) lines.push(h('div', { class: 'warn' }, 'الساعات الزائدة تُخصم من الإجازة الاعتيادية (كل 6 ساعات = يوم).'));
      } else if (t === 'اعتيادية') {
        var n = R.daysBetween(start.value, end.value);
        lines.push(h('div', null, 'مدة الطلب: ', h('strong', null, String(n)), ' يوم'));
        if (seeBal && !bal.daily && n > bal.remaining) lines.push(h('div', { class: 'warn' }, 'المدة أكثر من الرصيد المتبقي.'));
      } else if (R.NOT_DEDUCTED.indexOf(t) >= 0) {
        lines.push(h('div', { class: 'muted' }, 'هذا النوع لا يُخصم من الرصيد.'));
      }
      lines.push(h('div', { class: 'small' }, 'مسار الموافقة: ', R.approvalChain(e).map(function (k) { return R.STEP_LABEL[k]; }).join(' ← ')));
      ui.mount(info, lines);
    }
    [emp, type, start, end, hours, worked].forEach(function (x) { x.addEventListener('input', refresh); x.addEventListener('change', refresh); });
    refresh();

    var form = h('form', { class: 'card form-grid', onsubmit: function (ev) {
      ev.preventDefault(); msg.textContent = '';
      var t = type.value;
      var row = { id: uuid(), employee_id: emp.value, type: t, start_date: start.value, reason: R.cleanText(reason.value) || null };
      if (t === 'زمنية') { row.end_date = start.value; row.hours = Number(hours.value); row.days = Math.round(row.hours / R.HOURS_PER_DAY * 100) / 100; }
      else { row.end_date = end.value || start.value; row.days = R.daysBetween(row.start_date, row.end_date); row.hours = null; }
      if (t === 'استراحة بدل الجمعة') row.worked_date = worked.value;
      if (t === 'وفاة') { row.deceased_name = R.cleanText(deceased.value); row.relation = relation.value; }
      ui.busy(btn, true, 'جارٍ الإرسال...');
      ui.readFileAsDataUrl(t === 'مرضية' ? docInput.files[0] : null, 3 * 1024 * 1024).then(function (doc) {
        if (doc) row.document = doc;
        var bad = R.validateLeave(row);
        if (!bad && t === 'استراحة بدل الجمعة') { var fb2 = friBal(empById(row.employee_id) || { id: row.employee_id }); if (fb2.usedOn[row.worked_date]) bad = 'هذه الجمعة استُخدمت في طلب استراحة سابق. اختر جمعة أخرى.'; }
        if (bad) throw new Error(bad);
        return api.op('leaves', 'insert', row).then(function () {
          if (!grant || !grant.checked) return;
          var now = new Date().toISOString(), by = S.profile.full_name + ' (منح مباشر من الموارد البشرية)', ee = empById(row.employee_id) || {};
          var up = { status: R.STATUS.approved, decided_by: S.profile.id, decided_at: now, mgr_status: 'موافق', mgr_name: by, mgr_at: now, granted_by_hr: S.profile.full_name, hr_note: 'منح مباشر' };
          if (ee.team_leader_id) Object.assign(up, { lead_status: 'موافق', lead_name: by, lead_at: now });
          return api.op('leaves', 'update', up, row.id);
        });
      }).then(function () {
        ui.toast(grant && grant.checked ? 'مُنحت الإجازة واعتُمدت.' : 'تم تقديم الطلب.', 'ok');
        return loadData().then(function () { renderShell('leaves'); });
      }).catch(function (e) { ui.busy(btn, false); msg.textContent = errMsg(e); });
    } },
      ui.field('الموظف', emp, { wide: true }), ui.field('نوع الإجازة', type), ui.field('تاريخ البداية', start), fEnd, fHours, fWorked, fDec, fRel, fDoc,
      ui.field('السبب (اختياري)', reason, { wide: true }), h('div', { class: 'wide' }, info),
      grant ? h('label', { class: 'check wide' }, grant, ' منح مباشر من الموارد البشرية: تُعتمد فوراً وتُخصم من رصيد الموظف بلا طلب منه') : null, h('div', { class: 'wide' }, msg, btn));
    return form;
  }

  // ===================== الرصيد =====================
  function balanceBlock(e) {
    var ls = leaves().filter(function (l) { return l.employee_id === e.id; });
    var y = today().slice(0, 4), b = R.leaveBalance(e, ls, y);
    if (b.daily) return h('p', { class: 'warn' }, 'العقد بأجر يومي، فلا يوجد رصيد إجازة اعتيادية.');
    return h('div', null, h('div', { class: 'stats' },
      stat('المتبقي من ' + b.entitled + ' يوم', b.remaining), stat('اعتيادية مستخدمة', b.regularUsed), stat('خصم من الساعات الزائدة', b.hourlyOverflowDays),
      stat('ساعات زمنية متبقية هذا الشهر', R.hourlyLeftThisMonth(ls, today().slice(0, 7)))), fridayBlock(e));
  }
  function friBal(e) { return R.fridayBalance(e.id, leaves(), (S.data && S.data.duties) || [], e.friday_credits || [], today()); }
  // رصيد الاستراحة بدل الجمعة: منفصل، والموارد البشرية تضيف جمعة عمل فيها الموظف
  function fridayBlock(e) {
    var fb = friBal(e), dt = h('input', { type: 'date' }), add = h('button', { type: 'button', class: 'btn small' }, '+ إضافة جمعة عمل فيها'), msg = h('div', { class: 'form-msg', role: 'alert' });
    add.addEventListener('click', function () {
      msg.textContent = ''; if (!dt.value || R.parseDate(dt.value).getUTCDay() !== 5) { msg.textContent = 'اختر يوم جمعة.'; return; }
      var cr = (e.friday_credits || []).slice(); if (cr.indexOf(dt.value) >= 0 || fb.from[dt.value]) { msg.textContent = 'هذه الجمعة محسوبة.'; return; }
      cr.push(dt.value); ui.busy(add, true);
      api.op('employees', 'update', { friday_credits: cr }, e.id).then(function () { ui.toast('أُضيفت جمعة إلى رصيده.', 'ok'); return loadData(); }).then(function () { renderView(); }, function (er) { ui.busy(add, false); msg.textContent = errMsg(er); });
    });
    return h('div', { class: 'card section' }, h('h4', null, 'رصيد الاستراحة بدل الجمعة (منفصل عن الإجازات)'),
      h('div', { class: 'stats' }, stat('جُمع عمل فيها', fb.earned), stat('استراحات مستخدمة أو مطلوبة', fb.used), stat('المتبقي', fb.remaining)),
      fb.free.length ? h('p', { class: 'small' }, 'جُمع لم يُستَرح عنها: ' + fb.free.map(function (d) { return ui.fmtDateAr(d) + ' (' + fb.from[d] + ')'; }).join('، ')) : null,
      isStaff() ? h('div', { class: 'actions' }, dt, add) : null, msg,
      h('p', { class: 'muted small' }, 'تُحسب الجمعة تلقائياً من خفر يوم الجمعة، أو تضيفها الموارد البشرية. طلب الاستراحة يمر بنفس مسار موافقة الإجازة ولا يُخصم من رصيد الإجازة.'));
  }
  function viewBalance() {
    if (!isStaff()) return h('p', { class: 'muted empty' }, 'أرصدة الإجازات تطّلع عليها الموارد البشرية فقط.');
    var e = empById(S.profile.employee_id);
    if (!e) return h('p', { class: 'muted empty' }, 'حسابك غير مرتبط بسجل موظف.');
    return h('div', null, h('h2', null, 'رصيد ' + today().slice(0, 4)), balanceBlock(e),
      h('p', { class: 'muted small' }, 'القاعدة: 21 يوماً في السنة، و6 ساعات زمنية شهرياً تسقط إن لم تُستخدم، وكل 6 ساعات زائدة تُخصم يوماً. إجازات الوفاة والولادة لا تُخصم.'));
  }

  // ===================== الموظفون =====================
  function knownValues(key, extra) {
    var seen = {}, out = [];
    (extra || []).concat(employees().map(function (e) { return e[key]; })).forEach(function (v) {
      v = R.cleanText(v); if (v && !seen[v]) { seen[v] = 1; out.push(v); }
    });
    return out;
  }
  var UNIVERSITIES = ['جامعة الموصل', 'جامعة نينوى', 'جامعة الحمدانية', 'جامعة تلعفر', 'الجامعة التقنية الشمالية', 'جامعة بغداد', 'الجامعة المستنصرية', 'الجامعة التكنولوجية', 'جامعة تكريت', 'جامعة كركوك', 'جامعة دهوك', 'جامعة صلاح الدين', 'جامعة الحدباء', 'كلية الحدباء الجامعة', 'كلية النور الجامعة', 'المعهد التقني في الموصل'];

  function viewEmployees() {
    var q = h('input', { type: 'search', placeholder: 'ابحث بالاسم أو القسم' });
    var stSel = ui.select([{ value: 'active', label: 'المستمرون' }, { value: 'left', label: 'المنفكّون' }, { value: '', label: 'الكل' }], 'active');
    // التقسيم: الأجور اليومية على حدة، ثم الملاك: من لديه سيارة، ومن ليس لديه، ومن لم يُحدَّد
    var grpSel = ui.select([{ value: 'groups', label: 'مقسّمون: سيارة / بلا سيارة / أجور يومية / تلكيف' }, { value: 'car', label: 'لديهم سيارة فقط' }, { value: 'nocar', label: 'ليس لديهم سيارة فقط' }, { value: 'daily', label: 'الأجور اليومية فقط' }, { value: 'telkaif', label: 'قضاء تلكيف فقط' }, { value: 'guard', label: 'الحارس فقط' }, { value: '', label: 'قائمة واحدة' }], 'groups');
    var out = h('div', { class: 'emp-list' });
    // موظفو قضاء تلكيف من «مكان العمل» (يقبل تلكيف أو تكليف أو مركز قضاء تلكيف)
    function telkaif(e) { return /تلكيف|تكليف/.test(String(e.work_location || '') + ' ' + String(e.work_site || '')); }
    function grp(e) { return X().isGuard(e) ? 'guard' : telkaif(e) ? 'telkaif' : e.employment_type === 'أجر يومي' ? 'daily' : e.has_car === true ? 'car' : e.has_car === false ? 'nocar' : 'unknown'; }
    var GRP = [['guard', '🛡️ الحارس'], ['car', '🚗 لديهم سيارة'], ['nocar', 'ليس لديهم سيارة'], ['unknown', 'لم يُحدَّد هل لديه سيارة'], ['daily', '🧾 الأجور اليومية'], ['telkaif', '📍 قضاء تلكيف']];
    function row(e) {
      var issues = Object.keys(R.validateEmployee(e)).length + (e.gender ? 0 : 1) + (e.edu_level ? 0 : 1);
      return h('button', { type: 'button', class: 'card emp-row', onclick: function () { openEmployee(e); } },
        h('strong', null, R.cleanText(e.full_name)), h('span', { class: 'muted small' }, [e.job_title, e.department, e.employment_type === 'أجر يومي' && !telkaif(e) ? (e.has_car === true ? 'أجر يومي · لديه سيارة' : 'أجر يومي') : '', telkaif(e) ? [e.employment_type === 'أجر يومي' ? 'أجر يومي' : '', e.has_car === true ? 'لديه سيارة' : e.has_car === false ? 'بلا سيارة' : ''].filter(Boolean).join(' · ') : ''].filter(Boolean).join(' — ')),
        issues ? h('span', { class: 'pill wait' }, 'بيانات ناقصة') : null);
    }
    function draw() {
      var nq = R.normalize(q.value), g = grpSel.value;
      var list = employees().filter(function (e) {
        if (stSel.value === 'active' && e.status === 'منفك') return false;
        if (stSel.value === 'left' && e.status !== 'منفك') return false;
        if (g && g !== 'groups' && grp(e) !== g) return false;
        return !nq || R.normalize(e.full_name).indexOf(nq) >= 0 || R.normalize(e.department).indexOf(nq) >= 0 || R.normalize(e.job_title).indexOf(nq) >= 0;
      }).sort(function (a, b) { return String(a.full_name).localeCompare(String(b.full_name), 'ar'); });
      if (g !== 'groups') { ui.mount(out, [h('p', { class: 'muted small' }, list.length + ' موظف'), list.map(row)]); return; }
      ui.mount(out, [h('div', { class: 'stats' }, GRP.map(function (x) { return stat(x[1], list.filter(function (e) { return grp(e) === x[0]; }).length); })),
        GRP.map(function (x) {
          var part = list.filter(function (e) { return grp(e) === x[0]; }); if (!part.length) return null;
          return h('details', { class: 'section emp-group', open: x[0] !== 'unknown' }, h('summary', null, h('strong', null, x[1] + ' (' + part.length + ')')), part.map(row));
        })]);
    }
    q.addEventListener('input', debounce(draw, 200)); stSel.addEventListener('change', draw); grpSel.addEventListener('change', draw); draw();
    return h('div', null, isStaff() ? updateRequestCard() : null, isStaff() ? pendingInfoCards() : null, h('div', { class: 'filters' }, q, stSel, grpSel), out);
  }

  function withSuggest(input, getKnown) {
    var box = h('div', { class: 'suggest' });
    input.addEventListener('blur', function () {
      var s = R.suggest(input.value, getKnown());
      if (!s) { ui.clear(box); return; }
      ui.mount(box, ['هل تقصد ', h('button', { type: 'button', class: 'link', onclick: function () { input.value = s; ui.clear(box); input.dispatchEvent(new Event('input')); } }, s), '؟']);
    });
    return [input, box];
  }

  function employeeForm(e) {
    var readOnly = role() === 'management';
    var full = h('input', { type: 'text', value: R.cleanText(e.full_name), maxlength: 120 });
    var fam = h('input', { type: 'text', value: R.cleanText(e.family_name), maxlength: 60 });
    var gender = ui.select([{ value: '', label: 'اختر' }, 'ذكر', 'أنثى'], e.gender || '');
    var edu = ui.select([{ value: '', label: 'اختر الشهادة' }].concat(R.EDU_LEVELS), e.edu_level || '');
    var uni = h('input', { type: 'text', value: R.cleanText(e.university), maxlength: 120, list: 'dl-uni' });
    var dept = h('input', { type: 'text', value: R.cleanText(e.univ_dept), maxlength: 120 });
    var spec = h('input', { type: 'text', value: R.cleanText(e.specialization), maxlength: 120 });
    var dl = h('datalist', { id: 'dl-uni' }, knownValues('university', UNIVERSITIES).map(function (u) { return h('option', { value: u }); }));
    var job = h('input', { type: 'text', value: R.cleanText(e.job_title), maxlength: 120 });
    var wdept = h('input', { type: 'text', value: R.cleanText(e.department), maxlength: 120 });
    var etype = ui.select(['ملاك', 'أجر يومي'], e.employment_type || 'ملاك');
    var phone = h('input', { type: 'tel', value: e.phone || '', maxlength: 20, dir: 'ltr' });
    var car = ui.select([{ value: '', label: 'غير محدد' }, { value: 'true', label: 'نعم' }, { value: 'false', label: 'لا' }], e.has_car === true ? 'true' : e.has_car === false ? 'false' : '');
    var noloc = h('input', { type: 'checkbox', checked: !!e.no_location }); // إعفاء من الموقع: لا متابعة ولا تحقق من موقع العمل عند البصمة (تبقى بصمة الوجه ورفض الموقع المزيف)
    var oldQual = e.qualification ? h('p', { class: 'muted small wide' }, 'الشهادة كما سُجّلت سابقاً: ', e.qualification) : null;

    var F = {
      full_name: ui.field('الاسم الرباعي', withSuggest(full, function () { return []; }), { wide: true, hint: 'أربعة أسماء على الأقل، مثل: علي رياض عزيز محمد' }),
      family_name: ui.field('اللقب', withSuggest(fam, function () { return knownValues('family_name'); })),
      gender: ui.field('الجنس', gender),
      edu_level: ui.field('الشهادة', edu),
      university: ui.field('الجامعة', withSuggest(uni, function () { return knownValues('university', UNIVERSITIES); })),
      univ_dept: ui.field('القسم', withSuggest(dept, function () { return knownValues('univ_dept'); })),
      specialization: ui.field('التخصص', withSuggest(spec, function () { return knownValues('specialization'); }))
    };
    function eduRefresh() {
      var need = R.eduNeedsUniversity(edu.value);
      [uni, dept, spec].forEach(function (x) { x.disabled = !need || readOnly; });
      [F.university, F.univ_dept, F.specialization].forEach(function (f) { f.classList.toggle('greyed', !need); });
    }
    edu.addEventListener('change', eduRefresh); eduRefresh();

    var msg = h('div', { class: 'form-msg', role: 'alert' });
    var btn = h('button', { type: 'submit', class: 'btn primary', hidden: readOnly }, 'حفظ');
    var form = h('form', { class: 'card form-grid editing', onsubmit: function (ev) {
      ev.preventDefault(); msg.textContent = '';
      var row = R.prepareEmployee({
        full_name: full.value, family_name: fam.value, gender: gender.value || null, edu_level: edu.value || null,
        university: uni.value, univ_dept: dept.value, specialization: spec.value,
        job_title: R.cleanText(job.value), department: R.cleanText(wdept.value), employment_type: etype.value,
        phone: R.cleanText(phone.value), has_car: car.value === '' ? null : car.value === 'true', no_location: noloc.checked || undefined
      });
      var errs = R.validateEmployee(row, { requireNew: true });
      Object.keys(F).forEach(function (k) { F[k].setError(errs[k]); });
      if (Object.keys(errs).length) { msg.textContent = 'صحّح الحقول المؤشرة.'; return; }
      ui.busy(btn, true, 'جارٍ الحفظ...');
      var confirmed = isStaff() && e.employment_type === 'أجر يومي' && row.employment_type === 'ملاك';
      api.op('employees', 'update', row, e.id).then(function () {
        ui.toast('تم حفظ بيانات الموظف.', 'ok');
        return loadData().then(function () {
          if (!confirmed) { renderShell('employees'); return; }
          // تثبيت على الملاك: نعرض إعلان التهنئة جاهزاً للتعديل، ولا يُنشر إلا بضغطك
          var holder = h('div'); ui.mount(document.getElementById('view'), [h('div', { class: 'card section' }, h('h3', null, 'ثُبّت ' + R.cleanText(e.full_name) + ' على الملاك'), h('p', { class: 'muted small' }, 'تقدر تنشر إعلان تهنئة بتثبيته لكل الموظفين، أو ترجع بدون إعلان.'), h('button', { type: 'button', class: 'btn ghost', onclick: function () { renderShell('employees'); } }, 'رجوع بدون إعلان')), holder]);
          X().announceConfirm(empById(e.id) || e, holder);
        });
      }).catch(function (er) { ui.busy(btn, false); msg.textContent = errMsg(er); });
    } },
      h('div', { class: 'row-between wide' }, h('h2', null, R.cleanText(e.full_name)), h('div', { class: 'actions' }, isStaff() ? h('button', { type: 'button', class: 'btn', onclick: function () { window.scrollTo(0, 0); ui.mount(document.getElementById('view'), clearanceView(e)); } }, e.clearance ? 'براءة الذمة (' + e.clearance.status + ')' : 'استقالة أو إنهاء خدمات') : null, h('button', { type: 'button', class: 'btn ghost', onclick: function () { renderShell('employees'); } }, 'رجوع'))),
      F.full_name, F.family_name, F.gender, F.edu_level, oldQual, F.university, F.univ_dept, F.specialization, dl,
      ui.field('العنوان الوظيفي', job), ui.field('القسم في العمل', wdept), ui.field('نوع التعيين', h('div', null, etype, isStaff() && e.employment_type === 'ملاك' ? h('button', { type: 'button', class: 'btn small', onclick: function () { var holder = document.getElementById('emp-ann') || h('div'); X().announceConfirm(e, holder); } }, '🎉 إعلان تثبيت') : null)), ui.field('الهاتف', phone), ui.field('لديه سيارة', car), ui.field('الموقع', h('label', { class: 'check' }, noloc, ' معفى من الموقع (بلا متابعة ولا موقع عمل عند البصمة)')),
      isStaff() && e.start_date && e.start_date >= R.fmtDate(new Date(Date.now() - 60 * 86400000)) ? h('div', { class: 'wide actions' }, h('button', { type: 'button', class: 'btn small', onclick: function () { X().announceWelcome(e, document.getElementById('emp-ann')); } }, '🌷 إعلان ترحيب بالموظف الجديد')) : null,
      h('div', { id: 'emp-ann', class: 'wide' }),
      isStaff() ? h('div', { class: 'wide' }, h('h3', null, 'الرصيد'), balanceBlock(e)) : null,
      h('div', { class: 'wide' }, msg, btn));
    if (readOnly) Array.prototype.forEach.call(form.querySelectorAll('input,select'), function (x) { x.disabled = true; });
    return form;
  }

  // ===================== تقييم الموظفين =====================
  function monthNow() { return today().slice(0, 7); }
  function monthsBack(n) { var out = [], d = new Date(Date.UTC(+monthNow().slice(0, 4), +monthNow().slice(5, 7) - 1, 1)); for (var i = 0; i < n; i++) { out.push(d.toISOString().slice(0, 7)); d.setUTCMonth(d.getUTCMonth() - 1); } return out; }
  function evalTargets() {
    var me = S.profile.employee_id, r = role();
    return employees().filter(function (e) {
      if (e.status === 'منفك' || e.id === me) return false;
      var pick = evalPicked(S.evalMonth || monthNow()); if (pick && pick.indexOf(e.id) < 0) return false; // الموارد البشرية تختار من يُقيَّم هذا الشهر
      if (isStaff() || evalExtra()) return true;
      if (r === 'leader') return e.team_leader_id === me;
      if (r === 'manager') return e.direct_manager_id === me || e.team_leader_id === me;
      return false;
    }).sort(function (a, b) { return String(a.full_name).localeCompare(String(b.full_name), 'ar'); });
  }
  function evalPicked(month) { var x = (settings().eval_pick || {})[month]; return Array.isArray(x) && x.length ? x : null; }
  // اختيار الموظفين واحداً واحداً لتقييم الشهر (للموارد البشرية). بلا اختيار = الكل.
  function evalPickCard(month, done) {
    var act = employees().filter(function (e) { return e.status !== 'منفك'; }).sort(function (a, b) { return String(a.full_name).localeCompare(String(b.full_name), 'ar'); });
    var cur = evalPicked(month) || [], q = h('input', { type: 'search', placeholder: 'ابحث بالاسم' }), list = h('div', { class: 'pick-list' }), boxes = {};
    act.forEach(function (e) { var c0 = h('input', { type: 'checkbox', checked: cur.indexOf(e.id) >= 0 }); boxes[e.id] = c0; list.appendChild(h('label', { class: 'check pick-row', 'data-n': R.cleanText(e.full_name) }, c0, ' ' + R.cleanText(e.full_name) + (e.job_title ? ' · ' + e.job_title : ''))); });
    q.addEventListener('input', function () { var t = R.cleanText(q.value); [].forEach.call(list.children, function (l) { l.hidden = !!t && l.dataset.n.indexOf(t) < 0; }); });
    var cnt = h('strong', null, String(cur.length)); list.addEventListener('change', function () { cnt.textContent = String(Object.keys(boxes).filter(function (k) { return boxes[k].checked; }).length); });
    var save = h('button', { type: 'button', class: 'btn primary' }, 'حفظ الاختيار'), clear = h('button', { type: 'button', class: 'btn ghost' }, 'إلغاء الاختيار (تقييم الكل)');
    function put(ids, b) { var all = Object.assign({}, settings().eval_pick || {}); if (ids.length) all[month] = ids; else delete all[month]; ui.busy(b, true);
      api.op('settings', 'update', { eval_pick: all }, settings().id).then(function () { ui.toast(ids.length ? 'اختير ' + ids.length + ' موظف للتقييم.' : 'صار التقييم للكل.', 'ok'); return loadData(); }).then(function () { done(); }, function (e) { ui.busy(b, false); ui.toast(errMsg(e), 'err'); }); }
    save.addEventListener('click', function () { put(Object.keys(boxes).filter(function (k) { return boxes[k].checked; }), save); });
    clear.addEventListener('click', function () { put([], clear); });
    return h('details', { class: 'card section' }, h('summary', null, h('strong', null, 'اختيار من يُقيَّم هذا الشهر'), ' ', cur.length ? h('span', { class: 'pill wait' }, cur.length + ' موظف') : h('span', { class: 'pill' }, 'الكل')),
      q, h('p', { class: 'small' }, 'المختارون: ', cnt), list, h('div', { class: 'actions' }, save, clear),
      h('p', { class: 'muted small' }, 'القادة والمسؤول المباشر يشوفون بس الموظفين المختارين عند التقييم.'));
  }
  function loadEvals() { return api.rpcRaw('hr_eval_list', { p_employee_id: null }).then(function (x) { S.evals = x || []; return S.evals; }); }

  function viewEvals() {
    var wrap = h('div');
    var monthSel = ui.select(monthsBack(12), S.evalMonth || monthNow());
    var formBox = h('div'), resBox = h('div'), resHead = h('h2', null, 'نتائج الشهر');
    var MODES = [{ value: 'm', label: 'تقييم شهري' }, { value: 'q', label: 'تقييم الأداء الربع سنوي' }, { value: 'h', label: 'تقييم الأداء النصف سنوي' }, { value: 'y', label: 'تقييم سنوي' }];
    if (isStaff()) MODES.push({ value: 'p', label: 'تقييم فترة التجربة' }, { value: 'a', label: 'تدقيق ونضج الموارد البشرية' });
    var mode = ui.select(MODES, S.evalMode || 'm');
    var partSel = h('select'), partField = h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'الفترة'), partSel);
    function fillParts() { var q = mode.value === 'q', o = q ? ['الربع الأول (ك2-آذار)', 'الربع الثاني (نيسان-حزيران)', 'الربع الثالث (تموز-أيلول)', 'الربع الرابع (ت1-ك1)'] : ['النصف الأول (ك2-حزيران)', 'النصف الثاني (تموز-ك1)'];
      var cur = Math.floor((+monthNow().slice(5, 7) - 1) / (q ? 3 : 6)); ui.mount(partSel, o.map(function (t, i) { return h('option', { value: String(i), selected: i === cur }, t); })); }
    partSel.addEventListener('change', function () { draw(); });
    var y0 = +monthNow().slice(0, 4), yearSel = ui.select([y0, y0 - 1, y0 - 2].map(String), S.evalYear || String(y0));
    var monthField = h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'شهر التقييم'), monthSel), yearField = h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'السنة'), yearSel);
    monthSel.addEventListener('change', function () { S.evalMonth = monthSel.value; draw(); });
    mode.addEventListener('change', function () { S.evalMode = mode.value; if (/^[qh]$/.test(mode.value)) fillParts(); draw(); });
    if (/^[qh]$/.test(mode.value)) fillParts();
    yearSel.addEventListener('change', function () { S.evalYear = yearSel.value; draw(); });
    function draw() {
      var m = mode.value, yearly = m !== 'm'; monthField.hidden = yearly; yearField.hidden = !/^[yqha]$/.test(m); partField.hidden = !/^[qh]$/.test(m);
      if (m === 'p') { resHead.textContent = 'تقييم فترة التجربة — قرار التثبيت'; ui.mount(formBox, null); ui.mount(resBox, X().viewProbation()); return; }
      if (m === 'a') { resHead.textContent = 'تدقيق ونضج الموارد البشرية ' + yearSel.value; ui.mount(formBox, null); ui.mount(resBox, hrAudit(yearSel.value)); return; }
      if (m === 'q' || m === 'h') { var n = m === 'q' ? 3 : 6, from = +partSel.value * n; resHead.textContent = partSel.options[partSel.selectedIndex].text + ' ' + yearSel.value; ui.mount(formBox, null); ui.mount(resBox, evalPeriod(yearSel.value, from, n)); return; }
      resHead.textContent = yearly ? 'التقييم السنوي ' + yearSel.value : 'نتائج الشهر';
      ui.mount(formBox, [!yearly && isStaff() ? evalPickCard(monthSel.value, draw) : null, !yearly && canEvaluate() && role() !== 'management' ? evalForm(monthSel.value, draw) : null]);
      ui.mount(resBox, yearly ? evalYear(yearSel.value) : evalResults(monthSel.value));
    }
    ui.mount(resBox, h('p', { class: 'muted' }, 'جارٍ تحميل التقييمات...'));
    loadEvals().then(draw, function (e) { ui.mount(resBox, h('p', { class: 'form-msg' }, errMsg(e))); });
    ui.append(wrap, [isStaff() ? evalTypesCard() : null, h('div', { class: 'filters' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'نوع التقييم'), mode), monthField, yearField, partField), formBox, resHead, resBox,
      h('p', { class: 'muted small' }, 'الدرجة من 50. حصة المقيّمين: قائد الفريق 35%، المسؤول المباشر 30%، الموارد البشرية 20%، الباك أوفيس 15%، وإن غاب مقيّم تُوزَّع حصته على الباقين. للفنيين بنود فنية، وللعمّال بنود خاصة بهم، ويُحدَّد النوع في سجل الموظف.')]);
    return wrap;
  }

  function evalForm(month, done) {
    var targets = evalTargets();
    if (!targets.length) return h('p', { class: 'muted' }, 'لا يوجد موظفون يمكنك تقييمهم.');
    var baseK = evalExtra() && !isStaff() && !/^(manager|leader)$/.test(role()) ? 'backoffice' : R.evalKind(role());
    var kind = baseK, tpl = R.EVAL_TEMPLATES[kind], head = h('h2', null, 'تقييمي بصفتي ' + tpl.label);
    var emp = ui.select([{ value: '', label: 'اختر الموظف' }].concat(targets.map(function (e) { return { value: e.id, label: R.cleanText(e.full_name) }; })), '');
    var scores = {}, live = h('div', { class: 'score-live' }), notes = h('textarea', { rows: 2, maxlength: 500, placeholder: 'ملاحظات (اختيارية)' });
    var itemsBox = h('div', { class: 'kpi-list' });
    var msg = h('div', { class: 'form-msg', role: 'alert' });
    var btn = h('button', { type: 'submit', class: 'btn primary' }, 'حفظ التقييم');
    function updateLive() {
      var sc = R.evalScore(kind, scores);
      ui.mount(live, sc == null ? h('span', { class: 'muted' }, 'اختر الدرجات') : [h('strong', null, R.ev50(sc)), ' ', h('span', { class: 'pill' }, R.evalGrade(sc))]);
    }
    function drawItems() {
      var ee = empById(emp.value); kind = R.evalKindFor(baseK, ee); tpl = R.EVAL_TEMPLATES[kind];
      head.textContent = 'تقييمي بصفتي ' + tpl.label + (emp.value ? ' · ' + R.staffKind(ee) : '');
      var existing = (S.evals || []).filter(function (x) { return x.employee_id === emp.value && x.period === month && x.evaluator_id === S.profile.employee_id; })[0];
      scores = existing ? Object.assign({}, existing.scores) : {};
      notes.value = existing ? existing.notes || '' : '';
      var auto = emp.value ? R.autoUnplannedScore(leaves().filter(function (l) { return l.employee_id === emp.value; }), month) : null;
      ui.mount(itemsBox, tpl.items.map(function (it) {
        if (!scores[it.k] && it.auto === 'leaves' && auto) scores[it.k] = auto.score;
        var seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': it.t });
        [1, 2, 3, 4, 5].forEach(function (n) {
          var b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(Number(scores[it.k]) === n), class: 'seg-btn' + (Number(scores[it.k]) === n ? ' on' : ''), onclick: function () {
            scores[it.k] = n; Array.prototype.forEach.call(seg.children, function (c, i) { c.classList.toggle('on', i + 1 === n); c.setAttribute('aria-checked', String(i + 1 === n)); }); updateLive();
          } }, String(n));
          seg.appendChild(b);
        });
        var hint = it.auto === 'leaves' && auto ? 'مقترح تلقائياً من الإجازات: ' + auto.count + ' هذا الشهر' : it.auto === 'attendance' ? 'سيُحسب تلقائياً من البصمة بعد ربطها بالنظام' : null;
        return h('div', { class: 'kpi' }, h('div', null, h('div', null, it.t), h('div', { class: 'muted small' }, 'من ' + (it.w / 2) + ' درجة', hint ? ' · ' + hint : '')), seg);
      }));
      itemsBox.hidden = !emp.value;
      updateLive();
    }
    emp.addEventListener('change', drawItems); drawItems();
    return h('form', { class: 'card section editing-soft', onsubmit: function (ev) {
      ev.preventDefault(); msg.textContent = '';
      if (!emp.value) { msg.textContent = 'اختر الموظف.'; return; }
      if (!R.evalComplete(kind, scores)) { msg.textContent = 'أكمل كل البنود من 1 إلى 5.'; return; }
      var sc = {}; tpl.items.forEach(function (it) { sc[it.k] = Number(scores[it.k]); }); sc._kind = kind;
      ui.busy(btn, true, 'جارٍ الحفظ...');
      api.rpcRaw('hr_eval_save', { p_eval: { employee_id: emp.value, period: month, scores: sc, total: R.evalScore(kind, sc), notes: R.cleanText(notes.value) } })
        .then(loadEvals).then(function () { ui.toast('تم حفظ التقييم.', 'ok'); done(); })
        .catch(function (e) { ui.busy(btn, false); msg.textContent = errMsg(e); });
    } },
      h('div', { class: 'row-between' }, head, live),
      ui.field('الموظف', emp), itemsBox, notes, msg, btn);
  }

  function evalResults(month) {
    var list = (S.evals || []).filter(function (x) { return x.period === month; });
    if (!list.length) return h('p', { class: 'muted empty' }, 'لا توجد تقييمات لهذا الشهر بعد.');
    var byEmp = {};
    list.forEach(function (x) { (byEmp[x.employee_id] = byEmp[x.employee_id] || []).push(x); });
    var kinds = ['leader', 'manager', 'hr', 'backoffice'];
    var rows = Object.keys(byEmp).map(function (id) { return { id: id, c: R.evalCombined(byEmp[id]) }; }).sort(function (a, b) { return (b.c.total || 0) - (a.c.total || 0); });
    return h('div', { class: 'table-wrap' }, h('table', null,
      h('thead', null, h('tr', null, h('th', null, 'الموظف'), kinds.map(function (k) { return h('th', null, R.EVAL_TEMPLATES[k].label); }), h('th', null, 'المجموع'), h('th', null, 'التقدير'), h('th', null, ''))),
      h('tbody', null, rows.map(function (r) {
        return h('tr', null, h('td', null, empName(r.id), isStaff() ? X().warnNote(r.id, month) : null), kinds.map(function (k) { return h('td', null, r.c.parts[k] != null ? R.ev50(r.c.parts[k]) : '—'); }),
          h('td', null, h('strong', null, R.ev50(r.c.total))), h('td', null, h('span', { class: 'pill ' + (r.c.total >= 80 ? 'ok' : r.c.total >= 50 ? 'wait' : 'bad') }, R.evalGrade(r.c.total))),
          h('td', null, h('button', { type: 'button', class: 'btn small', onclick: function () { window.scrollTo(0, 0); ui.mount(document.getElementById('view'), evalHistory(r.id)); } }, 'السجل')));
      }))));
  }

  // التقييم السنوي: معدّل التقييمات الشهرية للسنة (لكل شهر قُيِّم فيه الموظف)، من 50، مع تقرير سنوي يُطبع لكل موظف.
  function yearRows(year) {
    var months = []; for (var i = 1; i <= 12; i++) months.push(year + '-' + (i < 10 ? '0' : '') + i);
    var ev = (S.evals || []).filter(function (x) { return String(x.period).slice(0, 4) === year; }), ids = {};
    ev.forEach(function (x) { ids[x.employee_id] = 1; });
    return { months: months, rows: Object.keys(ids).map(function (id) {
      var m = months.map(function (mm) { var l = ev.filter(function (x) { return x.employee_id === id && x.period === mm; }); return l.length ? R.evalCombined(l).total : null; });
      var got = m.filter(function (v) { return v != null; }), avg = got.length ? Math.round(got.reduce(function (a, b) { return a + b; }, 0) / got.length) : null;
      return { id: id, m: m, n: got.length, avg: avg };
    }).sort(function (a, b) { return (b.avg || 0) - (a.avg || 0); }) };
  }
  // أنواع التقييم كما حدّدها علي، وأين يجدها في النظام (النتائج للموارد البشرية فقط)
  function evalTypesCard() {
    var T = [['تقييم فترة التجربة', 'المدير المباشر + الموارد البشرية', 'قبل نهاية الأشهر 3 أو 6 الأولى', 'قرار التثبيت', 'نوع التقييم ← تقييم فترة التجربة'],
      ['تقييم الأداء (KPIs والجدارات)', 'المدير المباشر + تقييم ذاتي', 'ربع سنوي، نصف سنوي، أو سنوي', 'المكافآت والترقيات وخطط التطوير', 'من التقييم الشهري: ربع سنوي ونصف سنوي وسنوي. التقييم الذاتي ينتظر موافقتك على تعديل القاعدة'],
      ['تقييم 360 درجة', 'المدير والزملاء والعملاء', 'سنوي (للوظائف القيادية غالباً)', 'تطوير المهارات القيادية والسلوكية', 'ينتظر موافقتك على تعديل القاعدة'],
      ['تدقيق ونضج الموارد البشرية', 'الموارد البشرية / مدقق خارجي', 'سنوي', 'الامتثال القانوني وتحسين العمليات', 'نوع التقييم ← تدقيق ونضج الموارد البشرية']];
    return h('details', { class: 'card section' }, h('summary', null, h('strong', null, 'أنواع التقييم في القسم')),
      h('div', { class: 'table-wrap' }, h('table', { class: 'report' }, h('thead', null, h('tr', null, ['نوع التقييم', 'الجهة المُقيِّمة', 'التوقيت المعتاد', 'الهدف الأساسي', 'في النظام'].map(function (x) { return h('th', null, x); }))),
        h('tbody', null, T.map(function (r) { return h('tr', null, r.map(function (x) { return h('td', null, x); })); })))));
  }
  function evalPeriod(year, from, n) {
    var d = yearRows(year), MN = ['ك2', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'ت1', 'ت2', 'ك1'].slice(from, from + n);
    var rows = d.rows.map(function (r) { var m = r.m.slice(from, from + n), got = m.filter(function (v) { return v != null; }); return { id: r.id, m: m, n: got.length, avg: got.length ? Math.round(got.reduce(function (a, b) { return a + b; }, 0) / got.length) : null }; })
      .filter(function (r) { return r.n; }).sort(function (a, b) { return b.avg - a.avg; });
    if (!rows.length) return h('p', { class: 'muted empty' }, 'لا توجد تقييمات شهرية في هذه الفترة بعد.');
    return h('div', null, h('div', { class: 'table-wrap' }, h('table', { class: 'report' },
      h('thead', null, h('tr', null, h('th', null, 'ت'), h('th', null, 'الموظف'), MN.map(function (m) { return h('th', null, m); }), h('th', null, 'المعدل من 50'), h('th', null, 'التقدير'), h('th', null, 'يُقترح'))),
      h('tbody', null, rows.map(function (r, i) {
        return h('tr', null, h('td', null, String(i + 1)), h('td', null, empName(r.id)), r.m.map(function (v) { return h('td', { class: 'small' }, v == null ? '—' : String(Math.round(v) / 2)); }),
          h('td', null, h('strong', null, R.ev50(r.avg))), h('td', null, h('span', { class: 'pill ' + (r.avg >= 80 ? 'ok' : r.avg >= 50 ? 'wait' : 'bad') }, R.evalGrade(r.avg))),
          h('td', { class: 'small' }, r.avg >= 90 ? 'مكافأة أو ترقية' : r.avg >= 70 ? 'استمرار مع خطة تطوير' : r.avg >= 50 ? 'خطة تطوير ومتابعة' : 'إنذار أو مراجعة'));
      })))), h('p', { class: 'muted small' }, 'المعدل = معدّل الأشهر المقيّمة في الفترة. «يُقترح» إرشاد للموارد البشرية فقط، والقرار لك.'));
  }
  // تدقيق ونضج الموارد البشرية: قائمة سنوية تملؤها الموارد البشرية أو مدقق خارجي، تُحفظ في إعدادات النظام
  var AUDIT_ITEMS = [['files', 'ملفات الموظفين كاملة (العقد، المستمسكات، الصور)'], ['contracts', 'العقود سارية وغير منتهية'], ['leaves', 'سجل الإجازات والأرصدة مطابق'], ['attendance', 'الحضور والبصمة منتظمة ومراجعة'],
    ['evals', 'التقييمات الشهرية مكتملة لكل الموظفين'], ['probation', 'قرارات التثبيت بعد فترة التجربة في وقتها'], ['warnings', 'العقوبات موثقة بكتب رسمية'], ['custody', 'الذمم والعهد مسجلة ومطابقة'],
    ['safety', 'السلامة المهنية والزي الموحد'], ['training', 'التدريب والدورات مسجلة'], ['privacy', 'سرية معلومات الموظفين (الموارد البشرية فقط)'], ['policies', 'اللوائح والتعاميم منشورة ومقروءة']];
  function hrAudit(year) {
    // يُحفظ في المستندات (للموارد البشرية فقط) وليس في الإعدادات، لأن الإعدادات يقرؤها كل الموظفين
    var doc = ((S.data && S.data.documents) || []).filter(function (d) { return d.category === 'تدقيق الموارد البشرية' && d.audit && d.audit.year === year; })[0];
    var cur = JSON.parse(JSON.stringify((doc && doc.audit) || { year: year, items: {} })), out = h('div'), live = h('p');
    var who = h('input', { type: 'text', maxlength: 80, value: cur.auditor || '', placeholder: 'الموارد البشرية أو اسم المدقق الخارجي' }), note = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'ملاحظات وخطة التحسين' });
    note.value = cur.note || '';
    var LV = [['', '—'], ['0', 'غير موجود'], ['1', 'جزئي'], ['2', 'مكتمل']];
    function score() { var v = AUDIT_ITEMS.map(function (x) { return cur.items[x[0]]; }).filter(function (x) { return x != null && x !== ''; }); var sum = v.reduce(function (a, b) { return a + +b; }, 0);
      var pct = v.length ? Math.round(sum / (AUDIT_ITEMS.length * 2) * 100) : null; ui.mount(live, pct == null ? 'لم يبدأ التدقيق.' : ['نسبة النضج: ', h('strong', null, pct + '%'), ' — ', pct >= 80 ? 'ناضج' : pct >= 50 ? 'متوسط' : 'يحتاج تحسيناً', ' (' + v.length + ' من ' + AUDIT_ITEMS.length + ' بنداً)']); }
    var tb = h('tbody', null, AUDIT_ITEMS.map(function (x, i) {
      var sel = ui.select(LV.map(function (l) { return { value: l[0], label: l[1] }; }), cur.items[x[0]] == null ? '' : String(cur.items[x[0]]));
      sel.addEventListener('change', function () { cur.items[x[0]] = sel.value; score(); });
      return h('tr', null, h('td', null, String(i + 1)), h('td', null, x[1]), h('td', null, sel));
    }));
    var save = h('button', { type: 'button', class: 'btn primary' }, 'حفظ التدقيق');
    save.addEventListener('click', function () {
      cur.auditor = R.cleanText(who.value); cur.note = R.cleanText(note.value); cur.at = today(); cur.by = S.profile.full_name; cur.year = year;
      ui.busy(save, true);
      (doc ? api.op('documents', 'update', { audit: cur, doc_date: today() }, doc.id) : api.op('documents', 'insert', { id: uuid(), category: 'تدقيق الموارد البشرية', title: 'تدقيق ونضج الموارد البشرية ' + year, doc_date: today(), employee_id: null, audit: cur })).then(function () { ui.toast('حُفظ التدقيق.', 'ok'); return loadData(); }).then(function () { ui.busy(save, false); }, function (e) { ui.busy(save, false); ui.toast(errMsg(e), 'err'); });
    });
    score();
    ui.mount(out, [h('div', { class: 'table-wrap' }, h('table', { class: 'report' }, h('thead', null, h('tr', null, h('th', null, 'ت'), h('th', null, 'البند'), h('th', null, 'الحالة'))), tb)), live,
      h('div', { class: 'form-grid' }, ui.field('الجهة المُقيِّمة', who), ui.field('ملاحظات', note, { wide: true })), h('div', { class: 'actions' }, save),
      cur.at ? h('p', { class: 'muted small' }, 'آخر حفظ: ' + cur.at + (cur.by ? ' — ' + cur.by : '')) : null]);
    return out;
  }
  function evalYear(year) {
    var d = yearRows(year);
    if (!d.rows.length) return h('p', { class: 'muted empty' }, 'لا توجد تقييمات في سنة ' + year + ' بعد.');
    var MN = ['ك2', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'ت1', 'ت2', 'ك1'];
    var csv = h('button', { type: 'button', class: 'btn small' }, 'تنزيل Excel (CSV)');
    csv.addEventListener('click', function () {
      var rows = [['الترتيب', 'الموظف'].concat(MN).concat(['أشهر مقيّمة', 'المعدل من 50', 'التقدير'])].concat(d.rows.map(function (r, i) { return [i + 1, empName(r.id)].concat(r.m.map(function (v) { return v == null ? '' : Math.round(v) / 2; })).concat([r.n, r.avg == null ? '' : r.avg / 2, R.evalGrade(r.avg)]); }));
      ui.downloadText('التقييم-السنوي-' + year + '.csv', '\ufeff' + rows.map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\n'), 'text/csv');
    });
    return h('div', null, h('div', { class: 'actions' }, csv), h('div', { class: 'table-wrap' }, h('table', { class: 'report' },
      h('thead', null, h('tr', null, h('th', null, 'ت'), h('th', null, 'الموظف'), MN.map(function (m) { return h('th', null, m); }), h('th', null, 'المعدل'), h('th', null, 'التقدير'), h('th', null, ''))),
      h('tbody', null, d.rows.map(function (r, i) {
        return h('tr', null, h('td', null, String(i + 1)), h('td', null, empName(r.id)), r.m.map(function (v) { return h('td', { class: 'small' }, v == null ? '—' : String(Math.round(v) / 2)); }),
          h('td', null, h('strong', null, R.ev50(r.avg))), h('td', null, h('span', { class: 'pill ' + (r.avg >= 80 ? 'ok' : r.avg >= 50 ? 'wait' : 'bad') }, R.evalGrade(r.avg))),
          h('td', null, h('button', { type: 'button', class: 'btn small', onclick: function () { printDoc(yearReport(r, year, MN, i + 1, d.rows.length)); } }, 'التقرير السنوي')));
      })))), h('p', { class: 'muted small' }, 'المعدل السنوي = معدّل الأشهر التي قُيِّم فيها الموظف خلال السنة، من 50. الأشهر غير المقيّمة لا تدخل في الحساب.'));
  }
  function yearReport(r, year, MN, rank, total) {
    var e = empById(r.id) || {}, warns = ((S.data && S.data.warnings) || []).filter(function (w) { return w.employee_id === r.id && String(w.issued_on || '').slice(0, 4) === year; });
    return h('div', { class: 'year-report' },
      h('div', { class: 'yr-head' }, logoImg('logo'), h('div', null, h('strong', null, 'الطائر الوطني — قسم بي اونلاين'), h('div', null, 'الموارد البشرية'))),
      h('h2', null, 'التقرير السنوي لتقييم الموظف — ' + year),
      h('table', { class: 'yr-info' }, h('tbody', null,
        h('tr', null, h('th', null, 'الاسم'), h('td', null, R.cleanText(e.full_name || '')), h('th', null, 'العنوان الوظيفي'), h('td', null, e.job_title || '')),
        h('tr', null, h('th', null, 'الفريق'), h('td', null, empName(e.team_leader_id) || '—'), h('th', null, 'تاريخ المباشرة'), h('td', null, ui.fmtDateAr(e.start_date) || '')))),
      h('table', { class: 'yr-months' }, h('thead', null, h('tr', null, MN.map(function (m) { return h('th', null, m); }))), h('tbody', null, h('tr', null, r.m.map(function (v) { return h('td', null, v == null ? '—' : String(Math.round(v) / 2)); })))),
      h('p', null, 'المعدل السنوي: ', h('strong', null, R.ev50(r.avg)), ' — التقدير: ', h('strong', null, R.evalGrade(r.avg)), ' — الأشهر المقيّمة: ' + r.n + ' — الترتيب ' + rank + ' من ' + total),
      h('p', null, 'العقوبات والإنذارات خلال السنة: ' + (warns.length ? warns.map(function (w) { return w.kind + ' (' + ui.fmtDateAr(w.issued_on) + ')'; }).join('، ') : 'لا توجد')),
      h('div', { class: 'yr-note' }, 'ملاحظات وتوصيات الموارد البشرية:'),
      h('div', { class: 'yr-sign' }, ['قائد الفريق', 'المسؤول المباشر', 'الموارد البشرية', 'الموظف'].map(function (t) { return h('div', null, t); })));
  }
  function printDoc(node) {
    var old = document.getElementById('print-doc'); if (old) old.remove();
    var wrap = h('div', { id: 'print-doc', class: 'print-only' }, node); document.body.appendChild(wrap); document.body.classList.add('printing-doc');
    var done = function () { document.body.classList.remove('printing-doc'); wrap.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(function () { window.print(); setTimeout(function () { if (document.body.classList.contains('printing-doc')) done(); }, 60000); }, 300);
  }
  HR.printDoc = printDoc;

  function evalHistory(empId) {
    var months = monthsBack(6).reverse();
    var vals = months.map(function (m) { return R.evalCombined((S.evals || []).filter(function (x) { return x.employee_id === empId && x.period === m; })).total; });
    var NS = 'http://www.w3.org/2000/svg', W = 560, H = 220, pad = 30, bw = (W - pad * 2) / months.length;
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'chart'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'تطور التقييم خلال 6 أشهر');
    months.forEach(function (m, i) {
      var v = vals[i], x = pad + i * bw + bw * 0.2, w = bw * 0.6;
      if (v != null) {
        var bh = (H - pad * 2) * v / 100, rect = document.createElementNS(NS, 'rect');
        rect.setAttribute('x', x); rect.setAttribute('y', H - pad - bh); rect.setAttribute('width', w); rect.setAttribute('height', bh); rect.setAttribute('rx', 6);
        rect.setAttribute('class', v >= 80 ? 'bar ok' : v >= 50 ? 'bar wait' : 'bar bad'); svg.appendChild(rect);
        var t = document.createElementNS(NS, 'text'); t.setAttribute('x', x + w / 2); t.setAttribute('y', H - pad - bh - 6); t.setAttribute('text-anchor', 'middle'); t.setAttribute('class', 'bar-v'); t.textContent = v + '%'; svg.appendChild(t);
      }
      var lb = document.createElementNS(NS, 'text'); lb.setAttribute('x', x + w / 2); lb.setAttribute('y', H - 8); lb.setAttribute('text-anchor', 'middle'); lb.setAttribute('class', 'bar-l'); lb.textContent = m; svg.appendChild(lb);
    });
    var mine = (S.evals || []).filter(function (x) { return x.employee_id === empId; }).sort(function (a, b) { return String(b.period).localeCompare(String(a.period)); });
    return h('div', null,
      h('div', { class: 'row-between' }, h('h2', null, 'سجل تقييم ' + empName(empId)), h('button', { type: 'button', class: 'btn ghost', onclick: function () { renderShell('evals'); } }, 'رجوع')),
      h('div', { class: 'card section' }, svg),
      h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'الشهر'), h('th', null, 'المقيّم'), h('th', null, 'الصفة'), h('th', null, 'الدرجة'), h('th', null, 'ملاحظات'))),
        h('tbody', null, mine.map(function (x) {
          var k = (x.scores && x.scores._kind) || R.evalKind(x.evaluator_role);
          return h('tr', null, h('td', null, x.period), h('td', null, x.evaluator_name || ''), h('td', null, (R.EVAL_TEMPLATES[k] || {}).label + (/_w$/.test(k) ? ' (عامل)' : '') || ''), h('td', null, R.ev50(x.total)), h('td', null, x.notes || ''));
        })))));
  }

  // ===================== طلب إضافة سيارة =====================
  var GOVS = ['نينوى', 'بغداد', 'أربيل', 'دهوك', 'كركوك', 'صلاح الدين', 'الأنبار', 'السليمانية', 'ديالى', 'بابل', 'كربلاء', 'النجف', 'واسط', 'القادسية', 'المثنى', 'ذي قار', 'ميسان', 'البصرة'];
  function carFields(car) {
    car = car || {};
    var f = {
      model: h('input', { type: 'text', maxlength: 60, value: car.model || '', placeholder: 'مثل: كيا ريو' }),
      car_class: ui.select(['خصوصي', 'أجرة', 'حمل', 'حكومي'], car.car_class || 'خصوصي'),
      model_year: h('input', { type: 'number', min: 1980, max: 2030, value: car.model_year || '' }),
      color: h('input', { type: 'text', maxlength: 30, value: car.color || '' }),
      plate_number: h('input', { type: 'text', maxlength: 12, value: car.plate_number || '', dir: 'ltr', inputmode: 'numeric' }),
      plate_letter_ar: h('input', { type: 'text', maxlength: 3, value: car.plate_letter_ar || '' }),
      governorate_ar: ui.select(GOVS, car.governorate_ar || 'نينوى'),
      ownership_type: ui.select(['ملك شخصي', 'ملك أحد الأقارب', 'مستأجرة'], car.ownership_type || 'ملك شخصي'),
      owner_name_on_card: h('input', { type: 'text', maxlength: 120, value: car.owner_name_on_card || '' }),
      registration_expiry: h('input', { type: 'date', value: car.registration_expiry || '' }),
      has_license: ui.select([{ value: 'true', label: 'نعم' }, { value: 'false', label: 'لا' }], car.has_license === false ? 'false' : 'true'),
      license_expiry: h('input', { type: 'date', value: car.license_expiry || '' })
    };
    return f;
  }

  // من لديه سيارة يملأ كل الحقول الأساسية إجبارياً
  var CAR_NEED = [['model', 'نوع السيارة'], ['color', 'اللون'], ['model_year', 'سنة الصنع'], ['plate_number', 'رقم اللوحة'], ['plate_letter_ar', 'حرف اللوحة'], ['owner_name_on_card', 'اسم المالك في السنوية'], ['registration_expiry', 'انتهاء السنوية']];
  function carMissing(car) {
    var need = CAR_NEED.concat(car.has_license === 'true' || car.has_license === true ? [['license_expiry', 'انتهاء إجازة السوق']] : []);
    var miss = need.filter(function (x) { var v = String(car[x[0]] || '').trim(); return !v || /^(لا ?يوجد|-|\.)$/.test(v); }).map(function (x) { return x[1]; });
    if (miss.length) return 'معلومات السيارة إجبارية لمن لديه سيارة. أكمل: ' + miss.join('، ') + '.';
    if (!/^[0-9٠-٩]{1,8}$/.test(car.plate_number)) return 'اكتب رقم السيارة بالأرقام.';
    return '';
  }

  function viewMyCar() {
    var box = h('div', null, h('p', { class: 'muted' }, 'جارٍ التحميل...'));
    api.carGet().then(function (st) { ui.mount(box, myCarBody(st || {})); }, function (e) { ui.mount(box, h('p', { class: 'form-msg' }, errMsg(e))); });
    return box;
  }

  function myCarBody(st) {
    if (st.pending) {
      var c = st.pending.car || {};
      return h('div', { class: 'card' }, h('h2', null, 'طلبك بانتظار الاعتماد'),
        h('p', null, [c.model, c.color, c.plate_number, c.plate_letter_ar, c.governorate_ar].filter(Boolean).join(' · ')),
        h('p', { class: 'muted small' }, 'أُرسل في ' + ui.fmtDateAr(String(st.pending.at || '').slice(0, 10)) + ' مع ' + (st.pending.photos || 0) + ' صور. ستصلك النتيجة بعد اعتماد الموارد البشرية.'));
    }
    var last = st.last && st.last.status === 'rejected' ? h('p', { class: 'warn' }, 'رُفض طلبك السابق' + (st.last.note ? ': ' + st.last.note : '.') + ' يمكنك التعديل والإرسال من جديد.') : null;
    var current = st.car ? h('div', { class: 'card section' }, h('h3', null, 'سيارتك المسجلة'),
      h('p', null, [st.car.model || st.car.car_class, st.car.color, st.car.plate_number, st.car.plate_letter_ar, st.car.governorate_ar].filter(Boolean).join(' · '))) : null;
    var f = carFields(st.car), photos = h('input', { type: 'file', accept: 'image/*', multiple: true, capture: 'environment' });
    var preview = h('div', { class: 'thumbs' }), shots = [];
    photos.addEventListener('change', function () {
      var files = Array.prototype.slice.call(photos.files, 0, 4); shots = []; ui.clear(preview);
      files = files.slice(0, 2);
      Promise.all(files.map(function (fl) { return ui.compressImage(fl, 440000); })).then(function (arr) {
        shots = arr; arr.forEach(function (d) { preview.appendChild(h('img', { src: d, alt: 'صورة السيارة' })); });
      }, function (e) { ui.toast(errMsg(e), 'err'); });
    });
    function fillIfEmpty(inp, v) { if (v && !inp.value) { inp.value = v; inp.classList.add('auto-filled'); } }
    var regScan = HR.docscan.scanField('صورة السنوية (مسح تلقائي: نقرأ الرقم والاسم وتاريخ الانتهاء)', function (d) { fillIfEmpty(f.plate_number, d.plate); fillIfEmpty(f.owner_name_on_card, d.name); fillIfEmpty(f.registration_expiry, d.expiry); });
    var licScan = HR.docscan.scanField('صورة إجازة السوق (مسح تلقائي لتاريخ الانتهاء)', function (d) { fillIfEmpty(f.license_expiry, d.expiry); });
    var msg = h('div', { class: 'form-msg', role: 'alert' }), btn = h('button', { type: 'submit', class: 'btn primary' }, 'إرسال طلب إضافة السيارة');
    var noBtn = h('button', { type: 'button', class: 'btn ghost', onclick: function () {
      ui.busy(noBtn, true); api.carSubmit(false).then(function () { ui.toast('سُجّل أنك لا تملك سيارة.', 'ok'); renderView(); }, function (e) { ui.busy(noBtn, false); msg.textContent = errMsg(e); });
    } }, 'لا أملك سيارة');
    var form = h('form', { class: 'card form-grid editing-soft', onsubmit: function (ev) {
      ev.preventDefault(); msg.textContent = '';
      var car = {};
      Object.keys(f).forEach(function (k) { car[k] = R.cleanText(f[k].value); });
      var miss = carMissing(car); if (miss) { msg.textContent = miss; return; }
      if (!shots.length) { msg.textContent = 'أضف صورة واحدة على الأقل للسيارة.'; return; }
      var docs = [regScan.getImage(), licScan.getImage()].filter(Boolean);
      var all = shots.slice(0, 4 - docs.length).concat(docs);
      ui.busy(btn, true, 'جارٍ الإرسال...');
      api.carSubmit(true, car, all).then(function () { ui.toast('أُرسل الطلب إلى الموارد البشرية.', 'ok'); renderView(); })
        .catch(function (e) { ui.busy(btn, false); msg.textContent = errMsg(e); });
    } },
      h('h2', { class: 'wide' }, st.car ? 'تحديث معلومات السيارة' : 'طلب إضافة سيارة'),
      ui.field('نوع السيارة', f.model), ui.field('الصنف', f.car_class), ui.field('سنة الصنع', f.model_year), ui.field('اللون', f.color),
      ui.field('رقم اللوحة', f.plate_number), ui.field('حرف اللوحة', f.plate_letter_ar), ui.field('المحافظة', f.governorate_ar), ui.field('الملكية', f.ownership_type),
      ui.field('اسم المالك في السنوية', f.owner_name_on_card), ui.field('انتهاء السنوية', f.registration_expiry), ui.field('لديك إجازة سوق', f.has_license), ui.field('انتهاء إجازة السوق', f.license_expiry),
      ui.field('صور السيارة (1 أو 2، تُصغَّر تلقائياً)', photos, { wide: true }), h('div', { class: 'wide' }, preview),
      regScan, licScan,
      h('div', { class: 'wide' }, msg, h('div', { class: 'actions' }, btn, st.car ? null : noBtn)));
    return h('div', null, last, current, form);
  }

  // طلبات السيارات بانتظار الموارد البشرية
  function carRequests() {
    return employees().filter(function (e) { return e.upd_pending && e.upd_pending.car; });
  }
  function carRequestCard(e) {
    var c = e.upd_pending.car || {}, note = h('input', { type: 'text', placeholder: 'ملاحظة (اختيارية)', maxlength: 200 });
    var ok = h('button', { type: 'button', class: 'btn primary', onclick: function () { decideCar(e, true, note.value, ok); } }, 'اعتماد وإضافة السيارة');
    var no = h('button', { type: 'button', class: 'btn danger', onclick: function () { decideCar(e, false, note.value, no); } }, 'رفض');
    var pics = (e.car_photos_pending || []).map(function (p) { return p && /^data:image\//.test(p.path) ? h('img', { src: p.path, alt: p.name || 'صورة السيارة' }) : null; });
    return h('article', { class: 'card leave-card' },
      h('div', { class: 'row-between' }, h('strong', null, R.cleanText(e.full_name)), h('span', { class: 'pill wait' }, 'طلب إضافة سيارة')),
      h('div', null, [c.model, c.car_class, c.model_year, c.color].filter(Boolean).join(' · ')),
      h('div', null, 'اللوحة: ', [c.plate_number, c.plate_letter_ar, c.governorate_ar].filter(Boolean).join(' ')),
      h('div', { class: 'muted small' }, 'السنوية تنتهي: ', ui.fmtDateAr(c.registration_expiry) || '—', ' · إجازة السوق: ', ui.fmtDateAr(c.license_expiry) || '—'),
      h('div', { class: 'thumbs' }, pics), note, h('div', { class: 'actions' }, ok, no));
  }
  function decideCar(e, okv, note, btn) {
    ui.busy(btn, true);
    api.call('info_decide', { p_id: e.id, p_ok: okv, p_note: R.cleanText(note) || null })
      .then(function () { ui.toast(okv ? 'أُضيفت السيارة إلى الموظف.' : 'رُفض الطلب.', 'ok'); return loadData(); })
      .then(renderView).catch(function (er) { ui.busy(btn, false); ui.toast(errMsg(er), 'err'); });
  }

  // ===================== طلب تحديث المعلومات =====================
  var SCOPES = [{ k: 'info', t: 'المعلومات الشخصية' }, { k: 'car', t: 'معلومات السيارة' }, { k: 'photo', t: 'الصورة الشخصية' }, { k: 'email', t: 'البريد الإلكتروني' }];
  var INFO_FIELDS = [['family_name', 'اللقب'], ['mother_name', 'اسم الأم الثلاثي'], ['birth_date', 'تاريخ الميلاد', 'date'], ['wife_name', 'اسم الزوج/الزوجة'], ['national_id', 'رقم البطاقة الوطنية'], ['phone', 'رقم الهاتف', 'tel'], ['qualification', 'التحصيل الدراسي'], ['address', 'العنوان'], ['email', 'البريد الإلكتروني', 'email']];

  function updateRequestCard() {
    var act = employees().filter(function (e) { return e.status !== 'منفك'; });
    var boxes = SCOPES.map(function (sc) { var c = h('input', { type: 'checkbox', checked: sc.k === 'info' }); c.dataset.k = sc.k; return c; });
    var who = ui.select([{ value: 'all', label: 'كل الموظفين المستمرين (' + act.length + ')' }, { value: 'some', label: 'موظفون أختارهم' }], 'all');
    var pick = h('select', { multiple: true, size: 6, hidden: true }, act.sort(function (a, b) { return String(a.full_name).localeCompare(String(b.full_name), 'ar'); }).map(function (e) { return h('option', { value: e.id }, R.cleanText(e.full_name)); }));
    who.addEventListener('change', function () { pick.hidden = who.value !== 'some'; });
    var note = h('input', { type: 'text', maxlength: 200, placeholder: 'ملاحظة تظهر للموظف، مثل: حدّث رقم هاتفك وصورة السيارة' });
    var msg = h('div', { class: 'form-msg', role: 'alert' }), confirmBox = h('div');
    var open = act.filter(function (e) { return e.upd && e.upd.open; }).length;
    var must = h('input', { type: 'checkbox', checked: true }); // إجباري افتراضياً: يصل للموظف إشعار ولا يستخدم البرنامج قبل الإرسال
    var btn = h('button', { type: 'button', class: 'btn primary' }, 'إرسال طلب التحديث');
    btn.addEventListener('click', function () {
      msg.textContent = '';
      var scope = boxes.filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.k; });
      var ids = Array.prototype.filter.call(pick.options, function (o) { return o.selected; }).map(function (o) { return o.value; });
      if (!scope.length) { msg.textContent = 'اختر ما يُطلب تحديثه.'; return; }
      if (who.value === 'some' && !ids.length) { msg.textContent = 'اختر الموظفين.'; return; }
      var n = who.value === 'all' ? act.length : ids.length;
      var go = h('button', { type: 'button', class: 'btn primary' }, 'نعم، افتح التحديث لـ ' + n + ' موظف'), req = must.checked;
      go.addEventListener('click', function () {
        ui.busy(go, true);
        api.call('info_open', { p_all: who.value === 'all', p_ids: who.value === 'all' ? [] : ids, p_scope: scope, p_note: (req ? REQ : '') + R.cleanText(note.value) })
          .then(function () { ui.toast('فُتح التحديث لـ ' + n + ' موظف. المعلومات الحالية تبقى حتى تعتمد الجديدة.', 'ok'); return loadData(); })
          .then(function () { renderShell('employees'); }).catch(function (e) { ui.busy(go, false); msg.textContent = errMsg(e); });
      });
      ui.mount(confirmBox, h('div', { class: 'confirm' }, h('p', null, 'سيظهر لـ ' + n + ' موظف طلب بتحديث: ' + scope.map(function (k) { return SCOPES.filter(function (x) { return x.k === k; })[0].t; }).join('، ') + '. تبقى معلوماتهم الحالية كما هي حتى تعتمد الموارد البشرية الجديدة.' + (req ? ' التحديث إجباري: لا يستخدمون باقي البرنامج قبل إرساله.' : '')),
        h('div', { class: 'actions' }, go, h('button', { type: 'button', class: 'btn ghost', onclick: function () { ui.clear(confirmBox); } }, 'إلغاء'))));
    });
    return h('details', { class: 'card section' }, h('summary', null, h('strong', null, 'طلب تحديث المعلومات من الموظفين'), open ? h('span', { class: 'pill wait' }, ' مفتوح الآن لـ ' + open + ' موظف') : null),
      h('div', { class: 'actions' }, boxes.map(function (c, i) { return h('label', { class: 'check' }, c, ' ' + SCOPES[i].t); })),
      ui.field('لمن', who), pick, ui.field('ملاحظة', note), h('label', { class: 'check' }, must, ' تحديث إجباري: لا يستخدم الموظف باقي البرنامج قبل إرساله'), msg, btn, confirmBox);
  }

  // معلومات بانتظار اعتماد الموارد البشرية (غير السيارة، فالسيارة في قسم المركبات)
  function pendingInfoCards() {
    var list = employees().filter(function (e) { return e.upd_pending && !(e.upd_pending.car && !Object.keys(e.upd_pending.data || {}).length); });
    if (!list.length) return null;
    return h('div', { class: 'section' }, h('h2', null, 'معلومات محدّثة بانتظار الاعتماد (' + list.length + ')'), h('div', { class: 'cards' }, list.map(function (e) {
      var d = e.upd_pending.data || {}, note = h('input', { type: 'text', maxlength: 200, placeholder: 'ملاحظة (اختيارية)' });
      var rows = Object.keys(d).filter(function (k) { return k !== 'face'; }).map(function (k) {
        var lab = (INFO_FIELDS.filter(function (f) { return f[0] === k; })[0] || [k, k === 'photo' ? 'الصورة' : k])[1];
        return h('div', { class: 'small' }, h('strong', null, lab + ': '), k === 'photo' ? 'صورة جديدة' : String(d[k]), k !== 'photo' && e[k] ? h('span', { class: 'muted' }, ' (كان: ' + e[k] + ')') : null);
      });
      var ok = h('button', { type: 'button', class: 'btn primary', onclick: function () { decideCar(e, true, note.value, ok); } }, 'اعتماد');
      var no = h('button', { type: 'button', class: 'btn danger', onclick: function () { decideCar(e, false, note.value, no); } }, 'رفض');
      return h('article', { class: 'card leave-card' }, h('strong', null, R.cleanText(e.full_name)), rows, e.upd_pending.car ? h('div', { class: 'small muted' }, 'ومعها معلومات سيارة (في قسم المركبات أيضاً)') : null, note, h('div', { class: 'actions' }, ok, no));
    })));
  }

  // الموظف: نموذج «معلوماتي» حين تفتح الموارد البشرية التحديث
  function myInfoView() {
    var me = empById(S.profile.employee_id);
    if (!me) return h('p', { class: 'muted empty' }, 'حسابك غير مرتبط بسجل موظف.');
    if (me.upd_pending) return h('div', { class: 'card' }, h('h2', null, 'معلوماتك المحدّثة بانتظار اعتماد الموارد البشرية'), h('p', { class: 'muted' }, 'أُرسلت في ' + ui.fmtDateAr(String(me.upd_pending.at || '').slice(0, 10)) + '.'));
    if (!(me.upd && me.upd.open)) return h('div', { class: 'card' }, h('p', null, 'تحديث المعلومات مغلق الآن. تفتحه الموارد البشرية عند الحاجة.'));
    var scope = me.upd.scope || ['info'], inputs = {}, photo = null, carF = null, shots = [];
    var fields = INFO_FIELDS.filter(function (f) { return scope.indexOf('info') >= 0 ? f[0] !== 'email' || scope.indexOf('email') >= 0 || true : (f[0] === 'email' && scope.indexOf('email') >= 0); });
    var form = h('form', { class: 'card form-grid editing-soft' }, h('h2', { class: 'wide' }, 'تحديث معلوماتي'), noteText(me.upd) ? h('p', { class: 'wide warn' }, noteText(me.upd)) : null);
    fields.forEach(function (f) { var i = h('input', { type: f[2] || 'text', maxlength: 200, value: me[f[0]] || '' }); inputs[f[0]] = i; form.appendChild(ui.field(f[1], i)); });
    if (scope.indexOf('photo') >= 0) { photo = h('input', { type: 'file', accept: 'image/*', capture: 'user' }); form.appendChild(ui.field('الصورة الشخصية', photo, { wide: true })); }
    if (scope.indexOf('car') >= 0) {
      carF = carFields(((S.data && S.data.vehicles) || []).filter(function (v) { return v.employee_id === me.id; })[0]);
      form.appendChild(h('h3', { class: 'wide' }, 'معلومات السيارة'));
      form.appendChild(h('p', { class: 'wide small' }, '📷 صورة السيارة تُضاف مع معلوماتها من شاشة «سيارتي». ', h('button', { type: 'button', class: 'btn small', onclick: function () { renderShell('mycar'); } }, 'فتح «سيارتي»')));
      ['car_class', 'model_year', 'plate_number', 'plate_letter_ar', 'governorate_ar', 'ownership_type', 'owner_name_on_card', 'registration_expiry', 'has_license', 'license_expiry'].forEach(function (k) { form.appendChild(ui.field({ car_class: 'الصنف', model_year: 'سنة الصنع', plate_number: 'رقم اللوحة', plate_letter_ar: 'حرف اللوحة', governorate_ar: 'المحافظة', ownership_type: 'الملكية', owner_name_on_card: 'اسم المالك في السنوية', registration_expiry: 'انتهاء السنوية', has_license: 'لديك إجازة سوق', license_expiry: 'انتهاء إجازة السوق' }[k], carF[k])); });
    }
    var msg = h('div', { class: 'form-msg', role: 'alert' }), btn = h('button', { type: 'submit', class: 'btn primary' }, 'إرسال للاعتماد');
    form.appendChild(h('div', { class: 'wide' }, h('p', { class: 'muted small' }, 'تبقى معلوماتك الحالية كما هي حتى تعتمد الموارد البشرية الجديدة.'), msg, btn));
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); msg.textContent = '';
      var data = {}; Object.keys(inputs).forEach(function (k) { var v = R.cleanText(inputs[k].value); if (v && v !== R.cleanText(me[k])) data[k] = v; });
      var car = null;
      if (carF) { car = {}; Object.keys(carF).forEach(function (k) { car[k] = R.cleanText(carF[k].value); }); var cm = carMissing(car); if (cm) { msg.textContent = cm; return; } }
      ui.busy(btn, true, 'جارٍ الإرسال...');
      (photo && photo.files[0] ? ui.compressImage(photo.files[0], 380000) : Promise.resolve(null)).then(function (ph) {
        if (ph) data.photo = ph;
        return api.call('info_submit', { p_data: data, p_car: car });
      }).then(function () { ui.toast('أُرسلت معلوماتك للاعتماد.', 'ok'); return loadData(); }).then(function () { renderShell('myinfo'); })
        .catch(function (e) { ui.busy(btn, false); msg.textContent = errMsg(e); });
    });
    return form;
  }

  // حذف معلومات سيارة موظف (الموارد البشرية)، بعد تأكيد صريح
  function deleteCarButton(v, e) {
    var b = h('button', { type: 'button', class: 'btn small danger' }, 'حذف');
    b.addEventListener('click', function () {
      var row = b.closest('tr'), box = h('div', { class: 'confirm' }, h('p', null, 'حذف معلومات سيارة ' + R.cleanText(e.full_name) + ' نهائياً؟ الأفضل طلب تحديثها، فتبقى القديمة حتى تصل الجديدة.'));
      var yes = h('button', { type: 'button', class: 'btn danger small' }, 'نعم، احذفها'), upd = h('button', { type: 'button', class: 'btn small' }, 'اطلب تحديثها بدلاً من الحذف');
      yes.addEventListener('click', function () { ui.busy(yes, true); api.op('vehicles', 'remove', null, v.id).then(function () { ui.toast('حُذفت معلومات السيارة.', 'ok'); return loadData(); }).then(function () { renderShell('vehicles'); }).catch(function (er) { ui.busy(yes, false); ui.toast(errMsg(er), 'err'); }); });
      upd.addEventListener('click', function () { ui.busy(upd, true); api.call('info_open', { p_all: false, p_ids: [e.id], p_scope: ['car'], p_note: 'حدّث معلومات سيارتك' }).then(function () { ui.toast('طُلب من الموظف تحديث سيارته.', 'ok'); return loadData(); }).then(function () { renderShell('vehicles'); }).catch(function (er) { ui.busy(upd, false); ui.toast(errMsg(er), 'err'); }); });
      box.appendChild(h('div', { class: 'actions' }, upd, yes));
      var cell = row ? row.lastChild : b.parentNode; ui.mount(cell, box);
    });
    return b;
  }

  // ===================== الحضور والمركبات والإعدادات =====================
  // ===================== الحضور بالوجه والموقع =====================
  var FACE_BASE = 'vendor/face/models';
  function isNative() { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); }
  function faceReady() {
    return ui.loadScript('vendor/face/face-api.js').then(function () {
      var f = window.faceapi;
      if (f.__hrLoaded) return f;
      return Promise.all([f.nets.tinyFaceDetector.loadFromUri(FACE_BASE), f.nets.faceLandmark68Net.loadFromUri(FACE_BASE), f.nets.faceRecognitionNet.loadFromUri(FACE_BASE)])
        .then(function () { f.__hrLoaded = true; return f; });
    });
  }
  function openCamera(video) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('الكاميرا غير متاحة على هذا الجهاز.'));
    return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false }).then(function (st) { video.srcObject = st; return video.play().then(function () { return st; }); });
  }
  function stopCamera(st) { if (st) st.getTracks().forEach(function (t) { t.stop(); }); }
  function grabFace(video) {
    return faceReady().then(function (f) {
      return f.detectSingleFace(video, new f.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })).withFaceLandmarks().withFaceDescriptor();
    }).then(function (r) {
      if (!r) throw new Error('لم يظهر وجه واضح. قرّب وجهك من الكاميرا في إضاءة جيدة.');
      var c = document.createElement('canvas'), k = Math.min(1, 320 / video.videoWidth); c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
      c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
      return { desc: Array.prototype.map.call(r.descriptor, function (x) { return Math.round(x * 1e6) / 1e6; }), photo: c.toDataURL('image/jpeg', 0.7) };
    });
  }
  function getPosition() {
    return new Promise(function (res, rej) {
      if (!navigator.geolocation) return rej(new Error('تحديد الموقع غير متاح.'));
      navigator.geolocation.getCurrentPosition(function (p) { res(p.coords); }, function (er) {
        rej(new Error(er && er.code === 1 ? 'الموقع غير مسموح لهذا التطبيق. افتح إعدادات الهاتف > التطبيقات > نظام الموارد البشرية > الأذونات، واسمح بالموقع، ثم اضغط «فتح الموقع».'
          : er && er.code === 2 ? 'الموقع (GPS) مغلق في هاتفك. افتح الموقع من شريط الإعدادات السريعة أعلى الشاشة، ثم اضغط «فتح الموقع».'
          : 'لم يُحدَّد موقعك في الوقت المحدد. تأكد أن الموقع مفتوح وأنك في مكان مكشوف، ثم أعد المحاولة.'));
      }, { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 });
    });
  }

  function checkInCard() {
    var video = h('video', { playsinline: true, muted: true, class: 'cam', hidden: true }), stream = null;
    var out = h('div', { class: 'att-out', role: 'status' });
    var btn = h('button', { type: 'button', class: 'btn primary big' }, 'تسجيل الحضور');
    // الموقع يُطلب ويُفتح عند المباشرة بتسجيل الحضور، ولا يُسجَّل الحضور بدونه. لا تتبّع بعد التسجيل.
    var locState = h('div', { class: 'loc-state small', role: 'status' }), locBtn = h('button', { type: 'button', class: 'btn small' }, 'فتح الموقع');
    function showLoc(ok, txt) { locState.className = 'loc-state small ' + (ok ? 'ok' : 'bad'); locState.textContent = txt; locBtn.hidden = !!ok; }
    function askLoc() {
      showLoc(false, 'جارٍ فتح الموقع...');
      getPosition().then(function (c) { showLoc(true, 'الموقع مفتوح (دقة ' + Math.round(c.accuracy) + ' م). تقدر تسجّل حضورك.'); }, function (e) { showLoc(false, errMsg(e)); });
    }
    locBtn.addEventListener('click', askLoc);
    if (isNative() || location.protocol === 'https:') setTimeout(askLoc, 300);
    btn.addEventListener('click', function () {
      ui.busy(btn, true, 'جارٍ تحديد الموقع...'); ui.clear(out);
      var coords;
      getPosition().then(function (c) { coords = c; btn.textContent = 'انظر إلى الكاميرا...'; video.hidden = false; return openCamera(video); })
        .then(function (st) { stream = st; return new Promise(function (r) { setTimeout(r, 900); }); })
        .then(function () { return grabFace(video); })
        .then(function (fc) {
          stopCamera(stream); video.hidden = true; btn.textContent = 'جارٍ التسجيل...';
          return api.call('attendance_check', { p_kind: 'in', p_lat: coords.latitude, p_lng: coords.longitude, p_acc: coords.accuracy, p_desc: fc.desc, p_photo: fc.photo,
            p_native: isNative(), p_platform: isNative() ? 'android' : (/iPhone|iPad/.test(navigator.userAgent) ? 'ios' : 'web'), p_mock: false, p_device: { app: HR.config.version } });
        })
        .then(function (r) {
          ui.busy(btn, false);
          if (r && r.ok) ui.mount(out, h('div', { class: 'ok-box' }, h('strong', null, 'سُجّل حضورك الساعة ' + r.time), h('div', null, (r.status || '') + (r.late_min ? ' · تأخير ' + r.late_min + ' دقيقة' : '') + (r.site ? ' · ' + r.site : ''))));
          else ui.mount(out, h('div', { class: 'bad-box' }, (r && r.error) || 'تعذّر التسجيل.'));
          loadData().then(function () {}, function () {});
        })
        .catch(function (e) { stopCamera(stream); video.hidden = true; ui.busy(btn, false); ui.mount(out, h('div', { class: 'bad-box' }, errMsg(e))); if (!coords) showLoc(false, errMsg(e)); });
    });
    return h('div', { class: 'card section att-card' }, h('h2', null, 'تسجيل الحضور اليومي'), h('div', { class: 'actions' }, locState, locBtn),
      h('p', { class: 'muted' }, isNative() ? 'يتحقق النظام من موقعك ومن وجهك ثم يسجّل حضورك.' : 'تسجيل الحضور يعمل من تطبيق الهاتف الرسمي فقط، لأنه يتحقق من الموقع والوجه.'),
      btn, video, out);
  }

  function faceEnrollCard() {
    var emp = ui.select([{ value: '', label: 'اختر الموظف' }].concat(employees().filter(function (e) { return e.status !== 'منفك'; }).sort(function (a, b) { return String(a.full_name).localeCompare(String(b.full_name), 'ar'); }).map(function (e) { return { value: e.id, label: R.cleanText(e.full_name) }; })), '');
    var video = h('video', { playsinline: true, muted: true, class: 'cam', hidden: true }), stream = null, out = h('div', { class: 'small', role: 'status' });
    var start = h('button', { type: 'button', class: 'btn' }, 'فتح الكاميرا');
    var take = h('button', { type: 'button', class: 'btn primary', hidden: true }, 'التقاط عيّنة');
    var stop = h('button', { type: 'button', class: 'btn ghost', hidden: true }, 'إغلاق');
    start.addEventListener('click', function () {
      if (!emp.value) { out.textContent = 'اختر الموظف أولاً.'; return; }
      ui.busy(start, true, 'جارٍ التحميل...');
      faceReady().then(function () { return openCamera(video); }).then(function (st) { stream = st; video.hidden = false; take.hidden = false; stop.hidden = false; start.hidden = true; ui.busy(start, false); out.textContent = 'التقط 3 عيّنات بزوايا مختلفة قليلاً.'; })
        .catch(function (e) { ui.busy(start, false); out.textContent = errMsg(e); });
    });
    take.addEventListener('click', function () {
      ui.busy(take, true, 'جارٍ...');
      grabFace(video).then(function (fc) { return api.call('face_add', { p_emp: emp.value, p_desc: fc.desc, p_photo: fc.photo }); })
        .then(function (r) { ui.busy(take, false); out.textContent = 'حُفظت العيّنة. عدد العيّنات: ' + ((r && r.n) || '؟'); })
        .catch(function (e) { ui.busy(take, false); out.textContent = errMsg(e); });
    });
    stop.addEventListener('click', function () { stopCamera(stream); video.hidden = true; take.hidden = true; stop.hidden = true; start.hidden = false; });
    var faces = ((S.data && S.data.face_profiles) || []).length;
    return h('div', { class: 'card section' }, h('h3', null, 'تسجيل بصمة وجه موظف'), h('p', { class: 'muted small' }, 'المسجّلة وجوههم: ' + faces + ' موظف. الموظف بلا بصمة وجه لا يستطيع تسجيل الحضور.'),
      ui.field('الموظف', emp), h('div', { class: 'actions' }, start, take, stop), video, out);
  }

  function viewAttendance() {
    var t = today();
    var att = ((S.data && S.data.attendance) || []).slice().sort(function (a, b) { return String(b.day || b.date).localeCompare(String(a.day || a.date)); });
    var mine = isStaff() || role() === 'management' ? att : att.filter(function (a) { return a.employee_id === S.profile.employee_id || role() !== 'employee'; });
    var onLeave = leaves().filter(function (l) { return l.status === R.STATUS.approved && l.start_date <= t && (l.end_date || l.start_date) >= t; });
    return h('div', null,
      S.profile.employee_id && role() !== 'management' ? checkInCard() : null,
      isStaff() ? faceEnrollCard() : null,
      h('h2', null, 'سجل الحضور'),
      mine.length ? h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'الموظف'), h('th', null, 'اليوم'), h('th', null, 'الوقت'), h('th', null, 'الحالة'), h('th', null, 'الموقع'))),
        h('tbody', null, mine.slice(0, 200).map(function (a) {
          return h('tr', null, h('td', null, empName(a.employee_id)), h('td', null, ui.fmtDateAr(a.day || a.date)), h('td', null, a.in_time || a.time_in || a.time || ''),
            h('td', null, h('span', { class: 'pill ' + (a.late_min ? 'wait' : 'ok') }, (a.status || 'حاضر') + (a.late_min ? ' · ' + a.late_min + ' د' : ''))), h('td', null, a.site || ''));
        })))) : h('p', { class: 'muted' }, 'لا توجد تسجيلات حضور بعد. حركات جهاز البصمة BioTime تُضاف في الإصدار 3.11.'),
      h('h2', null, 'المجازون اليوم'), onLeave.length ? leaveTable(onLeave) : h('p', { class: 'muted' }, 'لا أحد مجاز اليوم.'));
  }

  // ===================== الخريطة =====================
  function viewMap() {
    var box = h('div', { class: 'map', id: 'map' }), list = h('div');
    var locs = ((S.data && S.data.loc) || []).filter(function (l) { return l && l.lat != null && l.lng != null; });
    var sites = (settings().att_sites || []).filter(function (x) { return x.active !== false; });
    ui.loadCss('vendor/leaflet/leaflet.css');
    ui.loadScript('vendor/leaflet/leaflet.js').then(function () {
      var L = window.L; L.Icon.Default.imagePath = 'vendor/leaflet/images/';
      var c = sites[0] || { lat: 36.3548, lng: 43.1008 };
      var m = L.map(box, { attributionControl: true }).setView([c.lat, c.lng], 11);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap', referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(m);
      sites.forEach(function (st) { L.circle([st.lat, st.lng], { radius: st.radius || 150, color: '#0e5a6b' }).addTo(m).bindPopup(h('div', null, h('strong', null, st.name || 'موقع العمل'), h('div', null, 'نطاق ' + (st.radius || 150) + ' م'))); });
      var pts = [];
      locs.forEach(function (l) {
        pts.push([l.lat, l.lng]);
        L.marker([l.lat, l.lng]).addTo(m).bindPopup(h('div', null, h('strong', null, empName(l.employee_id)), h('div', null, (l.src || '') + (l.site ? ' · ' + l.site : '')), h('div', { class: 'muted' }, l.at ? new Date(l.at).toLocaleString('ar-IQ') : '')));
      });
      if (pts.length) m.fitBounds(pts.concat(sites.map(function (x) { return [x.lat, x.lng]; })), { padding: [30, 30], maxZoom: 14 });
      setTimeout(function () { m.invalidateSize(); }, 200);
    }, function (e) { ui.mount(box, h('p', { class: 'form-msg' }, errMsg(e))); });
    ui.mount(list, locs.length ? h('p', { class: 'muted small' }, locs.length + ' آخر موقع مسجّل. يتحدث الموقع عند كل تسجيل حضور.') : h('p', { class: 'muted small' }, 'لا توجد مواقع مسجّلة بعد. يظهر موقع الموظف هنا بعد أول تسجيل حضور من التطبيق.'));
    return h('div', null, box, list);
  }

  // ===================== الطلعات خارج الموصل =====================
  var NINEVEH = ['الحمدانية', 'تلكيف', 'تلعفر', 'سنجار', 'الشيخان', 'الحضر', 'البعاج', 'مخمور', 'عقرة', 'برطلة', 'بعشيقة', 'النمرود', 'القوش', 'وانة', 'فايدة', 'زمار', 'ربيعة', 'القيارة', 'حمام العليل', 'الشورة', 'المحلبية', 'العياضية', 'القحطانية', 'الشمال', 'بادوش', 'الرشيدية', 'القيروان', 'تل عبطة', 'أخرى'];
  function viewTrips() {
    var trips = ((S.data && S.data.trips) || []).slice().sort(function (a, b) { return String(b.start_date).localeCompare(String(a.start_date)); });
    var vs = (S.data && S.data.vehicles) || [];
    var act = employees().filter(function (e) { return e.status !== 'منفك'; }).sort(function (a, b) { return String(a.full_name).localeCompare(String(b.full_name), 'ar'); });
    var emp = ui.select([{ value: '', label: 'المسؤول عن الطلعة' }].concat(act.map(function (e) { return { value: e.id, label: R.cleanText(e.full_name) }; })), '');
    var dist = ui.select(NINEVEH, 'تلكيف'), purpose = h('input', { type: 'text', maxlength: 200, placeholder: 'مثل: تنصيب مشتركين جدد' });
    var d1 = h('input', { type: 'date', value: today() }), d2 = h('input', { type: 'date', value: today() }), t1 = h('input', { type: 'time', value: '09:00' }), t2 = h('input', { type: 'time', value: '15:00' });
    var veh = ui.select([{ value: '', label: 'بدون سيارة' }].concat(vs.map(function (v) {
      var bad = !R.carUsableForTrip(v);
      return { value: v.id, label: empName(v.employee_id) + ' · ' + [v.model || v.car_class, v.plate_number].filter(Boolean).join(' ') + (bad ? ' (غير صالحة)' : '') };
    })), '');
    var comp = h('select', { multiple: true, size: 5 }, act.map(function (e) { return h('option', { value: e.id }, R.cleanText(e.full_name)); }));
    var msg = h('div', { class: 'form-msg', role: 'alert' }), btn = h('button', { type: 'submit', class: 'btn primary' }, 'تسجيل الطلعة');
    var form = h('form', { class: 'card form-grid section editing-soft', onsubmit: function (ev) {
      ev.preventDefault(); msg.textContent = '';
      var v = vs.filter(function (x) { return x.id === veh.value; })[0];
      if (!emp.value) { msg.textContent = 'اختر المسؤول عن الطلعة.'; return; }
      if (R.cleanText(purpose.value).length < 3) { msg.textContent = 'اكتب غرض الطلعة.'; return; }
      if (d2.value && d2.value < d1.value) { msg.textContent = 'تاريخ العودة قبل تاريخ الذهاب.'; return; }
      if (v && !R.carUsableForTrip(v)) { msg.textContent = 'هذه السيارة غير صالحة للطلعات حسب آخر فحص.'; return; }
      var row = { id: uuid(), employee_id: emp.value, district: dist.value, purpose: R.cleanText(purpose.value), start_date: d1.value, end_date: d2.value || d1.value, start_time: t1.value, end_time: t2.value,
        vehicle_id: veh.value || null, companions: Array.prototype.filter.call(comp.options, function (o) { return o.selected; }).map(function (o) { return o.value; }),
        status: R.STATUS.approved, requested_by: S.profile.id, requested_name: S.profile.full_name, created_at: new Date().toISOString() };
      ui.busy(btn, true);
      api.op('trips', 'insert', row).then(function () { ui.toast('سُجّلت الطلعة.', 'ok'); return loadData(); }).then(function () { renderShell('trips'); })
        .catch(function (e) { ui.busy(btn, false); msg.textContent = errMsg(e); });
    } },
      h('h2', { class: 'wide' }, 'طلعة جديدة خارج الموصل'), ui.field('المسؤول', emp), ui.field('الوجهة (قضاء أو ناحية)', dist), ui.field('الغرض', purpose, { wide: true }),
      ui.field('تاريخ الذهاب', d1), ui.field('تاريخ العودة', d2), ui.field('وقت الخروج', t1), ui.field('وقت العودة', t2), ui.field('السيارة', veh), ui.field('المرافقون (اضغط Ctrl للتحديد المتعدد)', comp),
      h('p', { class: 'muted small wide' }, 'قادة الفرق يقدّمون طلب الطلعة ويمر بالموافقات بعد أن توافق على تعديل القاعدة الخاص بالطلعات.'), h('div', { class: 'wide' }, msg, btn));
    return h('div', null, form, h('h2', null, 'الطلعات'),
      trips.length ? h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'التاريخ'), h('th', null, 'الوجهة'), h('th', null, 'المسؤول'), h('th', null, 'الغرض'), h('th', null, 'المرافقون'), h('th', null, 'الحالة'))),
        h('tbody', null, trips.map(function (x) {
          return h('tr', null, h('td', null, ui.fmtDateAr(x.start_date) + (x.end_date && x.end_date !== x.start_date ? ' ← ' + ui.fmtDateAr(x.end_date) : '')), h('td', null, x.district || x.destination || ''), h('td', null, empName(x.employee_id)),
            h('td', null, x.purpose || ''), h('td', null, (x.companions || []).map(empName).join('، ')), h('td', null, h('span', { class: 'pill ' + (x.status === R.STATUS.rejected ? 'bad' : x.status === R.STATUS.pending ? 'wait' : 'ok') }, x.status || 'مسجّلة')));
        })))) : h('p', { class: 'muted' }, 'لا توجد طلعات مسجلة.'));
  }

  // ===================== التقارير الشهرية =====================
  function viewReports() {
    var monthSel = ui.select(monthsBack(12), monthNow()), out = h('div');
    function build() {
      var m = monthSel.value, att = (S.data && S.data.attendance) || [], ev = S.evals || [];
      var rows = employees().filter(function (e) { return e.status !== 'منفك'; }).sort(function (a, b) { return String(a.full_name).localeCompare(String(b.full_name), 'ar'); }).map(function (e) {
        var ls = leaves().filter(function (l) { return l.employee_id === e.id && l.status === R.STATUS.approved && String(l.start_date).slice(0, 7) === m; });
        function sum(type, key) { return ls.filter(function (l) { return l.type === type; }).reduce(function (a, l) { return a + (Number(l[key]) || 0); }, 0); }
        var other = ls.filter(function (l) { return ['اعتيادية', 'مرضية', 'زمنية'].indexOf(l.type) < 0; }).reduce(function (a, l) { return a + (Number(l.days) || 0); }, 0);
        var at = att.filter(function (a) { return a.employee_id === e.id && String(a.day || a.date).slice(0, 7) === m; });
        var late = at.reduce(function (a, x) { return a + (Number(x.late_min) || 0); }, 0);
        var c = R.evalCombined(ev.filter(function (x) { return x.employee_id === e.id && x.period === m; })).total;
        var bal = R.leaveBalance(e, leaves().filter(function (l) { return l.employee_id === e.id; }), m.slice(0, 4));
        return [R.cleanText(e.full_name), e.department || '', sum('اعتيادية', 'days'), sum('مرضية', 'days'), sum('زمنية', 'hours'), other, at.length, late, bal.daily ? '—' : bal.remaining, c == null ? '—' : c + '%'];
      });
      var seeBal = isStaff();
      if (!seeBal) rows.forEach(function (r) { r.splice(8, 1); });
      var head = ['الموظف', 'القسم', 'اعتيادية (يوم)', 'مرضية (يوم)', 'زمنية (ساعة)', 'أخرى (يوم)', 'أيام الحضور', 'التأخير (دقيقة)', 'الرصيد المتبقي', 'التقييم'];
      if (!seeBal) head.splice(8, 1);
      ui.mount(out, [
        h('div', { class: 'actions section no-print' },
          h('button', { type: 'button', class: 'btn', onclick: function () { ui.downloadText('تقرير-' + m + '.csv', [head].concat(rows).map(function (r) { return r.map(function (x) { return '"' + String(x).replace(/"/g, '""') + '"'; }).join(','); }).join('\n')); } }, 'تنزيل Excel (CSV)'),
          h('button', { type: 'button', class: 'btn', onclick: function () { window.print(); } }, 'طباعة')),
        h('div', { class: 'table-wrap' }, h('table', { class: 'report' }, h('thead', null, h('tr', null, head.map(function (x) { return h('th', null, x); }))), h('tbody', null, rows.map(function (r) { return h('tr', null, r.map(function (x) { return h('td', null, String(x)); })); }))))]);
    }
    monthSel.addEventListener('change', build);
    if (!S.evals) loadEvals().then(build, build); else build();
    return h('div', null, h('div', { class: 'filters no-print' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'الشهر'), monthSel)), h('h2', { class: 'print-only' }, 'التقرير الشهري'), out);
  }

  // ===================== الخطط اليومية =====================
  function viewPlans() {
    var plans = ((S.data && S.data.plans) || []).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    return h('div', null,
      h('div', { class: 'card section' }, h('p', null, 'صفحة الخطط اليومية الكاملة (المجموعات والإجازات والطلعات اليومية لكل فريق) ما زالت في النظام الحالي، وتعمل كما هي.'),
        h('a', { class: 'btn primary', href: 'https://mousl111.netlify.app/plan.html', target: '_blank', rel: 'noopener' }, 'فتح صفحة الخطط')),
      h('h2', null, 'آخر الخطط'),
      plans.length ? h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'التاريخ'), h('th', null, 'قائد الفريق'), h('th', null, 'المجموعات'), h('th', null, 'آخر تعديل'))),
        h('tbody', null, plans.slice(0, 30).map(function (pl) {
          return h('tr', null, h('td', null, ui.fmtDateAr(pl.date)), h('td', null, empName(pl.leader_id)), h('td', null, String((pl.groups || []).length)), h('td', null, pl.updated_by_name || ''));
        })))) : h('p', { class: 'muted' }, 'لا توجد خطط.'));
  }

  // إضافة سيارة لموظف: الموارد البشرية لأي موظف، وقائد الفريق لأعضاء فريقه. معلومات السيارة تُملأ فقط لمن لديه سيارة، وتعتمدها الموارد البشرية.
  function carAddForm(list) {
    var emp = h('select', null, list.map(function (e) { return h('option', { value: e.id }, R.cleanText(e.full_name) + (e.has_car === true ? ' — لديه سيارة' : e.has_car === false ? ' — لا يملك' : '')); }));
    var has = ui.select([{ value: 'yes', label: 'لديه سيارة' }, { value: 'no', label: 'لا يملك سيارة' }], 'yes'), f = carFields({}), photos = h('input', { type: 'file', accept: 'image/*', multiple: true, capture: 'environment' }), preview = h('div', { class: 'thumbs' }), shots = [];
    photos.addEventListener('change', function () { shots = []; ui.clear(preview); Promise.all(Array.prototype.slice.call(photos.files, 0, 2).map(function (fl) { return ui.compressImage(fl, 440000); })).then(function (arr) { shots = arr; arr.forEach(function (d) { preview.appendChild(h('img', { src: d, alt: 'صورة السيارة' })); }); }, function (e) { ui.toast(errMsg(e), 'err'); }); });
    var carBox = h('div', { class: 'form-grid wide' }, ui.field('نوع السيارة', f.model), ui.field('الصنف', f.car_class), ui.field('سنة الصنع', f.model_year), ui.field('اللون', f.color), ui.field('رقم اللوحة', f.plate_number), ui.field('حرف اللوحة', f.plate_letter_ar), ui.field('المحافظة', f.governorate_ar), ui.field('الملكية', f.ownership_type),
      ui.field('اسم المالك في السنوية', f.owner_name_on_card), ui.field('انتهاء السنوية', f.registration_expiry), ui.field('لديه إجازة سوق', f.has_license), ui.field('انتهاء إجازة السوق', f.license_expiry), ui.field('صور السيارة (1 أو 2)', photos, { wide: true }), h('div', { class: 'wide' }, preview));
    has.addEventListener('change', function () { carBox.hidden = has.value !== 'yes'; });
    var msg = h('div', { class: 'form-msg', role: 'alert' }), go = h('button', { type: 'button', class: 'btn primary' }, isStaff() ? 'إضافة السيارة' : 'إرسال للموارد البشرية');
    go.addEventListener('click', function () {
      msg.textContent = '';
      if (has.value === 'no') { ui.busy(go, true); api.carSubmitFor(emp.value, false).then(function () { ui.toast('سُجّل أنه لا يملك سيارة.', 'ok'); return loadData(); }).then(function () { renderShell('vehicles'); }, function (e) { ui.busy(go, false); msg.textContent = errMsg(e); }); return; }
      var car = {}; Object.keys(f).forEach(function (k) { car[k] = R.cleanText(f[k].value); });
      var miss = carMissing(car); if (miss) { msg.textContent = miss; return; }
      if (!shots.length) { msg.textContent = 'أضف صورة واحدة على الأقل للسيارة.'; return; }
      ui.busy(go, true);
      // الموارد البشرية تضيف مباشرة: تُرسل ثم تُعتمد فوراً. قائد الفريق يرسلها للاعتماد.
      api.carSubmitFor(emp.value, true, car, shots).then(function () { return isStaff() ? api.call('info_decide', { p_id: emp.value, p_ok: true, p_note: null }) : null; })
        .then(function () { ui.toast(isStaff() ? 'أُضيفت السيارة إلى الموظف.' : 'أُرسلت معلومات السيارة إلى الموارد البشرية للاعتماد.', 'ok'); return loadData(); }).then(function () { renderShell('vehicles'); }, function (e) { ui.busy(go, false); msg.textContent = /hr_car_submit_for|Could not find|does not exist/i.test(String(e && e.message)) ? 'هذه الميزة تعمل بعد تحديث القاعدة.' : errMsg(e); });
    });
    return h('details', { class: 'card section' }, h('summary', null, 'إضافة سيارة لموظف'), h('div', { class: 'form-grid' }, ui.field('الموظف', emp), ui.field('السيارة', has), carBox, h('div', { class: 'wide' }, msg, go)),
      h('p', { class: 'muted small' }, isStaff() ? 'معلومات السيارة تُملأ فقط لمن لديه سيارة، وتُضاف مباشرة.' : 'معلومات السيارة تُملأ فقط لمن لديه سيارة. تصل للموارد البشرية وتعتمدها قبل أن تُضاف.'));
  }
  // إزالة معلومات سيارة موظف: الموارد البشرية أو قائد فريقه فقط، بعد تأكيد يذكر عدد السجلات
  function carRemoveBtn(e) {
    var b = h('button', { type: 'button', class: 'btn small danger' }, 'إزالة معلومات السيارة');
    b.addEventListener('click', function () {
      var n = ((S.data && S.data.vehicles) || []).filter(function (v) { return v.employee_id === e.id; }).length;
      if (!window.confirm('إزالة معلومات سيارة ' + R.cleanText(e.full_name) + '؟' + (n ? ' سيُحذف ' + n + ' سجل سيارة.' : '') + ' ويصير «ليس لديه سيارة». لا يمكن التراجع.')) return;
      ui.busy(b, true);
      api.carRemove(e.id).then(function (r) { ui.toast('أُزيلت معلومات السيارة' + (r && r.removed ? ' (' + r.removed + ' سجل)' : '') + '.', 'ok'); return loadData(); }).then(function () { renderView(); }, function (er) { ui.busy(b, false); ui.toast(errMsg(er), 'err'); });
    });
    return b;
  }
  function viewVehicles() {
    if (role() === 'leader' && !isStaff()) {
      var me = S.profile.employee_id, team = employees().filter(function (e) { return e.status !== 'منفك' && e.team_leader_id === me; }).sort(function (a, b) { return R.cleanText(a.full_name).localeCompare(R.cleanText(b.full_name), 'ar'); });
      return h('div', null, h('div', { class: 'stats' }, stat('أعضاء فريقك', team.length), stat('لديهم سيارة', team.filter(function (e) { return e.has_car === true; }).length), stat('غير محدد', team.filter(function (e) { return e.has_car !== true && e.has_car !== false; }).length)),
        team.length ? carAddForm(team) : h('p', { class: 'muted' }, 'لا أعضاء في فريقك.'),
        h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'الموظف'), h('th', null, 'السيارة'))),
          h('tbody', null, team.map(function (e) { return h('tr', null, h('td', null, R.cleanText(e.full_name)), h('td', null, e.has_car === true ? h('span', { class: 'pill ok' }, 'لديه سيارة') : e.has_car === false ? h('span', { class: 'pill' }, 'لا يملك') : h('span', { class: 'pill wait' }, 'غير محدد'), ' ', e.has_car === true ? carRemoveBtn(e) : null)); })))));
    }
    if (!isStaff() && !S.teamVehicles) {
      var box = h('div', null, h('p', { class: 'muted' }, 'جارٍ تحميل سيارات الفريق...'));
      api.rpcRaw('hr_vehicles_team', {}).then(function (x) { S.teamVehicles = x || []; ui.mount(box, viewVehicles()); },
        function () { ui.mount(box, h('div', { class: 'card' }, h('p', null, 'فحص سيارات الفريق يعمل بعد أن يوافق علي على تعديل القاعدة الخاص به.'))); });
      return box;
    }
    var vs = isStaff() ? ((S.data && S.data.vehicles) || []) : S.teamVehicles;
    var withCar = employees().filter(function (e) { return e.status !== 'منفك' && (isStaff() ? e.has_car === true : vs.some(function (x) { return x.employee_id === e.id; })); });
    var t = today(), soon = R.fmtDate(new Date(Date.now() + 30 * 86400000));
    function exp(d) { if (!d) return h('span', { class: 'muted' }, '—'); return h('span', { class: 'pill ' + (d < t ? 'bad' : d <= soon ? 'wait' : 'ok') }, ui.fmtDateAr(d)); }
    var reqs = isStaff() ? carRequests() : [];
    var picks = [], bulk = isStaff() ? carBulkTools(vs, withCar, function () { return picks.filter(function (c) { return c.checked; }).map(function (c) { return c._v; }); }) : null;
    var all = isStaff() ? h('input', { type: 'checkbox', 'aria-label': 'تحديد الكل' }) : null;
    if (all) all.addEventListener('change', function () { picks.forEach(function (c) { c.checked = all.checked; }); bulk.sync(); });
    function pick(v) { if (!isStaff()) return null; var c = h('input', { type: 'checkbox', 'aria-label': 'تحديد' }); c._v = v; c.addEventListener('change', function () { bulk.sync(); }); picks.push(c); return h('td', null, c); }
    return h('div', null,
      reqs.length ? h('div', { class: 'section' }, h('h2', null, 'طلبات إضافة سيارة (' + reqs.length + ')'), h('div', { class: 'cards' }, reqs.map(carRequestCard))) : null,
      isStaff() ? carAddForm(employees().filter(function (e) { return e.status !== 'منفك'; }).sort(function (a, b) { return R.cleanText(a.full_name).localeCompare(R.cleanText(b.full_name), 'ar'); })) : null,
      isStaff() ? h('p', { class: 'muted small' }, 'من لديه سيارة تحدده الموارد البشرية لأي موظف، وقائد الفريق لأعضاء فريقه وتصلك معلوماته هنا للاعتماد.') : null,
      h('div', { class: 'stats' }, stat('لديهم سيارة', withCar.length), stat('سجّلوا معلومات السيارة', vs.length), stat('بانتظار التسجيل', Math.max(0, withCar.length - vs.length))),
      bulk ? bulk.el : null,
      h('div', { class: 'table-wrap' }, h('table', null,
        h('thead', null, h('tr', null, all ? h('th', null, all) : null, h('th', null, 'الموظف'), h('th', null, 'الصورة'), h('th', null, 'الرقم'), h('th', null, 'الصنف'), h('th', null, 'الموديل'), h('th', null, 'انتهاء السنوية'), h('th', null, 'انتهاء الإجازة'), h('th', null, 'المتانة'), h('th', null, ''))),
        h('tbody', null, withCar.map(function (e) {
          var v = vs.filter(function (x) { return x.employee_id === e.id; })[0];
          if (!v) return h('tr', null, isStaff() ? h('td', null) : null, h('td', null, R.cleanText(e.full_name)), h('td', { colspan: 8 }, h('span', { class: 'pill wait' }, 'لم يسجّل معلومات السيارة')));
          var ph = (v.photos || []).filter(function (x) { return x && /^data:image\//.test(x.path); })[0], phCell = h('td', { class: 'trip-car-thumb' });
          if (ph) { var im = h('img', { alt: 'صورة السيارة', loading: 'lazy' }); im.src = ph.path; im.addEventListener('click', function () { im.classList.toggle('big'); }); phCell.appendChild(im); } else phCell.appendChild(h('span', { class: 'muted small' }, 'بلا صورة'));
          return h('tr', null, pick(v), h('td', null, R.cleanText(e.full_name)), phCell, h('td', null, [v.plate_number, v.plate_letter_ar, v.governorate_ar].filter(Boolean).join(' ')), h('td', null, v.car_class || ''), h('td', null, v.model_year || ''), h('td', null, exp(v.registration_expiry)), h('td', null, exp(v.license_expiry)),
            h('td', null, conditionPill(v), R.maintenanceDue(v, t).map(function (m) { return h('div', { class: 'warn small' }, m); })),
            h('td', null, isStaff() || /^(leader|manager)$/.test(role()) ? h('button', { type: 'button', class: 'btn small', onclick: function () { window.scrollTo(0, 0); ui.mount(document.getElementById('view'), inspectForm(v, e)); } }, 'فحص') : null, isStaff() ? deleteCarButton(v, e) : null));
        })))));
  }

  // أدوات الموارد البشرية: حذف معلومات سيارات محددة (أو الكل) وطلب إضافتها من جديد
  function carBulkTools(vs, withCar, chosen) {
    var msg = h('div', { class: 'form-msg', role: 'alert' }), box = h('div');
    var del = h('button', { type: 'button', class: 'btn danger', disabled: true }, 'حذف المحدد');
    var ask = h('button', { type: 'button', class: 'btn' }, 'اطلب من كل من لديه سيارة إضافة معلوماتها (' + withCar.length + ')');
    function askBox(ids, title, after) {
      var must = h('input', { type: 'checkbox', checked: true }), note = h('input', { type: 'text', maxlength: 200, value: 'أضف معلومات سيارتك مع صورة السنوية وإجازة السوق' });
      var go = h('button', { type: 'button', class: 'btn primary' }, 'نعم، أرسل الطلب لـ ' + ids.length + ' موظف');
      go.addEventListener('click', function () {
        ui.busy(go, true);
        api.call('info_open', { p_all: false, p_ids: ids, p_scope: ['car'], p_note: (must.checked ? REQ : '') + R.cleanText(note.value) })
          .then(function () { ui.toast('طُلب من ' + ids.length + ' موظف إضافة معلومات السيارة.', 'ok'); return loadData(); })
          .then(function () { renderShell('vehicles'); }).catch(function (e) { ui.busy(go, false); msg.textContent = errMsg(e); });
      });
      ui.mount(box, h('div', { class: 'confirm' }, h('p', null, title), ui.field('ملاحظة للموظف', note), h('label', { class: 'check' }, must, ' تحديث إجباري: لا يستخدم الموظف باقي البرنامج قبل إرساله'),
        h('div', { class: 'actions' }, go, h('button', { type: 'button', class: 'btn ghost', onclick: after || function () { ui.clear(box); } }, after ? 'لا، تم' : 'إلغاء'))));
    }
    ask.addEventListener('click', function () { msg.textContent = ''; askBox(withCar.map(function (e) { return e.id; }), 'سيظهر لـ ' + withCar.length + ' موظف لديه سيارة طلب بإضافة معلومات السيارة. تبقى معلوماتهم الحالية حتى تعتمد الموارد البشرية الجديدة.'); });
    del.addEventListener('click', function () {
      var list = chosen(); msg.textContent = '';
      if (!list.length) return;
      var n = list.length, typed = h('input', { type: 'text', inputmode: 'numeric', placeholder: String(n) });
      var yes = h('button', { type: 'button', class: 'btn danger' }, 'احذف معلومات ' + n + ' سيارة نهائياً');
      yes.addEventListener('click', function () {
        if (String(typed.value).trim() !== String(n)) { msg.textContent = 'اكتب العدد ' + n + ' للتأكيد.'; return; }
        ui.busy(yes, true, 'جارٍ الحذف...');
        var done = 0, failed = 0, ids = [];
        list.reduce(function (p, v) {
          return p.then(function () { return api.op('vehicles', 'remove', null, v.id).then(function () { done++; if (v.employee_id) ids.push(v.employee_id); }, function () { failed++; }); });
        }, Promise.resolve()).then(function () {
          return loadData().then(function () {
            ui.toast('حُذفت معلومات ' + done + ' سيارة' + (failed ? '، وتعذّر حذف ' + failed : '') + '.', failed ? 'err' : 'ok');
            if (ids.length) askBox(ids, 'حُذفت معلومات ' + done + ' سيارة. هل تطلب من أصحابها (' + ids.length + ' موظف) إضافة معلومات سياراتهم من جديد؟', function () { renderShell('vehicles'); });
            else renderShell('vehicles');
          });
        });
      });
      ui.mount(box, h('div', { class: 'confirm' }, h('p', null, h('strong', null, 'حذف معلومات ' + n + ' سيارة نهائياً. '), 'لا يمكن التراجع. للتأكيد اكتب العدد ' + n + ':'), typed,
        h('div', { class: 'actions' }, yes, h('button', { type: 'button', class: 'btn ghost', onclick: function () { ui.clear(box); } }, 'إلغاء'))));
    });
    var el = h('div', { class: 'card section' }, h('div', { class: 'actions' }, del, ask), msg, box);
    return { el: el, sync: function () { var n = chosen().length; del.disabled = !n; del.textContent = n ? 'حذف المحدد (' + n + ')' : 'حذف المحدد'; } };
  }

  function conditionPill(v) {
    var sc = v.condition_score == null ? null : Number(v.condition_score);
    return h('span', { class: 'pill ' + (sc == null ? '' : sc >= 80 ? 'ok' : sc >= 50 ? 'wait' : 'bad') }, (sc == null ? '' : sc + '% ') + R.conditionLabel(sc));
  }

  function inspectForm(v, e) {
    var items = {}, segs = R.INSPECT_ITEMS.map(function (it) {
      var seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': it.t });
      R.INSPECT_LEVELS.forEach(function (lv) {
        seg.appendChild(h('button', { type: 'button', class: 'seg-btn wide-seg', role: 'radio', 'aria-checked': 'false', onclick: function (ev) {
          items[it.k] = lv.v; Array.prototype.forEach.call(seg.children, function (c) { c.classList.remove('on'); c.setAttribute('aria-checked', 'false'); });
          ev.currentTarget.classList.add('on'); ev.currentTarget.setAttribute('aria-checked', 'true'); live();
        } }, lv.t));
      });
      return h('div', { class: 'kpi' }, h('div', null, it.t), seg);
    });
    var odo = h('input', { type: 'number', min: 0, value: v.odometer || '' });
    var nextDate = h('input', { type: 'date', value: v.next_service_date || '' });
    var nextKm = h('input', { type: 'number', min: 0, value: v.next_service_km || '' });
    var notes = h('textarea', { rows: 2, maxlength: 300 });
    var photos = h('input', { type: 'file', accept: 'image/*', multiple: true, capture: 'environment' }), shots = [], thumbs = h('div', { class: 'thumbs' });
    photos.addEventListener('change', function () {
      shots = []; ui.clear(thumbs);
      Promise.all(Array.prototype.slice.call(photos.files, 0, 2).map(function (f) { return ui.compressImage(f, 120000); }))
        .then(function (a) { shots = a; a.forEach(function (d) { thumbs.appendChild(h('img', { src: d, alt: 'صورة الفحص' })); }); }, function (er) { ui.toast(errMsg(er), 'err'); });
    });
    var scoreBox = h('div', { class: 'score-live' });
    function live() { var sc = R.inspectScore(items); ui.mount(scoreBox, sc == null ? h('span', { class: 'muted' }, 'اختر حالة كل بند') : [h('strong', null, sc + '%'), ' ', h('span', { class: 'pill ' + (sc >= 80 ? 'ok' : sc >= 50 ? 'wait' : 'bad') }, R.conditionLabel(sc))]); }
    live();
    var hist = (v.inspections || []).slice().reverse();
    var msg = h('div', { class: 'form-msg', role: 'alert' }), btn = h('button', { type: 'submit', class: 'btn primary' }, 'حفظ الفحص');
    return h('div', null,
      h('form', { class: 'card section editing-soft', onsubmit: function (ev) {
        ev.preventDefault(); msg.textContent = '';
        if (Object.keys(items).length < R.INSPECT_ITEMS.length) { msg.textContent = 'اختر حالة كل البنود.'; return; }
        var sc = R.inspectScore(items), now = new Date().toISOString();
        var rec = { at: now, date: today(), by: S.profile.full_name, items: items, score: sc, odometer: Number(odo.value) || null, notes: R.cleanText(notes.value), photos: shots };
        var list = (v.inspections || []).concat([rec]).slice(-24);
        var row = { inspections: list, condition_score: sc, condition: R.conditionLabel(sc), last_inspection_at: now, odometer: Number(odo.value) || v.odometer || null,
          next_service_date: nextDate.value || null, next_service_km: Number(nextKm.value) || null };
        ui.busy(btn, true, 'جارٍ الحفظ...');
        var save = isStaff() ? api.op('vehicles', 'update', row, v.id)
          : api.rpcRaw('hr_vehicle_inspect', { p_vehicle: v.id, p_rec: { items: items, odometer: rec.odometer, notes: rec.notes, photos: shots, next_service_date: row.next_service_date, next_service_km: row.next_service_km } }).then(function () { S.teamVehicles = null; });
        save.then(function () { ui.toast('حُفظ فحص السيارة.', 'ok'); return loadData(); })
          .then(function () { renderShell('vehicles'); }).catch(function (er) { ui.busy(btn, false); msg.textContent = errMsg(er); });
      } },
        h('div', { class: 'row-between' }, h('h2', null, 'فحص سيارة ' + R.cleanText(e.full_name)), h('button', { type: 'button', class: 'btn ghost', onclick: function () { renderShell('vehicles'); } }, 'رجوع')),
        h('p', { class: 'muted' }, [v.model || v.car_class, v.plate_number, v.plate_letter_ar, v.governorate_ar].filter(Boolean).join(' · ')),
        h('div', { class: 'row-between' }, h('span', null, 'نتيجة الفحص'), scoreBox),
        h('div', { class: 'kpi-list' }, segs),
        h('div', { class: 'form-grid' }, ui.field('عدّاد الكيلومترات', odo), ui.field('الصيانة القادمة بالتاريخ', nextDate), ui.field('الصيانة القادمة عند كم', nextKm),
          ui.field('صور (حتى 2)', photos), h('div', { class: 'wide' }, thumbs), ui.field('ملاحظات', notes, { wide: true })),
        h('p', { class: 'muted small' }, 'الفرامل أو الإطارات بحالة «سيئ» تجعل السيارة غير صالحة للطلعات حتى تُصلح.'),
        msg, btn),
      h('h2', null, 'سجل الفحوصات'),
      hist.length ? h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'التاريخ'), h('th', null, 'الفاحص'), h('th', null, 'النتيجة'), h('th', null, 'العدّاد'), h('th', null, 'ملاحظات'))),
        h('tbody', null, hist.map(function (r) { return h('tr', null, h('td', null, ui.fmtDateAr(r.date)), h('td', null, r.by || ''), h('td', null, r.score + '% ' + R.conditionLabel(r.score)), h('td', null, r.odometer || '—'), h('td', null, r.notes || '')); }))))
        : h('p', { class: 'muted' }, 'لا توجد فحوصات سابقة.'));
  }

  function viewSettings() {
    var st = settings(), id = st.id != null ? String(st.id) : '1';
    function inp(type, v, attrs) { return h('input', Object.assign({ type: type, value: v == null ? '' : String(v) }, attrs || {})); }
    function cb(v) { var x = h('input', { type: 'checkbox' }); x.checked = !!v; return x; }
    var F = {
      org_name: inp('text', st.org_name, { maxlength: 80 }), hours_per_day: inp('number', st.hours_per_day, { min: 1, max: 12, step: 0.5 }),
      shift_morning: inp('time', st.shift_morning || '09:00'), shift_evening: inp('time', st.shift_evening || '15:00'), late_grace_min: inp('number', st.late_grace_min == null ? 10 : st.late_grace_min, { min: 0, max: 60 }),
      absent_grace_min: inp('number', st.absent_grace_min == null ? 30 : st.absent_grace_min, { min: 0, max: 180 }), pay_days: inp('number', st.pay_days, { min: 20, max: 31 }), default_base_salary: inp('number', st.default_base_salary, { min: 0 }), wa_hr_phone: inp('tel', st.wa_hr_phone, { dir: 'ltr', maxlength: 14 }),
      accounts_officer_id: ui.select([{ value: '', label: 'غير محدد' }].concat(employees().filter(function (e) { return e.status !== 'منفك'; }).sort(function (a, b) { return R.cleanText(a.full_name).localeCompare(R.cleanText(b.full_name), 'ar'); }).map(function (e) { return { value: e.id, label: R.cleanText(e.full_name) }; })), st.accounts_officer_id || ''),
      hrm_final: cb(st.hrm_final), emp_can_submit: cb(st.emp_can_submit !== false), force_pw_change: cb(st.force_pw_change), dev_approval: cb(st.dev_approval), tfa_staff: cb(st.tfa_staff)
    };
    var wk = (st.weekend_days || [5]).map(Number), days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'], wkBoxes = days.map(function (d, i) { var x = cb(wk.indexOf(i) >= 0); x.dataset.d = i; return h('label', { class: 'check' }, x, h('span', null, d)); });
    var evals = Array.isArray(st.eval_evaluators) ? st.eval_evaluators.slice() : [], evSel = h('select', { multiple: true, size: 6 }, employees().filter(function (e) { return e.status !== 'منفك'; }).sort(function (a, b) { return R.cleanText(a.full_name).localeCompare(R.cleanText(b.full_name), 'ar'); }).map(function (e) { var o = h('option', { value: e.id }, R.cleanText(e.full_name)); if (evals.indexOf(e.id) >= 0) o.selected = true; return o; }));
    var msg = h('div', { class: 'form-msg', role: 'alert' }), save = h('button', { type: 'button', class: 'btn primary' }, 'حفظ الإعدادات');
    save.addEventListener('click', function () {
      var row = { org_name: R.cleanText(F.org_name.value) || st.org_name, hours_per_day: Number(F.hours_per_day.value) || st.hours_per_day, shift_morning: F.shift_morning.value, shift_evening: F.shift_evening.value,
        late_grace_min: Number(F.late_grace_min.value) || 0, absent_grace_min: Math.max(0, Number(F.absent_grace_min.value) || 0), pay_days: Number(F.pay_days.value) || st.pay_days, default_base_salary: Number(F.default_base_salary.value) || 0, wa_hr_phone: String(F.wa_hr_phone.value).replace(/[^0-9]/g, ''), accounts_officer_id: F.accounts_officer_id.value,
        hrm_final: F.hrm_final.checked, emp_can_submit: F.emp_can_submit.checked, force_pw_change: F.force_pw_change.checked, dev_approval: F.dev_approval.checked, tfa_staff: F.tfa_staff.checked,
        weekend_days: wkBoxes.map(function (l) { var x = l.querySelector('input'); return x.checked ? Number(x.dataset.d) : null; }).filter(function (x) { return x != null; }),
        eval_evaluators: [].filter.call(evSel.options, function (o) { return o.selected; }).map(function (o) { return o.value; }) };
      if (!row.dev_approval && st.dev_approval && !window.confirm('إيقاف توثيق الأجهزة يسمح بالدخول من أي جهاز جديد بدون موافقتك. أكمل؟')) return;
      ui.busy(save, true); msg.textContent = '';
      api.op('settings', 'update', row, id).then(function () { ui.toast('حُفظت الإعدادات.', 'ok'); return loadData(); }).then(function () { renderShell('settings'); }, function (e) { ui.busy(save, false); msg.textContent = errMsg(e); });
    });
    var old = h('a', { class: 'small' }, 'الواجهة السابقة (لإعداد المصادقة الثنائية وسجل التنبيهات الأمنية فقط)'); old.href = '../legacy.html';
    return h('div', null,
      h('div', { class: 'card form-grid' }, h('h3', { class: 'wide' }, 'العمل والدوام'), ui.field('اسم الجهة', F.org_name), ui.field('ساعات الدوام اليومية', F.hours_per_day), ui.field('بداية الدوام الصباحي', F.shift_morning), ui.field('بداية الدوام المسائي', F.shift_evening),
        ui.field('سماح التأخير (دقيقة)', F.late_grace_min), ui.field('تنبيه «لم يحضر» بعد بداية الدوام بـ (دقيقة)', F.absent_grace_min), ui.field('أيام الشهر لحساب الراتب', F.pay_days), ui.field('الراتب الأساسي الافتراضي', F.default_base_salary), ui.field('واتساب الموارد البشرية', F.wa_hr_phone), ui.field('مسؤول الحسابات (يعتمد السلف)', F.accounts_officer_id),
        ui.field('أيام العطلة', h('div', { class: 'checks' }, wkBoxes), { wide: true }),
        h('h3', { class: 'wide' }, 'الإجازات والتقييم'), h('label', { class: 'check wide' }, F.hrm_final, h('span', null, 'الاعتماد النهائي للإجازات عند مدير الموارد البشرية')), h('label', { class: 'check wide' }, F.emp_can_submit, h('span', null, 'يقدّم الموظف إجازته بنفسه')),
        ui.field('مقيّمون إضافيون (الباك أوفيس)', evSel, { wide: true }),
        h('h3', { class: 'wide' }, 'الأمان'), h('label', { class: 'check wide' }, F.force_pw_change, h('span', null, 'إلزام تغيير الرمز عند أول دخول')), h('label', { class: 'check wide' }, F.dev_approval, h('span', null, 'توثيق كل جهاز جديد بموافقة الموارد البشرية')),
        h('label', { class: 'check wide' }, F.tfa_staff, h('span', null, 'رمز ثانٍ إلزامي لحسابات الموارد البشرية والإدارة')),
        h('div', { class: 'wide' }, msg, save)),
      h('p', { class: 'muted small' }, 'تعديل الإعدادات للموارد البشرية فقط، ويُسجَّل في سجل العمليات. ', old));
  }

  // ===================== براءة الذمة =====================
  var CUSTODY = ['هاتف الشركة', 'شريحة الاتصال', 'لابتوب أو تابلت', 'أدوات وعدّة العمل', 'جهاز الفحص أو القياس', 'سيارة الشركة', 'الباج والهوية', 'الملابس والسترة', 'المفاتيح'];
  function accountsNumber() { return localStorage.getItem('hr310_accounts_wa') || ''; }
  function waLink(num, text) {
    var n = String(num || '').replace(/[^0-9]/g, '');
    if (/^07\d{9}$/.test(n)) n = '964' + n.slice(1);
    if (!/^9647\d{9}$/.test(n)) return null;
    return 'https://wa.me/' + n + '?text=' + encodeURIComponent(text);
  }
  function clearanceDone(c) { return c && c.items && c.items.every(function (i) { return i.ok; }) && c.warehouse_ok; }

  function clearanceView(e) {
    var c = JSON.parse(JSON.stringify(e.clearance || { reason: 'استقالة', items: X().custodyForClearance(e).map(function (n) { return { name: n, has: true, ok: false }; }).concat(CUSTODY.map(function (n) { return { name: n, has: false, ok: false }; })), deductions: [], status: 'مفتوحة' }));
    X().custodyForClearance(e).forEach(function (n) { if (!c.items.some(function (i) { return i.name === n; })) c.items.unshift({ name: n, has: true, ok: false }); });
    var reason = ui.select(['استقالة', 'إنهاء خدمات'], c.reason), resign = h('input', { type: 'date', value: c.resign_date || today() }), last = h('input', { type: 'date', value: c.last_day || '' });
    var itemsBox = h('div', { class: 'kpi-list' });
    function drawItems() {
      ui.mount(itemsBox, c.items.map(function (it) {
        var has = h('input', { type: 'checkbox', checked: it.has }), ok = h('input', { type: 'checkbox', checked: it.ok, disabled: !it.has });
        has.addEventListener('change', function () { it.has = has.checked; if (!it.has) it.ok = true; drawItems(); });
        ok.addEventListener('change', function () { it.ok = ok.checked; });
        if (!it.has) it.ok = true;
        return h('div', { class: 'kpi' }, h('span', null, it.name), h('div', { class: 'actions' }, h('label', { class: 'check' }, has, ' بذمّته'), h('label', { class: 'check' }, ok, ' سلّمها')));
      }));
    }
    drawItems();
    var wh = h('input', { type: 'checkbox', checked: !!c.warehouse_ok }), whBy = h('input', { type: 'text', maxlength: 80, value: c.warehouse_by || '', placeholder: 'اسم موظف المخزن' });
    var ded = h('textarea', { rows: 2, maxlength: 400, placeholder: 'مثل: سلفة 100 ألف، فقدان أداة 25 ألف' }); ded.value = c.deductions_text || '';
    var num = h('input', { type: 'tel', dir: 'ltr', placeholder: '07xxxxxxxxx', value: accountsNumber() });
    num.addEventListener('change', function () { localStorage.setItem('hr310_accounts_wa', R.cleanText(num.value)); });
    var who = R.cleanText(e.full_name) + (e.department ? ' (' + R.cleanText(e.department) + ')' : '');
    var fem = e.gender === 'أنثى';
    function holdText() { return 'من الموارد البشرية - قسم بي أونلاين:\n' + (fem ? 'الموظفة ' : 'الموظف ') + who + ' ' + (reason.value === 'استقالة' ? (fem ? 'قدّمت استقالتها' : 'قدّم استقالته') : (fem ? 'أُنهيت خدماتها' : 'أُنهيت خدماته')) + ' بتاريخ ' + ui.fmtDateAr(resign.value) + '.\nيُرجى إيقاف صرف ' + (fem ? 'راتبها ومستحقاتها' : 'راتبه ومستحقاته') + ' لحين إكمال براءة الذمة، وسنبلغكم فور اكتمالها.'; }
    function releaseText() { return 'من الموارد البشرية - قسم بي أونلاين:\nاكتملت براءة ذمة ' + (fem ? 'الموظفة ' : 'الموظف ') + who + ' بتاريخ ' + ui.fmtDateAr(today()) + (R.cleanText(ded.value) ? '.\nالاستقطاعات: ' + R.cleanText(ded.value) : '.') + '\nيمكن صرف ' + (fem ? 'مستحقاتها.' : 'مستحقاته.'); }
    var msg = h('div', { class: 'form-msg', role: 'alert' });
    function save(extra) {
      c.reason = reason.value; c.resign_date = resign.value; c.last_day = last.value; c.warehouse_ok = wh.checked; c.warehouse_by = R.cleanText(whBy.value);
      c.deductions_text = R.cleanText(ded.value); c.status = clearanceDone(c) ? 'مكتملة' : 'مفتوحة'; c.updated_at = new Date().toISOString(); c.updated_by = S.profile.full_name;
      for (var k in (extra || {})) c[k] = extra[k];
      return api.op('employees', 'update', { clearance: c }, e.id).then(function () { e.clearance = c; return loadData(); });
    }
    function notice(kind, btnEl) {
      var link = waLink(num.value, kind === 'hold' ? holdText() : releaseText());
      if (!link) { msg.textContent = 'اكتب رقم واتساب الحسابات بصيغة 07xxxxxxxxx.'; return; }
      if (kind === 'release' && !clearanceDone(c)) { msg.textContent = 'أكمل تسليم العهد وتوقيع المخزن أولاً.'; return; }
      var ex = {}; ex[kind === 'hold' ? 'hold_prepared_at' : 'release_prepared_at'] = new Date().toISOString();
      save(ex).then(function () { ui.toast('فُتحت الرسالة في واتساب، اضغط إرسال هناك.', 'ok'); }).catch(function (er) { msg.textContent = errMsg(er); });
      window.open(link, '_blank', 'noopener');
    }
    var preview = h('pre', { class: 'wa-preview' }, holdText());
    [reason, resign].forEach(function (x) { x.addEventListener('change', function () { preview.textContent = holdText(); }); });
    var saveBtn = h('button', { type: 'submit', class: 'btn primary' }, 'حفظ');
    return h('div', null,
      h('div', { class: 'row-between' }, h('h2', null, 'براءة ذمة ' + R.cleanText(e.full_name)), h('button', { type: 'button', class: 'btn ghost', onclick: function () { renderShell('employees'); } }, 'رجوع')),
      h('form', { class: 'card section editing-soft', onsubmit: function (ev) { ev.preventDefault(); ui.busy(saveBtn, true); save().then(function () { ui.busy(saveBtn, false); ui.toast('حُفظت براءة الذمة.', 'ok'); }, function (er) { ui.busy(saveBtn, false); msg.textContent = errMsg(er); }); } },
        h('div', { class: 'form-grid' }, ui.field('السبب', reason), ui.field('تاريخ الاستقالة أو الإنهاء', resign), ui.field('آخر يوم عمل', last)),
        h('h3', null, '1. تنبيه الحسابات بإيقاف الراتب'),
        preview, ui.field('رقم واتساب الحسابات', num, { hint: 'يُحفظ على هذا الجهاز فقط' }),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: function (ev) { notice('hold', ev.currentTarget); } }, 'فتح رسالة الإيقاف في واتساب'),
          c.hold_prepared_at ? h('span', { class: 'muted small' }, 'فُتحت سابقاً في ' + ui.fmtDateAr(c.hold_prepared_at.slice(0, 10))) : null),
        h('h3', null, '2. العهد التي بذمّته'), itemsBox,
        h('h3', null, '3. المخزن والاستقطاعات'), h('label', { class: 'check' }, wh, ' سلّم كل شيء للمخزن ووقّع المخزن'), ui.field('موظف المخزن', whBy), ui.field('الاستقطاعات', ded, { wide: true }),
        h('h3', null, '4. إطلاق الراتب بعد الاكتمال'),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: function (ev) { notice('release', ev.currentTarget); } }, 'فتح رسالة الإطلاق في واتساب'),
          c.release_prepared_at ? h('span', { class: 'muted small' }, 'فُتحت سابقاً في ' + ui.fmtDateAr(c.release_prepared_at.slice(0, 10))) : null),
        h('p', { class: 'muted small' }, 'الرسالة لا تُرسل تلقائياً: تفتح في واتساب جاهزة، وأنت تضغط إرسال. لاحقاً يرسلها بوت الواتساب على حاسوبك.'),
        msg, saveBtn));
  }

  // ===================== حسابي =====================
  function viewAccount() {
    var p = S.profile || {};
    return h('div', { class: 'card' },
      h('p', null, 'الاسم: ', p.full_name || ''), h('p', null, 'اسم المستخدم: ', h('span', { dir: 'ltr' }, p.username || '')), h('p', null, 'الدور: ', ROLE_LABEL[p.role] || p.role || ''),
      h('button', { type: 'button', class: 'btn', onclick: function () { changePasswordScreen(false); } }, 'تغيير كلمة المرور'),
      h('p', { class: 'muted small' }, 'نسخة ' + HR.config.version), lookSettings(), soundSettings(), X().reportProblem());
  }

  // ===================== البدء =====================
  // تحديث النسخة: إن نُشرت نسخة أحدث يظهر شريط لإعادة التحميل
  // تحديث تلقائي عند الجميع: عند صدور نسخة أحدث يُحدَّث عامل الخدمة وتُعاد الصفحة تلقائياً
  // ما دام المستخدم لا يكتب في حقل أو نافذة مفتوحة؛ وإلا يظهر شريط «تحديث الآن» ويُعاد المحاولة لاحقاً.
  var updPending = false, lastType = 0;
  document.addEventListener('input', function () { lastType = Date.now(); }, true);
  function busy() {
    if (Date.now() - lastType < 3 * 60 * 1000) return true; // كتب شيئاً خلال آخر 3 دقائق: لا نعيد الصفحة فيضيع ما كتبه
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'button') return true;
    return !!document.querySelector('.modal, dialog[open]');
  }
  function applyUpdate() {
    var go = function () { location.reload(); };
    if (!('serviceWorker' in navigator)) return go();
    navigator.serviceWorker.getRegistration().then(function (r) {
      if (!r) return go();
      var done = false, fin = function () { if (!done) { done = true; go(); } };
      navigator.serviceWorker.addEventListener('controllerchange', fin);
      r.update().then(function () { setTimeout(fin, 4000); }, fin);
    }, go);
  }
  function checkUpdate() {
    if (location.protocol !== 'https:') return;
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.version || j.version === HR.config.version) return;
      updPending = true;
      if (!busy()) return applyUpdate();
      if (document.getElementById('upd-bar')) return;
      document.body.appendChild(h('div', { id: 'upd-bar', class: 'upd-bar', role: 'status' }, 'يوجد إصدار أحدث من النظام، سيُحدَّث تلقائياً بعد إنهاء ما تكتبه. ',
        h('button', { type: 'button', class: 'btn small primary', onclick: applyUpdate }, 'تحديث الآن')));
    }, function () {});
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {}); });
  }
  setTimeout(checkUpdate, 5000);
  setInterval(function () { if (updPending && !busy()) applyUpdate(); else checkUpdate(); }, 2 * 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkUpdate(); });
  window.addEventListener('online', checkUpdate);

  function boot() {
    if (!api.getToken()) return loginScreen();
    api.me().then(function (me) { S.profile = me; afterLogin(); }, function () { api.clearToken(); loginScreen(); });
  }
  HR.app = { boot: boot, _state: S, _myApprovals: myApprovals };
  boot();
})();
