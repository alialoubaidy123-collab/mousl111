"use strict";

{
const $=i=>document.getElementById(i);
const KEY='hr.dailyPlan.v1';
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>iso(new Date());
const pd=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const dmy=s=>{if(!s)return '';const [y,m,d]=s.split('-');return `${d}-${m}-${y}`};
const dayName=s=>DAYS[pd(s).getDay()];
const lastFri=()=>{const d=new Date();d.setDate(d.getDate()-((d.getDay()+2)%7));return iso(d)};
const seed=[["ابراهيم سليمان/متدرب","سليمان ابراهيم"],["يوسف صهيب","فتحي مهدي"],["محمد معتز","عمر عبد"],["عائد نزار","ساجد حمود"],["عثمان عبدالله","عثمان محمد"],["محمود عمر","محمد جمال"],["انمار ذنون","مصطفى كرم"],["عامر اسماعيل / محمد لؤي","علي غانم"],["عمر موفق","مهدي جاسم"],["محمد عبدالوهاب","صالح مهدي"],["سالم داود","ضاري عبد المجيد"],["مصطفى عبدالمطلب","وليد يونس"]];
let S={date:today(),promo:'محمد يونس',areaMode:'one',area:'حي العربي',offMode:'one',months:2,price:'35000',extra:'محولة',
 rows:seed.map(([a,d])=>({a,d,area:'',months:2,price:''})),rests:[],trips:[],hols:{},waTo:'',tab:'plan',filt:'pend',tfilt:'pend'};
try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&s.rows)S={...S,...s}}catch(e){}
const H=window.claude?.hot;
if(H&&H.data&&H.data.rows)S={...S,...H.data};
S.rests=S.rests||[];S.trips=S.trips||[];S.tfilt=S.tfilt||'pend';S.hols=S.hols||{};S.date=S.date||today();
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
H?.snapshot?.(()=>S);

const monthWord=m=>{m=+m;return m===1?'شهر':m===2?'شهرين':m<=10?m+' أشهر':m+' شهر'};
const money=p=>{const n=String(p).replace(/[^\d]/g,'');return n?Number(n).toLocaleString('en-US'):''};
const offerText=(m,p)=>{let t='عرض '+monthWord(m);if(S.extra.trim())t+=' + '+S.extra.trim();const pr=money(p);if(pr)t+='  '+pr;return t};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mOpts=sel=>Array.from({length:12},(_,i)=>`<option value="${i+1}"${+sel===i+1?' selected':''}>${monthWord(i+1)}</option>`).join('');
const splitNames=s=>String(s).split(/\/|\(|\)|متدرب/).map(x=>x.trim()).filter(Boolean);
const isFri=d=>pd(d).getDay()===5,holOf=d=>S.hols[d]??null;
const workLbl=r=>r.kind==='hol'?`بدل عطلة${r.hol?' ('+r.hol+')':''} ${dmy(r.fri)}`:`بدل جمعة ${dmy(r.fri)}`;
const restsOn=day=>S.rests.filter(r=>r.st==='ok'&&r.day===day);

