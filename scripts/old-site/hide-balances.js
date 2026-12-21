
// --- أرصدة الإجازات تراها الموارد البشرية فقط (أُضيف مع الواجهة 3.10) ---
(function () {
  var ROLE = null, TOK = null, HR = /^(admin|hr|hrmanager)$/, RX = /رصيد|الأرصدة|متجاوز/;
  function role() {
    var t = ''; try { t = localStorage.getItem('hr.cloud.token') || ''; } catch (e) {}
    if (!t) { ROLE = null; TOK = null; return null; }
    if (t !== TOK) {
      TOK = t; ROLE = null;
      var c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {}
      var url = ((c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co').replace(/\/$/, ''), key = (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o';
      fetch(url + '/rest/v1/rpc/hr_me', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: t }) })
        .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { ROLE = (j && j.role) || ''; sweep(); }).catch(function () { TOK = null; });
    }
    return ROLE;
  }
  function hide(el) { if (el && el.nodeType === 1 && !el.hasAttribute('data-nobal')) { el.setAttribute('data-nobal', '1'); el.style.setProperty('display', 'none', 'important'); } }
  function sweep() {
    var r = role(), b = document.body;
    if (!b || !r || HR.test(r)) return;
    b.querySelectorAll('[data-v="balances"],[data-v="over"],[data-act="export-balances"],[data-act="team-xlsx"]').forEach(hide);
    b.querySelectorAll('button,a,h2,h3,h4,dt,p,li,small,.error-box,.info-box,.me-banner,.mini-stats>div').forEach(function (el) {
      if (el.hasAttribute('data-nobal')) return;
      var t = el.textContent || '';
      if (t.length > 400 || !RX.test(t)) return;
      hide(el);
      if (el.tagName === 'DT') hide(el.nextElementSibling);
      if (el.tagName === 'H3' && el.classList.contains('me-h')) { var n = el.nextElementSibling; if (n && n.classList.contains('mini-stats')) hide(n); }
    });
    b.querySelectorAll('table').forEach(function (tb) {
      tb.querySelectorAll('thead th').forEach(function (th, i) {
        if (!/رصيد/.test(th.textContent || '')) return;
        hide(th); tb.querySelectorAll('tbody tr').forEach(function (tr) { if (tr.children.length > i) hide(tr.children[i]); });
      });
    });
  }
  var queued = false;
  function soon() { if (queued) return; queued = true; setTimeout(function () { queued = false; sweep(); }, 60); }
  function start() { sweep(); try { new MutationObserver(soon).observe(document.body, { childList: true, subtree: true }); } catch (e) {} setInterval(sweep, 2000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

// --- تحديث المعلومات الإجباري: حين تجعله الموارد البشرية إجبارياً لا يُستخدم الموقع قبل إرساله (أُضيف مع الواجهة 3.10) ---
(function () {
  var TOK = null, NEXT = 0, MUST = false, REQ = 'إجباري: ';
  function cfg() { var c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {} return { url: ((c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co').replace(/\/$/, ''), key: (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o' }; }
  function rpc(name, body) { var c = cfg(); return fetch(c.url + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: c.key, Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.ok ? r.json() : null; }); }
  function show() {
    var o = document.getElementById('hrMustUpd');
    if (!MUST) { if (o) o.remove(); return; }
    if (o || !document.body) return;
    o = document.createElement('div'); o.id = 'hrMustUpd';
    o.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;background:rgba(10,30,36,.92);display:flex;align-items:center;justify-content:center;padding:20px;direction:rtl;font-family:inherit');
    var card = document.createElement('div'); card.setAttribute('style', 'background:#fff;color:#1d2a2e;border-radius:14px;max-width:420px;width:100%;padding:22px;text-align:center;line-height:1.8');
    var t = document.createElement('h2'); t.textContent = 'تحديث المعلومات إجباري'; t.setAttribute('style', 'margin:0 0 8px;font-size:20px');
    var p = document.createElement('p'); p.textContent = 'طلبت الموارد البشرية تحديث معلوماتك، ولا يمكن استخدام البرنامج قبل إرسالها.';
    var a = document.createElement('a'); a.href = 'v3/?view=myinfo'; a.textContent = 'تحديث معلوماتي الآن';
    a.setAttribute('style', 'display:inline-block;margin-top:10px;background:#0e5a6b;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700');
    card.appendChild(t); card.appendChild(p); card.appendChild(a); o.appendChild(card); document.body.appendChild(o);
  }
  function check() {
    var t = ''; try { t = localStorage.getItem('hr.cloud.token') || ''; } catch (e) {}
    if (!t) { TOK = null; MUST = false; show(); return; }
    if (t === TOK && Date.now() < NEXT) { show(); return; }
    TOK = t; NEXT = Date.now() + 5 * 60 * 1000;
    rpc('hr_me', { p_token: t }).then(function (me) {
      if (!me || /^(admin|hr|hrmanager)$/.test(me.role || '') || !me.employee_id) { MUST = false; show(); return; }
      return rpc('hr_data', { p_token: t }).then(function (d) {
        var e = ((d && d.employees) || []).filter(function (x) { return x && x.id === me.employee_id; })[0];
        MUST = !!(e && e.upd && e.upd.open && String(e.upd.note || '').indexOf(REQ) === 0 && !e.upd_pending);
        show();
      });
    }).catch(function () { NEXT = 0; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check); else check();
  setInterval(check, 3000);
})();

// --- زر «حذف» على بطاقة السيارة للموارد البشرية (أُضيف مع الواجهة 3.10) ---
(function () {
  var ROLE = null, TOK = null;
  function cfg() { var c = null; try { c = JSON.parse(localStorage.getItem('hr.config.v1')); } catch (e) {} return { url: ((c && c.url) || 'https://bgrhqvjnftfiuctjubft.supabase.co').replace(/\/$/, ''), key: (c && c.key) || 'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o' }; }
  function tok() { try { return localStorage.getItem('hr.cloud.token') || ''; } catch (e) { return ''; } }
  function rpc(name, body) {
    var c = cfg();
    return fetch(c.url + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: c.key, Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { if (!r.ok) throw new Error((j && j.message) || 'تعذّر الحذف'); return j; }); });
  }
  function role() {
    var t = tok();
    if (!t) { ROLE = null; TOK = null; return null; }
    if (t !== TOK) { TOK = t; ROLE = null; rpc('hr_me', { p_token: t }).then(function (j) { ROLE = (j && j.role) || ''; }).catch(function () { TOK = null; }); }
    return ROLE;
  }
  function btn(text, style) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn xs' + (style ? ' ' + style : ''); b.textContent = text; return b; }
  function addButtons() {
    if (!/^(admin|hr|hrmanager)$/.test(role() || '')) return;
    document.querySelectorAll('.veh-card [data-act="veh-add-photo"][data-id]').forEach(function (photoBtn) {
      var foot = photoBtn.parentNode;
      if (!foot || foot.querySelector('[data-hr-del]')) return;
      var id = photoBtn.getAttribute('data-id'), card = photoBtn.closest('.veh-card');
      var del = btn('حذف', 'danger'); del.setAttribute('data-hr-del', '1');
      del.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var nameEl = card && card.querySelector('.veh-body h3, .veh-body strong, h3');
        var who = nameEl ? nameEl.textContent.trim() : 'هذا الموظف';
        var box = document.createElement('div'); box.setAttribute('style', 'flex-basis:100%;margin-top:8px;padding:10px;border-radius:10px;background:rgba(200,40,40,.12);line-height:1.7');
        var p = document.createElement('div'); p.textContent = 'حذف معلومات سيارة ' + who + ' نهائياً؟ لا يمكن التراجع.';
        var yes = btn('نعم، احذف', 'danger'), no = btn('إلغاء');
        no.addEventListener('click', function (e) { e.stopPropagation(); box.remove(); del.disabled = false; });
        yes.addEventListener('click', function (e) {
          e.stopPropagation(); yes.disabled = true; yes.textContent = 'جارٍ الحذف…';
          rpc('hr_op', { p_token: tok(), p_op: { table: 'vehicles', op: 'remove', row: {}, id: id } })
            .then(function () { if (card) card.remove(); })
            .catch(function (er) { yes.disabled = false; yes.textContent = 'نعم، احذف'; p.textContent = 'لم تُحذف: ' + er.message; });
        });
        box.appendChild(p); box.appendChild(yes); box.appendChild(document.createTextNode(' ')); box.appendChild(no);
        del.disabled = true; foot.appendChild(box);
      });
      foot.insertBefore(del, photoBtn.nextSibling);
    });
  }
  var q = false;
  function soon() { if (q) return; q = true; setTimeout(function () { q = false; addButtons(); }, 80); }
  function start() { addButtons(); try { new MutationObserver(soon).observe(document.body, { childList: true, subtree: true }); } catch (e) {} setInterval(addButtons, 2000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
