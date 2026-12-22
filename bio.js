"use strict";
{
const $=i=>document.getElementById(i);
const CFG=(()=>{let c=null;try{c=JSON.parse(localStorage.getItem('hr.config.v1'))}catch(e){}return{url:(c&&c.url)||'https://bgrhqvjnftfiuctjubft.supabase.co',key:(c&&c.key)||'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o'}})();
const TOK=()=>{try{return localStorage.getItem('hr.cloud.token')||''}catch(e){return ''}};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const TZ='Asia/Baghdad';
const fmtD=new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'});
const fmtT=new Intl.DateTimeFormat('en-GB',{timeZone:TZ,hour:'2-digit',minute:'2-digit',hour12:false});
const dayOf=t=>fmtD.format(new Date(t));
const hm=t=>fmtT.format(new Date(t));
const mins=s=>{const [h,m]=String(s).split(':').map(Number);return h*60+m};
const today=()=>fmtD.format(new Date());
const DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const pd=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const dmy=s=>s.split('-').reverse().join('-');
const isFri=s=>pd(s).getDay()===5;

let ME=null,D=null,view='day',filt='all',busy=false;

function st(t,bad){const e=$('st');e.textContent=t;e.className='sync'+(bad?' bad':'')}
async function api(fn,args){
 const r=await fetch(CFG.url.replace(/\/$/,'')+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'apikey':CFG.key,'Authorization':'Bearer '+CFG.key,'Content-Type':'application/json'},body:JSON.stringify(Object.assign({p_token:TOK()},args||{}))});
 const txt=await r.text();let j=null;try{j=txt?JSON.parse(txt):null}catch(e){}
 if(!r.ok){const m=(j&&(j.message||j.error))||txt||('HTTP '+r.status);
  if(/HR_ONLY/.test(m)){document.querySelector('main').innerHTML='';$('loginGate').hidden=false;$('gateMsg').textContent='هذه الصفحة للموارد البشرية فقط.';$('loginGate').querySelector('h2').textContent='غير مسموح'}
  if(/HR_AUTH|HR_WEAK|HR_2FA/.test(m)){$('loginGate').hidden=false;$('gateMsg').textContent=m.replace(/^.*HR_[A-Z0-9]+:\s*/,'')}
  if(/Could not find the function|PGRST202|schema cache/i.test(m))throw new Error('الخادم لم يُحدَّث بعد.');
  throw new Error(m)}
 return j;
}

/* ---------- حساب الحضور ---------- */
function shiftOf(p,first){
 const w=String(p.wh||'');const m=/صباح/.test(w),e=/مسائ/.test(w);
 const M=mins(D.cfg.morning||'09:00'),E=mins(D.cfg.evening||'16:00');
 if(m&&!e)return{name:'صباحي',start:M};
 if(e&&!m)return{name:'مسائي',start:E};
 if(first!=null)return Math.abs(first-M)<=Math.abs(first-E)?{name:'صباحي',start:M}:{name:'مسائي',start:E};
 return{name:m&&e?'صباحي/مسائي':'—',start:null};
}
function leaveOn(id,day){return (D.leaves||[]).filter(l=>l.e===id&&l.s<=day&&(l.en||l.s)>=day)}
function dayRow(p,day,byCode){
 const ps=p.code?(byCode[p.code]||[]).filter(x=>x.d===day):[];
 const lv=leaveOn(p.id,day);const full=lv.find(l=>l.type!=='زمنية');const hourly=lv.find(l=>l.type==='زمنية');
 const r={p,ps,inT:ps[0]?.hm||'',outT:ps.length>1?ps[ps.length-1].hm:'',lv:full,hourly,late:0,kind:''};
 const first=ps[0]?mins(ps[0].hm):null;const sh=shiftOf(p,first);r.shift=sh.name;
 if(!p.code){r.kind='un'}
 else if(ps.length){
  if(sh.start!=null&&first>sh.start+(+D.cfg.grace||0)){r.late=first-sh.start;r.kind='late'}else r.kind='ok';
 }
 else if(full)r.kind='lv';
 else if(isFri(day))r.kind='off';
 else if(day===today()&&sh.start!=null){const now=mins(hm(Date.now()));r.kind=now<sh.start+(+D.cfg.grace||0)?'wait':'abs'}
 else r.kind='abs';
 return r;
}
const TAG={ok:['حاضر','t-ok'],late:['متأخر','t-late'],abs:['لم يبصم','t-abs'],lv:['إجازة','t-lv'],off:['جمعة','t-off'],un:['غير مربوط بالبصمة','t-un'],wait:['لم يبدأ دوامه','t-off']};
function tagOf(r){let [t,c]=TAG[r.kind];if(r.kind==='late')t+=' '+r.late+' د';if(r.kind==='lv')t+=' ('+r.lv.type+')';
 let h=`<span class="tag ${c}">${esc(t)}</span>`;if(r.hourly)h+=` <span class="tag t-lv">زمنية${r.hourly.h?' '+esc(r.hourly.h)+' س':''}</span>`;return h}