/* ---------- tabs ---------- */
function showTab(t){S.tab=t;for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-selected',b.dataset.t===t);for(const s of document.querySelectorAll('section[data-tab]'))s.classList.toggle('on',s.dataset.tab===t);save()}
document.querySelector('nav').addEventListener('click',e=>{const b=e.target.closest('button');if(b){showTab(b.dataset.t);if(b.dataset.t==='plan')draw();if(b.dataset.t==='eval')loadEval()}});

/* ---------- plan settings ---------- */
function syncTop(){
 $('date').value=S.date;$('promo').value=S.promo;$('area').value=S.area;$('months').innerHTML=mOpts(S.months);$('price').value=S.price;$('extra').value=S.extra;
 for(const b of $('areaSeg').children)b.setAttribute('aria-pressed',b.dataset.v===S.areaMode);
 for(const b of $('offSeg').children)b.setAttribute('aria-pressed',b.dataset.v===S.offMode);
 $('areaOneBox').style.display=S.areaMode==='one'?'':'none';
 $('offOneBox').style.display=S.offMode==='one'?'':'none';
 $('areaHint').textContent=S.areaMode==='mixed'?'سيُكتب في الجدول: متفرقة':S.areaMode==='team'?'اكتب منطقة كل تيم في تبويب «الفرق». الفرق المتتالية بنفس المنطقة تُدمج في خلية واحدة.':'';
}
function renderRows(){
 const off=restsOn(S.date);
 $('rows').innerHTML=S.rows.map((r,i)=>{const rs=off.filter(x=>+x.team===i+1);return `<div class="tr${rs.length?' restday':''}${r.duty?' duty':''}" data-i="${i}">
 <div class="tn">TEAM ${i+1}</div>
 <div><label for="a${i}">اسم المفعل</label><input id="a${i}" data-k="a" value="${esc(r.a)}"></div>
 <div><label for="d${i}">اسم السائق</label><input id="d${i}" data-k="d" value="${esc(r.d)}"></div>
 ${S.areaMode==='team'?`<div><label for="z${i}">المنطقة</label><input id="z${i}" data-k="area" value="${esc(r.area)}" placeholder="منطقة التيم"></div>`:''}
 ${S.offMode==='team'?`<div><label for="m${i}">أشهر العرض</label><select id="m${i}" data-k="months">${mOpts(r.months)}</select></div><div><label for="p${i}">السعر</label><input id="p${i}" data-k="price" inputmode="numeric" value="${esc(r.price)}" placeholder="35000"></div>`:''}
 <button class="dut" data-duty="${i}" aria-pressed="${!!r.duty}">خفر</button>
 <button class="del" data-del="${i}" aria-label="حذف TEAM ${i+1}">✕</button>
 ${rs.length?`<p class="rtag">في استراحة اليوم: ${rs.map(x=>esc(x.name)).join('، ')}</p>`:''}</div>`}).join('');
}

/* ---------- drawing ---------- */
const cv=$('cv'),cx=cv.getContext('2d');
const F=(w,s)=>`${w} ${s}px Plex, Tahoma, sans-serif`;
function lines(t,maxW,size,w){cx.font=F(w,size);const words=String(t).split(/\s+/).filter(Boolean),out=[];let cur='';
 for(const wd of words){const tr=cur?cur+' '+wd:wd;if(cx.measureText(tr).width<=maxW||!cur)cur=tr;else{out.push(cur);cur=wd}}if(cur)out.push(cur);return out}
function cellText(t,x,y,w,h,size,weight='700',color='#000'){if(!t)return;let s=size,L;
 for(;s>=11;s--){L=lines(t,w-14,s,weight);const wide=L.some(l=>cx.measureText(l).width>w-14);if(!wide&&L.length*s*1.25<=h-6)break}
 cx.font=F(weight,s);cx.fillStyle=color;cx.textAlign='center';cx.textBaseline='middle';cx.direction='rtl';
 const lh=s*1.25,top=y+h/2-(L.length-1)*lh/2;L.forEach((l,i)=>cx.fillText(l,x+w/2,top+i*lh))}
function box(x,y,w,h,fill){cx.fillStyle=fill;cx.fillRect(x,y,w,h);cx.strokeStyle='#ffffff';cx.lineWidth=2;cx.strokeRect(x+1,y+1,w-2,h-2)}
function groups(vals){const g=[];vals.forEach((v,i)=>{const l=g[g.length-1];if(l&&l.v===v&&v)l.n++;else g.push({v,s:i,n:1})});return g}
function draw(){
 const off=restsOn(S.date);
 const tr=tripsOn(S.date);
 const W=1000,n=S.rows.length,TH=56,HH=34,RH=40,FH=off.length?HH+Math.ceil(off.length/2)*34:0,TF=tr.length?HH+tr.length*34:0,Hh=TH+HH+RH*Math.max(n,1)+FH+TF+4;
 const sc=2;cv.width=W*sc;cv.height=Hh*sc;cx.setTransform(sc,0,0,sc,0,0);
 cx.fillStyle='#ffffff';cx.fillRect(0,0,W,Hh);
 const cols=[{t:'TEAM',w:90},{t:'اسم المفعل',w:190},{t:'اسم السائق',w:170},{t:'منطقة العمل',w:150},{t:'المروج',w:170},{t:'العروض',w:0}];
 cols[5].w=W-cols.slice(0,5).reduce((a,c)=>a+c.w,0);let x=W;cols.forEach(c=>{x-=c.w;c.x=x});
 box(0,0,W,TH,'#2e6db4');cellText(`جدول العمل اليوم (${dmy(S.date)})`+(holOf(S.date)!==null?` — عطلة${holOf(S.date)?': '+holOf(S.date):' رسمية'}`:''),0,0,W,TH,28,'800','#000');
 cols.forEach(c=>{box(c.x,TH,c.w,HH,'#bdd7ee');cellText(c.t,c.x,TH,c.w,HH,17,'700','#000')});
 const y0=TH+HH,peach='#f4b183';
 S.rows.forEach((r,i)=>{const yy=y0+i*RH;
  if(r.duty){box(cols[0].x,yy,cols[0].w,RH,'#c0392b');cellText('TEAM '+(i+1),cols[0].x,yy,cols[0].w,RH*0.62,14,'800','#fff');cellText('خفر',cols[0].x,yy+RH*0.45,cols[0].w,RH*0.55,13,'800','#fff')}
  else{box(cols[0].x,yy,cols[0].w,RH,'#bdd7ee');cellText('TEAM '+(i+1),cols[0].x,yy,cols[0].w,RH,16,'800')}
  box(cols[1].x,yy,cols[1].w,RH,peach);cellText(r.a,cols[1].x,yy,cols[1].w,RH,17,'700');
  box(cols[2].x,yy,cols[2].w,RH,peach);cellText(r.d,cols[2].x,yy,cols[2].w,RH,17,'700')});
 const merged=(c,vals,size)=>groups(vals).forEach(g=>{const yy=y0+g.s*RH,h=g.n*RH;box(c.x,yy,c.w,h,peach);cellText(g.v,c.x,yy,c.w,h,size,'800')});
 const same=v=>S.rows.map(()=>v),big=n>3?30:20;
 merged(cols[3],S.areaMode==='one'?same(S.area||' '):S.areaMode==='mixed'?same('متفرقة'):S.rows.map(r=>r.area),S.areaMode==='team'?18:big);
 merged(cols[4],same(S.promo||' '),big);
 merged(cols[5],S.offMode==='one'?same(offerText(S.months,S.price)):S.rows.map(r=>offerText(r.months,r.price)),S.offMode==='one'?big:17);
 if(off.length){const fy=y0+n*RH;box(0,fy,W,HH,'#2e6db4');cellText('المستريحون اليوم (بدل جمعة / عطلة)',0,fy,W,HH,18,'800');
  off.forEach((r,i)=>{const cw=W/2,xx=W-cw*(i%2+1),yy=fy+HH+Math.floor(i/2)*34;box(xx,yy,cw,34,'#fde3cf');cellText(`${r.name} (TEAM ${r.team}) — ${workLbl(r)}`,xx,yy,cw,34,15,'700')});
  if(off.length%2){box(0,fy+HH+Math.floor(off.length/2)*34,W/2,34,'#fde3cf')}}
 if(tr.length){const ty=y0+n*RH+FH;box(0,ty,W,HH,'#1f8a4c');cellText('الطلعات خارج الموصل اليوم (معتمدة)',0,ty,W,HH,18,'800','#fff');
  tr.forEach((t,i)=>{const yy=ty+HH+i*34;box(0,yy,W,34,'#dff2e5');cellText(tripLine(t),0,yy,W,34,15,'700')})}
}
function waText(){
 let t=`*جدول العمل اليوم (${dmy(S.date)})*\n`;if(holOf(S.date)!==null)t+=`🎉 عطلة${holOf(S.date)?': '+holOf(S.date):' رسمية'}\n`;
 if(S.areaMode==='one')t+=`📍 منطقة العمل: ${S.area}\n`;else if(S.areaMode==='mixed')t+='📍 منطقة العمل: متفرقة\n';
 if(S.promo)t+=`👤 المروج: ${S.promo}\n`;
 if(S.offMode==='one')t+=`🏷️ ${offerText(S.months,S.price)}\n`;
 t+='\n';
 S.rows.forEach((r,i)=>{t+=`*TEAM ${i+1}*${r.duty?' 🔴 خفر':''}: ${r.a} — السائق: ${r.d}`;if(S.areaMode==='team'&&r.area)t+=` — ${r.area}`;if(S.offMode==='team')t+=` — ${offerText(r.months,r.price)}`;t+='\n'});
 const tr=tripsOn(S.date);if(tr.length)t+='\n\n*الطلعات خارج الموصل اليوم:*\n'+tr.map(x=>'- '+tripLine(x)).join('\n');
 const off=restsOn(S.date);if(off.length)t+='\n*المستريحون اليوم:*\n'+off.map(r=>`- ${r.name} (TEAM ${r.team}) ${workLbl(r)}`).join('\n');
 return t.trim();
}
let mt;const say=s=>{$('msg').textContent=s;clearTimeout(mt);mt=setTimeout(()=>$('msg').textContent='',3500)};

/* ---------- rest in lieu of Friday ---------- */
const ST={pend:'بانتظار الموافقة',ok:'موافق عليها',no:'مرفوضة'};
function teamOpts(){$('rTeam').innerHTML=S.rows.map((_,i)=>`<option value="${i+1}">TEAM ${i+1}</option>`).join('')+'<option value="0">بدون تيم</option>';
 $('names').innerHTML=S.rows.flatMap(r=>[...splitNames(r.a),...splitNames(r.d)]).map(n=>`<option value="${esc(n)}">`).join('')}
function teamOf(name){const i=S.rows.findIndex(r=>[...splitNames(r.a),...splitNames(r.d)].includes(name));return i<0?null:i+1}
function reqText(r){return `*طلب استراحة ${r.kind==='hol'?'بدل عطلة رسمية':'بدل الجمعة'}*\nالاسم: ${r.name}\nالتيم: ${+r.team?'TEAM '+r.team:'—'}\n${r.kind==='hol'?'عمل يوم العطلة'+(r.hol?' ('+r.hol+')':''):'عمل يوم الجمعة'}: ${dayName(r.fri)} ${dmy(r.fri)}\nالاستراحة المطلوبة: ${dayName(r.day)} ${dmy(r.day)}${r.note?'\nملاحظة: '+r.note:''}${r.by?'\nمقدّم الطلب: '+r.by:''}\nالحالة: ${ST[r.st]}`}
function renderRests(){
 const p=S.rests.filter(r=>r.st==='pend').length;$('pendCnt').hidden=!p;$('pendCnt').textContent=p;
 for(const b of $('rFilt').children)b.setAttribute('aria-pressed',b.dataset.f===S.filt);
 const L=S.rests.filter(r=>S.filt==='all'||r.st===S.filt).sort((a,b)=>b.day.localeCompare(a.day));
 $('rList').innerHTML=L.length?L.map(r=>`<div class="req ${r.st}" data-id="${r.id}">
 <div class="top"><span>${esc(r.name)}${+r.team?' — TEAM '+r.team:''}</span><span class="st">${ST[r.st]}</span></div>
 <div class="meta">الاستراحة: <b>${dayName(r.day)} ${dmy(r.day)}</b> · ${esc(workLbl(r))}${r.by?' · قدّمه: '+esc(r.by):''}${r.note?'<br>'+esc(r.note):''}</div>
 ${r.st==='pend'?`<label style="margin-top:8px">يوم الاستراحة<input type="date" data-a="day" value="${esc(r.day)}" style="margin-top:4px"></label>`:''}
 <div class="acts">${r.st!=='ok'?'<button class="b-ok" data-a="ok">موافقة</button>':''}${r.st!=='no'?'<button class="b-no" data-a="no">رفض</button>':''}<button class="ghost" data-a="copy">نسخ للواتساب</button><button class="ghost" data-a="del">حذف</button></div></div>`).join(''):'<p class="hint">لا توجد طلبات هنا.</p>';
 const c={};S.rests.filter(r=>r.st==='ok').forEach(r=>c[r.name]=(c[r.name]||0)+1);
 $('rSum').innerHTML=Object.keys(c).length?Object.entries(c).sort((a,b)=>b[1]-a[1]).map(([n,k])=>`<span>${esc(n)}: <b>${k}</b></span>`).join(''):'<p class="hint">لا توجد استراحات موافق عليها بعد.</p>';
}
$('rName').addEventListener('change',()=>{const t=teamOf($('rName').value.trim());if(t)$('rTeam').value=t});
$('rFri').addEventListener('change',()=>{if(!$('rDay').value&&$('rFri').value){const d=pd($('rFri').value);d.setDate(d.getDate()+1);$('rDay').value=iso(d)}});
$('rForm').addEventListener('submit',e=>{e.preventDefault();
 const kind=$('rKind').value;const r={id:Date.now().toString(36),kind,hol:kind==='hol'?$('rHol').value.trim():'',name:$('rName').value.trim(),team:$('rTeam').value,by:$('rBy').value.trim(),fri:$('rFri').value,day:$('rDay').value,note:$('rNote').value.trim(),st:'pend',at:new Date().toISOString()};
 const err=!r.name?'اكتب اسم الموظف.':!r.fri?(kind==='hol'?'اختر يوم العطلة الذي عمل فيه.':'اختر يوم الجمعة الذي عمل فيه.'):kind==='fri'&&!isFri(r.fri)?`التاريخ ${dmy(r.fri)} ليس يوم جمعة (هو ${dayName(r.fri)}).`:!r.day?'اختر تاريخ الاستراحة.':r.day<=r.fri?'تاريخ الاستراحة يجب أن يكون بعد يوم العمل.':pd(r.day).getDay()===5?'لا يمكن أن تكون الاستراحة يوم جمعة.':S.rests.some(x=>x.name===r.name&&x.fri===r.fri&&x.st!=='no')?'يوجد طلب سابق لنفس الموظف عن نفس اليوم.':'';
 $('rErr').textContent=err;if(err)return;
 S.rests.push(r);S.filt='pend';$('rName').value='';$('rNote').value='';$('rDay').value='';save();renderRests();pushRest(r);
 copyText(reqText(r));
});
$('rFilt').addEventListener('click',e=>{const f=e.target.dataset.f;if(f){S.filt=f;save();renderRests()}});
$('rList').addEventListener('click',async e=>{const a=e.target.dataset.a,id=e.target.closest('.req')?.dataset.id;if(!a||!id||a==='day')return;
 const i=S.rests.findIndex(r=>r.id===id),r=S.rests[i];
 if(a==='del'){if(e.target.dataset.sure){S.rests.splice(i,1);dropRest(id)}else{e.target.dataset.sure=1;e.target.textContent='تأكيد الحذف؟';return}}
 else if(a==='copy'){e.target.textContent=await copyText(reqText(r))?'تم النسخ ✓':'تعذّر النسخ';return}
 else {r.st=a;pushRest(r)}
 save();renderRests();renderRows();renderDuty();draw()});

/* ---------- duty (خفر) ---------- */
const dutyNames=()=>S.rows.flatMap((r,i)=>r.duty?[...splitNames(r.a),...splitNames(r.d)].map(n=>({n,t:i+1})):[]);
function renderDuty(){
 $('dutyChips').innerHTML=S.rows.map((r,i)=>`<button data-duty="${i}" aria-pressed="${!!r.duty}">TEAM ${i+1}</button>`).join('');
 const hol=holOf(S.date)!==null,fri=isFri(S.date)||hol,dn=dutyNames();
 $('friBox').hidden=!(fri&&dn.length);
 if(fri&&dn.length){const left=dn.filter(x=>!S.rests.some(r=>r.name===x.n&&r.fri===S.date&&r.st!=='no'));
  $('friMsg').textContent=left.length?`اليوم ${hol?'عطلة رسمية':'جمعة'}: ${dn.length} موظف في الخفر، منهم ${left.length} بدون طلب استراحة بعد.`:'كل أفراد الخفر لديهم طلبات استراحة عن هذا اليوم.';
  $('bFriReq').hidden=!left.length}
}
function toggleDuty(i){S.rows[i].duty=!S.rows[i].duty;save();dirtyPlan();renderRows();renderDuty();draw()}
$('dutyChips').addEventListener('click',e=>{const i=e.target.dataset.duty;if(i!=null)toggleDuty(+i)});
$('bFriReq').addEventListener('click',()=>{const d=pd(S.date);d.setDate(d.getDate()+1);const day=iso(d);let k=0;
 dutyNames().forEach(x=>{if(S.rests.some(r=>r.name===x.n&&r.fri===S.date&&r.st!=='no'))return;
  const hn=holOf(S.date),kind=hn!==null?'hol':'fri';
  const nr={id:Date.now().toString(36)+(k++),kind,hol:kind==='hol'?(hn||''):'',name:x.n,team:String(x.t),by:kind==='hol'?'خفر العطلة':'خفر الجمعة',fri:S.date,day,note:'خفر',st:'pend',at:new Date().toISOString()};S.rests.push(nr);pushRest(nr)});
 S.filt='pend';save();renderRests();renderDuty();showTab('rest');
});
$('rList').addEventListener('change',e=>{if(e.target.dataset.a!=='day')return;const id=e.target.closest('.req')?.dataset.id,r=S.rests.find(x=>x.id===id),v=e.target.value;
 if(!r||!v)return;if(v<=r.fri||isFri(v)){e.target.value=r.day;return}r.day=v;save();pushRest(r);renderRests();renderRows();draw()});

function syncHol(){const h=holOf(S.date);$('isHol').checked=h!==null;$('holBox').hidden=h===null;$('holName').value=h||''}
$('isHol').addEventListener('change',e=>{if(e.target.checked)S.hols[S.date]=$('holName').value.trim();else delete S.hols[S.date];syncHol();save();pushHols();renderDuty();draw()});
$('holName').addEventListener('input',e=>{S.hols[S.date]=e.target.value.trim();save();pushHols();renderDuty();draw()});
$('rKind').addEventListener('change',()=>{const h=$('rKind').value==='hol';$('rFriL').textContent=h?'يوم العطلة الذي عمل فيه':'يوم الجمعة الذي عمل فيه';$('rHolBox').hidden=!h;if(h){const ks=Object.keys(S.hols).sort();const last=ks[ks.length-1];if(last){$('rFri').value=last;$('rHol').value=S.hols[last]}}else $('rFri').value=lastFri()});

const D=window.hrDesktop;
if(D&&D.waSend){$('waBox').hidden=false;$('waTo').value=S.waTo||'';$('waTo').addEventListener('input',e=>{S.waTo=e.target.value.trim();save()});
 $('bWa').addEventListener('click',async()=>{if(!S.waTo){say('اكتب رقم الواتساب أولاً');return}try{const r=await D.waSend(S.waTo,waText());say(r&&r.error?'تعذّر الإرسال: '+r.error:'تم الإرسال بالواتساب')}catch(e){say('تعذّر الإرسال — تأكد من ربط واتساب في النظام')}});}


/* ---------- الطلعات خارج حدود الموصل ---------- */
const DESTS=['تلكيف','الحمدانية (قرقوش)','برطلة','بعشيقة','بازوايا','القوش','وانة','الشيخان','سنجار','تلعفر','ربيعة','زمار','البعاج','الحضر','مخمور','الكوير','القيارة','حمام العليل','الشورة','النمرود','المحلبية','القحطانية','دهوك','أربيل'];
const TST={pend:'بانتظار المسؤول المباشر',mgr:'بانتظار اعتماد الموارد البشرية',ok:'معتمدة',no:'مرفوضة'};
const tripsOn=d=>S.trips.filter(t=>t.st==='ok'&&t.date===d);
const tripLine=t=>`${+t.team?'TEAM '+t.team+' ← ':''}${t.dest} — ${t.people}${t.from?' ('+t.from+(t.to?'–'+t.to:'')+')':''}`;
function tripText(t){return `*طلب طلعة خارج حدود الموصل*\nالتاريخ: ${dayName(t.date)} ${dmy(t.date)}\nالمكان: ${t.dest}\n${+t.team?'التيم: TEAM '+t.team+'\n':''}الأشخاص: ${t.people}${t.from?'\nالخروج: '+t.from:''}${t.to?' — الرجوع: '+t.to:''}${t.car?'\nالسيارة: '+t.car:''}${t.why?'\nالسبب: '+t.why:''}\nالحالة: ${TST[t.st]||t.st}${t.mgr_name?'\nموافقة المسؤول: '+t.mgr_name:''}${t.dec_name?'\nقرار الموارد البشرية: '+t.dec_name:''}`}
function renderTrips(){
 $('tTeam').innerHTML='<option value="0">بدون تيم</option>'+S.rows.map((r,i)=>`<option value="${i+1}">TEAM ${i+1}${r.a?' — '+esc(splitNames(r.a)[0]||''):''}</option>`).join('');
 $('dests').innerHTML=DESTS.map(d=>`<option value="${esc(d)}">`).join('');
 const p=S.trips.filter(t=>t.st==='pend'||t.st==='mgr').length;$('tripCnt').hidden=!p;$('tripCnt').textContent=p;
 for(const b of $('tFilt').children)b.setAttribute('aria-pressed',b.dataset.f===S.tfilt);
 const L=S.trips.filter(t=>S.tfilt==='all'||(S.tfilt==='pend'?(t.st==='pend'||t.st==='mgr'):t.st===S.tfilt)).sort((a,b)=>b.date.localeCompare(a.date));
 const staff=!!(ME&&ME.staff),appr=!!(ME&&ME.approve);
 $('tList').innerHTML=L.length?L.map(t=>{const okLbl=staff?'اعتماد نهائي':'موافقة';const canOk=appr&&t.st!=='ok'&&!(t.st==='mgr'&&!staff);
  return `<div class="req ${t.st==='ok'?'ok':t.st==='no'?'no':''}" data-id="${esc(t.id)}">
 <div class="top"><span>${esc(t.dest)} — ${dayName(t.date)} ${dmy(t.date)}</span><span class="st">${TST[t.st]||esc(t.st)}</span></div>
 <div class="meta">${+t.team?'TEAM '+esc(t.team)+' · ':''}${esc(t.people)}${t.from?' · الخروج '+esc(t.from):''}${t.to?' · الرجوع '+esc(t.to):''}${t.car?'<br>السيارة: '+esc(t.car):''}${t.why?'<br>السبب: '+esc(t.why):''}<br>قدّمه: ${esc(t.by_name||'—')}${t.mgr_name?' · وافق المسؤول: '+esc(t.mgr_name):''}${t.dec_name?' · القرار: '+esc(t.dec_name):''}</div>
 <div class="acts">${canOk?`<button class="b-ok" data-a="ok">${okLbl}</button>`:''}${appr&&t.st!=='no'?'<button class="b-no" data-a="no">رفض</button>':''}<button class="ghost" data-a="copy">نسخ للواتساب</button>${staff||(ME&&t.by_id===ME.id&&t.st==='pend')?'<button class="ghost" data-a="del">حذف</button>':''}</div></div>`}).join(''):'<p class="hint">لا توجد طلبات هنا.</p>';
}
$('tFilt').addEventListener('click',e=>{const f=e.target.dataset.f;if(f){S.tfilt=f;save();renderTrips()}});
$('tForm').addEventListener('submit',e=>{e.preventDefault();
 const t={id:'t'+Date.now().toString(36),date:$('tDate').value,team:$('tTeam').value,dest:$('tDest').value.trim(),people:$('tPeople').value.trim(),from:$('tFrom').value,to:$('tTo').value,car:$('tCar').value.trim(),why:$('tWhy').value.trim(),st:'pend'};
 const err=!t.date?'حدّد تاريخ الطلعة.':!t.dest?'اختر مكان الطلعة.':!t.people?'اكتب أسماء الأشخاص.':'';
 $('tErr').textContent=err;if(err)return;
 S.trips.push(t);S.tfilt='pend';save();renderTrips();pushTrip(t);copyText(tripText(t));
 for(const k of ['tDest','tPeople','tFrom','tTo','tCar','tWhy'])$(k).value='';
});
$('tTeam').addEventListener('change',()=>{const r=S.rows[+$('tTeam').value-1];if(r&&!$('tPeople').value)$('tPeople').value=[r.a,r.d].filter(Boolean).join('، ')});
$('tList').addEventListener('click',async e=>{const a=e.target.dataset.a,id=e.target.closest('.req')?.dataset.id;if(!a||!id)return;
 const i=S.trips.findIndex(t=>t.id===id),t=S.trips[i];if(!t)return;
 if(a==='copy'){e.target.textContent=await copyText(tripText(t))?'تم النسخ ✓':'تعذّر النسخ';return}
 if(a==='del'){if(!e.target.dataset.sure){e.target.dataset.sure=1;e.target.textContent='تأكيد الحذف؟';return}S.trips.splice(i,1);dropTrip(id)}
 else{t.st=a;pushTrip(t)}
 save();renderTrips();draw()});
function tripRow(t){const o={};for(const k of ['id','date','team','dest','people','from','to','car','why','st'])o[k]=t[k];return o}
async function pushTrip(t){if(!ME)return;try{const v=await api('hr_board_op',{p_kind:'trip',p_op:'put',p_row:tripRow(t)});Object.assign(t,v);save();renderTrips();draw();status(v.st==='mgr'?'وافقت، والطلب الآن بانتظار اعتماد الموارد البشرية ✓':'تم حفظ طلب الطلعة في النظام ✓')}catch(e){status('لم يُحفظ الطلب: '+e.message,true);refresh()}}
async function dropTrip(id){if(!ME)return;try{await api('hr_board_op',{p_kind:'trip',p_op:'remove',p_row:{id}});status('تم حذف الطلب')}catch(e){status('تعذّر الحذف: '+e.message,true);refresh()}}

/* ---------- تقييم الأداء الشهري ---------- */
const CRIT=[['attend','الالتزام بالدوام والوقت'],['work','إنجاز العمل (التفعيلات والأعطال)'],['customers','التعامل مع المشتركين'],['team','التعاون مع الفريق'],['rules','الالتزام بالتعليمات']];
const SCL=['','ضعيف','مقبول','جيد','جيد جداً','ممتاز'];
const EST={pend:'بانتظار المسؤول المباشر',mgr:'بانتظار اعتماد الموارد البشرية',ok:'معتمد',no:'مرفوض'};
const curMonth=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)};
const EV={month:curMonth(),me:null,evals:[],mine:[],people:null,filt:'all',q:'',open:null,scores:{}};
const gradeOf=p=>p>=90?'ممتاز':p>=80?'جيد جداً':p>=70?'جيد':p>=50?'متوسط':'ضعيف';
const evBy=id=>EV.evals.find(e=>e.emp_id===id);
async function loadEval(){
 if(!TOK())return;
 try{const r=await api('hr_eval_get',{p_month:EV.month});EV.me=r.me;EV.evals=r.evals||[];EV.mine=r.mine||[];
  if(EV.me.rate&&!EV.people)EV.people=await api('hr_eval_people',{});renderEval()}
 catch(e){$('evStats').innerHTML='<span>تعذّر تحميل التقييمات: '+esc(e.message)+'</span>'}
}
function renderEval(){
 const me=EV.me||{};const rate=!!me.rate;
 $('evMonth').value=EV.month;
 $('evSearchBox').hidden=!rate;$('evFilt').hidden=!rate;$('evPeople').hidden=!rate;
 $('evStaff').hidden=!me.staff;$('evMine').hidden=!(EV.mine.length||!rate);
 const pend=EV.evals.filter(e=>me.staff?(e.st==='pend'||e.st==='mgr'):(me.approve&&e.st==='pend')).length;
 $('evalCnt').hidden=!pend;$('evalCnt').textContent=pend;
 for(const b of $('evFilt').children)b.setAttribute('aria-pressed',b.dataset.f===EV.filt);
 if(rate){
  const ppl=EV.people||[],done=EV.evals.length,ok=EV.evals.filter(e=>e.st==='ok');
  const avg=EV.evals.length?Math.round(EV.evals.reduce((a,e)=>a+(+e.total||0),0)/EV.evals.length):0;
  $('evStats').innerHTML=`<span><b>${ppl.length}</b>ضمن صلاحيتك</span><span><b>${done}</b>تم تقييمهم</span><span><b>${ppl.length-done<0?0:ppl.length-done}</b>لم يُقيَّموا</span><span><b>${ok.length}</b>معتمد</span><span><b>${done?avg+'%':'—'}</b>المعدل</span>`;
  const q=EV.q.trim();
  const L=ppl.filter(p=>!q||p.name.includes(q)).filter(p=>{const e=evBy(p.id);const st=e?(e.st==='mgr'?'pend':e.st):'none';return EV.filt==='all'||EV.filt===st});
  $('evPeople').innerHTML=L.length?L.map(p=>{const e=evBy(p.id);const cls=!e?'g-none':e.st==='ok'?'g-ok':e.st==='no'?'g-no':'g-pend';const lab=!e?'لم يُقيَّم':`${e.total}% ${e.grade} · ${EST[e.st]||''}`;
   return `<button type="button" class="pp" data-emp="${esc(p.id)}"><span>${esc(p.name)}</span><small class="${cls}">${esc(lab)}</small></button>`}).join(''):'<p class="hint">لا يوجد موظفون هنا.</p>';
 }else $('evStats').innerHTML='';
 if(me.staff){
  const R=[...EV.evals].sort((a,b)=>(+b.total)-(+a.total));
  $('evTable').innerHTML='<tr><th>#</th><th>الموظف</th>'+CRIT.map(c=>`<th>${c[1]}</th>`).join('')+'<th>الدرجة</th><th>التقدير</th><th>الحالة</th><th>المقيّم</th></tr>'+
   R.map((e,i)=>`<tr><td>${i+1}</td><td>${esc(e.emp_name)}</td>${CRIT.map(c=>`<td>${esc(e.scores&&e.scores[c[0]])}</td>`).join('')}<td><b>${esc(e.total)}%</b></td><td>${esc(e.grade)}</td><td>${EST[e.st]||esc(e.st)}</td><td>${esc(e.by_name||'')}</td></tr>`).join('');
 }
 $('evMineList').innerHTML=EV.mine.length?EV.mine.map(e=>`<div class="req ok"><div class="top"><span>شهر ${esc(e.month)}</span><span class="st">${esc(e.total)}% · ${esc(e.grade)}</span></div><div class="meta">${CRIT.map(c=>`${c[1]}: <b>${esc(e.scores&&e.scores[c[0]])}/5</b>`).join(' · ')}${e.note?'<br>ملاحظات: '+esc(e.note):''}</div></div>`).join(''):'<p class="hint">لا توجد تقييمات معتمدة لك بعد.</p>';
}
function evPct(){const v=CRIT.map(c=>EV.scores[c[0]]).filter(Boolean);if(v.length<CRIT.length)return null;return Math.round(v.reduce((a,b)=>a+b,0)*100/(CRIT.length*5))}
function openEval(id){
 const p=(EV.people||[]).find(x=>x.id===id);if(!p)return;const e=evBy(id);const me=EV.me||{};
 EV.open=id;EV.scores=e&&e.scores?{...e.scores}:{};
 $('evWho').textContent='تقييم: '+p.name;$('evNote').value=e?e.note||'':'';$('evErr').textContent='';
 const locked=e&&(e.st==='mgr'||e.st==='ok')&&!me.staff;
 $('evState').textContent=e?`${EST[e.st]||''} · قيّمه: ${e.by_name||'—'}${e.mgr_name?' · راجعه: '+e.mgr_name:''}${e.dec_name?' · القرار: '+e.dec_name:''}`:'لم يُقيَّم هذا الشهر بعد.';
 $('evCrit').innerHTML=CRIT.map(([k,l])=>`<div class="row"><span>${l}</span><div class="sc" role="group" aria-label="${l}">${[1,2,3,4,5].map(n=>`<button type="button" data-k="${k}" data-n="${n}" title="${SCL[n]}" aria-pressed="${EV.scores[k]===n}"${locked?' disabled':''}>${n}</button>`).join('')}</div></div>`).join('');
 $('evNote').disabled=locked;$('evSave').hidden=locked;
 const canOk=me.approve&&e&&e.st!=='ok'&&!(e.st==='mgr'&&!me.staff);
 $('evOk').hidden=!canOk;$('evOk').textContent=me.staff?'اعتماد نهائي':'موافقة';$('evNo').hidden=!(me.approve&&e&&e.st!=='no');
 const pc=evPct();$('evPct').textContent=pc==null?'—':pc+'% '+gradeOf(pc);
 $('evForm').hidden=false;$('evForm').scrollIntoView({behavior:'smooth',block:'start'});
}
$('evPeople').addEventListener('click',e=>{const b=e.target.closest('[data-emp]');if(b)openEval(b.dataset.emp)});
$('evCrit').addEventListener('click',e=>{const b=e.target.closest('button[data-k]');if(!b)return;EV.scores[b.dataset.k]=+b.dataset.n;for(const x of $('evCrit').querySelectorAll(`button[data-k="${b.dataset.k}"]`))x.setAttribute('aria-pressed',x===b);const pc=evPct();$('evPct').textContent=pc==null?'—':pc+'% '+gradeOf(pc)});
$('evClose').addEventListener('click',()=>{$('evForm').hidden=true;EV.open=null});
$('evMonth').addEventListener('change',e=>{EV.month=e.target.value||curMonth();$('evForm').hidden=true;loadEval()});
$('evSearch').addEventListener('input',e=>{EV.q=e.target.value;renderEval()});
$('evFilt').addEventListener('click',e=>{const f=e.target.dataset.f;if(f){EV.filt=f;renderEval()}});
async function evPut(row,msg){try{const v=await api('hr_eval_op',{p_op:'put',p_row:row});const i=EV.evals.findIndex(x=>x.emp_id===v.emp_id);if(i>=0)EV.evals[i]=v;else EV.evals.push(v);renderEval();openEval(v.emp_id);status(msg)}catch(x){$('evErr').textContent=x.message}}
$('evForm').addEventListener('submit',e=>{e.preventDefault();if(evPct()==null){$('evErr').textContent='اختر درجة لكل بند.';return}
 evPut({month:EV.month,emp_id:EV.open,scores:EV.scores,note:$('evNote').value.trim()},'تم حفظ التقييم ✓')});
