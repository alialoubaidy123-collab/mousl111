// الوضع الليلي/النهاري: يُطبَّق قبل رسم أي شاشة. 'auto' يتبع إعداد الجهاز.
(function () {
  function pref() { try { return localStorage.getItem('hr.theme') || 'auto'; } catch (e) { return 'auto'; } }
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function apply() { var p = pref(), dark = p === 'dark' || (p === 'auto' && mq && mq.matches); document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', dark ? '#0f1720' : '#1f2a44'); }
  apply(); if (mq && mq.addEventListener) mq.addEventListener('change', apply);
  window.HR = window.HR || {}; HR.theme = { get: pref, set: function (v) { try { localStorage.setItem('hr.theme', v); } catch (e) {} apply(); }, apply: apply };
})();
// أدوات الواجهة. كل النصوص تُكتب بـ textContent فقط، ولا يُستخدم innerHTML أبداً (حماية من XSS).
(function () {
  'use strict';

  // h('div', {class:'x', onclick:fn}, 'نص', child, [children])
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        var v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'required') el[k] = !!v;
        else if (/^(href|src)$/.test(k)) { if (/^(https:|#|data:image\/)/.test(String(v))) el.setAttribute(k, v); }
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    if (c instanceof Node) el.appendChild(c); else el.appendChild(document.createTextNode(String(c)));
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  function mount(el, child) { clear(el); append(el, child); }

  var toastTimer;
  function toast(msg, kind) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast show ' + (kind || '');
    if (kind === 'ok' && HR.sound) HR.sound.play('sent'); // صوت الإشعار الصادر عند نجاح الإرسال أو الحفظ
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = 'toast'; }, 4500);
  }

  // حقل نموذج مع تسمية ورسالة خطأ
  function field(label, input, opts) {
    opts = opts || {};
    var err = h('div', { class: 'field-err', role: 'alert' });
    var hint = opts.hint ? h('div', { class: 'field-hint' }, opts.hint) : null;
    var wrap = h('label', { class: 'field' + (opts.wide ? ' wide' : '') }, h('span', { class: 'field-label' }, label), input, hint, err);
    wrap.setError = function (m) { err.textContent = m || ''; wrap.classList.toggle('has-err', !!m); };
    return wrap;
  }

  function select(options, value, attrs) {
    var s = h('select', attrs || {});
    options.forEach(function (o) {
      var val = typeof o === 'string' ? o : o.value, lab = typeof o === 'string' ? o : o.label;
      s.appendChild(h('option', { value: val, selected: val === value }, lab));
    });
    if (value != null) s.value = value;
    return s;
  }

  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || 'جارٍ...'; btn.disabled = true; }
    else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
  }

  function readFileAsDataUrl(file, maxBytes) {
    return new Promise(function (resolve, reject) {
      if (!file) return resolve(null);
      if (file.size > maxBytes) return reject(new Error('حجم الملف أكبر من ' + Math.round(maxBytes / 1024 / 1024) + ' ميغابايت.'));
      if (!/^(image\/(png|jpe?g|webp)|application\/pdf)$/.test(file.type)) return reject(new Error('المسموح: صورة أو PDF.'));
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error('تعذّرت قراءة الملف.')); };
      r.readAsDataURL(file);
    });
  }

  // تصغير صورة إلى JPEG لا يتجاوز الحد (القاعدة تقبل حتى 450000 حرف للصورة)
  function compressImage(file, maxChars) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\/(png|jpe?g|webp)$/.test(file.type)) return reject(new Error('اختر صورة (JPG أو PNG).'));
      if (file.size > 15 * 1024 * 1024) return reject(new Error('الصورة كبيرة جداً.'));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var side = 1280, q = 0.8, out = '';
        for (var i = 0; i < 8; i++) {
          var k = Math.min(1, side / Math.max(img.width, img.height));
          var c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          out = c.toDataURL('image/jpeg', q);
          if (out.length <= maxChars) return resolve(out);
          side = Math.round(side * 0.8); q = Math.max(0.5, q - 0.05);
        }
        reject(new Error('تعذّر تصغير الصورة.'));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('تعذّرت قراءة الصورة.')); };
      img.src = url;
    });
  }

  // تحميل مكتبة محلية عند الحاجة فقط (الوجه والخريطة)
  var loaded = {};
  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { delete loaded[src]; rej(new Error('تعذّر تحميل المكتبة.')); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }
  function loadCss(href) {
    if (document.querySelector('link[href="' + href + '"]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
  }
  function downloadText(name, text, type) {
    var blob = new Blob(['\ufeff' + text], { type: type || 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function fmtDateAr(s) {
    if (!s) return '';
    var d = String(s).slice(0, 10).split('-');
    return d.length === 3 ? d[2] + '/' + d[1] + '/' + d[0] : String(s);
  }

  HR.ui = { h: h, append: append, clear: clear, mount: mount, toast: toast, field: field, select: select, busy: busy, readFileAsDataUrl: readFileAsDataUrl, compressImage: compressImage, loadScript: loadScript, loadCss: loadCss, downloadText: downloadText, fmtDateAr: fmtDateAr };
})();
