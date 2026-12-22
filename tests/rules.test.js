const test = require('node:test');
const assert = require('node:assert');
const R = require('../public/js/rules.js');

test('الاسم الرباعي', () => {
  assert.ok(R.validateFullName('يوسف محمود جاسم'));
  assert.strictEqual(R.validateFullName('علي رياض عزيز محمد'), null);
  assert.strictEqual(R.validateFullName('  عبد الله ثامر خليل  احمد '), null);
  assert.ok(R.validateFullName('عبد الله ثامر خليل'), 'عبد الله كلمة واحدة');
  assert.ok(R.validateFullName('علي 2 عزيز محمد'));
});
test('التنظيف', () => { assert.strictEqual(R.cleanText('  مُحـمّد   علي '), 'محمد علي'); });
test('الشهادة تظلل الجامعة', () => {
  assert.strictEqual(R.eduNeedsUniversity('إعدادية'), false);
  assert.strictEqual(R.eduNeedsUniversity('دبلوم'), true);
  const e = R.prepareEmployee({ full_name: 'a b c d', edu_level: 'متوسطة', university: 'جامعة الموصل' });
  assert.strictEqual(e.university, '');
  assert.ok(R.validateEmployee({ full_name: 'علي رياض عزيز محمد', gender: 'ذكر', edu_level: 'بكالوريوس' }).university);
});
test('هل تقصد', () => {
  assert.strictEqual(R.suggest('جامعه الموصل', ['جامعة الموصل']), 'جامعة الموصل');
  assert.strictEqual(R.suggest('جامعة الموصل', ['جامعة الموصل']), null);
  assert.strictEqual(R.suggest('هندسة', ['جامعة الموصل']), null);
});
test('رصيد الإجازات', () => {
  const ls = [
    { type: 'اعتيادية', status: 'موافق عليها', start_date: '2026-03-01', end_date: '2026-03-03', days: 3 },
    { type: 'زمنية', status: 'موافق عليها', start_date: '2026-03-05', hours: 5 },
    { type: 'زمنية', status: 'موافق عليها', start_date: '2026-03-09', hours: 4 },
    { type: 'زمنية', status: 'موافق عليها', start_date: '2026-04-09', hours: 6 },
    { type: 'وفاة', status: 'موافق عليها', start_date: '2026-05-01', end_date: '2026-05-03', days: 3 },
    { type: 'اعتيادية', status: 'مرفوضة', start_date: '2026-06-01', days: 5 }
  ];
  const b = R.leaveBalance({ employment_type: 'ملاك' }, ls, 2026);
  assert.strictEqual(b.regularUsed, 3);
  assert.strictEqual(b.hourlyOverflowDays, 0.5); // مارس 9 ساعات = 3 زائدة = نصف يوم
  assert.strictEqual(b.remaining, 17.5);
  assert.strictEqual(R.leaveBalance({ employment_type: 'أجر يومي' }, ls, 2026).entitled, 0);
  assert.strictEqual(R.hourlyLeftThisMonth(ls, '2026-03'), 0);
});
test('تحقق الإجازة', () => {
  assert.ok(R.validateLeave({ employee_id: 'x', type: 'مرضية', start_date: '2026-01-01' }));
  assert.ok(R.validateLeave({ employee_id: 'x', type: 'استراحة بدل الجمعة', start_date: '2026-01-01', worked_date: '2026-12-20' }));
  assert.strictEqual(R.validateLeave({ employee_id: 'x', type: 'استراحة بدل الجمعة', start_date: '2026-01-01', worked_date: '2026-12-18' }), null);
  assert.ok(R.validateLeave({ employee_id: 'x', type: 'زمنية', start_date: '2026-01-01', hours: 7 }));
});
test('التقييم الموزون', () => {
  assert.strictEqual(R.evalScore('leader', { tasks: 5, quality: 5, time: 5, customers: 5, team: 5 }), 100);
  assert.strictEqual(R.evalComplete('hr', { attendance: 3 }), false);
  const c = R.evalCombined([{ evaluator_role: 'leader', total: 80 }, { evaluator_role: 'manager', total: 60 }]);
  assert.strictEqual(c.total, Math.round((80 * 35 + 60 * 30) / 65 * 10) / 10);
  assert.strictEqual(R.autoUnplannedScore([{ type: 'مرضية', status: 'موافق عليها', start_date: '2026-12-02' }], '2026-12').score, 4);
});
test('مسار الموافقة', () => {
  assert.deepStrictEqual(R.approvalChain({ id: 'a', team_leader_id: 'L', direct_manager_id: 'M' }), ['lead', 'mgr', 'hr']);
  assert.deepStrictEqual(R.approvalChain({ id: 'L', is_leader: true, direct_manager_id: 'M' }), ['mgr', 'hr']);
  assert.deepStrictEqual(R.approvalChain({ id: 'b', direct_manager_id: 'M' }), ['mgr', 'hr']);
  assert.deepStrictEqual(R.approvalChain({ id: 'b', approver_route: 'manager', team_leader_id: 'L', direct_manager_id: 'M' }), ['mgr', 'hr']);
});
test('متانة السيارة', () => {
  const all = { tyres: 3, brakes: 3, oil: 3, lights: 3, body: 3, clean: 3, ac: 3 };
  assert.strictEqual(R.inspectScore(all), 100);
  assert.ok(R.inspectScore({ ...all, brakes: 1 }) < 50);
  assert.strictEqual(R.carUsableForTrip({ condition_score: 40 }), false);
  assert.deepStrictEqual(R.maintenanceDue({ odometer: 120000, next_service_km: 110000 }, '2026-12-21'), ['تجاوز عدّاد الصيانة']);
});
test('رصيد الاستراحة بدل الجمعة منفصل', () => {
  const duties = [{ employee_id: 'E1', date: '2026-12-18' }, { employee_id: 'E1', date: '2026-12-17' }, { employee_id: 'E2', date: '2026-12-11' }];
  const leaves = [{ employee_id: 'E1', type: 'استراحة بدل الجمعة', worked_date: '2026-12-18', status: 'معلّقة' }, { employee_id: 'E1', type: 'استراحة بدل الجمعة', worked_date: '2026-12-04', status: 'مرفوضة' }];
  const b = R.fridayBalance('E1', leaves, duties, ['2026-12-04', '2026-12-05'], '2026-12-22');
  assert.strictEqual(b.earned, 2); // 18 من الخفر، و4 من الموارد البشرية؛ 17 و5 ليسا جمعة
  assert.strictEqual(b.used, 1);
  assert.deepStrictEqual(b.free, ['2026-12-04']);
});