$('evOk').addEventListener('click',()=>{const e=evBy(EV.open);if(e)evPut({month:EV.month,emp_id:EV.open,st:'ok'},EV.me.staff?'تم اعتماد التقييم ✓':'وافقت، والتقييم الآن لدى الموارد البشرية ✓')});
$('evNo').addEventListener('click',()=>{const e=evBy(EV.open);if(e)evPut({month:EV.month,emp_id:EV.open,st:'no',dec_note:$('evNote').value.trim()},'تم رفض التقييم')});
function evRows(){return [...EV.evals].sort((a,b)=>(+b.total)-(+a.total))}
$('evCsv').addEventListener('click',async()=>{
 const head=['#','الموظف',...CRIT.map(c=>c[1]),'الدرجة %','التقدير','الحالة','المقيّم','ملاحظات'];
 const rows=evRows().map((e,i)=>[i+1,e.emp_name,...CRIT.map(c=>e.scores&&e.scores[c[0]]),e.total,e.grade,EST[e.st]||e.st,e.by_name||'',(e.note||'').replace(/\n/g,' ')]);
 const csv='\ufeff'+[head,...rows].map(r=>r.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const name='تقييم-الأداء-'+EV.month+'.csv',bytes=new TextEncoder().encode(csv);
 try{
  if(window.hrDesktop&&window.hrDesktop.saveFile){const r=await window.hrDesktop.saveFile(name,bytes);status(r&&r.saved?'تم حفظ ملف Excel ✓':'لم يُحفظ');return}
  if(window.HRNative){let b='';bytes.forEach(c=>b+=String.fromCharCode(c));const u=window.HRNative.saveFile(name,btoa(b),'text/csv');status(String(u).startsWith('error')?'تعذّر الحفظ':'تم الحفظ في التنزيلات ← HR ✓');return}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'text/csv'}));a.download=name;document.body.appendChild(a);a.click();a.remove();status('تم تنزيل ملف Excel ✓')
 }catch(x){status('تعذّر الحفظ',true)}});
