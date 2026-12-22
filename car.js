"use strict";
// «معلومات سيارتي»: نعم ← معلومات السيارة + صورها (بانتظار اعتماد الموارد البشرية) / لا يوجد
{
const $ = (i) => document.getElementById(i);
const CFG = (() => { let c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {} return { url: (c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co', key: (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o' }; })();
const TOK = () => { try { return localStorage.getItem('hr.cloud.token') || ''; } catch (e) { return ''; } };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const status = (t, bad) => { $('st').textContent = t; $('st').className = 'sync' + (bad ? ' bad' : ''); };

const CLASSES = ['خصوصي', 'أجرة', 'حمل', 'حكومي', 'دراجة'];
const OWN = ['باسم الموظف', 'وكالة', 'مكاتبة', 'باسمه بدون مستند', 'صلة قرابة', 'لا توجد معلومات'];
const GOVS = ['نينوى', 'بغداد', 'البصرة', 'أربيل', 'دهوك', 'السليمانية', 'كركوك', 'صلاح الدين', 'الأنبار', 'ديالى', 'بابل', 'كربلاء', 'النجف', 'واسط', 'القادسية', 'ذي قار', 'ميسان', 'المثنى', 'حلبجة'];
const LETTERS = ['', 'أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي', 'ك', 'ل', 'م', 'ن', 'س', 'ع', 'ف', 'ص', 'ق', 'ر', 'ش', 'ت'];
const FIELDS = ['model', 'color', 'car_class', 'model_year', 'plate_number', 'plate_letter_ar', 'governorate_ar', 'owner_name_on_card', 'ownership_type', 'registration_expiry', 'license_expiry'];
const LBL = { model: 'نوع السيارة', color: 'اللون', car_class: 'الصنف', model_year: 'سنة الصنع', plate_number: 'رقم السيارة', plate_letter_ar: 'حرف اللوحة', governorate_ar: 'المحافظة', owner_name_on_card: 'صاحب السنوية', ownership_type: 'الملكية', registration_expiry: 'انتهاء السنوية', license_expiry: 'انتهاء إجازة السوق' };
const opts = (a, sel) => a.map((v) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${v ? esc(v) : '—'}</option>`).join('');
$('car_class').innerHTML = opts(CLASSES, 'خصوصي');
$('ownership_type').innerHTML = opts(OWN, 'باسم الموظف');
$('governorate_ar').innerHTML = opts(GOVS, 'نينوى');
$('plate_letter_ar').innerHTML = opts(LETTERS, '');

async function api(fn, args) {
  const r = await fetch(CFG.url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ p_token: TOK() }, args || {})) });
  const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
  if (!r.ok) {
    const m = (j && (j.message || j.error)) || txt || ('HTTP ' + r.status);
    if (/HR_AUTH|HR_WEAK|HR_2FA/.test(m)) gate(m.replace(/^.*HR_[A-Z0-9]+:\s*/, ''));
    if (/Could not find the function|PGRST202|schema cache/i.test(m)) throw new Error('الخادم لم يُحدَّث بعد.');
    throw new Error(m.replace(/^.*HR_[A-Z0-9]+:\s*/, ''));
  }
  return j;
}
function gate(msg) { $('loginGate').hidden = false; if (msg) $('gateMsg').textContent = msg; }

let INFO = null, shots = [], mode = null;
function setMode(m) {
  mode = m;
  $('bYes').setAttribute('aria-pressed', m === 'yes'); $('bNo').setAttribute('aria-pressed', m === 'no');
  $('carForm').hidden = m !== 'yes'; $('noBox').hidden = m !== 'no';
}
function fill(car) {
  if (!car) return;
  for (const k of FIELDS) if (car[k] != null && $(k)) $(k).value = car[k];
  $('has_license').checked = car.has_license === true || car.has_license === 'true';
}
function renderCur() {
  const b = $('curBox'), i = INFO; if (!i) return;
  let h = '';
  if (i.pending) h += `<p class="note wait" style="margin:0 0 10px">⏳ أرسلت معلومات سيارتك${i.pending.photos ? ' مع ' + i.pending.photos + ' صور' : ''}، وهي بانتظار اعتماد الموارد البشرية.</p>`;
  else if (i.last && i.last.status === 'rejected') h += `<p class="note wait" style="margin:0 0 10px">رُفض آخر طلب${i.last.note ? ': ' + esc(i.last.note) : ''}. صحّح المعلومات وأرسلها مرة أخرى.</p>`;
  if (i.answer === 'لا يوجد' && !i.car) h += '<p class="note none" style="margin:0">المسجّل لك: <b>لا يوجد سيارة</b></p>';
  if (i.car) {
    const c = i.car, ph = Array.isArray(c.photos) ? c.photos : [];
    h += '<h2>سيارتك المسجّلة</h2><dl class="cur">' + FIELDS.filter((k) => c[k]).map((k) => `<div><dt>${LBL[k]}:</dt><dd>${esc(c[k])}</dd></div>`).join('') + '</dl>';
    if (ph.length) h += '<div class="shots">' + ph.filter((p) => /^data:image\//.test(p.path || '')).map((p) => `<div class="shot"><img alt="${esc(p.name || 'صورة السيارة')}" src="${esc(p.path)}"></div>`).join('') + '</div>';
  }
  b.innerHTML = h; b.hidden = !h;
}
function renderShots() {
  $('shots').innerHTML = shots.map((s, i) => `<div class="shot"><img alt="صورة السيارة ${i + 1}" src="${s}"><button type="button" data-del="${i}" aria-label="حذف الصورة ${i + 1}">✕</button></div>`).join('');
  $('bShot').disabled = $('bPick').disabled = shots.length >= 4;
}
$('shots').addEventListener('click', (e) => { const i = e.target.dataset.del; if (i != null) { shots.splice(+i, 1); renderShots(); } });

// تصغير الصورة قبل الإرسال (أقصى ضلع 1280 بكسل، JPEG)
function shrink(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      let w = img.naturalWidth, h = img.naturalHeight; const m = 1280, s = Math.min(1, m / Math.max(w, h)); w = Math.round(w * s); h = Math.round(h * s);
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
      let q = 0.75, out = c.toDataURL('image/jpeg', q);
      while (out.length > 420000 && q > 0.35) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      res(out);
    };
    img.onerror = () => rej(new Error('تعذّر قراءة الصورة'));
    img.src = src;
  });
}
async function addFiles(files) {
  for (const f of files) {
    if (shots.length >= 4) break;
    if (!/^image\//.test(f.type || 'image/')) continue;
    const url = URL.createObjectURL(f);
    try { shots.push(await shrink(url)); } catch (e) { $('err').textContent = e.message; } finally { URL.revokeObjectURL(url); }
  }
  renderShots();
}
$('fCam').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
$('fPick').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
$('bPick').addEventListener('click', () => $('fPick').click());

// الكاميرا: على الموبايل تفتح كاميرا الجهاز مباشرة، وعلى الحاسبة كاميرا الويب
const touch = matchMedia('(pointer: coarse)').matches;
let stream = null;
async function openCam() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
    $('vid').srcObject = stream; $('cam').hidden = false;
  } catch (e) { $('fCam').click(); }
}
function closeCam() { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; $('cam').hidden = true; }
$('bShot').addEventListener('click', () => { if (touch || !navigator.mediaDevices?.getUserMedia) $('fCam').click(); else openCam(); });
$('bCamClose').addEventListener('click', closeCam);
$('bSnap').addEventListener('click', async () => {
  const v = $('vid'); if (!v.videoWidth) return;
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
  shots.push(await shrink(c.toDataURL('image/jpeg', 0.9))); renderShots();
  if (shots.length >= 4) closeCam();
});

$('bYes').addEventListener('click', () => { setMode('yes'); $('model').focus(); });
$('bNo').addEventListener('click', () => setMode('no'));
$('bSaveNo').addEventListener('click', async () => {
  $('bSaveNo').disabled = true;
  try { await api('hr_car_submit', { p_has: false }); status('تم الحفظ: لا يوجد سيارة ✓'); await load(); }
  catch (e) { status('لم يُحفظ: ' + e.message, true); }
  $('bSaveNo').disabled = false;
});
$('carForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const car = {}; for (const k of FIELDS) car[k] = $(k).value.trim();
  car.has_license = $('has_license').checked;
  const NEED = [['model', 'نوع السيارة'], ['color', 'اللون'], ['car_class', 'صنف السيارة'], ['model_year', 'سنة الصنع'], ['plate_number', 'رقم السيارة'], ['plate_letter_ar', 'حرف اللوحة'], ['governorate_ar', 'المحافظة'], ['owner_name_on_card', 'اسم صاحب السيارة في السنوية'], ['ownership_type', 'نوع الملكية'], ['registration_expiry', 'تاريخ انتهاء السنوية']];
  if (car.has_license) NEED.push(['license_expiry', 'تاريخ انتهاء إجازة السوق']);
  const miss = NEED.filter(([k]) => !String(car[k] || '').trim() || /^(لا ?يوجد|-|\.)$/.test(String(car[k]).trim())).map(([, t]) => t);
  const err = miss.length ? 'معلومات السيارة إجبارية لمن لديه سيارة. أكمل: ' + miss.join('، ') + '.' : !/^[0-9٠-٩]{1,8}$/.test(car.plate_number) ? 'اكتب رقم السيارة بالأرقام.' : !shots.length ? 'التقط صورة واحدة للسيارة على الأقل.' : '';
  $('err').textContent = err; if (err) return;
  $('bSend').disabled = true; status('جارٍ الإرسال…');
  try {
    await api('hr_car_submit', { p_has: true, p_car: car, p_photos: shots });
    shots = []; renderShots(); status('أُرسلت معلومات سيارتك ✓ وهي بانتظار اعتماد الموارد البشرية'); await load();
  } catch (x) { $('err').textContent = x.message; status('لم يُرسل', true); }
  $('bSend').disabled = false;
});

async function load() {
  if (!TOK()) { gate(); return; }
  try {
    INFO = await api('hr_car_get', {});
    if (INFO.name) $('who').textContent = INFO.name + ' — أجب عن السؤال، وأضف معلومات سيارتك وصورها إن وُجدت.';
    renderCur();
    const locked = !!INFO.pending;
    $('bYes').disabled = $('bNo').disabled = locked;
    if (locked) setMode(null);
    else if (mode === null) { if (INFO.car) { fill(INFO.car); setMode('yes'); } else if (INFO.answer === 'لا يوجد') setMode('no'); }
    status('متصل بالنظام');
  } catch (e) { status('غير متصل: ' + e.message, true); }
}
setMode(null); renderShots(); load();
}
