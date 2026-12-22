/* atapedia.com — Sözlü Takip. Yalnız onaylı öğretmenler; veri Supabase'de, erişimi veritabanı kuralları (RLS) belirler. */
(function(){
'use strict';
if(window.top!==window.self){try{window.top.location=window.self.location}catch(e){document.documentElement.style.display='none'}return}
const AY=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const GUN=['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
let sb=null,ME=null,PROF=null,READY=false;
const uid=()=>Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-3);
const pd=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const fd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const monday=d=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());return addD(x,-((x.getDay()+6)%7))};
const sgn=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):'0';
const cls=n=>n>0?'pos':n<0?'neg':'';
const PAL=['#2563eb','#db2777','#ea580c','#16a34a','#7c3aed','#0891b2','#ca8a04','#dc2626'];
const hue=s=>{let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return PAL[h%PAL.length]};
const initials=n=>n.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toLocaleUpperCase('tr')).join('');
function range(a,b,n){const out=[];for(let d=pd(a);d<=pd(b);d=addD(d,1))if(d.getDay()%6)out.push([fd(d),n]);return out}

const up=x=>String(x??'').toLocaleUpperCase('tr');
const ITEMS=[
 ['Önlük / forma yok',-10],['Ödev yapmadı',-10],['Kitap / defter getirmedi',-10],['Ders araç-gereci yok',-10],
 ['Disiplinsiz davranış',-20],['Derse geç kaldı',-10],['Derse katılmadı',-10],['Arkadaşını rahatsız etti',-10],
 ['Derse aktif katılım',10],['Ödevini eksiksiz yaptı',10],['Doğru cevap verdi',10],['Örnek davranış',10],
 ['Arkadaşına yardım etti',10],['Proje / sunum başarılı',10]
].map(([t,p],i)=>({id:'i'+i,t,p}));
const s2def=(a,b)=>fd(addD(pd(a),Math.round((pd(b)-pd(a))/864e5/2)));
// public holidays for any school year: fixed dates + religious holidays from the Umm al-Qura calendar (estimate)
function autoHol(a,b){
  const out=[],A=pd(a),B=pd(b),add=(d,n)=>{if(d>=A&&d<=B&&d.getDay()%6)out.push({d:fd(d),n})};
  for(let y=A.getFullYear();y<=B.getFullYear();y++){add(new Date(y,0,1),'Yılbaşı');add(new Date(y,3,23),'Ulusal Egemenlik ve Çocuk Bayramı');add(new Date(y,4,1),'Emek ve Dayanışma Günü');add(new Date(y,4,19),'Atatürk\'ü Anma, Gençlik ve Spor Bayramı');add(new Date(y,6,15),'Demokrasi ve Milli Birlik Günü');add(new Date(y,7,30),'Zafer Bayramı');add(new Date(y,9,29),'Cumhuriyet Bayramı')}
  try{const f=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura',{month:'numeric',day:'numeric'});
    for(let d=new Date(A);d<=B;d=addD(d,1)){const p={};for(const x of f.formatToParts(d))p[x.type]=x.value;const m=+p.month,dd=+p.day;
      if(m===10&&dd<=3)add(new Date(d),'Ramazan Bayramı');if(m===12&&dd>=10&&dd<=13)add(new Date(d),'Kurban Bayramı')}}catch(e){}
  const seen={};for(const h of out)seen[h.d]=seen[h.d]?seen[h.d]+', '+h.n:h.n;
  return Object.entries(seen).map(([d,n])=>({d,n}));
}
function mergeHol(cur,add){const has=new Set(cur.map(h=>h.d));return [...cur,...add.filter(h=>!has.has(h.d))]}
const DEF={k:'s',start:'2026-09-14',end:'2027-06-25',t2:'2027-02-08',hol:autoHol('2026-09-14','2027-06-25'),items:ITEMS,base:70,step:1,dm:-10,dp:10};

// storage: Claude db, with this browser's copy as a fallback
// kayıt: Supabase (sozlu_docs: öğretmen başına belge deposu). Gönderilemeyen yazmalar bu tarayıcıda bekler.
const S={docs:{},db:null,mode:'wait',pend:{},shared:new Set(),foreign:new Set()};
let LS='sozlu-takip-bekleyen';
const cache=()=>{try{Object.keys(S.pend).length?localStorage.setItem(LS,JSON.stringify({pend:S.pend})):localStorage.removeItem(LS)}catch(e){}};
const set=()=>Object.assign({},DEF,S.docs.settings||{});
let chain=Promise.resolve();
function send(id,data){
  chain=chain.then(()=>data===null?sb.from('sozlu_docs').delete().eq('teacher_id',ME.id).eq('id',id)
      :sb.from('sozlu_docs').upsert({teacher_id:ME.id,id,data,shared:S.shared.has(id)},{onConflict:'teacher_id,id'}))
    .then(r=>{if(r.error)throw r.error;if(S.pend[id]===data){delete S.pend[id];cache()}if(!Object.keys(S.pend).length)status('')})
    .catch(err=>status('Kaydedilemedi; bağlantı gelince yeniden denenecek. ('+errTr(err)+')'));
  return chain}
function put(id,data){if(S.foreign.has(id))return;S.docs[id]=data;if(S.mode!=='local')S.pend[id]=data;cache();if(S.db&&S.mode==='db')send(id,data);render()}
function del(id){if(S.foreign.has(id))return;delete S.docs[id];if(S.mode!=='local')S.pend[id]=null;cache();if(S.db&&S.mode==='db')send(id,null);render()}
function saveSet(patch){put('settings',Object.assign({},set(),patch,{k:'s'}))}
function status(t){const b=$('status');b.hidden=!t;b.textContent=t||''}
const classes=()=>Object.entries(S.docs).filter(([k,v])=>v.k==='c').map(([id,v])=>({id,...v})).sort((a,b)=>a.name.localeCompare(b.name,'tr'));
const lessons=()=>Object.entries(S.docs).filter(([k,v])=>v.k==='l').map(([id,v])=>({id,...v})).sort((a,b)=>(a.o||0)-(b.o||0)||a.name.localeCompare(b.name,'tr'));
const mk=(l,d)=>'m_'+l+'_'+d;

const st={view:'takip',les:null,wk:null,day:null,rk:'hafta',rp:null};
const MQ=matchMedia('(max-width:600px)');
function weeks(){const s=set();let a=monday(pd(s.start)),e=pd(s.end),out=[];for(;a<=e;a=addD(a,7))out.push(fd(a));return out}
function curWeek(){const w=weeks();if(st.wk&&w.includes(st.wk))return st.wk;const m=fd(monday(new Date()));if(w.includes(m))return m;return pd(m)<pd(w[0])?w[0]:w[w.length-1]}
const holMap=()=>{const m={};for(const h of set().hol||[])m[h.d]=h.n;return m};
function markDates(l){return Object.values(S.docs).filter(v=>v.k==='m'&&v.l===l.id&&Object.values(v.e||{}).some(a=>a.length)).map(v=>v.d).sort()}
const wkLabel=w=>{const a=pd(w),b=addD(a,4);return a.getMonth()===b.getMonth()?a.getDate()+'–'+b.getDate()+' '+AY[a.getMonth()]:fmtD(w)+' – '+fmtD(fd(b))};
const fmtD=s=>{const d=pd(s);return d.getDate()+' '+AY[d.getMonth()]};
const curLes=()=>{const L=lessons();if(!L.length)return null;return L.find(l=>l.id===st.les)||L[0]};
function studentsOf(l){const c=S.docs[l?.c];return c?[...c.st].sort((a,b)=>(a.no&&b.no?(+a.no)-(+b.no):0)||(a.no?-1:b.no?1:0)||a.name.localeCompare(b.name,'tr')):[]}
const marks=(l,d,sid)=>(S.docs[mk(l,d)]?.e?.[sid])||[];
const sumM=a=>a.reduce((t,m)=>t+(+m.p||0),0);
const lesLabel=l=>up(S.docs[l.c]?.name||'?')+' · '+up(l.name);
const short=t=>t.split(/[ /]/)[0];
const opt=i=>`<option class="${i.p<0?'om':'op'}" value="${esc(i.id)}">${sgn(+i.p)}  ${esc(i.t)}</option>`;
const allOpts=()=>`<optgroup class="gm" label="Kusurlar">${negItems().map(opt).join('')}</optgroup><optgroup class="gp" label="Başarılar">${posItems().map(opt).join('')}</optgroup>`;
const negItems=()=>set().items.filter(i=>i.p<0),posItems=()=>set().items.filter(i=>i.p>=0);
const who=p=>`<div class="who"><span class="av" style="background:${hue(p.name)};color:#fff">${esc(initials(p.name))}</span>${p.no?`<small>${esc(p.no)}</small>`:''}<b title="${esc(p.name)}">${esc(p.name)}</b></div>`;

