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

  function fmtDateAr(s) {
    if (!s) return '';
    var d = String(s).slice(0, 10).split('-');
    return d.length === 3 ? d[2] + '/' + d[1] + '/' + d[0] : String(s);
  }

  HR.ui = { h: h, append: append, clear: clear, mount: mount, toast: toast, field: field, select: select, busy: busy, readFileAsDataUrl: readFileAsDataUrl, fmtDateAr: fmtDateAr };
})();
