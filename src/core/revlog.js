// ---------- 学習記録の送信（追記のみ。サーバーは /api/log。2026-11-24）----------
// 1 回の開示・問いごとに 1 行を端末の控えに積み、同期先があるときだけ まとめてサーバーへ送る（集計はサーバーの SQL）。
// 行は端末 ID＋連番で一意。同じ行を何度送っても 1 行になるので、再送・二重送信は安全。学習の動作は変えない（失敗しても黙って後で再送）。
// 複数のタブ（2026-12-28）: 連番の前にタブごとの印を入れて id の衝突を防ぎ、控えは保存のたびに他のタブの分と併合する。
var REV={q:[],n:0,dev:'',tab:Math.random().toString(36).slice(2,6),raw:null,busy:false,timer:null,fail:0};
function revParse(raw){try{var q=JSON.parse(raw||'[]');return Array.isArray(q)?q.filter(function(r){return r&&r.id}):[]}catch(e){return[]}}
REV.raw=lsGet('lexRevQ');REV.q=revParse(REV.raw);
REV.n=+lsGet('lexRevN')||0;
REV.dev=lsGet('lexDev')||'';
if(!/^[a-z0-9]{4,8}$/.test(REV.dev)){REV.dev=Math.random().toString(36).slice(2,8).replace(/[^a-z0-9]/g,'x');lsSet('lexDev',REV.dev)}
// 最後に見た控え（REV.raw）と比べ、他のタブが足した行を取り込み、他のタブが送り終えた行を外す
function revPull(){
  var raw=lsGet('lexRevQ');if(raw===REV.raw)return;
  var disk=revParse(raw),on={},was={},have={};
  disk.forEach(function(r){on[r.id]=1});revParse(REV.raw).forEach(function(r){was[r.id]=1});
  REV.q=REV.q.filter(function(r){return on[r.id]||!was[r.id]});
  REV.q.forEach(function(r){have[r.id]=1});
  disk.forEach(function(r){if(!have[r.id]&&!was[r.id])REV.q.push(r)});
  REV.q.sort(function(a,b){return a.t-b.t});
  REV.n=Math.max(REV.n,+lsGet('lexRevN')||0);REV.raw=raw;
}
function revSave(){var s=JSON.stringify(REV.q);lsSet('lexRevQ',s);lsSet('lexRevN',String(REV.n));REV.raw=lsGet('lexRevQ')}
function revDone(part){var d={};part.forEach(function(r){d[r.id]=1});revPull();REV.q=REV.q.filter(function(r){return!d[r.id]});revSave()}
// k: 0 開示 / 1 先に答える問い / 2 頁末の確認 / 3 操作。ok: 客観の正誤 1/0。ms: 開くまで。j: 主観 0/1/2
function revLog(w,k,ok,ms,j){
  try{
    revPull();REV.n++;if(typeof noteDay==='function')noteDay();
    var r={id:REV.dev+'-'+REV.tab+'-'+REV.n.toString(36),t:Date.now(),w:w,k:k};
    if(ok===0||ok===1)r.ok=ok;
    if(ms>=0&&ms<=600000)r.ms=Math.round(ms);
    if(j===0||j===1||j===2)r.j=j;
    REV.q.push(r);
    if(REV.q.length>5000)REV.q.splice(0,REV.q.length-5000);   // 送れない状態が長く続いても、控えが無限には増えない
    revSave();revSoon(15000);
  }catch(e){}
}
function revSoon(ms){
  if(typeof SYNC==='undefined'||!SYNC.code||!REV.q.length)return;
  clearTimeout(REV.timer);REV.timer=setTimeout(function(){revFlush(false)},ms);
}
function revFlush(keep){
  if(typeof SYNC==='undefined'||!SYNC.code||!syncUsable()||REV.busy)return;
  revPull();if(!REV.q.length)return;
  var part=REV.q.slice(0,300),body=JSON.stringify({op:'log',code:SYNC.code,pull:false,rows:part});
  REV.busy=true;
  fetch('/api/log',{method:'POST',headers:{'Content-Type':'application/json'},body:body,cache:'no-store',keepalive:!!keep&&body.length<60000})
  .then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok){var e=new Error(j.error||('HTTP '+r.status));e.status=r.status;throw e}return j})})
  .then(function(){revDone(part);REV.fail=0;if(REV.q.length)revSoon(1500)})
  .catch(function(e){
    if(e.status===400||e.status===413){revDone(part);REV.fail=0;if(REV.q.length)revSoon(1500);return}   // 形の誤りは再送しても通らない
    REV.fail++;revSoon(Math.min(300000,15000*Math.pow(2,Math.min(REV.fail,5))));                                          // 通信の不調・同期先なし等は、間隔を延ばして後で
  })
  .then(function(){REV.busy=false});
}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')revFlush(true)});