function render(){
  if(!READY)return;
  const VW=['takip','rapor','siniflar','ayarlar'].concat(PROF.is_admin?['yonetim']:[]);
  const v=(location.hash||'#takip').slice(1);st.view=VW.includes(v)?v:'takip';
  for(const a of document.querySelectorAll('.seg a'))a.dataset.v===st.view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
  for(const k of ['takip','rapor','siniflar','ayarlar','yonetim'])$('v-'+k).hidden=k!==st.view;
  const s=set();$('yearLbl').textContent=pd(s.start).getFullYear()+'-'+pd(s.end).getFullYear()+' eğitim öğretim yılı';
  if(st.view==='takip')rTakip();else if(st.view==='rapor')rRapor();else if(st.view==='siniflar')rSinif();else if(st.view==='yonetim')rYonetim();else rAyar();
}
const lessonPicker=l=>`<div class="ltabs" role="group" aria-label="Ders seç">${lessons().map((x,i)=>`<button data-les="${esc(x.id)}" aria-pressed="${x.id===l.id}" style="--c:${PAL[i%PAL.length]}">${esc(lesLabel(x))}</button>`).join('')}</div>`;
function welcome(){
  const C=classes().length,L=lessons().length;
  return `<div class="card hero"><h1>Hoş geldiniz</h1><p>Üç adımda hazır: sınıf listenizi yapıştırın, dersi ve günlerini seçin, sonra her öğrenciye açılır listeden artı ya da eksi verin.</p>
  <div class="steps">
    <div class="step ${C?'done':''}"><em>${C?'✓':'1'}</em><h3>Sınıf listesi</h3><p>Numara ve ad soyad ile yapıştırın.</p></div>
    <div class="step ${L?'done':''}"><em>${L?'✓':'2'}</em><h3>Ders ve günler</h3><p>Hangi gün hangi ders olduğunu seçin.</p></div>
    <div class="step"><em>3</em><h3>Puan ver</h3><p>Kusur −10, başarı +10. Rapor kendiliğinden çıkar.</p></div>
  </div>
  <div class="row"><button class="pri" data-go="siniflar">${C?'Ders ekle':'Sınıf listesi ekle'}</button>${C?'':'<button data-demo="1">Örnek sınıfla dene</button>'}</div></div>`;
}
const lessonOn=(l,d)=>(l.days||[]).includes(pd(d).getDay());
function stepDay(l,d,dir){let x=pd(d);for(let i=0;i<14;i++){x=addD(x,dir);const g=x.getDay();if(g===0||(g===6&&!(l.days||[]).includes(6)))continue;return fd(x)}return d}
function nearLesson(l,d,dir){const H=holMap(),s=set();let x=pd(d);for(let i=0;i<120;i++){x=addD(x,dir);const t=fd(x);if(t<s.start||t>s.end)return null;if(lessonOn(l,t)&&!H[t])return t}return null}
const dLabel=d=>GUN[pd(d).getDay()]+', '+fmtD(d)+' '+pd(d).getFullYear();
function rTakip(){
  const l=curLes(),B=$('v-takip');
  if(!l){B.innerHTML=welcome();return}
  st.les=l.id;
  const today=fd(new Date()),d=st.date||today,H=holMap(),s=set(),stu=studentsOf(l);
  const W=weeks(),wi=W.indexOf(fd(monday(pd(d))));
  const on=lessonOn(l,d)&&!H[d],allD=markDates(l);
  const m0=d.slice(0,7),monD=allD.filter(x=>x.slice(0,7)===m0);
  let mPl=0,mMi=0;
  const opts=allOpts();
  const rows=stu.map(p=>{
    const m=marks(l.id,d,p.id),ds=sumM(m),np=m.filter(x=>x.p>0).length,nm=m.filter(x=>x.p<0).length;
    let mon=0;for(const x of monD)for(const y of marks(l.id,x,p.id)){mon+=+y.p||0;if(y.p>0)mPl+=+y.p;else mMi+=+y.p}
    const ysum=allD.reduce((t,x)=>t+sumM(marks(l.id,x,p.id)),0),g=grade(ysum);
    const k=`${d}|${esc(p.id)}`;
    const sum=`<span class="slot">${m.length?`<button class="cnt" data-c="${k}" title="${[np?np+' artı':'',nm?nm+' eksi':''].filter(Boolean).join(', ')} · ayrıntı için dokunun" aria-label="${esc(p.name)} ayrıntılar"><span class="pill ${cls(ds)}">${sgn(ds)}</span></button>`:''}</span>`;
    const pick=on?`<select class="pick" data-pick="${k}" aria-label="${esc(p.name)} puan ver"><option value="">Puan ver</option>${opts}</select>`:'';
    return `<tr><td>${who(p)}</td><td><div class="cell">${pick}${sum}</div></td><td class="tot"><span class="pill ${cls(mon)}">${sgn(mon)}</span></td><td class="tot"><span class="pill big ${cls(ysum)}" title="Başlangıç ${+s.base}, net ${sgn(ysum)}">${g}</span></td></tr>`}).join('');
  const prevL=on?null:nearLesson(l,d,-1),nextL=on?null:nearLesson(l,d,1);
  B.innerHTML=`
  ${lessonPicker(l)}
  <div class="wk day" style="margin:12px 0 16px">
    <button data-dnav="-1" aria-label="Önceki gün">‹</button>
    <div><b>${dLabel(d)}</b><small>${wi>=0?(wi+1)+'. hafta':'Eğitim yılı dışında'}${d===today?' · bugün':''}</small></div>
    <button data-dnav="1" aria-label="Sonraki gün">›</button>
    ${d===today?'':'<button data-dnav="0">Bugün</button>'}
  </div>
  ${on?'':`<div class="banner" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span class="grow">${H[d]?'Tatil: '+esc(H[d])+'.':'Bu tarihte '+esc(up(l.name))+' dersi yok.'} Puan vermek için ders gününe geçin.</span>
    ${prevL?`<button data-dgo="${prevL}">‹ ${GUN[pd(prevL).getDay()]} ${fmtD(prevL)}</button>`:''}${nextL?`<button data-dgo="${nextL}">${GUN[pd(nextL).getDay()]} ${fmtD(nextL)} ›</button>`:''}</div>`}
  <div class="stats">
    <div class="card stat p"><span>${AY[pd(d).getMonth()]} ayı artı</span><b>${sgn(mPl)}</b></div>
    <div class="card stat m"><span>${AY[pd(d).getMonth()]} ayı eksi</span><b>${sgn(mMi)}</b></div>
  </div>
  ${!stu.length?'<div class="card pad">Bu sınıf listesinde öğrenci yok.</div>':
  `<div class="card scroll"><table id="grid"><thead><tr><th>Öğrenci</th><th>${on?'Puan':'O günün puanı'}</th><th class="tot">Bu ay</th><th class="tot" title="Başlangıç notu ${+s.base}">Not</th></tr></thead><tbody>${rows}</tbody></table></div>
  <p class="help" style="margin-top:10px">Silmek ya da not eklemek için verilen puana dokunun. Son sütun başlangıç notundan (${+s.base}) itibaren artar ya da azalır.</p>`}`;
}