function byCodeMap(){const m={};for(const x of D.punches||[]){(m[x.c]=m[x.c]||[]).push({d:dayOf(x.t),hm:hm(x.t),s:x.s})}return m}

/* ---------- حضور اليوم ---------- */
let dayRows=[];
function renderDay(){
 if(!D)return;const day=$('day').value||today();const bc=byCodeMap();
 dayRows=(D.people||[]).map(p=>dayRow(p,day,bc));
 const c={all:dayRows.length,ok:0,late:0,abs:0,lv:0,un:0};for(const r of dayRows)if(c[r.kind]!=null)c[r.kind]++;
 const K=[['all','الكل',''],['ok','حاضرون','ok'],['late','متأخرون','late'],['abs','لم يبصموا','abs'],['lv','إجازات','lv']];
 if(c.un)K.push(['un','غير مربوطين','']);
 $('kpis').innerHTML=K.map(([k,l,cl])=>`<button type="button" class="kpi ${cl}" data-f="${k}" aria-pressed="${filt===k}"><b>${k==='ok'?c.ok+c.late:c[k]}</b><span>${l}</span></button>`).join('');
 const q=$('q').value.trim();
 const rows=dayRows.filter(r=>(filt==='all'||r.kind===filt||(filt==='ok'&&r.kind==='late'))&&(!q||String(r.p.name).includes(q)));
 const ord={abs:0,late:1,un:2,wait:3,ok:4,lv:5,off:6};rows.sort((a,b)=>(ord[a.kind]-ord[b.kind])||(b.late-a.late)||String(a.p.name).localeCompare(b.p.name,'ar'));
 $('dayBody').innerHTML=rows.map((r,i)=>`<tr><td class="num">${i+1}</td><td>${esc(r.p.name)}</td><td>${esc(r.shift)}</td><td class="num">${r.inT||'—'}</td><td class="num">${r.outT||'—'}</td><td class="num">${r.ps.length||''}</td><td>${tagOf(r)}</td></tr>`).join('')||'<tr><td colspan="7" class="mut">لا توجد نتائج.</td></tr>';
 $('dayNote').textContent=`${DAYS[pd(day).getDay()]} ${dmy(day)} — الصباحي ${D.cfg.morning}، المسائي ${D.cfg.evening}، مهلة السماح ${D.cfg.grace} دقائق.`;
}
function dayText(){const day=$('day').value||today();
 const L=dayRows.filter(r=>r.kind==='late').sort((a,b)=>b.late-a.late),A=dayRows.filter(r=>r.kind==='abs'),V=dayRows.filter(r=>r.kind==='lv');
 let t=`*الحضور بالبصمة — ${DAYS[pd(day).getDay()]} ${dmy(day)}*\n`;
 t+=`الحاضرون: ${dayRows.filter(r=>r.kind==='ok'||r.kind==='late').length}\n`;
 if(L.length)t+=`\n*المتأخرون (${L.length}):*\n`+L.map((r,i)=>`${i+1}. ${r.p.name} — ${r.inT} (${r.late} د)`).join('\n')+'\n';
 if(A.length)t+=`\n*لم يبصموا (${A.length}):*\n`+A.map((r,i)=>`${i+1}. ${r.p.name}`).join('\n')+'\n';
 if(V.length)t+=`\n*في إجازة (${V.length}):*\n`+V.map((r,i)=>`${i+1}. ${r.p.name} — ${r.lv.type}`).join('\n')+'\n';
 return t}

