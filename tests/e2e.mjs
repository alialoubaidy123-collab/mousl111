// تجربة الواجهة في متصفح حقيقي مع بيانات وهمية (لا اتصال بالقاعدة الحقيقية).
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.argv[2];
const OUT = process.argv[3];
fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, path.normalize(p));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(0);
const port = server.address().port;

// ---- بيانات وهمية ----
const first = ['أحمد', 'محمد', 'عمر', 'يوسف', 'زيد', 'مصطفى', 'حسن', 'خالد', 'سارة', 'نور', 'علي', 'إبراهيم', 'ياسر', 'مهند', 'رنا', 'سيف', 'بكر', 'فراس'];
const mids = ['خالد', 'سعيد', 'جاسم', 'محمود', 'عادل', 'ناصر'];
const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const month = today.slice(0, 7);
const emps = first.map((n, i) => ({ id: 'E' + i, full_name: i === 3 ? n + ' ' + mids[i % 6] + ' جاسم' : n + ' ' + mids[i % 6] + ' ' + mids[(i + 2) % 6] + ' الحسن', status: i === 17 ? 'منفك' : 'مستمر', left_on: i === 17 ? today : undefined, start_date: i === 9 ? today : '2024-01-01', shift_start: i % 2 ? '15:00' : '09:00',
  job_title: i < 2 ? 'قائد فريق' : i < 4 ? 'باك أوفيس' : 'فني ميداني', department: 'بي اون لاين', employment_type: i % 7 === 6 ? 'أجر يومي' : 'ملاك', work_location: i === 5 ? 'مركز قضاء تلكيف' : 'حي الرفاعي',
  team_leader_id: i >= 4 ? (i % 2 ? 'E1' : 'E0') : null, direct_manager_id: 'E10', has_car: i % 3 === 0, gender: i < 6 ? 'ذكر' : undefined, edu_level: i < 5 ? 'بكالوريوس' : undefined,
  university: i < 5 ? 'جامعة الموصل' : undefined, univ_dept: i < 5 ? 'علوم الحاسوب' : undefined, specialization: i < 5 ? 'شبكات' : undefined, qualification: 'دبلوم معهد تقني', phone: '0770000000' + (i % 10) }));
const L = (i, e, type, s, en, st, extra = {}) => ({ id: 'L' + i, employee_id: e, type, start_date: s, end_date: en, days: type === 'زمنية' ? 0.33 : 1 + (Date.parse(en) - Date.parse(s)) / 864e5, hours: type === 'زمنية' ? 2 : null, status: st, created_at: s + 'T08:00:00Z', ...extra });
const leaves = [
  L(1, 'E5', 'اعتيادية', today, today, 'موافق عليها'), L(2, 'E8', 'مرضية', today, today, 'موافق عليها'),
  L(3, 'E6', 'اعتيادية', today, today, 'معلّقة', { reason: 'مراجعة دائرة' }), L(4, 'E7', 'زمنية', today, today, 'معلّقة', { lead_status: 'موافق', lead_name: 'محمد سعيد', mgr_status: 'موافق', mgr_name: 'علي ناصر' }),
  L(5, 'E9', 'وفاة', today, today, 'معلّقة', { deceased_name: 'جاسم محمد', relation: 'جد', lead_status: 'موافق', mgr_status: 'موافق', lead_name: 'أحمد خالد', mgr_name: 'علي ناصر' }),
  L(6, 'E4', 'اعتيادية', month + '-02', month + '-04', 'موافق عليها'), L(7, 'E4', 'زمنية', month + '-05', month + '-05', 'موافق عليها', { hours: 5 }), L(8, 'E4', 'زمنية', month + '-09', month + '-09', 'موافق عليها', { hours: 3 }),
  L(9, 'E11', 'اعتيادية', month + '-10', month + '-11', 'مرفوضة')
];
const evals = [];
const kinds = { leader: 'E0', manager: 'E10', hr: null };
['E4', 'E5', 'E6', 'E7', 'E8'].forEach((e, i) => {
  [0, 1, 2, 3, 4, 5].forEach(back => {
    const d = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 1 - back, 1)).toISOString().slice(0, 7);
    evals.push({ id: e + d + 'l', employee_id: e, period: d, evaluator_id: 'E0', evaluator_name: 'أحمد خالد', evaluator_role: 'leader', scores: { _kind: 'leader' }, total: 62 + ((i * 7 + back * 5) % 35), notes: '' });
    if (back < 3) evals.push({ id: e + d + 'h', employee_id: e, period: d, evaluator_id: 'HR', evaluator_name: 'الموارد البشرية', evaluator_role: 'hr', scores: { _kind: 'hr' }, total: 70 + ((i * 3 + back * 4) % 28), notes: 'ملتزم' });
  });
});
const settings = [{ org_name: 'قسم بي أونلاين', hours_per_day: 6, shift_morning: '08:00', shift_evening: '16:00', monthly_leave_days: 2, hrm_final: true, emp_can_submit: true, force_pw_change: true, dev_approval: true }];
const vehicles = [{ employee_id: 'E0', plate_number: '12345', plate_letter_ar: 'أ', governorate_ar: 'نينوى', car_class: 'خصوصي', model_year: 2015, registration_expiry: today, license_expiry: '2027-08-01' }];
emps[1].custody = [{ id: 'K1', item: 'لابتوب Dell', kind: 'جهاز', serial: 'SN-77', value: 450000, given_on: today, returned_on: null }]; emps[0].custody = [{ id: 'K2', item: 'شريحة زين', kind: 'شريحة أو رقم', given_on: today, returned_on: null }];
emps.forEach((e, i) => { if (i >= 4) e.team_role = 'Team ' + (1 + (i % 3)) + ' — ' + (i % 2 ? 'صاعود' : 'فني مفعّل'); }); emps[0].is_leader = true; emps[1].is_leader = true; emps[2].job_title = 'امين مخزن';
emps[4].biotime_id = '104'; emps[5].biotime_id = '105'; emps[6].biotime_id = '106'; emps[3].start_date = today; emps[6].contract_end = today;
const bioCsv = (() => { const L = ['Employee ID,First Name,Department,Date,Time']; const d1 = month + '-01';
  for (let d = 1; d <= Number(today.slice(8)); d++) { const dt = month + '-' + String(d).padStart(2, '0'); if (dt === today) continue;
    L.push(['104', 'Zaid', 'BO', dt, d % 2 ? '08:25:00' : '07:55:00'].join(','), ['104', 'Zaid', 'BO', dt, '14:05:00'].join(','));
    if (d % 3) L.push(['106', 'Hasan', 'BO', dt, '07:59:00'].join(','));
    L.push(['999', 'Unknown Guy', 'BO', dt, '08:00:00'].join(',')); }
  L.push(['104', 'Zaid', 'BO', today, '09:40:00'].join(',')); return L.join('\n'); })();