function studentTotals(l){
  const D=markDates(l);
  return studentsOf(l).map(p=>{let pl=0,mi=0,cnt={};for(const d of D)for(const m of marks(l.id,d,p.id)){const v=+m.p||0;if(v>0)pl+=v;else mi+=v;cnt[m.t]=(cnt[m.t]||0)+1}
    return {p,pl,mi,net:pl+mi,cnt}});
}
const grade=net=>Math.max(0,Math.min(100,Math.round((+set().base||0)+net)));
const MONTHS=()=>{const s=set(),out=[];let d=new Date(pd(s.start).getFullYear(),pd(s.start).getMonth(),1);const e=pd(s.end);for(;d<=e;d=new Date(d.getFullYear(),d.getMonth()+1,1))out.push(d);return out};
const lastDay=d=>new Date(d.getFullYear(),d.getMonth()+1,0);
function periods(kind){
  const s=set(),t2=pd(s.t2||'2027-02-08');
  if(kind==='hafta')return weeks().map((w,i)=>({k:w,t:(i+1)+'. hafta · '+wkLabel(w),a:w,b:fd(addD(pd(w),6))}));
  if(kind==='ay')return MONTHS().map(m=>({k:fd(m),t:AY[m.getMonth()]+' '+m.getFullYear(),a:fd(m),b:fd(lastDay(m))}));
  if(kind==='donem')return [{k:'1',t:'1. dönem',a:s.start,b:fd(addD(t2,-1))},{k:'2',t:'2. dönem',a:fd(t2),b:s.end}];
  return [{k:'y',t:pd(s.start).getFullYear()+'-'+pd(s.end).getFullYear()+' yılı',a:s.start,b:s.end}];
}
function buckets(kind,P){
  if(kind==='hafta'){const out=[];for(let i=0;i<6;i++){const d=fd(addD(pd(P.a),i));if(i<5||markDatesAll().has(d))out.push({t:GUN[pd(d).getDay()].slice(0,3)+' '+pd(d).getDate(),a:d,b:d})}return out}
  if(kind==='ay'){const out=[];for(let w=monday(pd(P.a));w<=pd(P.b);w=addD(w,7)){const a=w<pd(P.a)?pd(P.a):w,b=addD(w,6)>pd(P.b)?pd(P.b):addD(w,6);out.push({t:a.getDate()+'–'+b.getDate()+' '+AY[b.getMonth()].slice(0,3),a:fd(a),b:fd(b)})}return out}
  return MONTHS().filter(m=>fd(lastDay(m))>=P.a&&fd(m)<=P.b).map(m=>({t:AY[m.getMonth()].slice(0,3)+' '+String(m.getFullYear()).slice(2),a:fd(m),b:fd(lastDay(m))}));
}
let _mda=null;const markDatesAll=()=>_mda||new Set();
const KINDS=[['hafta','Haftalık döküm'],['ay','Aylık döküm'],['donem','Dönemlik döküm'],['yil','Yıllık döküm']];
function curPeriod(){
  const P=periods(st.rk),today=fd(new Date());
  return P.find(p=>p.k===st.rp)||P.find(p=>p.a<=today&&today<=p.b)||P[P.length-1];
}
function reportData(){
  const l=curLes();if(!l)return null;
  const P=curPeriod(),D=markDates(l).filter(d=>d>=P.a&&d<=P.b);_mda=new Set(D);
  const B=buckets(st.rk,P);
  const T=studentsOf(l).map(p=>{let pl=0,mi=0,cnt={};const bs=B.map(()=>0);
    for(const d of D)for(const m of marks(l.id,d,p.id)){const v=+m.p||0;if(v>0)pl+=v;else mi+=v;cnt[m.t]=(cnt[m.t]||0)+1;const i=B.findIndex(b=>d>=b.a&&d<=b.b);if(i>=0)bs[i]+=v}
    return {p,pl,mi,net:pl+mi,cnt,bs}});
  return {l,P,B,T,title:lesLabel(l)+' · '+KINDS.find(k=>k[0]===st.rk)[1]+' · '+P.t};
}
function rRapor(){
  const B0=$('v-rapor'),R=reportData();
  if(!R){B0.innerHTML=welcome();return}
  const {l,P,B,T}=R,s=set();st.les=l.id;st.rp=P.k;
  const nPl=T.reduce((t,x)=>t+x.pl,0),nMi=T.reduce((t,x)=>t+x.mi,0);
  B0.innerHTML=`
  ${lessonPicker(l)}
  <div class="card pad" style="margin:12px 0 16px">
    <div class="row" style="align-items:flex-end">
      <div style="flex:1 1 180px"><label for="rKind">Döküm türü</label><select id="rKind">${KINDS.map(([k,t])=>`<option value="${k}" ${k===st.rk?'selected':''}>${t}</option>`).join('')}</select></div>
      ${st.rk==='yil'?'':`<div style="flex:2 1 220px"><label for="rPer">${st.rk==='hafta'?'Hafta':st.rk==='ay'?'Ay':'Dönem'}</label><select id="rPer">${periods(st.rk).map(p=>`<option value="${esc(p.k)}" ${p.k===P.k?'selected':''}>${esc(p.t)}</option>`).join('')}</select></div>`}
      <button class="pri" id="xlsx">Excel çıktısı al</button>
    </div>
    <p class="help" id="cpMsg">${fmtD(P.a)} ${pd(P.a).getFullYear()} – ${fmtD(P.b)} ${pd(P.b).getFullYear()}</p>
  </div>
  <div class="stats">
    <div class="card stat p"><span>Artı</span><b>${sgn(nPl)}</b></div>
    <div class="card stat m"><span>Eksi</span><b>${sgn(nMi)}</b></div>
    <div class="card stat b"><span>Sınıf ortalaması</span><b>${T.length?Math.round(T.reduce((t,x)=>t+grade(x.net),0)/T.length):'–'}</b></div>
  </div>
  <div class="card scroll" style="margin-bottom:16px"><table id="rep"><thead><tr><th>Öğrenci</th>${B.map(b=>`<th class="tot">${esc(b.t)}</th>`).join('')}<th class="tot">Artı</th><th class="tot">Eksi</th><th class="tot">Net</th><th class="tot">Not</th></tr></thead><tbody>
  ${T.map(x=>`<tr><td>${who(x.p)}</td>${x.bs.map(n=>`<td class="tot ${cls(n)}">${n?sgn(n):'·'}</td>`).join('')}<td class="tot pos">${sgn(x.pl)}</td><td class="tot neg">${sgn(x.mi)}</td><td class="tot"><span class="pill big ${cls(x.net)}">${sgn(x.net)}</span></td><td class="tot"><b>${grade(x.net)}</b></td></tr>`).join('')}
  </tbody></table></div>
  <p class="help">Önerilen not = başlangıç notu (${+s.base}) + net puan. Başlangıç notunu Ayarlar'dan değiştirebilirsiniz.</p>`;
}
function reportRows(){const R=reportData();if(!R)return[];return R.T.map(x=>{const o={'No':x.p.no||'','Ad Soyad':x.p.name};R.B.forEach((b,i)=>o[b.t]=x.bs[i]);Object.assign(o,{'Artı':x.pl,'Eksi':x.mi,'Net':x.net,'Önerilen not':grade(x.net)});return o})}
const fname=ext=>{const R=reportData();return (R.title+ext).replace(/[^\wçğıöşüÇĞİÖŞÜ.-]+/g,'_')};
function save(name,blob){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);
  const m=$('cpMsg');if(m)m.textContent=name+' indirildi.';
}
// minimal .xlsx writer (stored zip, styled sheet)
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=t[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0}})();
function zip(files){
  const enc=new TextEncoder(),parts=[],cen=[];let off=0;
  const u16=n=>[n&255,(n>>8)&255],u32=n=>[n&255,(n>>8)&255,(n>>16)&255,(n>>>24)&255];
  for(const [name,txt] of files){const nb=enc.encode(name),db=enc.encode(txt),c=CRC(db);
    const h=new Uint8Array([...u32(0x04034b50),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(c),...u32(db.length),...u32(db.length),...u16(nb.length),...u16(0)]);
    parts.push(h,nb,db);
    cen.push(new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(c),...u32(db.length),...u32(db.length),...u16(nb.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(off)]),nb);
    off+=h.length+nb.length+db.length}
  const csz=cen.reduce((t,a)=>t+a.length,0);
  return new Blob([...parts,...cen,new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(csz),...u32(off),...u16(0)])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const xe=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const colN=i=>{let s='';i++;while(i){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=(i-m-1)/26}return s};