$('evCopy').addEventListener('click',async()=>{const t=`*تقييم الأداء — ${EV.month}*\n`+evRows().map((e,i)=>`${i+1}. ${e.emp_name}: ${e.total}% (${e.grade})${e.st!=='ok'?' — '+(EST[e.st]||''):''}`).join('\n');status(await copyText(t)?'تم النسخ ✓':'تعذّر النسخ')});

/* ---------- المزامنة مع خادم النظام (أونلاين) ---------- */
const CFG=(()=>{let c=null;try{c=JSON.parse(localStorage.getItem('hr.config.v1'))}catch(e){}return{url:(c&&c.url)||'https://bgrhqvjnftfiuctjubft.supabase.co',key:(c&&c.key)||'sb_publishable_GRA0D2etL1qVy_vRQHC4TQ_zNrqF25o'}})();
const TOK=()=>{try{return localStorage.getItem('hr.cloud.token')||''}catch(e){return ''}};
let ME=null,BOARD={plans:[]},applying=false,planTimer=null,planDirty=false,lastEdit=0,online=false;
function status(t,bad){const el=$('syncSt');if(el){el.textContent=t;el.className='sync'+(bad?' bad':'')}}
async function api(fn,args){
 const r=await fetch(CFG.url.replace(/\/$/,'')+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'apikey':CFG.key,'Authorization':'Bearer '+CFG.key,'Content-Type':'application/json'},body:JSON.stringify(Object.assign({p_token:TOK()},args||{}))});
 const txt=await r.text();let j=null;try{j=txt?JSON.parse(txt):null}catch(e){}
 if(!r.ok){const m=(j&&(j.message||j.error))||txt||('HTTP '+r.status);
  if(/HR_AUTH|HR_WEAK|HR_2FA/.test(m)){needLogin(m.replace(/^.*HR_[A-Z0-9]+:\s*/,''));}
  if(/Could not find the function|PGRST202|schema cache/i.test(m))throw new Error('الخادم لم يُحدَّث بعد: شغّل ملف hr-server-update-3.9.12.sql في Supabase.');
  throw new Error(m)}
 return j;
}
function needLogin(msg){const o=$('loginGate');if(!o)return;o.hidden=false;$('gateMsg').textContent=msg||'سجّل الدخول إلى نظام الموارد البشرية أولاً، ثم افتح «الخطط والاستراحات».'}
const PF=['promo','areaMode','area','offMode','months','price','extra','rows'];
function planOf(d){return (BOARD.plans||[]).find(p=>p.date===d)||null}
function loadPlan(d){const p=planOf(d)||(BOARD.plans||[]).filter(p=>p.date<d).sort((a,b)=>b.date.localeCompare(a.date))[0];
 if(!p)return;applying=true;for(const k of PF)if(p[k]!==undefined)S[k]=JSON.parse(JSON.stringify(p[k]));
 if(!planOf(d))S.rows.forEach(r=>{r.duty=false});applying=false}