/* ---------- التقرير الشهري ---------- */
let monRows=[];
async function loadMonth(){
 const m=$('mon').value;if(!m)return;const [y,mo]=m.split('-').map(Number);
 const from=`${y}-${pad(mo)}-01`;const last=new Date(y,mo,0).getDate();let to=`${y}-${pad(mo)}-${pad(last)}`;if(to>today())to=today();
 if(from>to){$('monBody').innerHTML='<tr><td colspan="7" class="mut">هذا الشهر لم يبدأ بعد.</td></tr>';return}
 st('جارٍ تحميل التقرير…');
 try{const M=await api('hr_bio_get',{p_from:from,p_to:to});
  if(M.me.from>M.me.to){monRows=[];$('monBody').innerHTML='<tr><td colspan="7" class="mut">الأشهر السابقة متاحة للموارد البشرية فقط.</td></tr>';st('يظهر لك الشهر الحالي فقط');return}
  const keep=D;D=M;const bc=byCodeMap();const days=[];
  for(let d=pd(M.me.from);d<=pd(M.me.to);d.setDate(d.getDate()+1))days.push(fmtD.format(new Date(d.getFullYear(),d.getMonth(),d.getDate(),12)));
  monRows=(M.people||[]).map(p=>{const o={p,pres:0,late:0,lm:0,abs:0,lv:0};
   if(p.code)for(const day of days){if(day===today())continue;const r=dayRow(p,day,bc);if(r.kind==='ok')o.pres++;else if(r.kind==='late'){o.pres++;o.late++;o.lm+=r.late}else if(r.kind==='abs')o.abs++;else if(r.kind==='lv')o.lv++}
   return o});
  D=keep||M;renderMonth();st('التقرير من '+dmy(M.me.from)+' إلى '+dmy(M.me.to)+(M.me.staff?'':' (الشهر الحالي فقط)'));
 }catch(e){st('تعذّر تحميل التقرير: '+e.message,true)}
}
function renderMonth(){const q=$('q2').value.trim();
 const rows=monRows.filter(o=>!q||String(o.p.name).includes(q)).sort((a,b)=>(b.abs-a.abs)||(b.lm-a.lm)||String(a.p.name).localeCompare(b.p.name,'ar'));
 $('monBody').innerHTML=rows.map((o,i)=>o.p.code?`<tr><td class="num">${i+1}</td><td>${esc(o.p.name)}</td><td class="num">${o.pres}</td><td class="num">${o.late||''}</td><td class="num">${o.lm||''}</td><td class="num">${o.abs?`<span class="tag t-abs">${o.abs}</span>`:''}</td><td class="num">${o.lv||''}</td></tr>`
  :`<tr><td class="num">${i+1}</td><td>${esc(o.p.name)}</td><td colspan="5"><span class="tag t-un">غير مربوط بالبصمة</span></td></tr>`).join('')||'<tr><td colspan="7" class="mut">لا توجد نتائج.</td></tr>'}