function makeXlsx(title,sub,head,rows,widths,kinds){
  // kinds per column: 't' text, 'n' signed number, 'g' grade
  const ncol=head.length,last=colN(ncol-1);
  const cell=(r,c,v,st)=>{const ref=colN(c)+r;if(v===''||v==null)return `<c r="${ref}" s="${st}"/>`;return typeof v==='number'?`<c r="${ref}" s="${st}"><v>${v}</v></c>`:`<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xe(v)}</t></is></c>`};
  let x=`<row r="1" ht="24" customHeight="1">${cell(1,0,title,1)}</row><row r="2">${cell(2,0,sub,2)}</row><row r="4" ht="30" customHeight="1">${head.map((h,c)=>cell(4,c,h,3)).join('')}</row>`;
  rows.forEach((r,i)=>{const z=i%2?5:0,R=5+i;x+=`<row r="${R}" ht="20" customHeight="1">${r.map((v,c)=>{const k=kinds[c];let st=k==='t'?4:k==='g'?8:(v>0?6:v<0?7:5);if(c===0)return cell(R,c,v,z?15:14);return cell(R,c,v,st+(z&&st>=4?5:0))}).join('')}</row>`});
  const sheet=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}${4+rows.length}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="2" ySplit="4" topLeftCell="C5" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${x}</sheetData><mergeCells count="2"><mergeCell ref="A1:${last}1"/><mergeCell ref="A2:${last}2"/></mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${ncol>8?'landscape':'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  const B='<border><left style="thin"><color rgb="FFD0D7E2"/></left><right style="thin"><color rgb="FFD0D7E2"/></right><top style="thin"><color rgb="FFD0D7E2"/></top><bottom style="thin"><color rgb="FFD0D7E2"/></bottom><diagonal/></border>';
  const xf=(f,fi,b,n,al)=>`<xf numFmtId="${n}" fontId="${f}" fillId="${fi}" borderId="${b}" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment ${al}/></xf>`;
  const C='horizontal="center" vertical="center"',L='vertical="center"';
  const xfs=[xf(0,0,0,0,L),xf(2,0,0,0,L),xf(3,0,0,0,L),xf(1,2,1,0,C+' wrapText="1"'),
    xf(0,0,1,0,L+' indent="1"'),xf(0,0,1,164,C),xf(4,0,1,164,C),xf(5,0,1,164,C),xf(6,0,1,0,C),
    xf(0,3,1,0,L+' indent="1"'),xf(0,3,1,164,C),xf(4,3,1,164,C),xf(5,3,1,164,C),xf(6,3,1,0,C),xf(0,0,1,0,C),xf(0,3,1,0,C)];
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="+0;-0;0"/></numFmts><fonts count="7"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="15"/><color rgb="FF1D4ED8"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF666666"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF047857"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFC8102E"/><name val="Calibri"/></font><font><b/><sz val="12"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2563EB"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF3FF"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${B}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip([
    ['[Content_Types].xml',H+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels',H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml',H+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Döküm" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">\'Döküm\'!$4:$4</definedName></definedNames></workbook>'],
    ['xl/_rels/workbook.xml.rels',H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml',styles],['xl/worksheets/sheet1.xml',sheet]]);
}
function doXlsx(){
  const R=reportData();if(!R||!R.T.length)return;
  const head=['No','Ad Soyad',...R.B.map(b=>b.t),'Artı','Eksi','Net','Önerilen not'];
  const kinds=['t','t',...R.B.map(()=>'n'),'n','n','n','g'];
  const rows=R.T.map(x=>[x.p.no?+x.p.no||x.p.no:'',x.p.name,...x.bs,x.pl,x.mi,x.net,grade(x.net)]);
  const widths=[8,Math.max(22,...R.T.map(x=>x.p.name.length+4)),...R.B.map(b=>Math.max(9,b.t.length+2)),9,9,9,13];
  const sub=fmtD(R.P.a)+' '+pd(R.P.a).getFullYear()+' – '+fmtD(R.P.b)+' '+pd(R.P.b).getFullYear()+'   ·   Başlangıç notu '+(+set().base)+'   ·   '+R.T.length+' öğrenci';
  save(fname('.xlsx'),makeXlsx(R.title,sub,head,rows,widths,kinds));
}

let editC=null,editL=null;
function parseList(txt){return txt.split(/\r?\n/).map(s=>s.replace(/\t+/g,' ').trim()).filter(Boolean).map(s=>{const m=s.match(/^(\d+)[\s.\-)]+(.+)$/);return m?{no:m[1],name:m[2].replace(/\s+/g,' ').trim()}:{no:'',name:s.replace(/\s+/g,' ')}})}
function rSinif(){
  const C=classes(),L=lessons();$('clsSharedBox').hidden=!PROF.is_admin;
  $('clsList').innerHTML=C.length?C.map(c=>`<li><span class="av sq" style="background:${hue(c.name+'#')}">${esc(c.name.replace(/[^\p{L}\p{N}]/gu,'').slice(0,3).toLocaleUpperCase('tr'))}</span><div class="t"><b>${esc(up(c.name))}${S.shared.has(c.id)?'<span class="tag">ortak liste</span>':''}</b><small>${c.st.length} öğrenci · ${L.filter(l=>l.c===c.id).length} ders</small></div>
    ${S.foreign.has(c.id)?'':`<button class="ghost" data-editc="${esc(c.id)}">Düzenle</button><button class="ghost dang" data-delc="${esc(c.id)}">Sil</button>`}</li>`).join(''):'<li class="help">Henüz sınıf listesi yok.</li>';
  $('lesList').innerHTML=L.length?L.map((l,i)=>`<li><span class="lchip" style="--c:${PAL[i%PAL.length]}">${esc(up(l.name))}</span><div class="t"><small>${esc(up(S.docs[l.c]?.name||'liste yok'))}</small><span class="dchips">${(l.days||[]).map(d=>`<em>${GUN[d]}</em>`).join('')||'<small>gün yok</small>'}</span></div>
    <button class="ghost" data-editl="${esc(l.id)}">Düzenle</button><button class="ghost dang" data-dell="${esc(l.id)}">Sil</button></li>`).join(''):'<li class="help">Henüz ders yok.</li>';
  const sel=$('lesCls'),cur=sel.value;sel.innerHTML=C.length?C.map(c=>`<option value="${esc(c.id)}">${esc(up(c.name))}</option>`).join(''):'<option value="">Önce sınıf listesi ekleyin</option>';
  if(C.some(c=>c.id===cur))sel.value=cur;
  if(!$('lesDays').children.length)$('lesDays').innerHTML=[1,2,3,4,5,6].map(d=>`<label><input type="checkbox" id="ld${d}" value="${d}">${GUN[d]}</label>`).join('');
}
function rAyar(){
  const s=set(),a=document.activeElement?.id;
  if(a!=='yStart')$('yStart').value=s.start;
  if(a!=='yEnd')$('yEnd').value=s.end;
  if(a!=='yT2')$('yT2').value=s.t2;
  if(a!=='gBase')$('gBase').value=s.base;
  if(a!=='defM')$('defM').value=Math.abs(s.dm);
  if(a!=='defP')$('defP').value=s.dp;
  const hol=[...(s.hol||[])].sort((a,b)=>a.d.localeCompare(b.d));
  const groups=[];for(const h of hol){const g=groups[groups.length-1];if(g&&g.n===h.n&&(pd(h.d)-pd(g.to))/864e5<=3)g.to=h.d,g.ds.push(h.d);else groups.push({n:h.n,from:h.d,to:h.d,ds:[h.d]})}
  $('holList').innerHTML=groups.length?groups.map(g=>`<li><div class="t"><b>${esc(g.n)}</b><small>${g.from===g.to?fmtD(g.from)+' '+GUN[pd(g.from).getDay()]:fmtD(g.from)+' – '+fmtD(g.to)}</small></div><button class="ghost dang" data-delh="${g.ds.join(',')}">Kaldır</button></li>`).join(''):'<li class="help">Tatil yok.</li>';
  const row=it=>`<div class="item"><span>${esc(it.t)}</span><div class="mag ${it.p<0?'m':'p'}"><b>${it.p<0?'−':'+'}</b><input type="number" step="1" min="1" value="${Math.abs(+it.p)}" data-ipts="${esc(it.id)}" data-neg="${it.p<0?1:''}" aria-label="${esc(it.t)} puanı"></div><button class="ghost dang" data-deli="${esc(it.id)}" aria-label="${esc(it.t)} sil">Sil</button></div>`;
  $('itemsM').innerHTML=negItems().map(row).join('')||'<p class="help">Kusur yok.</p>';
  $('itemsP').innerHTML=posItems().map(row).join('')||'<p class="help">Başarı yok.</p>';
}