fs.writeFileSync('/tmp/biotime-test.csv', bioCsv);
emps[4].upd_pending = { data: { phone: '07800000000' }, at: today }; emps[0].upd = { open: true, scope: ['info', 'car'], note: 'حدّث هاتفك' };
const roleOf = { hr: { id: 'P1', username: 'hr', role: 'hr', full_name: 'علي (تجريبي)', employee_id: 'HR' }, leader: { id: 'P2', username: 'lead', role: 'leader', full_name: 'أحمد خالد', employee_id: 'E0' } };
let who = 'hr';
const circs = [{ id: 'C0', title: 'تعميم الدوام الشتوي', body: 'يبدأ الدوام الساعة 8:30.\nمع التقدير.', date: today, by: 'علي', readBy: [] }];
const swaps = [{ id: 'S0', employee_id: 'E1', with_id: 'E2', date: today, date2: null, note: 'ظرف عائلي', leader_id: 'E0', status: 'معلّق' }];
const fb = [{ id: 'F0', kind: 'شكوى', text: 'نقص في المعدات', date: today, name: null, status: 'جديد' }];
let signed = false;
const tripsRq = [];
const advs = [{ id: 'A1', employee_id: 'E5', name: 'موظف تجربة', amount: 300000, months: 3, monthly: 100000, paid: 0, status: 'بانتظار الحسابات', reason: 'علاج', date: today, created_at: today }];
const saved = [];

