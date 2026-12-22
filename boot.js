"use strict";
// تشغيل ذكي: إذا كانت نسخة الموقع أحدث أو مساوية للنسخة المثبتة، يفتح البرنامج النظام من الموقع مباشرة
// فتصل كل التحديثات تلقائياً بدون تنزيل أو تثبيت. وإذا لم يتوفر الإنترنت أو كان الموقع أقدم، يفتح النسخة المثبتة.
(function () {
  var BUNDLED = '3.9.20', SITE = 'https://mousl111.netlify.app/';
  function newerOrSame(a, b) { a = String(a).split('.').map(Number); b = String(b).split('.').map(Number); for (var i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); } return true; }
  var done = false;
  function go(url) { if (done) return; done = true; location.replace(url); }
  var t = setTimeout(function () { go('index.html'); }, 4000);
  try {
    fetch(SITE + 'version.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { clearTimeout(t); go(j && j.version && newerOrSame(j.version, BUNDLED) ? SITE + 'index.html' : 'index.html'); })
      .catch(function () { clearTimeout(t); go('index.html'); });
  } catch (e) { go('index.html'); }
})();
