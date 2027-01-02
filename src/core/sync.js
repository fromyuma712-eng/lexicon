// 端末間同期（原本 2026-11-22 から切り出し。ロジックは無改変。afterSync だけ ui/boot.js へ移した）
function syncMerge(a,b){
  a=a||{};b=b||{};
  function newer(x,y){
    if(!x)return y;if(!y)return x;
    var k=['t','rep','due','iv','s','lap'];
    for(var i=0;i<k.length;i++){var p=+x[k[i]]||0,q=+y[k[i]]||0;if(p!==q)return p>q?x:y}
    return JSON.stringify(x)>=JSON.stringify(y)?x:y;
  }
  function cards(ca,da,cb,db){
    ca=ca||{};da=da||{};cb=cb||{};db=db||{};
    var oc={},od={},ids={},id;
    [ca,da,cb,db].forEach(function(m){for(var k in m)ids[k]=1});
    for(id in ids){
      var d=Math.max(+da[id]||0,+db[id]||0),c=newer(ca[id],cb[id]);
      if(c&&(!d||(+c.t||0)>d))oc[id]=c;else if(d)od[id]=d;
    }
    return[oc,od];
  }
  function later(x,y){
    if(!x)return y||null;if(!y)return x;
    var p=+x.t||0,q=+y.t||0;
    if(p!==q)return p>q?x:y;
    return JSON.stringify(x)>=JSON.stringify(y)?x:y;
  }
  var v=cards(a.cards,a.del,b.cards,b.del),g=cards(a.gcards,a.gdel,b.gcards,b.gdel);
  var reads={},ra=a.reads||{},rb=b.reads||{};
  Object.keys(ra).concat(Object.keys(rb)).forEach(function(pid){
    if(reads[pid])return;
    var m={};
    (ra[pid]||[]).concat(rb[pid]||[]).forEach(function(x){if(x&&x.ts&&(!m[x.ts]||JSON.stringify(x)>JSON.stringify(m[x.ts])))m[x.ts]=x});
    reads[pid]=Object.keys(m).map(Number).sort(function(p,q){return p-q}).slice(-20).map(function(ts){return m[ts]});
  });
  return{v:1,cards:v[0],del:v[1],gcards:g[0],gdel:g[1],set:later(a.set,b.set),reads:reads};
}
var SYNC_KEY='lexiconSync';
// last=最後に同期先と揃えた時刻（これより後に触れたものだけを送る）/ at=最後に同期できた時刻
var SYNC={code:'',last:0,at:0,state:'idle',err:'',busy:false,dirty:false,dirtyAt:0,timer:0,joining:false,show:false};
var SYNC_PENDING='';
try{var sv0=JSON.parse(lsGet(SYNC_KEY)||'null');if(sv0&&sv0.code){SYNC.code=sv0.code;SYNC.last=+sv0.last||0;SYNC.at=+sv0.at||0}}catch(e){}
function syncSaveMeta(){lsSet(SYNC_KEY,JSON.stringify({code:SYNC.code,last:SYNC.last,at:SYNC.at}))}
function syncUsable(){return /^https?:$/.test(location.protocol)}
// 打ち間違えやすい数字は、形の似た字に読み替える（コードの字は A〜Z と 2〜7 だけ）
function normCode(x){return String(x||'').toUpperCase().replace(/0/g,'O').replace(/1/g,'I').replace(/8/g,'B').replace(/[^A-Z2-7]/g,'')}
function fmtCode(c){return c.replace(/(.{4})(?=.)/g,'$1-')}
function hhmm(ms){var d=new Date(ms),p=function(n){return(n<10?'0':'')+n};
  return(d.toDateString()===new Date().toDateString()?'':(d.getMonth()+1)+'/'+d.getDate()+' ')+p(d.getHours())+':'+p(d.getMinutes())}
