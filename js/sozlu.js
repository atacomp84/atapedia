/* atapedia.com — Sözlü Takip (yalnız öğretmen). Veri Supabase'de; erişimi veritabanı kuralları (RLS) belirler. */
(function(){
'use strict';
if(window.top!==window.self){try{window.top.location=window.self.location}catch(e){document.documentElement.style.display='none'}return}

var URL_='https://cicldhkgxtbwkylfncvz.supabase.co', KEY='sb_publishable_IBHbyiiWpOVZ7glngE6XzQ_1scSOdSK';
var DOM='@sozlu.atapedia.app';
var Q={p:['Derse aktif katıldı','Ödevini yaptı','Soruyu doğru cevapladı','Arkadaşına yardım etti','Derse hazırlıklı geldi'],
       n:['Ödevini yapmadı','Disiplinsiz hareket','Derse hazırlıksız geldi','Dersi dinlemedi','Soruyu cevaplayamadı']};
var app=document.getElementById('app'), outBtn=document.getElementById('out'), sub=document.getElementById('sub');
var S={user:null,profile:null,classes:[],counts:{},cls:null,students:[],marks:[],period:'all',atab:'cls',ttab:'w',teachers:[]};
var sb=null;

/* ---------- yardımcılar ---------- */
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function $(q,r){return (r||document).querySelector(q)}
function $$(q,r){return Array.prototype.slice.call((r||document).querySelectorAll(q))}
function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
function trDate(s){var p=String(s||'').slice(0,10).split('-');return p.length===3?p[2]+'.'+p[1]+'.'+p[0]:''}
function pts(m){return m.sign>0?10:(/^\s*disiplinsiz/i.test(m.reason||'')?-20:-10)}
function score(l){return Math.max(0,l.reduce(function(s,m){return s+pts(m)},100))}
function scoreColor(s){return s>100?'#7c3aed':s>=85?'#16a34a':s>=70?'#0a7eae':s>=50?'#d97706':'#dc2626'}
function errTr(e){
  var m=(e&&e.message||'')+' '+(e&&e.code||'');
  if(/42P01|PGRST205|sozlu_/.test(m)&&/find the table|does not exist|schema cache|42P01|PGRST205/.test(m)) return 'Sözlü Takip için veritabanı kurulumu henüz yapılmamış. Yöneticinin kurulum SQL’ini bir kez çalıştırması gerekir.';
  if(/Invalid login/i.test(m)) return 'Kullanıcı adı ya da parola hatalı.';
  if(/already registered|already been registered/i.test(m)) return 'Bu kullanıcı adı alınmış; başka bir ad dene.';
  if(/ayrılmış/i.test(m)) return 'Bu kullanıcı adı kullanılamaz; başka bir ad dene.';
  if(/at least 6|Password should/i.test(m)) return 'Parola en az 6 karakter olmalı.';
  if(/signups? (are )?(not allowed|disabled)/i.test(m)) return 'Yeni kayıt şu an kapalı.';
  if(/row-level security|42501|permission denied/i.test(m)) return 'Bu işlem için yetkin yok.';
  if(/Failed to fetch|NetworkError|network/i.test(m)) return 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.';
  return 'İşlem yapılamadı: '+(e&&e.message||'bilinmeyen hata');
}
function uname(v){v=(v||'').trim().replace(/[İIı]/g,'i').toLowerCase(); return /^[a-z0-9._-]{3,20}$/.test(v)?v:null}
function inPeriod(m){
  if(S.period==='all') return true;
  var d=new Date(m.day+'T00:00:00'), n=new Date(); n.setHours(0,0,0,0);
  if(S.period==='month') return d.getFullYear()===n.getFullYear()&&d.getMonth()===n.getMonth();
  var w=new Date(n); w.setDate(n.getDate()-((n.getDay()+6)%7)); return d>=w;
}
function marksOf(id){return S.marks.filter(function(m){return m.student_id===id&&inPeriod(m)})}
function sortStu(a,b){var x=parseInt(a.no,10),y=parseInt(b.no,10); if(!isNaN(x)&&!isNaN(y)&&x!==y) return x-y; if(isNaN(x)!==isNaN(y)) return isNaN(x)?1:-1; return a.full_name.localeCompare(b.full_name,'tr')}
function dlg(html){
  var d=document.createElement('dialog'); d.innerHTML=html; document.body.appendChild(d);
  d.addEventListener('close',function(){d.remove()});
  d.addEventListener('click',function(e){if(e.target===d) d.close()});
  $$('[data-x]',d).forEach(function(b){b.addEventListener('click',function(){d.close()})});
  d.showModal(); return d;
}
function busy(btn,on,txt){ if(!btn) return; if(on){btn.dataset.t=btn.textContent; btn.textContent=txt||'Kaydediliyor…'; btn.disabled=true} else {btn.textContent=btn.dataset.t||btn.textContent; btn.disabled=false} }

/* ---------- tema ---------- */
var th=document.getElementById('theme');
if(th) th.addEventListener('click',function(){
  var r=document.documentElement, dark=r.dataset.theme?r.dataset.theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches;
  r.dataset.theme=dark?'light':'dark'; try{localStorage.setItem('tema',r.dataset.theme)}catch(e){}
});

/* ---------- giriş ---------- */
function viewLogin(msg,tab){
  outBtn.hidden=true; sub.textContent='Sınıflarındaki öğrencilere artı ve eksi ver, sözlü notunu takip et.';
  var reg=tab==='reg';
  app.innerHTML='<div class="card login"><div class="lock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></div>'+
    '<div class="tabs" role="tablist"><button type="button" role="tab" data-t="in" aria-selected="'+(!reg)+'">Giriş</button><button type="button" role="tab" data-t="reg" aria-selected="'+reg+'">Kayıt ol</button></div>'+
    (reg?'<p class="mute sm">Sözlü Takip için ayrı bir hesap açılır. Kaydın yönetici onayladıktan sonra etkinleşir; onaydan önce hiçbir şey göremez ve ekleyemezsin.</p>'
        :'<p class="mute sm">Bu sayfa yalnızca onaylı öğretmenler içindir. Giriş yapmadan hiçbir sınıf ya da öğrenci bilgisi görüntülenmez.</p>')+
    '<form id="fIn" autocomplete="on">'+(reg?'<label for="fn">Ad soyad</label><input id="fn" name="name" maxlength="80" autocomplete="name" required>':'')+
    '<label for="em">Kullanıcı adı</label><input id="em" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required>'+
    (reg?'<p class="mute sm" style="margin:6px 0 0">3–20 karakter: küçük harf, rakam, nokta, tire.</p>':'')+
    '<label for="pw">Parola</label><input id="pw" name="password" type="password" minlength="6" autocomplete="'+(reg?'new-password':'current-password')+'" required>'+
    (reg?'<label for="pw2">Parola (tekrar)</label><input id="pw2" type="password" minlength="6" autocomplete="new-password" required>':'')+
    '<div class="row" style="margin-top:18px"><button class="btn" type="submit">'+(reg?'Kayıt ol':'Giriş yap')+'</button></div><p class="msg" id="inMsg" role="alert">'+esc(msg||'')+'</p></form></div>';
  $$('.tabs button').forEach(function(b){b.addEventListener('click',function(){viewLogin('',b.dataset.t)})});
  $('#fIn').addEventListener('submit',function(ev){
    ev.preventDefault();
    var u=uname($('#em').value), p=$('#pw').value, b=$('button[type=submit]',this), m=$('#inMsg');
    if(!u){m.textContent='Kullanıcı adı 3–20 karakter olmalı; yalnız küçük harf, rakam, nokta ve tire.';return}
    if(reg&&p!==$('#pw2').value){m.textContent='İki parola aynı değil.';return}
    if(p.length<6){m.textContent='Parola en az 6 karakter olmalı.';return}
    m.textContent=''; busy(b,true,reg?'Kaydediliyor…':'Giriş yapılıyor…');
    var name=reg?$('#fn').value.trim():'';
    var q=reg?sb.auth.signUp({email:u+DOM,password:p,options:{data:{username:u,full_name:name,sozlu:true}}}):sb.auth.signInWithPassword({email:u+DOM,password:p});
    q.then(function(r){
      if(r.error){busy(b,false); m.textContent=errTr(r.error); return}
      var user=r.data&&(r.data.user||(r.data.session&&r.data.session.user));
      if(reg&&!(r.data&&r.data.session)){busy(b,false); m.textContent='Kayıt alındı ama oturum açılamadı. “Giriş” sekmesinden girmeyi dene.'; return}
      if(!reg) return start(user);
      sb.rpc('sozlu_join',{p_name:name}).then(function(j){ if(j.error){busy(b,false); m.textContent=errTr(j.error); return} start(user) });
    }).catch(function(e){busy(b,false); m.textContent=errTr(e)});
  });
}
function start(user){
  S.user=user;
  app.innerHTML='<div class="card empty">Yükleniyor…</div>';
  sb.from('sozlu_teachers').select('*').eq('user_id',user.id).maybeSingle().then(function(r){
    var p=r.data;
    if(r.error||!p){
      /* Sözlü Takip hesabı değil: oturumu kapat, hiçbir veri isteme */
      S.user=null; S.profile=null;
      return sb.auth.signOut().then(function(){ viewLogin(r.error?errTr(r.error):'Bu hesap Sözlü Takip’e kayıtlı değil.') });
    }
    S.profile=p; outBtn.hidden=false;
    if(!p.approved) return viewWait();
    route();
  });
}
function viewWait(){
  var rej=!!S.profile.rejected; sub.textContent=(S.profile.full_name||S.profile.username)+(rej?' · Hesap askıda':' · Onay bekleniyor');
  app.innerHTML='<div class="card login"><div class="lock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></div><h2>'+(rej?'Hesabın askıda':'Kaydın onay bekliyor')+'</h2><p>'+(rej?'Yönetici bu hesabı reddetti ya da askıya aldı (kullanıcı adı: <b>'+esc(S.profile.username)+'</b>). Verilerine ulaşamazsın; yöneticiyle görüş.':'Hesabın açıldı (kullanıcı adı: <b>'+esc(S.profile.username)+'</b>). Yönetici onayladıktan sonra sınıflarını oluşturabilirsin. Onaydan sonra bu sayfayı yenilemen yeterli.')+'</p><div class="row"><button class="btn g" id="rf" type="button">Yenile</button></div></div>';
  $('#rf').addEventListener('click',function(){start(S.user)});
}
outBtn.addEventListener('click',function(){ sb.auth.signOut().then(function(){ S={user:null,profile:null,classes:[],counts:{},cls:null,students:[],marks:[],period:'all',atab:'cls',ttab:'w',teachers:[]}; location.hash=''; viewLogin() }) });

/* ---------- yönlendirme ---------- */
function route(){
  if(!S.user||!S.profile) return viewLogin();
  if(!S.profile.approved) return viewWait();
  var h=(location.hash||'').replace(/^#/,'');
  if(/^s-[0-9a-f-]{36}$/.test(h)) viewClass(h.slice(2)); else viewClasses();
}
window.addEventListener('hashchange',route);
function fail(e){ app.innerHTML='<div class="card"><h2>Bir sorun var</h2><p>'+esc(errTr(e))+'</p><div class="row"><button class="btn g" id="rt" type="button">Yeniden dene</button></div></div>'; $('#rt').addEventListener('click',route) }

/* ---------- sınıflar ---------- */
function newClass(shared){
  var d=dlg('<h3>'+(shared?'Yeni ortak sınıf listesi':'Yeni sınıf')+'</h3>'+(shared?'<p class="mute sm">Ortak listeyi bütün onaylı öğretmenler görür; her öğretmen bu listede kendi artı/eksilerini tutar. Listeyi yalnız sen değiştirebilirsin.</p>':'')+
    '<form id="fC"><label for="cn">Sınıfın adı</label><input id="cn" maxlength="60" placeholder="'+(shared?'10-A':'10-A Bilişim')+'" required><p class="msg" role="alert"></p><div class="row" style="justify-content:flex-end"><button class="btn g" type="button" data-x>Vazgeç</button><button class="btn" type="submit">Oluştur</button></div></form>');
  $('#fC',d).addEventListener('submit',function(ev){
    ev.preventDefault(); var b=$('button[type=submit]',d); busy(b,true);
    var row={name:$('#cn',d).value.trim()}; if(shared) row.shared=true;
    sb.from('sozlu_classes').insert(row).select().single().then(function(r){
      if(r.error){busy(b,false); $('.msg',d).textContent=errTr(r.error); return}
      d.close(); location.hash='s-'+r.data.id;
    });
  });
}
function cards(l){return '<div class="grid">'+l.map(function(c){return '<a class="cls" href="#s-'+c.id+'"><b>'+esc(c.name)+'</b><span>'+(S.counts[c.id]||0)+' öğrenci'+(c.shared?' · ortak liste':'')+'</span></a>'}).join('')+'</div>'}
function viewClasses(){
  var adm=!!S.profile.is_admin;
  sub.textContent=(S.profile.full_name?S.profile.full_name+' · ':'')+(adm?'Süper admin':'Sınıflarım');
  Promise.all([sb.from('sozlu_classes').select('*').order('name'), sb.from('sozlu_students').select('id,class_id'), adm?sb.from('sozlu_teachers').select('*').order('created_at'):Promise.resolve({data:[]})]).then(function(r){
    if(r[0].error) return fail(r[0].error); if(r[1].error) return fail(r[1].error); if(r[2].error) return fail(r[2].error);
    S.classes=r[0].data||[]; S.counts={}; (r[1].data||[]).forEach(function(s){S.counts[s.class_id]=(S.counts[s.class_id]||0)+1}); S.teachers=r[2].data||[];
    if(!adm) S.atab='cls';
    var pend=S.teachers.filter(function(t){return !t.approved&&!t.rejected}).length;
    var h=adm?'<div class="tabs2" role="tablist">'+[['cls','Sınıflarım'],['tch','Öğretmenler'+(pend?' ('+pend+')':'')],['ort','Ortak sınıf listeleri']].map(function(t){return '<button type="button" role="tab" data-at="'+t[0]+'" aria-selected="'+(S.atab===t[0])+'">'+t[1]+'</button>'}).join('')+'</div>':'';
    app.innerHTML=h+'<div id="pane"></div>';
    $$('[data-at]').forEach(function(b){b.addEventListener('click',function(){S.atab=b.dataset.at; viewClasses()})});
    if(S.atab==='tch') paneTeachers(); else if(S.atab==='ort') paneShared(); else paneClasses();
  }).catch(fail);
}
function paneClasses(){
  var mine=S.classes.filter(function(c){return c.teacher_id===S.user.id&&!c.shared}), ort=S.classes.filter(function(c){return c.shared});
  var h='<div class="card"><div class="row sp"><div><h2>Sınıflarım</h2><p class="mute sm" style="margin:0">Bir sınıfa dokun, öğrencilerini gör ve artı/eksi ver.</p></div><button class="btn" id="addC" type="button">+ Yeni sınıf</button></div></div>';
  h+=mine.length?cards(mine):'<div class="card empty">'+(ort.length?'Kendi açtığın sınıf yok. Aşağıdaki ortak listeleri kullanabilir ya da “Yeni sınıf” ile kendi sınıfını açabilirsin.':'Henüz sınıfın yok. “Yeni sınıf” ile ilk sınıfını oluştur (örnek: 10-A Bilişim).')+'</div>';
  if(ort.length) h+='<div class="card" style="margin-top:22px"><h2>Ortak sınıf listeleri</h2><p class="mute sm" style="margin:0">Yöneticinin hazırladığı listeler. Burada verdiğin artı/eksileri yalnız sen görürsün.</p></div>'+cards(ort);
  $('#pane').innerHTML=h;
  $('#addC').addEventListener('click',function(){newClass(false)});
}

/* ---------- yönetim: yalnız süper admin ---------- */
function paneShared(){
  var ort=S.classes.filter(function(c){return c.shared});
  $('#pane').innerHTML='<div class="card"><div class="row sp"><div><h2>Ortak sınıf listeleri</h2><p class="mute sm" style="margin:0">Okulun sınıf listelerini bir kez sen girersin; bütün onaylı öğretmenler kullanır. Her öğretmen kendi artı/eksilerini ayrı tutar.</p></div><button class="btn" id="addO" type="button">+ Yeni ortak sınıf</button></div></div>'+
    (ort.length?cards(ort):'<div class="card empty">Henüz ortak liste yok. “Yeni ortak sınıf” ile ekle, sonra öğrenci listesini yapıştır.</div>');
  $('#addO').addEventListener('click',function(){newClass(true)});
}
function paneTeachers(){
  var all=S.teachers, G={w:all.filter(function(t){return !t.approved&&!t.rejected}),ok:all.filter(function(t){return t.approved}),no:all.filter(function(t){return !t.approved&&t.rejected})};
  if(!G[S.ttab]) S.ttab='w';
  var l=G[S.ttab];
  var h='<div class="tabs3" role="tablist"><button type="button" class="w" data-tt="w" aria-selected="'+(S.ttab==='w')+'">Onay bekleyen ('+G.w.length+')</button><button type="button" class="ok" data-tt="ok" aria-selected="'+(S.ttab==='ok')+'">Onaylı ('+G.ok.length+')</button><button type="button" class="no" data-tt="no" aria-selected="'+(S.ttab==='no')+'">Reddedilen / askıda ('+G.no.length+')</button></div>'+
    '<div class="card tt"><table><thead><tr><th>Öğretmen</th><th>Kullanıcı adı</th><th>Sınıf</th><th>Kayıt</th><th></th></tr></thead><tbody>'+
    (l.length?l.map(function(t){
      var n=S.classes.filter(function(c){return c.teacher_id===t.user_id&&!c.shared}).length, me=t.user_id===S.user.id, a='';
      if(!me&&!t.is_admin){
        if(S.ttab==='w') a='<button class="btn s" type="button" data-ok="1" data-u="'+t.user_id+'">Onayla</button><button class="btn d s" type="button" data-ok="0" data-u="'+t.user_id+'">Reddet</button>';
        else if(S.ttab==='ok') a='<button class="btn d s" type="button" data-ok="0" data-u="'+t.user_id+'">Askıya al</button>';
        else a='<button class="btn s" type="button" data-ok="1" data-u="'+t.user_id+'">Onayla</button><button class="btn d s" type="button" data-rm="'+t.user_id+'" data-n="'+esc(t.username)+'">Hesabı sil</button>';
      }
      return '<tr><td class="t-nm"><b>'+esc(t.full_name||t.username)+'</b>'+(t.is_admin?' <span class="tag">süper admin</span>':'')+'<small class="mob mute"> · @'+esc(t.username)+' · '+trDate(t.created_at)+'</small></td><td class="hid">@'+esc(t.username)+'</td><td class="hid">'+n+'</td><td class="hid">'+trDate(t.created_at)+'</td><td class="t-ac"><div class="acts">'+a+'</div></td></tr>';
    }).join(''):'<tr><td colspan="5" class="mute">Bu listede kimse yok.</td></tr>')+'</tbody></table></div>'+
    '<p class="mute sm" style="margin-top:12px">Onayladığın öğretmen hemen kullanmaya başlar. Reddedilen ya da askıya alınan öğretmen giriş yapsa da verilerine ulaşamaz.</p>'+
    '<div class="row"><button class="btn g s" type="button" id="bkp">Yedeği indir</button></div><p class="msg" id="admMsg" role="alert"></p>';
  var pane=$('#pane'); pane.innerHTML=h; var msg=$('#admMsg');
  $$('[data-tt]',pane).forEach(function(b){b.addEventListener('click',function(){S.ttab=b.dataset.tt; paneTeachers()})});
  $$('[data-ok]',pane).forEach(function(b){b.addEventListener('click',function(){ b.disabled=true;
    sb.rpc('sozlu_set',{p_user:b.dataset.u,p_ok:b.dataset.ok==='1'}).then(function(q){ if(q.error){b.disabled=false; msg.textContent=errTr(q.error); return} viewClasses() }) })});
  $$('[data-rm]',pane).forEach(function(b){b.addEventListener('click',function(){
    if(!confirm('“'+b.dataset.n+'” hesabı, sınıfları ve bütün kayıtlarıyla birlikte silinsin mi? Bu işlem geri alınamaz.')) return; b.disabled=true;
    sb.rpc('sozlu_remove',{p_user:b.dataset.rm}).then(function(q){ if(q.error){b.disabled=false; msg.textContent=errTr(q.error); return} viewClasses() }) })});
  $('#bkp').addEventListener('click',function(){ var b=this; busy(b,true,'Hazırlanıyor…');
    Promise.all([sb.from('sozlu_students').select('*'),loadMarks(null,null)]).then(function(q){
      if(q[0].error) throw q[0].error;
      var t=JSON.stringify({uygulama:'Atapedia Sözlü Takip',tarih:new Date().toISOString(),ogretmenler:all,siniflar:S.classes,ogrenciler:q[0].data||[],kayitlar:q[1]},null,1);
      var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([t],{type:'application/json'})); a.download='sozlu-yedek-'+today()+'.json'; document.body.appendChild(a); a.click(); setTimeout(function(){URL.revokeObjectURL(a.href); a.remove()},500); busy(b,false);
    }).catch(function(e){busy(b,false); msg.textContent=errTr(e)});
  });
}

/* ---------- tek sınıf ---------- */
function loadMarks(ids,who){
  if(ids&&!ids.length) return Promise.resolve([]);
  var all=[];
  function page(from){
    var q=sb.from('sozlu_marks').select('*'); if(ids) q=q.in('student_id',ids); if(who) q=q.eq('teacher_id',who);
    return q.order('id').range(from,from+999).then(function(r){
      if(r.error) throw r.error; all=all.concat(r.data||[]);
      return (r.data||[]).length===1000?page(from+1000):all;
    });
  }
  return page(0);
}
function viewClass(id){
  sb.from('sozlu_classes').select('*').eq('id',id).maybeSingle().then(function(r){
    if(r.error) throw r.error;
    if(!r.data){ location.hash=''; return }
    S.cls=r.data;
    return sb.from('sozlu_students').select('*').eq('class_id',id).then(function(q){
      if(q.error) throw q.error; S.students=(q.data||[]).sort(sortStu);
      return loadMarks(S.students.map(function(s){return s.id}),S.user.id);
    }).then(function(m){ S.marks=m; drawClass() });
  }).catch(fail);
}
function drawClass(){
  var c=S.cls, can=c.teacher_id===S.user.id||!!S.profile.is_admin; S.can=can; sub.textContent=c.name+' · '+S.students.length+' öğrenci'+(c.shared?' · ortak liste':'');
  var h='<div class="card noprint"><div class="row sp"><div><a class="mute sm" href="#">← Sınıflar</a><h2 style="margin-top:4px">'+esc(c.name)+'</h2></div>'+
    '<div class="row"><select id="per" aria-label="Dönem" style="width:auto"><option value="all">Bütün zamanlar</option><option value="month">Bu ay</option><option value="week">Bu hafta</option></select>'+
    (can?'<button class="btn s" id="addS" type="button">+ Öğrenci ekle</button>':'')+'<button class="btn g s" id="csv" type="button">CSV indir</button><button class="btn g s" id="prt" type="button">Yazdır</button>'+(can?'<button class="btn d s" id="delC" type="button">Sınıfı sil</button>':'')+'</div></div></div>';
  if(!S.students.length) h+='<div class="card empty">'+(can?'Bu sınıfta öğrenci yok. “Öğrenci ekle” ile listeni yapıştır.':'Bu ortak listede henüz öğrenci yok; yönetici ekleyecek.')+'</div>';
  else{
    h+='<div class="card"><table><thead><tr><th>No</th><th>Öğrenci</th><th>Not</th><th>Artı / Eksi</th><th class="noprint"></th></tr></thead><tbody>'+S.students.map(function(s){
      var l=marksOf(s.id), p=l.filter(function(m){return m.sign>0}).length, n=l.length-p, sc=score(l);
      return '<tr><td class="no">'+esc(s.no||'')+'</td><td class="t-nm"><button class="nm" type="button" data-st="'+s.id+'">'+esc(s.full_name)+(s.no?'<small class="mob"> · '+esc(s.no)+'</small>':'')+'</button></td>'+
        '<td class="t-sc"><span class="sc" style="--c:'+scoreColor(sc)+'">'+sc+'</span><span class="pn mob"><span class="p">+'+p+'</span><span class="n">−'+n+'</span></span></td>'+
        '<td class="t-pn"><span class="pn"><span class="p">+'+p+'</span><span class="n">−'+n+'</span></span></td>'+
        '<td class="t-ac"><div class="acts"><button class="mb p" type="button" data-mk="1" data-id="'+s.id+'" aria-label="'+esc(s.full_name)+': artı ver">+</button><button class="mb n" type="button" data-mk="-1" data-id="'+s.id+'" aria-label="'+esc(s.full_name)+': eksi ver">−</button></div></td></tr>';
    }).join('')+'</tbody></table></div><p class="mute sm noprint" style="margin-top:12px">Sözlü notu 100’den başlar: her artı +10, her eksi −10, “Disiplinsiz hareket” −20. Öğrencinin adına dokununca geçmişi açılır.</p>';
  }
  app.innerHTML=h;
  $('#per').value=S.period; $('#per').addEventListener('change',function(){S.period=this.value; drawClass()});
  if(can) $('#addS').addEventListener('click',addStudents);
  $('#csv').addEventListener('click',csv);
  $('#prt').addEventListener('click',function(){window.print()});
  if(can) $('#delC').addEventListener('click',delClass);
  $$('[data-mk]').forEach(function(b){b.addEventListener('click',function(){markDlg(b.dataset.id,+b.dataset.mk)})});
  $$('[data-st]').forEach(function(b){b.addEventListener('click',function(){histDlg(b.dataset.st)})});
}
function stu(id){return S.students.filter(function(s){return s.id===id})[0]}
function markDlg(id,sign){
  var s=stu(id), pos=sign>0;
  var d=dlg('<h3>'+esc(s.full_name)+'</h3><p class="mute sm">'+(pos?'Artı (+10 puan)':'Eksi (−10 puan; disiplinsiz hareket −20)')+' · gerekçeye dokun ya da kendin yaz.</p>'+
    '<div class="chips">'+(pos?Q.p:Q.n).map(function(t){return '<button class="chip" type="button">'+esc(t)+'</button>'}).join('')+'</div>'+
    '<form id="fM"><label for="rs">Başka bir gerekçe</label><input id="rs" maxlength="200"><label for="dy">Tarih</label><input id="dy" type="date" value="'+today()+'" max="'+today()+'" required>'+
    '<p class="msg" role="alert"></p><div class="row" style="justify-content:flex-end"><button class="btn g" type="button" data-x>Vazgeç</button><button class="btn" type="submit">Kaydet</button></div></form>');
  function save(reason){
    reason=(reason||'').trim(); if(!reason){$('.msg',d).textContent='Bir gerekçe seç ya da yaz.';return}
    $$('button',d).forEach(function(b){b.disabled=true});
    sb.from('sozlu_marks').insert({student_id:id,sign:sign,reason:reason,day:$('#dy',d).value||today()}).select().single().then(function(r){
      if(r.error){$$('button',d).forEach(function(b){b.disabled=false}); $('.msg',d).textContent=errTr(r.error); return}
      S.marks.push(r.data); d.close(); drawClass();
    });
  }
  $$('.chip',d).forEach(function(b){b.addEventListener('click',function(){save(b.textContent)})});
  $('#fM',d).addEventListener('submit',function(ev){ev.preventDefault(); save($('#rs',d).value)});
}
function histDlg(id){
  var s=stu(id), l=S.marks.filter(function(m){return m.student_id===id}).sort(function(a,b){return a.day<b.day?1:a.day>b.day?-1:b.id-a.id}), sc=score(l);
  var d=dlg('<div class="row sp"><h3>'+esc(s.full_name)+'</h3><span class="sc" style="--c:'+scoreColor(sc)+'">'+sc+'</span></div><p class="mute sm">'+(s.no?'No: '+esc(s.no)+' · ':'')+'Bütün zamanlar · '+l.length+' kayıt</p>'+
    (l.length?'<ul class="hist">'+l.map(function(m){var v=pts(m);return '<li><i class="'+(m.sign>0?'p':'n')+'">'+(m.sign>0?'+':'−')+'</i><div>'+esc(m.reason)+'<small>'+trDate(m.day)+' · '+(v>0?'+':'−')+Math.abs(v)+' puan</small></div><button class="x" type="button" data-del="'+m.id+'">Sil</button></li>'}).join('')+'</ul>':'<p class="empty">Henüz kayıt yok.</p>')+
    '<p class="msg" role="alert"></p><div class="row sp" style="margin-top:14px">'+(S.can?'<button class="btn d s" type="button" id="delS">Öğrenciyi sil</button>':'<span></span>')+'<button class="btn g" type="button" data-x>Kapat</button></div>');
  $$('[data-del]',d).forEach(function(b){b.addEventListener('click',function(){
    if(!confirm('Bu kayıt silinsin mi?')) return; b.disabled=true;
    sb.from('sozlu_marks').delete().eq('id',+b.dataset.del).then(function(r){
      if(r.error){b.disabled=false; $('.msg',d).textContent=errTr(r.error); return}
      S.marks=S.marks.filter(function(m){return m.id!==+b.dataset.del}); d.close(); drawClass(); histDlg(id);
    });
  })});
  if(S.can) $('#delS',d).addEventListener('click',function(){
    if(!confirm(s.full_name+' ve bütün sözlü kayıtları silinsin mi? Bu işlem geri alınamaz.')) return;
    sb.from('sozlu_students').delete().eq('id',id).then(function(r){
      if(r.error){$('.msg',d).textContent=errTr(r.error); return}
      S.students=S.students.filter(function(x){return x.id!==id}); S.marks=S.marks.filter(function(m){return m.student_id!==id}); d.close(); drawClass();
    });
  });
}
function addStudents(){
  var d=dlg('<h3>Öğrenci ekle</h3><p class="mute sm">Her satıra bir öğrenci yaz. Satır okul numarasıyla başlarsa numara ayrıca kaydedilir. e-Okul listesinden kopyalayıp yapıştırabilirsin.</p>'+
    '<form id="fS"><label for="ls">Öğrenciler</label><textarea id="ls" placeholder="101 Ali Yılmaz&#10;102 Ece Demir&#10;Can Kaya" required></textarea><p class="msg" role="alert"></p><div class="row" style="justify-content:flex-end"><button class="btn g" type="button" data-x>Vazgeç</button><button class="btn" type="submit">Ekle</button></div></form>');
  $('#fS',d).addEventListener('submit',function(ev){
    ev.preventDefault();
    var rows=$('#ls',d).value.split(/\r?\n/).map(function(t){
      t=t.replace(/\t+/g,' ').replace(/\s+/g,' ').trim(); if(!t) return null;
      var m=t.match(/^(\d{1,12})[.)\-:]?\s+(.+)$/);
      return {class_id:S.cls.id,no:m?m[1]:null,full_name:(m?m[2]:t).slice(0,80)};
    }).filter(Boolean);
    if(!rows.length){$('.msg',d).textContent='En az bir öğrenci yaz.';return}
    if(rows.length>60){$('.msg',d).textContent='Bir seferde en çok 60 öğrenci ekleyebilirsin.';return}
    var b=$('button[type=submit]',d); busy(b,true);
    sb.from('sozlu_students').insert(rows).select().then(function(r){
      if(r.error){busy(b,false); $('.msg',d).textContent=errTr(r.error); return}
      S.students=S.students.concat(r.data||[]).sort(sortStu); d.close(); drawClass();
    });
  });
}
function delClass(){
  var c=S.cls;
  if(!confirm('“'+c.name+'” sınıfı, '+S.students.length+' öğrencisi ve bütün sözlü kayıtlarıyla birlikte silinsin mi?')) return;
  if(prompt('Emin olmak için sınıfın adını yaz:')!==c.name){alert('Ad eşleşmedi; sınıf silinmedi.');return}
  sb.from('sozlu_classes').delete().eq('id',c.id).then(function(r){ if(r.error) return alert(errTr(r.error)); location.hash='' });
}
function csv(){
  var per={all:'Bütün zamanlar',month:'Bu ay',week:'Bu hafta'}[S.period];
  var L=[['No','Öğrenci','Sözlü notu','Artı','Eksi','Dönem']].concat(S.students.map(function(s){var l=marksOf(s.id),p=l.filter(function(m){return m.sign>0}).length;return [s.no||'',s.full_name,score(l),p,l.length-p,per]}));
  var t='\ufeff'+L.map(function(r){return r.map(function(v){v=String(v);return /[";\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(';')}).join('\r\n');
  var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([t],{type:'text/csv;charset=utf-8'})); a.download='sozlu-'+S.cls.name.replace(/[^\wığüşöçİĞÜŞÖÇ-]+/g,'_')+'-'+today()+'.csv';
  document.body.appendChild(a); a.click(); setTimeout(function(){URL.revokeObjectURL(a.href); a.remove()},500);
}

/* ---------- başlangıç ---------- */
if(!window.supabase||!window.supabase.createClient){ app.innerHTML='<div class="card"><h2>Sunucuya ulaşılamadı</h2><p>Giriş için gereken bileşen yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.</p></div>'; return }
sb=window.supabase.createClient(URL_,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:'atapedia-sozlu-auth'}});
sb.auth.getSession().then(function(r){ var u=r.data&&r.data.session&&r.data.session.user; if(u) start(u); else viewLogin() }).catch(function(){viewLogin()});
})();