let dctx=null;
function openCell(d,sid){dctx={l:curLes().id,d,sid};drawDlg();$('ov').hidden=false;setTimeout(()=>$('dItem')?.focus(),0)}
function drawDlg(){
  if(!dctx)return;const {l,d,sid}=dctx,les=S.docs[l];const p=studentsOf(les).find(x=>x.id===sid);const m=marks(l,d,sid);
  $('dlg').innerHTML=`<div class="row" style="align-items:flex-start"><div class="grow"><h2 id="dTitle">${esc(p?.name||'')}</h2><p class="help">${esc(up(les?.name))} · ${fmtD(d)} ${GUN[pd(d).getDay()]} · günlük toplam <b class="${cls(sumM(m))}">${sgn(sumM(m))}</b></p></div><button class="ghost" id="dClose">Kapat</button></div>
  ${m.length?`<ul class="list" style="margin:10px 0">${m.map((x,i)=>`<li><span class="chip ${x.p>=0?'p':'m'}">${sgn(+x.p)}</span><div class="t"><b style="font-weight:600">${esc(x.t)}</b>${x.n?`<small>${esc(x.n)}</small>`:''}</div><button class="ghost dang" data-rmm="${i}">Sil</button></li>`).join('')}</ul>`:'<p class="help" style="margin:12px 0">Bu gün için puan yok.</p>'}
  <div class="f" style="margin-top:12px"><label for="dItem">Yeni puan</label><select id="dItem"><option value="">Seçin</option>${allOpts()}</select></div>
  <div class="f"><label for="dNote">Not (isteğe bağlı)</label><input id="dNote" placeholder="Örneğin 3. kez tekrarlandı"></div>
  <button class="pri" id="dAdd">Puanı ekle</button>`;
}
function closeDlg(){$('ov').hidden=true;dctx=null}
function addMark(l,d,sid,item,note){
  const id=mk(l,d),doc=S.docs[id]||{k:'m',l,d,e:{}};const e={...doc.e};e[sid]=[...(e[sid]||[]),{i:item.id,t:item.t,p:+item.p,n:note||'',at:Date.now()}];
  put(id,{...doc,e});toast(item.t+' '+sgn(+item.p),()=>{const dc=S.docs[id];if(!dc)return;const e2={...dc.e};e2[sid]=(e2[sid]||[]).slice(0,-1);put(id,{...dc,e:e2});drawDlg()});
}
function rmMark(l,d,sid,i){const id=mk(l,d),doc=S.docs[id];if(!doc)return;const e={...doc.e};const arr=[...(e[sid]||[])];const [gone]=arr.splice(i,1);e[sid]=arr;put(id,{...doc,e});
  toast(gone.t+' silindi',()=>{const dc=S.docs[id]||{k:'m',l,d,e:{}};const e2={...dc.e};const a2=[...(e2[sid]||[])];a2.splice(i,0,gone);e2[sid]=a2;put(id,{...dc,e:e2});drawDlg()})}
let tUndo=null,tT=0;
function toast(t,undo){$('toastTxt').textContent=t;tUndo=undo;$('toastUndo').hidden=!undo;$('toast').hidden=false;clearTimeout(tT);tT=setTimeout(()=>$('toast').hidden=true,5000)}
function holDlg(d){
  const H=holMap();dctx=null;
  $('dlg').innerHTML=`<h2 id="dTitle">${fmtD(d)} ${GUN[pd(d).getDay()]}</h2>
  ${H[d]?`<p>Bu gün tatil: <b>${esc(H[d])}</b></p><div class="row"><button class="pri" data-unhol="${d}">Tatili kaldır</button><button class="ghost" id="dClose">Vazgeç</button></div>`:
  `<div class="f" style="margin-top:14px"><label for="hdName">Tatil adı</label><input id="hdName" value="Tatil"></div><div class="row"><button class="pri" data-sethol="${d}">Tatil olarak işaretle</button><button class="ghost" id="dClose">Vazgeç</button></div><p class="help">Bu güne verilmiş puanlar silinmez, toplama katılmaya devam eder.</p>`}`;
  $('ov').hidden=false;setTimeout(()=>$('hdName')?.select(),0);
}

