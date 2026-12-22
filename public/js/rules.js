// قواعد العمل: رصيد الإجازات، الاسم الرباعي، الشهادة، التصحيح الإملائي.
// ملف نقي بلا اتصال، يعمل في المتصفح وفي اختبارات Node.
(function (root) {
  'use strict';

  var EDU_LEVELS = ['يقرأ ويكتب', 'ابتدائية', 'متوسطة', 'إعدادية', 'دبلوم', 'بكالوريوس', 'دبلوم عالي', 'ماجستير', 'دكتوراه'];
  var EDU_UNI_FROM = EDU_LEVELS.indexOf('دبلوم');

  var ANNUAL_DAYS = 21;          // الإجازة الاعتيادية في السنة
  var HOURLY_FREE_PER_MONTH = 6; // ساعات زمنية مجانية شهرياً، تسقط إن لم تُستخدم
  var HOURS_PER_DAY = 6;         // كل 6 ساعات زائدة = يوم من الاعتيادية
  var NOT_DEDUCTED = ['وفاة', 'ولادة', 'زواج', 'مرضية', 'استراحة بدل الجمعة', 'بدون راتب', 'عمرة', 'سفر'];

  var LEAVE_TYPES = ['اعتيادية', 'زمنية', 'مرضية', 'وفاة', 'ولادة', 'زواج', 'استراحة بدل الجمعة', 'بدون راتب'];
  var STATUS = { pending: 'معلّقة', approved: 'موافق عليها', rejected: 'مرفوضة' };

  // تنظيف النص: مسافات زائدة، التطويل، التشكيل
  function cleanText(s) {
    if (s == null) return '';
    return String(s).replace(/[\u0640\u064B-\u0652]/g, '').replace(/\s+/g, ' ').trim();
  }

  // توحيد الحروف المتقاربة للمقارنة فقط (لا يُحفظ)
  function normalize(s) {
    return cleanText(s)
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/^ال/, '')
      .replace(/\s/g, '')
      .toLowerCase();
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length, prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  // «هل تقصد؟»: يقترح أقرب قيمة معروفة إن كانت مختلفة قليلاً عن المكتوب
  function suggest(value, known) {
    var v = cleanText(value);
    if (!v || !known || !known.length) return null;
    var nv = normalize(v), best = null, bestD = Infinity;
    for (var i = 0; i < known.length; i++) {
      var k = cleanText(known[i]);
      if (!k) continue;
      if (k === v) return null; // مكتوب صحيحاً
      var nk = normalize(k);
      var d = nk === nv ? 0 : levenshtein(nv, nk);
      var limit = nv.length <= 5 ? 1 : 2;
      if (d <= limit && d < bestD) { best = k; bestD = d; }
    }
    return best;
  }

  // الاسم الرباعي: 4 كلمات على الأقل، «عبد X» تُحسب كلمة واحدة
  function nameWords(name) {
    var s = cleanText(name).replace(/(^|\s)عبد\s+(ال)/g, '$1عبد$2');
    return s ? s.split(' ') : [];
  }
  function validateFullName(name) {
    var s = cleanText(name);
    if (!s) return 'اكتب الاسم الرباعي.';
    if (/[0-9٠-٩]/.test(s)) return 'الاسم لا يحتوي أرقاماً.';
    if (nameWords(s).length < 4) return 'الاسم يجب أن يكون رباعياً (أربعة أسماء على الأقل).';
    return null;
  }

  function eduNeedsUniversity(level) {
    var i = EDU_LEVELS.indexOf(level);
    return i >= EDU_UNI_FROM;
  }

  // تحقق كامل من حقول الموظف الجديدة. يرجع كائن أخطاء {حقل: رسالة}
  function validateEmployee(e, opts) {
    opts = opts || {};
    var err = {};
    var n = validateFullName(e.full_name); if (n) err.full_name = n;
    if (e.gender && e.gender !== 'ذكر' && e.gender !== 'أنثى') err.gender = 'اختر ذكر أو أنثى.';
    if (opts.requireNew && !e.gender) err.gender = 'اختر الجنس.';
    if (e.edu_level && EDU_LEVELS.indexOf(e.edu_level) < 0) err.edu_level = 'اختر الشهادة من القائمة.';
    if (opts.requireNew && !e.edu_level) err.edu_level = 'اختر الشهادة.';
    if (eduNeedsUniversity(e.edu_level)) {
      if (!cleanText(e.university)) err.university = 'اكتب اسم الجامعة.';
      if (!cleanText(e.univ_dept)) err.univ_dept = 'اكتب القسم.';
      if (!cleanText(e.specialization)) err.specialization = 'اكتب التخصص.';
    }
    return err;
  }

  // يجهّز صف الموظف للحفظ: تنظيف، وحذف الجامعة/القسم/التخصص تحت الدبلوم
  function prepareEmployee(e) {
    var out = {};
    for (var k in e) if (Object.prototype.hasOwnProperty.call(e, k)) out[k] = e[k];
    ['full_name', 'family_name', 'university', 'univ_dept', 'specialization'].forEach(function (k) {
      if (k in out) out[k] = cleanText(out[k]);
    });
    if (out.edu_level && !eduNeedsUniversity(out.edu_level)) {
      out.university = ''; out.univ_dept = ''; out.specialization = '';
    }
    return out;
  }

  // ---- التواريخ ----
  function parseDate(s) { var p = String(s || '').split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function fmtDate(d) { return d.toISOString().slice(0, 10); }
  function daysBetween(start, end) {
    if (!start) return 0;
    var a = parseDate(start), b = parseDate(end || start);
    var n = Math.round((b - a) / 86400000) + 1;
    return n > 0 ? n : 0;
  }

  // ---- رصيد الإجازات ----
  // employee: صف الموظف. leaves: كل إجازات الموظف. year: السنة. يرجع ملخص الرصيد.
  function leaveBalance(employee, leaves, year) {
    var daily = (employee && employee.employment_type) === 'أجر يومي';
    var res = { entitled: daily ? 0 : ANNUAL_DAYS, regularUsed: 0, hourlyOverflowDays: 0, months: {}, remaining: 0, daily: daily };
    (leaves || []).forEach(function (l) {
      if (l.status !== STATUS.approved) return;
      var sd = String(l.start_date || '');
      if (sd.slice(0, 4) !== String(year)) return;
      if (l.type === 'اعتيادية') {
        res.regularUsed += Number(l.days) || daysBetween(l.start_date, l.end_date);
      } else if (l.type === 'زمنية') {
        var m = sd.slice(0, 7);
        res.months[m] = (res.months[m] || 0) + (Number(l.hours) || 0);
      }
    });
    Object.keys(res.months).forEach(function (m) {
      var over = res.months[m] - HOURLY_FREE_PER_MONTH;
      if (over > 0) res.hourlyOverflowDays += over / HOURS_PER_DAY;
    });
    res.hourlyOverflowDays = Math.round(res.hourlyOverflowDays * 100) / 100;
    res.regularUsed = Math.round(res.regularUsed * 100) / 100;
    res.remaining = Math.round((res.entitled - res.regularUsed - res.hourlyOverflowDays) * 100) / 100;
    return res;
  }

  function hourlyLeftThisMonth(leaves, month) {
    var used = 0;
    (leaves || []).forEach(function (l) {
      if (l.type === 'زمنية' && l.status !== STATUS.rejected && String(l.start_date || '').slice(0, 7) === month) used += Number(l.hours) || 0;
    });
    return Math.max(0, HOURLY_FREE_PER_MONTH - used);
  }

  // تحقق نموذج الإجازة قبل الإرسال (الخادم يتحقق أيضاً)
  // رصيد الاستراحة بدل الجمعة: منفصل عن رصيد الإجازة. يُكسب بكل جمعة عمل فيها الموظف (خفر الجمعة أو جمعة تضيفها الموارد البشرية)،
  // ويُستهلك بكل طلب استراحة غير مرفوض مربوط بتلك الجمعة. كل جمعة تُستخدم مرة واحدة.
  function fridayBalance(empId, leaves, duties, credits, today) {
    var earned = {};
    (duties || []).forEach(function (d) { if (d && d.employee_id === empId && d.date && d.date <= today && parseDate(d.date).getUTCDay() === 5) earned[d.date] = 'خفر'; });
    (credits || []).forEach(function (dt) { if (dt && dt <= today && parseDate(dt).getUTCDay() === 5) earned[dt] = earned[dt] || 'الموارد البشرية'; });
    var used = {};
    (leaves || []).forEach(function (l) { if (l && l.employee_id === empId && l.type === 'استراحة بدل الجمعة' && l.status !== STATUS.rejected && l.worked_date) used[l.worked_date] = l.status; });
    var dates = Object.keys(earned).sort(), free = dates.filter(function (d) { return !used[d]; });
    return { earned: dates.length, used: Object.keys(used).length, remaining: free.length, free: free, from: earned, usedOn: used };
  }
  function validateLeave(l, today) {
    if (!l.employee_id) return 'اختر الموظف.';
    if (LEAVE_TYPES.indexOf(l.type) < 0) return 'اختر نوع الإجازة.';
    if (!l.start_date) return 'حدّد تاريخ البداية.';
    if (l.type !== 'زمنية' && l.end_date && l.end_date < l.start_date) return 'تاريخ النهاية قبل تاريخ البداية.';
    if (l.type === 'زمنية') {
      var h = Number(l.hours);
      if (!(h > 0) || h > HOURS_PER_DAY) return 'عدد الساعات من 1 إلى ' + HOURS_PER_DAY + '.';
    }
    if (l.type === 'مرضية' && !l.document) return 'الإجازة المرضية تتطلب رفع تقرير طبي.';
    if (l.type === 'استراحة بدل الجمعة') {
      if (!l.worked_date) return 'حدّد يوم الجمعة الذي عمل فيه الموظف.';
      if (parseDate(l.worked_date).getUTCDay() !== 5) return 'التاريخ المحدّد ليس يوم جمعة.';
    }
    if (l.type === 'وفاة' && !cleanText(l.deceased_name)) return 'اكتب اسم المتوفى.';
    return null;
  }


  // مسار الموافقة، مطابق لما تفرضه القاعدة (two_stage و approver):
  // موظف له قائد فريق → قائد الفريق ثم المسؤول المباشر ثم الموارد البشرية
  // قائد فريق أو باك أوفيس (بلا قائد فريق) → المسؤول المباشر ثم الموارد البشرية
  function approvalChain(e) {
    e = e || {};
    var tl = e.team_leader_id || '', dm = e.direct_manager_id || '', id = e.id || '';
    var route = e.approver_route || '', leader = e.is_leader === true || e.is_leader === 'true';
    var steps = [];
    if (!route && !leader && tl && tl !== id && dm && dm !== id && dm !== tl) steps = ['lead', 'mgr'];
    else if (route === 'leader') steps = tl && tl !== id ? ['lead'] : [];
    else if (route === 'manager') steps = dm && dm !== id ? ['mgr'] : [];
    else if (tl && tl !== id && !leader) steps = ['lead'];
    else if (dm && dm !== id) steps = ['mgr'];
    return steps.concat(['hr']);
  }
  var STEP_LABEL = { lead: 'قائد الفريق', mgr: 'المسؤول المباشر', hr: 'الموارد البشرية' };

  // مرحلة الطلب بكلمات بسيطة
  // e (اختياري): سجل صاحب الطلب، حتى تُعرض المرحلة حسب مساره (طلب قائد الفريق يبدأ عند المسؤول المباشر).
  function leaveStage(l, e) {
    if (l.status === STATUS.approved) return 'موافق عليها';
    if (l.status === STATUS.rejected) return 'مرفوضة';
    if (l.hr_checked) return 'لدى مدير الموارد البشرية';
    if (l.mgr_status === 'موافق') return 'لدى الموارد البشرية';
    var chain = e ? approvalChain(e) : null;
    if (l.lead_status === 'موافق') return chain && chain.indexOf('mgr') < 0 ? 'لدى الموارد البشرية' : 'لدى المسؤول المباشر';
    if (chain) return chain[0] === 'mgr' ? 'لدى المسؤول المباشر' : chain[0] === 'hr' ? 'لدى الموارد البشرية' : 'لدى قائد الفريق';
    return 'لدى قائد الفريق';
  }


  // ===================== تقييم الموظفين (KPI) =====================
  // كل مقيّم له بنود بأوزان. كل بند من 1 إلى 5. النتيجة نسبة مئوية موزونة.
  var EVAL_TEMPLATES = {
    leader: { label: 'قائد الفريق', weight: 35, items: [
      { k: 'tasks', t: 'إنجاز المهام اليومية (التنصيب والصيانة)', w: 25 },
      { k: 'quality', t: 'جودة العمل وقلة الشكاوى المرتجعة', w: 20 },
      { k: 'safety', t: 'السلامة: معدات الحماية والحزام والسلّم والقيادة الآمنة', w: 15 },
      { k: 'tidiness', t: 'الترتيب: العدة والسيارة ومكان العمل والمظهر', w: 10 },
      { k: 'time', t: 'الالتزام بوقت الخروج والعودة', w: 10 },
      { k: 'customers', t: 'التعامل مع المشتركين', w: 10 },
      { k: 'team', t: 'العمل ضمن الفريق والتعاون', w: 10 } ] },
    manager: { label: 'المسؤول المباشر', weight: 30, items: [
      { k: 'targets', t: 'تحقيق أهداف الشهر', w: 25 },
      { k: 'discipline', t: 'الانضباط والالتزام بالتعليمات', w: 15 },
      { k: 'behavior', t: 'السلوك مع الزملاء والمسؤولين والمشتركين', w: 15 },
      { k: 'safety', t: 'الالتزام بقواعد السلامة', w: 10 },
      { k: 'initiative', t: 'المبادرة وحل المشكلات', w: 15 },
      { k: 'growth', t: 'تطوّر الأداء عن الشهر السابق', w: 10 },
      { k: 'equipment', t: 'المحافظة على المعدات والسيارة وترتيبها', w: 10 } ] },
    hr: { label: 'الموارد البشرية', weight: 20, items: [
      { k: 'attendance', t: 'الدوام والبصمة والتأخير', w: 30, auto: 'attendance' },
      { k: 'unplanned', t: 'قلة الإجازات المرضية والزمنية غير المخطط لها', w: 20, auto: 'leaves' },
      { k: 'conduct', t: 'السلوك المهني والانضباط الأخلاقي', w: 20 },
      { k: 'policies', t: 'الالتزام بالأنظمة والتعليمات الإدارية', w: 15 },
      { k: 'records', t: 'اكتمال البيانات والمستمسكات', w: 15 } ] },
    // بنود العمّال (غير الفنيين): بنفس وزن المقيّم
    leader_w: { label: 'قائد الفريق', weight: 35, items: [
      { k: 'time', t: 'الالتزام بالدوام ووقت الخروج والعودة', w: 20 },
      { k: 'work', t: 'إنجاز الأعمال المطلوبة منه', w: 20 },
      { k: 'safety', t: 'السلامة: معدات الحماية والقيادة الآمنة', w: 20 },
      { k: 'behavior', t: 'السلوك والتعاون مع الفريق', w: 15 },
      { k: 'tidiness', t: 'الترتيب والنظافة والمظهر', w: 15 },
      { k: 'equipment', t: 'المحافظة على المعدات والعدة والسيارة', w: 10 } ] },
    manager_w: { label: 'المسؤول المباشر', weight: 30, items: [
      { k: 'discipline', t: 'الانضباط والالتزام بالتعليمات', w: 25 },
      { k: 'behavior', t: 'السلوك مع الزملاء والمسؤولين', w: 20 },
      { k: 'safety', t: 'الالتزام بقواعد السلامة', w: 20 },
      { k: 'honesty', t: 'الأمانة وتحمّل المسؤولية', w: 20 },
      { k: 'tidiness', t: 'الترتيب والمحافظة على المعدات', w: 15 } ] },
    backoffice: { label: 'الباك أوفيس', weight: 15, items: [
      { k: 'accuracy', t: 'دقة البيانات والاستمارات المرسلة', w: 30 },
      { k: 'closing', t: 'سرعة إغلاق التذاكر والطلبات', w: 25 },
      { k: 'docs', t: 'التوثيق بالصور والمستندات', w: 20 },
      { k: 'comm', t: 'سرعة الرد والتواصل', w: 15 },
      { k: 'procedure', t: 'الالتزام بالإجراءات', w: 10 } ] }
  };
  function evalKind(role) {
    if (role === 'admin' || role === 'hr' || role === 'hrmanager') return 'hr';
    if (role === 'manager') return 'manager';
    if (role === 'leader') return 'leader';
    return 'backoffice';
  }
  // نوع الموظف: فني أو عامل (يحدده HR في السجل، وإن لم يُحدَّد يُستنتج من العنوان الوظيفي)
  function staffKind(e) {
    if (!e) return 'فني';
    if (e.staff_kind === 'عامل' || e.staff_kind === 'فني') return e.staff_kind;
    return /سائق|سايق|عامل|مجهز|حارس|منظف|خدمات/.test(String(e.job_title || '')) ? 'عامل' : 'فني';
  }
  function evalKindFor(evaluatorKind, emp) { return staffKind(emp) === 'عامل' && EVAL_TEMPLATES[evaluatorKind + '_w'] ? evaluatorKind + '_w' : evaluatorKind; }
  function baseKind(k) { return String(k || '').replace(/_w$/, ''); }
  // عرض الدرجة من 50 (التخزين نسبة مئوية كما هو)
  function ev50(pct) { return pct == null ? '—' : (Math.round(pct) / 2) + ' / 50'; }
  // درجة موزونة من 0 إلى 100
  function evalScore(kind, scores) {
    var tpl = EVAL_TEMPLATES[kind]; if (!tpl) return null;
    var sum = 0, wsum = 0;
    tpl.items.forEach(function (it) {
      var v = Number(scores && scores[it.k]);
      if (v >= 1 && v <= 5) { sum += (v / 5) * it.w; wsum += it.w; }
    });
    return wsum ? Math.round(sum / wsum * 1000) / 10 : null;
  }
  function evalComplete(kind, scores) {
    var tpl = EVAL_TEMPLATES[kind];
    return !!tpl && tpl.items.every(function (it) { var v = Number(scores && scores[it.k]); return v >= 1 && v <= 5; });
  }
  // النتيجة المجمّعة لموظف في شهر: متوسط موزون بين المقيّمين الموجودين
  function evalCombined(evals) {
    var byKind = {};
    (evals || []).forEach(function (e) {
      var kind = baseKind((e.scores && e.scores._kind) || evalKind(e.evaluator_role));
      var t = Number(e.total);
      if (!(t >= 0)) return;
      (byKind[kind] = byKind[kind] || []).push(t);
    });
    var sum = 0, w = 0, parts = {};
    Object.keys(byKind).forEach(function (k) {
      var avg = byKind[k].reduce(function (a, b) { return a + b; }, 0) / byKind[k].length;
      var wt = (EVAL_TEMPLATES[k] || { weight: 10 }).weight;
      parts[k] = Math.round(avg * 10) / 10; sum += avg * wt; w += wt;
    });
    return { total: w ? Math.round(sum / w * 10) / 10 : null, parts: parts };
  }
  function evalGrade(pct) {
    if (pct == null) return '';
    return pct >= 90 ? 'ممتاز' : pct >= 80 ? 'جيد جداً' : pct >= 70 ? 'جيد' : pct >= 50 ? 'متوسط' : 'ضعيف';
  }
  // اقتراح تلقائي لبند الإجازات غير المخطط لها: 0 → 5، 1 → 4، 2 → 3، 3 → 2، أكثر → 1
  function autoUnplannedScore(leaves, month) {
    var n = 0;
    (leaves || []).forEach(function (l) {
      if (l.status === STATUS.rejected) return;
      if (String(l.start_date || '').slice(0, 7) !== month) return;
      if (l.type === 'مرضية') n += 1;
      else if (l.type === 'زمنية') n += 0.5;
      else if (l.type === 'بدون راتب') n += 1;
    });
    return { count: n, score: n === 0 ? 5 : n <= 1 ? 4 : n <= 2 ? 3 : n <= 3 ? 2 : 1 };
  }


  // ===================== فحص متانة السيارة =====================
  var INSPECT_ITEMS = [
    { k: 'tyres', t: 'الإطارات' }, { k: 'brakes', t: 'الفرامل' }, { k: 'oil', t: 'الزيت والسوائل' }, { k: 'lights', t: 'الأضواء والإشارات' },
    { k: 'body', t: 'الهيكل والزجاج' }, { k: 'clean', t: 'النظافة' }, { k: 'ac', t: 'التبريد والتدفئة' }
  ];
  var INSPECT_LEVELS = [{ v: 3, t: 'سليم' }, { v: 2, t: 'يحتاج متابعة' }, { v: 1, t: 'سيئ' }];
  function inspectScore(items) {
    var sum = 0, n = 0, bad = false;
    INSPECT_ITEMS.forEach(function (it) { var v = Number(items && items[it.k]); if (v >= 1 && v <= 3) { sum += v === 3 ? 100 : v === 2 ? 60 : 20; n++; if (v === 1 && (it.k === 'brakes' || it.k === 'tyres')) bad = true; } });
    if (!n) return null;
    var s = Math.round(sum / n);
    return bad ? Math.min(s, 45) : s; // فرامل أو إطارات سيئة تجعل السيارة غير صالحة مهما كان الباقي
  }
  function conditionLabel(score) { return score == null ? 'لم تُفحص' : score >= 80 ? 'جيدة' : score >= 50 ? 'تحتاج صيانة' : 'غير صالحة للطلعات'; }
  // تنبيه الصيانة: بالتاريخ أو بعدّاد الكيلومترات
  function maintenanceDue(v, today) {
    var out = [];
    if (v.next_service_date && v.next_service_date <= today) out.push('موعد الصيانة حلّ');
    if (Number(v.next_service_km) > 0 && Number(v.odometer) >= Number(v.next_service_km)) out.push('تجاوز عدّاد الصيانة');
    if (v.registration_expiry && v.registration_expiry < today) out.push('السنوية منتهية');
    return out;
  }
  function carUsableForTrip(v) { return !(Number(v && v.condition_score) < 50); }

  var R = {
    EDU_LEVELS: EDU_LEVELS, LEAVE_TYPES: LEAVE_TYPES, STATUS: STATUS, NOT_DEDUCTED: NOT_DEDUCTED,
    ANNUAL_DAYS: ANNUAL_DAYS, HOURLY_FREE_PER_MONTH: HOURLY_FREE_PER_MONTH, HOURS_PER_DAY: HOURS_PER_DAY,
    cleanText: cleanText, normalize: normalize, suggest: suggest, levenshtein: levenshtein,
    nameWords: nameWords, validateFullName: validateFullName, eduNeedsUniversity: eduNeedsUniversity,
    validateEmployee: validateEmployee, prepareEmployee: prepareEmployee,
    daysBetween: daysBetween, fmtDate: fmtDate, parseDate: parseDate,
    leaveBalance: leaveBalance, hourlyLeftThisMonth: hourlyLeftThisMonth, validateLeave: validateLeave, leaveStage: leaveStage, approvalChain: approvalChain, STEP_LABEL: STEP_LABEL,
    fridayBalance: fridayBalance, EVAL_TEMPLATES: EVAL_TEMPLATES, evalKind: evalKind, evalScore: evalScore, evalComplete: evalComplete, evalCombined: evalCombined, evalGrade: evalGrade, staffKind: staffKind, evalKindFor: evalKindFor, baseKind: baseKind, ev50: ev50, autoUnplannedScore: autoUnplannedScore,
    INSPECT_ITEMS: INSPECT_ITEMS, INSPECT_LEVELS: INSPECT_LEVELS, inspectScore: inspectScore, conditionLabel: conditionLabel, maintenanceDue: maintenanceDue, carUsableForTrip: carUsableForTrip
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = R;
  else { root.HR = root.HR || {}; root.HR.rules = R; }
})(this);