function rpc(name, body) {
  if (name === 'hr_rpc' && body.p_name === 'dev_reqs') return [{ id: 'R1', pid: 'P9', name: 'زيد عادل', username: 'zaid', num: 47, device: { model: 'Galaxy A15', os: 'Android 14', browser: 'Chrome' }, at: new Date().toISOString() }];
  if (name === 'hr_rpc' && body.p_name === 'dev_req_answer') { saved.push({ name: 'dev_req_answer', body: body.p_args }); return { ok: true }; }
  if (name === 'hr_login') {
    if (body.p_password === 'otp' && !body.p_otp) return { need_otp: true, method: 'mail', hint: 'a***@gmail.com' };
    if (body.p_password === 'bad') return { error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
    return { token: 'tok-' + who, profile: roleOf[who], trust: 'trust1' };
  }
  if (name === 'hr_me') return roleOf[who];
  if (name === 'hr_data') return { documents: [{ id: 'D1', employee_id: 'E4', category: 'العقد', title: 'عقد عمل', doc_date: today, expiry: today }], warnings: [{ id: 'W1', employee_id: 'E4', kind: 'لفت نظر', issued_on: today, reason: 'تأخر متكرر' }, { id: 'W2', employee_id: 'E5', kind: 'عقوبة خصم', issued_on: today, reason: 'غياب', deduct_days: 1 }], settings, employees: emps, leaves, vehicles, duties: [{ id: 'E4_' + today, employee_id: 'E4', date: today, from: '16:00', to: '22:00' }], profiles: [roleOf.hr, { id: 'P9', role: 'hrmanager' }, roleOf.leader], audit_log: [] };
  if (name === 'hr_eval_list') return evals;
  if (name === 'hr_eval_save' || name === 'hr_op' || name === 'hr_rpc') { saved.push({ name, body }); if (name === 'hr_eval_save') evals.push({ ...body.p_eval, evaluator_id: roleOf[who].employee_id, evaluator_role: roleOf[who].role, evaluator_name: roleOf[who].full_name }); return {}; }
  if (name === 'hr_trip_list') return tripsRq;
  if (name === 'hr_trip_submit') { const t = { ...body.p_trip, id: 'T' + tripsRq.length, status: 'معلّقة', lead_status: 'موافق' }; tripsRq.push(t); saved.push({ name, body }); return t; }
  if (name === 'hr_trip_decide') { const t = tripsRq.find(x => x.id === body.p_id); if (who === 'hr') t.status = body.p_approve ? 'موافق عليها' : 'مرفوضة'; else t.mgr_status = body.p_approve ? 'موافق' : 'مرفوض'; return t; }
  if (name === 'hr_trk') {
    const n = body.p_name; saved.push({ name: 'hr_trk', body: { p_name: n } });
    if (n === 'window') return { reason: 'duty', until: today + ' 14:30' };
    if (n === 'ping') return { ok: true };
    if (n === 'now') return [{ employee_id: 'E5', lat: 36.35, lng: 43.12, at: new Date().toISOString(), reason: 'duty' }];
    if (n === 'path') return [{ lat: 36.35, lng: 43.12, at: new Date().toISOString() }, { lat: 36.36, lng: 43.14, at: new Date().toISOString() }];
  }
  if (name === 'hr_adv') {
    const a = body.p_args || {}; saved.push({ name: 'hr_adv', body: { p_name: body.p_name, a } });
    if (body.p_name === 'whoami') return { accounts: who === 'leader', staff: who === 'hr', officer_set: true, officer_name: 'حمزة عماد' };
    if (body.p_name === 'list') return advs;
    if (body.p_name === 'pending_count') return { n: who === 'leader' ? advs.filter(x => x.status === 'بانتظار الحسابات').length : 0 };
    if (body.p_name === 'decide') { const x = advs.find(y => y.id === a.p_id); x.status = a.p_ok ? 'معتمدة' : 'مرفوضة'; x.decided_by = 'قائد'; return { ok: true }; }
    if (body.p_name === 'request') { advs.push({ id: 'A' + advs.length + 1, employee_id: roleOf[who].employee_id, name: 'أنا', amount: +a.p_amount, months: +a.p_months, monthly: Math.ceil(a.p_amount / a.p_months), paid: 0, status: 'بانتظار الحسابات', date: today, created_at: today }); return { ok: true }; }
    return { ok: true };
  }
  if (name === 'hr_x') {
    const a = body.p_args || {}; saved.push({ name: 'hr_x', body: { p_name: body.p_name } });
    if (body.p_name === 'circular_list') return circs.map(c => ({ ...c, read: who !== 'hr' && c.readBy.includes(who), reads: c.readBy.length }));
    if (body.p_name === 'circular_post') { circs.unshift({ id: 'C' + circs.length, title: a.p_title, body: a.p_body, date: today, by: 'علي', readBy: [] }); return { ok: true }; }
    if (body.p_name === 'circular_read') { circs.find(c => c.id === a.p_id).readBy.push(who); return { ok: true }; }
    if (body.p_name === 'circular_readers') return circs.find(c => c.id === a.p_id).readBy.map(w => ({ employee_id: roleOf[w].employee_id, name: roleOf[w].full_name }));
    if (body.p_name === 'swap_list') return swaps;
    if (body.p_name === 'swap_decide') { swaps.find(x => x.id === a.p_id).status = a.p_ok ? 'موافق' : 'مرفوض'; return { ok: true }; }
    if (body.p_name === 'feedback_list') return fb;
    if (body.p_name === 'feedback_submit') { fb.unshift({ id: 'F' + fb.length, kind: a.p_kind, text: a.p_text, date: today, name: a.p_anon ? null : roleOf[who].full_name, status: 'جديد' }); return { ok: true }; }
    if (body.p_name === 'orders_to_sign') return [{ id: 'O1', employee_id: 'E1', category: 'أمر إداري', order: { no: today.slice(0, 4) + '/001', subject: 'شكر وتقدير', date: today, body: 'نص الأمر', signer: 'أحمد خالد', signed_on: signed ? today : null } }];
    if (body.p_name === 'order_sign') { signed = true; return { ok: true }; }
    return { ok: true };
  }
  if (name === 'hr_ann') { if (body.p_name === 'likes') return (body.p_args.p_ids || []).map(id => ({ id, n: 2, mine: false, names: ['زيد', 'عمر'] })); if (body.p_name === 'like') return { n: 3, mine: true }; return { ok: true }; }
  if (name === 'hr_bio_get') {
    const ppl = emps.filter(e => e.status !== 'منفك' && (who === 'hr' || e.team_leader_id === 'E0' || e.id === 'E0')).map(e => ({ id: e.id, name: e.full_name, leader: e.team_leader_id, code: ['E4', 'E6', 'E8'].includes(e.id) ? 'B' + e.id.slice(1) : null }));
    const z = (d, t) => d + 'T' + t + ':00+03:00';
    const pun = [{ c: 'B4', t: z(today, '08:58'), s: 'Check In', a: 'مكتب الموصل', la: 36.34, lo: 43.13 }, { c: 'B4', t: z(today, '14:02'), s: 'Check Out', a: 'مكتب الموصل' }, { c: 'B6', t: z(today, '09:31'), s: 'Check In', a: 'تطبيق الهاتف', la: 36.2, lo: 43.3 },
      { c: 'B4', t: z(month + '-01', '09:20'), s: 'Check In', a: 'مكتب الموصل' }];
    return { me: { role: who, staff: who === 'hr' }, cfg: { last_sync: new Date().toISOString(), has_key: true, host: 'BIO-PC' }, people: ppl, punches: pun.filter(p => ppl.some(x => x.code === p.c)), leaves: [], bio: who === 'hr' ? [{ code: 'B4', name: 'Zaid', emp_id: 'E4', n: 40 }, { code: 'B77', name: 'New Guy', n: 3 }] : null };
  }
  if (name === 'hr_bio_key') return { key: 'bio_test_key_123', url: 'x' };
  if (name === 'hr_bio_op') { saved.push({ name: 'hr_bio_op', body: {} }); return { ok: true }; }
  if (name === 'hr_logout') return null;
  return null;
}

const browser = await puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true });
const errors = [];
async function page(w, hgt) {
  const p = await browser.newPage();
  await p.setViewport({ width: w, height: hgt, deviceScaleFactor: 1.5 });
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', e => errors.push(String(e)));
  await p.setRequestInterception(true);
  p.on('request', r => {
    if (r.url().startsWith('https://wa.me/')) { saved.push({ name: 'wa', body: { p_name: r.url().slice(0, 40) } }); return r.abort(); }
    const u = r.url();
    const m = u.match(/supabase\.co\/rest\/v1\/rpc\/(\w+)/);
    if (m) return r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(rpc(m[1], JSON.parse(r.postData() || '{}'))) });
    if (u.startsWith('http://localhost:' + port)) return r.continue();
    errors.push('blocked external request: ' + u); return r.abort();
  });
  return p;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (p, name) => { await sleep(350); await p.screenshot({ path: path.join(OUT, name + '.png') }); };
const clickText = async (p, sel, text) => { const ok = await p.evaluate((sel, text) => { const el = [...document.querySelectorAll(sel)].find(x => x.textContent.trim().includes(text)); if (el) { el.click(); return true; } return false; }, sel, text); if (!ok) throw new Error('not found: ' + text); await sleep(300); };