document.addEventListener('click',e=>{
  const t=e.target.closest('button,th.day');if(!t)return;const D=t.dataset;
  if(D.go){location.hash=D.go;return}
  if(D.les){st.les=D.les;render();return}
  if(D.dnav!==undefined){const l=curLes();const d=st.date||fd(new Date());st.date=D.dnav==='0'?null:stepDay(l,d,+D.dnav);render();return}
  if(D.dgo){st.date=D.dgo;render();return}
  if(D.demo){demo();return}
  if(D.wk!==undefined){const W=weeks(),i=W.indexOf(curWeek());if(D.wk==='0'){st.wk=null;st.wk=curWeek()}else st.wk=W[Math.max(0,Math.min(W.length-1,i+(+D.wk)))];render();return}
  if(D.c){const [d,sid]=D.c.split('|');openCell(d,sid);return}
  if(D.day){holDlg(D.day);return}
  if(t.id==='dClose'){closeDlg();return}
  if(t.id==='dAdd'&&dctx){const it=set().items.find(i=>i.id===$('dItem').value);if(!it){$('dItem').focus();return}addMark(dctx.l,dctx.d,dctx.sid,it,$('dNote').value.trim());drawDlg();return}
  if(D.rmm!==undefined&&dctx){rmMark(dctx.l,dctx.d,dctx.sid,+D.rmm);drawDlg();return}
  if(D.sethol){saveSet({hol:[...set().hol.filter(h=>h.d!==D.sethol),{d:D.sethol,n:$('hdName').value.trim()||'Tatil'}]});closeDlg();return}
  if(D.unhol){saveSet({hol:set().hol.filter(h=>h.d!==D.unhol)});closeDlg();return}
  if(D.delh){const ds=D.delh.split(','),old=set().hol;saveSet({hol:old.filter(h=>!ds.includes(h.d))});toast('Tatil kaldırıldı',()=>saveSet({hol:old}));return}
  if(D.deli){const old=set().items;saveSet({items:old.filter(i=>i.id!==D.deli)});toast('Seçenek silindi',()=>saveSet({items:old}));return}
  if(D.reuse){cancelL();$('lesCls').value=D.reuse;$('lesFormTitle').textContent='Ders ekle: '+(S.docs[D.reuse]?.name||'');$('lesName').focus();return}
  if(D.editc){if(S.foreign.has(D.editc))return;const c=S.docs[D.editc];editC=D.editc;$('clsShared').checked=S.shared.has(D.editc);$('clsName').value=c.name;$('clsPaste').value=c.st.map(p=>(p.no?p.no+' ':'')+p.name).join('\n');$('clsFormTitle').textContent='Sınıf listesini düzenle';$('clsCancel').hidden=false;$('clsName').focus();prev();return}
  if(D.delc){if(t.dataset.sure){lessons().filter(l=>l.c===D.delc).forEach(l=>del(l.id));del(D.delc)}else{t.dataset.sure=1;t.textContent='Emin misiniz?'}return}
  if(D.editl){const l=S.docs[D.editl];editL=D.editl;$('lesName').value=l.name;$('lesCls').value=l.c;for(let d=1;d<=6;d++)$('ld'+d).checked=(l.days||[]).includes(d);$('lesFormTitle').textContent='Dersi düzenle';$('lesCancel').hidden=false;$('lesName').focus();return}
  if(D.dell){if(t.dataset.sure)del(D.dell);else{t.dataset.sure=1;t.textContent='Emin misiniz?'}return}
  if(t.id==='toastUndo'){tUndo?.();$('toast').hidden=true;return}
  if(t.id==='clsSave'){const name=$('clsName').value.trim(),list=parseList($('clsPaste').value);if(!name||!list.length){$('clsPreview').textContent='Sınıf adı ve en az bir öğrenci gerekli.';return}
    const old=editC?S.docs[editC].st:[];const st2=list.map(p=>{const m=old.find(o=>(p.no&&o.no===p.no)||o.name===p.name);return {id:m?m.id:uid(),no:p.no,name:p.name}});
    const id=editC||'c_'+uid(),wasNew=!editC;if(PROF.is_admin&&$('clsShared').checked)S.shared.add(id);else S.shared.delete(id);put(id,{k:'c',name:up(name),st:st2});cancelC();toast(name+': '+st2.length+' öğrenci kaydedildi');
    if(wasNew){$('lesCls').value=id;$('lesFormTitle').textContent='Ders ekle: '+name;$('lesName').focus()}return}
  if(t.id==='clsCancel'){cancelC();return}
  if(t.id==='lesSave'){const name=$('lesName').value.trim(),c=$('lesCls').value,days=[1,2,3,4,5,6].filter(d=>$('ld'+d).checked);if(!name||!c||!days.length){toast('Ders adı, sınıf listesi ve en az bir gün seçin');return}
    const id=editL||'l_'+uid();put(id,{...(S.docs[id]||{}),k:'l',name:up(name),c,days,o:S.docs[id]?.o??Date.now()});st.les=id;cancelL();toast('Ders kaydedildi');return}
  if(t.id==='lesCancel'){cancelL();return}
  if(t.id==='ySave'){const a=$('yStart').value,b=$('yEnd').value;if(!a||!b||a>=b){toast('Geçerli bir başlangıç ve bitiş seçin');return}const t2=$('yT2').value||s2def(a,b);const old=set().hol;saveSet({start:a,end:b,t2,hol:mergeHol(old,autoHol(a,b))});st.wk=null;toast('Eğitim yılı kaydedildi');return}
  if(t.id==='hAdd'){const a=$('hFrom').value,b=$('hTo').value||a,n=$('hName').value.trim()||'Tatil';if(!a||b<a){toast('Tatil gününü seçin');return}
    const ds=range(a,b,n).map(([d])=>d);if(!ds.length)ds.push(a);saveSet({hol:[...set().hol.filter(h=>!ds.includes(h.d)),...ds.map(d=>({d,n}))]});$('hFrom').value=$('hTo').value=$('hName').value='';return}
  if(t.id==='hReset'){const s=set(),old=s.hol,n=mergeHol(old,autoHol(s.start,s.end));saveSet({hol:n});toast((n.length-old.length)+' resmi tatil günü eklendi',()=>saveSet({hol:old}));return}
  if(t.id==='addM'||t.id==='addP'){const inp=$(t.id==='addM'?'newM':'newP'),n=inp.value.trim();if(!n){inp.focus();return}const s=set();saveSet({items:[...s.items,{id:'i'+uid(),t:n,p:t.id==='addM'?-Math.abs(+s.dm||10):Math.abs(+s.dp||10)}]});inp.value='';return}
  if(t.id==='defApply'){const m=-Math.abs(parseInt($('defM').value,10)||10),p=Math.abs(parseInt($('defP').value,10)||10),old=set().items;saveSet({dm:m,dp:p,items:old.map(i=>({...i,p:i.p<0?m:p}))});toast('Kusurlar '+sgn(m)+', başarılar '+sgn(p)+' yapıldı',()=>saveSet({items:old}));return}
  if(t.id==='xlsx'){doXlsx();return}
});
$('ov').addEventListener('click',e=>{if(e.target.id==='ov')closeDlg()});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('ov').hidden){closeDlg();return}
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('th.day')){e.preventDefault();e.target.click()}
  if(e.key==='Enter'&&(e.target.id==='newM'||e.target.id==='newP'))$(e.target.id==='newM'?'addM':'addP').click();
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='lesPick'){st.les=t.value;render();return}
  if(t.id==='rKind'){st.rk=t.value;st.rp=null;render();return}
  if(t.id==='rPer'){st.rp=t.value;render();return}
  if(t.dataset.pick){const it=set().items.find(i=>i.id===t.value);if(it){const [d,sid]=t.dataset.pick.split('|');addMark(curLes().id,d,sid,it,'')}t.value='';return}
  if(t.dataset.ipts){const v=Math.abs(parseInt(t.value,10));if(!v)return;const p=t.dataset.neg?-v:v;saveSet({items:set().items.map(i=>i.id===t.dataset.ipts?{...i,p}:i)});return}
  if(t.id==='gBase')saveSet({base:Math.max(0,Math.min(100,+t.value||0))});
});
const prev=()=>{const n=parseList($('clsPaste').value).length;$('clsPreview').textContent=n?n+' öğrenci bulundu':'Örnek: "101 Ayşe Demir" ya da sadece "Ayşe Demir"'};
$('clsPaste').addEventListener('input',prev);
function cancelC(){editC=null;$('clsShared').checked=false;$('clsName').value='';$('clsPaste').value='';$('clsFormTitle').textContent='1. Sınıf listesi ekle';$('clsCancel').hidden=true;prev()}
function cancelL(){editL=null;$('lesName').value='';for(let d=1;d<=6;d++)$('ld'+d)&&($('ld'+d).checked=false);$('lesFormTitle').textContent='2. Ders ekle';$('lesCancel').hidden=true}
function demo(){
  const names=['Ayşe Demir','Mehmet Kaya','Zeynep Arslan','Emre Çelik','Elif Şahin','Burak Yıldız','Defne Aydın','Kerem Öztürk','Ece Koç','Yusuf Polat'];
  const id='c_'+uid();put(id,{k:'c',name:'Örnek 9-A',st:names.map((n,i)=>({id:uid(),no:String(101+i),name:n}))});
  const lid='l_'+uid();put(lid,{k:'l',name:'Matematik',c:id,days:[1,3],o:Date.now()});st.les=lid;location.hash='takip';render();
  toast('Örnek sınıf eklendi. "Sınıflar" bölümünden silebilirsiniz.');
}
addEventListener('hashchange',render);
MQ.addEventListener?.('change',render);