function syncDirty(){
  if(!SYNC||!SYNC.code)return;
  SYNC.dirty=true;SYNC.dirtyAt=Date.now();
  clearTimeout(SYNC.timer);SYNC.timer=setTimeout(function(){syncNow(false)},20000);
  renderSyncState();
}
// 送る文書を作る。since より後に触れたものだけを入れる（0 なら全部）。デッキの選択と消音は端末ごとに持つ
function extractDoc(since){
  function pick(m){var o={};for(var id in m)if(!since||(+m[id].t||0)>=since)o[id]=m[id];return o}
  function pickT(m){var o={};for(var id in m)if(!since||m[id]>=since)o[id]=m[id];return o}
  var reads={},ra=store.read.attempts;
  for(var pid in ra){var a=ra[pid].filter(function(x){return !since||x.ts>=since});if(a.length)reads[pid]=a}
  return{v:1,cards:pick(store.cards),del:pickT(store.del),gcards:pick(store.gr.cards),gdel:pickT(store.gr.del),
    set:(!since||store.setT>=since)?{t:store.setT,npd:store.cfg.npd,mode:store.cfg.mode,tts:store.cfg.tts,lv:store.cfg.lv,glv:store.gr.lv,gcat:store.gr.cat}:null,
    reads:reads};
}
function absorbDoc(d){
  store.cards=d.cards||{};store.del=d.del||{};
  store.gr.cards=d.gcards||{};store.gr.del=d.gdel||{};
  var x=d.set;
  if(x){store.setT=+x.t||0;
    if(x.npd)store.cfg.npd=x.npd;if(x.mode)store.cfg.mode=x.mode;if(typeof x.tts==='boolean')store.cfg.tts=x.tts;
    if(x.lv)store.cfg.lv=x.lv;if(x.glv)store.gr.lv=x.glv;if(x.gcat)store.gr.cat=x.gcat}
  DKEYS.forEach(function(k){if(!store.cfg.lv[k])store.cfg.lv[k]={}});
  store.read.attempts=d.reads||{};
}
function syncNow(full,keepalive){
  if(!SYNC.code||!syncUsable()||SYNC.busy)return;
  var mark=Date.now(),body=JSON.stringify({op:'sync',code:SYNC.code,doc:extractDoc(full?0:SYNC.last)});
  SYNC.busy=true;SYNC.state='run';clearTimeout(SYNC.timer);renderSyncState();
  fetch('/api/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:body,cache:'no-store',
    keepalive:!!keepalive&&body.length<60000})
  .then(function(r){return r.json().catch(function(){return{}}).then(function(j){
    if(!r.ok){var e=new Error(j.error||('HTTP '+r.status));e.status=r.status;throw e}return j})})
  .then(function(j){
    absorbDoc(syncMerge(extractDoc(0),j.doc));   // 送っている間に触れた分も失わない
    saveLocal();
    SYNC.last=mark;SYNC.at=Date.now();SYNC.state='ok';SYNC.err='';SYNC.retry=0;
    if(SYNC.dirtyAt<=mark)SYNC.dirty=false;
    syncSaveMeta();afterSync();
  })
  .catch(function(e){
    // 混み合い・一時的な不調・電波の途切れは、数秒おいて自動で再試行する（3 回まで）
    var transient=!e.status||e.status===409||e.status>=500;
    if(transient&&SYNC.code&&(SYNC.retry||0)<3){
      SYNC.retry=(SYNC.retry||0)+1;SYNC.state='wait';
      setTimeout(function(){syncNow(full,false)},(2000+Math.random()*3000)*SYNC.retry);
      return;
    }
    SYNC.retry=0;
    SYNC.state='err';
    if(e.status===404){SYNC.err='このコードの同期先は見つからない';if(SYNC.joining){SYNC.code='';SYNC.last=0;syncSaveMeta()}}
    else if(e.status===400)SYNC.err='コードの形が違う';
    else SYNC.err=e.status?'同期先が応じない（'+e.message+'）':'繋がらない';
  })
  .then(function(){
    SYNC.busy=false;if(SYNC.state!=='wait')SYNC.joining=false;
    if(SYNC.code&&SYNC.dirty&&SYNC.state==='ok')syncDirty();
    renderSyncState();
  });
}
function syncJoin(raw){
  var c=normCode(raw);
  if(c.length!==24){SYNC.state='err';SYNC.err='コードは 24 文字（A〜Z と 2〜7）';renderSyncState();return}
  if(SYNC.code&&SYNC.code!==c&&!confirm('いま繋いでいる同期先から、別のコードの同期先へ繋ぎ替えます。よろしいですか？'))return;
  SYNC_PENDING='';
  SYNC.code=c;SYNC.last=0;SYNC.at=0;SYNC.joining=true;SYNC.err='';syncSaveMeta();
  syncNow(true);   // 初回は端末にある進捗を全部送り、同期先の進捗と合わせる
}
function syncLeave(){
  if(!confirm('この端末の同期を解きます。端末内の進捗はそのまま残ります。よろしいですか？'))return;
  SYNC.code='';SYNC.last=0;SYNC.at=0;SYNC.state='idle';SYNC.err='';SYNC.dirty=false;SYNC.show=false;
  clearTimeout(SYNC.timer);syncSaveMeta();renderSyncState();
}
function syncCopy(btn,text){
  var done=function(){var t=btn.firstChild.nodeValue;btn.firstChild.nodeValue='コピーした';setTimeout(function(){btn.firstChild.nodeValue=t},1600)};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(done,function(){prompt('コピーしてください',text)});
  else prompt('コピーしてください',text);
}
function syncLink(){return location.origin+location.pathname+'#sync='+fmtCode(SYNC.code)}
// 並び順に依らない文字列化（内容が同じかどうかの比較に使う）
function canon(o){if(Array.isArray(o))return'['+o.map(canon).join(',')+']';if(o&&typeof o==='object')return'{'+Object.keys(o).sort().map(function(k){return JSON.stringify(k)+':'+canon(o[k])}).join(',')+'}';return JSON.stringify(o)}
function localCount(){var n=0,id;for(id in store.cards)n++;for(id in store.gr.cards)n++;return n}
function openedAs(){return (window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone?'ホーム画面のアプリ':'ブラウザ'}
function syncStatus(){
  if(SYNC.state==='run')return['run','同期中'];
  if(SYNC.state==='wait')return['run','同期先が混み合っている ∧ 数秒後に再び試す'];
  if(SYNC.state==='err')return['err',SYNC.err+(SYNC.at?' ∧ 前回 '+hhmm(SYNC.at):'')];
  if(SYNC.at)return['ok',(SYNC.dirty?'未送信の変更あり ∧ ':'')+'同期 '+hhmm(SYNC.at)];
  return['ok','まだ同期していない'];
}
function renderSyncState(){
  var box=$('syncBox');if(!box)return;
  var meta=$('syncMeta');
  if(!syncUsable()){meta.textContent='';box.innerHTML='<p class="note">この版は端末の中だけで使う。端末をまたぐ同期は公開版で使う。</p>';return}
  var st0=syncStatus();
  if(!SYNC.code){
    meta.textContent='この端末は未接続';
    if($('syncIn'))return box.querySelector('.sync-err')&&(box.querySelector('.sync-err').textContent=SYNC.state==='err'?SYNC.err:'');
    box.innerHTML='<div class="fields"><div class="field col"><span>同期コード</span>'
      +'<div class="join"><input id="syncIn" class="search code-in" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="同期コード">'
      +'<button class="b-main" onclick="syncJoin($(\'syncIn\').value)">繋ぐ</button></div>'
      +'<span class="sync-err">'+(SYNC.state==='err'?esc(SYNC.err):'')+'</span></div></div>'
      +'<p class="note">この端末は記録 '+fmt(localCount())+' 語 ∧ '+openedAs()+'で開いている。ホーム画面のアプリとブラウザ、別のアプリ内のブラウザは、それぞれ記録の置き場所が別になる。普段学習している開き方で繋ぐこと。</p>'
      +'<p class="note">同じコードを入れた端末どうしで、学習の進捗・設定・読解・聴解の記録が揃う。この端末の進捗は、繋いだときに同期先の進捗と合わせられ、どちらも失われない。</p>';
    return;
  }
  meta.textContent=st0[0]==='run'?'同期中':'接続中';
  var code=fmtCode(SYNC.code),shown=SYNC.show?code:'••••-••••-…-'+code.slice(-4);
  box.innerHTML='<div class="fields">'
    +'<div class="field"><span>状態</span><span class="sync-v"><i class="sync-dot '+st0[0]+'"></i>'+esc(st0[1])+'</span></div>'
    +'<div class="field"><span>この端末</span><span class="sync-v">記録 '+fmt(localCount())+' 語 ∧ '+openedAs()+'</span></div>'
    +'<div class="field col"><span>コード</span><span class="code-row"><span class="code">'+shown+'</span><button class="b-row" onclick="SYNC.show=!SYNC.show;renderSyncState()">'+(SYNC.show?'伏せる':'表示')+'</button></span></div></div>'
    +'<div class="actions">'
    +'<button class="b2" onclick="syncNow(true)">今すぐ同期する</button>'
    +'<button class="b2" onclick="syncCopy(this,syncLink())">別の端末に繋ぐリンクをコピーする</button>'
    +'<button class="b2 danger" onclick="syncLeave()">この端末の同期を解く</button></div>'
    +'<p class="note">コードを知る人は誰でもこの進捗を読み書きできる。人に見せない。</p>';
  if(SYNC_PENDING&&SYNC_PENDING!==SYNC.code){
    box.insertAdjacentHTML('afterbegin','<p class="practice-note">別の同期リンクを開きました。接続先を変える場合は確認してください。</p>'
      +'<button class="b2" onclick="syncJoin(SYNC_PENDING)">リンクの同期先へ繋ぐ</button>');
  }
}
document.addEventListener('visibilitychange',function(){
  if(!SYNC.code)return;
  if(document.visibilityState==='hidden'){if(SYNC.dirty)syncNow(false,true)}
  else if(Date.now()-SYNC.at>60000)syncNow(false);
});
window.addEventListener('online',function(){if(SYNC.code)syncNow(false)});
// 開いたまま表示し続けている端末（PC など）も、他の端末の学習を取りに行く
setInterval(function(){if(SYNC.code&&document.visibilityState==='visible'&&Date.now()-SYNC.at>=85000)syncNow(false)},90000);
window.addEventListener('focus',function(){if(SYNC.code&&Date.now()-SYNC.at>30000)syncNow(false)});
window.addEventListener('pageshow',function(e){if(e.persisted&&SYNC.code)syncNow(false)});
// 同じ端末の別のタブが書いた記録を取り込む（丸ごと上書きで失わないよう、併合して持つ）
window.addEventListener('storage',function(e){
  if(e.key===SYNC_KEY){try{var v=JSON.parse(e.newValue||'null');var c=v&&v.code||'';if(c!==SYNC.code){SYNC.code=c;SYNC.last=0;SYNC.at=+(v&&v.at)||0;renderSyncState()}}catch(x){}return}
  if(e.key!==KEY||!e.newValue)return;
  try{
    var other=JSON.parse(e.newValue);if(!other||!other.cards)return;
    var mine=extractDoc(0),theirs={cards:other.cards,del:other.del,gcards:other.gr&&other.gr.cards,gdel:other.gr&&other.gr.del,
      set:{t:+other.setT||0,npd:other.cfg.npd,mode:other.cfg.mode,tts:other.cfg.tts,lv:other.cfg.lv,glv:other.gr&&other.gr.lv,gcat:other.gr&&other.gr.cat},
      reads:other.read&&other.read.attempts};
    var merged=syncMerge(mine,theirs),before=canon(syncMerge(mine,{}));
    absorbDoc(merged);
    var now=canon(syncMerge(extractDoc(0),{}));
    if(now!==canon(syncMerge(theirs,{})))saveLocal();   // 相手に無い分があるときだけ書き戻す（同じなら書かず、往復を止める）
    if(now!==before)afterSync();
  }catch(x){}
});