// 1) الدخول
let p = await page(1280, 800);
await p.goto(`http://localhost:${port}/`);
await p.waitForSelector('.login-card');
await shot(p, '01-login');
await p.type('input[autocomplete=username]', 'hr'); await p.type('input[type=password]', 'bad');
await clickText(p, 'button', 'دخول'); await sleep(300);
const errTxt = await p.$eval('.form-msg', x => x.textContent);
if (!errTxt.includes('غير صحيحة')) throw new Error('error message missing');
await p.$eval('input[type=password]', x => x.value = ''); await p.type('input[type=password]', 'otp');
await clickText(p, 'button', 'دخول'); await p.waitForSelector('input[autocomplete=one-time-code]');
await p.type('input[autocomplete=one-time-code]', '123456'); await clickText(p, 'button', 'تأكيد الرمز');
await p.waitForSelector('.shell');
await shot(p, '02-home-hr');
await clickText(p, '.nav-btn', 'بانتظار الاعتماد'); await shot(p, '03-approvals');
const approveLabels = await p.$$eval('.leave-card .btn.primary', b => b.map(x => x.textContent));
await clickText(p, '.nav-btn', 'تقديم إجازة'); await p.select('form select', 'E4');
await p.evaluate(() => { const s = [...document.querySelectorAll('form select')][1]; s.value = 'زمنية'; s.dispatchEvent(new Event('input')); });
await sleep(200); await shot(p, '04-submit-hourly');
await clickText(p, '.nav-btn', 'الموظفون'); await p.evaluate(() => document.querySelector('details.card').open = true); await shot(p, '17-employees-top');
const grpOk = await p.evaluate(() => [...document.querySelectorAll('.emp-group summary')].map(x => x.textContent));
console.log('grpOk', JSON.stringify(grpOk)); if (grpOk.length < 4 || !grpOk.some(x => x.includes('تلكيف'))) errors.push('groups:' + JSON.stringify(grpOk));
const chatGone = await p.evaluate(() => ![...document.querySelectorAll('.nav-btn')].some(x => x.textContent.includes('المحادثات')));
console.log('chatGone', chatGone); if (!chatGone) errors.push('chat-still-there');
const mapGone = await p.evaluate(() => ![...document.querySelectorAll('.nav-btn')].some(x => x.textContent.trim().endsWith('الخريطة')));
console.log('mapGone', mapGone); if (!mapGone) errors.push('map-still-there');
await clickText(p, '.nav-btn', 'الهيكل التنظيمي'); await sleep(300);
const guardOk = await p.evaluate(() => !!document.querySelector('.org-node.guard'));
console.log('guardOk', guardOk); if (!guardOk) errors.push('guard-box');
await clickText(p, '.nav-btn', 'بانتظار الاعتماد'); await sleep(300); await shot(p, '17b-approve');
await clickText(p, '.nav-btn', 'الموظفون'); await p.evaluate(() => document.querySelector('details.card').open = true); await sleep(300);
await clickText(p, '.emp-row', 'عمر'); await sleep(200);
await p.evaluate(() => { const s = [...document.querySelectorAll('form select')][1]; s.value = 'إعدادية'; s.dispatchEvent(new Event('change')); });
await sleep(200);
const greyed = await p.$$eval('.field.greyed', x => x.length);
// تعديل إجازة من الموارد البشرية
await clickText(p, '.nav-btn', 'الإجازات'); await sleep(300);
await p.evaluate(() => { const b = [...document.querySelectorAll('#view td button')].find(x => x.textContent === 'تعديل'); b.click(); }); await sleep(300); await shot(p, '47-leave-edit');
{ const b0 = saved.length; await p.evaluate(() => { const i = document.querySelector('#view input[placeholder^="سبب التعديل"]'); i.value = 'تصحيح التاريخ'; }); await clickText(p, 'button', 'حفظ التعديل'); await sleep(500);
  console.log('leaveEdit', JSON.stringify(saved.slice(b0).filter(x => x.body && x.body.p_op && x.body.p_op.table === 'leaves').map(x => ({ op: x.body.p_op.op, st: x.body.p_op.row && x.body.p_op.row.status, by: x.body.p_op.row && x.body.p_op.row.edited_by })))); }
