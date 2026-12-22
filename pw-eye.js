// عدسة العين: إظهار وإخفاء كلمة المرور في كل حقول كلمة المرور (الدخول، تغيير كلمة المرور، إنشاء الحسابات...)
(function () {
  var EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  var css = '.pwx{position:relative;display:block}' +
    '.pwx>input{padding-left:44px!important}' +
    '.pwx-btn{position:absolute;left:6px;top:50%;transform:translateY(-50%);width:34px;height:34px;display:flex;align-items:center;justify-content:center;' +
    'border:0;border-radius:8px;background:transparent;color:#6b7280;cursor:pointer;padding:0;margin:0;z-index:2}' +
    '.pwx-btn:hover,.pwx-btn:focus-visible{background:rgba(42,74,168,.10);color:#2a4aa8;outline:none}' +
    '@media (prefers-color-scheme:dark){.pwx-btn{color:#9aa4b5}.pwx-btn:hover,.pwx-btn:focus-visible{background:rgba(255,255,255,.08);color:#dbe3f4}}';
  function addStyle() {
    if (document.getElementById('pwx-style')) return;
    var s = document.createElement('style'); s.id = 'pwx-style'; s.textContent = css; document.head.appendChild(s);
  }
  function enhance(input) {
    if (input.dataset.pwx) return;
    input.dataset.pwx = '1';
    var wrap = document.createElement('span'); wrap.className = 'pwx';
    input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'pwx-btn'; b.tabIndex = 0;
    var set = function (shown) {
      input.type = shown ? 'text' : 'password';
      b.innerHTML = shown ? EYE_OFF : EYE;
      b.title = shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور';
      b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', shown ? 'true' : 'false');
    };
    set(false);
    b.addEventListener('mousedown', function (e) { e.preventDefault(); }); // لا يُفقد التركيز من الحقل
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); set(input.type === 'password'); input.focus(); });
    // عند إرسال النموذج تعود كلمة المرور مخفية
    var f = input.form; if (f && !f.dataset.pwx) { f.dataset.pwx = '1'; f.addEventListener('submit', function () { f.querySelectorAll('.pwx>input').forEach(function (i) { i.type = 'password'; }); }, true); }
    wrap.appendChild(b);
  }
  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.matches && root.matches('input[type="password"]')) enhance(root);
    root.querySelectorAll('input[type="password"]').forEach(enhance);
  }
  function start() {
    addStyle(); scan(document.body);
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) { var a = ms[i].addedNodes; for (var j = 0; j < a.length; j++) if (a[j].nodeType === 1) scan(a[j]); }
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
