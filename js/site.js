/* atapedia.com — sayfa betiği (TR / EN) */
(function(){
'use strict';
var EN=document.documentElement.lang==='en';
var T=EN?{
  light:'Switch to light mode',dark:'Switch to dark mode',
  sent:'Your message has been sent. You will receive a reply soon.',sentShort:'Your message has been sent. Thank you.',
  sending:'Sending…',wait:'Please wait a minute before sending another message.',
  daily:'The daily message limit has been reached. Please write by email.',links:'Please remove the links from your message.',
  short:'Please write a slightly longer message.',captcha:'Please complete the “I am human” check.'
}:{
  light:'Gündüz moduna geç',dark:'Gece moduna geç',
  sent:'Mesajınız iletildi. En kısa sürede dönüş yapılacaktır.',sentShort:'Mesajınız iletildi. Teşekkürler.',
  sending:'Gönderiliyor…',wait:'Yeni bir mesaj için lütfen bir dakika bekleyiniz.',
  daily:'Günlük mesaj sınırına ulaşıldı. Lütfen e-posta ile yazınız.',links:'Lütfen mesajdaki bağlantıları kaldırınız.',
  short:'Lütfen biraz daha ayrıntılı bir mesaj yazınız.',captcha:'Lütfen “İnsanım” doğrulamasını tamamlayınız.'
};

/* Sayfanın başka bir sitede çerçeve içinde açılmasını engelle (tıklama tuzağı koruması) */
if(window.top!==window.self){try{window.top.location=window.self.location}catch(e){document.documentElement.style.display='none'}}

/* Üst menü */
var top=document.getElementById('top');
if(top){var f=function(){top.classList.toggle('solid',scrollY>40)};addEventListener('scroll',f,{passive:true});f()}

/* ☰ menü (dar ekran): aç / kapat; bağlantıya dokununca, dışarı tıklayınca ya da Esc ile kapanır */
var hb=document.getElementById('hb');
if(hb&&top){
  var setM=function(o){top.classList.toggle('open',o);hb.setAttribute('aria-expanded',o?'true':'false')};
  hb.addEventListener('click',function(e){e.stopPropagation();setM(!top.classList.contains('open'))});
  var ml=document.getElementById('mlist');
  if(ml)ml.addEventListener('click',function(e){if(e.target.closest('a'))setM(false)});
  document.addEventListener('click',function(e){if(top.classList.contains('open')&&!top.contains(e.target))setM(false)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&top.classList.contains('open')){setM(false);hb.focus()}});
  addEventListener('resize',function(){if(innerWidth>1080)setM(false)});
}

/* Gece / gündüz modu */
var tb=document.getElementById('theme'),r=document.documentElement;
if(tb){
  var cur=function(){return r.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')};
  var lbl=function(){tb.setAttribute('aria-label',cur()==='dark'?T.light:T.dark)};lbl();
  tb.addEventListener('click',function(){var n=cur()==='dark'?'light':'dark';r.dataset.theme=n;try{localStorage.setItem('tema',n)}catch(e){}lbl()});
}

/* İletişim formu */
var form=document.getElementById('cform'),note=document.getElementById('cnote');
if(!form||!note)return;
var loadedAt=Date.now();
if(location.search.indexOf('gonderildi=1')>-1)note.textContent=T.sentShort;
var store={get:function(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}},set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
var say=function(msg,err){note.className=err?'cnote err':'cnote';note.textContent=msg};
form.addEventListener('submit',function(e){
  if(form.dataset.native)return;
  e.preventDefault();
  var b=form.querySelector('button');
  /* bot tuzakları: gizli kutu işaretlenmişse ya da form insan hızının çok üstünde doldurulmuşsa sessizce yok say */
  if((form.botcheck&&form.botcheck.checked)||Date.now()-loadedAt<4000){form.reset();say(T.sent);return}
  var msg=(form.Mesaj&&form.Mesaj.value||'').trim();
  if(msg.length<10){say(T.short,true);return}
  if((msg.match(/https?:\/\/|www\./gi)||[]).length>2){say(T.links,true);return}
  var now=Date.now(),day=new Date().toISOString().slice(0,10),log=store.get('form-gonderim')||{d:day,n:0,t:0};
  if(log.d!==day)log={d:day,n:0,t:0};
  if(now-log.t<60000){say(T.wait,true);return}
  if(log.n>=5){say(T.daily,true);return}
  /* insan doğrulaması (hCaptcha): yüklendiyse çözülmeden gönderilmez */
  var tok=form.querySelector('[name="h-captcha-response"]');
  if(window.hcaptcha&&(!tok||!tok.value)){say(T.captcha,true);return}
  if(!window.fetch){form.dataset.native=1;form.submit();return}
  b.disabled=true;say(T.sending);
  fetch(form.action,{method:'POST',headers:{'Accept':'application/json'},body:new FormData(form)})
    .then(function(res){return res.json().catch(function(){return{}}).then(function(j){if(!res.ok||!j.success)throw 0})})
    .then(function(){log.n++;log.t=Date.now();store.set('form-gonderim',log);form.reset();if(window.hcaptcha)try{hcaptcha.reset()}catch(e){}say(T.sent);b.disabled=false})
    .catch(function(){log.n++;log.t=Date.now();store.set('form-gonderim',log);form.dataset.native=1;form.submit()});
});
})();