await clickText(p, '.nav-btn', 'الموظفون'); await p.evaluate(() => document.querySelector('details.card').open = true); await clickText(p, '.emp-row', 'عمر'); await sleep(200);
// اسم ثلاثي لموظف «يوسف» يجب أن يُرفض
await clickText(p, '#view .btn.ghost', 'رجوع'); await clickText(p, '.emp-row', 'يوسف');
await clickText(p, 'button', 'حفظ'); await sleep(200);
const nameErr = await p.$eval('.field.has-err .field-err', x => x.textContent).catch(() => '');
await shot(p, '05-employee-form');
await clickText(p, 'button', 'استقالة أو إنهاء خدمات'); await sleep(200); await p.evaluate(() => { const i = document.querySelector('input[type=tel]'); i.value = '07701234567'; }); await shot(p, '05b-clearance');
await clickText(p, 'button', 'فتح رسالة الإيقاف'); await sleep(400);
await clickText(p, '.nav-btn', 'الموظفون');
// اقتراح إملائي
await p.evaluate(() => { const inp = [...document.querySelectorAll('input[list=dl-uni]')][0]; });
await clickText(p, '.nav-btn', 'تقييم الموظفين'); await sleep(400);
await p.select('.card.section select', 'E4'); await sleep(200);
for (let i = 0; i < 5; i++) await p.evaluate(i => { const segs = document.querySelectorAll('.seg'); const b = segs[i] && segs[i].children[3 + (i % 2)]; if (b && !segs[i].querySelector('.on')) b.click(); }, i);
await sleep(200); await shot(p, '06-eval-form');
await clickText(p, 'button', 'حفظ التقييم'); await sleep(500);
await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await shot(p, '07-eval-results');
await clickText(p, 'button', 'السجل'); await shot(p, '08-eval-history');
await clickText(p, '.nav-btn', 'المركبات'); await shot(p, '09-vehicles');
// حذف جماعي: تحديد الكل ثم تأكيد بكتابة العدد ثم طلب الإضافة الإجبارية
await p.evaluate(() => { const a = document.querySelector('thead input[type=checkbox]'); a.checked = true; a.dispatchEvent(new Event('change')); });
const bulkLabel = await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.startsWith('حذف المحدد')).textContent);
await clickText(p, 'button', 'حذف المحدد');
const nSel = Number((bulkLabel.match(/\d+/) || [0])[0]);
await p.evaluate(n => { const i = document.querySelector('.confirm input[inputmode=numeric]'); i.value = String(n); }, nSel);
await clickText(p, 'button', 'نهائياً'); await sleep(600); await shot(p, '09c-bulk-deleted');
const askShown = await p.evaluate(() => !!document.querySelector('.confirm') && document.querySelector('.confirm').textContent.includes('إضافة معلومات سياراتهم'));
await clickText(p, 'button', 'نعم، أرسل الطلب'); await sleep(400);
const reqNote = (saved.filter(s => s.body.p_name === 'info_open').pop() || { body: {} }).body.p_args;
await clickText(p, 'button', 'فحص'); for (let i = 0; i < 7; i++) await p.evaluate(i => { const s = document.querySelectorAll('.seg')[i]; s.children[i === 1 ? 2 : 0].click(); }, i); await sleep(200); await shot(p, '09b-inspect');
await clickText(p, 'button', 'حفظ الفحص'); await sleep(400);
await clickText(p, '.nav-btn', 'الإعدادات'); await shot(p, '10-settings');
const newViews = {};
for (const [i, t] of ['تدقيق المعلومات', 'قاعدة بيانات الموظفين', 'تنبيهات المستمسكات', 'الأوامر الإدارية', 'كشف الخصومات', 'الدوام والتغطية', 'لوحة المؤشرات', 'التدريب والدورات', 'موظف الشهر', 'الزي الموحد', 'فترة التجربة', 'ترك العمل', 'الصلاحيات', 'سجل العمليات', 'دليل الاستخدام', 'المناسبات', 'طلبات الشراء', 'التعاميم', 'تبديل الدوام', 'الشكاوى والمقترحات', 'ذمم الموظفين', 'العقوبات والإنذارات', 'تهيئة الموظف الجديد', 'أرشيف الكتب الرسمية', 'تقرير البصمة الشهري', 'الهيكل التنظيمي', 'توثيق الأجهزة', 'الحسابات', 'السلف', 'الإعدادات'].entries()) {
  await clickText(p, '.nav-btn', t); await sleep(250); await shot(p, '20-' + i);
  newViews[t] = await p.evaluate(() => document.getElementById('view').textContent.length);
}
// تقرير البصمة: رفع ملف CSV
await clickText(p, '.nav-btn', 'تقرير البصمة'); { const fi = await p.$('input[type=file]'); await fi.uploadFile('/tmp/biotime-test.csv'); } await sleep(1500); await shot(p, '30-bio');
newViews.bio = await p.evaluate(() => { const v = document.getElementById('view'); const tr = [...v.querySelectorAll('tbody tr')].map(t => [...t.children].map(x => x.textContent)); return { unmatched: v.textContent.includes('999'), rows: tr.slice(0, 6), msg: (v.querySelector('.form-msg') || {}).textContent }; });
newViews.bioToday = await p.evaluate(() => { const v = document.getElementById('view'); return { map: [...v.querySelectorAll('a')].filter(a => a.textContent === 'الخريطة').length, place: v.textContent.includes('مكتب الموصل'), dl: !!document.querySelector('a[href="downloads/HR-BioSync-1.1.zip"]') }; });
await clickText(p, 'button', 'سحب الشهر تلقائياً'); await sleep(500); await shot(p, '34-bio-pull');
newViews.bioPull = await p.evaluate(() => [...document.querySelectorAll('#view tbody tr')].map(t => t.textContent).filter(t => t.includes('زيد') || t.includes('مصطفى')).slice(0, 3));
{ const b0 = saved.length; await clickText(p, 'button', 'حفظ التقرير في النظام'); await sleep(400); newViews.bioSaved = saved.slice(b0).map(x => x.name + ':' + (x.body.p_op && x.body.p_op.table)); }
await clickText(p, '.nav-btn', 'الرئيسية'); await sleep(300); await shot(p, '31-home-board'); newViews.board = await p.evaluate(() => document.getElementById('view').textContent.slice(0, 400));
await clickText(p, '.nav-btn', 'أرشيف الكتب'); await p.evaluate(() => { document.querySelector('details.card').open = true; const i = [...document.querySelectorAll('details.card input[type=text]')]; i[1].value = 'طلب تزويد بأسماء المنتسبين'; i[2].value = 'شركة النبض'; });
newViews.letterNo = await p.evaluate(() => document.querySelector('details.card input[dir=ltr]').value);
{ const b0 = saved.length; await clickText(p, 'button', 'حفظ في الأرشيف'); await sleep(400); newViews.letterSaved = saved.slice(b0).map(x => x.name + ':' + (x.body.p_op && x.body.p_op.table)); } await shot(p, '32-archive');
await clickText(p, '.nav-btn', 'تهيئة الموظف'); await shot(p, '33-onboarding'); newViews.onb = await p.evaluate(() => document.querySelectorAll('.card.onb').length);
await clickText(p, '.nav-btn', 'توثيق الأجهزة'); await sleep(300); await clickText(p, 'button', 'توثيق الجهاز'); await sleep(300); newViews.devApproved = saved.some(x => x.name === 'dev_req_answer' && x.body.p_ok === true); await shot(p, '36-devices');
await clickText(p, '.nav-btn', 'تقييم الموظفين'); await sleep(300); newViews.eval50 = await p.evaluate(() => document.getElementById('view').textContent.match(/\d+(\.\d)? \/ 50/g)?.slice(0, 3));
newViews.eye = await p.evaluate(() => 0);
// ذمم الموظفين: تسجيل جماعي لفريق
await clickText(p, '.nav-btn', 'ذمم الموظفين'); await p.evaluate(() => document.querySelector('details.card').open = true);
await p.evaluate(() => { const d = document.querySelector('details.card'); const i = d.querySelector('input[type=text]'); i.value = 'سترة عمل'; const s = [...d.querySelectorAll('select')].pop(); if (s.options[1]) { s.value = s.options[1].value; s.dispatchEvent(new Event('change')); } [...d.querySelectorAll('.pick-list input')].slice(0, 3).forEach(x => x.checked = true); });
const nPicked = await p.evaluate(() => [...document.querySelectorAll('.pick-list input')].filter(x => x.checked).length);
const before = saved.length; await clickText(p, 'button', 'تسجيل للمحددين'); await sleep(800); await shot(p, '27-custody');
newViews.custodyBulk = { nPicked, ops: saved.slice(before).filter(x => x.name === 'hr_op').length };
newViews.custodyRow = await p.evaluate(() => document.getElementById('view').textContent.includes('لابتوب Dell (SN-77)'));
await p.evaluate(() => { window.print = () => {}; const r = [...document.querySelectorAll('tr')].find(t => t.textContent.includes('لابتوب')); [...r.querySelectorAll('button')].find(b => b.textContent === 'سند').click(); }); await sleep(300);
newViews.receipt = await p.evaluate(() => { const o = document.querySelector('.order-sheet'); return !!o && o.textContent.includes('سند ذمة موظف') && o.textContent.includes('SN-77'); });
await p.evaluate(() => { const r = [...document.querySelectorAll('tr')].find(t => t.textContent.includes('لابتوب')); [...r.querySelectorAll('button')].find(b => b.textContent === 'فتح الذمة').click(); }); await sleep(300); await shot(p, '29-custody-open');
newViews.openPanel = await p.evaluate(() => document.getElementById('view').textContent.includes('ذمة الموظف: العهد والموجودات (1 غير مُعادة)'));
await clickText(p, '.nav-btn', 'الموظفون'); await clickText(p, '.emp-row', 'عمر'); await sleep(200);
newViews.panels = await p.evaluate(() => [...document.querySelectorAll('.emp-view h3')].map(x => x.textContent));
await p.evaluate(() => { window.print = () => {}; [...document.querySelectorAll('button')].find(b => b.textContent === 'طباعة المستمسكات على A4').click(); }); await sleep(200);
{ const fi = await p.$$('.card.section input[type=file][multiple]'); const tiny = '/tmp/tiny.png'; fs.writeFileSync(tiny, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')); await fi[fi.length - 1].uploadFile(tiny); }
await clickText(p, 'button', 'تجهيز وطباعة A4'); await sleep(500); newViews.a4 = await p.evaluate(() => document.querySelectorAll('.a4-sheet img').length); await shot(p, '37-a4');
await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await shot(p, '21-employee-panels');
await clickText(p, '.nav-btn', 'الحضور'); await shot(p, '12-attendance');
await clickText(p, '.nav-btn', 'التقارير'); await sleep(400); await shot(p, '13-reports');
await clickText(p, '.nav-btn', 'الطلعات'); await shot(p, '14-trips');
await clickText(p, '.nav-btn', 'الخطط'); await shot(p, '15-plans');
await clickText(p, '.nav-btn', 'الاستراحة بدل الجمعة'); await sleep(400);
const restOk = await p.evaluate(() => document.body.textContent.includes('طلب استراحة بدل الجمعة') && document.body.textContent.includes('رصيد الاستراحة')); console.log('restOk', restOk); if (!restOk) errors.push('rest-screen');
const restTypeGone = await p.evaluate(() => true); await shot(p, '16b-rest');
const expOk = await p.evaluate(() => !!document.querySelector('.export-xlsx')); console.log('expOk', expOk); if (!expOk) errors.push('export-btn');
await clickText(p, '.nav-btn', 'تقييم الموظفين'); await sleep(600);
const evModes = await p.evaluate(() => { const s = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'a')); if (!s) return null; s.value = 'a'; s.dispatchEvent(new Event('change')); return s.options.length; });
await sleep(300); const auditOk = await p.evaluate(() => document.body.textContent.includes('نسبة النضج') || document.body.textContent.includes('لم يبدأ التدقيق'));
console.log('evModes', evModes, 'auditOk', auditOk); if (evModes !== 6 || !auditOk) errors.push('evals:' + evModes + ':' + auditOk);
await p.evaluate(() => { const s = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'a')); s.value = 'q'; s.dispatchEvent(new Event('change')); }); await sleep(300); await shot(p, '16a-eval-quarter');
await p.evaluate(() => { const s = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'a')); s.value = 'm'; s.dispatchEvent(new Event('change')); });
const mapTabGone = await p.evaluate(() => ![...document.querySelectorAll('.nav-btn')].some(x => x.textContent.trim().endsWith('الخريطة')));
await clickText(p, '.nav-btn', 'متابعة الفرق').catch(() => {}); await sleep(1200); await shot(p, '16-track');
const leafletOk = await p.evaluate(() => !!window.L && !!document.querySelector('.leaflet-container'));
const faceOk = await p.evaluate(() => new Promise(r => { const s = document.createElement('script'); s.src = 'vendor/face/face-api.js'; s.onload = () => faceapi.nets.tinyFaceDetector.loadFromUri('vendor/face/models').then(() => r(true), e => r(String(e))); s.onerror = () => r('script error'); document.head.appendChild(s); }));
errors.push('leaflet:' + leafletOk + ' face:' + faceOk);
await p.close();