/* ================= giriş, kayıt, onay ================= */
const SUPA='https://cicldhkgxtbwkylfncvz.supabase.co',KEY='sb_publishable_IBHbyiiWpOVZ7glngE6XzQ_1scSOdSK',DOM='@sozlu.atapedia.app';
function errTr(e){
  const m=(e&&e.message||'')+' '+(e&&e.code||'');
  if(/42P01|PGRST205|schema cache|does not exist/.test(m))return 'Veritabanı kurulumu eksik; yöneticinin kurulum SQL’ini çalıştırması gerekir.';
  if(/Invalid login/i.test(m))return 'Kullanıcı adı ya da parola hatalı.';
  if(/already registered|already been registered/i.test(m))return 'Bu kullanıcı adı alınmış; başka bir ad deneyin.';
  if(/at least 6|Password should/i.test(m))return 'Parola en az 6 karakter olmalı.';
  if(/row-level security|42501|permission denied/i.test(m))return 'Bu işlem için yetkiniz yok.';
  if(/Failed to fetch|NetworkError|network/i.test(m))return 'Sunucuya ulaşılamadı; internet bağlantınızı kontrol edin.';
  return e&&e.message||'bilinmeyen hata';
}
const uname=v=>{v=(v||'').trim().replace(/[İIı]/g,'i').toLowerCase();return /^[a-z0-9._-]{3,20}$/.test(v)?v:null};
function showApp(on){
  READY=on;$('v-giris').hidden=on;$('nav').hidden=!on;$('out').hidden=!ME;$('navAdm').hidden=!(on&&PROF&&PROF.is_admin);
  if(!on)for(const k of ['takip','rapor','siniflar','ayarlar','yonetim'])$('v-'+k).hidden=true;
}
function vLogin(msg,reg){
  showApp(false);status('');
  $('v-giris').innerHTML=`<div class="card pad auth">
    <div class="ch" style="--c:#2563eb"><h2>${reg?'Öğretmen kaydı':'Öğretmen girişi'}</h2><p>${reg?'Kaydınız yönetici onayladıktan sonra etkinleşir.':'Bu sayfa yalnızca onaylı öğretmenler içindir.'}</p></div>
    <div class="ltabs" style="margin-bottom:14px"><button type="button" data-tab="in" aria-pressed="${!reg}" style="--c:#2563eb">Giriş</button><button type="button" data-tab="reg" aria-pressed="${!!reg}" style="--c:#db2777">Kayıt ol</button></div>
    <form id="fIn" autocomplete="on">
    ${reg?'<div class="f"><label for="fn">Ad soyad</label><input id="fn" name="name" maxlength="80" autocomplete="name" required></div>':''}
    <div class="f"><label for="em">Kullanıcı adı</label><input id="em" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required>${reg?'<p class="help">3–20 karakter: küçük harf, rakam, nokta, tire.</p>':''}</div>
    <div class="f"><label for="pw">Parola</label><input id="pw" name="password" type="password" minlength="6" autocomplete="${reg?'new-password':'current-password'}" required></div>
    ${reg?'<div class="f"><label for="pw2">Parola (tekrar)</label><input id="pw2" type="password" minlength="6" autocomplete="new-password" required></div>':''}
    <button class="pri" type="submit">${reg?'Kayıt ol':'Giriş yap'}</button><p class="err" id="inMsg" role="alert">${esc(msg||'')}</p></form></div>`;
  for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>vLogin('',b.dataset.tab==='reg');
  $('fIn').onsubmit=async ev=>{
    ev.preventDefault();const m=$('inMsg'),b=ev.target.querySelector('button[type=submit]'),u=uname($('em').value),p=$('pw').value;
    if(!u){m.textContent='Kullanıcı adı 3–20 karakter olmalı; yalnız küçük harf, rakam, nokta ve tire.';return}
    if(reg&&p!==$('pw2').value){m.textContent='İki parola aynı değil.';return}
    if(p.length<6){m.textContent='Parola en az 6 karakter olmalı.';return}
    m.textContent='';b.disabled=true;
    try{
      const name=reg?$('fn').value.trim():'';
      const r=reg?await sb.auth.signUp({email:u+DOM,password:p,options:{data:{username:u,full_name:name,sozlu:true}}}):await sb.auth.signInWithPassword({email:u+DOM,password:p});
      if(r.error)throw r.error;
      const user=r.data.user||(r.data.session&&r.data.session.user);
      if(reg){if(!r.data.session)throw new Error('Kayıt alındı; “Giriş” sekmesinden girmeyi deneyin.');const j=await sb.rpc('sozlu_join',{p_name:name});if(j.error)throw j.error}
      await start(user);
    }catch(e){b.disabled=false;m.textContent=errTr(e)}
  };
}
function vWait(){
  showApp(false);const rej=!!PROF.rejected;
  $('v-giris').innerHTML=`<div class="card pad auth"><div class="ch" style="--c:${rej?'#dc2626':'#ea580c'}"><h2>${rej?'Hesabınız askıda':'Kaydınız onay bekliyor'}</h2><p>Kullanıcı adı: ${esc(PROF.username)}</p></div>
    <p>${rej?'Yönetici bu hesabı reddetti ya da askıya aldı. Verilerinize ulaşamazsınız; yöneticiyle görüşün.':'Yönetici onayladıktan sonra uygulamayı kullanmaya başlarsınız. Onaydan sonra “Yenile”ye basmanız yeterli.'}</p>
    <div class="row" style="margin-top:14px"><button class="pri" id="rf" type="button">Yenile</button></div></div>`;
  $('rf').onclick=()=>start(ME);
}
async function start(user){
  ME=user;$('v-giris').innerHTML='<div class="card pad auth">Yükleniyor…</div>';showApp(false);
  const r=await sb.from('sozlu_teachers').select('*').eq('user_id',user.id).maybeSingle();
  if(r.error||!r.data){ME=null;PROF=null;await sb.auth.signOut();vLogin(r.error?errTr(r.error):'Bu hesap Sözlü Takip’e kayıtlı değil.');return}
  PROF=r.data;
  if(!PROF.approved){vWait();return}
  LS='sozlu-takip-bekleyen-'+user.id;S.pend={};
  try{const c=JSON.parse(localStorage.getItem(LS)||'null');if(c&&c.pend)S.pend=c.pend}catch(e){}
  const d=await sb.from('sozlu_docs').select('teacher_id,id,data,shared');
  if(d.error){$('v-giris').innerHTML=`<div class="card pad auth"><h2>Kayıtlar okunamadı</h2><p class="help">${esc(errTr(d.error))}</p><div class="row" style="margin-top:14px"><button class="pri" id="rf" type="button">Yeniden dene</button></div></div>`;$('rf').onclick=()=>start(ME);return}
  const docs={};S.shared=new Set();S.foreign=new Set();
  for(const x of d.data)if(x.teacher_id===user.id){docs[x.id]=x.data;if(x.shared)S.shared.add(x.id)}
  for(const x of d.data)if(x.teacher_id!==user.id&&x.shared&&x.data&&x.data.k==='c'&&!docs[x.id]){docs[x.id]=x.data;S.shared.add(x.id);S.foreign.add(x.id)}
  for(const [id,data] of Object.entries(S.pend)){if(S.foreign.has(id))continue;if(data===null)delete docs[id];else docs[id]=data}
  S.docs=docs;S.db=true;S.mode='db';
  for(const [id,data] of Object.entries(S.pend))send(id,data);
  showApp(true);render();
}
$('out').onclick=async()=>{await chain;await sb.auth.signOut();ME=null;PROF=null;S.docs={};S.pend={};S.shared=new Set();S.foreign=new Set();location.hash='';vLogin()};
addEventListener('online',()=>{if(READY)for(const [id,data] of Object.entries(S.pend))send(id,data)});

