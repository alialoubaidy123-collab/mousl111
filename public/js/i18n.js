// اللغة: عربي (الأصل) أو إنكليزي. عند الإنكليزي يصير اتجاه الصفحة من اليسار، وتُترجم نصوص الواجهة المعروفة
// (القوائم والأزرار والعناوين والحقول). بيانات الموظفين والطلبات تبقى كما كُتبت. الاختيار يُحفظ في الجهاز.
(function () {
  window.HR = window.HR || {};
  var EN = {
    // القائمة والعناوين
    'الرئيسية': 'Home', 'بانتظار الاعتماد': 'Pending approval', 'الإجازات': 'Leaves', 'تقديم إجازة': 'Request leave', 'الموظفون': 'Employees', 'تقييم الموظفين': 'Evaluations',
    'الحضور': 'Attendance', 'المركبات': 'Vehicles', 'سيارتي': 'My car', 'معلوماتي': 'My info', 'الخريطة': 'Map', 'الطلعات': 'Trips', 'التقارير': 'Reports',
    'الخطط اليومية': 'Team plans', 'رصيدي': 'My balance', 'الإعدادات': 'Settings', 'حسابي': 'My account', 'تنبيهات المستمسكات': 'Document alerts', 'الزي الموحد': 'Uniform',
    'كشف الخصومات': 'Deductions sheet', 'الدوام والتغطية': 'Shifts & coverage', 'لوحة المؤشرات': 'Dashboard', 'فترة التجربة': 'Probation', 'ترك العمل': 'Exits',
    'التدريب والدورات': 'Training', 'موظف الشهر': 'Employee of the month', 'الأوامر الإدارية': 'Admin orders', 'تدقيق المعلومات': 'Data audit',
    'قاعدة بيانات الموظفين': 'Employee database', 'الصلاحيات': 'Permissions', 'سجل العمليات': 'Activity log', 'دليل الاستخدام': 'User guide', 'المناسبات': 'Occasions',
    'المحادثات': 'Chats', 'طلبات الشراء': 'Purchase requests', 'التعاميم': 'Circulars', 'تبديل الدوام': 'Shift swaps', 'الشكاوى والمقترحات': 'Complaints & suggestions',
    'أوامر للتوقيع': 'Orders to sign', 'ذمم الموظفين': 'Employee custody', 'ذمتي': 'My custody', 'تقرير البصمة الشهري': 'Monthly fingerprint report',
    'العقوبات والإنذارات': 'Warnings & penalties', 'تهيئة الموظف الجديد': 'Onboarding', 'أرشيف الكتب الرسمية': 'Letters archive', 'بصمات الفريق': 'Team punches',
    'الهيكل التنظيمي': 'Org chart', 'توثيق الأجهزة': 'Device approval', 'الحسابات': 'Accounts', 'السلف': 'Advances', 'القائمة': 'Menu',
    // الأدوار والجهة
    'الموارد البشرية': 'HR', 'مدير الموارد البشرية': 'HR manager', 'المسؤول المباشر': 'Direct manager', 'مسؤول مباشر': 'Direct manager', 'قائد الفريق': 'Team leader',
    'قائد فريق': 'Team leader', 'موظف': 'Employee', 'مدير النظام': 'System admin', 'الإدارة العليا': 'Top management', 'عضو فريق': 'Team member', 'جهاز الحضور': 'Attendance kiosk',
    'الطائر الوطني': 'National Bird', 'قسم بي اونلاين': 'B Online department', 'نظام الموارد البشرية': 'HR system',
    // الدخول والحساب
    'دخول': 'Sign in', 'خروج': 'Sign out', 'اسم المستخدم': 'Username', 'كلمة المرور': 'Password', 'تذكّرني على هذا الجهاز': 'Remember me on this device',
    'جارٍ الدخول...': 'Signing in...', 'تأكيد الرمز': 'Confirm code', 'رمز التحقق': 'Verification code', 'سؤال الأمان:': 'Security question:', 'الجواب': 'Answer',
    'رقم الطلب للمطابقة:': 'Request number to match:', 'جارٍ تحميل البيانات...': 'Loading data...', 'إعادة المحاولة': 'Try again', 'حفظ كلمة المرور': 'Save password',
    'كلمتا المرور غير متطابقتين.': 'Passwords do not match.', 'تم تغيير كلمة المرور.': 'Password changed.', 'غيّر كلمة المرور أولاً': 'Change your password first',
    'كلمة المرور الحالية': 'Current password', 'كلمة المرور الجديدة': 'New password', 'تأكيد كلمة المرور': 'Confirm password', 'تغيير كلمة المرور': 'Change password',
    'إظهار كلمة المرور': 'Show password', 'إخفاء كلمة المرور': 'Hide password', 'الإصدار': 'Version',
    // الأصوات والمظهر
    'الأصوات والإشعارات': 'Sounds & notifications', 'رنين المكالمات': 'Call ringtone', 'الرسائل': 'Messages', 'الإشعارات': 'Notifications', 'تجربة': 'Test',
    'مستوى الصوت': 'Volume', 'السماح بإشعارات الجهاز': 'Allow device notifications', 'جرس': 'Bell', 'هادئة': 'Calm', 'سريعة': 'Quick', 'نقرة': 'Click', 'نغمتان': 'Two tones',
    'صاعدة': 'Rising', 'هاتف قديم': 'Old phone', 'المظهر واللغة': 'Appearance & language', 'المظهر': 'Theme', 'اللغة': 'Language', 'تلقائي (حسب الجهاز)': 'Automatic (device)',
    'نهاري': 'Light', 'ليلي': 'Dark', 'العربية': 'Arabic', 'English': 'English', 'عاد الاتصال.': 'Back online.', 'تحديث الآن': 'Update now',
    // عام
    'الموظف': 'Employee', 'التاريخ': 'Date', 'النوع': 'Type', 'منفك': 'Left', 'زمنية': 'Hourly', 'جارٍ التحميل...': 'Loading...', 'ملاحظة': 'Note', 'تنزيل Excel (CSV)': 'Download Excel (CSV)',
    'السبب': 'Reason', 'الحالة': 'Status', 'الشهر': 'Month', 'أمر إداري': 'Admin order', 'صادر': 'Outgoing', 'إلغاء': 'Cancel', 'يوم': 'day', 'من': 'From', 'العنوان': 'Title',
    'وارد': 'Incoming', 'رجوع': 'Back', '→ رجوع': '← Back', 'موافق': 'Approved', 'رفض': 'Reject', 'القسم': 'Department', 'طباعة': 'Print', 'مستند': 'Document', 'العدد': 'Count', 'فريق': 'Team',
    'د.ع': 'IQD', 'الرقم التسلسلي': 'Serial no.', 'مرفوض': 'Rejected', 'اعتيادية': 'Annual', 'أخرى': 'Other', 'مرضية': 'Sick', 'نعم': 'Yes', 'لا': 'No', 'حفظ': 'Save',
    'اختر الموظف': 'Choose employee', 'حذف': 'Delete', 'الفريق': 'Team', 'العهدة': 'Item', 'تاريخ الاستلام': 'Received on', 'الجهة': 'Party', 'المروّج': 'Promoter',
    'المنطقة': 'Area', 'العرض': 'Offer', 'رواتب': 'Salaries', 'العنوان الوظيفي': 'Job title', 'اليوم': 'Today', 'السيارة': 'Car', 'الرقم': 'Number', 'بتاريخ': 'Dated',
    'لفت نظر': 'Notice', 'القيمة': 'Value', 'الموضوع': 'Subject', 'عرض': 'View', 'الاسم': 'Name', 'معلّق': 'Pending', 'في إجازة اليوم': 'On leave today',
    'ملاحظة (اختيارية)': 'Note (optional)', 'كل الأنواع': 'All types', 'إجازة': 'Leave', 'جارٍ الإرسال...': 'Sending...', 'غير محدد': 'Not set', 'اللقب': 'Surname',
    'جارٍ الحفظ...': 'Saving...', 'ملاحظات': 'Notes', 'سنة الصنع': 'Model year', 'رقم اللوحة': 'Plate number', 'حرف اللوحة': 'Plate letter', 'صورة السيارة': 'Car photo',
    'الصنف': 'Category', 'تاريخ الميلاد': 'Date of birth', 'رقم البطاقة الوطنية': 'National ID no.', 'التحصيل الدراسي': 'Education', 'الوقت': 'Time', 'سيارة': 'Car',
    'استقالة': 'Resignation', 'عقوبة خصم': 'Pay deduction', 'بلا قائد': 'No leader', 'تاريخ المباشرة': 'Start date', 'جهاز': 'Device', 'الساعات': 'Hours', 'الدورة': 'Course',
    'بحث': 'Search', 'خطة العمل': 'Work plan', 'فرقة': 'Crew', 'السعر': 'Price', 'الفرقة': 'Crew', 'طلب شراء': 'Purchase request', 'تم الشراء': 'Purchased', 'لديك': 'You have',
    'جديد': 'New', 'تأكيد': 'Confirm', 'طلبات معلّقة': 'Pending requests', 'مكتملة': 'Completed', 'موافقة': 'Approve', 'إلى': 'To', 'الموظفون المستمرون': 'Active employees',
    'الاسم الرباعي': 'Full name', 'الشهادة': 'Degree', 'نوع التعيين': 'Employment type', 'الهاتف': 'Phone', 'لديه سيارة': 'Has a car', 'نوع السيارة': 'Car type', 'اللون': 'Color',
    'المحافظة': 'Province', 'الملكية': 'Ownership', 'معلومات السيارة': 'Car details', 'الصورة الشخصية': 'Photo', 'البريد الإلكتروني': 'Email', 'رقم الهاتف': 'Phone number',
    'اعتماد': 'Approve', 'تحديث معلوماتي': 'Update my info', 'تسجيل الحضور': 'Check in', 'تسجيل الحضور اليومي': 'Daily check-in', 'فتح الموقع': 'Turn on location',
    'شهر': 'Month', 'تنزيل صورة': 'Download image', 'تنزيل PDF': 'Download PDF', 'السعر (د.ع)': 'Price (IQD)', 'الفرق': 'Crews', 'الكمية': 'Quantity', 'عام': 'General', 'النص': 'Text',
    'تم الاطلاع': 'Read', 'اطّلعت عليه': 'Mark as read', 'مقترح': 'Suggestion', 'شكوى': 'Complaint', 'الرمز': 'Code', 'ملف الموظف': 'Employee file', 'مفعّل': 'Active', 'متوقف': 'Disabled',
    'الصلاحية': 'Role', 'المبلغ': 'Amount', 'المتبقي': 'Remaining', 'حدث خطأ غير متوقع.': 'Something went wrong.', 'براءات ذمة مفتوحة': 'Open clearances',
    'لا أحد في إجازة اليوم.': 'Nobody is on leave today.', 'لا توجد طلبات بانتظارك الآن.': 'No requests are waiting for you.', 'مسار الموافقة': 'Approval path',
    'اعتماد نهائي': 'Final approval', 'السبب:': 'Reason:', 'قائد الفريق:': 'Team leader:', 'المسؤول المباشر:': 'Direct manager:', 'تم.': 'Done.', 'تم الرفض.': 'Rejected.', 'ساعة': 'hour',
    'المدة': 'Duration', 'ابحث باسم الموظف': 'Search by employee name', 'كل الحالات': 'All statuses', 'لا توجد إجازات.': 'No leaves.', 'تقديم الطلب': 'Submit request',
    'تاريخ النهاية': 'End date', 'عدد الساعات': 'Hours', 'نوع الإجازة': 'Leave type', 'تاريخ البداية': 'Start date', 'تم تقديم الطلب.': 'Request submitted.', 'رصيد': 'Balance',
    'ابحث بالاسم أو القسم': 'Search by name or department', 'المستمرون': 'Active', 'المنفكّون': 'Left', 'الكل': 'All', 'بيانات ناقصة': 'Missing data', 'اختر': 'Choose', 'ذكر': 'Male',
    'أنثى': 'Female', 'الجنس': 'Gender', 'الجامعة': 'University', 'التخصص': 'Major', 'الرصيد': 'Balance', 'القسم في العمل': 'Work section', 'الحالة:': 'Status:',
    'حفظ الخطة': 'Save plan', 'تصميم خطة جديدة': 'Design a new plan', 'الخطط المصممة': 'Saved plans', 'المعاينة': 'Preview', '+ إضافة فرقة': '+ Add crew', 'شكل الخطة': 'Plan layout',
    'ملء من فرق القائد': 'Fill from leader\'s teams', 'تظليل أصفر': 'Yellow highlight', 'توزيع الفرق الحالي': 'Current team layout', 'نسخ نص للواتساب': 'Copy text for WhatsApp',
    'عنوان الخطة': 'Plan title', 'لون التصميم': 'Color', 'فتح وتعديل': 'Open & edit', 'لا خطط مصممة بعد.': 'No plans yet.',
    'طلب سلفة': 'Advance request', 'سلفي': 'My advances', 'سجل السلف': 'Advances log', 'تسجيل قسط': 'Record installment', 'تصدير CSV': 'Export CSV', 'المبلغ (د.ع)': 'Amount (IQD)',
    'الاستقطاع من الراتب': 'Salary deduction', 'إرسال الطلب لمسؤول الحسابات': 'Send to accounts officer', 'دفعة واحدة': 'One payment', 'القسط': 'Installment', 'فتح الطلبات': 'Open requests',
    'بانتظار الحسابات': 'Awaiting accounts', 'معتمدة': 'Approved', 'مرفوضة': 'Rejected', 'مسددة': 'Paid off',
    'نوع التعميم': 'Circular type', 'تعميم عام': 'General circular', 'تعميم الرواتب': 'Salary circular', 'رواتب شهر': 'Salaries for', 'موعد الصرف': 'Pay date', 'النص ': 'Text',
    'نشر التعميم لكل الموظفين': 'Post circular to all staff', 'حفظ الإعدادات': 'Save settings', 'العمل والدوام': 'Work & shifts', 'الإجازات والتقييم': 'Leaves & evaluation', 'الأمان': 'Security',
    'مسؤول الحسابات (يعتمد السلف)': 'Accounts officer (approves advances)', 'أيام العطلة': 'Days off', 'إرسال': 'Send', 'اكتب رسالتك': 'Type your message',
    'تقييم شهري': 'Monthly evaluation', 'تقييم سنوي': 'Annual evaluation', 'التقييم السنوي': 'Annual evaluation', 'التقرير السنوي': 'Annual report', 'السنة': 'Year', 'المعدل': 'Average',
    'الأحد': 'Sunday', 'الاثنين': 'Monday', 'الثلاثاء': 'Tuesday', 'الأربعاء': 'Wednesday', 'الخميس': 'Thursday', 'الجمعة': 'Friday', 'السبت': 'Saturday'
  };
  function lang() { try { return localStorage.getItem('hr.lang') === 'en' ? 'en' : 'ar'; } catch (e) { return 'ar'; } }
  var on = false, obs = null, ATTR = ['placeholder', 'aria-label', 'title'];
  function tr(s) {
    var k = String(s).trim(); if (!k || !/[\u0600-\u06FF]/.test(k)) return null;
    var v = EN[k]; if (v != null) return String(s).replace(k, v);
    // عبارة معروفة يتبعها رقم أو قيمة غير عربية، مثل «الإصدار 3.17.0» أو «طلبات معلّقة: 3»
    var m = k.match(/^([\u0600-\u06FF][^:0-9a-zA-Z]*?)(\s*[:：]?\s*)([^\u0600-\u06FF]+)$/);
    if (m && EN[m[1].trim()] != null) return String(s).replace(k, EN[m[1].trim()] + (m[2].indexOf(':') >= 0 ? ': ' : ' ') + m[3]);
    return null;
  }
  function walk(root) {
    if (!on || !root) return;
    if (root.nodeType === 3) { var t = tr(root.nodeValue); if (t != null) root.nodeValue = t; return; }
    if (root.nodeType !== 1 || root.tagName === 'SCRIPT' || root.tagName === 'STYLE' || root.tagName === 'TEXTAREA' || root.isContentEditable) return;
    ATTR.forEach(function (a) { if (root.hasAttribute && root.hasAttribute(a)) { var t = tr(root.getAttribute(a)); if (t != null) root.setAttribute(a, t); } });
    for (var n = root.firstChild; n; n = n.nextSibling) walk(n);
  }
  function apply() {
    on = lang() === 'en';
    var de = document.documentElement; de.lang = on ? 'en' : 'ar'; de.dir = on ? 'ltr' : 'rtl';
    if (on && !obs && window.MutationObserver) {
      obs = new MutationObserver(function (ms) { ms.forEach(function (m) { if (m.type === 'characterData') walk(m.target); else m.addedNodes.forEach(walk); }); });
      obs.observe(de, { childList: true, subtree: true, characterData: true });
    }
    if (on && document.body) walk(document.body);
  }
  apply();
  document.addEventListener('DOMContentLoaded', apply);
  HR.i18n = { lang: lang, set: function (v) { try { localStorage.setItem('hr.lang', v === 'en' ? 'en' : 'ar'); } catch (e) {} location.reload(); }, t: function (s) { return lang() === 'en' && EN[s] ? EN[s] : s; } };
})();