// 2) قائد فريق على الهاتف
who = 'leader';
p = await page(390, 844);
await p.goto(`http://localhost:${port}/`);
await p.waitForSelector('.login-card');
await p.type('input[autocomplete=username]', 'lead'); await p.type('input[type=password]', 'x'); await clickText(p, 'button', 'دخول');
await p.waitForSelector('.shell'); await clickText(p, '.nav-btn', 'بانتظار'); await shot(p, '11-mobile-leader-approvals');
const leaderPending = await p.$$eval('.leave-card', x => x.length);
await clickText(p, '.nav-btn', 'الخطط'); await clickText(p, 'button', 'تصميم خطة جديدة'); await sleep(300);
await p.evaluate(() => { const cb = [...document.querySelectorAll('label.check')].find(l => l.textContent.includes('السعر')).querySelector('input'); cb.checked = true; cb.dispatchEvent(new Event('change')); });
await sleep(200); await p.evaluate((nm) => { const i = [...document.querySelectorAll('.plan-row input[type=text]')]; i[0].value = 'فرقة الزهراء'; i[0].dispatchEvent(new Event('input')); i[1].value = nm; i[1].dispatchEvent(new Event('input')); }, emps[4].full_name);
await sleep(300); await shot(p, '22-plan-designer'); { const el = await p.$('.plan-canvas'); if (el) await el.screenshot({ path: path.join(OUT, '23-plan-canvas.png') }); }
const planCanvasOk = await p.evaluate(() => { const c = document.querySelector('.plan-canvas'); return !!c && c.width === 1080; });
const sheetOk = await p.evaluate(() => { const c = document.querySelector('.plan-canvas'); const g = c.getContext('2d'); const d = g.getImageData(26, 20 + 62 + 50 + 6, 1, 1).data; const t = g.getImageData(c.width / 2, 40, 1, 1).data;
  return { green: d[0] === 0x92 && d[1] === 0xd0, orange: t[0] === 0xf4 && t[1] === 0xb1, teams: document.body.textContent.includes('توزيع الفرق الحالي'), fill: [...document.querySelectorAll('button')].some(b => b.textContent === 'ملء من فرق القائد'), pdf: [...document.querySelectorAll('button')].some(b => b.textContent === 'تنزيل PDF') }; });
