// الاتصال بدوال القاعدة. كل الطلبات تمر من هنا.
(function () {
  'use strict';
  var C = HR.config;
  var TOKEN_KEY = 'hr310_token';

  function storage() {
    return localStorage.getItem(TOKEN_KEY + '_remember') === '1' ? localStorage : sessionStorage;
  }
  // على mousl111 نفسه: إن كان الموظف داخلاً في النظام الحالي نستخدم جلسته نفسها فلا يحتاج دخولاً ثانياً
  // توثيق الجهاز من الواجهة السابقة يبقى صالحاً: نقرأ مفتاحها أيضاً
  function trustOf(username) {
    var u = String(username || '').toLowerCase(), raw = String(username || '');
    try { return localStorage.getItem('hr310_trust_' + u) || localStorage.getItem('hr.trust.' + u) || localStorage.getItem('hr.trust.' + raw) || localStorage.getItem('hr.trust') || null; } catch (e) { return null; }
  }
  function sharedToken() { try { var t = localStorage.getItem('hr.cloud.token'); return t && /^[0-9a-f]{64}$/.test(t) ? t : null; } catch (e) { return null; } }
  function getToken() { return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || (localStorage.getItem(TOKEN_KEY + '_noshare') ? null : sharedToken()); }
  function setToken(t, remember) {
    clearToken(); localStorage.removeItem(TOKEN_KEY + '_noshare');
    if (remember) { localStorage.setItem(TOKEN_KEY + '_remember', '1'); localStorage.setItem(TOKEN_KEY, t); }
    else sessionStorage.setItem(TOKEN_KEY, t);
  }
  function clearToken() {
    localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY + '_remember'); sessionStorage.removeItem(TOKEN_KEY);
    if (sharedToken()) localStorage.setItem(TOKEN_KEY + '_noshare', '1');
  }

  // رسالة خطأ مفهومة للمستخدم، بلا تفاصيل تقنية
  function friendly(body, status) {
    var msg = body && (body.message || body.error || body.hint);
    if (typeof msg === 'string' && /[\u0600-\u06FF]/.test(msg)) return msg; // رسائل القاعدة عربية أصلاً
    if (status === 0) return 'تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.';
    if (status === 401 || /session|جلسة/i.test(String(msg))) return 'انتهت الجلسة. سجّل الدخول من جديد.';
    if (status === 429) return 'طلبات كثيرة في وقت قصير. انتظر دقيقة ثم حاول.';
    return 'حدث خطأ غير متوقع. حاول مرة أخرى.';
  }

  function ApiError(message, status, raw) { this.message = message; this.status = status; this.raw = raw; }
  ApiError.prototype = Object.create(Error.prototype);

  function rpc(name, args) {
    if (!/^[a-z_]+$/.test(name)) return Promise.reject(new ApiError('اسم دالة غير صالح', 0));
    return fetch(C.supabaseUrl + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: C.anonKey, Authorization: 'Bearer ' + C.anonKey },
      body: JSON.stringify(args || {}),
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer'
    }).then(function (res) {
      return res.text().then(function (txt) {
        var body = null;
        try { body = txt ? JSON.parse(txt) : null; } catch (e) { body = null; }
        if (!res.ok) {
          var err = new ApiError(friendly(body, res.status), res.status, body);
          if (/انتهت|غير صالحة|سجّل الدخول|need/i.test(err.message) && HR.api.onAuthLost) HR.api.onAuthLost();
          throw err;
        }
        return body;
      });
    }, function () { throw new ApiError(friendly(null, 0), 0); });
  }

  function withToken(name, args) {
    var t = getToken();
    if (!t) return Promise.reject(new ApiError('سجّل الدخول أولاً.', 401));
    var a = { p_token: t };
    for (var k in args) if (Object.prototype.hasOwnProperty.call(args, k)) a[k] = args[k];
    return rpc(name, a);
  }

  function deviceInfo() {
    var id = localStorage.getItem('hr310_device');
    if (!id) {
      var b = new Uint8Array(16); crypto.getRandomValues(b);
      id = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      localStorage.setItem('hr310_device', id);
    }
    var ua = navigator.userAgent;
    var os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'macOS' : 'Linux';
    var br = /Electron/.test(ua) ? 'تطبيق الحاسوب' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'متصفح';
    return { id: id, ua: ua.slice(0, 200), platform: /Electron/.test(ua) ? 'desktop' : 'web', os: os, browser: br, app: C.version };
  }

  HR.api = {
    ApiError: ApiError, getToken: getToken, setToken: setToken, clearToken: clearToken, onAuthLost: null,
    login: function (o) {
      return rpc('hr_login', {
        p_username: o.username, p_password: o.password, p_device: deviceInfo(),
        p_otp: o.otp || null, p_trust: trustOf(o.username), p_remember: !!o.remember,
        p_req: o.req || null, p_answer: o.answer || null, p_via: o.via || null
      });
    },
    saveTrust: function (username, trust) { if (trust) { var u = String(username || '').toLowerCase(); localStorage.setItem('hr310_trust_' + u, trust); try { localStorage.setItem('hr.trust.' + u, trust); } catch (e) {} } },
    me: function () { return withToken('hr_me', {}); },
    data: function () { return withToken('hr_data', {}); },
    op: function (table, op, row, id) { return withToken('hr_op', { p_op: { table: table, op: op, row: row || {}, id: id || null } }); },
    rpcRaw: function (name, args) { if (!/^hr_(eval_(list|save)|vehicles_team|vehicle_inspect)$/.test(name)) return Promise.reject(new ApiError('دالة غير مسموحة', 0)); return withToken(name, args); },
    carGet: function () { return withToken('hr_car_get', {}); },
    carRemove: function (emp) { return withToken('hr_car_remove', { p_emp: emp }); },
    ot: function (name, args) { return withToken('hr_ot', { p_name: name, p_args: args || {} }); },
    sess: function (name, args) { return withToken('hr_sess', { p_name: name, p_args: args || {} }); },
    push: function (name, args) { return withToken('hr_push', { p_name: name, p_args: args || {} }); },
    custody: function (name, args) { return withToken('hr_custody', { p_name: name, p_args: args || {} }); },
    ann: function (name, args) { return withToken('hr_ann', { p_name: name, p_args: args || {} }); },
    carSubmitFor: function (emp, has, car, photos) { return withToken('hr_car_submit_for', { p_emp: emp, p_has: !!has, p_car: car || null, p_photos: photos || null }); },
    carSubmit: function (has, car, photos) { return withToken('hr_car_submit', { p_has: !!has, p_car: car || null, p_photos: photos || null }); },
    call: function (name, args) { return withToken('hr_rpc', { p_name: name, p_args: args || {} }); },
    bioGet: function (from, to) { return withToken('hr_bio_get', { p_from: from, p_to: to }); },
    bioKey: function () { return withToken('hr_bio_key', {}); },
    bioMap: function (code, empId) { return withToken('hr_bio_op', { p_op: 'map', p_row: { code: code, emp_id: empId || '' } }); },
    x: function (name, args) { return withToken('hr_x', { p_name: name, p_args: args || {} }); },
    adv: function (name, args) { return withToken('hr_adv', { p_name: name, p_args: args || {} }); },
    tripList: function (from) { return withToken('hr_trip_list', { p_from: from || null }); },
    tripSubmit: function (t) { return withToken('hr_trip_submit', { p_trip: t }); },
    tripDecide: function (id, ok, note) { return withToken('hr_trip_decide', { p_id: id, p_approve: !!ok, p_note: note || '' }); },
    trk: function (name, args) { return withToken('hr_trk', { p_name: name, p_args: args || {} }); },
    setContact: function (email, phone2, noPhone2) { return withToken('hr_set_contact', { p_email: email || null, p_phone2: phone2 || null, p_no_phone2: !!noPhone2 }); },
    release: function () { return rpc('hr_release', {}); },
    logout: function () { var t = getToken(); clearToken(); return t ? rpc('hr_logout', { p_token: t }).catch(function () {}) : Promise.resolve(); }
  };
})();
