const C='ptusta-v45';const A=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// Yalnızca uygulamanın kendi dosyaları önbelleğe alınır. Veritabanı (Supabase) ve diğer
// dış adreslere giden isteklere dokunulmaz: API cevabı önbelleğe girerse herkes ilk girenin verisini görür.
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  if(u.origin!==self.location.origin)return;
  const put=res=>{if(res&&res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(e.request,cp))}return res};
  // Sayfanın kendisi: önce ağ (yeni sürüm hemen gelsin), çevrimdışıysa önbellek
  if(u.pathname.endsWith('/cozum.bin'))return;
  if(e.request.mode==='navigate'||u.pathname.endsWith('/')||u.pathname.endsWith('/index.html')){
    e.respondWith(fetch(e.request).then(put).catch(()=>caches.match('index.html')));return}
  // Simge, manifest vb.: önce önbellek
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).then(put)));
});
