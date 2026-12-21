#!/usr/bin/env python3
"""تعديلات صغيرة على الموقع الحالي قبل النشر، كل تعديل يتحقق من وجود النص الأصلي وإلا يتوقف.
1) زر «الخطط والتقييم» العائم يظهر لقائد الفريق والموارد البشرية فقط، لا للموظفين.
2) زر «الواجهة الجديدة» يفتح /v3 للجميع بعد الدخول.
4) أرصدة الإجازات تُخفى عن غير الموارد البشرية.
الاستخدام: patch-old-site.py <مجلد النشر>"""
import sys, pathlib
root = pathlib.Path(sys.argv[1])
p = root / 'plan-link.js'
s = p.read_text(encoding='utf-8')
OLD_APPEND = "box.appendChild(a); box.appendChild(c);"
OLD_CREATE = "var a = document.createElement('a'); a.href = 'plan.html';"
if s.count(OLD_APPEND) != 1 or s.count(OLD_CREATE) != 1 or 'function logged()' not in s:
    sys.exit('plan-link.js لا يطابق الشكل المتوقع، توقفت دون تعديل')
ROLE_FN = """
  // دور المستخدم: زر الخطط والتقييم لقائد الفريق والموارد البشرية فقط
  var ROLE = null, ROLE_TOK = null;
  function myRole() {
    var t = ''; try { t = localStorage.getItem('hr.cloud.token') || ''; } catch (e) {}
    if (t && t !== ROLE_TOK) {
      ROLE_TOK = t; ROLE = null;
      var c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {}
      var url = ((c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co').replace(/\\/$/, ''), key = (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o';
      fetch(url + '/rest/v1/rpc/hr_me', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: t }) })
        .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { ROLE = (j && j.role) || ''; var b = document.getElementById('hrExtraBtns'); if (b) b.remove(); }).catch(function () { ROLE_TOK = null; });
    }
    return ROLE;
  }
  function canPlan() { var r = myRole(); return r === 'leader' || r === 'admin' || r === 'hr' || r === 'hrmanager'; }
"""
s = s.replace("  function logged() {", ROLE_FN + "  function logged() {", 1)
s = s.replace(OLD_APPEND, "if (canPlan()) box.appendChild(a); box.appendChild(c); var nv = document.createElement('a'); nv.href = 'v3/'; nv.textContent = 'الواجهة الجديدة'; nv.setAttribute('style', BTN + ';background:#0e5a6b'); box.appendChild(nv);", 1)
if "var BTN = " not in s:
    sys.exit('plan-link.js بلا BTN، توقفت')
# 4) أرصدة الإجازات للموارد البشرية فقط: تُخفى عن الموظف وقائد الفريق والمسؤول المباشر والإدارة
extra = (pathlib.Path(__file__).parent / 'old-site' / 'hide-balances.js').read_text(encoding='utf-8')
if 'data-nobal' in s:
    sys.exit('plan-link.js فيه إخفاء الأرصدة مسبقاً، توقفت')
s = s.rstrip('\n') + '\n' + extra
p.write_text(s, encoding='utf-8')
# 3) السماح بتشغيل WebAssembly فقط (لقراءة المستمسكات في /v3)؛ بلا eval
hp = root / '_headers'
if hp.exists():
    hs = hp.read_text(encoding='utf-8')
    if hs.count("script-src 'self';") >= 1 and "wasm-unsafe-eval" not in hs.split('# --- الواجهة الجديدة')[0]:
        head, sep, tail = hs.partition('# --- الواجهة الجديدة')
        head = head.replace("script-src 'self';", "script-src 'self' 'wasm-unsafe-eval';")
        hp.write_text(head + sep + tail, encoding='utf-8')
        print("_headers: أُضيف 'wasm-unsafe-eval' لسياسة الموقع")
print('plan-link.js: زر الخطط لقائد الفريق والموارد البشرية فقط + زر «الواجهة الجديدة» للجميع')