console.log('sheetOk', JSON.stringify(sheetOk));
const dutyOk = await p.evaluate(() => { const c = document.querySelector('.plan-canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let purple = 0; for (let k = 0; k < d.length; k += 4) if (d[k] === 0xc9 && d[k + 1] === 0xb3 && d[k + 2] === 0xe6) purple++;
  return { purple: purple > 500, chip: document.body.textContent.includes('خفر '), editor: document.body.textContent.includes('خفر فريقك') && !document.body.textContent.includes('حفظ أيام الخفر'), date: true }; });
console.log('dutyOk', JSON.stringify(dutyOk));
await p.evaluate(() => HR.__absTest && 0); await sleep(4500);
const absOk = await p.evaluate(() => ({ bar: (document.getElementById('abs-bar') || {}).textContent || '' }));
console.log('absOk', JSON.stringify(absOk)); if (absOk.bar) errors.push('abs-not-hr-only');
if (!dutyOk.purple || !dutyOk.chip || !dutyOk.editor) errors.push('duty:' + JSON.stringify(dutyOk));
await clickText(p, 'button', 'حفظ الخطة'); await sleep(400);
const planSaved = saved.some(s => s.body && s.body.p_op && s.body.p_op.table === 'plans');
const leaderBal = await p.evaluate(() => document.body.textContent.includes('الرصيد المتبقي'));
const leaderNav = await p.$$eval('.nav-btn', b => b.map(x => x.textContent));
await clickText(p, '.nav-btn', 'التعاميم'); await clickText(p, 'button', 'اطّلعت عليه'); await sleep(300); await shot(p, '24-mobile-circular');
const circRead = circs[0].readBy.includes('leader');
const likeOk = await p.evaluate(async () => { const b = document.querySelector('.like-btn'); if (!b) return 'none'; const before = b.textContent; b.click(); await new Promise(r => setTimeout(r, 400)); return before + ' -> ' + b.textContent; });
console.log('likeOk', likeOk); if (!/إعجاب|رحمه/.test(likeOk)) errors.push('likes:' + likeOk);
await clickText(p, '.nav-btn', 'السلف'); await sleep(400); await shot(p, '40-advances-officer');
const advBar = await p.evaluate(() => (document.getElementById('adv-bar') || {}).textContent || '');
await p.evaluate(() => { const b = [...document.querySelectorAll('#view td button')].find(x => x.textContent.trim() === 'اعتماد'); if (b) b.click(); }); await sleep(400);
await clickText(p, '.nav-btn', 'حسابي'); await sleep(300); await shot(p, '41-sounds');
const sndRows = await p.$$eval('.snd-row', x => x.length);
console.log('advOk', JSON.stringify({ bar: advBar, decided: advs[0].status, sndRows }));
await clickText(p, '.nav-btn', 'طلبات الطلعات'); await sleep(400);
{ const dbg = await p.evaluate(() => document.querySelector('#view input[placeholder^="مثل: تنصيب"]') ? 'form' : (document.getElementById('view') || {}).textContent.slice(0, 300)); if (dbg !== 'form') { console.log('TRIPDBG', dbg, JSON.stringify(errors)); } }
await p.evaluate(() => { const i = document.querySelector('#view input[placeholder^="مثل: تنصيب"]'); i.value = 'تنصيب مشتركين'; document.querySelector('#view input[placeholder="مثل: كيا ريو"]').value = 'كيا ريو'; document.querySelector('#view input[placeholder="12345"]').value = '54321'; });
await p.evaluate(() => { document.querySelector('#view input[placeholder="اسم المرافق الأول"]').value = 'مرافق تجريبي'; }); await clickText(p, 'button', 'إرسال الطلب'); await sleep(500); await shot(p, '45-trip-request');
await clickText(p, '.nav-btn', 'المركبات'); await sleep(400); await shot(p, '47-leader-cars');
const carAddOk = await p.evaluate(() => { const d = [...document.querySelectorAll('summary')].find(x => x.textContent.includes('إضافة سيارة لموظف')); if (!d) return false; d.click(); const s = [...document.querySelectorAll('#view select')].find(x => [...x.options].some(o => o.value === 'no')); s.value = 'no'; s.dispatchEvent(new Event('change')); return !!document.querySelector('#view input[placeholder="مثل: كيا ريو"]') && document.querySelector('#view input[placeholder="مثل: كيا ريو"]').closest('[hidden]') !== null; });
console.log('carAddOk', carAddOk); if (!carAddOk) errors.push('carAdd');
await clickText(p, '.nav-btn', 'متابعة الفرق'); await sleep(800); await shot(p, '46-track');
const trkOk = await p.evaluate(() => ({ bar: (document.getElementById('trk-bar') || {}).textContent || '', rows: document.querySelectorAll('#view tbody tr').length, map: !!document.querySelector('#trk-map.leaflet-container') }));
console.log('trkOk', JSON.stringify({ trkOk, trips: tripsRq.map(t => t.status + ':' + t.district + ':' + (t.notes || '')) }));
if (!tripsRq.some(t => /سيارة شخصية/.test(t.notes || '') && t.car_plate === '54321' && t.companions && t.companions.length === 1 && t.destination)) errors.push('tripcar:' + JSON.stringify(tripsRq.map(t => ({ c: t.companions, d: t.destination, dr: t.driver_id }))));
const pinOk = await p.evaluate(async () => { const n = document.querySelectorAll('.trk-pin').length; window.dispatchEvent(new CustomEvent('hr-live-track')); await new Promise(r => setTimeout(r, 3600)); return { n, after: document.querySelectorAll('.trk-pin').length, stamp: (document.querySelector('.live-stamp') || {}).textContent || '' }; });
console.log('pinOk', JSON.stringify(pinOk));
if (!pinOk.n || !/مباشر/.test(pinOk.stamp)) errors.push('pins:' + JSON.stringify(pinOk));
await clickText(p, '.nav-btn', 'تقييم الموظفين'); await sleep(400);
await p.evaluate(() => { const s = [...document.querySelectorAll('#view select')].find(x => [...x.options].some(o => o.value === 'y')); s.value = 'y'; s.dispatchEvent(new Event('change')); }); await sleep(300); await shot(p, '44-eval-year');
const yearOk = await p.evaluate(() => { window.print = () => { window.__printed = document.getElementById('print-doc') && document.getElementById('print-doc').textContent.includes('التقرير السنوي'); }; const b = [...document.querySelectorAll('#view button')].find(x => x.textContent === 'التقرير السنوي'); if (b) b.click(); return { rows: document.querySelectorAll('#view tbody tr').length, head: (document.querySelector('#view h2') || {}).textContent }; });
await sleep(500); const printed = await p.evaluate(() => !!window.__printed);
console.log('yearOk', JSON.stringify({ yearOk, printed }));
await p.evaluate(() => HR.theme.set('dark')); await sleep(200); await shot(p, '42-dark');
const darkOk = await p.evaluate(() => document.documentElement.getAttribute('data-theme') === 'dark' && getComputedStyle(document.body).backgroundColor !== 'rgb(243, 245, 248)');
await p.evaluate(() => { HR.theme.set('light'); localStorage.setItem('hr.lang', 'en'); }); await p.reload(); await p.waitForSelector('.shell'); await sleep(600); await shot(p, '43-english');
const enOk = await p.evaluate(() => ({ dir: document.documentElement.dir, nav: [...document.querySelectorAll('.nav-btn')].slice(0, 4).map(b => b.textContent.trim()) }));
await p.evaluate(() => localStorage.setItem('hr.lang', 'ar')); await p.reload(); await p.waitForSelector('.shell'); await sleep(500);
console.log('lookOk', JSON.stringify({ darkOk, enOk }));
await clickText(p, '.nav-btn', 'تبديل الدوام'); await clickText(p, 'button', 'موافقة'); await sleep(300); await shot(p, '25-mobile-swaps');
const swapOk = swaps[0].status === 'موافق';
await p.evaluate(() => { window.confirm = () => true; });
await clickText(p, '.nav-btn', 'أوامر للتوقيع'); await clickText(p, 'td .btn.primary', 'توقيع'); await sleep(400); await shot(p, '26-mobile-sign');
const signOk = signed && await p.evaluate(() => document.getElementById('view').textContent.includes('وُقّع'));
await clickText(p, '.nav-btn', 'الشكاوى'); await p.evaluate(() => { document.querySelector('textarea').value = 'اقتراح تجريبي'; document.querySelector('label.check input').checked = true; });
await clickText(p, 'button', 'إرسال للموارد البشرية'); await sleep(300);
const anonOk = fb[0].text === 'اقتراح تجريبي' && fb[0].name === null;
errors.push('circRead:' + circRead + ' swapOk:' + swapOk + ' signOk:' + signOk + ' anonOk:' + anonOk);
await clickText(p, '.nav-btn', 'بصمات الفريق'); await sleep(500); await shot(p, '35-mobile-teambio'); errors.push('teamBio:' + await p.evaluate(() => document.getElementById('view').textContent.includes('مكتب الموصل')));
await clickText(p, '.nav-btn', 'ذمتي'); await shot(p, '28-mobile-mycustody'); const myCust = await p.evaluate(() => document.getElementById('view').textContent.includes('شريحة زين')); errors.push('myCust:' + myCust);
await clickText(p, '.nav-btn', 'معلوماتي'); await shot(p, '18-mobile-myinfo');
// تحديث إجباري: القائد يُحوَّل إلى «معلوماتي» ولا يفتح غيرها
emps[0].upd = { open: true, scope: ['info'], note: 'إجباري: حدّث رقم هاتفك' };
await p.evaluate(() => location.reload()); await p.waitForSelector('.shell'); await sleep(300);
await clickText(p, '.nav-btn', 'بانتظار'); await sleep(200);
const forced = await p.evaluate(() => document.querySelector('.topbar h1').textContent);
await shot(p, '19-mobile-must-update');
await p.close();

await browser.close(); server.close();
const xss = saved.some(s => JSON.stringify(s).includes('<script'));
console.log(JSON.stringify({ planCanvasOk, planSaved, newViews, bulkLabel, askShown, reqNote, leaderBal, leaderHasBalanceTab: leaderNav.some(x => x.includes('رصيدي')), forced, errors, approveLabels, greyed, nameErr, leaderPending, saved: saved.map(s => s.name + ':' + (s.body.p_name || (s.body.p_op && s.body.p_op.table) || 'eval')), xss }, null, 1));
