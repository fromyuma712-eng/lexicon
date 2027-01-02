// LEXICON のオフライン起動（2026-12-25）。方針：つねに通信を先に試し、つながらないときだけ控えを出す。
// 古い版に留まる事故を避けるため、控えを先に出すことはしない。/api/（同期）には一切触れない。
var C='lexicon-shell-1',WAIT=5000;
self.addEventListener('install',function(e){e.waitUntil(caches.open(C).then(function(c){return c.addAll(['./','manifest.webmanifest','icon-180.png'])}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return k.indexOf('lexicon-shell-')===0&&k!==C?caches.delete(k):null}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){
  var r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin||u.pathname.indexOf('/api/')===0||r.mode!=='navigate')return;
  if(u.pathname!==new URL('./',self.registration.scope).pathname)return;
  e.respondWith(caches.open(C).then(function(c){
    var net=fetch(r).then(function(x){if(x.ok&&!x.redirected)c.put('./',x.clone());return x});
    var old=new Promise(function(res){setTimeout(res,WAIT)}).then(function(){return c.match('./')});   // 電波が弱いときは5秒で控えに切り替える
    return Promise.race([net,old.then(function(x){return x||net})]).catch(function(){return c.match('./').then(function(x){return x||Response.error()})});
  }));
});