function dirtyPlan(){if(applying||!ME||!ME.edit)return;planDirty=true;lastEdit=Date.now();clearTimeout(planTimer);planTimer=setTimeout(flushPlan,1500);status('جارٍ الحفظ…')}
async function flushPlan(){clearTimeout(planTimer);if(!planDirty||!ME||!ME.edit)return;planDirty=false;
 const row={date:S.date};for(const k of PF)row[k]=S[k];
 try{const v=await api('hr_board_op',{p_kind:'plan',p_op:'put',p_row:row});const i=(BOARD.plans||[]).findIndex(p=>p.date===row.date);if(i>=0)BOARD.plans[i]=v;else BOARD.plans.push(v);status('محفوظ في النظام ✓ '+new Date().toLocaleTimeString('ar-IQ',{hour:'2-digit',minute:'2-digit'}))}
 catch(e){planDirty=true;status('لم يُحفظ: '+e.message,true)}}
function restRow(r){const o={};for(const k of ['id','kind','hol','name','team','by','fri','day','note','st'])o[k]=r[k];return o}
async function pushRest(r){if(!ME)return;try{const v=await api('hr_board_op',{p_kind:'rest',p_op:'put',p_row:restRow(r)});Object.assign(r,v);save();renderRests();status('تم حفظ الطلب في النظام ✓')}catch(e){status('لم يُحفظ الطلب: '+e.message,true);refresh()}}
async function dropRest(id){if(!ME)return;try{await api('hr_board_op',{p_kind:'rest',p_op:'remove',p_row:{id}});status('تم حذف الطلب')}catch(e){status('تعذّر الحذف: '+e.message,true);refresh()}}
let holTimer=null;function pushHols(){if(!ME)return;clearTimeout(holTimer);holTimer=setTimeout(async()=>{try{await api('hr_board_op',{p_kind:'hols',p_op:'put',p_row:{hols:S.hols}});status('تم حفظ العطلة ✓')}catch(e){status('العطلة لم تُحفظ: '+e.message,true)}},900)}
async function refresh(first){
 if(!TOK()){needLogin();return}
 try{const b=await api('hr_board_get',{});BOARD=b||{plans:[]};ME=b.me;online=true;
  S.rests=(b.rests||[]);S.trips=(b.trips||[]);S.hols=b.hols||{};
  const typing=Date.now()-lastEdit<8000||planDirty;
  if(first||!typing){loadPlan(S.date);applying=true;all();applying=false}else{renderRests();renderTrips();renderDuty();draw()}
  document.body.classList.toggle('ro',!ME.edit);document.body.classList.toggle('noapp',!ME.approve);
  if(!planDirty)status((ME.edit?'متصل بالنظام — يُحفظ تلقائياً':'متصل بالنظام — للاطلاع فقط')+(ME.staff?'':' · الاستراحات والطلعات: الشهر الحالي فقط'))}
 catch(e){status('غير متصل: '+e.message,true)}
}
function boot(){if(!TOK()){needLogin();return}refresh(true);loadEval();setInterval(()=>{if(!document.hidden)refresh(false)},30000);
 addEventListener('beforeunload',()=>{if(planDirty)flushPlan()});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh(false)})}

