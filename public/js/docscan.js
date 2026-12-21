// ماسح المستمسكات: قصّ الوثيقة تلقائياً وتحسين وضوحها، ثم قراءة البيانات (رقم السيارة، الاسم، تواريخ الانتهاء).
// القراءة تقريبية: نملأ الحقول الفارغة فقط ونطلب من الموظف المراجعة.
(function () {
  'use strict';
  function loadImage(file) {
    return new Promise(function (res, rej) {
      if (!file || !/^image\//.test(file.type)) return rej(new Error('اختر صورة للوثيقة.'));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); res(img); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('تعذّرت قراءة الصورة.')); };
      img.src = url;
    });
  }
  // قصّ تلقائي: نقارن كل بكسل بلون الخلفية عند الحواف، ونأخذ المستطيل الذي فيه الوثيقة
  function autoCrop(img) {
    var k = Math.min(1, 1600 / Math.max(img.width, img.height));
    var W = Math.round(img.width * k), H = Math.round(img.height * k);
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H);
    var d = x.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H), i;
    for (i = 0; i < W * H; i++) g[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) | 0;
    var bg = 0, n = 0, t;
    for (t = 0; t < W; t++) { bg += g[t] + g[(H - 1) * W + t]; n += 2; }
    for (t = 0; t < H; t++) { bg += g[t * W] + g[t * W + W - 1]; n += 2; }
    bg /= n;
    var rows = new Uint32Array(H), cols = new Uint32Array(W);
    for (var y = 0; y < H; y++) for (var xx = 0; xx < W; xx++) if (Math.abs(g[y * W + xx] - bg) > 40) { rows[y]++; cols[xx]++; }
    function span(arr, len, total) { var a = 0, b = len - 1; while (a < len && arr[a] < total * 0.15) a++; while (b > a && arr[b] < total * 0.15) b--; return [a, b]; }
    var ry = span(rows, H, W), rx = span(cols, W, H);
    var cw = rx[1] - rx[0], ch = ry[1] - ry[0], area = (cw * ch) / (W * H);
    var box = area > 0.25 && area < 0.97 ? { x: Math.max(0, rx[0] - 8), y: Math.max(0, ry[0] - 8), w: Math.min(W, cw + 16), h: Math.min(H, ch + 16) } : { x: 0, y: 0, w: W, h: H };
    // تحسين: رمادي مع شدّ التباين
    var o = document.createElement('canvas'); o.width = box.w; o.height = box.h;
    var ox = o.getContext('2d'); ox.drawImage(c, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
    var im = ox.getImageData(0, 0, box.w, box.h), p = im.data, hist = new Uint32Array(256), N = box.w * box.h;
    for (i = 0; i < N; i++) { var v = (p[i * 4] * 0.299 + p[i * 4 + 1] * 0.587 + p[i * 4 + 2] * 0.114) | 0; p[i * 4] = v; hist[v]++; }
    var lo = 0, hi = 255, acc = 0; while (lo < 255 && (acc += hist[lo]) < N * 0.02) lo++; acc = 0; while (hi > 0 && (acc += hist[hi]) < N * 0.02) hi--;
    var span2 = Math.max(1, hi - lo);
    for (i = 0; i < N; i++) { var q = Math.max(0, Math.min(255, ((p[i * 4] - lo) * 255 / span2) | 0)); p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = q; }
    ox.putImageData(im, 0, 0);
    return { canvas: o, cropped: box.w !== W || box.h !== H };
  }
  function toJpeg(canvas, maxChars) {
    var q = 0.85, side = Math.max(canvas.width, canvas.height), out;
    for (var i = 0; i < 8; i++) {
      var k = Math.min(1, 1400 / side) * Math.pow(0.85, i), c = document.createElement('canvas');
      c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k);
      c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
      out = c.toDataURL('image/jpeg', q); if (out.length <= maxChars) return out; q = Math.max(0.55, q - 0.05);
    }
    throw new Error('تعذّر تصغير صورة الوثيقة.');
  }
  var workerP = null;
  function ocr(canvas) {
    if (!workerP) workerP = HR.ui.loadScript('vendor/ocr/tesseract.min.js').then(function () {
      return window.Tesseract.createWorker(['ara', 'eng'], 1, { workerPath: 'vendor/ocr/worker.min.js', corePath: 'vendor/ocr/', langPath: 'vendor/ocr/lang', workerBlobURL: false, gzip: true, cacheMethod: 'none' });
    });
    return workerP.then(function (w) { return w.recognize(canvas); }).then(function (r) { return (r && r.data && r.data.text) || ''; }, function (e) { workerP = null; throw e; });
  }
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function digits(s) { return String(s).replace(/[٠-٩]/g, function (c) { return String(AR.indexOf(c)); }); }
  function parse(text) {
    var t = digits(text), out = {};
    var dates = [];
    t.replace(/(\d{1,4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,4})/g, function (m, a, b, c) {
      var y, mo = +b, da;
      if (a.length === 4) { y = +a; da = +c; } else if (c.length === 4) { y = +c; da = +a; } else return m;
      if (y > 1990 && y < 2060 && mo >= 1 && mo <= 12 && da >= 1 && da <= 31) dates.push(y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + da).slice(-2));
      return m;
    });
    if (dates.length) out.expiry = dates.sort().pop();
    var plate = t.match(/(?:رقم\s*(?:السيارة|اللوحة|المركبة)?)\s*[:：]?\s*(\d{2,6})/) || t.match(/(?:^|\s)(\d{4,6})(?:\s|$)/m);
    if (plate) out.plate = plate[1];
    var name = t.match(/(?:اسم\s*المالك|الاسم|المالك)\s*[:：]?\s*([\u0600-\u06FF ]{6,60})/);
    if (name) out.name = name[1].replace(/\s+/g, ' ').trim().split(' ').slice(0, 5).join(' ');
    return out;
  }
  // الواجهة: حقل مسح وثيقة. onData(نتيجة) تملأ الحقول
  function scanField(label, onDone) {
    var h = HR.ui.h, state = { image: null };
    var inp = h('input', { type: 'file', accept: 'image/*', capture: 'environment' });
    var prev = h('div', { class: 'thumbs' }), st = h('div', { class: 'small muted', role: 'status' });
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0]; state.image = null; HR.ui.clear(prev);
      if (!f) return;
      st.textContent = 'جارٍ قصّ الوثيقة وتحسينها...';
      loadImage(f).then(function (img) {
        var r = autoCrop(img); state.image = toJpeg(r.canvas, 440000);
        prev.appendChild(h('img', { src: state.image, alt: label, class: 'doc' }));
        st.textContent = 'جارٍ قراءة البيانات من الوثيقة...';
        return ocr(r.canvas);
      }).then(function (text) {
        var data = parse(text); onDone(data);
        var found = [data.plate && 'الرقم', data.name && 'الاسم', data.expiry && 'تاريخ الانتهاء'].filter(Boolean);
        st.textContent = found.length ? 'قرأتُ: ' + found.join('، ') + '. راجعها قبل الإرسال.' : 'لم أتمكن من قراءة البيانات، اكتبها يدوياً. الصورة محفوظة.';
      }).catch(function (e) { st.textContent = state.image ? 'الصورة محفوظة، لكن القراءة التلقائية لم تنجح؛ اكتب البيانات يدوياً.' : ((e && e.message) || 'تعذّر المسح.'); });
    });
    var wrap = HR.ui.field(label, [inp, st, prev], { wide: true });
    wrap.getImage = function () { return state.image; };
    return wrap;
  }
  HR.docscan = { scanField: scanField, parse: parse, autoCrop: autoCrop, ocr: ocr };
})();
