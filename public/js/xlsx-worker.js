// قراءة ملفات Excel/CSV داخل عامل منفصل: أي ملف مصنوع خصيصاً لاستغلال ثغرات مكتبة القراءة لا يصل إلى الصفحة نفسها،
// ولا يستطيع تجميدها (الصفحة توقف العامل بعد 20 ثانية). لا يُعاد إلا جدول نصوص بسيط.
/* global XLSX */
importScripts('../vendor/xlsx/xlsx.full.min.js');
self.onmessage = function (ev) {
  try {
    var d = ev.data || {}, wb = d.text != null ? XLSX.read(String(d.text), { type: 'string', raw: true }) : XLSX.read(new Uint8Array(d.buf), { type: 'array' });
    var all = [];
    wb.SheetNames.slice(0, 20).forEach(function (n) { all = all.concat(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, dateNF: 'yyyy-mm-dd hh:mm:ss', defval: '' })); });
    var rows = all.slice(0, 200000).map(function (r) { return Array.prototype.slice.call(r || [], 0, 60).map(function (v) { return v == null ? '' : String(v).slice(0, 200); }); });
    self.postMessage({ ok: true, rows: rows });
  } catch (e) { self.postMessage({ ok: false }); }
};