/* ---------- wiring ---------- */
function all(){syncHol();syncTop();renderRows();teamOpts();renderRests();renderTrips();renderDuty();upd()}
function upd(){save();dirtyPlan();$('offPrev').textContent=S.offMode==='one'?offerText(S.months,S.price):'عرض لكل تيم حسب أشهره وسعره';draw();$('outImg').style.display='none'}
for(const [id,k] of [['date','date'],['promo','promo'],['area','area'],['months','months'],['price','price'],['extra','extra']])
 $(id).addEventListener('input',e=>{if(k==='date'){flushPlan();S.date=e.target.value;loadPlan(S.date);return all()}S[k]=e.target.value;upd()});
$('areaSeg').addEventListener('click',e=>{const v=e.target.dataset.v;if(v){S.areaMode=v;all()}});
$('offSeg').addEventListener('click',e=>{const v=e.target.dataset.v;if(v){S.offMode=v;if(v==='team')S.rows.forEach(r=>{if(!r.price)r.price=S.price;if(!r.months)r.months=S.months});all()}});
$('rows').addEventListener('input',e=>{const k=e.target.dataset.k,i=e.target.closest('.tr')?.dataset.i;if(k&&i!=null){S.rows[i][k]=e.target.value;upd()}});
$('rows').addEventListener('change',()=>{teamOpts();renderDuty()});
$('rows').addEventListener('click',e=>{const t=e.target.dataset.duty;if(t!=null)return toggleDuty(+t);const i=e.target.dataset.del;if(i!=null){S.rows.splice(+i,1);all()}});
$('bAdd').addEventListener('click',()=>{S.rows.push({a:'',d:'',area:'',months:S.months,price:S.price});all();$('a'+(S.rows.length-1))?.focus()});
$('bReset').addEventListener('click',()=>{S.rows.forEach(r=>{r.a='';r.d='';r.area=''});all();say('تم تفريغ الأسماء')});
const N=window.HRNative,fname=()=>'جدول-العمل-'+dmy(S.date)+'.png';
let lastUri='';
function nativeSave(){const b64=cv.toDataURL('image/png').split(',')[1];const r=N.saveFile(fname(),b64,'image/png');if(String(r).startsWith('error'))throw new Error(r);lastUri=String(r).replace(/^path:/,'file://');return lastUri}
$('bImg').addEventListener('click',()=>{draw();
 if(N){try{nativeSave();say('تم حفظ الصورة في التنزيلات ← مجلد HR')}catch(e){say('تعذّر الحفظ')}return}
 if(window.hrDesktop&&window.hrDesktop.saveFile){cv.toBlob(async b=>{try{const r=await window.hrDesktop.saveFile(fname(),new Uint8Array(await b.arrayBuffer()));say(r&&r.saved?'تم حفظ الصورة':'لم يتم الحفظ')}catch(e){say('تعذّر الحفظ')}});return}
 const a=document.createElement('a');a.href=cv.toDataURL('image/png');a.download=fname();document.body.appendChild(a);a.click();a.remove();
 $('png').src=a.href;$('outImg').style.display='block'});
$('bCopyImg').addEventListener('click',()=>{draw();
 if(N){try{const u=nativeSave();N.openFile(u,'image/png',true)}catch(e){say('تعذّرت المشاركة')}return}
 cv.toBlob(async b=>{try{await navigator.clipboard.write([new ClipboardItem({'image/png':b})]);say('تم نسخ الصورة، الصقها في الواتساب')}catch(e){$('bImg').click();say('النسخ غير مدعوم، تم حفظ الصورة')}})});
async function copyText(t){try{await navigator.clipboard.writeText(t);return true}catch(e){const ta=document.createElement('textarea');ta.value=t;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();let ok=false;try{ok=document.execCommand('copy')}catch(x){}ta.remove();return ok}}
$('bTxt').addEventListener('click',async()=>{say(await copyText(waText())?'تم نسخ النص، الصقه في الواتساب':'تعذّر النسخ')});

$('rFri').value=lastFri();$('tDate').value=today();
showTab(S.tab||'plan');applying=true;all();applying=false;boot();
document.fonts&&Promise.all(['400','700','800'].map(w=>document.fonts.load(w+' 20px Plex','عربي TEAM'))).then(draw,draw);
}