/* ================= yönetim (yalnız süper admin) ================= */
const adm={tab:'ogr',sub:'w',list:null};
async function rYonetim(){
  const B=$('v-yonetim');
  const tabs=`<div class="ltabs" style="margin-bottom:12px"><button type="button" data-at="ogr" aria-pressed="${adm.tab==='ogr'}" style="--c:#2563eb">Öğretmenler</button><button type="button" data-at="ort" aria-pressed="${adm.tab==='ort'}" style="--c:#0d9488">Ortak sınıf listeleri</button></div>`;
  const wire=()=>{for(const b of B.querySelectorAll('[data-at]'))b.onclick=()=>{adm.tab=b.dataset.at;rYonetim()}};
  if(adm.tab==='ort'){
    const C=classes().filter(c=>S.shared.has(c.id));
    B.innerHTML=tabs+`<div class="card pad"><div class="row"><div class="grow"><h2>Ortak sınıf listeleri</h2><p class="help">Okulun sınıf listelerini bir kez siz girersiniz; bütün onaylı öğretmenler kendi dersleri için kullanır. Her öğretmenin puanları kendine aittir.</p></div><button class="pri" id="oNew" type="button">Yeni ortak liste</button></div>
      <ul class="list" style="margin-top:12px">${C.length?C.map(c=>`<li><span class="av sq" style="background:${hue(c.name+'#')}">${esc(c.name.replace(/[^\p{L}\p{N}]/gu,'').slice(0,3).toLocaleUpperCase('tr'))}</span><div class="t"><b>${esc(up(c.name))}</b><small>${c.st.length} öğrenci</small></div><button class="ghost" type="button" data-oedit="${esc(c.id)}">Düzenle</button><button class="ghost dang" type="button" data-odel="${esc(c.id)}">Sil</button></li>`).join(''):'<li class="help">Henüz ortak liste yok.</li>'}</ul></div>`;
    wire();
    $('oNew').onclick=()=>{location.hash='siniflar';setTimeout(()=>{cancelC();$('clsShared').checked=true;$('clsFormTitle').textContent='Ortak sınıf listesi ekle';$('clsName').focus()},60)};
    for(const b of B.querySelectorAll('[data-oedit]'))b.onclick=()=>{const id=b.dataset.oedit;location.hash='siniflar';setTimeout(()=>{const x=document.querySelector('[data-editc="'+id+'"]');if(x)x.click()},60)};
    for(const b of B.querySelectorAll('[data-odel]'))b.onclick=()=>{const id=b.dataset.odel;if(!confirm('“'+S.docs[id].name+'” ortak listesi silinsin mi? Bu listeyi kullanan dersler listesiz kalır.'))return;lessons().filter(l=>l.c===id).forEach(l=>del(l.id));S.shared.delete(id);del(id)};
    return;
  }
  if(!adm.list){B.innerHTML=tabs+'<div class="card pad">Yükleniyor…</div>';wire();const r=await sb.from('sozlu_teachers').select('*').order('created_at');if(r.error){B.innerHTML=tabs+`<div class="card pad">${esc(errTr(r.error))}</div>`;wire();return}adm.list=r.data;if(st.view!=='yonetim'||adm.tab!=='ogr')return}
  const all=adm.list,G={w:all.filter(t=>!t.approved&&!t.rejected),ok:all.filter(t=>t.approved),no:all.filter(t=>!t.approved&&t.rejected)},l=G[adm.sub]||G.w;
  const dt=s=>{const p=String(s||'').slice(0,10).split('-');return p.length===3?p[2]+'.'+p[1]+'.'+p[0]:''};
  B.innerHTML=tabs+`<div class="ltabs" style="margin-bottom:10px"><button type="button" data-tt="w" aria-pressed="${adm.sub==='w'}" style="--c:#ea580c">Onay bekleyen (${G.w.length})</button><button type="button" data-tt="ok" aria-pressed="${adm.sub==='ok'}" style="--c:#16a34a">Onaylı (${G.ok.length})</button><button type="button" data-tt="no" aria-pressed="${adm.sub==='no'}" style="--c:#dc2626">Reddedilen / askıda (${G.no.length})</button></div>
    <div class="card scroll"><table class="stack"><thead><tr><th>Öğretmen</th><th>Kullanıcı adı</th><th>Kayıt</th><th></th></tr></thead><tbody>${l.length?l.map(t=>{
      const me=t.user_id===ME.id;let a='';
      if(!me&&!t.is_admin)a=adm.sub==='w'?`<button class="pri" type="button" data-ok="1" data-u="${t.user_id}">Onayla</button><button class="dang" type="button" data-ok="0" data-u="${t.user_id}">Reddet</button>`
        :adm.sub==='ok'?`<button class="dang" type="button" data-ok="0" data-u="${t.user_id}">Askıya al</button>`
        :`<button class="pri" type="button" data-ok="1" data-u="${t.user_id}">Onayla</button><button class="dang" type="button" data-rm="${t.user_id}" data-n="${esc(t.username)}">Hesabı sil</button>`;
      return `<tr><td><b>${esc(t.full_name||t.username)}</b>${t.is_admin?'<span class="tag">süper admin</span>':''}</td><td>${esc(t.username)}</td><td>${dt(t.created_at)}</td><td>${a?`<div class="acts">${a}</div>`:''}</td></tr>`}).join(''):'<tr><td colspan="4">Bu listede kimse yok.</td></tr>'}</tbody></table></div>
    <p class="help" style="margin-top:10px">Onayladığınız öğretmen hemen uygulamayı kullanmaya başlar. Reddedilen ya da askıya alınan öğretmen giriş yapsa da verilerine ulaşamaz.</p>
    <div class="row" style="margin-top:12px"><button type="button" id="bkp">Yedeği indir</button></div><p class="err" id="admMsg" role="alert"></p>`;
  wire();
  for(const b of B.querySelectorAll('[data-tt]'))b.onclick=()=>{adm.sub=b.dataset.tt;rYonetim()};
  const again=()=>{adm.list=null;rYonetim()},fail=e=>{$('admMsg').textContent=errTr(e)};
  for(const b of B.querySelectorAll('[data-ok]'))b.onclick=async()=>{b.disabled=true;const q=await sb.rpc('sozlu_set',{p_user:b.dataset.u,p_ok:b.dataset.ok==='1'});if(q.error){b.disabled=false;fail(q.error)}else again()};
  for(const b of B.querySelectorAll('[data-rm]'))b.onclick=async()=>{if(!confirm('“'+b.dataset.n+'” hesabı bütün sınıfları, dersleri ve puanlarıyla birlikte silinsin mi? Bu işlem geri alınamaz.'))return;b.disabled=true;const q=await sb.rpc('sozlu_remove',{p_user:b.dataset.rm});if(q.error){b.disabled=false;fail(q.error)}else again()};
  $('bkp').onclick=async()=>{const q=await sb.from('sozlu_docs').select('*');if(q.error)return fail(q.error);save('sozlu-yedek-'+fd(new Date())+'.json',new Blob([JSON.stringify({uygulama:'Atapedia Sözlü Takip',tarih:new Date().toISOString(),ogretmenler:all,belgeler:q.data},null,1)],{type:'application/json'}))};
}

/* ================= açılış ================= */
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true});
if(!window.supabase||!window.supabase.createClient){$('v-giris').innerHTML='<div class="card pad auth"><h2>Sunucuya ulaşılamadı</h2><p class="help">Giriş için gereken bileşen yüklenemedi. İnternet bağlantınızı kontrol edip sayfayı yenileyin.</p></div>'}
else{
  sb=window.supabase.createClient(SUPA,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:'atapedia-sozlu-auth'}});
  sb.auth.getSession().then(r=>{const u=r.data&&r.data.session&&r.data.session.user;if(u)start(u).catch(e=>vLogin(errTr(e)));else vLogin()}).catch(()=>vLogin());
}

})();
