// ميزات الموارد البشرية الإضافية (3.11): تنبيه المستمسكات، الأضبارة، العقوبات، الزي الموحد،
// كشف الخصومات، تغطية الدوام، لوحة المؤشرات، فترة التجربة، مقابلة الخروج.
// كلها على الجداول الموجودة (employees, documents, warnings, vehicles, leaves) دون تعديل القاعدة.
(function () {
  'use strict';
  var h = HR.ui.h, ui = HR.ui, R = HR.rules, api = HR.api;

  HR.extras = function (c) {
    // c: { S, employees, empById, leaves, settings, today, isStaff, role, loadData, renderShell, errMsg, stat, waLink, monthNow, monthsBack, uuid }
    var S = c.S;
    function act() { return c.employees().filter(function (e) { return e.status !== 'منفك'; }); }
    function name(e) { return R.cleanText(e && e.full_name) || '—'; }
    function docs() { return (S.data && S.data.documents) || []; }
    function warns() { return (S.data && S.data.warnings) || []; }
    function vehicles() { return (S.data && S.data.vehicles) || []; }
    function addDays(d, n) { return R.fmtDate(new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000)); }
    function monthEnd(m) { var d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)); return R.fmtDate(d); }
    function overlapDays(s, e, a, b) { var x = s > a ? s : a, y = e < b ? e : b; return y < x ? 0 : R.daysBetween(x, y); }
    function table(head, rows, cls) {
      return h('div', { class: 'table-wrap' }, h('table', { class: cls || '' }, h('thead', null, h('tr', null, head.map(function (x) { return h('th', null, x); }))),
        h('tbody', null, rows)));
    }
    function csv(name, head, rows) {
      ui.downloadText(name, '\ufeff' + [head].concat(rows).map(function (r) { return r.map(function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }).join(','); }).join('\n'), 'text/csv');
    }
    function saveEmp(e, row, okMsg, back) {
      return api.op('employees', 'update', row, e.id).then(function () { ui.toast(okMsg, 'ok'); return c.loadData(); }).then(function () { if (back) back(); });
    }

    // ===================== 1) تنبيه انتهاء المستمسكات =====================
    var KIND = { reg: 'السنوية', lic: 'إجازة السوق', nid: 'البطاقة الوطنية', contract: 'عقد العمل', doc: 'مستند' };
    function expiryItems(days) {
      var t = c.today(), lim = addDays(t, days == null ? 30 : days), out = [];
      function push(e, kind, date, label) { if (date && date <= lim) out.push({ e: e, kind: kind, date: date, label: label || KIND[kind], late: date < t }); }
      act().forEach(function (e) {
        push(e, 'nid', e.national_id_expiry);
        push(e, 'contract', e.contract_end);
        vehicles().filter(function (v) { return v.employee_id === e.id; }).forEach(function (v) { push(e, 'reg', v.registration_expiry); if (v.has_license !== false) push(e, 'lic', v.license_expiry); });
        docs().filter(function (d) { return d.employee_id === e.id && d.expiry; }).forEach(function (d) { push(e, 'doc', d.expiry, d.title || 'مستند'); });
      });
      return out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    }
    function remindText(it) {
      return 'السلام عليكم ' + name(it.e).split(' ')[0] + '، ' + (it.late ? 'انتهت صلاحية ' : 'تنتهي صلاحية ') + it.label + ' بتاريخ ' + it.date + '. يرجى تجديدها وإرسال صورة الجديدة إلى الموارد البشرية.';
    }
    function expiryCard(limit) {
      var items = expiryItems(30);
      if (!items.length) return null;
      var shown = limit ? items.slice(0, limit) : items;
      return h('div', { class: 'section' }, h('h2', null, 'مستمسكات تنتهي خلال شهر أو انتهت (' + items.length + ')'),
        table(['الموظف', 'المستمسك', 'تاريخ الانتهاء', ''], shown.map(function (it) {
          var link = c.waLink(it.e.phone, remindText(it));
          return h('tr', null, h('td', null, name(it.e)), h('td', null, it.label), h('td', null, h('span', { class: 'pill ' + (it.late ? 'bad' : 'wait') }, ui.fmtDateAr(it.date))),
            h('td', null, link ? h('a', { class: 'btn small', href: link, target: '_blank', rel: 'noopener' }, 'تذكير واتساب') : h('span', { class: 'muted small' }, 'لا يوجد رقم')));
        })),
        limit && items.length > limit ? h('p', { class: 'muted small' }, 'وغيرها ' + (items.length - limit) + '. القائمة كاملة في «التنبيهات».') : null);
    }
    function viewAlerts() {
      var card = expiryCard();
      return h('div', null, card || h('p', { class: 'muted empty' }, 'لا مستمسكات تنتهي خلال الشهر القادم.'),
        h('p', { class: 'muted small' }, 'تُحسب من تاريخ انتهاء السنوية وإجازة السوق في معلومات السيارة، وتاريخ انتهاء البطاقة الوطنية وعقد العمل في سجل الموظف، وأي مستند في الأضبارة له تاريخ انتهاء. زر «تذكير واتساب» يفتح الرسالة جاهزة ولا يرسلها إلا بضغطك.'));
    }

    // ===================== 2) الأضبارة الإلكترونية =====================
    var DOC_CATS = ['العقد', 'الشهادة', 'أمر إداري', 'براءة الذمة', 'البطاقة الوطنية', 'السنوية / إجازة السوق', 'كتاب رسمي', 'كتاب صادر', 'كتاب وارد', 'أخرى'];
    function readAny(file, max) {
      return new Promise(function (res, rej) {
        if (!file) return rej(new Error('اختر الملف.'));
        if (file.size > max) return rej(new Error('حجم الملف أكبر من ' + Math.round(max / 1048576) + ' ميغابايت.'));
        if (!/^(image\/(png|jpe?g|webp)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.[a-z.]+|application\/vnd\.ms-excel)$/.test(file.type)) return rej(new Error('المسموح: صور، PDF، Word، Excel.'));
        var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(new Error('تعذّرت قراءة الملف.')); }; r.readAsDataURL(file);
      });
    }
    function openDoc(d, btn) {
      ui.busy(btn, true);
      api.call('doc_get', { p_id: d.id }).then(function (x) {
        ui.busy(btn, false);
        var f = x && x.file;
        if (!f || !/^data:/.test(f)) throw new Error('تعذّر فتح المستند.');
        var m = f.match(/^data:([^;,]+)(;base64)?,(.*)$/); var bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
        var arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        var url = URL.createObjectURL(new Blob([arr], { type: m[1] }));
        var a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.download = (d.title || 'مستند').replace(/[\\/:*?"<>|]/g, '-');
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      }).catch(function (e) { ui.busy(btn, false); ui.toast(c.errMsg(e), 'err'); });
    }
    function docsPanel(e, back) {
      var list = docs().filter(function (d) { return d.employee_id === e.id; }).sort(function (a, b) { return String(b.doc_date || b.created_at || '').localeCompare(String(a.doc_date || a.created_at || '')); });
      var box = h('div');
      var rows = list.map(function (d) {
        var open = h('button', { type: 'button', class: 'btn small' }, 'فتح');
        open.addEventListener('click', function () { openDoc(d, open); });
        var del = c.isStaff() ? h('button', { type: 'button', class: 'btn small danger' }, 'حذف') : null;
        if (del) del.addEventListener('click', function () {
          var cell = del.parentNode, yes = h('button', { type: 'button', class: 'btn small danger' }, 'نعم، احذفه');
          yes.addEventListener('click', function () { ui.busy(yes, true); api.op('documents', 'remove', null, d.id).then(function () { ui.toast('حُذف المستند.', 'ok'); return c.loadData(); }).then(back, function (er) { ui.busy(yes, false); ui.toast(c.errMsg(er), 'err'); }); });
          ui.mount(cell, [h('span', { class: 'small' }, 'حذف «' + (d.title || '') + '» نهائياً؟ '), yes, h('button', { type: 'button', class: 'btn small ghost', onclick: back }, 'إلغاء')]);
        });
        return h('tr', null, h('td', null, d.category || '—'), h('td', null, d.title || ''), h('td', null, d.doc_date ? ui.fmtDateAr(d.doc_date) : ''), h('td', null, d.expiry ? ui.fmtDateAr(d.expiry) : ''), h('td', null, open, ' ', del));
      });
      var form = null;
      if (c.isStaff()) {
        var cat = ui.select(DOC_CATS, 'العقد'), title = h('input', { type: 'text', maxlength: 120, placeholder: 'مثل: عقد عمل 2026' }), date = h('input', { type: 'date', value: c.today() }),
          exp = h('input', { type: 'date' }), file = h('input', { type: 'file', accept: 'image/*,application/pdf,.doc,.docx,.xls,.xlsx' }), msg = h('div', { class: 'form-msg', role: 'alert' }),
          btn = h('button', { type: 'button', class: 'btn primary' }, 'رفع إلى الأضبارة');
        btn.addEventListener('click', function () {
          msg.textContent = '';
          var t = R.cleanText(title.value) || cat.value;
          ui.busy(btn, true, 'جارٍ الرفع...');
          readAny(file.files[0], 6 * 1048576).then(function (data) {
            return api.op('documents', 'insert', { id: c.uuid(), employee_id: e.id, category: cat.value, title: t, doc_date: date.value || null, expiry: exp.value || null, file: data, mime: file.files[0].type, size: file.files[0].size, uploaded_by: S.profile.full_name, uploaded_at: new Date().toISOString() });
          }).then(function () { ui.toast('رُفع المستند إلى أضبارة ' + name(e) + '.', 'ok'); return c.loadData(); }).then(back)
            .catch(function (er) { ui.busy(btn, false); msg.textContent = c.errMsg(er); });
        });
        form = h('details', { class: 'section' }, h('summary', null, 'إضافة مستند'), h('div', { class: 'form-grid' }, ui.field('النوع', cat), ui.field('العنوان', title), ui.field('تاريخ المستند', date), ui.field('تاريخ الانتهاء (إن وجد)', exp), ui.field('الملف (حتى 6 ميغابايت)', file, { wide: true }), h('div', { class: 'wide' }, msg, btn)));
      }
      var a4Box = h('div'), a4Btn = h('button', { type: 'button', class: 'btn' }, 'طباعة المستمسكات على A4');
      a4Btn.addEventListener('click', function () { docsA4(e, list, a4Box); });
      ui.mount(box, [h('div', { class: 'row-between' }, h('h3', null, 'الأضبارة الإلكترونية (' + list.length + ')'), a4Btn), a4Box, list.length ? table(['النوع', 'العنوان', 'التاريخ', 'الانتهاء', ''], rows) : h('p', { class: 'muted' }, 'لا مستندات بعد.'), form]);
      return h('div', { class: 'card wide section' }, box);
    }

    // طباعة المستمسكات (السنوية، إجازة السوق، البطاقة الوطنية...) على ورقة A4 واحدة بالحجم الحقيقي تقريباً
    function fetchDocImage(d) {
      return api.call('doc_get', { p_id: d.id }).then(function (x) { var f = x && x.file; if (!f || !/^data:image\//.test(f)) throw new Error('«' + (d.title || 'المستند') + '» ليس صورة'); return f; });
    }
    function a4Sheet(e, imgs, size) {
      var W = size === 'big' ? 120 : 86, H = size === 'big' ? 76 : 54;
      return h('div', { class: 'a4-sheet' }, h('div', { class: 'a4-head' }, h('div', { class: 'print-brand' }, (HR.logoImg ? HR.logoImg('print-logo') : null), h('strong', null, name(e))), h('span', null, c.today())),
        h('div', { class: 'a4-grid' }, imgs.map(function (it) {
          var im = h('img', { alt: it.label }); im.src = it.src; im.style.width = W + 'mm'; im.style.height = H + 'mm';
          return h('figure', null, im, h('figcaption', null, it.label));
        })));
    }
    function docsA4(e, list, holder) {
      var imgDocs = list.filter(function (d) { return /^image\//.test(d.mime || '') || !d.mime; });
      var picks = imgDocs.map(function (d) { var x = h('input', { type: 'checkbox' }); return { d: d, cb: x, el: h('label', { class: 'check' }, x, h('span', null, (d.category || '') + ' — ' + (d.title || ''))) }; });
      var local = h('input', { type: 'file', accept: 'image/*', multiple: true }), size = ui.select([{ value: 'real', label: 'الحجم الحقيقي للبطاقة (8.6 × 5.4 سم)' }, { value: 'big', label: 'أكبر للوضوح (12 × 7.6 سم)' }], 'real'),
        msg = h('div', { class: 'form-msg', role: 'alert' }), go = h('button', { type: 'button', class: 'btn primary' }, 'تجهيز وطباعة A4'), out = h('div');
      go.addEventListener('click', function () {
        var chosen = picks.filter(function (p) { return p.cb.checked; }), files = Array.prototype.slice.call(local.files || [], 0, 8);
        if (!chosen.length && !files.length) { msg.textContent = 'اختر صور المستمسكات (الوجه والظهر).'; return; }
        if (chosen.length + files.length > 8) { msg.textContent = 'ثماني صور كحد أقصى في الورقة.'; return; }
        ui.busy(go, true); msg.textContent = '';
        Promise.all(chosen.map(function (p) { return fetchDocImage(p.d).then(function (src) { return { src: src, label: (p.d.category || '') + ' ' + (p.d.title || '') }; }); })
          .concat(files.map(function (f) { return ui.readFileAsDataUrl(f).then(function (src) { return { src: src, label: f.name.replace(/\.[a-z]+$/i, '') }; }); })))
          .then(function (imgs) {
            ui.busy(go, false); ui.mount(out, a4Sheet(e, imgs, size.value));
            document.body.classList.add('print-a4'); setTimeout(function () { window.print(); setTimeout(function () { document.body.classList.remove('print-a4'); }, 500); }, 300);
          }, function (er) { ui.busy(go, false); msg.textContent = c.errMsg(er); });
      });
      ui.mount(holder, h('div', { class: 'card section' }, h('h3', null, 'طباعة المستمسكات على ورقة A4 واحدة'),
        picks.length ? h('div', { class: 'checks' }, picks.map(function (p) { return p.el; })) : h('p', { class: 'muted small' }, 'لا صور مستمسكات في أضبارته؛ يمكنك اختيار الصور من جهازك.'),
        ui.field('أو صور من جهازك (لا تُحفظ في النظام)', local), ui.field('الحجم', size), msg, go,
        h('p', { class: 'muted small' }, 'تُرتّب الصور جنب بعضها (الوجه ثم الظهر). اختر في نافذة الطباعة: الورق A4 والهوامش الافتراضية والمقياس 100% لتطلع بالحجم الحقيقي، أو احفظها PDF.'), out));
    }

    // ===================== 3) العقوبات والتنبيهات =====================
    var WARN_KINDS = ['لفت نظر', 'تنبيه', 'إنذار أول', 'إنذار ثانٍ', 'إنذار نهائي', 'عقوبة خصم'];
    function warnsOf(id, month) { return warns().filter(function (w) { return w.employee_id === id && (!month || String(w.issued_on || '').slice(0, 7) === month); }); }
    function warningsPanel(e, back) {
      var list = warnsOf(e.id).sort(function (a, b) { return String(b.issued_on).localeCompare(String(a.issued_on)); });
      var kind = ui.select(WARN_KINDS, 'لفت نظر'), date = h('input', { type: 'date', value: c.today() }), reason = h('input', { type: 'text', maxlength: 300, placeholder: 'مثل: تأخر متكرر ثلاث مرات هذا الشهر' }),
        days = h('input', { type: 'number', min: 0, max: 30, step: 0.5, placeholder: '0' }), msg = h('div', { class: 'form-msg', role: 'alert' }), btn = h('button', { type: 'button', class: 'btn primary' }, 'تسجيل');
      btn.addEventListener('click', function () {
        var r = R.cleanText(reason.value);
        if (!r) { msg.textContent = 'اكتب السبب.'; return; }
        ui.busy(btn, true);
        var row = { id: c.uuid(), employee_id: e.id, kind: kind.value, issued_on: date.value || c.today(), reason: r, by: S.profile.full_name };
        if (kind.value === 'عقوبة خصم' && Number(days.value) > 0) row.deduct_days = Number(days.value);
        api.op('warnings', 'insert', row).then(function () { ui.toast('سُجّل ' + kind.value + ' لـ ' + name(e) + '.', 'ok'); return c.loadData(); }).then(back)
          .catch(function (er) { ui.busy(btn, false); msg.textContent = c.errMsg(er); });
      });
      var rows = list.map(function (w) {
        var del = h('button', { type: 'button', class: 'btn small danger' }, 'حذف');
        del.addEventListener('click', function () {
          var cell = del.parentNode, yes = h('button', { type: 'button', class: 'btn small danger' }, 'نعم، احذفه');
          yes.addEventListener('click', function () { ui.busy(yes, true); api.op('warnings', 'remove', null, w.id).then(function () { return c.loadData(); }).then(back, function (er) { ui.busy(yes, false); ui.toast(c.errMsg(er), 'err'); }); });
          ui.mount(cell, [yes, ' ', h('button', { type: 'button', class: 'btn small ghost', onclick: back }, 'إلغاء')]);
        });
        return h('tr', null, h('td', null, ui.fmtDateAr(w.issued_on)), h('td', null, w.kind), h('td', null, w.reason || ''), h('td', null, w.deduct_days ? w.deduct_days + ' يوم' : ''), h('td', null, del));
      });
      return h('div', { class: 'card wide section' }, h('h3', null, 'العقوبات والتنبيهات (' + list.length + ')'),
        list.length ? table(['التاريخ', 'النوع', 'السبب', 'الخصم', ''], rows) : h('p', { class: 'muted' }, 'لا يوجد.'),
        h('details', { class: 'section' }, h('summary', null, 'تسجيل لفت نظر أو إنذار'), h('div', { class: 'form-grid' }, ui.field('النوع', kind), ui.field('التاريخ', date), ui.field('السبب', reason, { wide: true }), ui.field('أيام الخصم (لعقوبة الخصم فقط)', days), h('div', { class: 'wide' }, msg, btn))),
        h('p', { class: 'muted small' }, 'تظهر للموارد البشرية فقط، وتُعرض عند تقييم الموظف في الشهر نفسه.'));
    }
    function warnNote(id, month) {
      var l = warnsOf(id, month);
      return l.length ? h('div', { class: 'warn small' }, 'في هذا الشهر: ' + l.map(function (w) { return w.kind; }).join('، ')) : null;
    }

    // بطاقة الموظف الإضافية: البطاقة الوطنية والزي ومقابلة الخروج
    function extraFields(e, back) {
      var nid = h('input', { type: 'date', value: e.national_id_expiry || '' }), u = e.uniform || {}, ce = h('input', { type: 'date', value: e.contract_end || '' }),
        bid = h('input', { type: 'text', dir: 'ltr', maxlength: 20, value: e.biotime_id || '', placeholder: 'مثل: 1023' }),
        sk = ui.select(['فني', 'عامل'], R.staffKind(e));
      var sh = h('input', { type: 'text', maxlength: 8, value: u.shirt || '', placeholder: 'L' }), pa = h('input', { type: 'text', maxlength: 8, value: u.pants || '', placeholder: '34' }),
        ja = h('input', { type: 'text', maxlength: 8, value: u.jacket || '', placeholder: 'XL' }), sho = h('input', { type: 'text', maxlength: 8, value: u.shoes || '', placeholder: '43' }),
        got = h('input', { type: 'date', value: u.received_on || '' }), btn = h('button', { type: 'button', class: 'btn' }, 'حفظ'), msg = h('div', { class: 'form-msg', role: 'alert' });
      btn.addEventListener('click', function () {
        ui.busy(btn, true);
        saveEmp(e, { national_id_expiry: nid.value || null, contract_end: ce.value || null, biotime_id: R.cleanText(bid.value) || null, staff_kind: sk.value, uniform: { shirt: R.cleanText(sh.value), pants: R.cleanText(pa.value), jacket: R.cleanText(ja.value), shoes: R.cleanText(sho.value), received_on: got.value || null } }, 'حُفظ.', back)
          .catch(function (er) { ui.busy(btn, false); msg.textContent = c.errMsg(er); });
      });
      return h('div', { class: 'card wide section' }, h('h3', null, 'البطاقة الوطنية والعقد والبصمة والزي الموحد'),
        h('div', { class: 'form-grid' }, ui.field('انتهاء البطاقة الوطنية', nid), ui.field('انتهاء عقد العمل', ce), ui.field('رقم الموظف في جهاز البصمة (BioTime)', bid), ui.field('نوع الموظف (للتقييم)', sk), ui.field('آخر استلام للزي', got), ui.field('القميص', sh), ui.field('البنطلون', pa), ui.field('الجاكيت', ja), ui.field('الحذاء', sho), h('div', { class: 'wide' }, msg, btn)));
    }
    function employeePanels(e, back) {
      if (!c.isStaff()) return null;
      return [extraFields(e, back), custodyPanel(e, back), trainingPanel(e, back), docsPanel(e, back), warningsPanel(e, back), exitPanel(e, back)];
    }

    // ===================== 4) الزي الموحد =====================
    function viewUniform() {
      var list = act().sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); }), t = c.today(), yearAgo = addDays(t, -365);
      var due = list.filter(function (e) { var u = e.uniform || {}; return !u.received_on || u.received_on < yearAgo; });
      var missing = list.filter(function (e) { var u = e.uniform || {}; return !(u.shirt && u.pants && u.shoes); });
      var head = ['ت', 'الاسم الكامل', 'المنصب', 'مكان العمل', 'القميص', 'البنطلون', 'الجاكيت', 'الحذاء', 'آخر استلام'];
      var rows = list.map(function (e, i) { var u = e.uniform || {}; return [i + 1, name(e), e.job_title || '', e.work_location || e.department || '', u.shirt || '', u.pants || '', u.jacket || '', u.shoes || '', u.received_on || '']; });
      return h('div', null,
        h('div', { class: 'stats' }, c.stat('الموظفون', list.length), c.stat('قياساتهم ناقصة', missing.length), c.stat('مستحقون للزي (لم يستلموا منذ سنة)', due.length)),
        h('div', { class: 'actions section no-print' }, h('button', { type: 'button', class: 'btn', onclick: function () { csv('الزي-الموحد-' + t + '.csv', head, rows); } }, 'تنزيل Excel (CSV)'), h('button', { type: 'button', class: 'btn', onclick: function () { window.print(); } }, 'طباعة كشف للمجهّز')),
        h('h2', { class: 'print-only' }, 'تفاصيل الزي الموحد للموظفين — ' + t),
        table(head.concat(['']), list.map(function (e, i) {
          var r = rows[i];
          return h('tr', null, r.map(function (x) { return h('td', null, String(x)); }), h('td', { class: 'no-print' }, h('button', { type: 'button', class: 'btn small', onclick: function () { c.openEmployee(e); } }, 'تعديل')));
        }), 'report'),
        h('p', { class: 'muted small no-print' }, 'تُعدَّل القياسات من سجل الموظف، قسم «البطاقة الوطنية والزي الموحد». المستحق: من لم يستلم زياً خلال آخر سنة.'));
    }

    // ===================== 6) كشف الخصومات الشهري =====================
    function payRows(m) {
      var a = m + '-01', b = monthEnd(m), st = c.settings(), payDays = Number(st.pay_days) || 30, defBase = Number(st.default_base_salary) || 0;
      return act().map(function (e) {
        var ls = c.leaves().filter(function (l) { return l.employee_id === e.id && l.status === R.STATUS.approved; });
        var unpaid = ls.filter(function (l) { return l.type === 'بدون راتب'; }).reduce(function (s, l) { return s + overlapDays(l.start_date, l.end_date || l.start_date, a, b); }, 0);
        var balBefore = R.leaveBalance(e, ls.filter(function (l) { return l.start_date < a; }), m.slice(0, 4)), balAfter = R.leaveBalance(e, ls.filter(function (l) { return l.start_date <= b; }), m.slice(0, 4));
        var over = balAfter.daily ? 0 : Math.max(0, Math.max(0, -balAfter.remaining) - Math.max(0, -balBefore.remaining));
        var pen = warnsOf(e.id, m).reduce(function (s, w) { return s + (Number(w.deduct_days) || 0); }, 0);
        var br = bioRowOf(m, e.id), bioAbs = br ? br.absent : 0, bioLate = br ? br.late_min : 0;
        var days = Math.round((unpaid + over + pen + (bioDeduct() ? bioAbs : 0)) * 100) / 100;
        var base = Number(e.base_salary) || defBase;
        return { e: e, unpaid: unpaid, over: over, pen: pen, bioAbs: bioAbs, bioLate: bioLate, days: days, base: base, amount: base ? Math.round(base / payDays * days) : null };
      }).filter(function (r) { return r.days > 0 || r.bioAbs > 0 || r.bioLate > 0; });
    }
    function viewPayroll() {
      var monthSel = ui.select(c.monthsBack(12), c.monthNow()), out = h('div');
      var waNum = h('input', { type: 'tel', dir: 'ltr', placeholder: '07xxxxxxxxx', value: localStorage.getItem('hr310_accounts_wa') || '' });
      function build() {
        var m = monthSel.value, rows = payRows(m);
        var hasBio = !!bioDoc(m);
        var head = ['الموظف', 'القسم', 'بدون راتب (يوم)', 'تجاوز الرصيد (يوم)', 'عقوبات (يوم)'].concat(hasBio ? ['غياب البصمة (يوم)', 'تأخير (دقيقة)'] : []).concat(['مجموع أيام الخصم', 'الراتب الأساسي', 'مبلغ الخصم']);
        var data = rows.map(function (r) { return [name(r.e), r.e.department || '', r.unpaid, r.over, r.pen].concat(hasBio ? [r.bioAbs, r.bioLate] : []).concat([r.days, r.base || '—', r.amount == null ? '—' : r.amount]); });
        var text = 'كشف خصومات شهر ' + m + ' — قسم ' + (c.settings().org_name || 'بي أونلاين') + '\n' + (rows.length ? rows.map(function (r, i) { return (i + 1) + '. ' + name(r.e) + ': ' + r.days + ' يوم' + (r.amount ? ' (' + r.amount + ' د.ع)' : ''); }).join('\n') : 'لا خصومات هذا الشهر.') + '\nمن الموارد البشرية.';
        var send = h('button', { type: 'button', class: 'btn primary' }, 'إرسال الكشف للحسابات بالواتساب');
        send.addEventListener('click', function () {
          var link = c.waLink(waNum.value, text);
          if (!link) { ui.toast('اكتب رقم واتساب الحسابات بصيغة 07xxxxxxxxx.', 'err'); return; }
          localStorage.setItem('hr310_accounts_wa', waNum.value.trim()); window.open(link, '_blank', 'noopener');
        });
        ui.mount(out, [
          h('div', { class: 'stats' }, c.stat('موظفون عليهم خصم', rows.length), c.stat('مجموع أيام الخصم', Math.round(rows.reduce(function (s, r) { return s + r.days; }, 0) * 100) / 100)),
          rows.length ? table(head, data.map(function (r) { return h('tr', null, r.map(function (x) { return h('td', null, String(x)); })); }), 'report') : h('p', { class: 'muted' }, 'لا خصومات من الإجازات أو العقوبات في هذا الشهر.'),
          h('div', { class: 'actions section no-print' }, h('button', { type: 'button', class: 'btn', onclick: function () { csv('كشف-خصومات-' + m + '.csv', head, data); } }, 'تنزيل Excel (CSV)'), h('button', { type: 'button', class: 'btn', onclick: function () { window.print(); } }, 'طباعة')),
          h('div', { class: 'card section no-print' }, ui.field('رقم واتساب الحسابات', waNum), send, h('p', { class: 'muted small' }, 'يفتح الواتساب برسالة الكشف جاهزة، ولا يُرسل شيء إلا حين تضغط إرسال فيه.')),
          h('p', { class: 'muted small' }, 'يُحسب من الإجازات المعتمدة (بدون راتب، وتجاوز رصيد الاعتيادية والزمنية) وعقوبات الخصم. الغياب والتأخير من البصمة يُضافان بعد ربط تقرير BioTime الشهري.')]);
      }
      var bioCb = h('input', { type: 'checkbox' }); bioCb.checked = bioDeduct();
      bioCb.addEventListener('change', function () { localStorage.setItem('hr313_bio_deduct', bioCb.checked ? '1' : '0'); build(); });
      monthSel.addEventListener('change', build); build();
      return h('div', null, h('div', { class: 'filters no-print' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'الشهر'), monthSel), h('label', { class: 'check' }, bioCb, h('span', null, 'احتساب غياب البصمة ضمن أيام الخصم'))),
        h('p', { class: 'muted small no-print' }, 'غياب البصمة والتأخير يظهران بعد حفظ «تقرير البصمة الشهري» للشهر نفسه.'), h('h2', { class: 'print-only' }, 'كشف الخصومات الشهري'), out);
    }

    // ===================== 7) الدوام والتغطية =====================
    function shiftOf(e) { var s = String(e.shift_start || ''); if (!s) return 'غير محدد'; return +s.slice(0, 2) < 12 ? 'صباحي' : 'مسائي'; }
    function teamsOf(list) {
      var map = {};
      list.forEach(function (e) { var k = e.is_leader ? e.id : (e.team_leader_id || 'none'); (map[k] = map[k] || []).push(e); });
      return map;
    }
    function viewCoverage() {
      var minSel = h('input', { type: 'number', min: 10, max: 100, step: 5, value: localStorage.getItem('hr311_min_cover') || '60' }), out = h('div');
      function build() {
        localStorage.setItem('hr311_min_cover', minSel.value);
        var pct = Math.max(10, Math.min(100, Number(minSel.value) || 60)), t = c.today(), list = act(), teams = teamsOf(list), alerts = [];
        var days = []; for (var i = 0; i < 14; i++) days.push(addDays(t, i));
        var wk = (c.settings().weekend_days || [5]).map(Number);
        var onLeave = function (e, d) { return c.leaves().some(function (l) { return l.employee_id === e.id && l.type !== 'زمنية' && (l.status === R.STATUS.approved || l.status === R.STATUS.pending) && l.start_date <= d && (l.end_date || l.start_date) >= d; }); };
        var head = ['الفريق', 'الوردية', 'العدد'].concat(days.map(function (d) { return d.slice(8) + '/' + d.slice(5, 7); }));
        var rows = Object.keys(teams).map(function (k) {
          var mem = teams[k], lead = c.empById(k), label = lead ? 'فريق ' + name(lead).split(' ')[0] : 'بلا قائد';
          var shifts = {}; mem.forEach(function (e) { shifts[shiftOf(e)] = (shifts[shiftOf(e)] || 0) + 1; });
          return h('tr', null, h('td', null, label), h('td', null, Object.keys(shifts).map(function (s) { return s + ' ' + shifts[s]; }).join('، ')), h('td', null, String(mem.length)),
            days.map(function (d) {
              if (wk.indexOf(new Date(d + 'T12:00:00Z').getUTCDay()) >= 0) return h('td', { class: 'muted' }, '—');
              var away = mem.filter(function (e) { return onLeave(e, d); }).length, here = mem.length - away, ok = here * 100 >= pct * mem.length;
              if (!ok) alerts.push(label + ': ' + d + ' (حاضر ' + here + ' من ' + mem.length + ')');
              return h('td', null, h('span', { class: 'pill ' + (ok ? (away ? 'wait' : 'ok') : 'bad') }, String(here)));
            }));
        });
        ui.mount(out, [alerts.length ? h('div', { class: 'confirm' }, h('strong', null, 'نقص في التغطية: '), alerts.slice(0, 8).join(' · '), alerts.length > 8 ? ' وغيرها' : '') : h('p', { class: 'ok-text' }, 'التغطية كافية في الأسبوعين القادمين.'),
          table(head, rows, 'report'),
          h('p', { class: 'muted small' }, 'الرقم = الحاضرون من الفريق بعد طرح الإجازات المعتمدة والمعلّقة. أحمر حين يقل الحضور عن النسبة المحددة. الوردية من وقت بداية الدوام في سجل الموظف (قبل 12 ظهراً صباحي).')]);
      }
      minSel.addEventListener('change', build); build();
      return h('div', null, h('div', { class: 'filters' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'أقل نسبة حضور مقبولة لكل فريق (%)'), minSel)), out);
    }

    // ===================== 8) لوحة المؤشرات =====================
    function monthStats(m, list) {
      var a = m + '-01', b = monthEnd(m), ids = {}; list.forEach(function (e) { ids[e.id] = 1; });
      var ls = c.leaves().filter(function (l) { return ids[l.employee_id] && l.status === R.STATUS.approved; });
      function sum(types) { return ls.filter(function (l) { return types.indexOf(l.type) >= 0; }).reduce(function (s, l) { return s + overlapDays(l.start_date, l.end_date || l.start_date, a, b); }, 0); }
      var att = ((S.data && S.data.attendance) || []).filter(function (x) { return ids[x.employee_id] && String(x.day || x.date).slice(0, 7) === m; });
      var left = c.employees().filter(function (e) { return ids[e.id] !== undefined || true; }).filter(function (e) { var d = e.left_on || (e.separation && e.separation.date); return d && String(d).slice(0, 7) === m && (ids[e.id] || list.length === act().length); }).length;
      var n = list.length || 1;
      return { n: list.length, annual: sum(['اعتيادية']), sick: sum(['مرضية']), unpaid: sum(['بدون راتب']), late: att.reduce(function (s, x) { return s + (Number(x.late_min) || 0); }, 0), left: left, turnover: Math.round(left * 1000 / n) / 10 };
    }
    function viewDashboard() {
      var monthSel = ui.select(c.monthsBack(12), c.monthNow()), out = h('div');
      function arrow(now, prev, lowerBetter) { if (now === prev) return ''; var up = now > prev; return (up ? ' ▲' : ' ▼') + (up === !lowerBetter ? '' : ''); }
      function build() {
        var m = monthSel.value, pm = c.monthsBack(13)[c.monthsBack(13).indexOf(m) + 1] || m, all = act(), cur = monthStats(m, all), prev = monthStats(pm, all);
        var teams = teamsOf(all);
        function cell(v, p) { return h('td', null, String(v), h('span', { class: 'muted small' }, arrow(v, p, true))); }
        var rows = Object.keys(teams).map(function (k) {
          var mem = teams[k], lead = c.empById(k), x = monthStats(m, mem), y = monthStats(pm, mem);
          return h('tr', null, h('td', null, lead ? 'فريق ' + name(lead).split(' ')[0] : 'بلا قائد'), h('td', null, String(x.n)), cell(x.annual, y.annual), cell(x.sick, y.sick), cell(x.unpaid, y.unpaid), cell(x.late, y.late));
        });
        ui.mount(out, [
          h('div', { class: 'stats' }, c.stat('الموظفون المستمرون', cur.n), c.stat('أيام مرضية', cur.sick + ' (السابق ' + prev.sick + ')'), c.stat('أيام بدون راتب', cur.unpaid + ' (السابق ' + prev.unpaid + ')'), c.stat('تركوا العمل', cur.left + ' · ' + cur.turnover + '%')),
          table(['الفريق', 'العدد', 'اعتيادية (يوم)', 'مرضية (يوم)', 'بدون راتب (يوم)', 'التأخير (دقيقة)'], rows, 'report'),
          h('p', { class: 'muted small' }, 'المقارنة بشهر ' + pm + ': ▲ زيادة، ▼ نقصان. التأخير يُحسب من حضور التطبيق، ويكتمل بعد ربط تقرير البصمة الشهري. نسبة الدوران = من تركوا العمل في الشهر ÷ عدد الموظفين.')]);
      }
      monthSel.addEventListener('change', build); build();
      return h('div', null, h('div', { class: 'filters no-print' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'الشهر'), monthSel)), out);
    }

    // ===================== 9) فترة التجربة =====================
    function viewProbation() {
      var t = c.today(), days = Number(localStorage.getItem('hr311_probation') || 90), daysIn = h('input', { type: 'number', min: 30, max: 365, value: days });
      var out = h('div');
      function build() {
        localStorage.setItem('hr311_probation', daysIn.value); var d = Number(daysIn.value) || 90;
        var list = act().filter(function (e) { return e.start_date && addDays(e.start_date, d) >= addDays(t, -30); })
          .map(function (e) { return { e: e, end: addDays(e.start_date, d) }; }).sort(function (a, b) { return a.end < b.end ? -1 : 1; });
        var ev = S.evals || [];
        ui.mount(out, [list.length ? table(['الموظف', 'تاريخ المباشرة', 'نهاية التجربة', 'آخر تقييم', ''], list.map(function (x) {
          var mine = ev.filter(function (v) { return v.employee_id === x.e.id; }), last = R.evalCombined(mine).total;
          return h('tr', null, h('td', null, name(x.e)), h('td', null, ui.fmtDateAr(x.e.start_date)), h('td', null, h('span', { class: 'pill ' + (x.end < t ? 'bad' : x.end <= addDays(t, 14) ? 'wait' : 'ok') }, ui.fmtDateAr(x.end))),
            h('td', null, last == null ? 'لم يُقيَّم' : R.ev50(last) + ' ' + R.evalGrade(last)), h('td', null, h('button', { type: 'button', class: 'btn small', onclick: function () { c.renderShell('evals'); } }, 'تقييم')));
        })) : h('p', { class: 'muted empty' }, 'لا موظفين في فترة التجربة.'),
          h('p', { class: 'muted small' }, 'تُحسب من تاريخ المباشرة في سجل الموظف. قيّم الموظف قبل نهاية التجربة لتقرر تثبيته. سجل المتقدمين والمقابلات يحتاج جدولاً جديداً في القاعدة بعد موافقتك.')]);
      }
      daysIn.addEventListener('change', build);
      if (!S.evals) api.rpcRaw('hr_eval_list', { p_employee_id: null }).then(function (x) { S.evals = x || []; build(); }, build); else build();
      return h('div', null, h('div', { class: 'filters' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'مدة التجربة (يوم)'), daysIn)), out);
    }

    // ===================== 10) مقابلة الخروج وتحليل الاستقالات =====================
    var EXIT_REASONS = ['الراتب', 'عرض عمل أفضل', 'ظروف عائلية', 'الدراسة', 'بُعد مكان العمل', 'ضغط العمل', 'العلاقة مع المسؤول', 'السفر', 'إنهاء خدمات من الشركة', 'أخرى'];
    function exitPanel(e, back) {
      var x = e.exit_interview || {}, left = e.status === 'منفك' || e.left_on || e.clearance || e.resign;
      if (!left && !x.reason) return null;
      var reason = ui.select(EXIT_REASONS, x.reason || 'الراتب'), detail = h('input', { type: 'text', maxlength: 400, value: x.detail || '', placeholder: 'بكلمات الموظف' }),
        back2 = ui.select([{ value: 'yes', label: 'نعم' }, { value: 'maybe', label: 'ربما' }, { value: 'no', label: 'لا' }], x.would_return || 'maybe'), btn = h('button', { type: 'button', class: 'btn' }, 'حفظ المقابلة'), msg = h('div', { class: 'form-msg', role: 'alert' });
      btn.addEventListener('click', function () {
        ui.busy(btn, true);
        saveEmp(e, { exit_interview: { reason: reason.value, detail: R.cleanText(detail.value), would_return: back2.value, at: c.today(), by: S.profile.full_name } }, 'حُفظت مقابلة الخروج.', back)
          .catch(function (er) { ui.busy(btn, false); msg.textContent = c.errMsg(er); });
      });
      return h('div', { class: 'card wide section' }, h('h3', null, 'مقابلة الخروج'), h('div', { class: 'form-grid' }, ui.field('السبب الرئيسي', reason), ui.field('هل يعود للعمل معنا؟', back2), ui.field('التفاصيل', detail, { wide: true }), h('div', { class: 'wide' }, msg, btn)));
    }
    function viewExits() {
      var t = c.today(), from = addDays(t, -365);
      var gone = c.employees().filter(function (e) { var d = e.left_on || (e.separation && e.separation.date) || (e.resign && e.resign.date); return d && String(d) >= from; });
      var by = {}; gone.forEach(function (e) { var r = (e.exit_interview && e.exit_interview.reason) || 'لم تُسجَّل مقابلة'; by[r] = (by[r] || 0) + 1; });
      var teams = {}; gone.forEach(function (e) { var l = c.empById(e.team_leader_id); var k = l ? 'فريق ' + name(l).split(' ')[0] : 'بلا قائد'; teams[k] = (teams[k] || 0) + 1; });
      function tenure(e) { var s = e.start_date, d = e.left_on || (e.separation && e.separation.date); if (!s || !d) return 'غير معروف'; var m = (Date.parse(d) - Date.parse(s)) / (30.4 * 86400000); return m < 3 ? 'أقل من 3 أشهر' : m < 12 ? '3 إلى 12 شهراً' : 'أكثر من سنة'; }
      var ten = {}; gone.forEach(function (e) { var k = tenure(e); ten[k] = (ten[k] || 0) + 1; });
      function bars(obj) {
        var ks = Object.keys(obj).sort(function (a, b) { return obj[b] - obj[a]; }), max = Math.max.apply(null, ks.map(function (k) { return obj[k]; }).concat([1]));
        return h('div', { class: 'bars' }, ks.map(function (k) { return h('div', { class: 'bar-row' }, h('span', { class: 'bar-label' }, k), (function () { var b = h('span', { class: 'bar' }); b.style.inlineSize = Math.round(obj[k] * 100 / max) + '%'; return b; })(), h('span', { class: 'bar-n' }, String(obj[k]))); }));
      }
      return h('div', null, h('div', { class: 'stats' }, c.stat('تركوا العمل خلال سنة', gone.length), c.stat('بلا مقابلة خروج', gone.filter(function (e) { return !e.exit_interview; }).length)),
        gone.length ? [h('h2', null, 'حسب السبب'), bars(by), h('h2', null, 'حسب الفريق'), bars(teams), h('h2', null, 'حسب مدة الخدمة'), bars(ten),
          h('h2', null, 'القائمة'), table(['الموظف', 'تاريخ الترك', 'السبب', 'يعود؟'], gone.map(function (e) { var x = e.exit_interview || {}; return h('tr', null, h('td', null, h('button', { type: 'button', class: 'link', onclick: function () { c.openEmployee(e); } }, name(e))), h('td', null, ui.fmtDateAr(e.left_on || (e.separation && e.separation.date) || '')), h('td', null, x.reason || '—'), h('td', null, { yes: 'نعم', maybe: 'ربما', no: 'لا' }[x.would_return] || '—')); }))]
          : h('p', { class: 'muted empty' }, 'لم يترك أحد العمل خلال السنة الأخيرة.'),
        h('p', { class: 'muted small' }, 'سجّل مقابلة الخروج من سجل الموظف عند الاستقالة أو إنهاء الخدمات.'));
    }

    // ===================== 11) العهد والموجودات = ذمة الموظف (تُربط ببراءة الذمة) =====================
    var CKIND = ['جهاز', 'شريحة أو رقم', 'أداة أو عدّة', 'سيارة', 'زي أو سترة', 'مفتاح أو باج', 'مبلغ أو سلفة', 'أخرى'];
    function money(n) { return (Number(n) || 0).toLocaleString('ar-IQ') + ' د.ع'; }
    function openCustody(e) { return (e.custody || []).filter(function (x) { return !x.returned_on; }); }
    function custodyLabel(x) { return x.item + (x.serial ? ' (' + x.serial + ')' : ''); }
    function custodyInputs(def) {
      def = def || {};
      var f = { item: h('input', { type: 'text', maxlength: 80, placeholder: 'مثل: لابتوب Dell أو سلفة', value: def.item || '' }), kind: ui.select(CKIND, def.kind || 'جهاز'),
        serial: h('input', { type: 'text', maxlength: 60, dir: 'ltr', placeholder: 'الرقم التسلسلي' }), value: h('input', { type: 'text', inputmode: 'numeric', maxlength: 12, placeholder: 'القيمة أو المبلغ (د.ع)' }),
        date: h('input', { type: 'date', value: c.today() }), note: h('input', { type: 'text', maxlength: 200, placeholder: 'الحالة عند التسليم أو ملاحظة' }) };
      f.fields = [ui.field('العهدة', f.item), ui.field('النوع', f.kind), ui.field('الرقم التسلسلي', f.serial), ui.field('القيمة (د.ع)', f.value), ui.field('تاريخ الاستلام', f.date), ui.field('ملاحظة', f.note)];
      f.read = function () {
        var n = R.cleanText(f.item.value); if (!n) return null;
        var v = String(f.value.value).replace(/[^\d]/g, '');
        return { id: c.uuid(), item: n, kind: f.kind.value, serial: R.cleanText(f.serial.value), value: v ? Number(v) : null, given_on: f.date.value || c.today(), note: R.cleanText(f.note.value), given_by: S.profile.full_name, returned_on: null };
      };
      return f;
    }
    function custodyReceipt(e) {
      var st = c.settings(), list = openCustody(e), tot = list.reduce(function (a, x) { return a + (Number(x.value) || 0); }, 0);
      return h('div', { class: 'card order-sheet' },
        h('div', { class: 'row-between' }, h('div', { class: 'print-brand' }, (HR.logoImg ? HR.logoImg('print-logo') : null), h('div', null, h('strong', null, 'الطائر الوطني'), h('div', { class: 'small' }, 'قسم بي اونلاين — الموارد البشرية'))), h('div', { class: 'small' }, 'التاريخ: ', ui.fmtDateAr(c.today()))),
        h('h2', { class: 'center' }, 'سند ذمة موظف'),
        h('p', null, 'أقرّ أنا الموظف/ة ', h('strong', null, name(e)), ' العنوان الوظيفي ' + (e.job_title || '....') + ' بأن المواد المدرجة أدناه في ذمتي، وأتعهد بالمحافظة عليها وإرجاعها عند الطلب أو عند ترك العمل، وأتحمل قيمة ما يُفقد أو يتلف بتقصير مني.'),
        list.length ? table(['ت', 'العهدة', 'النوع', 'الرقم التسلسلي', 'تاريخ الاستلام', 'القيمة'], list.map(function (x, i) {
          return h('tr', null, h('td', null, String(i + 1)), h('td', null, x.item), h('td', null, x.kind || ''), h('td', { dir: 'ltr' }, x.serial || ''), h('td', null, ui.fmtDateAr(x.given_on)), h('td', null, x.value ? money(x.value) : ''));
        }), 'report') : h('p', null, 'لا توجد مواد في ذمة الموظف حالياً.'),
        tot ? h('p', null, 'مجموع القيمة: ', h('strong', null, money(tot))) : null,
        h('div', { class: 'row-between section' }, h('div', null, h('div', null, 'توقيع الموظف'), h('div', { class: 'muted small' }, '..................')), h('div', null, h('div', null, 'الموارد البشرية'), h('div', { class: 'muted small' }, '..................'))));
    }
    function printReceipt(e, holder) {
      ui.mount(holder, custodyReceipt(e));
      document.body.classList.add('print-order'); window.print(); setTimeout(function () { document.body.classList.remove('print-order'); }, 500);
    }
    function custodyPanel(e, back) {
      var list = (e.custody || []).slice(), f = custodyInputs(), msg = h('div', { class: 'form-msg', role: 'alert' }), btn = h('button', { type: 'button', class: 'btn primary' }, 'تسجيل في ذمته'),
        holder = h('div'), pr = h('button', { type: 'button', class: 'btn' }, 'طباعة سند الذمة');
      function save(nl, okMsg, b) { ui.busy(b, true); saveEmp(e, { custody: nl }, okMsg, back).catch(function (er) { ui.busy(b, false); msg.textContent = c.errMsg(er); }); }
      btn.addEventListener('click', function () { var x = f.read(); if (!x) { msg.textContent = 'اكتب اسم العهدة.'; return; } save(list.concat([x]), 'سُجّلت في ذمة ' + name(e) + '.', btn); });
      pr.addEventListener('click', function () { printReceipt(e, holder); });
      var rows = list.map(function (x, i) {
        var cell = h('td');
        if (x.returned_on) cell.appendChild(h('span', { class: 'pill ok' }, 'أُعيدت ' + ui.fmtDateAr(x.returned_on) + (x.return_cond ? ' · ' + x.return_cond : '')));
        else {
          var cond = ui.select(['سليمة', 'فيها ضرر', 'مفقودة'], 'سليمة'), ret = h('button', { type: 'button', class: 'btn small' }, 'تسجيل الإرجاع');
          ret.addEventListener('click', function () { var nl = list.slice(); nl[i] = Object.assign({}, x, { returned_on: c.today(), return_cond: cond.value, returned_by: S.profile.full_name }); save(nl, 'سُجّل إرجاع ' + x.item + '.', ret); });
          cell.appendChild(cond); cell.appendChild(ret);
        }
        return h('tr', null, h('td', null, x.item), h('td', null, x.kind || ''), h('td', { dir: 'ltr' }, x.serial || ''), h('td', null, x.value ? money(x.value) : ''), h('td', null, ui.fmtDateAr(x.given_on)), h('td', null, x.note || ''), cell);
      });
      var open = openCustody(e).length;
      return h('div', { class: 'card wide section' }, h('div', { class: 'row-between' }, h('h3', null, 'ذمة الموظف: العهد والموجودات (' + open + ' غير مُعادة)'), pr),
        list.length ? table(['العهدة', 'النوع', 'الرقم التسلسلي', 'القيمة', 'تاريخ الاستلام', 'ملاحظة', ''], rows) : h('p', { class: 'muted' }, 'لا شيء في ذمته.'),
        h('details', { class: 'section' }, h('summary', null, 'إضافة إلى ذمته'), h('div', { class: 'form-grid' }, f.fields, h('div', { class: 'wide' }, msg, btn))),
        holder, h('p', { class: 'muted small' }, 'ما لم يُرجع يظهر تلقائياً في براءة الذمة، ولا تكتمل براءة الذمة قبل إرجاعه.'));
    }
    function custodyForClearance(e) { return openCustody(e).map(custodyLabel); }

    // شاشة «ذمم الموظفين»: كل الموظفين وما بذمتهم، مع إضافة لموظف أو لعدة موظفين دفعة واحدة
    function viewCustody() {
      if (!c.isStaff()) return viewMyCustody();
      var all = act().sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); }), leaders = all.filter(function (e) { return e.is_leader; });
      var q = h('input', { type: 'search', placeholder: 'بحث بالاسم أو العهدة أو الرقم التسلسلي' }), team = ui.select([{ value: '', label: 'كل الفرق' }].concat(leaders.map(function (e) { return { value: e.id, label: 'فريق ' + name(e) }; })), ''),
        only = h('input', { type: 'checkbox' }), out = h('div'), holder = h('div');
      var openAll = [], totVal = 0, withC = 0;
      all.forEach(function (e) { var o = openCustody(e); if (o.length) withC++; o.forEach(function (x) { openAll.push({ e: e, x: x }); totVal += Number(x.value) || 0; }); });
      function draw() {
        var t = R.cleanText(q.value);
        var rows = all.filter(function (e) {
          var o = openCustody(e);
          if (only.checked && !o.length) return false;
          if (team.value && e.team_leader_id !== team.value && e.id !== team.value) return false;
          return !t || name(e).indexOf(t) >= 0 || o.some(function (x) { return (x.item + ' ' + (x.serial || '')).indexOf(t) >= 0; });
        });
        ui.mount(out, rows.length ? table(['الموظف', 'الفريق', 'في ذمته', 'العدد', 'القيمة', ''], rows.map(function (e) {
          var o = openCustody(e), v = o.reduce(function (a, x) { return a + (Number(x.value) || 0); }, 0), lead = c.empById(e.team_leader_id);
          var openB = h('button', { type: 'button', class: 'btn small' }, 'فتح الذمة'), pr = h('button', { type: 'button', class: 'btn small' }, 'سند');
          openB.addEventListener('click', function () { ui.mount(document.getElementById('view'), h('div', null, h('button', { type: 'button', class: 'btn ghost', onclick: function () { c.renderShell('custody'); } }, 'رجوع'), h('h2', null, name(e)), custodyPanel(e, function () { c.renderShell('custody'); }))); window.scrollTo(0, 0); });
          pr.addEventListener('click', function () { printReceipt(e, holder); });
          return h('tr', null, h('td', null, name(e)), h('td', null, lead ? name(lead).split(' ')[0] : ''), h('td', null, o.map(custodyLabel).join('، ') || h('span', { class: 'muted' }, 'لا شيء')), h('td', null, String(o.length)), h('td', null, v ? money(v) : ''), h('td', null, openB, pr));
        }), 'report') : h('p', { class: 'muted' }, 'لا نتائج.'));
      }
      [q, team, only].forEach(function (x) { x.addEventListener(x === q ? 'input' : 'change', draw); });
      // إضافة جماعية
      var f = custodyInputs(), msg = h('div', { class: 'form-msg', role: 'alert' }), pickTeam = ui.select([{ value: '', label: 'اختيار حسب الفريق...' }].concat(leaders.map(function (e) { return { value: e.id, label: 'فريق ' + name(e) }; })), ''),
        box = h('div', { class: 'pick-list' }), checks = {}, go = h('button', { type: 'button', class: 'btn primary' }, 'تسجيل للمحددين');
      all.forEach(function (e) { var cb = h('input', { type: 'checkbox' }); checks[e.id] = cb; box.appendChild(h('label', { class: 'check' }, cb, h('span', null, name(e)))); });
      pickTeam.addEventListener('change', function () { all.forEach(function (e) { if (pickTeam.value && (e.team_leader_id === pickTeam.value || e.id === pickTeam.value)) checks[e.id].checked = true; }); });
      go.addEventListener('click', function () {
        var base = f.read(); if (!base) { msg.textContent = 'اكتب اسم العهدة.'; return; }
        var ids = all.filter(function (e) { return checks[e.id].checked; });
        if (!ids.length) { msg.textContent = 'حدّد موظفاً واحداً على الأقل.'; return; }
        if (f.serial.value && ids.length > 1) { msg.textContent = 'الرقم التسلسلي لقطعة واحدة؛ اتركه فارغاً عند التسجيل لأكثر من موظف.'; return; }
        ui.busy(go, true); msg.textContent = '';
        var i = 0, done = 0;
        (function next() {
          if (i >= ids.length) { ui.toast('سُجّلت «' + base.item + '» في ذمة ' + done + ' موظف.', 'ok'); c.loadData().then(function () { c.renderShell('custody'); }); return; }
          var e = ids[i++];
          api.op('employees', 'update', { custody: (e.custody || []).concat([Object.assign({}, base, { id: c.uuid() })]) }, e.id).then(function () { done++; next(); }, function (er) { ui.busy(go, false); msg.textContent = 'توقف عند ' + name(e) + ' بعد تسجيل ' + done + ': ' + c.errMsg(er); });
        })();
      });
      var exp = h('button', { type: 'button', class: 'btn' }, 'تصدير Excel (CSV)');
      exp.addEventListener('click', function () {
        var rows = []; all.forEach(function (e) { (e.custody || []).forEach(function (x) { rows.push([name(e), x.item, x.kind || '', x.serial || '', x.value || '', x.given_on || '', x.returned_on || '', x.return_cond || '', x.note || '']); }); });
        csv('ذمم-الموظفين-' + c.today() + '.csv', ['الموظف', 'العهدة', 'النوع', 'الرقم التسلسلي', 'القيمة', 'تاريخ الاستلام', 'تاريخ الإرجاع', 'حالة الإرجاع', 'ملاحظة'], rows);
      });
      draw();
      return h('div', null,
        h('div', { class: 'stats' }, c.stat('مواد في الذمم', openAll.length), c.stat('موظفون في ذمتهم شيء', withC), c.stat('مجموع القيمة', totVal ? money(totVal) : '—')),
        h('details', { class: 'card section no-print' }, h('summary', null, 'إضافة عهدة لموظف أو لعدة موظفين'), h('div', { class: 'form-grid' }, f.fields, ui.field('الموظفون', h('div', null, pickTeam, box), { wide: true }), h('div', { class: 'wide' }, msg, go))),
        h('div', { class: 'filters no-print' }, q, team, h('label', { class: 'check' }, only, h('span', null, 'فقط من في ذمته شيء')), exp), out, holder,
        h('p', { class: 'muted small no-print' }, 'الذمة تظهر في ملف كل موظف وفي براءة الذمة. يرى الموظف ذمته فقط من «ذمتي».'));
    }
    function viewMyCustody() {
      var me = c.empById(S.profile.employee_id);
      if (!me) return h('p', { class: 'muted empty' }, 'حسابك غير مرتبط بسجل موظف.');
      var list = me.custody || [], holder = h('div'), pr = h('button', { type: 'button', class: 'btn' }, 'طباعة سند الذمة');
      pr.addEventListener('click', function () { printReceipt(me, holder); });
      return h('div', null, list.length ? table(['العهدة', 'النوع', 'الرقم التسلسلي', 'تاريخ الاستلام', 'الحالة'], list.map(function (x) {
        return h('tr', null, h('td', null, x.item), h('td', null, x.kind || ''), h('td', { dir: 'ltr' }, x.serial || ''), h('td', null, ui.fmtDateAr(x.given_on)), h('td', null, x.returned_on ? h('span', { class: 'pill ok' }, 'أُعيدت ' + ui.fmtDateAr(x.returned_on)) : h('span', { class: 'pill wait' }, 'في ذمتك')));
      })) : h('p', { class: 'muted' }, 'لا شيء في ذمتك حالياً.'), list.length ? pr : null, holder,
        h('p', { class: 'muted small' }, 'إذا كان شيء هنا غير صحيح، أخبر الموارد البشرية.'));
    }

    // ===================== 12) التدريب والدورات =====================
    function trainingPanel(e, back) {
      var list = (e.training || []).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      var course = h('input', { type: 'text', maxlength: 120, placeholder: 'اسم الدورة' }), prov = h('input', { type: 'text', maxlength: 80, placeholder: 'الجهة' }),
        date = h('input', { type: 'date', value: c.today() }), hours = h('input', { type: 'number', min: 0, max: 500, placeholder: 'الساعات' }), msg = h('div', { class: 'form-msg', role: 'alert' }), btn = h('button', { type: 'button', class: 'btn primary' }, 'إضافة الدورة');
      btn.addEventListener('click', function () {
        var n = R.cleanText(course.value); if (!n) { msg.textContent = 'اكتب اسم الدورة.'; return; }
        ui.busy(btn, true);
        saveEmp(e, { training: (e.training || []).concat([{ id: c.uuid(), course: n, provider: R.cleanText(prov.value), date: date.value || c.today(), hours: Number(hours.value) || null }]) }, 'أُضيفت الدورة.', back)
          .catch(function (er) { ui.busy(btn, false); msg.textContent = c.errMsg(er); });
      });
      return h('div', { class: 'card wide section' }, h('h3', null, 'الدورات التدريبية (' + list.length + ')'),
        list.length ? table(['الدورة', 'الجهة', 'التاريخ', 'الساعات'], list.map(function (x) { return h('tr', null, h('td', null, x.course), h('td', null, x.provider || ''), h('td', null, ui.fmtDateAr(x.date)), h('td', null, x.hours || '')); })) : h('p', { class: 'muted' }, 'لم يحضر دورات مسجلة.'),
        h('details', { class: 'section' }, h('summary', null, 'إضافة دورة'), h('div', { class: 'form-grid' }, ui.field('الدورة', course), ui.field('الجهة', prov), ui.field('التاريخ', date), ui.field('الساعات', hours), h('div', { class: 'wide' }, msg, btn))));
    }
    function viewTraining() {
      var out = h('div');
      function build() {
        var ev = S.evals || [], list = act();
        var needs = list.map(function (e) {
          var mine = ev.filter(function (v) { return v.employee_id === e.id; }).sort(function (a, b) { return String(b.period).localeCompare(String(a.period)); });
          var last = mine.length ? R.evalCombined(mine.filter(function (v) { return v.period === mine[0].period; })) : null;
          return { e: e, score: last ? last.total : null, period: mine.length ? mine[0].period : '' };
        }).filter(function (x) { return x.score != null && x.score < 65; }).sort(function (a, b) { return a.score - b.score; });
        var done = [];
        list.forEach(function (e) { (e.training || []).forEach(function (t) { done.push({ e: e, t: t }); }); });
        done.sort(function (a, b) { return String(b.t.date).localeCompare(String(a.t.date)); });
        ui.mount(out, [h('div', { class: 'stats' }, c.stat('دورات مسجلة', done.length), c.stat('يحتاجون تدريباً حسب التقييم', needs.length)),
          h('h2', null, 'يحتاجون تدريباً (آخر تقييم أقل من 65%)'),
          needs.length ? table(['الموظف', 'آخر تقييم', 'الشهر', ''], needs.map(function (x) { return h('tr', null, h('td', null, name(x.e)), h('td', null, h('span', { class: 'pill bad' }, R.ev50(x.score))), h('td', null, x.period), h('td', null, h('button', { type: 'button', class: 'btn small', onclick: function () { c.openEmployee(x.e); } }, 'إضافة دورة'))); })) : h('p', { class: 'muted' }, 'لا أحد تحت 65% في آخر تقييم.'),
          h('h2', null, 'من حضر الدورات'),
          done.length ? table(['الموظف', 'الدورة', 'الجهة', 'التاريخ'], done.map(function (x) { return h('tr', null, h('td', null, name(x.e)), h('td', null, x.t.course), h('td', null, x.t.provider || ''), h('td', null, ui.fmtDateAr(x.t.date))); })) : h('p', { class: 'muted' }, 'لا دورات مسجلة بعد. تُضاف من سجل الموظف.')]);
      }
      if (!S.evals) api.rpcRaw('hr_eval_list', { p_employee_id: null }).then(function (x) { S.evals = x || []; build(); }, build); else build();
      return out;
    }

    // ===================== 13) موظف الشهر =====================
    function eom() { var x = c.settings().employee_of_month; return x && x.employee_id ? x : null; }
    function eomBanner() {
      var x = eom(); if (!x || String(x.month) < c.monthsBack(2)[1]) return null;
      return h('div', { class: 'card section eom' }, h('strong', null, '⭐ موظف الشهر ' + x.month + ': '), x.name, x.note ? h('span', { class: 'muted' }, ' — ' + x.note) : null);
    }
    function viewEom() {
      var out = h('div'), monthSel = ui.select(c.monthsBack(6), c.monthsBack(2)[1]);
      function build() {
        var m = monthSel.value, ev = (S.evals || []).filter(function (v) { return v.period === m; }), by = {};
        ev.forEach(function (v) { (by[v.employee_id] = by[v.employee_id] || []).push(v); });
        var rank = Object.keys(by).map(function (id) {
          var sc = R.evalCombined(by[id]).total || 0, w = warnsOf(id, m).length, late = ((S.data && S.data.attendance) || []).filter(function (a) { return a.employee_id === id && String(a.day || a.date).slice(0, 7) === m; }).reduce(function (s, a) { return s + (Number(a.late_min) || 0); }, 0);
          return { e: c.empById(id), score: sc, warns: w, late: late, final: Math.max(0, sc - w * 10 - Math.min(20, Math.floor(late / 30))) };
        }).filter(function (x) { return x.e && x.e.status !== 'منفك'; }).sort(function (a, b) { return b.final - a.final; }).slice(0, 10);
        var cur = eom();
        ui.mount(out, [cur ? h('div', { class: 'confirm' }, 'المعلن حالياً: ', h('strong', null, cur.name), ' (' + cur.month + ')') : null,
          rank.length ? table(['الترتيب', 'الموظف', 'التقييم', 'إنذارات', 'تأخير (دقيقة)', 'النتيجة', ''], rank.map(function (x, i) {
            var b = h('button', { type: 'button', class: 'btn small primary' }, 'إعلانه');
            b.addEventListener('click', function () {
              var st = c.settings(); if (!st.id) { ui.toast('تعذّر إيجاد الإعدادات.', 'err'); return; }
              ui.busy(b, true);
              api.op('settings', 'update', { employee_of_month: { month: m, employee_id: x.e.id, name: name(x.e), note: 'تقييم ' + R.ev50(x.score), at: c.today(), by: S.profile.full_name } }, st.id)
                .then(function () { ui.toast('أُعلن ' + name(x.e) + ' موظف شهر ' + m + '، ويظهر للجميع في البرنامج.', 'ok'); return c.loadData(); }).then(build, function (er) { ui.busy(b, false); ui.toast(c.errMsg(er), 'err'); });
            });
            return h('tr', null, h('td', null, String(i + 1)), h('td', null, name(x.e)), h('td', null, R.ev50(x.score)), h('td', null, String(x.warns)), h('td', null, String(x.late)), h('td', null, h('strong', null, String(x.final))), h('td', null, b));
          })) : h('p', { class: 'muted empty' }, 'لا تقييمات لهذا الشهر بعد.'),
          h('p', { class: 'muted small' }, 'النتيجة = التقييم المجمع − 10 لكل لفت نظر أو إنذار − نقطة لكل 30 دقيقة تأخير (حتى 20). الإعلان يظهر لكل الموظفين في الصفحة الرئيسية والحضور.')]);
      }
      monthSel.addEventListener('change', build);
      if (!S.evals) api.rpcRaw('hr_eval_list', { p_employee_id: null }).then(function (x) { S.evals = x || []; build(); }, build); else build();
      return h('div', null, h('div', { class: 'filters' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'الشهر'), monthSel)), out);
    }

    // ===================== 14) الأوامر الإدارية =====================
    var ORDER_TPL = {
      'مباشرة بالعمل': 'استناداً إلى الصلاحيات المخولة لنا، تقرر مباشرة السيد/ة {name} بالعمل في {dept} بعنوان {job} اعتباراً من تاريخ {date}.',
      'نقل': 'تقرر نقل السيد/ة {name} من {dept} إلى {to} اعتباراً من تاريخ {date}، لمقتضيات مصلحة العمل.',
      'شكر وتقدير': 'تثميناً للجهود المتميزة التي بذلها السيد/ة {name} في {dept}، نقدم له/لها الشكر والتقدير، متمنين له/لها دوام التوفيق.',
      'لفت نظر': 'نلفت نظر السيد/ة {name} إلى {reason}، ونطلب الالتزام بالتعليمات وعدم تكرار ذلك.',
      'إنذار': 'نوجه إنذاراً إلى السيد/ة {name} بسبب {reason}، وفي حال التكرار ستُتخذ الإجراءات القانونية بحقه/ها.',
      'إنهاء خدمات': 'تقرر إنهاء خدمات السيد/ة {name} العامل/ة في {dept} اعتباراً من تاريخ {date}، وعليه/ها إكمال براءة الذمة.',
      'قبول استقالة': 'تقرر قبول استقالة السيد/ة {name} العامل/ة في {dept} اعتباراً من تاريخ {date}، وعليه/ها إكمال براءة الذمة.'
    };
    function orders() { return docs().filter(function (d) { return d.category === 'أمر إداري' && d.order; }); }
    function nextNo() { var y = c.today().slice(0, 4), n = 0; orders().forEach(function (d) { if (String(d.order.no).indexOf(y + '/') === 0) n = Math.max(n, Number(String(d.order.no).split('/')[1]) || 0); }); return y + '/' + String(n + 1).padStart(3, '0'); }
    function orderSheet(o, emp) {
      var st = c.settings(), signer = o.signer || 'المسؤول المباشر';
      return h('div', { class: 'card order-sheet' },
        h('div', { class: 'row-between' }, h('div', { class: 'print-brand' }, (HR.logoImg ? HR.logoImg('print-logo') : null), h('div', null, h('strong', null, 'الطائر الوطني'), h('div', { class: 'small' }, 'قسم بي اونلاين — الموارد البشرية'))), h('div', { class: 'small' }, 'العدد: ', h('span', { dir: 'ltr' }, o.no), h('br'), 'التاريخ: ', ui.fmtDateAr(o.date))),
        h('h2', { class: 'center' }, 'أمر إداري'), h('h3', { class: 'center' }, 'م/ ' + o.subject),
        h('p', { class: 'order-body' }, o.body), h('p', null, 'للتفضل بالاطلاع واتخاذ ما يلزم... مع التقدير.'),
        h('div', { class: 'row-between section' }, h('div', null, h('div', null, 'الموارد البشرية'), h('div', { class: 'muted small' }, st.hr_signer_title || '')), h('div', null, h('div', null, signer), h('div', { class: 'muted small' }, o.signed_on ? 'وقّع في ' + ui.fmtDateAr(o.signed_on) : 'التوقيع: ..................'))),
        h('p', { class: 'small muted' }, 'نسخة منه إلى: الأضبارة الشخصية' + (emp ? ' — ' + name(emp) : '') + '، الحسابات.'));
    }
    function viewOrders() {
      var list = act().sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); }), out = h('div'), preview = h('div');
      var emp = h('select', null, list.map(function (e) { return h('option', { value: e.id }, name(e)); })), tpl = ui.select(Object.keys(ORDER_TPL), 'شكر وتقدير'),
        date = h('input', { type: 'date', value: c.today() }), reason = h('input', { type: 'text', maxlength: 200, placeholder: 'للفت النظر والإنذار' }), to = h('input', { type: 'text', maxlength: 80, placeholder: 'للنقل: الجهة الجديدة' }),
        signer = h('input', { type: 'text', maxlength: 80, value: localStorage.getItem('hr311_signer') || '', placeholder: 'اسم المسؤول المباشر' }), body = h('textarea', { rows: 4, maxlength: 1500 }),
        msg = h('div', { class: 'form-msg', role: 'alert' }), save = h('button', { type: 'button', class: 'btn primary' }, 'حفظ وأرشفة في الأضبارة'), print = h('button', { type: 'button', class: 'btn' }, 'طباعة');
      function fill() {
        var e = c.empById(emp.value) || {};
        body.value = ORDER_TPL[tpl.value].replace(/{name}/g, name(e)).replace(/{dept}/g, e.department || 'القسم').replace(/{job}/g, e.job_title || '').replace(/{date}/g, date.value).replace(/{reason}/g, R.cleanText(reason.value) || '....').replace(/{to}/g, R.cleanText(to.value) || '....');
        draw();
      }
      function cur() { return { no: nextNo(), subject: tpl.value, date: date.value || c.today(), body: R.cleanText(body.value), signer: R.cleanText(signer.value), employee_id: emp.value }; }
      function draw() { ui.mount(preview, orderSheet(cur(), c.empById(emp.value))); }
      [emp, tpl, date, reason, to].forEach(function (x) { x.addEventListener('change', fill); });
      [body, signer].forEach(function (x) { x.addEventListener('input', draw); });
      print.addEventListener('click', function () { document.body.classList.add('print-order'); window.print(); setTimeout(function () { document.body.classList.remove('print-order'); }, 500); });
      save.addEventListener('click', function () {
        var o = cur(); if (!o.body) { msg.textContent = 'اكتب نص الأمر.'; return; }
        localStorage.setItem('hr311_signer', o.signer);
        ui.busy(save, true);
        var text = 'أمر إداري ' + o.no + ' بتاريخ ' + o.date + '\nم/ ' + o.subject + '\n\n' + o.body + '\n\n' + (o.signer || 'المسؤول المباشر');
        api.op('documents', 'insert', { id: c.uuid(), employee_id: o.employee_id, category: 'أمر إداري', title: 'أمر إداري ' + o.no + ' — ' + o.subject, doc_date: o.date, order: o, file: 'data:text/plain;charset=utf-8,' + encodeURIComponent(text), mime: 'text/plain', uploaded_by: S.profile.full_name, uploaded_at: new Date().toISOString() })
          .then(function () { ui.toast('حُفظ الأمر ' + o.no + ' في أضبارة الموظف.', 'ok'); return c.loadData(); }).then(function () { c.renderShell('orders'); })
          .catch(function (er) { ui.busy(save, false); msg.textContent = c.errMsg(er); });
      });
      fill();
      var arch = orders().sort(function (a, b) { return String(b.order.no).localeCompare(String(a.order.no)); });
      return h('div', null, h('div', { class: 'card form-grid no-print' }, ui.field('الموظف', emp), ui.field('نوع الأمر', tpl), ui.field('التاريخ', date), ui.field('السبب', reason), ui.field('النقل إلى', to), ui.field('يوقّعه (المسؤول المباشر)', signer),
        ui.field('نص الأمر (يمكن تعديله)', body, { wide: true }), h('div', { class: 'wide actions' }, save, print), msg), h('div', { class: 'section' }, preview),
        h('h2', { class: 'no-print' }, 'الأرشيف (' + arch.length + ')'),
        arch.length ? h('div', { class: 'no-print' }, table(['العدد', 'الموضوع', 'الموظف', 'التاريخ', ''], arch.map(function (d) {
          var v = h('button', { type: 'button', class: 'btn small' }, 'عرض');
          v.addEventListener('click', function () { ui.mount(preview, orderSheet(d.order, c.empById(d.employee_id))); window.scrollTo(0, 0); });
          return h('tr', null, h('td', { dir: 'ltr' }, d.order.no), h('td', null, d.order.subject), h('td', null, name(c.empById(d.employee_id))), h('td', null, ui.fmtDateAr(d.order.date)), h('td', null, v));
        }))) : h('p', { class: 'muted no-print' }, 'لا أوامر بعد.'),
        h('p', { class: 'muted small no-print' }, 'الرقم التسلسلي يزيد تلقائياً لكل سنة. يوقّع المسؤول المباشر الأمر من حسابه في «أوامر للتوقيع»، فيظهر اسمه وتاريخ التوقيع على الأمر.'));
    }

    // ===================== 15) تدقيق المعلومات =====================
    function auditIssues(e, dupPhone, dupNid) {
      var out = [];
      var nm = R.validateFullName ? R.validateFullName(e.full_name) : null; if (nm) out.push(nm);
      [['phone', 'رقم الهاتف'], ['national_id', 'رقم البطاقة الوطنية'], ['birth_date', 'تاريخ الميلاد'], ['mother_name', 'اسم الأم'], ['address', 'العنوان'], ['job_title', 'العنوان الوظيفي'], ['start_date', 'تاريخ المباشرة'], ['qualification', 'التحصيل الدراسي']]
        .forEach(function (f) { var v = String(e[f[0]] || '').trim(); if (!v || /^(لا ?يوجد|-|\.|0)$/.test(v)) out.push('ناقص: ' + f[1]); });
      var ph = String(e.phone || '').replace(/[^0-9]/g, '');
      if (ph && !/^07\d{9}$/.test(ph) && !/^9647\d{9}$/.test(ph)) out.push('رقم الهاتف غير صحيح (يجب 11 رقماً يبدأ بـ 07)');
      if (ph && dupPhone[ph] > 1) out.push('رقم الهاتف مكرر مع موظف آخر');
      var nid = String(e.national_id || '').replace(/\s/g, '');
      if (nid && !/^\d{12}$/.test(nid) && !/^[A-Za-z0-9]{6,14}$/.test(nid)) out.push('رقم البطاقة الوطنية بصيغة غير معتادة');
      if (nid && dupNid[nid] > 1) out.push('رقم البطاقة الوطنية مكرر');
      if (e.birth_date && (e.birth_date > addDays(c.today(), -365 * 17) || e.birth_date < '1950-01-01')) out.push('تاريخ الميلاد غير منطقي');
      if (e.has_car === true && !vehicles().some(function (v) { return v.employee_id === e.id; })) out.push('لديه سيارة بلا معلومات سيارة');
      if (!e.is_leader && !e.team_leader_id && !e.is_hr) out.push('غير مرتبط بقائد فريق');
      if (!e.direct_manager_id && !e.is_hr) out.push('بلا مسؤول مباشر');
      if (!e.photo) out.push('بلا صورة شخصية');
      return out;
    }
    function viewAudit() {
      var list = act(), dupPhone = {}, dupNid = {};
      list.forEach(function (e) { var p = String(e.phone || '').replace(/[^0-9]/g, ''); if (p) dupPhone[p] = (dupPhone[p] || 0) + 1; var n = String(e.national_id || '').replace(/\s/g, ''); if (n) dupNid[n] = (dupNid[n] || 0) + 1; });
      var rows = list.map(function (e) { return { e: e, issues: auditIssues(e, dupPhone, dupNid) }; }).filter(function (x) { return x.issues.length; }).sort(function (a, b) { return b.issues.length - a.issues.length; });
      var count = {}; rows.forEach(function (x) { x.issues.forEach(function (i) { count[i] = (count[i] || 0) + 1; }); });
      var top = Object.keys(count).sort(function (a, b) { return count[b] - count[a]; });
      var head = ['الموظف', 'عدد الملاحظات', 'الملاحظات'];
      return h('div', null,
        h('div', { class: 'stats' }, c.stat('الموظفون المستمرون', list.length), c.stat('معلوماتهم كاملة', list.length - rows.length), c.stat('عليهم ملاحظات', rows.length)),
        top.length ? h('div', { class: 'card section' }, h('h3', null, 'أكثر النواقص'), h('div', null, top.slice(0, 8).map(function (k) { return h('span', { class: 'pill wait', title: k }, k + ' (' + count[k] + ') '); }))) : null,
        h('div', { class: 'actions section no-print' }, h('button', { type: 'button', class: 'btn', onclick: function () { csv('تدقيق-المعلومات-' + c.today() + '.csv', head, rows.map(function (x) { return [name(x.e), x.issues.length, x.issues.join('، ')]; })); } }, 'تنزيل Excel (CSV)'),
          h('button', { type: 'button', class: 'btn', onclick: function () { c.renderShell('empdb'); } }, 'قاعدة بيانات الموظفين (استمارات)')),
        rows.length ? table(head.concat(['']), rows.map(function (x) {
          return h('tr', null, h('td', null, name(x.e)), h('td', null, String(x.issues.length)), h('td', null, x.issues.join('، ')), h('td', { class: 'no-print' }, h('button', { type: 'button', class: 'btn small', onclick: function () { c.openEmployee(x.e); } }, 'تصحيح')));
        }), 'report') : h('p', { class: 'ok-text' }, 'معلومات كل الموظفين كاملة.'),
        h('p', { class: 'muted small' }, 'لطلب التصحيح من الموظفين أنفسهم استخدم «طلب تحديث المعلومات» في صفحة الموظفين.'));
    }

    // ===================== 16) قاعدة بيانات الموظفين: استمارة لكل موظف =====================
    var FORM_FIELDS = [['full_name', 'الاسم الرباعي'], ['family_name', 'اللقب'], ['mother_name', 'اسم الأم'], ['birth_date', 'تاريخ الميلاد'], ['national_id', 'رقم البطاقة الوطنية'], ['national_id_expiry', 'انتهاء البطاقة'],
      ['phone', 'الهاتف'], ['phone2', 'هاتف ثانٍ'], ['email', 'البريد'], ['address', 'العنوان'], ['qualification', 'التحصيل الدراسي'], ['job_title', 'العنوان الوظيفي'], ['department', 'القسم'],
      ['work_location', 'مكان العمل'], ['employment_type', 'نوع التعيين'], ['start_date', 'تاريخ المباشرة'], ['emp_no', 'الرقم الوظيفي'], ['fingerprint_id', 'رقم البصمة'], ['wife_name', 'اسم الزوج/الزوجة'], ['status', 'الحالة']];
    // صورة قابلة للاستبدال (للموارد البشرية فقط)
    function replaceBtn(label, onFile) {
      if (!c.isStaff()) return null;
      var f = h('input', { type: 'file', accept: 'image/*', hidden: true }), b = h('button', { type: 'button', class: 'btn small no-print' }, label);
      b.addEventListener('click', function () { f.click(); });
      f.addEventListener('change', function () { if (!f.files[0]) return; ui.busy(b, true); onFile(f.files[0]).then(function () { ui.busy(b, false); }, function (er) { ui.busy(b, false); ui.toast(c.errMsg(er), 'err'); }); });
      return h('span', null, b, f);
    }
    function refreshForm(e, node) { return c.loadData().then(function () { var n = empForm(c.empById(e.id) || e); node.replaceWith(n); }); }
    function docThumbs(e, node) {
      var list = docs().filter(function (d) { return d.employee_id === e.id && d.category !== 'أمر إداري'; });
      if (!list.length) return null;
      var box = h('div', { class: 'thumbs' });
      list.forEach(function (d) {
        var fig = h('figure', { class: 'doc-fig' }, h('div', { class: 'muted small' }, 'جارٍ التحميل...'), h('figcaption', null, d.title || d.category || 'مستند'));
        box.appendChild(fig);
        var load = function () {
          api.call('doc_get', { p_id: d.id }).then(function (x) {
            var f = x && x.file, first = fig.firstChild;
            var shown = f && /^data:image\//.test(f) ? h('img', { class: 'doc', src: f, alt: d.title || 'مستند' }) : h('div', { class: 'muted small' }, /^data:application\/pdf/.test(f || '') ? 'ملف PDF' : 'ملف');
            fig.replaceChild(shown, first);
            var rb = replaceBtn('استبدال', function (file) {
              return ui.compressImage(file, 1200000).then(function (img) { return api.op('documents', 'update', { file: img, mime: 'image/jpeg', replaced_at: new Date().toISOString(), replaced_by: S.profile.full_name }, d.id); })
                .then(function () { ui.toast('استُبدل المستند.', 'ok'); return refreshForm(e, node()); });
            });
            if (rb) fig.appendChild(rb);
          }, function () { fig.firstChild.textContent = 'تعذّر التحميل'; });
        };
        if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { io.disconnect(); load(); } }); io.observe(fig); } else load();
      });
      return h('div', null, h('h4', null, 'المستمسكات'), box);
    }
    function empForm(e) {
      var v = vehicles().filter(function (x) { return x.employee_id === e.id; })[0], lead = c.empById(e.team_leader_id), mgr = c.empById(e.direct_manager_id), u = e.uniform || {};
      var img = e.photo && /^data:image\//.test(e.photo) ? h('img', { class: 'form-photo', src: e.photo, alt: 'صورة ' + name(e) }) : h('div', { class: 'form-photo empty' }, 'لا صورة');
      var page;
      var photoBox = h('div', { class: 'center' }, img, replaceBtn(e.photo ? 'استبدال الصورة' : 'إضافة صورة', function (file) {
        return ui.compressImage(file, 380000).then(function (ph) { return api.op('employees', 'update', { photo: ph }, e.id); }).then(function () { ui.toast('حُفظت صورة ' + name(e) + '.', 'ok'); return refreshForm(e, page); });
      }));
      var carPhotos = v && Array.isArray(v.photos) && v.photos.length ? h('div', { class: "thumbs" }, v.photos.map(function (ph, i) {
        if (typeof ph !== 'string' || !/^data:image\//.test(ph)) return null;
        return h('figure', { class: 'doc-fig' }, h('img', { class: 'doc', src: ph, alt: 'صورة السيارة' }), replaceBtn('استبدال', function (file) {
          return ui.compressImage(file, 440000).then(function (np) { var arr = v.photos.slice(); arr[i] = np; return api.op('vehicles', 'update', { photos: arr }, v.id); }).then(function () { ui.toast('استُبدلت صورة السيارة.', 'ok'); return refreshForm(e, page); });
        }));
      })) : null;
      var dl = h('dl', { class: 'form-dl' }, FORM_FIELDS.map(function (f) { var x = e[f[0]]; return [h('dt', null, f[1]), h('dd', null, x == null || x === '' ? '—' : String(x))]; }),
        h('dt', null, 'قائد الفريق'), h('dd', null, lead ? name(lead) : '—'), h('dt', null, 'المسؤول المباشر'), h('dd', null, mgr ? name(mgr) : '—'),
        h('dt', null, 'الزي'), h('dd', null, [u.shirt, u.pants, u.jacket, u.shoes].filter(Boolean).join(' / ') || '—'));
      var car = e.has_car ? h('div', null, h('h4', null, 'السيارة'), v ? h('p', null, [v.model || v.car_class, v.model_year, v.color, [v.plate_number, v.plate_letter_ar, v.governorate_ar].filter(Boolean).join(' '), 'السنوية حتى ' + (v.registration_expiry || '—'), 'إجازة السوق حتى ' + (v.license_expiry || '—')].filter(Boolean).join(' · ')) : h('p', { class: 'warn' }, 'لديه سيارة ولم يسجّل معلوماتها.')) : null;
      var dd = docs().filter(function (d) { return d.employee_id === e.id; });
      page = h('section', { class: 'emp-form-page card' }, h('div', { class: 'row-between' }, h('div', null, h('h3', null, name(e)), h('div', { class: 'muted small' }, (e.job_title || '') + (e.department ? ' — ' + e.department : ''))), photoBox), dl, car, carPhotos,
        docThumbs(e, function () { return page; }),
        dd.length ? h('p', { class: 'small' }, 'في الأضبارة: ' + dd.map(function (d) { return d.title; }).join('، ')) : null,
        c.isStaff() ? h('p', { class: 'muted small no-print' }, 'إن لم تكن الصورة أو المستمسك واضحاً اضغط «استبدال» وارفع صورة أوضح. التعديل للموارد البشرية فقط.') : null);
      return page;
    }
    function viewEmpDb() {
      var list = act().sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); }), q = h('input', { type: 'search', placeholder: 'بحث بالاسم' }), out = h('div');
      function build() { var t = R.cleanText(q.value); ui.mount(out, list.filter(function (e) { return !t || name(e).indexOf(t) >= 0; }).map(empForm)); }
      q.addEventListener('input', build); build();
      var flat = ['ت'].concat(FORM_FIELDS.map(function (f) { return f[1]; })).concat(['قائد الفريق', 'المسؤول المباشر', 'لديه سيارة', 'رقم السيارة', 'انتهاء السنوية', 'انتهاء إجازة السوق']);
      function rows() { return list.map(function (e, i) { var v = vehicles().filter(function (x) { return x.employee_id === e.id; })[0] || {}; return [i + 1].concat(FORM_FIELDS.map(function (f) { return e[f[0]] == null ? '' : e[f[0]]; })).concat([name(c.empById(e.team_leader_id)), name(c.empById(e.direct_manager_id)), e.has_car ? 'نعم' : 'لا', [v.plate_number, v.plate_letter_ar, v.governorate_ar].filter(Boolean).join(' '), v.registration_expiry || '', v.license_expiry || '']); }); }
      return h('div', null, h('h2', { class: 'print-only' }, 'قاعدة بيانات الموظفين — ' + c.today()),
        h('div', { class: 'filters no-print' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'بحث'), q),
          h('button', { type: 'button', class: 'btn primary', onclick: function () { window.print(); } }, 'حفظ كـ PDF (استمارة لكل موظف)'),
          h('button', { type: 'button', class: 'btn', onclick: function () { csv('قاعدة بيانات الموظفين ' + c.today() + '.csv', flat, rows()); } }, 'تنزيل Excel (CSV)')),
        h('p', { class: 'muted small no-print' }, 'من نافذة الطباعة اختر «حفظ كـ PDF» واسم الملف «قاعدة بيانات الموظفين»، ثم ارفعه إلى Drive. كل موظف في صفحة مستقلة مع صورته ومعلومات سيارته.'),
        out);
    }

    // ===================== 17) شاشة الصلاحيات =====================
    var ROLES = [['employee', 'موظف'], ['leader', 'قائد فريق'], ['manager', 'مسؤول مباشر'], ['management', 'الإدارة العليا'], ['hr', 'الموارد البشرية'], ['hrmanager', 'مدير الموارد البشرية'], ['admin', 'مدير النظام']];
    function roleName(r) { var x = ROLES.filter(function (y) { return y[0] === r; })[0]; return x ? x[1] : (r || '—'); }
    function viewPermissions() {
      var profs = ((S.data && S.data.profiles) || []).filter(function (p) { return p && p.role !== 'kiosk'; }).sort(function (a, b) { return String(a.full_name || a.username).localeCompare(String(b.full_name || b.username), 'ar'); });
      var q = h('input', { type: 'search', placeholder: 'بحث بالاسم أو اسم المستخدم' }), roleF = ui.select([{ value: '', label: 'كل الأدوار' }].concat(ROLES.map(function (r) { return { value: r[0], label: r[1] }; })), ''), out = h('div');
      var count = {}; profs.forEach(function (p) { count[p.role] = (count[p.role] || 0) + 1; });
      var st = c.settings();
      var tfa = h('div', { class: 'card section' }, h('h3', null, 'الدخول بخطوتين لحسابات الموارد البشرية'),
        h('p', null, st.tfa_staff ? 'مفعّل: حسابات الموارد البشرية ومدير النظام تحتاج رمزاً إضافياً عند الدخول.' : 'غير مفعّل الآن: حسابات الموارد البشرية تدخل بكلمة المرور فقط.'),
        h('p', { class: 'muted small' }, 'حسابات مفعّلة لديها الخطوتان: ' + profs.filter(function (p) { return p.tfa_on; }).length + ' من ' + profs.filter(function (p) { return /^(admin|hr|hrmanager)$/.test(p.role); }).length + ' حساب للموارد البشرية والإدارة.'),
        (function () {
          var b = h('button', { type: 'button', class: 'btn ' + (st.tfa_staff ? '' : 'primary') }, st.tfa_staff ? 'إيقاف الدخول بخطوتين' : 'تفعيل الدخول بخطوتين للموارد البشرية'), box = h('div');
          b.addEventListener('click', function () {
            var yes = h('button', { type: 'button', class: 'btn primary' }, 'نعم، ' + (st.tfa_staff ? 'أوقفه' : 'فعّله'));
            yes.addEventListener('click', function () {
              ui.busy(yes, true);
              api.op('settings', 'update', { tfa_staff: !st.tfa_staff }, st.id).then(function () { ui.toast(st.tfa_staff ? 'أُوقف الدخول بخطوتين.' : 'فُعّل: عند الدخول القادم يُطلب رمز إضافي.', 'ok'); return c.loadData(); }).then(function () { c.renderShell('perms'); }, function (er) { ui.busy(yes, false); ui.toast(c.errMsg(er), 'err'); });
            });
            ui.mount(box, h('div', { class: 'confirm' }, h('p', null, st.tfa_staff ? 'سيدخل حساب الموارد البشرية بكلمة المرور فقط. متابعة؟' : 'عند الدخول القادم يُطلب من حسابات الموارد البشرية ومدير النظام رمز يصل إلى بريد الحساب أو يُجاب سؤال الأمان. تأكد أن بريد حسابك صحيح قبل التفعيل.'), h('div', { class: 'actions' }, yes, h('button', { type: 'button', class: 'btn ghost', onclick: function () { ui.clear(box); } }, 'إلغاء'))));
          });
          return h('div', null, b, box);
        })());
      function build() {
        var t = R.cleanText(q.value), rf = roleF.value;
        var list = profs.filter(function (p) { return (!rf || p.role === rf) && (!t || String(p.full_name || '').indexOf(t) >= 0 || String(p.username || '').indexOf(t) >= 0); });
        ui.mount(out, table(['الاسم', 'اسم المستخدم', 'الدور', 'مرتبط بموظف', 'خطوتان', ''], list.map(function (p) {
          var sel = ui.select(ROLES.map(function (r) { return { value: r[0], label: r[1] }; }), p.role), save = h('button', { type: 'button', class: 'btn small', disabled: true }, 'حفظ'), cell = h('td', null, save);
          sel.addEventListener('change', function () { save.disabled = sel.value === p.role; });
          save.addEventListener('click', function () {
            var yes = h('button', { type: 'button', class: 'btn small primary' }, 'تأكيد');
            yes.addEventListener('click', function () {
              ui.busy(yes, true);
              api.op('profiles', 'update', { role: sel.value }, p.id).then(function () { ui.toast('أصبح ' + (p.full_name || p.username) + ': ' + roleName(sel.value) + '.', 'ok'); return c.loadData(); }).then(function () { c.renderShell('perms'); }, function (er) { ui.busy(yes, false); ui.toast(c.errMsg(er), 'err'); });
            });
            ui.mount(cell, [h('span', { class: 'small' }, roleName(p.role) + ' ← ' + roleName(sel.value) + ' '), yes, ' ', h('button', { type: 'button', class: 'btn small ghost', onclick: build }, 'إلغاء')]);
          });
          return h('tr', null, h('td', null, p.full_name || ''), h('td', { dir: 'ltr' }, p.username || ''), h('td', null, sel), h('td', null, p.employee_id ? name(c.empById(p.employee_id)) : '—'), h('td', null, p.tfa_on ? '✓' : ''), cell);
        }), 'report'));
      }
      q.addEventListener('input', build); roleF.addEventListener('change', build); build();
      return h('div', null, h('div', { class: 'stats' }, ROLES.filter(function (r) { return count[r[0]]; }).map(function (r) { return c.stat(r[1], count[r[0]]); })), tfa, storeGrantCard(),
        h('div', { class: 'filters' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'بحث'), q), h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'الدور'), roleF)), out,
        h('p', { class: 'muted small' }, 'كل تغيير يُسجَّل في «سجل العمليات». دور «مدير النظام» يمنحه مدير النظام فقط.'));
    }

    // ===================== 18) سجل العمليات =====================
    var ACT = { INSERT: 'إضافة', UPDATE: 'تعديل', DELETE: 'حذف', VIEW: 'اطلاع' }, TBL = { leaves: 'إجازة', employees: 'موظف', vehicles: 'سيارة', profiles: 'حساب', settings: 'الإعدادات', documents: 'مستند', warnings: 'عقوبة', attendance: 'حضور', plans: 'خطة', trips: 'طلعة', swaps: 'تبديل دوام' };
    function auditWhat(x) {
      var d = x.new_data || x.old_data || {};
      var who = d.employee_id ? name(c.empById(d.employee_id)) : (d.full_name || d.title || d.note || '');
      var extra = '';
      if (x.table_name === 'leaves' && x.new_data && x.old_data && x.new_data.status !== x.old_data.status) extra = ' (' + (x.old_data.status || '') + ' ← ' + (x.new_data.status || '') + ')';
      if (x.table_name === 'profiles' && x.new_data && x.old_data && x.new_data.role !== x.old_data.role) extra = ' (' + roleName(x.old_data.role) + ' ← ' + roleName(x.new_data.role) + ')';
      return (TBL[x.table_name] || x.table_name || '') + (who ? ': ' + R.cleanText(String(who)).slice(0, 60) : '') + extra;
    }
    function viewAuditLog() {
      var all = (S.data && S.data.audit_log) || [], q = h('input', { type: 'search', placeholder: 'بحث بالاسم أو المستخدم' }), tf = ui.select([{ value: '', label: 'كل العمليات' }].concat(Object.keys(TBL).map(function (k) { return { value: k, label: TBL[k] }; })), ''),
        af = ui.select([{ value: '', label: 'كل الأنواع' }, { value: 'DELETE', label: 'حذف فقط' }, { value: 'UPDATE', label: 'تعديل فقط' }, { value: 'INSERT', label: 'إضافة فقط' }], ''), out = h('div');
      function build() {
        var t = R.cleanText(q.value), rows = all.filter(function (x) { return (!tf.value || x.table_name === tf.value) && (!af.value || x.action === af.value); }).map(function (x) { return { x: x, what: auditWhat(x) }; })
          .filter(function (r) { return !t || r.what.indexOf(t) >= 0 || String(r.x.user_email || '').indexOf(t) >= 0; }).slice(0, 300);
        ui.mount(out, rows.length ? table(['الوقت', 'من', 'العملية', 'على'], rows.map(function (r) {
          var at = String(r.x.at || ''); var tm = at ? new Date(at).toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad', dateStyle: 'short', timeStyle: 'short' }) : '';
          return h('tr', null, h('td', null, tm), h('td', { dir: 'auto' }, String(r.x.user_email || '').replace(/@hr\.local$/, '')), h('td', null, h('span', { class: 'pill ' + (r.x.action === 'DELETE' ? 'bad' : r.x.action === 'UPDATE' ? 'wait' : 'ok') }, ACT[r.x.action] || r.x.action || '')), h('td', null, r.what));
        }), 'report') : h('p', { class: 'muted' }, 'لا عمليات تطابق البحث.'));
      }
      [q, tf, af].forEach(function (x) { x.addEventListener('input', build); x.addEventListener('change', build); }); build();
      return h('div', null, h('div', { class: 'filters' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'بحث'), q), h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'الجدول'), tf), h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'النوع'), af)), out,
        h('p', { class: 'muted small' }, 'آخر 400 عملية من الخادم، تراها الموارد البشرية فقط، ولا يمكن تعديلها أو حذفها.'));
    }

    // ===================== 19) دليل الاستخدام =====================
    var GUIDE = [
      ['login', 'الدخول', 'اكتب اسم المستخدم وكلمة المرور. إن طُلب رمز فهو يصل إلى بريدك. نسيت كلمة المرور؟ راجع الموارد البشرية.'],
      ['attendance', 'تسجيل الحضور', 'افتح «الحضور» من الهاتف وأنت داخل موقع العمل، واضغط تسجيل الحضور. يتحقق البرنامج من وجهك وموقعك.'],
      ['submit', 'تقديم إجازة', 'من «تقديم إجازة» اختر النوع والتاريخ. الطلب يمر على قائد الفريق ثم المسؤول المباشر ثم الموارد البشرية، وتصلك النتيجة.'],
      ['myinfo', 'تحديث معلوماتي', 'حين تطلب الموارد البشرية تحديث معلوماتك يظهر لك «معلوماتي». تبقى معلوماتك القديمة حتى تُعتمد الجديدة.'],
      ['approve', 'الموافقات (لقادة الفرق والمسؤولين)', 'من «بانتظار الاعتماد» راجع الطلب ثم «موافقة» أو «رفض». يصل بعدها إلى المرحلة التالية.'],
      ['evals', 'تقييم الأداء', 'اختر الموظف والشهر، وقيّم كل بند من 1 إلى 5. المجموع يُحسب تلقائياً من تقييم القائد والمسؤول والموارد البشرية.']
    ];
    function viewHelp() {
      return h('div', null, h('p', { class: 'muted' }, 'شرح قصير لكل شاشة. الصور من نسخة تجريبية بأسماء وهمية.'),
        GUIDE.filter(function (g) { return g[0] !== 'approve' || /^(leader|manager)$/.test(c.role()) || c.isStaff(); }).map(function (g) {
          var img = h('img', { class: 'help-img', alt: g[1], loading: 'lazy' }); img.src = 'help/' + g[0] + '.jpg';
          return h('details', { class: 'card section' }, h('summary', null, h('strong', null, g[1])), h('p', null, g[2]), img);
        }),
        h('p', { class: 'muted small' }, 'لم تجد الجواب؟ اضغط «الإبلاغ عن مشكلة» في «حسابي».'));
    }

    // ===================== 20) الإبلاغ عن مشكلة =====================
    function reportProblem() {
      var st = c.settings(), txt = h('textarea', { rows: 4, maxlength: 600, placeholder: 'ماذا حدث؟ وفي أي شاشة؟' }), msg = h('div', { class: 'form-msg', role: 'alert' }), box = h('div');
      var b = h('button', { type: 'button', class: 'btn primary' }, 'إرسال للموارد البشرية بالواتساب');
      b.addEventListener('click', function () {
        var t = R.cleanText(txt.value); if (!t) { msg.textContent = 'اكتب وصف المشكلة.'; return; }
        var info = 'بلاغ مشكلة في نظام الموارد البشرية\nمن: ' + (S.profile.full_name || S.profile.username) + '\nالشاشة: ' + (S.view || '') + '\nالنسخة: ' + HR.config.version + '\nالجهاز: ' + (navigator.userAgent.match(/(Android|iPhone|Windows|Mac OS X|Linux)/) || ['؟'])[0] + '\n\n' + t;
        var link = c.waLink(st.wa_hr_phone, info);
        if (!link) { msg.textContent = 'رقم واتساب الموارد البشرية غير مضبوط في الإعدادات.'; return; }
        window.open(link, '_blank', 'noopener');
        ui.mount(box, h('p', { class: 'ok-text' }, 'فُتح الواتساب برسالتك. أرفق لقطة الشاشة هناك إن أمكن، ثم اضغط إرسال.'));
      });
      return h('div', { class: 'card section' }, h('h3', null, 'الإبلاغ عن مشكلة'), ui.field('وصف المشكلة', txt, { wide: true }), msg, b, box,
        h('p', { class: 'muted small' }, 'يُفتح الواتساب برسالة جاهزة فيها اسمك والشاشة والنسخة، ولا يُرسل شيء إلا بضغطك. يمكنك إرفاق صورة الشاشة في الواتساب.'));
    }

    // ===================== 21) تصميم خطة الفريق =====================
    // كل فريق (قائده) يصمم خطته على ذوقه: لكل فرقة عمل يختار ما يظهر من المروّج والمنطقة والعرض والسعر.
    var THEMES = [{ k: 'teal', t: 'أخضر مزرق', bg: '#0e5a6b', fg: '#ffffff', soft: '#e6f2f4' }, { k: 'navy', t: 'كحلي', bg: '#1d3557', fg: '#ffffff', soft: '#e8edf5' },
      { k: 'orange', t: 'برتقالي', bg: '#d9631e', fg: '#ffffff', soft: '#fdeee4' }, { k: 'purple', t: 'بنفسجي', bg: '#5b3f8c', fg: '#ffffff', soft: '#efe9f7' }, { k: 'red', t: 'أحمر', bg: '#b3261e', fg: '#ffffff', soft: '#fbe9e7' }];
    var OFFERS = [{ value: '', label: 'بلا عرض' }, { value: '1', label: 'شهر' }, { value: '2', label: 'شهرين' }, { value: '3', label: '3 أشهر' }, { value: '6', label: '6 أشهر' }, { value: '12', label: 'سنة' }];
    function offerLabel(m) { var o = OFFERS.filter(function (x) { return x.value === String(m); })[0]; return o && o.value ? 'اشتراك ' + o.label : ''; }
    function myTeamMembers(leaderId) { return act().filter(function (e) { return e.team_leader_id === leaderId || e.id === leaderId; }).sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); }); }
    function designs() { return ((S.data && S.data.plans) || []).filter(function (p) { return p && p.design; }); }
    function planText(pl) {
      var d = pl.design, sh = d.show || {}, lead = c.empById(pl.leader_id);
      if (d.layout === 'sheet' || d.layout === 'daily') {
        var mg = d.merge || {}, mv = d.mv || {}, cols = sheetCols(d, pl.rows), dn = dutyNames(pl.date), out = ['*' + (d.title || 'خطة العمل') + '*', dayName(pl.date) + ' ' + dmy(pl.date)];
        cols.forEach(function (c0) { if (OPT[c0[0]] && mg[c0[0]] && (c0[0] === 'price' ? mv.price : mv[c0[0]])) out.push(c0[1] + ': ' + (c0[0] === 'price' ? cellVal('price', { price: mv.price }) : mv[c0[0]])); });
        (pl.rows || []).forEach(function (r, i) {
          out.push(cols.filter(function (c0) { return !(OPT[c0[0]] && mg[c0[0]]); }).map(function (c0) { var v = cellVal(c0[0], r, i); return c0[0] === 'team' ? v : v ? c0[1] + ': ' + v + (isDuty(dn, r[c0[0]]) && /^(lead|tech|driver|promoter)$/.test(c0[0]) ? ' (خفر)' : '') : ''; }).filter(Boolean).join(' — '));
        });
        if (d.note) out.push('', d.note);
        return out.join('\n');
      }
      var lines = ['*' + (d.title || 'خطة العمل') + '* — ' + pl.date + (lead ? ' — فريق ' + name(lead).split(' ')[0] : '')];
      (pl.rows || []).forEach(function (r, i) {
        var parts = [(i + 1) + '. ' + (r.team || 'فرقة ' + (i + 1))];
        if (sh.promoter && r.promoter) parts.push('المروّج: ' + r.promoter);
        if (sh.area && r.area) parts.push('المنطقة: ' + r.area);
        if (sh.offer && r.offer) parts.push(offerLabel(r.offer));
        if (sh.price && r.price) parts.push('السعر: ' + Number(r.price).toLocaleString('ar-IQ') + ' د.ع');
        if (r.note) parts.push(r.note);
        lines.push(parts.join(' — '));
      });
      if (d.note) lines.push('', d.note);
      return lines.join('\n');
    }
    // ===== الخفر: أيام خفر يحددها قائد الفريق لأعضاء فريقه، وتظهر بلون بنفسجي تلقائياً في خطة ذلك اليوم =====
    var DUTY_BG = '#c9b3e6';
    function dutiesOn(dt) { return ((S.data && S.data.duties) || []).filter(function (x) { return x && x.date === dt; }); }
    function dutyNames(dt) { var o = {}; dutiesOn(dt).forEach(function (x) { var e = c.empById(x.employee_id); if (e) o[R.cleanText(name(e))] = x; }); return o; }
    function isDuty(names, v) { v = R.cleanText(v || ''); if (!v) return false; if (names[v]) return true; return Object.keys(names).some(function (n) { return n.indexOf(v) === 0 && v.split(' ').length >= 2; }); }
    function dmy(dt) { var m = String(dt || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[3] + '-' + m[2] + '-' + m[1] : String(dt || ''); }
    var WD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    function dayName(dt) { var d = new Date(dt + 'T12:00:00'); return isNaN(d) ? '' : WD[d.getDay()]; }
    // قالبان بشكل الجداول المعتادة:
    //  sheet: «Team Leader» — عنوان برتقالي، رؤوس رمادية، صفوف خضراء (جدول أدهم)
    //  daily: «جدول العمل اليوم (التاريخ)» — عنوان أزرق، عمود TEAM أزرق فاتح، صفوف بلون الخوخ
    // الأعمدة الاختيارية (المنطقة، المروّج، العروض، السعر) إما لكل تيم، أو قيمة واحدة مدموجة لكل الفرق.
    var SKIN = {
      sheet: { head: '#f4b183', th: '#bfbfbf', row: '#92d050', team: '#92d050', hl: '#ffff00', line: '#1d1d1d' },
      daily: { head: '#9dc3e6', th: '#bdd7ee', row: '#f4b183', team: '#bdd7ee', hl: '#ffff00', line: '#1d1d1d' }
    };
    var OPT = { area: 'المنطقة', promoter: 'المروّج', offer_txt: 'العروض', price: 'السعر' };
    function sheetCols(d, rows) {
      var sh = d.show || {}, daily = d.layout === 'daily';
      var base = daily ? [['team', 'TEAM'], ['lead', 'اسم المفعّل'], ['driver', 'اسم السائق']] : [['team', 'ت'], ['lead', 'قائد الفريق / مفيش مفعل'], ['tech', 'مفيش / صاعود'], ['car', 'السيارة']];
      // الفرقة ليست ثابتة على شخصين: القائد يضيف شخصاً ثالثاً ورابعاً، ويظهر عمودهما عند وجود اسم فيهما
      var extra = [['p3', 'الشخص الثالث'], ['p4', 'الشخص الرابع']].filter(function (x) { return (rows || []).some(function (r) { return r && r[x[0]]; }); });
      base = base.slice(0, daily ? 3 : 3).concat(extra, base.slice(3));
      var opt = (daily ? ['area', 'promoter', 'offer_txt', 'price'] : ['promoter', 'area', 'offer_txt', 'price']).filter(function (k) { return sh[k] || (k === 'offer_txt' && sh.offer); })
        .map(function (k) { return [k, daily && k === 'area' ? 'منطقة العمل' : OPT[k]]; });
      return base.concat(opt);
    }
    var planImgs = {};
    function planImg(src) {
      if (!src) return null;
      var im = planImgs[src];
      if (!im) { im = planImgs[src] = new Image(); im.onload = function () { if (HR._planRedraw) HR._planRedraw(); }; im.src = src; }
      return im.complete && im.naturalWidth ? im : null;
    }
    function cellVal(k, r, ri) {
      if (k === 'price') return r.price ? Number(String(r.price).replace(/[^0-9]/g, '')).toLocaleString('ar-IQ') + ' د.ع' : '';
      if (k === 'offer_txt') return r.offer_txt || (r.offer ? offerLabel(r.offer) : '');
      if (k === 'team') return r.team || 'Team ' + (ri + 1);
      return r[k] || '';
    }
    function sheetCanvas(pl) {
      var d = pl.design, daily = d.layout === 'daily', K = SKIN[daily ? 'daily' : 'sheet'], cols = sheetCols(d, pl.rows), rows = pl.rows || [], mg = d.merge || {}, mv = d.mv || {};
      var photos = rows.some(function (r) { return r.car_photo; });
      var W = 1080, top = 20, titleH = 62, thH = 50, rowH = photos ? 64 : 50, H = top + titleH + thH + Math.max(1, rows.length) * rowH + (d.note || Object.keys(dutyNames(pl.date)).length ? 70 : 24);
      var wts = cols.map(function (c0) { var k = c0[0]; return k === 'team' ? 0.75 : k === 'car' ? (photos ? 1.3 : 0.85) : k === 'price' ? 0.8 : (mg[k] ? 1.3 : 1.4); });
      var sum = wts.reduce(function (a, b) { return a + b; }, 0), x0 = 20, x1 = W - 20, cw = wts.map(function (w) { return (x1 - x0) * w / sum; });
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H; var g = cv.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.lineWidth = 2; g.strokeStyle = K.line;
      g.fillStyle = K.head; g.fillRect(x0, top, x1 - x0, titleH); g.strokeRect(x0, top, x1 - x0, titleH);
      g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.font = '700 32px "IBM Plex Sans Arabic", sans-serif';
      var ttl = d.title || (daily ? 'جدول العمل اليوم (' + dmy(pl.date) + ')' : 'Team Leader'), hasDate = ttl.indexOf(dmy(pl.date)) >= 0 || ttl.indexOf(pl.date) >= 0;
      g.fillText(ttl, W / 2 + (hasDate ? 0 : 60), top + titleH / 2 + 2);
      if (!hasDate) { g.font = '700 20px "IBM Plex Sans Arabic", sans-serif'; g.textAlign = 'left'; g.fillText(dayName(pl.date) + ' ' + dmy(pl.date), x0 + 14, top + titleH / 2 + 2); g.textAlign = 'center'; }
      var dn = dutyNames(pl.date), anyDuty = false;
      function txt(t, cx, w, y, size, bold) {
        g.font = (bold ? '700 ' : '500 ') + size + 'px "IBM Plex Sans Arabic", sans-serif'; t = String(t || '');
        while (g.measureText(t).width > w - 14 && t.length > 2) t = t.slice(0, -2) + '…';
        g.fillStyle = '#000'; g.fillText(t, cx, y);
      }
      var xs = [], x = x1; cols.forEach(function (c0, i) { x -= cw[i]; xs.push(x); });
      var y = top + titleH;
      cols.forEach(function (c0, i) { g.fillStyle = K.th; g.fillRect(xs[i], y, cw[i], thH); g.strokeRect(xs[i], y, cw[i], thH); txt(c0[1], xs[i] + cw[i] / 2, cw[i], y + thH / 2 + 2, 22, true); });
      y += thH;
      var bodyH = Math.max(1, rows.length) * rowH;
      cols.forEach(function (c0, i) {
        var k = c0[0];
        if (OPT[k] && mg[k]) { // خلية واحدة مدموجة لكل الفرق
          g.fillStyle = K.row; g.fillRect(xs[i], y, cw[i], bodyH); g.strokeRect(xs[i], y, cw[i], bodyH);
          txt(k === 'price' ? cellVal('price', { price: mv.price }) : mv[k] || '', xs[i] + cw[i] / 2, cw[i], y + bodyH / 2, 28, true);
          return;
        }
        rows.forEach(function (r, ri) {
          var yy = y + ri * rowH;
          var duty = /^(lead|tech|driver|promoter|p3|p4)$/.test(k) && isDuty(dn, r[k]); if (duty) anyDuty = true;
          g.fillStyle = k === 'team' ? K.team : duty ? DUTY_BG : (r.hl && r.hl[k] ? K.hl : K.row); g.fillRect(xs[i], yy, cw[i], rowH); g.strokeRect(xs[i], yy, cw[i], rowH);
          var im = (k === 'car' || (daily && k === 'driver')) ? planImg(r.car_photo) : null, tw = cw[i];
          if (im) { var ih = rowH - 8, iw = Math.min(ih * im.naturalWidth / im.naturalHeight, cw[i] * 0.45); g.drawImage(im, xs[i] + 4, yy + 4, iw, ih); tw = cw[i] - iw - 8; txt(cellVal(k, r, ri), xs[i] + iw + 8 + tw / 2, tw, yy + rowH / 2 + 2, 22, k === 'team'); }
          else txt(cellVal(k, r, ri), xs[i] + cw[i] / 2, cw[i], yy + rowH / 2 + 2, 22, k === 'team');
        });
      });
      if (d.note) { g.textAlign = 'right'; g.font = '400 22px "IBM Plex Sans Arabic", sans-serif'; g.fillStyle = '#333'; g.fillText(d.note.slice(0, 70), x1, y + bodyH + 36); }
      if (anyDuty) { g.fillStyle = DUTY_BG; g.fillRect(x0, y + bodyH + 22, 26, 22); g.strokeRect(x0, y + bodyH + 22, 26, 22); g.fillStyle = '#000'; g.textAlign = 'left'; g.font = '600 20px "IBM Plex Sans Arabic", sans-serif'; g.fillText('خفر', x0 + 34, y + bodyH + 34); }
      return cv;
    }
    function planCanvas(pl) {
      if (pl.design && (pl.design.layout === 'sheet' || pl.design.layout === 'daily')) return sheetCanvas(pl);
      var d = pl.design, sh = d.show || {}, th = THEMES.filter(function (t) { return t.k === d.theme; })[0] || THEMES[0], rows = pl.rows || [];
      var cols = [['team', 'الفرقة']].concat(sh.promoter ? [['promoter', 'المروّج']] : []).concat(sh.area ? [['area', 'المنطقة']] : []).concat(sh.offer ? [['offer', 'العرض']] : []).concat(sh.price ? [['price', 'السعر']] : []);
      var W = 1080, rowH = 64, head = 190, H = head + 60 + rows.length * rowH + (d.note ? 90 : 40);
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H; var g = cv.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.fillStyle = th.bg; g.fillRect(0, 0, W, head);
      g.direction = 'rtl'; g.textAlign = 'right'; g.fillStyle = th.fg; g.font = '700 54px "IBM Plex Sans Arabic", sans-serif'; g.fillText(d.title || 'خطة العمل', W - 50, 90);
      var lead = c.empById(pl.leader_id); g.font = '400 30px "IBM Plex Sans Arabic", sans-serif'; g.fillText(pl.date + (lead ? '  ·  فريق ' + name(lead) : ''), W - 50, 145);
      var cw = (W - 100) / cols.length, y = head + 50;
      g.fillStyle = th.soft; g.fillRect(50, head + 10, W - 100, 56); g.fillStyle = th.bg; g.font = '700 28px "IBM Plex Sans Arabic", sans-serif';
      cols.forEach(function (col, i) { g.fillText(col[1], W - 60 - i * cw, y); });
      g.font = '400 28px "IBM Plex Sans Arabic", sans-serif';
      rows.forEach(function (r, ri) {
        var yy = y + (ri + 1) * rowH; if (ri % 2) { g.fillStyle = '#f6f8f9'; g.fillRect(50, yy - 44, W - 100, rowH); }
        g.fillStyle = '#1d2a2e';
        cols.forEach(function (col, i) {
          var v = col[0] === 'offer' ? offerLabel(r.offer) : col[0] === 'price' ? (r.price ? Number(r.price).toLocaleString('ar-IQ') + ' د.ع' : '') : (r[col[0]] || (col[0] === 'team' ? 'فرقة ' + (ri + 1) : ''));
          var t = String(v); while (g.measureText(t).width > cw - 16 && t.length > 2) t = t.slice(0, -2) + '…';
          g.fillText(t, W - 60 - i * cw, yy);
        });
      });
      if (d.note) { g.fillStyle = '#4a5a60'; g.font = '400 26px "IBM Plex Sans Arabic", sans-serif'; g.fillText(d.note.slice(0, 80), W - 60, H - 40); }
      return cv;
    }
    // ملء الجدول تلقائياً من فرق القائد في النظام (Team N من «دور في الفريق»)، ويبقى التعديل اليدوي متاحاً.
    function fromTeam(leaderId) {
      var by = {};
      myTeamMembers(leaderId).forEach(function (e) {
        if (e.id === leaderId) return;
        var m = String(e.team_role || '').match(/team\s*(\d+)/i); if (!m) return;
        var n = +m[1], r = by[n] || (by[n] = { team: 'Team ' + n, lead: '', tech: '', car: '' });
        var role = String(e.team_role || ''), lead = /مفع|مبرمج/.test(role);
        if (lead && !r.lead) r.lead = name(e); else if (!r.tech) r.tech = name(e); else if (!r.lead) r.lead = name(e); else if (!r.p3) r.p3 = name(e); else if (!r.p4) r.p4 = name(e);
        if (e.has_car === true && !r.car) r.car = 'سيارة خاصة';
      });
      return Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return by[k]; });
    }
    function leaderTitle(id) { var L = c.empById(id); return 'Team Leader ' + (L ? name(L).split(' ')[0] : ''); }
    // اطلاع القائد والمسؤول المباشر على توزيع الفرق الحالي كما في النظام، بشكل جدول الفريق (للاطلاع، بدون حفظ).
    function teamsSheetView(leaderIds) {
      var sel = leaderIds.length > 1 ? h('select', null, leaderIds.map(function (id) { return h('option', { value: id }, name(c.empById(id))); })) : null, box = h('div');
      function draw() {
        var lid = sel ? sel.value : leaderIds[0], rows = fromTeam(lid);
        if (!rows.length) return ui.mount(box, h('p', { class: 'muted' }, 'لا توجد فرق مسجّلة لهذا القائد في النظام.'));
        var cv = sheetCanvas({ date: c.today(), leader_id: lid, design: { layout: 'sheet', title: leaderTitle(lid), show: {}, merge: {}, mv: {} }, rows: rows }); cv.className = 'plan-canvas';
        var png = h('button', { type: 'button', class: 'btn small' }, 'تنزيل صورة'); png.addEventListener('click', function () { var a = document.createElement('a'); a.download = 'فرق-' + name(c.empById(lid)) + '.png'; a.href = cv.toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove(); });
        ui.mount(box, [cv, h('div', { class: 'actions' }, png)]);
      }
      if (sel) sel.addEventListener('change', draw);
      setTimeout(draw, 0);
      return h('div', { class: 'card section' }, h('h3', null, 'توزيع الفرق الحالي'), sel ? ui.field('قائد الفريق', sel) : null, box,
        h('p', { class: 'muted small' }, 'يُبنى من «دور في الفريق» في ملفات الموظفين. للاطلاع فقط.'));
    }
    function planDesigner(existing) {
      var meId = S.profile.employee_id, staff = c.isStaff();
      var leaders = staff ? act().filter(function (e) { return e.is_leader; }) : [];
      var leaderSel = staff ? h('select', null, leaders.map(function (e) { return h('option', { value: e.id }, name(e)); })) : null;
      var pl = existing ? JSON.parse(JSON.stringify(existing)) : { date: c.today(), leader_id: staff ? (leaders[0] && leaders[0].id) : meId, design: { layout: 'sheet', title: '', theme: 'teal', show: {}, merge: {}, mv: {}, note: '' }, rows: [] };
      var d = pl.design; if (!d.layout) d.layout = 'cards'; d.show = d.show || {}; d.merge = d.merge || {}; d.mv = d.mv || {};
      if (d.show.offer && d.layout !== 'cards') { d.show.offer_txt = true; }
      function isTable() { return d.layout === 'sheet' || d.layout === 'daily'; }
      function autoTitle(lay, lid, dt) { return lay === 'daily' ? 'جدول العمل اليوم (' + dmy(dt) + ')' : lay === 'sheet' ? leaderTitle(lid) : 'خطة العمل اليومية'; }
      if (!d.title) d.title = autoTitle(d.layout, pl.leader_id, pl.date);
      if (leaderSel && pl.leader_id) leaderSel.value = pl.leader_id;
      if (!pl.rows.length) pl.rows = isTable() ? fromTeam(pl.leader_id) : [];
      if (!pl.rows.length) pl.rows = isTable() ? [{ team: 'Team 1' }, { team: 'Team 2' }] : [{ team: 'TEAM1' }, { team: 'TEAM2' }];
      var date = h('input', { type: 'date', value: pl.date }), title = h('input', { type: 'text', maxlength: 60, value: d.title }), theme = ui.select(THEMES.map(function (t) { return { value: t.k, label: t.t }; }), d.theme),
        note = h('input', { type: 'text', maxlength: 160, value: d.note || '', placeholder: 'ملاحظة أسفل الخطة (اختياري)' }),
        layout = ui.select([{ value: 'sheet', label: 'جدول قائد الفريق (Team Leader)' }, { value: 'daily', label: 'جدول العمل اليوم' }, { value: 'cards', label: 'تصميم ملوّن' }], d.layout);
      var rowsBox = h('div'), optBox = h('div', { class: 'wide' }), preview = h('div', { class: 'plan-preview' }), msg = h('div', { class: 'form-msg', role: 'alert' }), dutyBox = h('div', { class: 'small' });
      var themeF = ui.field('لون التصميم', theme);
      function members() { return myTeamMembers(leaderSel ? leaderSel.value : pl.leader_id); }
      function sync() {
        var oldAuto = autoTitle(d.layout, pl.leader_id, pl.date);
        pl.date = date.value || c.today(); d.theme = theme.value; d.layout = layout.value; d.note = R.cleanText(note.value); if (leaderSel) pl.leader_id = leaderSel.value;
        if (title.value === oldAuto || !R.cleanText(title.value) || /^جدول العمل اليوم \(|^Team Leader|^خطة العمل اليومية$/.test(title.value)) title.value = autoTitle(d.layout, pl.leader_id, pl.date);
        d.title = R.cleanText(title.value) || 'خطة العمل';
        themeF.hidden = isTable();
        var cv = planCanvas(pl); cv.className = 'plan-canvas'; ui.mount(preview, cv);
        var ds = dutiesOn(pl.date).filter(function (x) { var e = c.empById(x.employee_id); return e && (staff || e.team_leader_id === pl.leader_id || e.id === pl.leader_id); });
        ui.mount(dutyBox, ds.length ? [h('strong', null, 'خفر ' + dayName(pl.date) + ' ' + dmy(pl.date) + ': '), ds.map(function (x) { return h('span', { class: 'duty-chip' }, name(c.empById(x.employee_id)) + ' ' + (x.from || '') + '–' + (x.to || '')); }), h('span', { class: 'muted' }, ' يتلوّن اسمه بالبنفسجي في الخطة.')]
          : h('span', { class: 'muted' }, 'لا خفر محدد لهذا اليوم.'));
      }
      HR._planRedraw = function () { if (document.body.contains(preview)) sync(); };
      // الأعمدة الاختيارية: تظهر أو لا، ولكل تيم أو قيمة واحدة لكل الفرق
      function drawOpts() {
        var keys = isTable() ? ['area', 'promoter', 'offer_txt', 'price'] : ['promoter', 'area', 'offer', 'price'];
        var LBL = { area: 'المنطقة', promoter: 'المروّج', offer_txt: 'العروض', offer: 'العرض', price: 'السعر' };
        ui.mount(optBox, [h('span', { class: 'field-label' }, 'ما يظهر في خطتك (اختياري):'), keys.map(function (k) {
          var cb = h('input', { type: 'checkbox', checked: !!d.show[k] });
          cb.addEventListener('change', function () { d.show[k] = cb.checked; drawOpts(); drawRows(); sync(); });
          var parts = [h('label', { class: 'check' }, cb, ' ' + LBL[k])];
          if (isTable() && d.show[k]) {
            var mode = ui.select([{ value: '', label: 'لكل تيم' }, { value: '1', label: 'واحد لكل الفرق' }], d.merge[k] ? '1' : '');
            mode.addEventListener('change', function () { d.merge[k] = mode.value === '1'; drawOpts(); drawRows(); sync(); });
            parts.push(mode);
            if (d.merge[k]) {
              var v = h('input', { type: 'text', maxlength: k === 'price' ? 9 : 80, value: d.mv[k] || '', inputmode: k === 'price' ? 'numeric' : null, placeholder: k === 'price' ? 'السعر بالدينار' : LBL[k] + ' لكل الفرق', list: k === 'promoter' ? 'dl-promoters' : null });
              v.addEventListener('input', function () { d.mv[k] = R.cleanText(v.value); sync(); });
              parts.push(v);
            }
          }
          return h('div', { class: 'opt-row' }, parts);
        })]);
      }
      function drawRows() {
        var mem = members(), dl = h('datalist', { id: 'dl-promoters' }, mem.map(function (e) { return h('option', { value: name(e) }); }));
        var dlc = h('datalist', { id: 'dl-cars' }, ['سيارة خاصة', 'سيارة الشركة', 'بدون سيارة'].map(function (t) { return h('option', { value: t }); }));
        ui.mount(rowsBox, [dl, dlc, pl.rows.map(function (r, i) {
          function inp(k, attrs) { var x = h('input', Object.assign({ type: 'text', value: r[k] || '' }, attrs || {})); x.addEventListener('input', function () { r[k] = R.cleanText(x.value); sync(); }); return x; }
          var off = ui.select(OFFERS, String(r.offer || '')); off.addEventListener('change', function () { r.offer = off.value; sync(); });
          var del = h('button', { type: 'button', class: 'btn small ghost', 'aria-label': 'حذف الفرقة' }, 'حذف'); del.addEventListener('click', function () { pl.rows.splice(i, 1); drawRows(); sync(); });
          if (isTable()) {
            var dlm = 'dl-promoters', daily = d.layout === 'daily';
            var yl = function (k) { var cb = h('input', { type: 'checkbox', checked: !!(r.hl && r.hl[k]) }); cb.addEventListener('change', function () { r.hl = r.hl || {}; r.hl[k] = cb.checked; sync(); }); return h('label', { class: 'check small' }, cb, ' تظليل أصفر'); };
            // صورة السيارة: تُضاف لكل خطة وتظهر في الجدول
            var thumb = h('span', { class: 'car-thumb' }), file = h('input', { type: 'file', accept: 'image/*', hidden: true }), pick = h('button', { type: 'button', class: 'btn small' }, r.car_photo ? 'تغيير صورة السيارة' : 'إضافة صورة السيارة');
            function showThumb() { if (r.car_photo) { var im = h('img', { alt: 'صورة السيارة' }); im.src = r.car_photo; var rm = h('button', { type: 'button', class: 'btn small ghost' }, 'إزالة'); rm.addEventListener('click', function () { delete r.car_photo; drawRows(); sync(); }); ui.mount(thumb, [im, rm]); } else ui.clear(thumb); }
            pick.addEventListener('click', function () { file.click(); });
            file.addEventListener('change', function () { var f = file.files[0]; if (!f) return; ui.busy(pick, true); ui.compressImage(f, 16000).then(function (u) { r.car_photo = u; ui.busy(pick, false); drawRows(); sync(); }, function (e) { ui.busy(pick, false); ui.toast(c.errMsg(e), 'err'); }); });
            showThumb();
            var opt = function (k, lbl, attrs) { return d.show[k] && !d.merge[k] ? ui.field(lbl, inp(k, attrs)) : null; };
            return h('div', { class: 'plan-row card' }, ui.field(daily ? 'TEAM' : 'ت', inp('team', { maxlength: 30 })),
              ui.field(daily ? 'اسم المفعّل' : 'قائد الفريق / مفيش مفعل', h('div', null, inp('lead', { list: dlm, maxlength: 60 }), yl('lead'))),
              daily ? ui.field('اسم السائق', h('div', null, inp('driver', { list: dlm, maxlength: 60 }), yl('driver')))
                : ui.field('مفيش / صاعود', h('div', null, inp('tech', { list: dlm, maxlength: 60 }), yl('tech'))),
              (r.n3 || r.p3) ? ui.field('الشخص الثالث', inp('p3', { list: dlm, maxlength: 60 })) : null,
              (r.n4 || r.p4) ? ui.field('الشخص الرابع', inp('p4', { list: dlm, maxlength: 60 })) : null,
              (r.n4 || r.p4) ? null : (function () { var b = h('button', { type: 'button', class: 'btn small' }, (r.n3 || r.p3) ? '+ شخص رابع' : '+ شخص ثالث'); b.addEventListener('click', function () { if (r.n3 || r.p3) r.n4 = true; else r.n3 = true; drawRows(); }); return h('div', { class: 'field' }, b); })(),
              daily ? null : ui.field('السيارة', inp('car', { maxlength: 30, list: 'dl-cars' })),
              ui.field('صورة السيارة', h('div', null, pick, file, thumb)),
              opt('area', daily ? 'منطقة العمل' : 'المنطقة', { maxlength: 60 }), opt('promoter', 'المروّج', { list: dlm, maxlength: 60 }),
              opt('offer_txt', 'العروض', { maxlength: 80 }), opt('price', 'السعر (د.ع)', { inputmode: 'numeric', maxlength: 9 }), del);
          }
          return h('div', { class: 'plan-row card' }, ui.field('الفرقة', inp('team', { maxlength: 30 })), d.show.promoter ? ui.field('المروّج', inp('promoter', { list: 'dl-promoters', maxlength: 60 })) : null,
            d.show.area ? ui.field('المنطقة', inp('area', { maxlength: 60 })) : null, d.show.offer ? ui.field('العرض', off) : null,
            d.show.price ? ui.field('السعر (د.ع)', inp('price', { inputmode: 'numeric', maxlength: 9 })) : null, ui.field('ملاحظة', inp('note', { maxlength: 60 })), del);
        })]);
      }
      [date, title, note].forEach(function (x) { x.addEventListener('input', sync); }); theme.addEventListener('change', sync);
      layout.addEventListener('change', function () { sync(); drawOpts(); drawRows(); });
      var fill = h('button', { type: 'button', class: 'btn' }, 'ملء من فرق القائد');
      fill.addEventListener('click', function () {
        var lid = leaderSel ? leaderSel.value : pl.leader_id, rows = fromTeam(lid);
        if (!rows.length) { ui.toast('لم أجد أعضاء فرق (Team 1، Team 2...) لهذا القائد في النظام.', 'err'); return; }
        if (d.layout === 'daily') rows.forEach(function (r) { r.driver = r.tech; });
        pl.rows = rows; drawRows(); sync(); ui.toast('مُلئت ' + rows.length + ' فرق من النظام، وتقدر تعدّل أي خلية.', 'ok');
      });
      if (leaderSel) leaderSel.addEventListener('change', function () { drawRows(); sync(); });
      var add = h('button', { type: 'button', class: 'btn' }, '+ إضافة فرقة'); add.addEventListener('click', function () { pl.rows.push({ team: (isTable() ? 'Team ' : 'TEAM') + (pl.rows.length + 1) }); drawRows(); sync(); });
      var save = h('button', { type: 'button', class: 'btn primary' }, 'حفظ الخطة');
      save.addEventListener('click', function () {
        sync(); msg.textContent = '';
        if (!pl.rows.length) { msg.textContent = 'أضف فرقة واحدة على الأقل.'; return; }
        var bad = pl.rows.filter(function (r) { return r.price && !/^\d{1,9}$/.test(String(r.price).replace(/[,٬\s]/g, '')); });
        if (bad.length || (d.mv.price && !/^\d{1,9}$/.test(String(d.mv.price).replace(/[,٬\s]/g, '')))) { msg.textContent = 'اكتب السعر بالأرقام فقط.'; return; }
        var size = JSON.stringify(pl.rows).length; if (size > 600000) { msg.textContent = 'صور السيارات كثيرة أو كبيرة. احذف بعضها ثم احفظ.'; return; }
        var row = { date: pl.date, groups: (existing && existing.groups) || [], design: d, rows: pl.rows.map(function (r) {
          return { team: r.team || '', lead: r.lead || '', tech: r.tech || '', p3: r.p3 || undefined, p4: r.p4 || undefined, driver: r.driver || '', car: r.car || '', car_photo: r.car_photo || undefined,
            hl: r.hl && (r.hl.lead || r.hl.tech || r.hl.driver) ? { lead: !!r.hl.lead, tech: !!r.hl.tech, driver: !!r.hl.driver } : undefined,
            promoter: r.promoter || '', area: r.area || '', offer: r.offer || '', offer_txt: r.offer_txt || '', price: r.price ? String(r.price).replace(/[,٬\s]/g, '') : '', note: r.note || '' }; }) };
        if (staff) row.leader_id = pl.leader_id;
        var id = existing ? existing.id : 'design:' + pl.date + ':' + (pl.leader_id || meId);
        ui.busy(save, true);
        (existing ? api.op('plans', 'update', row, id) : api.op('plans', 'insert', Object.assign({ id: id }, row)))
          .then(function () { ui.toast('حُفظت خطة ' + pl.date + '.', 'ok'); return c.loadData(); }).then(function () { c.renderShell('plans'); })
          .catch(function (er) { ui.busy(save, false); msg.textContent = c.errMsg(er); });
      });
      var png = h('button', { type: 'button', class: 'btn' }, 'تنزيل صورة'); png.addEventListener('click', function () { sync(); var a = document.createElement('a'); a.download = 'خطة-' + pl.date + '.png'; a.href = planCanvas(pl).toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove(); });
      var pdf = h('button', { type: 'button', class: 'btn' }, 'تنزيل PDF');
      pdf.addEventListener('click', function () {
        sync(); var old = document.getElementById('print-plan'); if (old) old.remove();
        var img = h('img', { alt: 'خطة ' + pl.date }); img.src = planCanvas(pl).toDataURL('image/png');
        var wrap = h('div', { id: 'print-plan', class: 'print-only' }, img); document.body.appendChild(wrap);
        document.body.classList.add('printing-plan');
        var done = function () { document.body.classList.remove('printing-plan'); wrap.remove(); window.removeEventListener('afterprint', done); };
        window.addEventListener('afterprint', done);
        img.onload = function () { setTimeout(function () { window.print(); setTimeout(function () { if (document.body.classList.contains('printing-plan')) done(); }, 60000); }, 100); };
      });
      var wa = h('button', { type: 'button', class: 'btn' }, 'نسخ نص للواتساب'); wa.addEventListener('click', function () { sync(); (navigator.clipboard ? navigator.clipboard.writeText(planText(pl)) : Promise.reject()).then(function () { ui.toast('نُسخ نص الخطة. الصقه في الواتساب.', 'ok'); }, function () { ui.toast('تعذّر النسخ.', 'err'); }); });
      drawOpts(); drawRows(); setTimeout(sync, 0);
      return h('div', null,
        h('div', { class: 'card form-grid' }, leaderSel ? ui.field('الفريق', leaderSel) : null, ui.field('شكل الخطة', layout), ui.field('التاريخ', date), ui.field('عنوان الخطة', title), themeF, ui.field('ملاحظة', note, { wide: true }), optBox),
        h('h3', null, 'الفرق'), dutyBox, rowsBox, h('div', { class: 'actions section' }, add, fill, save, png, pdf, wa), msg,
        h('h3', null, 'المعاينة'), preview);
    }
    // أيام الخفر: يحددها المسؤول المباشر لفرقه والموارد البشرية للكل. قائد الفريق يطّلع على خفر فريقه فقط.
    function dutyEditor() {
      var r = c.role(), staff = c.isStaff(), me = S.profile.employee_id, readOnly = r === 'leader' && !staff;
      var pool = act().filter(function (e) {
        if (staff) return true;
        if (e.id === me) return false;
        if (r === 'leader') return e.team_leader_id === me;
        if (r === 'manager') { var L = c.empById(e.team_leader_id); return e.direct_manager_id === me || (L && L.direct_manager_id === me); }
        return false;
      }).sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); });
      if (!pool.length) return null;
      if (readOnly) {
        var mine = ((S.data && S.data.duties) || []).filter(function (x) { return x && x.date >= c.today() && pool.some(function (e) { return e.id === x.employee_id; }); }).sort(function (a, b) { return (a.date + a.from).localeCompare(b.date + b.from); });
        return h('div', { class: 'card section' }, h('h3', null, 'خفر فريقك'),
          mine.length ? table(['اليوم', 'الموظف', 'الوقت', 'ملاحظة'], mine.slice(0, 60).map(function (x) { return h('tr', null, h('td', null, dayName(x.date) + ' ' + dmy(x.date)), h('td', null, h('span', { class: 'duty-chip' }, name(c.empById(x.employee_id)))), h('td', null, (x.from || '') + '–' + (x.to || '')), h('td', null, x.note || '')); })) : h('p', { class: 'muted' }, 'لا خفر قادم لفريقك.'),
          h('p', { class: 'muted small' }, 'يحدد الخفر المسؤول المباشر والموارد البشرية، ويظهر بلون بنفسجي في خطتك تلقائياً.'));
      }
      var emp = h('select', { multiple: true, size: Math.min(8, pool.length) }, pool.map(function (e) { return h('option', { value: e.id }, name(e) + (e.team_role ? ' — ' + e.team_role : '')); }));
      var day = h('input', { type: 'date', value: c.today(), min: c.today() }), days = [], chips = h('div');
      var from = h('input', { type: 'time', value: '16:00' }), to = h('input', { type: 'time', value: '22:00' }), note = h('input', { type: 'text', maxlength: 100, placeholder: 'ملاحظة (اختياري)' });
      var msg = h('div', { class: 'form-msg', role: 'alert' }), addDay = h('button', { type: 'button', class: 'btn small' }, '+ إضافة اليوم'), go = h('button', { type: 'button', class: 'btn primary' }, 'حفظ أيام الخفر');
      function drawChips() { ui.mount(chips, days.length ? days.map(function (d0, i) { var x = h('button', { type: 'button', class: 'btn small ghost', 'aria-label': 'إزالة' }, '✕'); x.addEventListener('click', function () { days.splice(i, 1); drawChips(); }); return h('span', { class: 'duty-chip' }, dayName(d0) + ' ' + dmy(d0), x); }) : h('span', { class: 'muted small' }, 'لم تُضف أياماً بعد.')); }
      addDay.addEventListener('click', function () { var v = day.value; if (!v) return; if (v < c.today()) { msg.textContent = 'لا يمكن تحديد خفر في يوم مضى.'; return; } if (days.indexOf(v) < 0) days.push(v); days.sort(); drawChips(); });
      go.addEventListener('click', function () {
        msg.textContent = '';
        var ids = [].filter.call(emp.options, function (o) { return o.selected; }).map(function (o) { return o.value; });
        if (!ids.length) { msg.textContent = 'اختر موظفاً واحداً على الأقل.'; return; }
        if (!days.length && day.value) days.push(day.value);
        if (!days.length) { msg.textContent = 'أضف يوماً واحداً على الأقل.'; return; }
        if (!from.value || !to.value) { msg.textContent = 'حدّد وقت بداية الخفر ونهايته.'; return; }
        var jobs = []; ids.forEach(function (id) { days.forEach(function (d0) { jobs.push([id, d0]); }); });
        if (jobs.length > 120) { msg.textContent = 'كثير دفعة واحدة. قسّمها على دفعات (120 كحد أقصى).'; return; }
        ui.busy(go, true); var ok = 0, bad = [];
        jobs.reduce(function (pr, j) { return pr.then(function () { return api.call('duty_set', { p_emp: j[0], p_date: j[1], p_from: from.value, p_to: to.value, p_note: R.cleanText(note.value) }).then(function () { ok++; }, function (e) { bad.push(name(c.empById(j[0])) + ' ' + dmy(j[1]) + ': ' + c.errMsg(e)); }); }); }, Promise.resolve())
          .then(function () { ui.toast('حُفظ ' + ok + ' خفر' + (bad.length ? '، وتعذّر ' + bad.length : '') + '.', bad.length ? 'err' : 'ok'); if (bad.length) ui.toast(bad.slice(0, 3).join(' · '), 'err'); return c.loadData(); })
          .then(function () { c.renderShell('plans'); });
      });
      var up = ((S.data && S.data.duties) || []).filter(function (x) { return x && x.date >= c.today() && pool.some(function (e) { return e.id === x.employee_id; }); }).sort(function (a, b) { return (a.date + a.from).localeCompare(b.date + b.from); });
      var list = up.length ? table(['اليوم', 'الموظف', 'الوقت', 'ملاحظة', ''], up.slice(0, 80).map(function (x) {
        var del = h('button', { type: 'button', class: 'btn small ghost' }, 'حذف');
        del.addEventListener('click', function () { ui.busy(del, true); api.call('duty_del', { p_id: x.id }).then(function () { ui.toast('حُذف الخفر.', 'ok'); return c.loadData(); }).then(function () { c.renderShell('plans'); }, function (e) { ui.busy(del, false); ui.toast(c.errMsg(e), 'err'); }); });
        return h('tr', null, h('td', null, dayName(x.date) + ' ' + dmy(x.date)), h('td', null, h('span', { class: 'duty-chip' }, name(c.empById(x.employee_id)))), h('td', null, (x.from || '') + '–' + (x.to || '')), h('td', null, x.note || ''), h('td', null, del));
      })) : h('p', { class: 'muted' }, 'لا أيام خفر قادمة.');
      drawChips();
      return h('div', { class: 'card section' }, h('h3', null, 'أيام الخفر'),
        h('div', { class: 'form-grid' }, ui.field('الموظفون (اضغط مطولاً أو Ctrl لاختيار أكثر من واحد)', emp, { wide: true }), ui.field('اليوم', h('div', null, day, ' ', addDay)), ui.field('الأيام المختارة', chips),
          ui.field('من الساعة', from), ui.field('إلى الساعة', to), ui.field('ملاحظة', note, { wide: true }), h('div', { class: 'wide' }, msg, go)),
        h('p', { class: 'muted small' }, 'يظهر الخفر بلون بنفسجي في خطة ذلك اليوم تلقائياً، ويُسمح لصاحبه بتسجيل الحضور في العطلة وبوقت الخفر.'),
        h('h4', null, 'الخفر القادم'), list);
    }
    function viewPlanDesigns() {
      var r = c.role(), staff = c.isStaff(), me = S.profile.employee_id;
      if (!staff && r !== 'leader' && r !== 'manager') return h('p', { class: 'muted empty' }, 'الخطط لقادة الفرق والموارد البشرية.');
      var list = designs().filter(function (p) { return staff || p.leader_id === me || r === 'manager'; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      var box = h('div');
      var canEdit = function (p) { return staff || p.leader_id === me; };
      var newBtn = (staff || r === 'leader') ? h('button', { type: 'button', class: 'btn primary' }, 'تصميم خطة جديدة') : null;
      if (newBtn) newBtn.addEventListener('click', function () { ui.mount(box, planDesigner(null)); });
      var leaderIds = r === 'leader' ? [me] : act().filter(function (e) { return e.is_leader; }).map(function (e) { return e.id; });
      return h('div', null, h('div', { class: 'actions section' }, newBtn, staff ? h('a', { class: 'btn', href: 'https://mousl111.netlify.app/plan.html', target: '_blank', rel: 'noopener' }, 'صفحة الخطط الحالية') : null),
        box, leaderIds.length ? teamsSheetView(leaderIds) : null, dutyEditor(),
        h('h2', null, 'الخطط المصممة'),
        list.length ? table(['التاريخ', 'الفريق', 'العنوان', 'الفرق', ''], list.slice(0, 40).map(function (p) {
          var b = h('button', { type: 'button', class: 'btn small' }, canEdit(p) ? 'فتح وتعديل' : 'عرض');
          b.addEventListener('click', function () { ui.mount(box, canEdit(p) ? planDesigner(p) : (function () { var cv = planCanvas(p); cv.className = 'plan-canvas'; return cv; })()); window.scrollTo(0, 0); });
          return h('tr', null, h('td', null, ui.fmtDateAr(p.date)), h('td', null, name(c.empById(p.leader_id))), h('td', null, p.design.title || ''), h('td', null, String((p.rows || []).length)), h('td', null, b));
        })) : h('p', { class: 'muted' }, 'لا خطط مصممة بعد.'),
        h('p', { class: 'muted small' }, 'كل قائد فريق يصمم خطة فريقه بنفسه: يختار اللون والعنوان، ويقرر هل يظهر المروّج والمنطقة والعرض والسعر. تراها الموارد البشرية والمسؤول المباشر.'));
    }

    // ===================== 22) المناسبات: عيد الميلاد وذكرى التعيين =====================
    function md(d) { return String(d || '').slice(5, 10); }
    function occasions(days) {
      var out = [], t = c.today();
      for (var i = 0; i <= days; i++) {
        var d = addDays(t, i), k = md(d), y = +d.slice(0, 4);
        act().forEach(function (e) {
          if (e.birth_date && md(e.birth_date) === k) out.push({ e: e, kind: 'bday', date: d, n: y - +String(e.birth_date).slice(0, 4) });
          if (e.start_date && md(e.start_date) === k && e.start_date < addDays(d, -300)) out.push({ e: e, kind: 'anniv', date: d, n: y - +String(e.start_date).slice(0, 4) });
        });
      }
      return out;
    }
    var TPL_DEF = { bday: 'كل عام وأنت بخير يا {name} 🎉 بمناسبة عيد ميلادك نتمنى لك سنة مليئة بالصحة والنجاح. — الموارد البشرية', anniv: 'مبارك يا {name} 🌟 أتممت اليوم {n} سنة معنا في القسم. شكراً لجهودك، ونتطلع لسنوات أكثر من النجاح. — الموارد البشرية' };
    function tpl(k) { return localStorage.getItem('hr311_tpl_' + k) || TPL_DEF[k]; }
    function greetText(o) { return tpl(o.kind).replace(/{name}/g, name(o.e).split(' ')[0]).replace(/{n}/g, String(o.n)); }
    // التهنئة كإعلان لكل الموظفين: عبارات جميلة متنوعة تُختار تلقائياً ويعدّلها الموارد البشرية قبل النشر، وتُنشر تعميماً يصل للجميع بإشعار
    var GREET = {
      bday: ['🎂 كل عام وزميلنا {full} بألف خير. نهنئه بعيد ميلاده، ونتمنى له عاماً مليئاً بالصحة والسعادة والنجاح.',
        '🎉 يوم ميلاد سعيد لزميلنا العزيز {full}. دامت أيامك فرحاً، وعسى عامك الجديد يحمل لك كل ما تتمنى.',
        '🎈 تتقدم أسرة قسم بي أونلاين بأحرّ التهاني لزميلنا {full} بمناسبة عيد ميلاده، متمنين له دوام التوفيق.',
        '🌷 في يوم ميلادك يا {name} نقول: سنة حلوة، وعمر مديد بالخير والعافية، ونجاح يكبر معك كل يوم.',
        '✨ عيد ميلاد سعيد يا {name}. وجودك بيننا إضافة جميلة، وكل عام وأنت أقرب إلى أحلامك.'],
      anniv: ['🌟 أتم زميلنا {full} اليوم {n} سنة من العطاء معنا. شكراً لجهودك وإخلاصك، ونتطلع لسنوات أكثر من النجاح.',
        '🏅 {n} سنة من التميز! نبارك لزميلنا {full} ذكرى انضمامه إلى القسم، ونقدّر كل ما قدمه للفريق.',
        '👏 تهنئة خاصة لزميلنا {full} بإكماله {n} سنة في العمل. أنت قدوة في الالتزام، وفخر للقسم.',
        '💫 مع إتمام {name} {n} سنة معنا، نقول له: شكراً على كل يوم عمل وكل إنجاز، وإلى الأمام دائماً.']
    };
    var CONDOLE = ['إنا لله وإنا إليه راجعون. تتقدم أسرة قسم بي أونلاين بأحرّ التعازي وأصدق المواساة إلى زميلنا {full} بوفاة {rel}، سائلين الله أن يتغمده بواسع رحمته، وأن يلهم أهله الصبر والسلوان.',
      'بقلوب مؤمنة بقضاء الله وقدره، ننعى إليكم وفاة {reln} زميلنا {full}. نسأل الله له الرحمة والمغفرة، ولذويه الصبر وحسن العزاء.',
      'عظّم الله أجركم وأحسن عزاءكم. نعزي زميلنا {full} بوفاة {rel}، رحمه الله وأسكنه فسيح جناته.'];
    var CONDOLE_SELF = 'إنا لله وإنا إليه راجعون. تنعى أسرة قسم بي أونلاين زميلها الفقيد {full}، سائلين الله أن يتغمده بواسع رحمته، وأن يلهم أهله وذويه الصبر والسلوان.';
    // الدرجة الأولى فقط
    var REL = [['self', 'الموظف نفسه', ''], ['father', 'والده', 'والد'], ['mother', 'والدته', 'والدة'], ['husband', 'زوجها', 'زوج'], ['wife', 'زوجته', 'زوجة'], ['son', 'ابنه', 'ابن'], ['daughter', 'ابنته', 'ابنة'], ['brother', 'أخيه', 'أخ'], ['sister', 'أخته', 'أخت']];
    function annText(o, i) { var list = GREET[o.kind]; return list[(i == null ? Math.floor(Math.random() * list.length) : i) % list.length].replace(/{full}/g, name(o.e)).replace(/{name}/g, name(o.e).split(' ')[0]).replace(/{n}/g, String(o.n)); }
    function annEditor(holder, title, text, onDone, extra) {
      var body = h('textarea', { rows: 4, maxlength: 1500, spellcheck: 'true', lang: 'ar' }, text), msg = h('div', { class: 'form-msg', role: 'alert' }), go = h('button', { type: 'button', class: 'btn primary' }, 'نشر الإعلان لكل الموظفين'), cancel = h('button', { type: 'button', class: 'btn ghost' }, 'إلغاء');
      cancel.addEventListener('click', function () { ui.clear(holder); });
      go.addEventListener('click', function () {
        var b = String(body.value || '').trim(); if (b.length < 10) { msg.textContent = 'اكتب نص الإعلان.'; return; }
        ui.busy(go, true);
        api.x('circular_post', { p_title: title, p_body: b }).then(function () { ui.clear(holder); ui.toast('نُشر الإعلان لكل الموظفين.', 'ok'); if (onDone) onDone(); }, function (e) { ui.busy(go, false); msg.textContent = c.errMsg(e); });
      });
      ui.mount(holder, h('div', { class: 'card section ann-edit' }, h('strong', null, title), extra || null, ui.field('نص الإعلان (عدّله كما تحب)', body, { wide: true }), msg, h('div', { class: 'actions' }, go, cancel)));
      return body;
    }
    function announceBtn(o, holder) {
      var key = 'hr319_ann_done_' + o.date + '_' + o.kind + '_' + o.e.id, done = localStorage.getItem(key), b = h('button', { type: 'button', class: 'btn small primary' }, done ? 'أُعلن ✓' : 'إعلان للجميع');
      if (done) b.disabled = true;
      b.addEventListener('click', function () {
        var i = Math.floor(Math.random() * GREET[o.kind].length), body;
        var other = h('button', { type: 'button', class: 'btn small' }, 'عبارة أخرى'); other.addEventListener('click', function () { i++; body.value = annText(o, i); });
        body = annEditor(holder, o.kind === 'bday' ? '🎂 تهنئة بعيد ميلاد' : '🌟 تهنئة بسنة خدمة', annText(o, i), function () { localStorage.setItem(key, '1'); b.textContent = 'أُعلن ✓'; b.disabled = true; }, h('div', { class: 'actions' }, other));
        holder.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      return b;
    }
    // إعلان التثبيت على الملاك: عبارات تهنئة جاهزة تُعدَّل، ويُنشر لكل الموظفين بضغطة
    var CONFIRM = ['🎉 تهنئة: يسرّ الموارد البشرية أن تعلن تثبيت {zm} {full} على الملاك الدائم للقسم. مبارك هذا الإنجاز، ونتمنى {lh} مسيرة مليئة بالنجاح.',
      '🎉 مبارك التثبيت! {zm} {full} {asbh} من كادر القسم الدائم، تقديراً {ljhd} والتزامه. نتمنى {lh} دوام التوفيق.',
      '🎉 تهانينا لـ{zm} {full} بمناسبة تثبيته على الملاك. خطوة مستحقة، وإلى مزيد من التميز معاً.'];
    function confirmText(e, i) {
      var f = e.gender === 'أنثى', t = CONFIRM[i % CONFIRM.length];
      if (f) t = t.replace('بمناسبة تثبيته', 'بمناسبة تثبيتها').replace('والتزامه', 'والتزامها');
      return t.replace(/{zm}/g, f ? 'زميلتنا' : 'زميلنا').replace(/{full}/g, name(e)).replace(/{lh}/g, f ? 'لها' : 'له').replace(/{asbh}/g, f ? 'أصبحت' : 'أصبح').replace(/{ljhd}/g, f ? 'لجهودها' : 'لجهوده');
    }
    // إعلان ترحيب بموظف جديد
    var WELCOME = ['🌷 أهلاً وسهلاً: يسرّ أسرة قسم بي أونلاين أن ترحّب بـ{zmj} {full}{job}{team}. نتمنى {lh} بداية موفقة وعملاً مليئاً بالنجاح.',
      '🌷 نرحّب بانضمام {zmj} {full} إلى فريقنا{job}{team}. أهلاً بك بيننا، وكلنا ثقة أنك ستكون إضافة مميزة.',
      '🌷 مرحباً بـ{zmj} {full}! {jdd} إلينا{team}. نتمنى {lh} التوفيق، ولا تتردد بطلب أي مساعدة من زملائك.'];
    function welcomeText(e, i) {
      var f = e.gender === 'أنثى', lead = c.empById(e.team_leader_id), t = WELCOME[i % WELCOME.length];
      if (f) t = t.replace('أهلاً بك بيننا، وكلنا ثقة أنك ستكون', 'أهلاً بكِ بيننا، وكلنا ثقة أنكِ ستكونين').replace('ولا تتردد', 'ولا تترددي');
      return t.replace(/{zmj}/g, f ? 'الزميلة الجديدة' : 'الزميل الجديد').replace(/{full}/g, name(e)).replace(/{lh}/g, f ? 'لها' : 'له').replace(/{jdd}/g, f ? 'انضمت' : 'انضم')
        .replace(/{job}/g, e.job_title ? ' (' + R.cleanText(e.job_title) + ')' : '').replace(/{team}/g, lead && lead.id !== e.id ? ' في فريق ' + name(lead).split(' ')[0] : '');
    }
    function announceWelcome(e, holder) {
      var i = Math.floor(Math.random() * WELCOME.length), body, other = h('button', { type: 'button', class: 'btn small' }, 'عبارة أخرى');
      other.addEventListener('click', function () { i++; body.value = welcomeText(e, i); });
      body = annEditor(holder, '🌷 أهلاً بزميل جديد', welcomeText(e, i), null, h('div', { class: 'actions' }, other));
      if (holder.scrollIntoView) holder.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    function announceConfirm(e, holder) {
      var i = Math.floor(Math.random() * CONFIRM.length), body, other = h('button', { type: 'button', class: 'btn small' }, 'عبارة أخرى');
      other.addEventListener('click', function () { i++; body.value = confirmText(e, i); });
      body = annEditor(holder, '🎉 تهنئة بالتثبيت', confirmText(e, i), function () { c.renderShell('employees'); }, h('div', { class: 'actions' }, other));
      if (holder.scrollIntoView) holder.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    function mapLink(v) {
      v = String(v || '').trim(); if (!v) return '';
      var m = v.match(/(-?\d{1,2}\.\d{3,})\s*[, ]\s*(-?\d{1,3}\.\d{3,})/);
      return m ? 'https://maps.google.com/?q=' + m[1] + ',' + m[2] : '';
    }
    function condolenceForm(holder) {
      var list = act().sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); });
      var emp = h('select', null, list.map(function (e) { return h('option', { value: e.id }, name(e)); })), rel = ui.select(REL.map(function (r) { return { value: r[0], label: r[1] }; }), 'father');
      var place = h('input', { type: 'text', maxlength: 160, placeholder: 'مثل: جامع الحدباء — حي الزهراء' }), coords = h('input', { type: 'text', maxlength: 200, dir: 'ltr', placeholder: '36.3548, 43.1008' }),
        when = h('input', { type: 'text', maxlength: 120, placeholder: 'مثل: ثلاثة أيام من الأحد بعد صلاة العصر' }), tplI = 0;
      var out = h('div');
      function text() {
        var e = c.empById(emp.value), r = REL.filter(function (x) { return x[0] === rel.value; })[0];
        var fem = e && e.gender === 'أنثى';
        var t = (rel.value === 'self' ? CONDOLE_SELF : CONDOLE[tplI % CONDOLE.length]);
        if (fem) t = t.replace(/زميلنا/g, 'زميلتنا').replace(/زميلها الفقيد/g, 'زميلتها الفقيدة').replace(/يتغمده/g, rel.value === 'self' ? 'يتغمدها' : 'يتغمده');
        t = t.replace(/{full}/g, e ? name(e) : '').replace(/{rel}/g, r ? (fem && /ه$/.test(r[1]) ? r[1].slice(0, -1) + 'ها' : r[1]) : '').replace(/{reln}/g, r ? r[2] : '');
        if (R.cleanText(place.value)) t += '\nمجلس العزاء: ' + R.cleanText(place.value) + (R.cleanText(when.value) ? '، ' + R.cleanText(when.value) : '') + '.';
        else if (R.cleanText(when.value)) t += '\nموعد العزاء: ' + R.cleanText(when.value) + '.';
        var ml = mapLink(coords.value); if (ml) t += '\n📍 الموقع على الخريطة: ' + ml;
        return t;
      }
      var other = h('button', { type: 'button', class: 'btn small' }, 'عبارة أخرى'), make = h('button', { type: 'button', class: 'btn primary' }, 'تجهيز الإعلان');
      var coordMsg = h('span', { class: 'muted small' });
      coords.addEventListener('input', function () { coordMsg.textContent = coords.value && !mapLink(coords.value) ? 'اكتب الإحداثيات بالأرقام مثل 36.3548, 43.1008' : ''; });
      function build() { annEditor(out, '🕊️ تعزية', text(), function () { ui.clear(holder); }); }
      other.addEventListener('click', function () { tplI++; build(); }); make.addEventListener('click', build);
      ui.mount(holder, h('div', { class: 'card section ann-condolence' }, h('h3', null, 'إعلان تعزية'),
        h('div', { class: 'form-grid' }, ui.field('الموظف', emp), ui.field('المتوفى (الدرجة الأولى فقط)', rel), ui.field('موقع مجلس العزاء (اختياري)', place, { wide: true }), ui.field('الإحداثيات على الخريطة (اختياري)', h('div', null, coords, coordMsg)), ui.field('الموعد (اختياري)', when)),
        h('div', { class: 'actions' }, make, other), out,
        h('p', { class: 'muted small' }, 'التعزية تصدرها الموارد البشرية يدوياً فقط، ولوفاة الموظف أو أحد أقاربه من الدرجة الأولى. تظهر لكل الموظفين بتصميم هادئ.')));
    }
    function viewOccasions() {
      var list = occasions(7), t = c.today(), annBox = h('div'), condBox = h('div'), condBtn = h('button', { type: 'button', class: 'btn' }, '🕊️ إعلان تعزية');
      condBtn.addEventListener('click', function () { condolenceForm(condBox); });
      var tb = h('textarea', { rows: 2, maxlength: 400 }, tpl('bday')), ta = h('textarea', { rows: 2, maxlength: 400 }, tpl('anniv'));
      var save = h('button', { type: 'button', class: 'btn small' }, 'حفظ النصوص');
      save.addEventListener('click', function () { localStorage.setItem('hr311_tpl_bday', R.cleanText(tb.value) || TPL_DEF.bday); localStorage.setItem('hr311_tpl_anniv', R.cleanText(ta.value) || TPL_DEF.anniv); c.renderShell('occasions'); });
      return h('div', null,
        h('div', { class: 'stats' }, c.stat('أعياد ميلاد خلال أسبوع', list.filter(function (o) { return o.kind === 'bday'; }).length), c.stat('ذكرى تعيين خلال أسبوع', list.filter(function (o) { return o.kind === 'anniv'; }).length)),
        list.length ? table(['اليوم', 'الموظف', 'المناسبة', ''], list.map(function (o) {
          var link = c.waLink(o.e.phone, greetText(o));
          return h('tr', null, h('td', null, o.date === t ? h('strong', null, 'اليوم') : ui.fmtDateAr(o.date)), h('td', null, name(o.e)), h('td', null, o.kind === 'bday' ? '🎂 عيد ميلاد' : '🌟 ' + o.n + ' سنة في العمل'),
            h('td', null, link ? h('a', { class: 'btn small', href: link, target: '_blank', rel: 'noopener' }, 'تهنئة واتساب') : h('span', { class: 'muted small' }, 'لا يوجد رقم'), ' ', o.date === t ? announceBtn(o, annBox) : null));
        })) : h('p', { class: 'muted' }, 'لا مناسبات خلال الأسبوع القادم.'),
        annBox, h('div', { class: 'actions section' }, condBtn), condBox,
        h('details', { class: 'card section' }, h('summary', null, 'نص التهنئة'), ui.field('عيد الميلاد ({name} = الاسم)', tb, { wide: true }), ui.field('ذكرى التعيين ({n} = عدد السنوات)', ta, { wide: true }), save),
        h('p', { class: 'muted small' }, 'التهنئة لا تُرسل وحدها: «إعلان للجميع» يظهر يوم المناسبة وينشرها تعميماً يصل لكل الموظفين بإشعار بعد تأكيدك، و«تهنئة واتساب» يفتح الرسالة جاهزة وترسلها أنت. ويرى الموظف تهنئة في البرنامج يوم مناسبته. ذكرى التعيين من تاريخ المباشرة، لمن أكمل سنة فأكثر.'));
    }
    function myGreeting() {
      var me = c.empById(S.profile && S.profile.employee_id); if (!me) return null;
      var t = c.today(), k = md(t), y = +t.slice(0, 4), msgs = [];
      if (me.birth_date && md(me.birth_date) === k) msgs.push('🎂 كل عام وأنت بخير! الموارد البشرية تتمنى لك عيد ميلاد سعيداً.');
      if (me.start_date && md(me.start_date) === k && me.start_date < addDays(t, -300)) msgs.push('🌟 مبارك! أتممت اليوم ' + (y - +me.start_date.slice(0, 4)) + ' سنة معنا. شكراً لجهودك.');
      return msgs.length ? h('div', { class: 'card section eom' }, msgs.map(function (m) { return h('p', null, m); })) : null;
    }

    // ===================== 23) (أُزيلت المحادثات في 3.21.0 بطلب علي) =====================
    function needsDb(box, what) { ui.mount(box, h('div', { class: 'card' }, h('p', null, what + ' يعمل بعد أن يوافق علي على تعديل القاعدة الخاص به (حفظ الرسائل والطلبات على الخادم).'))); }

    // ===================== 24) طلبات الشراء (للموارد البشرية فقط) =====================
    // تُحفظ في جدول المستندات الموجود (category = 'طلب شراء') فلا تحتاج تعديلاً على القاعدة.
    var PSTAT = ['معلّق', 'موافق', 'تم الشراء', 'مرفوض'];
    function purchases() { return docs().filter(function (d) { return d.category === 'طلب شراء' && d.purchase; }).sort(function (a, b) { return String(b.doc_date || '').localeCompare(String(a.doc_date || '')); }); }
    function viewPurchases() {
      if (!c.isStaff()) return h('p', { class: 'muted empty' }, 'طلبات الشراء للموارد البشرية فقط.');
      var item = h('input', { type: 'text', maxlength: 200, placeholder: 'مثل: كابل شبكة 50 متر' }), qty = h('input', { type: 'number', min: 1, max: 9999, value: 1 }),
        cost = h('input', { type: 'text', inputmode: 'numeric', maxlength: 10, placeholder: 'التكلفة التقديرية (د.ع)' }), reason = h('input', { type: 'text', maxlength: 300, placeholder: 'السبب أو الجهة المستفيدة' }),
        msg = h('div', { class: 'form-msg', role: 'alert' }), send = h('button', { type: 'button', class: 'btn primary' }, 'تسجيل الطلب');
      send.addEventListener('click', function () {
        var it = R.cleanText(item.value); if (!it) { msg.textContent = 'اكتب المادة المطلوبة.'; return; }
        var cst = String(cost.value).replace(/[^\d]/g, '');
        ui.busy(send, true);
        api.op('documents', 'insert', { id: c.uuid(), category: 'طلب شراء', title: 'طلب شراء: ' + it, doc_date: c.today(), employee_id: null,
          purchase: { item: it, qty: Number(qty.value) || 1, cost: cst ? Number(cst) : null, reason: R.cleanText(reason.value), status: 'معلّق', by: S.profile.full_name, at: new Date().toISOString() } })
          .then(function () { ui.toast('سُجّل طلب الشراء.', 'ok'); return c.loadData(); }).then(function () { c.renderShell('purchases'); }, function (e) { ui.busy(send, false); msg.textContent = c.errMsg(e); });
      });
      var list = purchases(), head = ['التاريخ', 'المادة', 'الكمية', 'التكلفة', 'السبب', 'سجّله', 'الحالة'];
      var total = list.filter(function (d) { return d.purchase.status !== 'مرفوض'; }).reduce(function (a, d) { return a + (Number(d.purchase.cost) || 0) * (d.purchase.status === 'تم الشراء' ? 1 : 0); }, 0);
      return h('div', null, h('div', { class: 'stats' }, c.stat('طلبات معلّقة', list.filter(function (d) { return d.purchase.status === 'معلّق'; }).length), c.stat('تم شراؤها', list.filter(function (d) { return d.purchase.status === 'تم الشراء'; }).length), c.stat('مجموع ما اشتُري (د.ع)', total.toLocaleString('ar-IQ'))),
        h('div', { class: 'card form-grid' }, ui.field('المادة', item), ui.field('الكمية', qty), ui.field('التكلفة التقديرية', cost), ui.field('السبب', reason), h('div', { class: 'wide' }, msg, send)),
        list.length ? table(head, list.map(function (d) {
          var p = d.purchase, sel = ui.select(PSTAT, p.status);
          sel.addEventListener('change', function () {
            sel.disabled = true;
            api.op('documents', 'update', { purchase: Object.assign({}, p, { status: sel.value, decided_by: S.profile.full_name, decided_at: new Date().toISOString() }) }, d.id)
              .then(function () { ui.toast('الحالة: ' + sel.value, 'ok'); return c.loadData(); }).then(function () { c.renderShell('purchases'); }, function (e) { sel.disabled = false; sel.value = p.status; ui.toast(c.errMsg(e), 'err'); });
          });
          return h('tr', null, h('td', null, ui.fmtDateAr(d.doc_date)), h('td', null, p.item), h('td', null, String(p.qty || 1)), h('td', null, p.cost ? Number(p.cost).toLocaleString('ar-IQ') + ' د.ع' : ''), h('td', null, p.reason || ''), h('td', null, p.by || ''), h('td', null, sel));
        }), 'report') : h('p', { class: 'muted' }, 'لا طلبات شراء بعد.'),
        h('p', { class: 'muted small' }, 'طلبات الشراء تسجّلها وتتابعها الموارد البشرية فقط، ولا تظهر لبقية الموظفين.'));
    }

    // ===================== 25) التعاميم مع إشعار القراءة =====================
    function fmtAt(x) { return x ? new Date(x).toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad', dateStyle: 'short', timeStyle: 'short' }) : ''; }
    // الإعجابات على الإعلانات (لتشجيع الموظف)، و«رحمه الله» على التعزية، وتعديل الإعلان بعد نشره للموارد البشرية
    function annExtras(box, list) {
      var ids = (list || []).slice(0, 80).map(function (x) { return x.id; }); if (!ids.length) return;
      api.ann('likes', { p_ids: ids }).then(function (rows) {
        var by = {}; (rows || []).forEach(function (r) { by[r.id] = r; });
        [].forEach.call(box.querySelectorAll('.circ[data-cid]'), function (card) {
          var id = card.getAttribute('data-cid'), kind = card.getAttribute('data-kind'), r = by[id] || { n: 0, mine: false, names: [] };
          if (kind === 'pay') return;
          var lbl = kind === 'cond' ? '🤲 رحمه الله' : '👍 إعجاب', b = h('button', { type: 'button', class: 'btn small like-btn' + (r.mine ? ' on' : ''), 'aria-pressed': r.mine ? 'true' : 'false' });
          function paint(x) { b.textContent = lbl + (x.n ? ' ' + x.n : ''); b.classList.toggle('on', !!x.mine); b.setAttribute('aria-pressed', x.mine ? 'true' : 'false'); b.title = (x.names && x.names.length ? x.names.join('، ') : ''); }
          paint(r);
          b.addEventListener('click', function () { b.disabled = true; api.ann('like', { p_id: id }).then(function (x) { b.disabled = false; r.n = x.n; r.mine = x.mine; paint(r); if (x.mine && HR.sound) HR.sound.play('note'); }, function (e) { b.disabled = false; ui.toast(c.errMsg(e), 'err'); }); });
          var row = h('div', { class: 'actions like-row' }, b, r.names && r.names.length ? h('span', { class: 'muted small' }, r.names.slice(0, 5).join('، ') + (r.n > 5 ? ' و' + (r.n - 5) + ' غيرهم' : '')) : null);
          if (c.isStaff()) {
            var ed = h('button', { type: 'button', class: 'btn small ghost' }, 'تعديل');
            ed.addEventListener('click', function () {
              var orig = (list.filter(function (q) { return q.id === id; })[0] || {}), t = h('input', { type: 'text', maxlength: 150, value: orig.title || '' }), bd = h('textarea', { rows: 5, maxlength: 4000 }, orig.body || ''), sv = h('button', { type: 'button', class: 'btn small primary' }, 'حفظ التعديل'), m = h('div', { class: 'form-msg' });
              sv.addEventListener('click', function () { ui.busy(sv, true); api.ann('edit', { p_id: id, p_title: R.cleanText(t.value), p_body: String(bd.value || '').trim() }).then(function () { ui.toast('عُدّل الإعلان.', 'ok'); c.renderShell('circulars'); }, function (e) { ui.busy(sv, false); m.textContent = c.errMsg(e); }); });
              ui.mount(edBox, h('div', { class: 'form-grid' }, ui.field('العنوان', t, { wide: true }), ui.field('النص', bd, { wide: true }), h('div', { class: 'wide' }, m, sv)));
            });
            row.appendChild(ed);
          }
          var edBox = h('div'); card.appendChild(row); card.appendChild(edBox);
        });
      }, function () {});
    }
    function viewCirculars() {
      var box = h('div', null, h('p', { class: 'muted' }, 'جارٍ التحميل...')), form = null;
      if (c.isStaff()) {
        var title = h('input', { type: 'text', maxlength: 150, placeholder: 'عنوان التعميم' }), body = h('textarea', { rows: 4, maxlength: 4000, placeholder: 'نص التعميم' }),
          msg = h('div', { class: 'form-msg', role: 'alert' }), post = h('button', { type: 'button', class: 'btn primary' }, 'نشر التعميم لكل الموظفين');
        // تعميم الرواتب: موعد الصرف والشهر والملاحظات (استقطاعات أو تغييرات) بنص جاهز يُعدَّل قبل النشر.
        var kind = ui.select([{ value: 'عام', label: 'تعميم عام' }, { value: 'رواتب', label: 'تعميم الرواتب' }], 'عام'),
          pMonth = h('input', { type: 'month', value: c.today().slice(0, 7) }), pDate = h('input', { type: 'date' }),
          pNote = h('input', { type: 'text', maxlength: 300, placeholder: 'استقطاعات أو تغييرات أو مكان الاستلام (اختياري)' }),
          payBox = h('div', { class: 'wide form-grid', hidden: true }, ui.field('رواتب شهر', pMonth), ui.field('موعد الصرف', pDate), ui.field('ملاحظة', pNote, { wide: true }));
        function payFill() {
          if (kind.value !== 'رواتب') return;
          var MN = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'], mm = /^\d{4}-\d{2}$/.test(pMonth.value) ? 'شهر ' + MN[+pMonth.value.slice(5) - 1] + ' ' + pMonth.value.slice(0, 4) : '';
          title.value = 'الرواتب: صرف رواتب ' + (mm || 'الشهر');
          body.value = 'تعلن الموارد البشرية أن صرف رواتب ' + (mm || 'الشهر') + (pDate.value ? ' سيكون يوم ' + ui.fmtDateAr(pDate.value) : ' سيُعلن موعده لاحقاً') + '.' + (R.cleanText(pNote.value) ? '\n' + R.cleanText(pNote.value) : '') + '\nلأي استفسار عن الراتب راجع الموارد البشرية أو مسؤول الحسابات.';
        }
        kind.addEventListener('change', function () { payBox.hidden = kind.value !== 'رواتب'; if (kind.value === 'رواتب') payFill(); });
        [pMonth, pDate, pNote].forEach(function (x) { x.addEventListener('input', payFill); x.addEventListener('change', payFill); });
        post.addEventListener('click', function () {
          var t = R.cleanText(title.value), b = String(body.value || '').trim();
          if (kind.value === 'رواتب' && t.indexOf('الرواتب:') !== 0) t = 'الرواتب: ' + t;
          if (!t || !b) { msg.textContent = 'اكتب عنوان التعميم ونصه.'; return; }
          ui.busy(post, true);
          api.x('circular_post', { p_title: t, p_body: b }).then(function () { ui.toast('نُشر التعميم.', 'ok'); c.renderShell('circulars'); }, function (e) { ui.busy(post, false); msg.textContent = c.errMsg(e); });
        });
        form = h('div', { class: 'card form-grid' }, ui.field('نوع التعميم', kind), payBox, ui.field('العنوان', title, { wide: true }), ui.field('النص', body, { wide: true }), h('div', { class: 'wide' }, msg, post));
      }
      api.x('circular_list', {}).then(function (list) {
        list = list || [];
        var unread = list.filter(function (x) { return !x.read; }).length;
        ui.mount(box, [!c.isStaff() && unread ? h('p', { class: 'badge-line' }, 'لديك ' + unread + ' تعميم غير مقروء.') : null,
          list.length ? h('div', { class: 'cards' }, list.map(function (x) {
            var cond = /^🕊️|^تعزية/.test(x.title || ''), greet = /^🎂|^🌟|^🎉|^🌷|^تهنئة/.test(x.title || '');
            var card = h('div', { 'data-cid': x.id, 'data-kind': cond ? 'cond' : /^الرواتب:/.test(x.title || '') ? 'pay' : 'ann', class: 'card circ' + (x.read ? '' : ' unread') + (/^الرواتب:/.test(x.title || '') ? ' circ-pay' : '') + (cond ? ' ann-condolence' : '') + (greet ? ' ann-greet' : '') }), foot = h('div', { class: 'row-between small' });
            // الإعلان يحمل رابط خريطة بصيغة ثابتة نبنيها نحن فقط (maps.google.com/?q=رقم,رقم)
            var bodyTxt = String(x.body || ''), mm = bodyTxt.match(/📍 الموقع على الخريطة: (https:\/\/maps\.google\.com\/\?q=-?\d{1,2}\.\d+,-?\d{1,3}\.\d+)\s*$/);
            if (mm) bodyTxt = bodyTxt.replace(mm[0], '').trim();
            var mapBtn = mm ? h('a', { class: 'btn small', href: mm[1], target: '_blank', rel: 'noopener' }, '📍 موقع مجلس العزاء على الخريطة') : null;
            x = Object.assign({}, x, { body: bodyTxt });
            if (c.isStaff()) {
              var who = h('button', { type: 'button', class: 'btn small' }, 'من قرأه (' + (x.reads || 0) + ')'), out = h('div');
              who.addEventListener('click', function () {
                api.x('circular_readers', { p_id: x.id }).then(function (rs) {
                  var got = {}; (rs || []).forEach(function (r) { if (r.employee_id) got[r.employee_id] = r.at; });
                  var notYet = act().filter(function (e) { return !got[e.id]; });
                  ui.mount(out, [h('p', { class: 'small' }, 'قرأه ' + (rs || []).length + '، ولم يقرأه بعد ' + notYet.length + ':'), h('p', { class: 'small muted' }, notYet.map(name).join('، ') || '—')]);
                }, function (e) { ui.toast(c.errMsg(e), 'err'); });
              });
              ui.mount(foot, [h('span', { class: 'muted' }, (x.by || '') + ' · ' + ui.fmtDateAr(x.date)), who]);
              card.appendChild(h('div', null, h('h3', null, x.title), h('p', { class: 'pre' }, x.body), mapBtn, h('div', { class: 'actions' }, waBtn('*' + x.title + '*\n' + x.body + (mm ? '\n📍 ' + mm[1] : '') + '\n— الموارد البشرية')), foot, out));
            } else {
              var ok = h('button', { type: 'button', class: 'btn small' + (x.read ? '' : ' primary'), disabled: !!x.read }, x.read ? 'تم الاطلاع' : 'اطّلعت عليه');
              ok.addEventListener('click', function () {
                ui.busy(ok, true);
                api.x('circular_read', { p_id: x.id }).then(function () { ok.textContent = 'تم الاطلاع'; ok.disabled = true; ok.classList.remove('primary'); card.classList.remove('unread'); }, function (e) { ui.busy(ok, false); ui.toast(c.errMsg(e), 'err'); });
              });
              ui.mount(foot, [h('span', { class: 'muted' }, (x.by || 'الموارد البشرية') + ' · ' + ui.fmtDateAr(x.date)), ok]);
              card.appendChild(h('div', null, h('h3', null, x.title), h('p', { class: 'pre' }, x.body), mapBtn, h('div', { class: 'actions' }, waBtn('*' + x.title + '*\n' + x.body + (mm ? '\n📍 ' + mm[1] : ''))), foot));
            }
            return card;
          })) : h('p', { class: 'muted' }, 'لا تعاميم خلال آخر 6 أشهر.')]);
        annExtras(box, list);
      }, function () { needsDb(box, 'التعاميم'); });
      return h('div', null, form, box, h('p', { class: 'muted small' }, c.isStaff() ? 'كل موظف يضغط «اطّلعت عليه»، وتظهر لك أسماء من قرأ ومن لم يقرأ.' : 'اضغط «اطّلعت عليه» بعد قراءة التعميم ليصل إشعار القراءة للموارد البشرية.'));
    }

    // ===================== 26) تبديل الدوام بين موظفين =====================
    function viewSwaps() {
      var me = S.profile.employee_id, mine = c.empById(me), r = c.role(), box = h('div', null, h('p', { class: 'muted' }, 'جارٍ التحميل...')), form = null;
      if (mine && !c.isStaff()) {
        var mates = act().filter(function (e) { return e.id !== me && mine.team_leader_id && e.team_leader_id === mine.team_leader_id; }).sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); });
        var withSel = h('select', null, h('option', { value: '' }, 'اختر زميلاً من فريقك'), mates.map(function (e) { return h('option', { value: e.id }, name(e)); })),
          d1 = h('input', { type: 'date', min: c.today(), value: c.today() }), d2 = h('input', { type: 'date', min: c.today() }), note = h('input', { type: 'text', maxlength: 300, placeholder: 'السبب (اختياري)' }),
          msg = h('div', { class: 'form-msg', role: 'alert' }), send = h('button', { type: 'button', class: 'btn primary' }, 'إرسال الطلب لقائد الفريق');
        send.addEventListener('click', function () {
          if (!withSel.value) { msg.textContent = 'اختر الزميل.'; return; }
          if (!d1.value) { msg.textContent = 'حدّد اليوم.'; return; }
          ui.busy(send, true);
          api.x('swap_request', { p_with: withSel.value, p_date: d1.value, p_date2: d2.value || null, p_note: R.cleanText(note.value) })
            .then(function () { ui.toast('أُرسل الطلب لقائد الفريق.', 'ok'); c.renderShell('swaps'); }, function (e) { ui.busy(send, false); msg.textContent = c.errMsg(e); });
        });
        form = h('div', { class: 'card form-grid' }, ui.field('أبدّل مع', withSel), ui.field('يومي الذي يداومه زميلي', d1), ui.field('يوم زميلي الذي أداومه أنا (اختياري)', d2), ui.field('ملاحظة', note), h('div', { class: 'wide' }, msg, send),
          mates.length ? null : h('p', { class: 'muted small wide' }, 'لا يظهر زملاء فريقك؛ تأكد أن قائد الفريق مسجّل في معلوماتك.'));
      }
      api.x('swap_list', {}).then(function (list) {
        list = list || [];
        ui.mount(box, list.length ? table(['اليوم', 'الطالب', 'يبدّل مع', 'المقابل', 'ملاحظة', 'الحالة', ''], list.map(function (x) {
          var cell = h('td');
          if (x.status === 'معلّق' && (c.isStaff() || x.leader_id === me)) {
            [['موافقة', true, 'primary'], ['رفض', false, '']].forEach(function (b) {
              var btn = h('button', { type: 'button', class: 'btn small ' + b[2] }, b[0]);
              btn.addEventListener('click', function () { ui.busy(btn, true); api.x('swap_decide', { p_id: x.id, p_ok: b[1] }).then(function () { ui.toast(b[1] ? 'تمت الموافقة.' : 'رُفض الطلب.', 'ok'); c.renderShell('swaps'); }, function (e) { ui.busy(btn, false); ui.toast(c.errMsg(e), 'err'); }); });
              cell.appendChild(btn);
            });
          } else if (x.decided_by) cell.appendChild(h('span', { class: 'small muted' }, x.decided_by));
          return h('tr', null, h('td', null, ui.fmtDateAr(x.date)), h('td', null, name(c.empById(x.employee_id))), h('td', null, name(c.empById(x.with_id))), h('td', null, x.date2 ? ui.fmtDateAr(x.date2) : '—'), h('td', null, x.note || ''),
            h('td', null, h('span', { class: 'pill ' + (x.status === 'موافق' ? 'ok' : x.status === 'مرفوض' ? 'bad' : 'wait') }, x.status)), cell);
        }), 'report') : h('p', { class: 'muted' }, 'لا طلبات تبديل خلال آخر 60 يوماً.'));
      }, function () { needsDb(box, 'تبديل الدوام'); });
      return h('div', null, form, box, h('p', { class: 'muted small' }, 'التبديل مع زميل من نفس الفريق فقط، ويوافق عليه قائد الفريق' + (r === 'leader' ? ' (أنت)' : '') + '.'));
    }

    // ===================== 27) الشكاوى والمقترحات =====================
    function viewFeedback() {
      var box = h('div', null, h('p', { class: 'muted' }, 'جارٍ التحميل...')), form = null;
      if (!c.isStaff()) {
        var kind = ui.select(['مقترح', 'شكوى'], 'مقترح'), text = h('textarea', { rows: 4, maxlength: 2000, placeholder: 'اكتب شكواك أو مقترحك' }),
          anon = h('input', { type: 'checkbox' }), msg = h('div', { class: 'form-msg', role: 'alert' }), send = h('button', { type: 'button', class: 'btn primary' }, 'إرسال للموارد البشرية');
        send.addEventListener('click', function () {
          var t = String(text.value || '').trim(); if (!t) { msg.textContent = 'اكتب الشكوى أو المقترح.'; return; }
          ui.busy(send, true);
          api.x('feedback_submit', { p_kind: kind.value, p_text: t, p_anon: anon.checked })
            .then(function () { ui.toast(anon.checked ? 'أُرسل بدون اسم.' : 'أُرسل للموارد البشرية.', 'ok'); c.renderShell('feedback'); }, function (e) { ui.busy(send, false); msg.textContent = c.errMsg(e); });
        });
        form = h('div', { class: 'card form-grid' }, ui.field('النوع', kind), h('label', { class: 'field check' }, anon, h('span', null, 'إرسال بدون اسم')), ui.field('النص', text, { wide: true }), h('div', { class: 'wide' }, msg, send),
          h('p', { class: 'muted small wide' }, 'عند اختيار «بدون اسم» لا يُحفظ اسمك ولا رقمك مع الرسالة، ولا تستطيع الموارد البشرية معرفة من أرسلها، ولن تظهر في قائمتك هنا.'));
      }
      api.x('feedback_list', {}).then(function (list) {
        list = list || [];
        ui.mount(box, list.length ? h('div', { class: 'cards' }, list.map(function (x) {
          var card = h('div', { class: 'card' }, h('div', { class: 'row-between small' }, h('span', { class: 'pill ' + (x.kind === 'شكوى' ? 'wait' : 'ok') }, x.kind), h('span', { class: 'muted' }, (x.name || 'بدون اسم') + ' · ' + ui.fmtDateAr(x.date))),
            h('p', { class: 'pre' }, x.text), x.reply ? h('p', { class: 'small' }, h('strong', null, 'رد الموارد البشرية: '), x.reply) : null, h('div', { class: 'small muted' }, 'الحالة: ' + (x.status || 'جديد')));
          if (c.isStaff()) {
            var rep = h('input', { type: 'text', maxlength: 1000, placeholder: 'الرد أو الإجراء المتخذ', value: x.reply || '' }), st = ui.select(['جديد', 'قيد المعالجة', 'تمت المعالجة'], x.status || 'جديد'), save = h('button', { type: 'button', class: 'btn small' }, 'حفظ');
            save.addEventListener('click', function () { ui.busy(save, true); api.x('feedback_reply', { p_id: x.id, p_reply: R.cleanText(rep.value), p_status: st.value }).then(function () { ui.toast('حُفظ.', 'ok'); c.renderShell('feedback'); }, function (e) { ui.busy(save, false); ui.toast(c.errMsg(e), 'err'); }); });
            card.appendChild(h('div', { class: 'filters' }, rep, st, save));
          }
          return card;
        })) : h('p', { class: 'muted' }, c.isStaff() ? 'لا شكاوى أو مقترحات بعد.' : 'لم ترسل شكوى أو مقترحاً باسمك بعد.'));
      }, function () { needsDb(box, 'الشكاوى والمقترحات'); });
      return h('div', null, form, box);
    }

    // ===================== 28) توقيع الأوامر الإدارية من حساب المسؤول المباشر =====================
    function viewToSign() {
      var box = h('div', null, h('p', { class: 'muted' }, 'جارٍ التحميل...')), preview = h('div');
      api.x('orders_to_sign', {}).then(function (list) {
        list = (list || []).filter(function (d) { return d.order; }).sort(function (a, b) { return String(b.order.no).localeCompare(String(a.order.no)); });
        var waiting = list.filter(function (d) { return !d.order.signed_on; });
        ui.mount(box, list.length ? [h('div', { class: 'stats' }, c.stat('بانتظار توقيعك', waiting.length), c.stat('موقّعة', list.length - waiting.length)),
          table(['العدد', 'الموضوع', 'الموظف', 'التاريخ', ''], list.map(function (d) {
            var cell = h('td'), view = h('button', { type: 'button', class: 'btn small' }, 'عرض');
            view.addEventListener('click', function () { ui.mount(preview, orderSheet(d.order, c.empById(d.employee_id))); preview.scrollIntoView(); });
            cell.appendChild(view);
            if (!d.order.signed_on) {
              var sign = h('button', { type: 'button', class: 'btn small primary' }, 'توقيع');
              sign.addEventListener('click', function () {
                if (!window.confirm('توقيع الأمر الإداري ' + d.order.no + ' باسمك؟ يُسجَّل تاريخ التوقيع ولا يمكن التراجع عنه من هنا.')) return;
                ui.busy(sign, true);
                api.x('order_sign', { p_id: d.id }).then(function () { ui.toast('وُقّع الأمر ' + d.order.no + '.', 'ok'); c.renderShell('tosign'); }, function (e) { ui.busy(sign, false); ui.toast(c.errMsg(e), 'err'); });
              });
              cell.appendChild(sign);
            } else cell.appendChild(h('span', { class: 'small muted' }, ' وُقّع ' + ui.fmtDateAr(d.order.signed_on)));
            return h('tr', null, h('td', { dir: 'ltr' }, d.order.no), h('td', null, d.order.subject), h('td', null, name(c.empById(d.employee_id))), h('td', null, ui.fmtDateAr(d.order.date)), cell);
          }), 'report')] : h('p', { class: 'muted' }, 'لا أوامر إدارية لموظفين أنت مسؤولهم المباشر.'));
      }, function () { needsDb(box, 'توقيع الأوامر'); });
      return h('div', null, box, h('div', { class: 'section' }, preview), h('p', { class: 'muted small' }, 'تظهر هنا الأوامر الإدارية للموظفين الذين أنت مسؤولهم المباشر. التوقيع يسجّل اسمك وتاريخ اليوم على الأمر.'));
    }

    // ===================== 29) تقرير الحضور الشهري من ملف BioTime =====================
    function bioDocs() { return docs().filter(function (d) { return d.category === 'تقرير بصمة' && d.bio; }); }
    function bioDoc(m) { return bioDocs().filter(function (d) { return d.bio.month === m; })[0] || null; }
    function bioRowOf(m, id) { var d = bioDoc(m); if (!d) return null; for (var i = 0; i < d.bio.rows.length; i++) if (d.bio.rows[i].employee_id === id) return d.bio.rows[i]; return null; }
    function bioDeduct() { return localStorage.getItem('hr313_bio_deduct') === '1'; }
    function hm(t) { var m = String(t || '').match(/(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
    function pad(n) { return String(n).padStart(2, '0'); }
    function normDate(v) {
      var s = String(v || '').trim(), m;
      if ((m = s.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
      if ((m = s.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/))) { var a = +m[1], b = +m[2]; if (a <= 12 && b > 12) { var t = a; a = b; b = t; } return m[3] + '-' + pad(b) + '-' + pad(a); }
      return null;
    }
    function normTime(v) { var m = String(v || '').match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM|ص|م)?/i); if (!m) return null; var hh = +m[1]; if (m[3] && /pm|م/i.test(m[3]) && hh < 12) hh += 12; if (m[3] && /am|ص/i.test(m[3]) && hh === 12) hh = 0; return pad(hh) + ':' + m[2]; }
    var BIO_COLS = {
      code: ['employee id', 'emp id', 'personnel id', 'person id', 'emp code', 'employee code', 'emp no', 'employee no', 'ac-no', 'user id', 'id', 'no.', 'رقم الموظف', 'رقم البصمة', 'الرقم الوظيفي', 'الرمز', 'الرقم'],
      first: ['first name', 'employee name', 'name', 'الاسم الأول', 'اسم الموظف', 'الاسم'], last: ['last name', 'الاسم الأخير'],
      dt: ['punch time', 'check time', 'datetime', 'date time', 'punch date time', 'وقت البصمة', 'التاريخ والوقت'], date: ['punch date', 'date', 'التاريخ'], time: ['punch time', 'time', 'الوقت']
    };
    function parseBio(rows) {
      var hi = -1, idx = {};
      for (var i = 0; i < Math.min(rows.length, 15) && hi < 0; i++) {
        var low = rows[i].map(function (x) { return String(x || '').trim().toLowerCase(); });
        function find(cands, used) { for (var k = 0; k < cands.length; k++) for (var j = 0; j < low.length; j++) if (used.indexOf(j) < 0 && low[j] === cands[k]) return j; for (k = 0; k < cands.length; k++) for (j = 0; j < low.length; j++) if (used.indexOf(j) < 0 && cands[k].length > 3 && low[j].indexOf(cands[k]) >= 0) return j; return -1; }
        var code = find(BIO_COLS.code, []); if (code < 0) continue;
        var used = [code], dt = -1, d = find(BIO_COLS.date, used), t;
        if (d >= 0) used.push(d);
        t = find(BIO_COLS.time, used);
        if (d >= 0 && t < 0) { dt = d; d = -1; }
        if (d < 0 && dt < 0) { dt = find(BIO_COLS.dt, used); if (dt < 0) continue; }
        var f = find(BIO_COLS.first, used.concat([t, dt])), l = find(BIO_COLS.last, used.concat([t, dt, f]));
        hi = i; idx = { code: code, first: f, last: l, date: d, time: t, dt: dt };
      }
      if (hi < 0) throw new Error('لم أجد أعمدة رقم الموظف والتاريخ والوقت في الملف. صدّر من BioTime تقرير الحركات (Transaction) بصيغة Excel أو CSV.');
      var out = [];
      rows.slice(hi + 1).forEach(function (r) {
        var code = String(r[idx.code] || '').trim(); if (!code) return;
        var date, time;
        if (idx.dt >= 0) { date = normDate(r[idx.dt]); time = normTime(r[idx.dt]); } else { date = normDate(r[idx.date]); time = normTime(r[idx.time]); }
        if (!date || !time) return;
        out.push({ code: code, name: [r[idx.first], idx.last >= 0 ? r[idx.last] : ''].filter(Boolean).join(' ').trim(), date: date, time: time });
      });
      if (!out.length) throw new Error('الملف لا يحوي حركات بصمة مقروءة.');
      return out;
    }
    function readBioFile(file) {
      if (file.size > 25 * 1024 * 1024) return Promise.reject(new Error('الملف أكبر من 25 ميغابايت.'));
      return new Promise(function (res, rej) {
        var r = new FileReader(), csv = /\.csv$|\.txt$/i.test(file.name);
        r.onerror = function () { rej(new Error('تعذّرت قراءة الملف.')); };
        r.onload = function () {
          var w; try { w = new Worker('js/xlsx-worker.js'); } catch (e) { return rej(new Error('تعذّرت قراءة الملف.')); }
          var t = setTimeout(function () { w.terminate(); rej(new Error('استغرقت قراءة الملف وقتاً طويلاً. تأكد أنه تقرير البصمة الصحيح.')); }, 20000);
          w.onmessage = function (ev) {
            clearTimeout(t); w.terminate();
            var d = ev.data || {};
            if (!d.ok) return rej(new Error('تعذّرت قراءة الملف.'));
            try { res(parseBio(d.rows)); } catch (e) { rej(e instanceof Error ? e : new Error('تعذّرت قراءة الملف.')); }
          };
          w.onerror = function () { clearTimeout(t); w.terminate(); rej(new Error('تعذّرت قراءة الملف.')); };
          if (csv) w.postMessage({ text: r.result }); else w.postMessage({ buf: r.result }, [r.result]);
        };
        if (csv) r.readAsText(file); else r.readAsArrayBuffer(file);
      });
    }
    function bioCompute(punches, m, codeMap) {
      var st = c.settings(), grace = Number(st.late_grace_min); if (!(grace >= 0)) grace = 10;
      var wk = (st.weekend_days || [5]).map(Number), a = m + '-01', end = monthEnd(m), lastDay = end < c.today() ? end : c.today();
      var byCode = {}, unmatched = {}, codeToEmp = {}, maxDate = '';
      act().forEach(function (e) { if (e.biotime_id) codeToEmp[String(e.biotime_id).trim()] = e; });
      if (codeMap) Object.keys(codeMap).forEach(function (k) { var e = c.empById(codeMap[k]); if (e) codeToEmp[k] = e; });
      punches.forEach(function (p) {
        if (p.date.slice(0, 7) !== m) return;
        if (p.date > maxDate) maxDate = p.date;
        var e = codeToEmp[p.code];
        if (!e) { var u = unmatched[p.code] || (unmatched[p.code] = { code: p.code, name: p.name, n: 0 }); u.n++; return; }
        var d = (byCode[e.id] || (byCode[e.id] = {})); (d[p.date] || (d[p.date] = [])).push(p.time);
      });
      var until = maxDate && maxDate < lastDay ? maxDate : lastDay;
      var linked = {}; Object.keys(codeToEmp).forEach(function (k) { linked[codeToEmp[k].id] = true; });
      var rows = act().filter(function (e) { return linked[e.id]; }).map(function (e) {
        var days = byCode[e.id] || {}, start = hm(e.shift_start) != null ? hm(e.shift_start) : (hm(st.shift_morning) != null ? hm(st.shift_morning) : 540), endT = hm(e.shift_end);
        var lv = c.leaves().filter(function (l) { return l.employee_id === e.id && l.status === R.STATUS.approved && l.type !== 'زمنية'; });
        var r = { employee_id: e.id, work: 0, present: 0, absent: 0, leave: 0, late_n: 0, late_min: 0, early_n: 0, absent_dates: [], late_dates: [] };
        for (var dt = a; dt <= until; dt = addDays(dt, 1)) {
          var wd = new Date(dt + 'T00:00:00Z').getUTCDay();
          var t = (days[dt] || []).slice().sort();
          if (wk.indexOf(wd) >= 0 && !t.length) continue;
          if (e.start_date && dt < e.start_date) continue;
          r.work++;
          if (!t.length) {
            if (lv.some(function (l) { return l.start_date <= dt && (l.end_date || l.start_date) >= dt; })) r.leave++; else { r.absent++; r.absent_dates.push(dt); }
            continue;
          }
          r.present++;
          var inT = hm(t[0]), outT = hm(t[t.length - 1]);
          if (inT > start + grace && inT - start < 600) { r.late_n++; r.late_min += inT - start; r.late_dates.push(dt.slice(8) + ' (' + t[0] + ')'); }
          if (endT != null && t.length > 1 && outT < endT) r.early_n++;
        }
        return r;
      });
      return { month: m, rows: rows, until: until, unmatched: Object.keys(unmatched).map(function (k) { return unmatched[k]; }).sort(function (x, y) { return y.n - x.n; }), notLinked: act().filter(function (e) { return !linked[e.id]; }).length };
    }
    function bioTable(res) {
      var head = ['الموظف', 'أيام الدوام', 'حضر', 'إجازة', 'غياب', 'مرات التأخير', 'دقائق التأخير', 'خروج مبكر', 'أيام الغياب'];
      var data = res.rows.slice().sort(function (x, y) { return (y.absent * 1000 + y.late_min) - (x.absent * 1000 + x.late_min); }).map(function (r) {
        return [name(c.empById(r.employee_id)), r.work, r.present, r.leave, r.absent, r.late_n, r.late_min, r.early_n, r.present === 0 && r.absent > 0 ? 'لا بصمات له في الملف؛ تأكد أن الملف يشمله وأن رقمه صحيح' : r.absent_dates.map(function (d) { return d.slice(8); }).join('، ')];
      });
      return { head: head, data: data, el: table(head, data.map(function (r) { return h('tr', null, r.map(function (x, i) { return h('td', null, i === 4 && x > 0 ? h('span', { class: 'pill bad' }, String(x)) : String(x)); })); }), 'report') };
    }
    function viewBio() {
      var monthSel = ui.select(c.monthsBack(12), c.monthNow()), file = h('input', { type: 'file', accept: '.xlsx,.xls,.csv,.txt' }), msg = h('div', { class: 'form-msg', role: 'alert' }), out = h('div'), punches = null, fname = '';
      function draw() {
        if (!punches) { var d = bioDoc(monthSel.value); ui.mount(out, d ? showSaved(d) : h('p', { class: 'muted' }, 'لا تقرير محفوظ لهذا الشهر. ارفع ملف BioTime.')); return; }
        var res = bioCompute(punches, monthSel.value, codeMap), t = bioTable(res);
        var link = res.unmatched.length ? h('div', { class: 'card section' }, h('h3', null, 'أرقام في الملف غير مربوطة بموظف (' + res.unmatched.length + ')'), h('p', { class: 'muted small' }, 'اربط كل رقم بالموظف مرة واحدة، ويُحفظ في سجله فلا تحتاج ربطه مرة أخرى.'),
          table(['الرقم في البصمة', 'الاسم في البصمة', 'الحركات', 'الموظف'], res.unmatched.slice(0, 80).map(function (u) {
            var sel = h('select', null, h('option', { value: '' }, 'اختر الموظف'), act().filter(function (e) { return !e.biotime_id; }).sort(function (x, y) { return name(x).localeCompare(name(y), 'ar'); }).map(function (e) { return h('option', { value: e.id }, name(e)); }));
            var b = h('button', { type: 'button', class: 'btn small' }, 'ربط');
            b.addEventListener('click', function () {
              var e = c.empById(sel.value); if (!e) return;
              ui.busy(b, true); api.op('employees', 'update', { biotime_id: u.code }, e.id).then(function () { return c.loadData(); }).then(function () { ui.toast('رُبط ' + u.code + ' بـ ' + name(e) + '.', 'ok'); draw(); }, function (er) { ui.busy(b, false); ui.toast(c.errMsg(er), 'err'); });
            });
            return h('tr', null, h('td', { dir: 'ltr' }, u.code), h('td', { dir: 'ltr' }, u.name || ''), h('td', null, String(u.n)), h('td', null, sel, ' ', b));
          }))) : null;
        var save = h('button', { type: 'button', class: 'btn primary' }, 'حفظ التقرير في النظام');
        save.addEventListener('click', function () {
          var old = bioDoc(res.month), body = { month: res.month, until: res.until, rows: res.rows, file: fname, by: S.profile.full_name, at: new Date().toISOString() };
          ui.busy(save, true);
          (old ? api.op('documents', 'update', { bio: body, doc_date: res.until }, old.id) : api.op('documents', 'insert', { id: c.uuid(), category: 'تقرير بصمة', title: 'تقرير البصمة ' + res.month, doc_date: res.until, employee_id: null, bio: body }))
            .then(function () { return c.loadData(); }).then(function () { ui.toast('حُفظ تقرير ' + res.month + '، ويظهر في كشف الخصومات.', 'ok'); ui.busy(save, false); }, function (er) { ui.busy(save, false); ui.toast(c.errMsg(er), 'err'); });
        });
        var tot = res.rows.reduce(function (s, r) { s.a += r.absent; s.l += r.late_min; return s; }, { a: 0, l: 0 });
        ui.mount(out, [h('div', { class: 'stats' }, c.stat('موظفون في التقرير', res.rows.length), c.stat('مجموع أيام الغياب', tot.a), c.stat('مجموع دقائق التأخير', tot.l), c.stat('غير مربوطين برقم بصمة', res.notLinked)),
          h('p', { class: 'muted small' }, 'التقرير حتى ' + ui.fmtDateAr(res.until) + '. التأخير بعد ' + (Number(c.settings().late_grace_min) >= 0 ? Number(c.settings().late_grace_min) : 10) + ' دقائق من بداية دوام الموظف في سجله (أو دوام الصباح العام). الغياب: يوم عمل بلا بصمة ولا إجازة معتمدة.'),
          link, t.el, h('div', { class: 'actions section no-print' }, save, h('button', { type: 'button', class: 'btn', onclick: function () { csv('تقرير-البصمة-' + res.month + '.csv', t.head, t.data); } }, 'تنزيل Excel (CSV)'), h('button', { type: 'button', class: 'btn', onclick: function () { window.print(); } }, 'طباعة'))]);
      }
      function showSaved(d) {
        var t = bioTable(d.bio);
        return h('div', null, h('p', { class: 'muted small' }, 'تقرير محفوظ حتى ' + ui.fmtDateAr(d.bio.until) + ' — حفظه ' + (d.bio.by || '') + '. لتحديثه ارفع ملفاً أحدث.'), t.el,
          h('div', { class: 'actions section no-print' }, h('button', { type: 'button', class: 'btn', onclick: function () { csv('تقرير-البصمة-' + d.bio.month + '.csv', t.head, t.data); } }, 'تنزيل Excel (CSV)'), h('button', { type: 'button', class: 'btn', onclick: function () { window.print(); } }, 'طباعة')));
      }
      file.addEventListener('change', function () {
        var f = file.files[0]; if (!f) return; msg.textContent = 'جارٍ قراءة الملف...';
        readBioFile(f).then(function (p) {
          punches = p; codeMap = null; fname = f.name; msg.textContent = '';
          var cnt = {}; p.forEach(function (x) { var k = x.date.slice(0, 7); cnt[k] = (cnt[k] || 0) + 1; });
          var best = Object.keys(cnt).sort(function (x, y) { return cnt[y] - cnt[x]; })[0];
          if (best && [].some.call(monthSel.options, function (o) { return o.value === best; })) monthSel.value = best;
          draw();
        }, function (e) { punches = null; msg.textContent = c.errMsg(e); });
      });
      monthSel.addEventListener('change', draw); draw();
      var pull = h('button', { type: 'button', class: 'btn primary' }, 'سحب الشهر تلقائياً من BioTime'), codeMap = null;
      pull.addEventListener('click', function () {
        ui.busy(pull, true); msg.textContent = '';
        pullMonth(monthSel.value, function (p, map, res) {
          ui.busy(pull, false);
          if (!p.length) { msg.textContent = res.cfg && res.cfg.last_sync ? 'لا بصمات لهذا الشهر في النظام.' : 'لم يصل أي سحب من BioTime بعد. اربط حاسبة البصمة من قسم «ربط حاسبة البصمة» أدناه، أو ارفع ملفاً.'; return; }
          punches = p; codeMap = map; fname = 'سحب تلقائي ' + c.today(); draw();
        }, function (e) { ui.busy(pull, false); msg.textContent = c.errMsg(e); });
      });
      var todayBox = h('div'), linkBox = h('div');
      bioToday(todayBox); bioLink(linkBox);
      return h('div', null, h('details', { class: 'card section no-print', open: true }, h('summary', null, 'حضور اليوم من البصمة مع المكان'), todayBox),
        h('div', { class: 'card form-grid no-print' }, ui.field('الشهر', monthSel), ui.field('ملف BioTime (Excel أو CSV)', file), h('div', { class: 'wide actions' }, pull), h('div', { class: 'wide' }, msg),
        h('p', { class: 'muted small wide' }, 'من BioTime: الحضور ← التقارير ← الحركات (Transaction)، اختر الشهر ثم صدّر Excel. الملف يُقرأ على جهازك، ولا يُحفظ في النظام إلا ملخص التقرير عند ضغط «حفظ».')),
        h('h2', { class: 'print-only' }, 'تقرير الحضور الشهري'), out, h('details', { class: 'section no-print' }, h('summary', null, 'ربط حاسبة البصمة وأرقام الموظفين'), linkBox));
    }

    // ===================== 29ب) السحب التلقائي من BioTime ومكان البصمة =====================
    function bagDate(t) { var d = new Date(t); return new Date(d.getTime() + 3 * 3600e3).toISOString(); }
    function pullToPunches(res) {
      return (res.punches || []).map(function (p) { var s = bagDate(p.t); return { code: String(p.c), date: s.slice(0, 10), time: s.slice(11, 16), area: p.a || '', la: p.la, lo: p.lo }; });
    }
    function placeCell(p) {
      if (!p) return '';
      var parts = [p.area || ''];
      var el = h('span', null, parts.join(''));
      if (p.la != null && p.lo != null) {
        var a = h('a', { href: 'https://www.openstreetmap.org/?mlat=' + p.la + '&mlon=' + p.lo + '#map=17/' + p.la + '/' + p.lo, target: '_blank', rel: 'noopener', class: 'btn small' }, 'الخريطة');
        return h('span', null, el, ' ', a);
      }
      return el;
    }
    var bioTimer = null;
    function bioToday(box, team, again) {
      var t = c.today();
      if (!again) { ui.mount(box, h('p', { class: 'muted' }, 'جارٍ سحب بصمات اليوم...')); if (bioTimer) clearInterval(bioTimer); bioTimer = setInterval(function () { if (!document.body.contains(box)) { clearInterval(bioTimer); bioTimer = null; return; } bioToday(box, team, true); }, 30000); }
      api.bioGet(t, t).then(function (res) {
        var people = res.people || [], ps = pullToPunches(res), byCode = {};
        ps.forEach(function (p) { (byCode[p.code] || (byCode[p.code] = [])).push(p); });
        var onLeave = {}; (res.leaves || []).forEach(function (l) { if (l.type !== 'زمنية') onLeave[l.e] = l.type; });
        var rows = people.filter(function (x) { return !team || x.leader === team || x.id === team; }).map(function (x) {
          var mine = (byCode[x.code] || []).sort(function (a, b) { return a.time < b.time ? -1 : 1; }), f = mine[0], l = mine.length > 1 ? mine[mine.length - 1] : null;
          return { x: x, f: f, l: l, n: mine.length };
        });
        var came = rows.filter(function (r) { return r.f; }), notYet = rows.filter(function (r) { return !r.f && !onLeave[r.x.id] && r.x.code; }), noCode = rows.filter(function (r) { return !r.x.code; });
        var cfg = res.cfg || {}, last = cfg.last_sync ? new Date(cfg.last_sync) : null;
        ui.mount(box, [
          h('div', { class: 'stats' }, c.stat('بصموا اليوم', came.length), c.stat('لم يبصموا بعد', notYet.length), c.stat('في إجازة', Object.keys(onLeave).length)),
          h('p', { class: 'muted small' }, last ? 'آخر سحب من BioTime: ' + last.toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad', dateStyle: 'short', timeStyle: 'short' }) + (cfg.err ? ' — خطأ: ' + cfg.err : '') : 'لم يصل أي سحب من BioTime بعد. شغّل برنامج الربط على حاسبة البصمة.'),
          came.length ? table(['الموظف', 'أول بصمة', 'مكانها', 'آخر بصمة', 'مكانها'], came.sort(function (a, b) { return a.f.time < b.f.time ? -1 : 1; }).map(function (r) {
            return h('tr', null, h('td', null, r.x.name), h('td', { dir: 'ltr' }, r.f.time), h('td', null, placeCell(r.f)), h('td', { dir: 'ltr' }, r.l ? r.l.time : '—'), h('td', null, r.l ? placeCell(r.l) : ''));
          }), 'report') : h('p', { class: 'muted' }, 'لا بصمات اليوم بعد.'),
          notYet.length ? h('p', { class: 'small' }, h('strong', null, 'لم يبصموا بعد: '), notYet.map(function (r) { return r.x.name; }).join('، '), ' ', waBtn('لم يبصموا بعد — ' + dmy(t) + ' (' + notYet.length + '):\n' + notYet.map(function (r, i) { return (i + 1) + '. ' + r.x.name; }).join('\n'))) : null,
          came.length ? h('div', { class: 'actions' }, waBtn('بصمات اليوم — ' + dmy(t) + ' (' + came.length + '):\n' + came.map(function (r) { return r.x.name + ': ' + r.f.time + (r.l ? ' ← ' + r.l.time : ''); }).join('\n'), 'إرسال البصمات على واتساب')) : null,
          noCode.length && res.me && res.me.staff ? h('p', { class: 'muted small' }, 'موظفون بلا رقم بصمة مربوط: ' + noCode.length + '. اربطهم من «ربط أرقام البصمة» أدناه.') : null]);
      }, function (e) {
        var m = c.errMsg(e);
        ui.mount(box, h('div', { class: 'card' }, h('p', null, /HR_ONLY/.test(String(e && e.message)) || /الموارد البشرية فقط/.test(m) ? 'متابعة بصمات الفريق تعمل بعد أن يوافق علي على تعديل القاعدة الخاص بها.' : m)));
      });
    }
    function bioLink(box) {
      var t = c.today();
      api.bioGet(t, t).then(function (res) {
        var cfg = res.cfg || {}, list = res.bio || [], used = {};
        list.forEach(function (b) { if (b.emp_id) used[b.emp_id] = b.code; });
        var keyBtn = h('button', { type: 'button', class: 'btn' }, cfg.has_key ? 'إنشاء مفتاح ربط جديد (يوقف القديم)' : 'إنشاء مفتاح الربط'), keyOut = h('div');
        keyBtn.addEventListener('click', function () {
          if (cfg.has_key && !window.confirm('المفتاح الجديد يوقف برنامج الربط حتى تلصقه فيه من جديد. أكمل؟')) return;
          ui.busy(keyBtn, true);
          api.bioKey().then(function (k) {
            ui.busy(keyBtn, false);
            var code = h('code', { dir: 'ltr', class: 'keybox' }, k.key), cp = h('button', { type: 'button', class: 'btn small' }, 'نسخ المفتاح');
            cp.addEventListener('click', function () { if (navigator.clipboard) navigator.clipboard.writeText(k.key).then(function () { ui.toast('نُسخ المفتاح.', 'ok'); }); });
            ui.mount(keyOut, h('div', { class: 'card warn' }, h('p', null, 'انسخ المفتاح الآن والصقه في برنامج الربط على حاسبة البصمة. لن يظهر مرة أخرى، ولا ترسله لأحد.'), code, ' ', cp));
          }, function (e) { ui.busy(keyBtn, false); ui.toast(c.errMsg(e), 'err'); });
        });
        var empOpts = act().sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); });
        var tbl = list.length ? table(['الرقم في البصمة', 'الاسم في BioTime', 'بصمات آخر 30 يوماً', 'الموظف'], list.map(function (b) {
          var sel = h('select', null, h('option', { value: '' }, 'غير مربوط'), empOpts.map(function (e) { var o = h('option', { value: e.id }, name(e)); if (e.id === b.emp_id) o.selected = true; return o; }));
          sel.addEventListener('change', function () {
            sel.disabled = true;
            api.bioMap(b.code, sel.value).then(function () { sel.disabled = false; ui.toast(sel.value ? 'رُبط ' + b.code + '.' : 'أُلغي الربط.', 'ok'); }, function (e) { sel.disabled = false; ui.toast(c.errMsg(e), 'err'); });
          });
          return h('tr', null, h('td', { dir: 'ltr' }, b.code), h('td', { dir: 'ltr' }, b.name || ''), h('td', null, String(b.n || 0)), h('td', null, sel));
        }), 'report') : h('p', { class: 'muted' }, 'تظهر أرقام البصمة هنا بعد أول سحب من BioTime.');
        ui.mount(box, [h('div', { class: 'card' },
          h('h3', null, 'ربط حاسبة البصمة بالنظام'),
          h('p', null, 'الحالة: ', cfg.last_sync ? h('span', { class: 'pill ok' }, 'متصل، آخر سحب ' + new Date(cfg.last_sync).toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad', dateStyle: 'short', timeStyle: 'short' })) : h('span', { class: 'pill wait' }, cfg.has_key ? 'المفتاح جاهز، والبرنامج لم يتصل بعد' : 'غير مربوط'), cfg.host ? ' · ' + cfg.host : '', cfg.err ? h('span', { class: 'pill bad' }, ' ' + cfg.err) : null),
          h('ol', { class: 'small' }, h('li', null, 'نزّل برنامج الربط على الحاسبة التي فيها BioTime: ', (function () { var a = h('a', { download: 'HR-BioSync-1.1.zip' }, 'HR-BioSync-1.1.zip'); a.href = 'downloads/HR-BioSync-1.1.zip'; return a; })()), h('li', null, 'أنشئ مفتاح الربط من هنا وانسخه.'), h('li', null, 'شغّل Setup-BioSync.bat، واكتب حساب مدير BioTime، والصق المفتاح، ثم «اختبار وتشغيل المزامنة».'), h('li', null, 'اربط كل رقم بصمة باسم الموظف مرة واحدة من الجدول أدناه.')),
          h('p', { class: 'muted small' }, 'البرنامج يسحب البصمات كل 20 ثانية مع مكانها (اسم الجهاز أو المنطقة، وإحداثيات تطبيق BioTime على الهاتف إن بصم منه). كلمة مرور BioTime تبقى على تلك الحاسبة فقط.'),
          keyBtn, keyOut), h('div', { class: 'section' }, h('h3', null, 'ربط أرقام البصمة بالموظفين (' + list.length + ')'), tbl)]);
      }, function (e) { ui.mount(box, h('p', { class: 'muted' }, c.errMsg(e))); });
    }
    function pullMonth(m, done, fail) {
      var a = m + '-01', b = monthEnd(m);
      api.bioGet(a, b > c.today() ? c.today() : b).then(function (res) {
        var map = {}; (res.people || []).forEach(function (x) { if (x.code) map[String(x.code)] = x.id; });
        done(pullToPunches(res), map, res);
      }, fail);
    }
    function viewTeamBio() {
      var box = h('div'); bioToday(box, c.role() === 'leader' ? S.profile.employee_id : null);
      return h('div', null, box, h('p', { class: 'muted small' }, 'يظهر وقت بصمة كل فرد من فريقك ومكانها لحظة البصمة فقط، وتتحدث الشاشة كل 30 ثانية. لا يُتابَع الموقع خارج لحظة البصمة.'));
    }

    // ===================== 30) سجل العقوبات والإنذارات =====================
    function viewWarnings() {
      var monthSel = ui.select([{ value: '', label: 'كل الأشهر' }].concat(c.monthsBack(12).map(function (m) { return { value: m, label: m }; })), ''), kindSel = ui.select([{ value: '', label: 'كل الأنواع' }].concat(WARN_KINDS.map(function (k) { return { value: k, label: k }; })), ''),
        q = h('input', { type: 'search', placeholder: 'بحث بالاسم أو السبب' }), out = h('div');
      var list = act().sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); });
      var emp = h('select', null, h('option', { value: '' }, 'اختر الموظف'), list.map(function (e) { return h('option', { value: e.id }, name(e)); })), kind = ui.select(WARN_KINDS, 'لفت نظر'), date = h('input', { type: 'date', value: c.today() }),
        reason = h('input', { type: 'text', maxlength: 300, placeholder: 'مثل: تأخر متكرر ثلاث مرات هذا الشهر' }), days = h('input', { type: 'number', min: 0, max: 30, step: 0.5, placeholder: '0' }), msg = h('div', { class: 'form-msg', role: 'alert' }), btn = h('button', { type: 'button', class: 'btn primary' }, 'تسجيل');
      btn.addEventListener('click', function () {
        var e = c.empById(emp.value), r = R.cleanText(reason.value);
        if (!e) { msg.textContent = 'اختر الموظف.'; return; } if (!r) { msg.textContent = 'اكتب السبب.'; return; }
        var row = { id: c.uuid(), employee_id: e.id, kind: kind.value, issued_on: date.value || c.today(), reason: r, by: S.profile.full_name };
        if (kind.value === 'عقوبة خصم' && Number(days.value) > 0) row.deduct_days = Number(days.value);
        ui.busy(btn, true);
        api.op('warnings', 'insert', row).then(function () { ui.toast('سُجّل ' + kind.value + ' لـ ' + name(e) + '.', 'ok'); return c.loadData(); }).then(function () { c.renderShell('warnings'); }, function (er) { ui.busy(btn, false); msg.textContent = c.errMsg(er); });
      });
      function draw() {
        var t = R.cleanText(q.value), rows = warns().filter(function (w) { return (!monthSel.value || String(w.issued_on).slice(0, 7) === monthSel.value) && (!kindSel.value || w.kind === kindSel.value) && (!t || name(c.empById(w.employee_id)).indexOf(t) >= 0 || String(w.reason || '').indexOf(t) >= 0); })
          .sort(function (a, b) { return String(b.issued_on).localeCompare(String(a.issued_on)); });
        var head = ['التاريخ', 'الموظف', 'النوع', 'السبب', 'الخصم', 'سجّله'], data = rows.map(function (w) { return [w.issued_on, name(c.empById(w.employee_id)), w.kind, w.reason || '', w.deduct_days ? w.deduct_days + ' يوم' : '', w.by || '']; });
        var per = {}; rows.forEach(function (w) { per[w.employee_id] = (per[w.employee_id] || 0) + 1; });
        var rep = Object.keys(per).filter(function (k) { return per[k] >= 3; });
        ui.mount(out, [h('div', { class: 'stats' }, c.stat('المسجّل', rows.length), c.stat('إنذارات', rows.filter(function (w) { return /إنذار/.test(w.kind); }).length), c.stat('أيام خصم', rows.reduce(function (s, w) { return s + (Number(w.deduct_days) || 0); }, 0)), c.stat('موظفون تكرر لهم 3 أو أكثر', rep.length)),
          rows.length ? table(head.concat(['']), rows.map(function (w, i) {
            var openB = h('button', { type: 'button', class: 'btn small' }, 'ملف الموظف'); openB.addEventListener('click', function () { var e = c.empById(w.employee_id); if (e) c.openEmployee(e); });
            return h('tr', null, data[i].map(function (x, j) { return h('td', null, j === 0 ? ui.fmtDateAr(x) : x); }), h('td', { class: 'no-print' }, openB));
          }), 'report') : h('p', { class: 'muted' }, 'لا شيء مسجّل بهذه التصفية.'),
          h('div', { class: 'actions section no-print' }, h('button', { type: 'button', class: 'btn', onclick: function () { csv('العقوبات-والإنذارات.csv', head, data); } }, 'تنزيل Excel (CSV)'), h('button', { type: 'button', class: 'btn', onclick: function () { window.print(); } }, 'طباعة'))]);
      }
      [monthSel, kindSel].forEach(function (x) { x.addEventListener('change', draw); }); q.addEventListener('input', draw); draw();
      return h('div', null, h('details', { class: 'card section no-print' }, h('summary', null, 'تسجيل لفت نظر أو إنذار أو عقوبة'), h('div', { class: 'form-grid' }, ui.field('الموظف', emp), ui.field('النوع', kind), ui.field('التاريخ', date), ui.field('أيام الخصم (لعقوبة الخصم فقط)', days), ui.field('السبب', reason, { wide: true }), h('div', { class: 'wide' }, msg, btn))),
        h('div', { class: 'filters no-print' }, monthSel, kindSel, q), h('h2', { class: 'print-only' }, 'سجل العقوبات والإنذارات'), out,
        h('p', { class: 'muted small no-print' }, 'تظهر للموارد البشرية فقط، وتُعرض في تقييم الموظف للشهر نفسه، وأيام الخصم تدخل في كشف الخصومات. الحذف من ملف الموظف.'));
    }

    // ===================== 31) لوحة الموارد البشرية (في الرئيسية) =====================
    function hrBoard() {
      if (!c.isStaff()) return null;
      var t = c.today(), all = act(), m = t.slice(0, 7), bd = bioDoc(m);
      var onLeave = c.leaves().filter(function (l) { return l.status === R.STATUS.approved && l.type !== 'زمنية' && l.start_date <= t && (l.end_date || l.start_date) >= t; });
      var absentToday = bd && bd.bio.until === t ? bd.bio.rows.filter(function (r) { return r.absent_dates.indexOf(t) >= 0; }) : null;
      var lateToday = bd && bd.bio.until === t ? bd.bio.rows.filter(function (r) { return (r.late_dates || []).some(function (x) { return x.indexOf(t.slice(8) + ' ') === 0; }); }) : null;
      var newOnes = all.filter(function (e) { return onbOpen(e); }), custN = 0; all.forEach(function (e) { custN += openCustody(e).length; });
      function go(view, el) { var b = h('button', { type: 'button', class: 'stat card linkish' }, el); b.addEventListener('click', function () { c.renderShell(view); }); return b; }
      function st(n, label) { return [h('div', { class: 'stat-n' }, String(n)), h('div', { class: 'muted' }, label)]; }
      return h('div', { class: 'section' }, h('h2', null, 'لوحة اليوم'),
        h('div', { class: 'stats' }, go('employees', st(all.length, 'الموظفون المستمرون')), go('leaves', st(onLeave.length, 'في إجازة اليوم')),
          go('bio', st(absentToday ? absentToday.length : '—', absentToday ? 'غائبون اليوم (من البصمة)' : 'الغياب: ارفع بصمة اليوم')), go('bio', st(lateToday ? lateToday.length : '—', 'متأخرون اليوم')),
          go('alerts', st(expiryItems(30).length, 'مستمسكات تنتهي خلال شهر')), go('onboarding', st(newOnes.length, 'موظفون جدد قيد التهيئة')), go('custody', st(custN, 'مواد في ذمم الموظفين')), go('warnings', st(warns().filter(function (w) { return String(w.issued_on).slice(0, 7) === m; }).length, 'عقوبات وإنذارات هذا الشهر'))),
        absentToday && absentToday.length ? h('p', { class: 'small' }, h('strong', null, 'الغائبون اليوم: '), absentToday.map(function (r) { return name(c.empById(r.employee_id)); }).join('، ')) : null,
        h('div', { class: 'actions' }, waBtn('*ملخص اليوم — ' + dayName(t) + ' ' + dmy(t) + '*\nالموظفون المستمرون: ' + all.length + '\nفي إجازة اليوم: ' + onLeave.length + (onLeave.length ? ' (' + onLeave.map(function (l) { return name(c.empById(l.employee_id)); }).join('، ') + ')' : '') +
          (absentToday ? '\nالغائبون: ' + absentToday.length + (absentToday.length ? ' (' + absentToday.map(function (r) { return name(c.empById(r.employee_id)); }).join('، ') + ')' : '') : '') + (lateToday ? '\nالمتأخرون: ' + lateToday.length : '') + '\n— الموارد البشرية', 'إرسال ملخص اليوم على واتساب')));
    }

    // ===================== 32) تهيئة الموظف الجديد =====================
    var ONB = [['docs', 'استلام المستمسكات (البطاقة الوطنية، الشهادة، الصور)'], ['contract', 'توقيع العقد ورفعه إلى الأضبارة'], ['info', 'إكمال معلوماته في النظام وتسليمه حساب الدخول'], ['bio', 'تسجيل بصمته في جهاز BioTime وربط رقمه'],
      ['custody', 'تسليم العهد وتسجيلها في ذمته'], ['uniform', 'استلام الزي الموحد والباج'], ['team', 'التعريف بالقسم والهيكلية وقائد فريقه'], ['rules', 'شرح الدوام والإجازات والتعليمات وقراءة التعاميم'], ['training', 'تدريب الأسبوع الأول مع قائد الفريق'], ['probation', 'إبلاغه بفترة التجربة وموعد تقييمها']];
    function onbOpen(e) { var o = e.onboarding; if (o && o.done_on) return false; if (o && o.started) return true; return !!(e.start_date && e.start_date >= addDays(c.today(), -60)); }
    function onbCard(e) {
      var o = Object.assign({ items: {} }, e.onboarding || {}), done = ONB.filter(function (k) { return o.items[k[0]]; }).length, cust = openCustody(e).length;
      var bar = h('div', { class: 'progress' }, h('div', { class: 'progress-bar' })); bar.firstChild.style.width = Math.round(done * 100 / ONB.length) + '%';
      var list = h('div', { class: 'kpi-list' }, ONB.map(function (k) {
        var cb = h('input', { type: 'checkbox' }); cb.checked = !!o.items[k[0]];
        cb.addEventListener('change', function () {
          cb.disabled = true;
          var items = Object.assign({}, o.items); if (cb.checked) items[k[0]] = { on: c.today(), by: S.profile.full_name }; else delete items[k[0]];
          var all = ONB.every(function (x) { return items[x[0]]; });
          api.op('employees', 'update', { onboarding: { started: o.started || c.today(), items: items, done_on: all ? c.today() : null } }, e.id).then(function () { return c.loadData(); }).then(function () { if (all) ui.toast('اكتملت تهيئة ' + name(e) + '.', 'ok'); c.renderShell('onboarding'); }, function (er) { cb.disabled = false; cb.checked = !cb.checked; ui.toast(c.errMsg(er), 'err'); });
        });
        var extra = k[0] === 'custody' ? h('span', { class: 'muted small' }, ' (في ذمته الآن: ' + cust + ')') : k[0] === 'bio' && e.biotime_id ? h('span', { class: 'muted small' }, ' (الرقم: ' + e.biotime_id + ')') : null;
        return h('label', { class: 'check' }, cb, h('span', null, k[1]), extra, o.items[k[0]] ? h('span', { class: 'muted small' }, ' · ' + ui.fmtDateAr(o.items[k[0]].on)) : null);
      }));
      var openB = h('button', { type: 'button', class: 'btn small no-print' }, 'ملف الموظف'); openB.addEventListener('click', function () { c.openEmployee(e); });
      var welHolder = h('div', { class: 'no-print' }), welB = h('button', { type: 'button', class: 'btn small primary no-print' }, '🌷 إعلان ترحيب'); welB.addEventListener('click', function () { announceWelcome(e, welHolder); });
      list.appendChild(h('div', { class: 'actions' }, welB)); list.appendChild(welHolder);
      var lead = c.empById(e.team_leader_id);
      return h('div', { class: 'card onb' }, h('div', { class: 'row-between' }, h('div', null, h('strong', null, name(e)), h('div', { class: 'muted small' }, (e.job_title || '') + (lead ? ' · فريق ' + name(lead).split(' ')[0] : '') + (e.start_date ? ' · باشر ' + ui.fmtDateAr(e.start_date) : ''))), h('span', { class: 'pill ' + (done === ONB.length ? 'ok' : 'wait') }, done + ' من ' + ONB.length)), bar, list, openB);
    }
    function viewOnboarding() {
      var all = act().sort(function (a, b) { return String(b.start_date || '').localeCompare(String(a.start_date || '')); }), open = all.filter(onbOpen);
      var pick = h('select', null, h('option', { value: '' }, 'بدء التهيئة لموظف آخر...'), all.filter(function (e) { return !onbOpen(e); }).map(function (e) { return h('option', { value: e.id }, name(e)); }));
      pick.addEventListener('change', function () {
        var e = c.empById(pick.value); if (!e) return; pick.disabled = true;
        api.op('employees', 'update', { onboarding: { started: c.today(), items: (e.onboarding && e.onboarding.items) || {}, done_on: null } }, e.id).then(function () { return c.loadData(); }).then(function () { c.renderShell('onboarding'); }, function (er) { pick.disabled = false; ui.toast(c.errMsg(er), 'err'); });
      });
      var doneRecent = all.filter(function (e) { return e.onboarding && e.onboarding.done_on && e.onboarding.done_on >= addDays(c.today(), -90); });
      return h('div', null, h('div', { class: 'filters no-print' }, pick, h('button', { type: 'button', class: 'btn', onclick: function () { window.print(); } }, 'طباعة القوائم')),
        open.length ? h('div', { class: 'cards' }, open.map(onbCard)) : h('p', { class: 'muted' }, 'لا موظفين جدد قيد التهيئة. يظهر هنا تلقائياً كل من باشر خلال آخر 60 يوماً.'),
        doneRecent.length ? h('div', { class: 'section no-print' }, h('h2', null, 'اكتملت تهيئتهم مؤخراً'), h('p', { class: 'muted small' }, doneRecent.map(function (e) { return name(e) + ' (' + ui.fmtDateAr(e.onboarding.done_on) + ')'; }).join('، '))) : null,
        h('p', { class: 'muted small no-print' }, 'كل علامة تُحفظ فوراً باسمك وتاريخها. بند العهد يربط بـ«ذمم الموظفين»، وبند البصمة يربط برقم الموظف في جهاز البصمة.'));
    }

    // ===================== 33) أرشيف الكتب الرسمية (الصادر والوارد) =====================
    // يُحفظ في جدول المستندات: category «كتاب صادر» أو «كتاب وارد» مع letter{}؛ والأوامر الإدارية تظهر ضمن الصادر.
    function letters() { return docs().filter(function (d) { return (d.category === 'كتاب صادر' || d.category === 'كتاب وارد') && d.letter; }); }
    function nextLetterNo(dir) {
      var y = c.today().slice(0, 4), pre = dir === 'وارد' ? 'و/' + y + '/' : y + '/', n = 0;
      letters().forEach(function (d) { var no = String(d.letter.no || ''); if (d.letter.dir === dir && no.indexOf(pre) === 0) n = Math.max(n, Number(no.slice(pre.length)) || 0); });
      return pre + String(n + 1).padStart(3, '0');
    }
    function archiveRows() {
      var out = letters().map(function (d) { return { d: d, dir: d.letter.dir, no: d.letter.no, date: d.letter.date || d.doc_date, subject: d.letter.subject, party: d.letter.party || '', note: d.letter.note || '', emp: d.employee_id }; });
      orders().forEach(function (d) { out.push({ d: d, dir: 'صادر', kind: 'أمر إداري', no: d.order.no, date: d.order.date, subject: 'أمر إداري: ' + d.order.subject, party: name(c.empById(d.employee_id)), note: d.order.signed_on ? 'وقّعه ' + (d.order.signed_by || '') + ' في ' + d.order.signed_on : 'غير موقّع بعد', emp: d.employee_id, order: true }); });
      return out.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')) || String(b.no).localeCompare(String(a.no)); });
    }
    function viewArchive() {
      var dir = ui.select(['صادر', 'وارد'], 'صادر'), no = h('input', { type: 'text', dir: 'ltr', maxlength: 30 }), date = h('input', { type: 'date', value: c.today() }),
        subject = h('input', { type: 'text', maxlength: 200, placeholder: 'موضوع الكتاب' }), party = h('input', { type: 'text', maxlength: 150, placeholder: 'الجهة المرسل إليها أو منها' }),
        theirNo = h('input', { type: 'text', maxlength: 40, placeholder: 'للوارد: عدد الكتاب وتاريخه لدى الجهة' }), note = h('input', { type: 'text', maxlength: 300, placeholder: 'ملاحظة أو الإجراء المتخذ' }),
        emp = h('select', null, h('option', { value: '' }, 'لا يخص موظفاً معيناً'), act().sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); }).map(function (e) { return h('option', { value: e.id }, name(e)); })),
        file = h('input', { type: 'file', accept: 'image/*,application/pdf,.doc,.docx' }), msg = h('div', { class: 'form-msg', role: 'alert' }), save = h('button', { type: 'button', class: 'btn primary' }, 'حفظ في الأرشيف');
      function setNo() { no.value = nextLetterNo(dir.value); theirNo.parentNode && (theirNo.closest('.field').style.display = dir.value === 'وارد' ? '' : 'none'); }
      dir.addEventListener('change', setNo);
      save.addEventListener('click', function () {
        var sub = R.cleanText(subject.value); if (!sub) { msg.textContent = 'اكتب موضوع الكتاب.'; return; }
        var n = R.cleanText(no.value) || nextLetterNo(dir.value);
        if (letters().some(function (d) { return d.letter.dir === dir.value && d.letter.no === n; })) { msg.textContent = 'الرقم ' + n + ' مستعمل في ' + dir.value + '. اتركه للترقيم التلقائي.'; return; }
        ui.busy(save, true); msg.textContent = '';
        var f = file.files[0], p = f ? readAny(f, 6 * 1048576) : Promise.resolve(null);
        p.then(function (data) {
          var row = { id: c.uuid(), category: 'كتاب ' + dir.value, title: (dir.value === 'صادر' ? 'صادر ' : 'وارد ') + n + ' — ' + sub, doc_date: date.value || c.today(), employee_id: emp.value || null, archive_no: n,
            letter: { dir: dir.value, no: n, date: date.value || c.today(), subject: sub, party: R.cleanText(party.value), their_no: R.cleanText(theirNo.value), note: R.cleanText(note.value), by: S.profile.full_name, at: new Date().toISOString() },
            uploaded_by: S.profile.full_name, uploaded_at: new Date().toISOString() };
          if (data) { row.file = data; row.mime = f.type; row.size = f.size; }
          return api.op('documents', 'insert', row);
        }).then(function () { ui.toast('حُفظ الكتاب ' + n + ' في الأرشيف.', 'ok'); return c.loadData(); }).then(function () { c.renderShell('archive'); })
          .catch(function (er) { ui.busy(save, false); msg.textContent = c.errMsg(er); });
      });
      var q = h('input', { type: 'search', placeholder: 'بحث بالموضوع أو الجهة أو الرقم' }), fDir = ui.select([{ value: '', label: 'الصادر والوارد' }, { value: 'صادر', label: 'الصادر فقط' }, { value: 'وارد', label: 'الوارد فقط' }], ''),
        from = h('input', { type: 'date' }), to = h('input', { type: 'date' }), out = h('div'), preview = h('div');
      function draw() {
        var t = R.cleanText(q.value), rows = archiveRows().filter(function (r) {
          return (!fDir.value || r.dir === fDir.value) && (!from.value || r.date >= from.value) && (!to.value || r.date <= to.value) && (!t || [r.no, r.subject, r.party, r.note].join(' ').indexOf(t) >= 0);
        });
        var head = ['النوع', 'العدد', 'التاريخ', 'الموضوع', 'الجهة أو الموظف', 'ملاحظة'], data = rows.map(function (r) { return [r.dir, r.no, r.date, r.subject, r.party, r.note]; });
        ui.mount(out, [h('div', { class: 'stats' }, c.stat('صادر', rows.filter(function (r) { return r.dir === 'صادر'; }).length), c.stat('وارد', rows.filter(function (r) { return r.dir === 'وارد'; }).length)),
          rows.length ? table(head.concat(['']), rows.map(function (r, i) {
            var cell = h('td', { class: 'no-print' });
            if (r.order) { var v = h('button', { type: 'button', class: 'btn small' }, 'عرض'); v.addEventListener('click', function () { ui.mount(preview, orderSheet(r.d.order, c.empById(r.emp))); preview.scrollIntoView(); }); cell.appendChild(v); }
            else if (r.d.mime || r.d.size) { var o = h('button', { type: 'button', class: 'btn small' }, 'فتح المرفق'); o.addEventListener('click', function () { openDoc(r.d, o); }); cell.appendChild(o); }
            return h('tr', null, h('td', null, h('span', { class: 'pill ' + (r.dir === 'صادر' ? 'ok' : 'wait') }, r.order ? 'أمر إداري' : r.dir)), h('td', { dir: 'ltr' }, r.no), h('td', null, ui.fmtDateAr(r.date)), h('td', null, r.subject), h('td', null, r.party), h('td', null, r.note), cell);
          }), 'report') : h('p', { class: 'muted' }, 'لا كتب بهذه التصفية.'),
          h('div', { class: 'actions section no-print' }, h('button', { type: 'button', class: 'btn', onclick: function () { csv('أرشيف-الكتب-' + c.today() + '.csv', head, data); } }, 'تنزيل Excel (CSV)'), h('button', { type: 'button', class: 'btn', onclick: function () { window.print(); } }, 'طباعة السجل'))]);
      }
      [fDir, from, to].forEach(function (x) { x.addEventListener('change', draw); }); q.addEventListener('input', draw);
      var form = h('details', { class: 'card section no-print' }, h('summary', null, 'تسجيل كتاب صادر أو وارد'), h('div', { class: 'form-grid' }, ui.field('النوع', dir), ui.field('العدد (تلقائي)', no), ui.field('التاريخ', date), ui.field('الموضوع', subject, { wide: true }),
        ui.field('الجهة', party), ui.field('عدد الكتاب لدى الجهة', theirNo), ui.field('يخص الموظف', emp), ui.field('ملاحظة', note), ui.field('صورة الكتاب (اختياري، حتى 6 م.ب)', file), h('div', { class: 'wide' }, msg, save)));
      setNo(); draw();
      return h('div', null, form, h('div', { class: 'filters no-print' }, q, fDir, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'من'), from), h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'إلى'), to)),
        h('h2', { class: 'print-only' }, 'سجل الكتب الرسمية'), out, h('div', { class: 'section' }, preview),
        h('p', { class: 'muted small no-print' }, 'الترقيم تلقائي لكل سنة: الصادر 2026/001، والوارد و/2026/001. الأوامر الإدارية تظهر هنا ضمن الصادر بأرقامها وحالة توقيعها. الكتاب الذي يخص موظفاً يظهر أيضاً في أضبارته.'));
    }

    // ===================== 34) الهيكل التنظيمي الكامل (يُبنى من بيانات الموظفين تلقائياً) =====================
    function crewOf(e) { var m = String(e.team_role || '').match(/team\s*(\d+)/i); return m ? Number(m[1]) : null; }
    function roleOf(e) { var r = String(e.team_role || ''); var i = r.indexOf('—'); return R.cleanText(i >= 0 ? r.slice(i + 1) : (/team/i.test(r) ? '' : r)) || R.cleanText(e.job_title) || ''; }
    // الحارس: خانة مستقلة عن الفرق، تظهر للموارد البشرية فقط (الهيكل وقائمة الموظفين شاشتان للموارد البشرية)
    function isGuard(e) { return !!e && /حارس|حراس|حراسة|حرس|ناطور/.test([e.job_title, e.actual_role, e.department, e.team_role].join(' ')); }
    function guardCard(e) {
      var rows = [['العنوان الوظيفي', e.job_title || e.actual_role], ['الهاتف', e.phone], ['مكان العمل', e.work_location || e.work_site], ['الدوام', e.shift || ((e.shift_start || '') + (e.shift_end ? ' - ' + e.shift_end : ''))], ['تاريخ المباشرة', e.start_date], ['نوع التعيين', e.employment_type], ['الحالة', e.status]].filter(function (x) { return x[1]; });
      return h('div', { class: 'org-p guard-p' }, h('strong', null, name(e)), rows.map(function (x) { return h('div', { class: 'small' }, h('span', { class: 'muted' }, x[0] + ': '), x[0] === 'الهاتف' ? h('span', { dir: 'ltr' }, x[1]) : String(x[1])); }));
    }
    function supportGroup(e) {
      var t = [e.job_title, e.department, e.team_role].join(' ');
      if (/مخزن|مخازن|المخزن/.test(t)) return 'المخازن';
      if (/باك|back/i.test(t)) return 'الباك أوفيس';
      if (/حساب/.test(t)) return 'الحسابات';
      if (/سائق|سايق/.test(t)) return 'السائقون';
      return 'الإدارة والدعم';
    }
    function orgModel() {
      var all = act(), profs = (S.data && S.data.profiles) || [], cnt = {};
      all.forEach(function (e) { if (e.direct_manager_id) cnt[e.direct_manager_id] = (cnt[e.direct_manager_id] || 0) + 1; });
      var topId = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0], top = c.empById(topId);
      var hrIds = {}; profs.forEach(function (p) { if (/^(hr|hrmanager|admin)$/.test(p.role) && p.employee_id) hrIds[p.employee_id] = p.role; });
      var hrs = all.filter(function (e) { return hrIds[e.id] && e.id !== topId; });
      var guards = all.filter(function (e) { return isGuard(e) && e.id !== topId && !hrIds[e.id]; }); all = all.filter(function (e) { return guards.indexOf(e) < 0; });
      var leaders = all.filter(function (e) { return e.is_leader || all.some(function (x) { return x.team_leader_id === e.id; }); }).filter(function (e) { return e.id !== topId && !hrIds[e.id]; });
      var lIds = {}; leaders.forEach(function (l) { lIds[l.id] = true; });
      var teams = leaders.sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); }).map(function (l) {
        var mem = all.filter(function (e) { return e.team_leader_id === l.id && e.id !== l.id; }), crews = {}, loose = [];
        mem.forEach(function (e) { var k = crewOf(e); if (k == null) loose.push(e); else (crews[k] || (crews[k] = [])).push(e); });
        return { leader: l, n: mem.length, crews: Object.keys(crews).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return { no: k, people: crews[k] }; }), loose: loose };
      });
      var rest = all.filter(function (e) { return e.id !== topId && !hrIds[e.id] && !lIds[e.id] && !lIds[e.team_leader_id]; }), groups = {};
      rest.forEach(function (e) { var g = supportGroup(e); (groups[g] || (groups[g] = [])).push(e); });
      var hrProfiles = profs.filter(function (p) { return /^(hr|hrmanager)$/.test(p.role) && p.full_name && !/تجريبي|test/i.test(p.username || ''); });
      return { top: top, topId: topId, hrs: hrs, hrProfiles: hrProfiles, hrRole: hrIds, teams: teams, groups: groups, guards: guards, total: all.length + guards.length };
    }
    function orgPerson(e, sub) { return h('div', { class: 'org-p' }, h('strong', null, name(e)), sub ? h('div', { class: 'muted small' }, sub) : null); }
    function viewOrg() {
      var M = orgModel(), q = h('input', { type: 'search', placeholder: 'بحث عن موظف في الهيكل' }), compact = h('input', { type: 'checkbox' }), wrap = h('div', { class: 'org' });
      function draw() {
        var t = R.cleanText(q.value), hit = function (e) { return t && name(e).indexOf(t) >= 0; };
        function person(e, sub) { var d = orgPerson(e, sub); if (hit(e)) d.classList.add('org-hit'); return d; }
        ui.mount(wrap, [
          h('div', { class: 'org-level' }, h('div', { class: 'org-node org-logo' }, (HR.logoImg ? HR.logoImg('print-logo') : null))),
          h('div', { class: 'org-level' }, h('div', { class: 'org-node org-co' }, h('strong', null, 'الطائر الوطني'))),
          h('div', { class: 'org-line' }),
          h('div', { class: 'org-level' }, h('div', { class: 'org-node org-co' }, h('strong', null, 'قسم بي اونلاين'))),
          h('div', { class: 'org-line' }),
          h('div', { class: 'org-level' }, h('div', { class: 'org-node top' }, h('div', { class: 'org-t' }, 'المسؤول المباشر'), M.top ? person(M.top, M.top.job_title || '') : h('p', { class: 'muted' }, 'غير محدد في السجلات'))),
          h('div', { class: 'org-line' }),
          h('div', { class: 'org-level' }, h('div', { class: 'org-node hr' }, h('div', { class: 'org-t' }, 'الموارد البشرية'), M.hrs.length ? M.hrs.map(function (e) { return person(e, M.hrRole[e.id] === 'hrmanager' ? 'مدير الموارد البشرية' : (e.job_title || 'الموارد البشرية')); }) : M.hrProfiles.length ? M.hrProfiles.map(function (p) { return h('div', { class: 'org-p' }, h('strong', null, p.full_name || p.username), h('div', { class: 'muted small' }, p.role === 'hrmanager' ? 'مدير الموارد البشرية' : 'الموارد البشرية')); }) : h('p', { class: 'muted small' }, 'لا حسابات للموارد البشرية'))),
          h('div', { class: 'org-line' }),
          h('div', { class: 'org-teams' }, M.teams.map(function (tm) {
            return h('div', { class: 'org-node team' }, h('div', { class: 'org-t' }, 'قائد فريق · ' + tm.n + ' موظف'), person(tm.leader, ''),
              compact.checked ? h('p', { class: 'muted small' }, tm.crews.length + ' فرقة') : h('div', null, tm.crews.map(function (cr) {
                return h('div', { class: 'org-crew' }, h('div', { class: 'org-ct' }, 'Team ' + cr.no), cr.people.map(function (e) { return person(e, roleOf(e)); }));
              }), tm.loose.length ? h('div', { class: 'org-crew' }, h('div', { class: 'org-ct' }, 'بدون فرقة محددة'), tm.loose.map(function (e) { return person(e, roleOf(e)); })) : null));
          })),
          h('div', { class: 'org-line' }),
          h('div', { class: 'org-level' }, h('div', { class: 'org-node support guard' }, h('div', { class: 'org-t' }, '🛡️ الحارس · ' + M.guards.length), M.guards.length ? M.guards.map(function (e) { var d = guardCard(e); if (hit(e)) d.classList.add('org-hit'); return d; }) : h('p', { class: 'muted small' }, 'لا يوجد حارس في السجلات بعد. اكتب «حارس» في العنوان الوظيفي لسجله ليظهر هنا.'))),
          Object.keys(M.groups).length ? h('div', { class: 'org-line' }) : null,
          h('div', { class: 'org-teams' }, Object.keys(M.groups).sort().map(function (g) {
            return h('div', { class: 'org-node support' }, h('div', { class: 'org-t' }, g + ' · ' + M.groups[g].length), compact.checked ? null : M.groups[g].map(function (e) { return person(e, e.job_title || ''); }));
          }))]);
        if (t) { var f = wrap.querySelector('.org-hit'); if (f) f.scrollIntoView({ block: 'center' }); }
      }
      q.addEventListener('input', draw); compact.addEventListener('change', draw); draw();
      var exp = h('button', { type: 'button', class: 'btn' }, 'تنزيل Excel (CSV)');
      exp.addEventListener('click', function () {
        var rows = [];
        rows.push(['الشركة', '', '', 'الطائر الوطني', '']); rows.push(['القسم', '', '', 'قسم بي اونلاين', '']);
        if (M.top) rows.push(['المسؤول المباشر', '', '', name(M.top), M.top.job_title || '']);
        M.hrs.forEach(function (e) { rows.push(['الموارد البشرية', '', '', name(e), e.job_title || '']); });
        M.teams.forEach(function (tm) { rows.push(['قائد فريق', name(tm.leader), '', name(tm.leader), tm.leader.job_title || '']); tm.crews.forEach(function (cr) { cr.people.forEach(function (e) { rows.push(['عضو فريق', name(tm.leader), 'Team ' + cr.no, name(e), roleOf(e)]); }); }); tm.loose.forEach(function (e) { rows.push(['عضو فريق', name(tm.leader), '', name(e), roleOf(e)]); }); });
        M.guards.forEach(function (e) { rows.push(['الحارس', '', '', name(e), e.job_title || '']); });
        Object.keys(M.groups).forEach(function (g) { M.groups[g].forEach(function (e) { rows.push([g, '', '', name(e), e.job_title || '']); }); });
        csv('الهيكل-التنظيمي-' + c.today() + '.csv', ['المستوى', 'قائد الفريق', 'الفرقة', 'الاسم', 'العمل'], rows);
      });
      var pr = h('button', { type: 'button', class: 'btn' }, 'طباعة أو حفظ PDF');
      pr.addEventListener('click', function () { document.body.classList.add('print-org'); window.print(); setTimeout(function () { document.body.classList.remove('print-org'); }, 500); });
      return h('div', null, h('div', { class: 'stats no-print' }, c.stat('الموظفون', M.total), c.stat('قادة الفرق', M.teams.length), c.stat('الفرق الميدانية', M.teams.reduce(function (s, t) { return s + t.crews.length; }, 0))),
        h('div', { class: 'filters no-print' }, q, h('label', { class: 'check' }, compact, h('span', null, 'عرض مختصر (بدون الأسماء)')), pr, exp),
        h('h2', { class: 'print-only' }, 'الهيكل التنظيمي — الطائر الوطني — قسم بي اونلاين — ' + c.today()), wrap,
        h('p', { class: 'muted small no-print' }, 'يُبنى تلقائياً من سجلات الموظفين: المسؤول المباشر، وحسابات الموارد البشرية، وقائد الفريق ورقم الفرقة (Team) والعمل في كل سجل. أي تعديل في سجل الموظف يظهر هنا فوراً.'));
    }

    // ===================== 35) توثيق الأجهزة وإلزام تغيير الرمز =====================
    // نوع الجهاز بكلمات واضحة: هاتف أندرويد، آيفون، كمبيوتر ويندوز...
    function devType(d) {
      d = d || {}; var os = String(d.os || d.platform || ''), k = String(d.kind || '');
      var t = /iphone|ios/i.test(os) ? '📱 آيفون' : /ipad/i.test(os) ? '📱 آيباد' : /android/i.test(os) ? (/تابلت|tablet/i.test(k) ? '📱 تابلت أندرويد' : '📱 هاتف أندرويد') : /win/i.test(os) ? '💻 كمبيوتر ويندوز' : /mac/i.test(os) ? '💻 كمبيوتر ماك' : /linux/i.test(os) ? '💻 كمبيوتر لينكس' : os ? '🖥️ ' + os : 'جهاز غير معروف';
      if (/تطبيق|app|native/i.test(k)) t += ' (التطبيق)';
      return t;
    }
    function devName(d) { d = d || {}; var m = d.model && String(d.model).length > 2 ? d.model : ''; return [devType(d), d.name || m, d.browser, d.screen ? 'شاشة ' + d.screen : ''].filter(Boolean).join(' · '); }
    function fmtTs(x) { return x ? new Date(x).toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad', dateStyle: 'short', timeStyle: 'short' }) : ''; }
    var devTimer = null;
    // إنهاء الجلسات جلسة جلسة أو كلها، وأجهزة الإشعارات لكل موظف (للموارد البشرية)
    function sessTable(uid, list) {
      if (!list.length) return h('p', { class: 'muted' }, 'لا جلسات مفتوحة.');
      var endAll = h('button', { type: 'button', class: 'btn small danger' }, 'إنهاء كل جلساته (يبقى توثيق الأجهزة)');
      endAll.addEventListener('click', function () { if (!window.confirm('إنهاء كل جلسات هذا الموظف؟ سيُطلب منه الدخول من جديد على كل أجهزته.')) return; ui.busy(endAll, true);
        api.sess('end', { p_user: uid, p_all: true }).then(function (x) { ui.toast('أُنهيت ' + ((x && x.ended) || 0) + ' جلسة.', 'ok'); refreshUser(uid); }, function (e) { ui.busy(endAll, false); ui.toast(sessErr(e), 'err'); }); });
      return h('div', null, table(['الجهاز', 'بدأت', 'آخر استخدام', ''], list.map(function (x) {
        var b = x.current ? h('span', { class: 'pill' }, 'جلستك الحالية') : h('button', { type: 'button', class: 'btn small danger' }, 'إنهاء الجلسة');
        if (!x.current) b.addEventListener('click', function () { ui.busy(b, true); api.sess('end', { p_user: uid, p_sid: x.sid }).then(function () { ui.toast('أُنهيت الجلسة.', 'ok'); refreshUser(uid); }, function (e) { ui.busy(b, false); ui.toast(sessErr(e), 'err'); }); });
        return h('tr', null, h('td', null, devName(x.device)), h('td', null, fmtTs(x.created_at)), h('td', null, fmtTs(x.last_at)), h('td', null, b));
      })), h('div', { class: 'actions' }, endAll));
    }
    function sessErr(e) { var m = c.errMsg(e); return /hr_sess|function|عملية غير معروفة/.test(m) ? 'إنهاء الجلسات يعمل بعد موافقة علي على تعديل القاعدة الخاص به.' : m; }
    function pushBox(uid) {
      var box = h('div', null, h('p', { class: 'muted small' }, 'جارٍ تحميل أجهزة الإشعارات...'));
      api.sess('push_list', { p_user: uid }).then(function (list) {
        list = list || [];
        ui.mount(box, [h('h4', null, 'أجهزة الإشعارات (' + list.length + ')'), list.length ? table(['الجهاز', 'سُجّل', ''], list.map(function (x) {
          var b = h('button', { type: 'button', class: 'btn small ghost' }, 'إزالة'); b.addEventListener('click', function () { ui.busy(b, true); api.sess('push_remove', { p_user: uid, p_id: x.id }).then(function () { refreshUser(uid); }, function (e) { ui.busy(b, false); ui.toast(sessErr(e), 'err'); }); });
          return h('tr', null, h('td', { class: 'small' }, x.ua || ''), h('td', null, fmtTs(x.at)), h('td', null, b));
        })) : h('p', { class: 'muted small' }, 'لم يسمح بالإشعارات على أي جهاز بعد.')]);
      }, function () { ui.mount(box, null); });
      return box;
    }
    var refreshUser = function () {};
    function viewDevices() {
      var st = c.settings(), profs = ((S.data && S.data.profiles) || []).filter(function (p) { return p.username; }), pend = h('div', null, h('p', { class: 'muted' }, 'جارٍ التحميل...')), one = h('div');
      function loadPend(tick) {
        if (tick === true && !document.body.contains(pend)) { clearInterval(devTimer); devTimer = null; return; }
        api.call('dev_reqs', {}).then(function (list) {
          list = list || [];
          ui.mount(pend, list.length ? h('div', { class: 'cards' }, list.map(function (r) {
            var ok = h('button', { type: 'button', class: 'btn primary' }, '✅ موافقة وتوثيق الجهاز'), no = h('button', { type: 'button', class: 'btn danger' }, '✖ رفض');
            function ans(yes, b) { ui.busy(b, true); api.call('dev_req_answer', { p_id: r.id, p_ok: yes }).then(function () { ui.toast(yes ? 'وُثّق جهاز ' + (r.name || '') + '.' : 'رُفض الجهاز.', 'ok'); loadPend(); }, function (e) { ui.busy(b, false); ui.toast(c.errMsg(e), 'err'); }); }
            ok.addEventListener('click', function () { ans(true, ok); }); no.addEventListener('click', function () { ans(false, no); });
            var pr = ((S.data && S.data.profiles) || []).filter(function (x) { return x.id === r.pid; })[0] || {}, ee = c.empById(pr.employee_id) || {};
            var lead = ee.team_leader_id && ee.team_leader_id !== ee.id ? c.empById(ee.team_leader_id) : null;
            return h('div', { class: 'card' }, h('div', { class: 'row-between' }, h('strong', null, '👤 ' + (r.name || r.username)), h('span', { class: 'pill wait' }, 'الرقم ' + r.num)),
              h('div', { class: 'small' }, [ee.job_title, lead ? 'فريق ' + name(lead) : '', ee.phone ? 'هاتفه ' + ee.phone : ''].filter(Boolean).join(' · ')),
              h('div', null, h('strong', null, devType(r.device))), h('div', { class: 'small' }, devName(r.device)), h('div', { class: 'muted small' }, 'طلب في ' + fmtTs(r.at) + ' · اسم المستخدم ' + (r.username || '')),
              h('p', { class: 'small' }, 'اسأل الموظف عن الرقم الظاهر على شاشته، ووثّق الجهاز فقط إذا طابق ' + r.num + '.'), h('div', { class: 'actions' }, ok, no));
          })) : h('p', { class: 'muted' }, 'لا أجهزة جديدة بانتظار التوثيق.'));
        }, function (e) { ui.mount(pend, h('p', { class: 'muted' }, c.errMsg(e))); });
      }
      if (devTimer) clearInterval(devTimer); devTimer = setInterval(function () { loadPend(true); }, 20000); loadPend();
      var who = h('select', null, h('option', { value: '' }, 'اختر الموظف لعرض أجهزته وجلساته'), profs.slice().sort(function (a, b) { return String(a.full_name || '').localeCompare(String(b.full_name || ''), 'ar'); }).map(function (p) { return h('option', { value: p.id }, (p.full_name || p.username) + ' (' + p.username + ')'); }));
      refreshUser = function (id) { showUser(id); };
      function showUser(id) {
        if (!id) { ui.clear(one); return; }
        ui.mount(one, h('p', { class: 'muted' }, 'جارٍ التحميل...'));
        api.call('user_devices', { p_user: id }).then(function (r) {
          var all = h('button', { type: 'button', class: 'btn danger' }, 'إلغاء توثيق كل أجهزته وإنهاء جلساته');
          all.addEventListener('click', function () {
            if (!window.confirm('إلغاء توثيق كل أجهزة ' + r.name + '؟ سيحتاج موافقتك من جديد عند دخوله التالي.')) return;
            ui.busy(all, true); api.call('user_device_revoke', { p_user: id, p_all: true }).then(function () { ui.toast('أُلغي توثيق كل أجهزته.', 'ok'); showUser(id); }, function (e) { ui.busy(all, false); ui.toast(c.errMsg(e), 'err'); });
          });
          ui.mount(one, h('div', { class: 'card' }, h('h3', null, r.name),
            (r.devices || []).length ? table(['الجهاز', 'وُثّق في', 'ينتهي', 'وثّقه', ''], r.devices.map(function (d) {
              var rv = h('button', { type: 'button', class: 'btn small danger' }, 'إلغاء التوثيق');
              rv.addEventListener('click', function () { ui.busy(rv, true); api.call('user_device_revoke', { p_user: id, p_k: d.k }).then(function () { ui.toast('أُلغي توثيق الجهاز.', 'ok'); showUser(id); }, function (e) { ui.busy(rv, false); ui.toast(c.errMsg(e), 'err'); }); });
              return h('tr', null, h('td', null, devName(d)), h('td', null, fmtTs(d.at)), h('td', null, fmtTs(d.exp)), h('td', null, d.by || (d.hr ? 'الموارد البشرية' : 'تذكّرني')), h('td', null, rv));
            })) : h('p', { class: 'muted' }, 'لا أجهزة موثقة.'),
            h('h4', null, 'الجلسات المفتوحة (' + (r.sessions || []).length + ')'), sessTable(id, r.sessions || []), pushBox(id), all));
        }, function (e) { ui.mount(one, h('p', { class: 'muted' }, c.errMsg(e))); });
      }
      who.addEventListener('change', function () { showUser(who.value); });
      var notChanged = profs.filter(function (p) { return p.must_change && !/^(admin|hr|hrmanager|kiosk)$/.test(p.role); });
      return h('div', null,
        h('div', { class: 'stats' }, c.stat('توثيق الأجهزة الجديدة', st.dev_approval ? 'مفعّل' : 'متوقف'), c.stat('إلزام تغيير الرمز أول دخول', st.force_pw_change ? 'مفعّل' : 'متوقف'), c.stat('لم يغيّروا رمزهم بعد', notChanged.length)),
        h('h2', null, 'أجهزة جديدة بانتظار موافقتك'), pend,
        h('h2', null, 'الأجهزة الموثقة لكل موظف'), h('div', { class: 'filters' }, who), one,
        notChanged.length ? h('details', { class: 'section' }, h('summary', null, 'من لم يغيّر رمزه بعد (' + notChanged.length + ')'), h('p', { class: 'small' }, notChanged.map(function (p) { return p.full_name || p.username; }).join('، '))) : null,
        h('p', { class: 'muted small' }, 'الموظف يدخل برمز واحد، ويُلزَم بتغييره عند أول دخول. أي جهاز جديد لا يدخل حتى توثّقه أنت هنا. حساب الموارد البشرية يبقى بالرمزين وسؤال الأمان. تتحدث القائمة كل 20 ثانية.'));
    }

    // ===================== 36) الحسابات: إنشاء حساب، رمز مؤقت، حذف (للموارد البشرية فقط) =====================
    var ROLE_AR = { employee: 'موظف', leader: 'قائد فريق', manager: 'مسؤول مباشر', management: 'الإدارة', hr: 'الموارد البشرية', hrmanager: 'مدير الموارد البشرية', admin: 'مدير النظام', kiosk: 'جهاز البصمة' };
    function tempCode() { var a = new Uint32Array(1); crypto.getRandomValues(a); return String(100000 + (a[0] % 900000)); }
    function showTemp(box, who, code) {
      var cp = h('button', { type: 'button', class: 'btn small' }, 'نسخ');
      cp.addEventListener('click', function () { if (navigator.clipboard) navigator.clipboard.writeText(code).then(function () { ui.toast('نُسخ.', 'ok'); }); });
      ui.mount(box, h('div', { class: 'card warn' }, h('p', null, 'الرمز المؤقت لـ ' + who + ' (أعطه له بنفسك، ويُلزَم بتغييره عند أول دخول، ولن يظهر مرة أخرى):'), h('code', { dir: 'ltr', class: 'keybox' }, code), cp));
    }
    function viewAccounts() {
      if (!c.isStaff()) return h('p', { class: 'muted empty' }, 'للموارد البشرية فقط.');
      var profs = ((S.data && S.data.profiles) || []).filter(function (p) { return p.username; }), byEmp = {};
      profs.forEach(function (p) { if (p.employee_id) byEmp[p.employee_id] = p; });
      var noAcc = act().filter(function (e) { return !byEmp[e.id]; }).sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); });
      var emp = h('select', null, h('option', { value: '' }, 'اختر الموظف'), noAcc.map(function (e) { return h('option', { value: e.id }, name(e)); })),
        user = h('input', { type: 'text', dir: 'ltr', maxlength: 31, placeholder: 'مثل: ahmed.k أو رقم الهاتف' }), role = ui.select(['employee', 'leader', 'manager', 'management', 'hr'].map(function (r) { return { value: r, label: ROLE_AR[r] }; }), 'employee'),
        msg = h('div', { class: 'form-msg', role: 'alert' }), made = h('div'), go = h('button', { type: 'button', class: 'btn primary' }, 'إنشاء الحساب برمز مؤقت');
      emp.addEventListener('change', function () { var e = c.empById(emp.value); if (e && !user.value) user.value = String(e.phone || '').replace(/[^0-9]/g, ''); if (e && e.is_leader) role.value = 'leader'; });
      go.addEventListener('click', function () {
        var e = c.empById(emp.value), u = String(user.value || '').trim().toLowerCase();
        if (!e) { msg.textContent = 'اختر الموظف.'; return; } if (!/^[a-z0-9][a-z0-9._-]{0,30}$/.test(u)) { msg.textContent = 'اسم المستخدم أرقام أو أحرف إنجليزية بلا مسافات.'; return; }
        if (role.value === 'hr' && !window.confirm('منح صلاحية «الموارد البشرية» تعطي هذا الحساب كل بيانات الموظفين. أكمل؟')) return;
        var code = tempCode(); ui.busy(go, true); msg.textContent = '';
        api.call('admin_create_user', { p_username: u, p_password: code, p_role: role.value, p_employee: e.id, p_full_name: name(e) })
          .then(function () { ui.busy(go, false); showTemp(made, name(e) + ' (' + u + ')', code); user.value = ''; return c.loadData(); }, function (er) { ui.busy(go, false); msg.textContent = c.errMsg(er); });
      });
      var q = h('input', { type: 'search', placeholder: 'بحث بالاسم أو اسم المستخدم' }), out = h('div'), resBox = h('div');
      function draw() {
        var t = R.cleanText(q.value).toLowerCase(), list = profs.filter(function (p) { return !t || String(p.full_name || '').toLowerCase().indexOf(t) >= 0 || String(p.username).indexOf(t) >= 0; })
          .sort(function (a, b) { return String(a.full_name || '').localeCompare(String(b.full_name || ''), 'ar'); });
        ui.mount(out, table(['الاسم', 'اسم المستخدم', 'الصلاحية', 'الرمز', ''], list.slice(0, 200).map(function (p) {
          var cell = h('td');
          if (p.id !== S.profile.id && p.role !== 'admin') {
            var rs = h('button', { type: 'button', class: 'btn small' }, 'رمز مؤقت جديد'), del = h('button', { type: 'button', class: 'btn small danger' }, 'حذف الحساب');
            rs.addEventListener('click', function () {
              if (!window.confirm('إصدار رمز مؤقت جديد لـ ' + (p.full_name || p.username) + '؟ يتوقف رمزه الحالي، ويُلزَم بتغيير الجديد عند الدخول.')) return;
              var code = tempCode(); ui.busy(rs, true);
              api.call('admin_set_password', { p_user: p.id, p_password: code }).then(function () { ui.busy(rs, false); showTemp(resBox, p.full_name || p.username, code); resBox.scrollIntoView(); }, function (er) { ui.busy(rs, false); ui.toast(c.errMsg(er), 'err'); });
            });
            del.addEventListener('click', function () {
              if (!window.confirm('حذف حساب ' + (p.full_name || p.username) + ' نهائياً؟ سجل الموظف يبقى، والحساب وحده يُحذف.')) return;
              ui.busy(del, true); api.call('user_delete', { p_user: p.id }).then(function () { ui.toast('حُذف الحساب.', 'ok'); return c.loadData(); }).then(function () { c.renderShell('accounts'); }, function (er) { ui.busy(del, false); ui.toast(c.errMsg(er), 'err'); });
            });
            cell.appendChild(rs); cell.appendChild(document.createTextNode(' ')); cell.appendChild(del);
          }
          return h('tr', null, h('td', null, p.full_name || ''), h('td', { dir: 'ltr' }, p.username), h('td', null, ROLE_AR[p.role] || p.role || ''), h('td', null, p.must_change ? h('span', { class: 'pill wait' }, 'لم يغيّره بعد') : h('span', { class: 'pill ok' }, 'غيّره')), cell);
        }), 'report'));
      }
      q.addEventListener('input', draw); draw();
      return h('div', null, h('div', { class: 'stats' }, c.stat('الحسابات', profs.length), c.stat('موظفون بلا حساب', noAcc.length), c.stat('لم يغيّروا الرمز المؤقت', profs.filter(function (p) { return p.must_change; }).length)),
        h('details', { class: 'card section' }, h('summary', null, 'إنشاء حساب لموظف'), h('div', { class: 'form-grid' }, ui.field('الموظف', emp), ui.field('اسم المستخدم', user), ui.field('الصلاحية', role), h('div', { class: 'wide' }, msg, go)), made),
        resBox, h('div', { class: 'filters' }, q), out,
        h('p', { class: 'muted small' }, 'الصلاحيات تمنحها الموارد البشرية وحدها، وتُعدَّل من «الصلاحيات». الرمز المؤقت يُعطى للموظف مباشرة، ولا يدخل به إلا بعد أن يغيّره، ومن جهاز توثّقه أنت.'));
    }


    // ===================== السلف: يقدّمها الموظف ويعتمدها مسؤول الحسابات وحده =====================
    var ADV_ST = { wait: 'بانتظار الحسابات', ok: 'معتمدة', no: 'مرفوضة', done: 'مسددة' };
    function money(n) { return n || n === 0 ? Number(n).toLocaleString('ar-IQ') + ' د.ع' : ''; }
    function viewAdvances() {
      var box = h('div', null, h('p', { class: 'muted' }, 'جارٍ التحميل...')), me = S.profile.employee_id;
      Promise.all([api.adv('whoami', {}), api.adv('list', {})]).then(function (res) {
        var who = res[0] || {}, list = res[1] || [], parts = [];
        if (who.accounts && !who.staff) { ui.mount(box, officerView(who, list)); return; } // واجهة بسيطة لمسؤول الحسابات
        if (who.staff && !who.officer_set) parts.push(h('p', { class: 'bad-box' }, 'حدّد مسؤول الحسابات من «الإعدادات» حتى يستطيع الموظفون طلب السلف.'));
        if (me && !who.accounts) parts.push(requestForm(who, list));
        var mine = list.filter(function (x) { return x.employee_id === me; }), others = list.filter(function (x) { return x.employee_id !== me; });
        if (mine.length) parts.push(h('h2', null, 'سلفي'), advTable(mine, who, false));
        if (who.accounts || who.staff) {
          var wait = others.filter(function (x) { return x.status === ADV_ST.wait; });
          parts.push(h('h2', null, who.accounts ? 'بانتظار موافقتك (' + wait.length + ')' : 'بانتظار مسؤول الحسابات (' + wait.length + ')'), wait.length ? advTable(wait, who, true) : h('p', { class: 'muted' }, 'لا طلبات منتظرة.'));
          var rest = others.filter(function (x) { return x.status !== ADV_ST.wait; });
          var csv = h('button', { type: 'button', class: 'btn small' }, 'تصدير CSV');
          csv.addEventListener('click', function () {
            var rows = [['الموظف', 'التاريخ', 'المبلغ', 'الأشهر', 'القسط الشهري', 'المسدد', 'المتبقي', 'الحالة', 'اعتمدها']].concat(list.map(function (x) { return [x.name, x.date, x.amount, x.months, x.monthly, x.paid || 0, x.amount - (x.paid || 0), x.status, x.decided_by || '']; }));
            ui.downloadText('السلف.csv', '\ufeff' + rows.map(function (r) { return r.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(','); }).join('\n'), 'text/csv');
          });
          parts.push(h('div', { class: 'row-between' }, h('h2', null, 'سجل السلف'), csv), rest.length ? advTable(rest, who, true) : h('p', { class: 'muted' }, 'لا سلف بعد.'));
        }
        if (who.officer_name) parts.push(h('p', { class: 'muted small' }, 'تعتمد السلف موافقة مسؤول الحسابات: ' + who.officer_name + '. الموارد البشرية تتابع الطلبات وتسجّل الاستقطاع من الراتب.'));
        ui.mount(box, parts);
      }, function (e) {
        ui.mount(box, h('p', { class: 'muted' }, /hr_adv|function|does not exist|Could not find/i.test(String(e && e.message)) ? 'طلبات السلف تحتاج تفعيل جدولها في قاعدة البيانات بموافقة الموارد البشرية.' : c.errMsg(e)));
      });
      return h('div', null, box);
    }
    function officerView(who, list) {
      var me = S.profile.employee_id, wait = list.filter(function (x) { return x.status === ADV_ST.wait && x.employee_id !== me; });
      var hist = list.filter(function (x) { return x.status !== ADV_ST.wait; }).sort(function (a, b) { return String(b.decided_at || b.date || '').localeCompare(String(a.decided_at || a.date || '')); }).slice(0, 15);
      return h('div', { class: 'officer' }, h('div', { class: 'stats' }, c.stat('بانتظار موافقتك', wait.length), c.stat('معتمدة', list.filter(function (x) { return x.status === ADV_ST.ok; }).length)),
        h('h2', null, 'طلبات السلف بانتظار موافقتك'), wait.length ? advTable(wait, who, true) : h('p', { class: 'muted empty' }, 'ماكو طلبات جديدة.'),
        h('h3', null, 'آخر السلف'), hist.length ? advTable(hist, who, false) : h('p', { class: 'muted' }, 'لا سلف بعد.'));
    }
    function requestForm(who, list) {
      var amt = h('input', { type: 'text', inputmode: 'numeric', maxlength: 12, placeholder: 'مثل 250000' }), mon = ui.select([1, 2, 3, 4, 5, 6, 8, 10, 12].map(function (n) { return { value: String(n), label: n === 1 ? 'دفعة واحدة' : n + ' أشهر' }; }), '3'),
        why = h('input', { type: 'text', maxlength: 300, placeholder: 'سبب السلفة' }), per = h('p', { class: 'muted small' }), msg = h('div', { class: 'form-msg', role: 'alert' }), go = h('button', { type: 'button', class: 'btn primary' }, 'إرسال الطلب لمسؤول الحسابات');
      function calc() { var a = +String(amt.value).replace(/[^0-9]/g, ''); per.textContent = a ? 'القسط الشهري تقريباً: ' + money(Math.ceil(a / +mon.value)) : ''; }
      amt.addEventListener('input', calc); mon.addEventListener('change', calc);
      go.addEventListener('click', function () {
        msg.textContent = ''; var a = String(amt.value).replace(/[^0-9]/g, '');
        if (!a || +a < 1000) { msg.textContent = 'اكتب مبلغ السلفة بالدينار.'; return; }
        ui.busy(go, true);
        api.adv('request', { p_amount: a, p_months: mon.value, p_reason: R.cleanText(why.value) }).then(function () { ui.toast('أُرسل طلب السلفة إلى مسؤول الحسابات.', 'ok'); c.renderShell('advances'); }, function (e) { ui.busy(go, false); msg.textContent = c.errMsg(e); });
      });
      return h('div', { class: 'card form-grid' }, h('h3', { class: 'wide' }, 'طلب سلفة'), ui.field('المبلغ (د.ع)', amt), ui.field('الاستقطاع من الراتب', mon), ui.field('السبب', why, { wide: true }), h('div', { class: 'wide' }, per, msg, go));
    }
    function advTable(rows, who, showName) {
      return table((showName ? ['الموظف'] : []).concat(['التاريخ', 'المبلغ', 'القسط', 'المتبقي', 'الحالة', '']), rows.map(function (x) {
        var act0 = h('div', { class: 'actions' }), left = x.amount - (x.paid || 0);
        if (who.accounts && x.status === ADV_ST.wait && x.employee_id !== S.profile.employee_id) {
          ['اعتماد', 'رفض'].forEach(function (t, i) {
            var b = h('button', { type: 'button', class: 'btn small' + (i ? ' ghost' : ' primary') }, t);
            b.addEventListener('click', function () {
              var note = i ? window.prompt('سبب الرفض (اختياري):', '') : '';
              if (note === null) return;
              ui.busy(b, true);
              api.adv('decide', { p_id: x.id, p_ok: !i, p_note: note || '' }).then(function () { ui.toast(i ? 'رُفض الطلب.' : 'اعتُمدت السلفة.', 'ok'); c.renderShell('advances'); }, function (e) { ui.busy(b, false); ui.toast(c.errMsg(e), 'err'); });
            });
            act0.appendChild(b);
          });
        }
        if ((who.accounts || who.staff) && x.status === ADV_ST.ok) {
          var pb = h('button', { type: 'button', class: 'btn small' }, 'تسجيل قسط');
          pb.addEventListener('click', function () {
            var v = window.prompt('مبلغ القسط المستقطع من راتب ' + c.today().slice(0, 7) + ':', String(Math.min(x.monthly, left)));
            if (v === null) return;
            ui.busy(pb, true);
            api.adv('pay', { p_id: x.id, p_amount: String(v).replace(/[^0-9]/g, ''), p_month: c.today().slice(0, 7) }).then(function () { ui.toast('سُجّل القسط.', 'ok'); c.renderShell('advances'); }, function (e) { ui.busy(pb, false); ui.toast(c.errMsg(e), 'err'); });
          });
          act0.appendChild(pb);
        }
        var stCls = x.status === ADV_ST.ok || x.status === ADV_ST.done ? 'ok' : x.status === ADV_ST.no ? 'bad' : 'warn';
        return h('tr', null, showName ? h('td', null, x.name || '') : null, h('td', null, ui.fmtDateAr(x.date)), h('td', null, money(x.amount)), h('td', null, money(x.monthly) + ' × ' + x.months),
          h('td', null, money(left)), h('td', null, h('span', { class: 'pill ' + stCls }, x.status), x.reason ? h('div', { class: 'muted small' }, x.reason) : null, x.decision_note ? h('div', { class: 'muted small' }, x.decision_note) : null), h('td', null, act0));
      }), 'report');
    }
    // تنبيه مسؤول الحسابات: شريط داخل النظام، وإشعار على الجهاز إن سمح بالإشعارات والنظام مفتوح.
    var advLast = -1;
    function advWatch() {
      if (!S.profile || !S.profile.employee_id) return;
      api.adv('pending_count', {}).then(function (r) {
        if (!S.advReady) { S.advReady = true; if (document.querySelector('.shell') && !document.querySelector('.editing, .editing-soft')) c.renderShell(S.view); }
        var n = (r && r.n) || 0, bar = document.getElementById('adv-bar');
        if (!n) { if (bar) bar.remove(); advLast = 0; return; }
        if (!bar) { bar = h('div', { id: 'adv-bar', class: 'upd-bar', role: 'status' }); document.body.appendChild(bar); }
        ui.mount(bar, ['لديك ' + n + ' طلب سلفة بانتظار موافقتك. ', h('button', { type: 'button', class: 'btn small primary', onclick: function () { c.renderShell('advances'); } }, 'فتح الطلبات')]);
        if (n > advLast && advLast >= 0 && HR.notify) HR.notify('طلب سلفة جديد', 'لديك ' + n + ' طلب سلفة بانتظار موافقتك.', 'hr-adv');
        if (advLast < 0 && window.Notification && Notification.permission === 'default') Notification.requestPermission().catch(function () {});
        advLast = n;
      }, function () { S.advReady = false; });
    }



    // زر مشاركة على واتساب: يفتح واتساب والنص جاهز، والمستخدم يختار لمن يرسله (لا يُرسل شيء تلقائياً)
    function waBtn(text, label) { return h('a', { class: 'btn small wa-btn', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(String(text || '').slice(0, 3500)) }, label || 'إرسال على واتساب'); }

    // ===================== الأوفر تايم: للباك اوفيس فقط، يوافق المسؤول المباشر ثم تعتمده الموارد البشرية =====================
    function isBackOffice(e) { return !!e && /باك|back/i.test([e.job_title, e.actual_role, e.department, e.team_role].join(' ')); }
    function viewOvertime() {
      var me = S.profile.employee_id, staff = c.isStaff(), mine = isBackOffice(c.empById(me)) && !staff, box = h('div', null, h('p', { class: 'muted' }, 'جارٍ التحميل...')), form = null;
      if (mine) {
        var d = h('input', { type: 'date', value: c.today() }), hrs = h('input', { type: 'number', min: 0.5, max: 12, step: 0.5, value: 2 }), why = h('input', { type: 'text', maxlength: 300, placeholder: 'مثل: إدخال عقود متأخرة' }),
          msg = h('div', { class: 'form-msg', role: 'alert' }), go = h('button', { type: 'button', class: 'btn primary' }, 'إرسال للمسؤول المباشر');
        go.addEventListener('click', function () {
          msg.textContent = ''; ui.busy(go, true);
          api.ot('submit', { p_date: d.value, p_hours: hrs.value, p_reason: R.cleanText(why.value) }).then(function () { ui.toast('أُرسل طلب الأوفر تايم.', 'ok'); c.renderShell('overtime'); }, function (e) { ui.busy(go, false); msg.textContent = c.errMsg(e); });
        });
        form = h('div', { class: 'card form-grid section' }, h('h3', { class: 'wide' }, 'طلب أوفر تايم'), ui.field('اليوم', d), ui.field('عدد الساعات', hrs), ui.field('السبب', why, { wide: true }), h('div', { class: 'wide' }, msg, go));
      }
      api.ot('list', {}).then(function (list) {
        list = list || [];
        function waiting(o) { return o.status === 'معلّق' && (staff || (o.manager_id === me && !o.mgr_status)); }
        function act0(o) {
          if (!waiting(o)) return null;
          var a = h('div', { class: 'actions' });
          [['موافقة', true], ['رفض', false]].forEach(function (x) {
            var b = h('button', { type: 'button', class: 'btn small' + (x[1] ? ' primary' : ' ghost') }, staff && x[1] && !o.mgr_status ? 'اعتماد نيابةً' : x[0]);
            b.addEventListener('click', function () { ui.busy(b, true); api.ot('decide', { p_id: o.id, p_ok: x[1] }).then(function () { ui.toast('تم.', 'ok'); c.renderShell('overtime'); }, function (e) { ui.busy(b, false); ui.toast(c.errMsg(e), 'err'); }); });
            a.appendChild(b);
          });
          return a;
        }
        var total = {}; list.filter(function (o) { return o.status === 'معتمد'; }).forEach(function (o) { var k = o.employee_id + '|' + String(o.date).slice(0, 7); total[k] = (total[k] || 0) + Number(o.hours || 0); });
        ui.mount(box, list.length ? [table(['اليوم', 'الموظف', 'الساعات', 'السبب', 'المسؤول المباشر', 'الحالة', ''], list.map(function (o) {
          return h('tr', null, h('td', null, ui.fmtDateAr(o.date)), h('td', null, o.name || name(c.empById(o.employee_id))), h('td', null, String(o.hours)), h('td', null, o.reason || ''),
            h('td', null, o.mgr_status ? o.mgr_status + (o.mgr_name ? ' — ' + o.mgr_name : '') : 'بانتظاره'), h('td', null, h('span', { class: 'pill ' + (o.status === 'معتمد' ? 'ok' : o.status === 'مرفوض' ? 'bad' : 'wait') }, o.status)), h('td', null, act0(o)));
        })), staff ? h('p', { class: 'small' }, 'مجموع الساعات المعتمدة لكل موظف في الشهر: ', Object.keys(total).map(function (k) { var p = k.split('|'); return name(c.empById(p[0])) + ' (' + p[1] + '): ' + total[k] + ' ساعة'; }).join('، ') || 'لا شيء بعد') : null]
          : h('p', { class: 'muted empty' }, 'لا طلبات أوفر تايم.'));
      }, function (e) { ui.mount(box, h('p', { class: 'muted' }, c.errMsg(e))); });
      return h('div', null, form, box, h('p', { class: 'muted small' }, 'الأوفر تايم للباك اوفيس فقط. يوافق المسؤول المباشر ثم تعتمده الموارد البشرية، والموارد البشرية تقدر تعتمده نيابةً في أي مرحلة.'));
    }
    // ===================== ذمم المخزن: حساب المخزن يضيف عهدة لأي موظف ويرى الأسماء فقط =====================
    function probeStore() {
      if (c.isStaff() || !S.profile) return;
      api.custody('people', {}).then(function (p) { S.storePeople = p || []; if (!S.storeReady) { S.storeReady = true; if (document.querySelector('.shell') && !document.querySelector('.editing, .editing-soft')) c.renderShell(S.view); } }, function () { S.storeReady = false; });
    }
    function viewStore() {
      var people = S.storePeople || [], f = custodyInputs(), msg = h('div', { class: 'form-msg', role: 'alert' }), go = h('button', { type: 'button', class: 'btn primary' }, 'إضافة للذمة'), done = h('div');
      var q = h('input', { type: 'search', placeholder: 'ابحث عن الموظف بالاسم' }), emp = h('select', null);
      function fill() { var t = R.cleanText(q.value); ui.mount(emp, [h('option', { value: '' }, 'اختر الموظف')].concat(people.filter(function (x) { return !t || String(x.name).indexOf(t) >= 0; }).map(function (x) { return h('option', { value: x.id }, x.name); }))); }
      q.addEventListener('input', fill); fill();
      go.addEventListener('click', function () {
        var b = f.read(); msg.textContent = '';
        if (!emp.value) { msg.textContent = 'اختر الموظف.'; return; } if (!b) { msg.textContent = 'اكتب اسم العهدة.'; return; }
        ui.busy(go, true);
        api.custody('add', { p_emp: emp.value, p_item: b.item, p_kind: b.kind, p_serial: b.serial, p_value: b.value == null ? '' : String(b.value), p_date: b.given_on, p_note: b.note }).then(function (it) {
          ui.busy(go, false); var nm = (people.filter(function (x) { return x.id === emp.value; })[0] || {}).name;
          done.insertBefore(h('p', { class: 'small' }, '✓ أُضيفت «' + it.item + '» إلى ذمة ' + nm + '.'), done.firstChild);
          f.item.value = ''; f.serial.value = ''; f.value.value = ''; f.note.value = '';
          ui.toast('أُضيفت العهدة.', 'ok');
        }, function (e) { ui.busy(go, false); msg.textContent = c.errMsg(e); });
      });
      return h('div', null, h('div', { class: 'card form-grid' }, h('h3', { class: 'wide' }, 'إضافة عهدة إلى ذمة موظف'), ui.field('بحث', q), ui.field('الموظف', emp), f.fields, h('div', { class: 'wide' }, msg, go)), done,
        h('p', { class: 'muted small' }, 'تظهر لك أسماء الموظفين فقط. تُسجَّل العهدة باسمك وتراها الموارد البشرية في «ذمم الموظفين».'));
    }
    function storeGrantCard() {
      var profs = ((S.data && S.data.profiles) || []).filter(function (p) { return p && !/^(admin|hr|hrmanager|kiosk)$/.test(p.role); }).sort(function (a, b) { return String(a.full_name || a.username).localeCompare(String(b.full_name || b.username), 'ar'); });
      var sel = h('select', null, h('option', { value: '' }, 'اختر حساب المخزن'), profs.map(function (p) { return h('option', { value: p.id }, (p.full_name || p.username) + (p.perm_custody ? ' ✓' : '')); }));
      var on = h('button', { type: 'button', class: 'btn small primary' }, 'منح الصلاحية'), off = h('button', { type: 'button', class: 'btn small ghost' }, 'سحب الصلاحية');
      function set(v, b) { if (!sel.value) return; ui.busy(b, true); api.custody('grant', { p_profile: sel.value, p_on: v }).then(function () { ui.toast(v ? 'مُنحت صلاحية ذمم المخزن.' : 'سُحبت الصلاحية.', 'ok'); return c.loadData(); }).then(function () { c.renderShell('perms'); }, function (e) { ui.busy(b, false); ui.toast(c.errMsg(e), 'err'); }); }
      on.addEventListener('click', function () { set(true, on); }); off.addEventListener('click', function () { set(false, off); });
      var has = profs.filter(function (p) { return p.perm_custody; });
      return h('div', { class: 'card section' }, h('h3', null, 'صلاحية ذمم المخزن'), h('p', { class: 'small' }, 'الحساب الممنوح يضيف عهدة لذمة أي موظف ويرى الأسماء فقط. ', has.length ? 'لديهم الصلاحية: ' + has.map(function (p) { return p.full_name || p.username; }).join('، ') : 'لا أحد لديه الصلاحية الآن.'),
        h('div', { class: 'actions' }, sel, on, off));
    }
    // ===================== تنبيه منو لم يحضر =====================
    // بعد بداية دوام كل موظف بمهلة (الإعدادات، افتراضياً 30 دقيقة): من لم يبصم ولم يسجّل حضوره من التطبيق، وليس في إجازة أو عطلة.
    // يصل للموارد البشرية فقط عن الكل، ما دام النظام مفتوحاً على الجهاز. يُفحص كل 5 دقائق، والاسم ينبّه مرة واحدة باليوم.
    var abs = { timer: null };
    function hm(t) { var m = String(t || '').match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; }
    function nowBaghdad() { var p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Baghdad', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':'); return +p[0] * 60 + +p[1]; }
    function absentNow(res) {
      var t = c.today(), st = c.settings(), grace = st.absent_grace_min == null ? 30 : Number(st.absent_grace_min) || 0, now = nowBaghdad();
      var wk = (st.weekend_days || [5]).map(Number), dow = new Date(t + 'T12:00:00').getDay(), holiday = wk.indexOf(dow) >= 0;
      var came = {}; pullToPunches(res).forEach(function (p) { came[String(p.code)] = 1; });
      var appIn = {}; ((S.data && S.data.attendance) || []).forEach(function (a) { if (a && a.check_in && (a.date === t || String(a.id || '').slice(-10) === t)) appIn[a.employee_id] = 1; });
      var onLeave = {}; (res.leaves || []).forEach(function (l) { if (l.type !== 'زمنية') onLeave[l.e] = 1; });
      c.leaves().forEach(function (l) { if (l.status === R.STATUS.approved && l.type !== 'زمنية' && l.start_date <= t && (l.end_date || l.start_date) >= t) onLeave[l.employee_id] = 1; });
      var duty = {}; dutiesOn(t).forEach(function (x) { duty[x.employee_id] = x; });
      var me = S.profile.employee_id, staff = c.isStaff();
      return (res.people || []).filter(function (x) {
        if (!x.id || x.id === me && !staff) return false;
        if (!staff && x.leader !== me) return false;
        var e = c.empById(x.id); if (!e || e.status === 'منفك') return false;
        if (onLeave[x.id] || appIn[x.id] || (x.code && came[String(x.code)])) return false;
        if (holiday && !duty[x.id]) return false;
        var start = hm(duty[x.id] ? duty[x.id].from : (e.shift_start || st.shift_morning || '09:00'));
        return start != null && now >= start + grace && now < start + 8 * 60;
      }).map(function (x) { return { id: x.id, name: x.name || name(c.empById(x.id)) }; });
    }
    // تنبيه الموظف نفسه إذا تأخر: بعد بداية دوامه بسماح التأخير من الإعدادات، ولا بصمة له ولا تسجيل حضور من التطبيق
    function lateSelf(res) {
      var me = S.profile.employee_id, e = c.empById(me), t = c.today(), st = c.settings(); if (!e || c.isStaff()) return;
      var x = (res.people || []).filter(function (p) { return p.id === me; })[0] || { id: me, code: null };
      var came = pullToPunches(res).some(function (p) { return x.code && String(p.code) === String(x.code); });
      var appIn = ((S.data && S.data.attendance) || []).some(function (a) { return a && a.employee_id === me && a.check_in && (a.date === t || String(a.id || '').slice(-10) === t); });
      var leave = c.leaves().some(function (l) { return l.employee_id === me && l.status === R.STATUS.approved && l.type !== 'زمنية' && l.start_date <= t && (l.end_date || l.start_date) >= t }) || (res.leaves || []).some(function (l) { return l.e === me && l.type !== 'زمنية'; });
      var duty = dutiesOn(t).filter(function (d) { return d.employee_id === me; })[0], wk = (st.weekend_days || [5]).map(Number), holiday = wk.indexOf(new Date(t + 'T12:00:00').getDay()) >= 0;
      var bar = document.getElementById('late-bar');
      var start = hm(duty ? duty.from : (e.shift_start || st.shift_morning || '09:00')), grace = st.late_grace_min == null ? 10 : Number(st.late_grace_min) || 0, now = nowBaghdad();
      if (came || appIn || leave || (holiday && !duty) || start == null || now < start + grace || now >= start + 8 * 60) { if (bar) bar.remove(); return; }
      var hhmm = (duty ? duty.from : (e.shift_start || st.shift_morning || '09:00')).slice(0, 5), late = now - start;
      if (!bar) { bar = h('div', { id: 'late-bar', class: 'upd-bar abs-bar', role: 'alert' }); document.body.appendChild(bar); }
      var go = h('button', { type: 'button', class: 'btn small primary', onclick: function () { c.renderShell('attendance'); } }, 'تسجيل الحضور'), hide = h('button', { type: 'button', class: 'btn small ghost', 'aria-label': 'إخفاء', onclick: function () { bar.remove(); } }, '✕');
      ui.mount(bar, [h('strong', null, '⏰ لم يُسجَّل حضورك اليوم بعد. '), 'بداية دوامك ' + hhmm + '، ومضى عليها ' + late + ' دقيقة. إذا بصمت للتو فقد يتأخر ظهور البصمة دقيقة. ', go, hide]);
      var key = 'hr.late.' + t;
      if (!localStorage.getItem(key)) {
        try { localStorage.setItem(key, '1'); } catch (er) {}
        if (HR.sound) HR.sound.play('note');
        if (window.Notification && Notification.permission === 'granted') { try { new Notification('تأخرت عن الدوام', { body: 'لم يُسجَّل حضورك اليوم بعد. بداية دوامك ' + hhmm + '.', icon: 'img/mark-192.png', tag: 'hr-late' }); } catch (er) {} }
      }
    }
    function absCheck() {
      var r = c.role(); if (!S.profile || !S.profile.employee_id && !c.isStaff()) return;
      var t = c.today(), watch = c.isStaff(); // تنبيه «لم يحضر» للموارد البشرية فقط
      api.bioGet(t, t).then(function (res) {
        if (S.profile.employee_id && !c.isStaff()) lateSelf(res || {});
        if (!watch) return;
        var bar = document.getElementById('abs-bar'), cfg = (res && res.cfg) || {}, ls = cfg.last_sync ? new Date(cfg.last_sync) : null;
        // إذا لم تصل بصمات BioTime (برنامج الربط لا يعمل) تصير القائمة كل الموظفين، فنعرض السبب بدل قائمة مضللة
        if (!ls || Date.now() - ls.getTime() > 60 * 60 * 1000) {
          if (!bar) { bar = h('div', { id: 'abs-bar', class: 'upd-bar abs-bar', role: 'status' }); document.body.appendChild(bar); }
          var why = ls ? 'آخر بصمات وصلت من BioTime قبل أكثر من ساعة (' + ls.toLocaleTimeString('ar-IQ', { timeZone: 'Asia/Baghdad', hour: '2-digit', minute: '2-digit' }) + ').' : 'لم تصل أي بصمة من BioTime بعد، لأن برنامج الربط لم يُشغَّل على حاسبة البصمة.';
          ui.mount(bar, [h('strong', null, 'قائمة «لم يحضروا» متوقفة: '), why + ' شغّل برنامج الربط لتظهر القائمة صحيحة. ', h('button', { type: 'button', class: 'btn small primary', onclick: function () { c.renderShell('bio'); } }, 'ربط البصمة'), h('button', { type: 'button', class: 'btn small ghost', 'aria-label': 'إخفاء', onclick: function () { bar.remove(); } }, '✕')]);
          return;
        }
        var list = absentNow(res || {}), key = 'hr.abs.' + t, seen = {};
        try { seen = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) {}
        if (!list.length) { if (bar) bar.remove(); return; }
        var fresh = list.filter(function (x) { return !seen[x.id]; });
        if (!bar) { bar = h('div', { id: 'abs-bar', class: 'upd-bar abs-bar', role: 'status' }); document.body.appendChild(bar); }
        var names = list.map(function (x) { return x.name; }), shown = names.slice(0, 6).join('، ') + (names.length > 6 ? ' و' + (names.length - 6) + ' غيرهم' : '');
        var open = h('button', { type: 'button', class: 'btn small primary', onclick: function () { c.renderShell('teambio'); } }, 'بصمات اليوم'), hide = h('button', { type: 'button', class: 'btn small ghost', 'aria-label': 'إخفاء', onclick: function () { bar.remove(); } }, '✕');
        var now = new Date(), waTxt = 'لم يحضروا بعد — ' + dayName(t) + ' ' + dmy(t) + ' الساعة ' + now.toLocaleTimeString('ar-IQ', { timeZone: 'Asia/Baghdad', hour: '2-digit', minute: '2-digit' }) + ' (' + list.length + '):\n' + list.map(function (x, i) { return (i + 1) + '. ' + x.name; }).join('\n') + '\n— الموارد البشرية';
        var wa = h('a', { class: 'btn small', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(waTxt.slice(0, 3500)) }, 'إرسال على واتساب');
        ui.mount(bar, [h('strong', null, 'لم يحضروا بعد (' + list.length + '): '), shown, ' ', open, wa, hide]);
        if (fresh.length) {
          if (HR.sound) HR.sound.play('note');
          if (window.Notification && Notification.permission === 'granted') { try { new Notification('لم يحضروا بعد: ' + fresh.length, { body: fresh.map(function (x) { return x.name; }).slice(0, 8).join('، '), icon: 'img/mark-192.png', tag: 'hr-abs' }); } catch (e) {} }
          fresh.forEach(function (x) { seen[x.id] = 1; }); try { localStorage.setItem(key, JSON.stringify(seen)); } catch (e) {}
        }
      }, function () {});
    }
    // فتح الموقع فوراً عند فتح النظام في وقت الدوام (للموظف والقائد)، فيكون جاهزاً لتسجيل الحضور
    function locPrompt() {
      if (!S.profile || !S.profile.employee_id || c.isStaff() || !navigator.geolocation) return;
      var e = c.empById(S.profile.employee_id), st = c.settings(), start = hm((e && e.shift_start) || st.shift_morning || '09:00'), now = nowBaghdad();
      if (e && e.no_location) return; // معفى من الموقع
      if (start == null || now < start - 60 || now > start + 9 * 60) return;
      function bar(txt) {
        var b = document.getElementById('loc-bar'); if (!txt) { if (b) b.remove(); return; }
        if (!b) { b = h('div', { id: 'loc-bar', class: 'upd-bar abs-bar', role: 'alert' }); document.body.appendChild(b); }
        var again = h('button', { type: 'button', class: 'btn small primary', onclick: ask }, 'تفعيل الموقع');
        ui.mount(b, ['📍 ' + txt + ' ', again]);
      }
      function ask() {
        navigator.geolocation.getCurrentPosition(function () { bar(''); }, function (er) {
          bar(er && er.code === 1 ? 'الموقع مرفوض. اسمح للنظام بالموقع من إعدادات المتصفح أو الهاتف، فتسجيل الحضور يحتاجه.' : 'شغّل الموقع (GPS) في الهاتف، فتسجيل الحضور يحتاجه.');
        }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
      }
      ask();
    }
    function absStart() { if (abs.timer) return; setTimeout(locPrompt, 1500); setTimeout(absCheck, 4000); abs.timer = setInterval(absCheck, 5 * 60 * 1000); }
    // ===================== متابعة الدوام والطلعات بنبضات الموقع =====================
    // تعمل فقط حين تسمح القاعدة: بعد تسجيل الحضور حتى نهاية الدوام، أو أثناء طلعة معتمدة. الموظف يرى شريطاً واضحاً طوال المتابعة.
    var trk = { timer: null, ping: null, win: null };
    function trkStop() { clearInterval(trk.ping); trk.ping = null; trk.win = null; var b = document.getElementById('trk-bar'); if (b) b.remove(); }
    function trkBar(w) {
      var b = document.getElementById('trk-bar');
      if (!b) { b = h('div', { id: 'trk-bar', class: 'trk-bar', role: 'status' }); document.body.appendChild(b); }
      ui.mount(b, '📍 ' + (w.reason === 'trip' ? 'متابعة الطلعة' + (w.district ? ' إلى ' + w.district : '') : 'متابعة الدوام') + ' شغّالة حتى ' + String(w.until || '').slice(11) + '. يرى موقعك قائد فريقك والموارد البشرية فقط، وتتوقف تلقائياً.');
    }
    function trkSend() {
      if (!navigator.geolocation || !trk.win) return;
      navigator.geolocation.getCurrentPosition(function (pos) {
        var mock = !!(pos.mocked || pos.coords.mocked || pos.coords.isMock || pos.isFromMockProvider);
        api.trk('ping', { p_lat: pos.coords.latitude, p_lng: pos.coords.longitude, p_acc: pos.coords.accuracy, p_mock: mock }).then(function (r) {
          if (r && r.stop) return trkStop();
          var b = document.getElementById('trk-bar');
          if (r && r.ok === false && r.error && b) { b.classList.add('bad'); ui.mount(b, '⚠️ ' + r.error); if (HR.sound) HR.sound.play('note'); }
          else if (b && b.classList.contains('bad') && r && r.ok) { b.classList.remove('bad'); trkBar(trk.win); }
        }, function () {});
      }, function () {}, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    }
    function trkCheck() {
      if (!S.profile || !S.profile.employee_id) return;
      api.trk('window', {}).then(function (w) {
        S.trkReady = true;
        if (!w) return trkStop();
        trk.win = w; trkBar(w);
        if (!trk.ping) { trkSend(); trk.ping = setInterval(trkSend, 2 * 60 * 1000); }
      }, function () { S.trkReady = false; });
    }
    function trkStart() { if (trk.timer) return; trkCheck(); trk.timer = setInterval(trkCheck, 60 * 1000); }
    function ago(at) { var m = Math.round((Date.now() - new Date(at).getTime()) / 60000); return m < 1 ? 'الآن' : m < 60 ? 'قبل ' + m + ' دقيقة' : 'قبل ' + Math.floor(m / 60) + ' ساعة'; }
    function viewTrack() {
      var box = h('div', { class: 'map', id: 'trk-map' }), list = h('div'), m = null, layer = null, pins = {}, mode = 'now', fitted = false, lastAt = {};
      var stamp = h('span', { class: 'muted small live-stamp' }, '');
      function base() {
        ui.loadCss('vendor/leaflet/leaflet.css');
        return ui.loadScript('vendor/leaflet/leaflet.js').then(function () {
          var L = window.L; L.Icon.Default.imagePath = 'vendor/leaflet/images/';
          if (!m) { m = L.map(box).setView([36.3548, 43.1008], 10); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap', referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(m); }
          if (!layer) layer = L.layerGroup().addTo(m);
          return L;
        });
      }
      function pulseIcon(L, x, fresh) {
        var first = (name(c.empById(x.employee_id)) || '').split(' ')[0];
        return L.divIcon({ className: 'trk-pin' + (x.reason === 'trip' ? ' trip' : '') + (fresh ? ' fresh' : ''), iconSize: [22, 22], iconAnchor: [11, 11],
          html: '<span class="dot"></span><span class="ring"></span><b>' + first.replace(/[&<>"']/g, function (ch) { return '&#' + ch.charCodeAt(0) + ';'; }) + '</b>' });
      }
      function showNow() {
        mode = 'now';
        api.trk('now', {}).then(function (rows) {
          rows = rows || [];
          if (!document.body.contains(box)) return;
          base().then(function (L) {
            var seen = {}, pts = [];
            rows.forEach(function (x) {
              var id = x.employee_id, ll = [x.lat, x.lng], fresh = lastAt[id] && lastAt[id] !== x.at; seen[id] = 1; pts.push(ll); lastAt[id] = x.at;
              var pop = name(c.empById(id)) + ' · ' + (x.reason === 'trip' ? 'طلعة' : 'دوام') + ' · ' + ago(x.at);
              if (pins[id]) { pins[id].setLatLng(ll); pins[id].setIcon(pulseIcon(L, x, fresh)); pins[id].setPopupContent(pop); }
              else pins[id] = L.marker(ll, { icon: pulseIcon(L, x, false) }).addTo(layer).bindPopup(pop);
            });
            Object.keys(pins).forEach(function (id) { if (!seen[id]) { layer.removeLayer(pins[id]); delete pins[id]; } });
            if (pts.length && !fitted) { m.fitBounds(pts, { padding: [30, 30], maxZoom: 14 }); fitted = true; }
            setTimeout(function () { m.invalidateSize(); }, 200);
          });
          stamp.textContent = '● مباشر · آخر تحديث ' + new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          ui.mount(list, rows.length ? table(['الموظف', 'آخر نبضة', 'السبب', ''], rows.map(function (x) {
            var b = h('button', { type: 'button', class: 'btn small' }, 'المسار اليوم');
            b.addEventListener('click', function () { showPath(x.employee_id); });
            return h('tr', null, h('td', null, name(c.empById(x.employee_id))), h('td', null, ago(x.at)), h('td', null, x.reason === 'trip' ? 'طلعة' : 'دوام'), h('td', null, b));
          })) : h('p', { class: 'muted' }, 'لا أحد تحت المتابعة الآن. تبدأ المتابعة بعد تسجيل الحضور، أو مع بداية طلعة معتمدة.'));
        }, function (e) { ui.mount(list, h('p', { class: 'muted' }, c.errMsg(e))); });
      }
      var pathLine = null;
      function showPath(emp) {
        mode = 'path';
        api.trk('path', { p_emp: emp }).then(function (pts) {
          pts = pts || [];
          base().then(function (L) {
            Object.keys(pins).forEach(function (id) { layer.removeLayer(pins[id]); delete pins[id]; }); if (pathLine) layer.removeLayer(pathLine);
            var ll = pts.map(function (x) { return [x.lat, x.lng]; });
            if (ll.length) { pathLine = L.polyline(ll, { color: '#0e5a6b', weight: 4 }).addTo(layer); pins[emp] = L.marker(ll[ll.length - 1], { icon: pulseIcon(L, pts[pts.length - 1], false) }).addTo(layer).bindPopup(name(c.empById(emp)) + ' · ' + ago(pts[pts.length - 1].at)).openPopup(); m.fitBounds(ll, { padding: [30, 30], maxZoom: 15 }); }
          });
        }, function (e) { ui.toast(c.errMsg(e), 'err'); });
      }
      // تحديث فوري مع كل نبضة تصل (عبر الاتصال المباشر)، وتحديث احتياطي كل 30 ثانية
      var due = null, last = 0;
      function kick() {
        if (!document.body.contains(box)) { window.removeEventListener('hr-live-track', kick); clearInterval(tick); return; }
        if (due) return;
        due = setTimeout(function () { due = null; last = Date.now(); if (mode === 'now') showNow(); }, Math.max(300, last + 3000 - Date.now()));
      }
      window.addEventListener('hr-live-track', kick);
      var tick = setInterval(kick, 30000);
      var again = h('button', { type: 'button', class: 'btn small' }, 'كل الفريق الآن'); again.addEventListener('click', function () { if (pathLine) { layer.removeLayer(pathLine); pathLine = null; } fitted = false; showNow(); });
      // المواقع المرفوضة (مزيف، قفزة، دقة ضعيفة، خارج الموقع) خلال آخر 7 أيام: للموارد البشرية فقط
      var flagsBox = c.isStaff() ? h('div', { class: 'card section' }, h('p', { class: 'muted' }, 'جارٍ تحميل المواقع المرفوضة...')) : null;
      if (flagsBox) {
        var RS = { mock: 'برنامج موقع مزيف', jump: 'قفزة غير طبيعية', acc0: 'دقة غير طبيعية', accuracy: 'إشارة ضعيفة', outside: 'خارج موقع العمل', face: 'الوجه لا يطابق', origin: 'من غير التطبيق الرسمي', noface: 'بلا بصمة وجه', nosite: 'لا موقع عمل', holiday: 'يوم عطلة', limit: 'محاولات كثيرة', closed: 'خارج وقت البصمة' };
        api.trk('flags', {}).then(function (rows) {
          rows = (rows || []).map(function (x) { var nd = x.new_data || {}; return { at: x.at, emp: nd.employee_id || x.row_id, kind: x.action === 'TRK_FAIL' ? 'نبضة متابعة' : 'تسجيل حضور', reason: x.reason || nd.reason, nd: nd }; });
          var fake = rows.filter(function (r) { return /^(mock|jump|acc0)$/.test(r.reason); });
          ui.mount(flagsBox, [h('h3', null, 'المواقع المرفوضة خلال 7 أيام (' + rows.length + ')'), h('p', { class: 'small' }, 'منها مشبوهة بالتزييف: ', h('strong', null, String(fake.length))),
            rows.length ? table(['الوقت', 'الموظف', 'النوع', 'السبب', 'التفاصيل'], rows.slice(0, 100).map(function (r) {
              var d = []; if (r.nd.dist != null) d.push('يبعد ' + r.nd.dist + ' م'); if (r.nd.acc != null) d.push('دقة ±' + Math.round(r.nd.acc) + ' م'); if (r.nd.kmh) d.push(r.nd.kmh + ' كم/س');
              return h('tr', { class: /^(mock|jump|acc0)$/.test(r.reason) ? 'row-bad' : '' }, h('td', null, r.at ? new Date(r.at).toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad', dateStyle: 'short', timeStyle: 'short' }) : ''), h('td', null, name(c.empById(r.emp)) || '—'), h('td', null, r.kind), h('td', null, RS[r.reason] || r.reason || ''), h('td', { class: 'small' }, d.join('، ')));
            })) : h('p', { class: 'muted' }, 'لا مواقع مرفوضة.'),
            h('p', { class: 'muted small' }, 'الإشارة الضعيفة جداً في نبضات المتابعة تُتجاهل ولا تُحسب غشاً. في تسجيل الحضور، الإشارة الأضعف من حد الإعدادات تُرفض ويُطلب من الموظف إعادة المحاولة.')]);
        }, function (e) { ui.mount(flagsBox, h('p', { class: 'muted' }, c.errMsg(e))); });
      }
      setTimeout(showNow, 0);
      return h('div', null, h('div', { class: 'actions' }, again, stamp), box, list, flagsBox,
        h('p', { class: 'muted small' }, 'تتحرك النقاط على الخريطة فوراً مع كل نبضة موقع تصل (نحو كل دقيقتين لكل موظف). المتابعة أثناء الدوام بعد تسجيل الحضور، وأثناء الطلعات المعتمدة فقط. قائد الفريق يرى فريقه، والموارد البشرية الكل. تُحذف النبضات بعد 30 يوماً. من المتصفح قد تتوقف النبضات إذا أُغلقت الصفحة أو قُفل الهاتف.'));
    }

    // ===================== طلب طلعة خارج الموصل: القائد يقدّم ← المسؤول المباشر ← الموارد البشرية =====================
    var NINEVEH_Q = ['الحمدانية', 'تلكيف', 'تلعفر', 'سنجار', 'الشيخان', 'الحضر', 'البعاج', 'مخمور', 'عقرة'];
    var NINEVEH_N = ['برطلة', 'بعشيقة', 'النمرود', 'القوش', 'حمام العليل', 'القيارة', 'الشورة', 'ربيعة', 'زمار', 'وانة', 'القحطانية', 'الشمال', 'الكسك', 'المحلبية', 'العياضية', 'فايدة', 'بردرش', 'بادوش', 'القيروان', 'زيلكان', 'اسكي كلك'];
    function isDriver(e) { return !!e && /سائق|سايق|صايق/.test([e.job_title, e.actual_role, e.team_role].join(' ')); }
    var NINEVEH_T = ['الحمدانية', 'تلكيف', 'تلعفر', 'سنجار', 'الشيخان', 'الحضر', 'البعاج', 'مخمور', 'عقرة', 'برطلة', 'بعشيقة', 'النمرود', 'القوش', 'حمام العليل', 'القيارة', 'الشورة', 'ربيعة', 'زمار', 'وانة', 'القحطانية', 'الشمال', 'الكسك', 'المحلبية', 'العياضية', 'فايدة', 'بردرش'];
    function tripStage(t) {
      if (t.status === R.STATUS.approved) return 'معتمدة';
      if (t.status === R.STATUS.rejected) return 'مرفوضة';
      if (t.mgr_status === 'موافق') return 'لدى الموارد البشرية';
      var te = c.empById(t.employee_id) || {};
      if (!t.lead_status && te.team_leader_id && te.team_leader_id !== te.id) return 'لدى قائد الفريق';
      return 'لدى المسؤول المباشر';
    }
    function viewTripRequests() {
      var r = c.role(), me = S.profile.employee_id, staff = c.isStaff(), box = h('div', null, h('p', { class: 'muted' }, 'جارٍ التحميل...')), form = null;
      var meE = c.empById(me), iDrive = !staff && isDriver(meE);
      if (r === 'leader' || iDrive) {
        // الطلعة الخارجية تُقدَّم عن طريق السائق: السائق يقدّمها باسمه، والقائد يختار سائق الفريق
        var team = act().filter(function (e) { return e.id !== me && (r === 'leader' ? e.team_leader_id === me : (meE && e.team_leader_id === meE.team_leader_id)); }).sort(function (a, b) { return name(a).localeCompare(name(b), 'ar'); });
        if (r === 'leader') team.unshift(meE || { id: me, full_name: S.profile.full_name });
        var drivers = r === 'leader' ? team.filter(isDriver) : [meE || { id: me, full_name: S.profile.full_name }];
        if (!drivers.length) drivers = team;
        var emp = ui.select(drivers.map(function (e) { return { value: e.id, label: name(e) }; }), drivers[0] && drivers[0].id); if (iDrive) emp.disabled = true;
        var dist = h('select', null, h('optgroup', { label: 'الأقضية' }, NINEVEH_Q.map(function (x) { return h('option', { value: x }, 'قضاء ' + x); })), h('optgroup', { label: 'النواحي' }, NINEVEH_N.map(function (x) { return h('option', { value: x }, 'ناحية ' + x); })));
        dist.value = 'تلكيف';
        var dl = h('datalist', { id: 'dl-trip-comp' }, act().filter(function (e) { return e.id !== me; }).map(function (e) { return h('option', { value: name(e) }); }));
        var c1 = h('input', { type: 'text', list: 'dl-trip-comp', maxlength: 60, placeholder: 'اسم المرافق الأول' }), c2 = h('input', { type: 'text', list: 'dl-trip-comp', maxlength: 60, placeholder: 'اسم المرافق الثاني (اختياري)' });
        var compOf = function (v) { v = R.cleanText(v); if (!v) return null; var hit = act().filter(function (e) { return name(e) === v; })[0]; return hit ? hit.id : v; };
          var purpose = h('input', { type: 'text', maxlength: 200, placeholder: 'مثل: تنصيب مشتركين جدد' }), d1 = h('input', { type: 'date', value: c.today() }), d2 = h('input', { type: 'date', value: c.today() }),
          t1 = h('input', { type: 'time', value: '09:00' }), t2 = h('input', { type: 'time', value: '15:00' }),
          msg = h('div', { class: 'form-msg', role: 'alert' }), go = h('button', { type: 'button', class: 'btn primary' }, 'إرسال الطلب');
        // نوع السيارة: سيارة الشركة أو سيارة شخصية لأحد أعضاء الفريق (معلوماتها تُملأ فقط إذا وُجدت سيارة)
        var ctype = ui.select([{ value: 'personal', label: 'سيارة شخصية' }, { value: 'company', label: 'سيارة الشركة' }, { value: '', label: 'بدون سيارة' }], 'personal');
        var cowner = ui.select(team.map(function (e) { return { value: e.id, label: name(e) }; }), me), cmodel = h('input', { type: 'text', maxlength: 40, placeholder: 'مثل: كيا ريو' }),
          cplate = h('input', { type: 'text', maxlength: 12, dir: 'ltr', inputmode: 'numeric', placeholder: '12345' }), ccolor = h('input', { type: 'text', maxlength: 20 });
        var mineCar = ((S.data && S.data.vehicles) || []).filter(function (v) { return v.employee_id === me; })[0];
        function fillMine() { var v = cowner.value === me ? mineCar : null; if (v) { cmodel.value = v.model || ''; cplate.value = v.plate_number || ''; ccolor.value = v.color || ''; } }
        cowner.addEventListener('change', fillMine); fillMine();
        var cphoto = null, cpf = h('input', { type: 'file', accept: 'image/*', capture: 'environment' }), cpv = h('span', { class: 'trip-car-thumb' });
        cpf.addEventListener('change', function () { var f = cpf.files[0]; if (!f) return; ui.compressImage(f, 250000).then(function (u) { cphoto = u; var im = h('img', { alt: 'صورة السيارة' }); im.src = u; ui.mount(cpv, im); }, function (e) { ui.toast(c.errMsg(e), 'err'); }); });
        var carBox = h('div', { class: 'form-grid wide' }, ui.field('صاحب السيارة', cowner), ui.field('نوع السيارة', cmodel), ui.field('رقم السيارة', cplate), ui.field('اللون', ccolor), ui.field('صورة السيارة (اختياري)', h('div', null, cpf, cpv)));
        ctype.addEventListener('change', function () { carBox.hidden = !ctype.value; cowner.parentNode.hidden = ctype.value !== 'personal'; });
        go.addEventListener('click', function () {
          msg.textContent = '';
          if (R.cleanText(purpose.value).length < 3) { msg.textContent = 'اكتب غرض الطلعة.'; return; }
          var comps = [compOf(c1.value), compOf(c2.value)].filter(Boolean);
          if (!comps.length) { msg.textContent = 'اكتب اسم مرافق واحد على الأقل (مرافق أو مرافقان).'; return; }
          if (comps.length === 2 && comps[0] === comps[1]) { msg.textContent = 'المرافقان نفس الشخص.'; return; }
          if (d2.value && d2.value < d1.value) { msg.textContent = 'تاريخ العودة قبل تاريخ الذهاب.'; return; }
          var car = null;
          if (ctype.value) {
            var plate = R.cleanText(cplate.value), model = R.cleanText(cmodel.value);
            if (ctype.value === 'personal' && (!model || !/^[0-9٠-٩]{1,8}$/.test(plate))) { msg.textContent = 'للطلعة بسيارة شخصية: اكتب نوع السيارة ورقمها بالأرقام.'; return; }
            car = { car_type: ctype.value, car_owner_id: ctype.value === 'personal' ? cowner.value : '', car_model: model, car_plate: plate, car_color: R.cleanText(ccolor.value) };
            car.notes = (ctype.value === 'personal' ? 'سيارة شخصية: ' + name(c.empById(cowner.value)) : 'سيارة الشركة') + (model ? ' · ' + model : '') + (car.car_color ? ' ' + car.car_color : '') + (plate ? ' · رقم ' + plate : '');
            if (ctype.value === 'personal' && cowner.value === me && mineCar && mineCar.id) car.vehicle_id = mineCar.id;
            if (cphoto) car.car_photo = cphoto;
          }
          ui.busy(go, true);
          api.tripSubmit(Object.assign({ employee_id: emp.value, driver_id: emp.value, destination: NINEVEH_Q.indexOf(dist.value) >= 0 ? 'قضاء' : 'ناحية', district: dist.value, purpose: R.cleanText(purpose.value), start_date: d1.value, end_date: d2.value || d1.value, start_time: t1.value, end_time: t2.value,
            companions: comps }, car || {}))
            .then(function () { ui.toast('أُرسل طلب الطلعة إلى المسؤول المباشر.', 'ok'); c.renderShell('triprq'); }, function (e) { ui.busy(go, false); msg.textContent = c.errMsg(e); });
        });
        form = h('div', { class: 'card form-grid section' }, h('h3', { class: 'wide' }, 'طلب طلعة خارج الموصل'), ui.field('السائق (مقدّم الطلعة)', emp), ui.field('الوجهة (قضاء أو ناحية)', dist), ui.field('الغرض', purpose, { wide: true }),
          ui.field('تاريخ الذهاب', d1), ui.field('تاريخ العودة', d2), ui.field('وقت الخروج', t1), ui.field('وقت العودة', t2), ui.field('المرافق الأول', c1), ui.field('المرافق الثاني', c2), dl,
          ui.field('السيارة', ctype), carBox,
          h('p', { class: 'muted small wide' }, 'يمر الطلب على قائد الفريق ثم المسؤول المباشر ثم الموارد البشرية. بعد الاعتماد تبدأ متابعة الطلعة تلقائياً في وقتها.'), h('div', { class: 'wide' }, msg, go));
      }
      api.tripList(null).then(function (list) {
        list = (list || []).filter(function (t) { return t.requested_by !== undefined || true; });
        function mine(t) { // هل الطلب بانتظاري الآن؟
          if (t.status !== R.STATUS.pending) return false;
          if (staff) return true; // الموارد البشرية تعتمد في أي مرحلة نيابةً عن القائد والمسؤول المباشر
          var te = c.empById(t.employee_id) || {};
          if (r === 'leader' && te.team_leader_id === me && te.id !== me) return !t.lead_status && !t.mgr_status;
          if (r === 'manager') return !t.mgr_status && (t.lead_status === 'موافق' || !te.team_leader_id || te.team_leader_id === te.id);
          return false;
        }
        var wait = list.filter(mine), rest = list.filter(function (t) { return !mine(t); });
        function row(t, act0) {
          return h('tr', null, h('td', null, ui.fmtDateAr(t.start_date) + (t.end_date && t.end_date !== t.start_date ? ' ← ' + ui.fmtDateAr(t.end_date) : '')), h('td', null, t.district || ''), h('td', null, name(c.empById(t.employee_id))),
            h('td', null, t.purpose || ''), h('td', null, (t.companions || []).map(function (id) { var e = c.empById(id); return e ? name(e) : String(id).length < 40 && !/^[0-9a-f-]{20,}$/.test(id) ? id : ''; }).filter(Boolean).join('، ')), h('td', null, t.notes || '', t.car_photo && /^data:image\//.test(t.car_photo) ? h('span', { class: 'trip-car-thumb' }, ' ', (function () { var im = h('img', { alt: 'صورة السيارة', loading: 'lazy' }); im.src = t.car_photo; im.addEventListener('click', function () { im.classList.toggle('big'); }); return im; })()) : null),
            h('td', null, h('span', { class: 'pill ' + (t.status === R.STATUS.approved ? 'ok' : t.status === R.STATUS.rejected ? 'bad' : 'wait') }, tripStage(t))), h('td', null, act0 || null));
        }
        function decide(t) {
          var d = h('div', { class: 'actions' });
          [['موافقة', true], ['رفض', false]].forEach(function (x) {
            var b = h('button', { type: 'button', class: 'btn small' + (x[1] ? ' primary' : ' ghost') }, x[0]);
            b.addEventListener('click', function () {
              var note = x[1] ? '' : window.prompt('سبب الرفض (اختياري):', ''); if (note === null) return;
              ui.busy(b, true);
              api.tripDecide(t.id, x[1], note || '').then(function () { ui.toast(x[1] ? 'تمت الموافقة.' : 'رُفض الطلب.', 'ok'); c.renderShell('triprq'); }, function (e) { ui.busy(b, false); ui.toast(c.errMsg(e), 'err'); });
            });
            d.appendChild(b);
          });
          return d;
        }
        var head = ['التاريخ', 'الوجهة', 'المسؤول', 'الغرض', 'المرافقون', 'السيارة', 'المرحلة', ''];
        ui.mount(box, [wait.length ? [h('h2', null, 'بانتظار موافقتك (' + wait.length + ')'), table(head, wait.map(function (t) { return row(t, decide(t)); }))] : null,
          h('h2', null, 'طلبات الطلعات'), rest.length ? table(head, rest.map(function (t) { return row(t); })) : h('p', { class: 'muted' }, 'لا طلبات طلعات بعد.')]);
      }, function (e) { ui.mount(box, h('p', { class: 'muted' }, /hr_trip_list|function|does not exist|Could not find/i.test(String(e && e.message)) ? 'طلبات الطلعات تحتاج تفعيل دوالها في القاعدة بموافقة الموارد البشرية.' : c.errMsg(e))); });
      return h('div', null, form, box);
    }
    function probeTrips() { api.tripList(c.today()).then(function () { if (!S.tripReady) { S.tripReady = true; if (document.querySelector('.shell') && !document.querySelector('.editing, .editing-soft')) c.renderShell(S.view); } }, function () { S.tripReady = false; }); }

    return { expiryItems: expiryItems, expiryCard: expiryCard, viewAlerts: viewAlerts, employeePanels: employeePanels, warnNote: warnNote,
      viewUniform: viewUniform, viewPayroll: viewPayroll, viewCoverage: viewCoverage, viewDashboard: viewDashboard, viewProbation: viewProbation, viewExits: viewExits, payRows: payRows, viewTraining: viewTraining, viewEom: viewEom, eomBanner: eomBanner, viewOrders: viewOrders, custodyForClearance: custodyForClearance, viewAudit: viewAudit, viewEmpDb: viewEmpDb, viewPermissions: viewPermissions, viewAuditLog: viewAuditLog, viewHelp: viewHelp, reportProblem: reportProblem, viewPlanDesigns: viewPlanDesigns, viewOccasions: viewOccasions, myGreeting: myGreeting, viewPurchases: viewPurchases, viewCirculars: viewCirculars, viewSwaps: viewSwaps, viewFeedback: viewFeedback, viewToSign: viewToSign, viewCustody: viewCustody, viewMyCustody: viewMyCustody, viewBio: viewBio, viewWarnings: viewWarnings, hrBoard: hrBoard, viewOnboarding: viewOnboarding, viewArchive: viewArchive, viewTeamBio: viewTeamBio, viewOrg: viewOrg, viewDevices: viewDevices, viewAccounts: viewAccounts, viewAdvances: viewAdvances, advWatch: advWatch, viewTrack: viewTrack, trkStart: trkStart, trkStop: trkStop, viewTripRequests: viewTripRequests, probeTrips: probeTrips, absStart: absStart, absCheck: absCheck, announceConfirm: announceConfirm, announceWelcome: announceWelcome, probeStore: probeStore, viewStore: viewStore, storeGrantCard: storeGrantCard, isGuard: isGuard, guardCard: guardCard, isDriver: isDriver, isBackOffice: isBackOffice, viewOvertime: viewOvertime };
  };
})();