/* ---------- التصدير ---------- */
function csv(name,head,rows){const body='\ufeff'+[head,...rows].map(r=>r.map(v=>{v=String(v??'');return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')).join('\r\n');
 const b64=btoa(unescape(encodeURIComponent(body)));
 try{if(window.hrDesktop&&hrDesktop.saveFile){const bin=atob(b64);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);hrDesktop.saveFile(name,u);st('تم حفظ الملف');return}}catch(e){}
 try{if(window.HRNative&&HRNative.saveFile){const uri=HRNative.saveFile(name,b64,'text/csv');if(uri&&HRNative.openFile)HRNative.openFile(uri,'text/csv',true);return}}catch(e){}
 const a=document.createElement('a');a.href='data:text/csv;base64,'+b64;a.download=name;document.body.appendChild(a);a.click();a.remove()}
$('csvDay').onclick=()=>{const day=$('day').value||today();csv('حضور-'+day+'.csv',['ت','الموظف','الدوام','الدخول','الخروج','عدد البصمات','الحالة','دقائق التأخير'],
 dayRows.map((r,i)=>[i+1,r.p.name,r.shift,r.inT,r.outT,r.ps.length,TAG[r.kind][0]+(r.lv?' '+r.lv.type:''),r.late||'']))};
$('csvMon').onclick=()=>csv('تقرير-الحضور-'+$('mon').value+'.csv',['ت','الموظف','أيام الحضور','مرات التأخير','دقائق التأخير','أيام الغياب','أيام الإجازة'],
 monRows.map((o,i)=>[i+1,o.p.name,o.pres,o.late,o.lm,o.abs,o.lv]));
$('copyDay').onclick=async()=>{const t=dayText();try{await navigator.clipboard.writeText(t);st('تم نسخ الملخص — الصقه في واتساب')}catch(e){
 const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');st('تم نسخ الملخص')}catch(_){}ta.remove()}};

/* ---------- الربط (الموارد البشرية) ---------- */
function ago(t){if(!t)return 'لم يتصل بعد';const m=Math.round((Date.now()-new Date(t))/60000);return m<1?'الآن':m<60?'قبل '+m+' دقيقة':m<1440?'قبل '+Math.round(m/60)+' ساعة':'قبل '+Math.round(m/1440)+' يوم'}
function linkOK(){return D&&D.cfg.last_sync&&(Date.now()-new Date(D.cfg.last_sync))<10*60000}
function renderLink(){if(!D||!D.me.staff)return;const c=D.cfg;
 $('linkSt').innerHTML=!c.has_key?'<span class="tag t-un">لم يُنشأ مفتاح ربط بعد</span>':
  (linkOK()?'<span class="tag t-ok">متصل</span>':'<span class="tag t-abs">منقطع</span>')+` آخر مزامنة: ${esc(ago(c.last_sync))}${c.host?' — من حاسبة '+esc(c.host):''}${c.err?`<br><span class="err">آخر خطأ: ${esc(c.err)}</span>`:''}`;
 if(document.activeElement?.closest?.('#tMor,#tEve,#tGr')==null){$('tMor').value=c.morning;$('tEve').value=c.evening;$('tGr').value=c.grace}
 const q=$('q3').value.trim(),only=$('onlyUn').value==='un';
 const used={};for(const b of D.bio||[])if(b.emp_id)used[b.emp_id]=b.code;
 const ppl=(D.people||[]).slice().sort((a,b)=>String(a.name).localeCompare(b.name,'ar'));
 const list=(D.bio||[]).filter(b=>(!only||!b.emp_id)&&(!q||String(b.code).includes(q)||String(b.name).toLowerCase().includes(q.toLowerCase())))
  .sort((a,b)=>(!!a.emp_id-!!b.emp_id)||String(a.code).localeCompare(String(b.code),'en',{numeric:true}));
 $('mapBody').innerHTML=list.map(b=>`<tr><td class="num">${esc(b.code)}</td><td>${esc(b.name)}</td><td>${esc(b.dept)}</td><td class="num">${b.n||''}</td><td><select data-code="${esc(b.code)}" aria-label="الموظف المرتبط برقم ${esc(b.code)}"><option value="">— غير مربوط —</option>${ppl.map(p=>`<option value="${esc(p.id)}"${b.emp_id===p.id?' selected':''}>${esc(p.name)}${used[p.id]&&used[p.id]!==b.code?' (مربوط برقم '+esc(used[p.id])+')':''}</option>`).join('')}</select></td></tr>`).join('')
  ||`<tr><td colspan="5" class="mut">${(D.bio||[]).length?'كل الأرقام مربوطة ✓':'لم تصل أسماء من جهاز البصمة بعد. شغّل برنامج المزامنة على حاسبة البصمة.'}</td></tr>`;
}
$('mapBody').addEventListener('change',async e=>{const s=e.target.closest('select[data-code]');if(!s)return;s.disabled=true;
 try{await api('hr_bio_op',{p_op:'map',p_row:{code:s.dataset.code,emp_id:s.value}});st('تم الربط ✓');await load()}catch(err){st('لم يُحفظ الربط: '+err.message,true);s.disabled=false}});
$('mkKey').onclick=async()=>{if(D.cfg.has_key&&!confirm('إنشاء مفتاح جديد يوقف المفتاح القديم، وستحتاج إدخاله في برنامج المزامنة مرة أخرى. متابعة؟'))return;
 try{const k=await api('hr_bio_key',{});$('keyTxt').textContent=k.key;$('keyOut').hidden=false;st('تم إنشاء المفتاح — انسخه الآن، لن يظهر مرة أخرى');load()}catch(e){st('تعذّر إنشاء المفتاح: '+e.message,true)}};
$('copyKey').onclick=async()=>{try{await navigator.clipboard.writeText($('keyTxt').textContent);st('تم نسخ المفتاح')}catch(e){st('حدّد المفتاح وانسخه يدوياً',true)}};
$('saveT').onclick=async()=>{try{await api('hr_bio_op',{p_op:'times',p_row:{morning:$('tMor').value,evening:$('tEve').value,grace:+$('tGr').value||0}});st('تم حفظ الأوقات ✓');load()}catch(e){st('لم تُحفظ: '+e.message,true)}};
$('q3').oninput=renderLink;$('onlyUn').onchange=renderLink;

/* ---------- التحميل ---------- */
async function load(){if(busy)return;busy=true;
 try{const day=$('day').value||today();D=await api('hr_bio_get',{p_from:day,p_to:day});ME=D.me;
  $('tabLink').hidden=!ME.staff;renderDay();renderLink();
  st((linkOK()?'جهاز البصمة متصل — ':'جهاز البصمة غير متصل — ')+'آخر مزامنة: '+ago(D.cfg.last_sync),!linkOK());
 }catch(e){if(!TOK()){$('loginGate').hidden=false}st('تعذّر الاتصال: '+e.message,true)}
 finally{busy=false}}
document.querySelector('nav').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;view=b.dataset.t;
 for(const x of document.querySelectorAll('nav button'))x.setAttribute('aria-selected',x===b);
 for(const s of document.querySelectorAll('section[data-tab]'))s.classList.toggle('on',s.dataset.tab===view);
 if(view==='month')loadMonth()});
$('kpis').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;filt=filt===b.dataset.f?'all':b.dataset.f;renderDay()});
$('day').onchange=load;$('q').oninput=renderDay;$('q2').oninput=renderMonth;$('mon').onchange=loadMonth;
$('day').value=today();$('mon').value=today().slice(0,7);$('day').max=today();
if(!TOK())$('loginGate').hidden=false;else load();
setInterval(()=>{if(document.visibilityState==='visible'&&view!=='month')load()},60000);
}
