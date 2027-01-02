// ---------- 頁の学習面（BOOK） ----------
// 頁＝10語。意味は伏せてあり、押すか下の主ボタンで開く。開くまでの時間が自動で測られ、分からなかった語だけ ✕。
//
// 状態の持ち方（2026-11-22 作り直し。旧案は行ごとに読み込み時の状態を持ち、複数の経路で部分的に確定していたため、
// 二重採点・✕の取りこぼし・回転での取り違えを生んだ）：
//   ・頁の学習状態は SESS.st[頁の鍵|語] に置く（経路の間は残る）。行はその写しを見るだけ。
//   ・記録は操作のたびに書く（書き込み式）。開いた・✕を付け外した、その場で store.cards に反映する。
//   ・再適用は「最初に触れる前の記録の控え（snap）」へ戻してから採点し直す。何度呼んでも結果が同じ（冪等）。
//   ・頁を戻って開き直しても、開いた語・✕の状態が残る。二度採点しない。
var SESS={route:null,ri:0,per:1,rows:[],tick:0,skipDt:false,lock:0,redo:false,end:false,qz:null,st:{},done:{},day:'',lastRev:null};
var NAVLOCK=0;
var QN=3;                  // 頁の最後の確認の問いの数

function perView(){return 1}   // 一度に出すのは最大10語（1頁）。見開き（2頁同時）は廃止（2026-11-22 本人指定）
function frontOf(w){return store.cfg.mode==='j2e'?w[2]:w[0]}
function backOf(w){return store.cfg.mode==='j2e'?w[0]:w[2]}
function clone(o){return JSON.parse(JSON.stringify(o))}
function pkey(pg){return pg.kind+':'+pg.n+':'+pg.words[0][0]}

function openRoute(rt,ri){
  SESS.route=rt;SESS.ri=ri||0;SESS.end=false;SESS.redo=false;SESS.qz=null;SESS.st={};SESS.done={};SESS.day=todayStr();SESS.lastRev=null;
  loadView();
}
function stFor(pg,w,wi){
  var k=kOf(pg,wi),key=pkey(pg)+'|'+k+':'+w[0],s=SESS.st[key];
  if(!s){
    var c=cardOf(k,w),pa=passive(c);
    s=SESS.st[key]={rev:pa,miss:false,dt:0,bad:false,pa:pa,g:null,ap:false,snap:null,at:0,cnt:false,t0:0,probe:0,rand:false,pre:null,cald:false};
  }
  return s;
}
function loadView(){
  var rt=SESS.route;SESS.per=perView();SESS.redo=false;SESS.qz=null;
  if(!rt||!rt.pages.length||SESS.ri>=rt.pages.length){SESS.rows=[];SESS.end=true;renderBook();return}
  SESS.end=false;SESS.rows=[];
  rt.pages.slice(SESS.ri,SESS.ri+SESS.per).forEach(function(pg,pi){
    pg.words.forEach(function(w,wi){var k=kOf(pg,wi);SESS.rows.push({pg:pg,pi:pi,k:k,w:w,id:k+':'+w[0],n:wi+1,s:stFor(pg,w,wi)})});
    assignProbes(pg,pi);
  });
  SESS.tick=Date.now();SESS.skipDt=false;
  renderBook();
}

// ---- 記録（書き込み式・冪等）----
function applyRow(r){
  var s=r.s;if(r.ro||!s.rev)return;
  var id=r.id,k=r.k,c0=store.cards[id],now=Date.now();
  if(s.ap){
    if(c0&&c0.t===s.at){if(s.snap)store.cards[id]=clone(s.snap);else delete store.cards[id]}   // 控えへ戻す
    else s.snap=c0?clone(c0):null;                                                              // 他端末が触れていたら、いまの記録を新しい控えにする
    (s.sibs||[]).forEach(function(b){var x=store.cards[b.id];if(x&&x.t===s.at){if(b.snap)store.cards[b.id]=clone(b.snap);else delete store.cards[b.id]}});
    s.sibs=null;
  }else{
    s.snap=c0?clone(c0):null;
    s.g=gradable(c0);s.pa=s.pa||passive(c0);
  }
  var c=cardIn(store.cards,id);
  var sb=sibsOf(id);
  if(c.s===0&&sb.length){copySched(c,store.cards[latestOf(sb)])}      // 同じ語を別デッキで学習中なら、その続きとして採点する
  var wasNew=(c.s===0),pv0=pvOf(c);        // 閲覧回数は SM-2 が rep を進める前に読む
  var p0=pNow(c,now),hl0=mBase(c).hl;                                 // 知識の推定も、SM-2 を動かす前の値から更新する
  if(s.pa){if(s.miss)sm2Apply(c,0,false)}
  else if(s.g){
    var g=s.miss?0:(s.bad||s.dt<=SLOW_MS?2:1);                       // 中断を挟んだ計測（bad）は遅いとみなさない
    if(wasNew){if(!s.cnt){store.day.n[k]=(store.day.n[k]||0)+1;s.cnt=true}c.f=now}
    sm2Apply(c,g,wasNew);
  }else if(s.miss)sm2Apply(c,0,false);
  c.pv=pv0+1;c.t=now;
  if(!s.pa&&!s.bad){var d=Math.min(20000,s.dt);c.r=c.r?Math.round(c.r*.6+d*.4):d}
  var J=jOf(s.miss,s.dt,s.bad);
  if(wasNew&&!s.pa)mFirst(c,J,now,priorAdj(r.w[0]));
  else if(s.pa){if(s.miss)mUpdate(c,p0,hl0,0,null,now)}              // 定着済みの語は、✕のときだけ動かす
  else mUpdate(c,p0,hl0,J,s.pre,now);
  if(s.pre&&s.pre.cf)noteConfused(c,s.pre.cf);
  s.sibs=sb.map(function(x){var o=store.cards[x];return{id:x,snap:clone(o)}});   // 同じ群の他のカードへ、復習の状態を写す（取り消せるよう控える）
  sb.forEach(function(x){var o=store.cards[x];copySched(o,c);o.t=c.t});
  if(!s.lg){                                                          // 学習記録（追記のみ）：最初に反映したときだけ 1 行
    s.lg=1;var q=s.pre&&s.pre.ok!=null;
    revLog(id,q?1:0,q?(s.pre.ok?1:0):null,(!s.pa&&!s.bad)?s.dt:null,J);
  }
  s.at=c.t;s.ap=true;
}
function pageFullyRevealed(pi){return SESS.rows.every(function(r){return r.pi!==pi||r.s.pa||r.s.rev})}
// 薄い語（定着済み）は、その頁を最後まで開いたときだけ閲覧に数える。頁が済んだ数もここで一度だけ数える
function settlePage(pi){
  if(!pageFullyRevealed(pi))return;
  var pg=null;
  SESS.rows.forEach(function(r){if(r.pi===pi){pg=r.pg;if(r.s.pa&&!r.s.ap)applyRow(r)}});
  if(pg&&!SESS.done[pkey(pg)]){
    SESS.done[pkey(pg)]=1;
    if(pg.kind==='rev'||pg.kind==='new'){var dp=dayPages();if(pg.kind==='new')dp.n++;else dp.r++}
  }
}

// ---- 操作 ----
// 行を開く：先に答える語（頁に2語）は、意味を見る前に問いが出る
function openRow(i){
  var r=SESS.rows[i];if(!r||r.s.rev)return;
  if(r.s.probe&&!r.ro&&!r.s.pre&&!SESS.redo){startPre(i);return}
  revealRow(i);
}
function revealRow(i){
  var r=SESS.rows[i];if(!r||r.s.rev)return;
  var s=r.s,now=Date.now();
  s.rev=true;s.t0=now;
  if(r.ro){paintRow(i);paintBar();return}
  s.bad=SESS.skipDt;s.dt=SESS.skipDt?0:Math.min(20000,now-SESS.tick);SESS.skipDt=false;SESS.tick=now;SESS.lock=now+220;
  applyRow(r);settlePage(r.pi);save();
  buzz(5);if(store.cfg.tts)speak(r.w[0]);
  paintRow(i);paintBar();paintHead();
  SESS.lastRev=i;
  var el=document.querySelector('.rw[data-i="'+i+'"]');
  if(el&&el.scrollIntoView)el.scrollIntoView({block:'nearest'});
}
function toggleMiss(i){
  var r=SESS.rows[i];if(!r||!r.s.rev||r.ro)return;
  r.s.miss=!r.s.miss;buzz(r.s.miss?12:5);
  applyRow(r);save();paintRow(i);paintBar();
}
function nextHidden(){
  for(var i=0;i<SESS.rows.length;i++)if(!SESS.rows[i].s.rev)return i;
  return -1;
}
function mainAction(){
  if(SESS.end){openShelf();return}
  if(SESS.qz){if(SESS.qz.pre){if(SESS.qz.items[0].pick>=0)finishPre()}else quizNext();return}
  if(Date.now()<SESS.lock)return;               // 最後の語を開いた直後の二度押しで、✕を付ける前に頁が終わらないように
  var i=nextHidden();
  if(i>=0){openRow(i);return}
  finishPage();
}
function finishPage(){
  if(SESS.redo){advance(1);return}
  var items=store.cfg.chk===false?[]:pickQuiz();
  if(items.length){SESS.qz={items:items,i:0};renderQuiz();return}
  afterQuiz();
}
function afterQuiz(){
  SESS.qz=null;
  var misses=SESS.rows.filter(function(r){return r.s.miss});
  if(misses.length){            // 頁の最後に、✕の語だけをもう一度。記録には使わない（見直し）
    SESS.redo=true;
    SESS.rows=misses.map(function(r){return{pg:r.pg,pi:0,k:r.k,w:r.w,id:r.id,n:r.n,ro:true,s:{rev:false,miss:false,pa:false,probe:0}}});
    SESS.tick=Date.now();renderBook();return;
  }
  advance(1);
}
function advance(d){
  if(Date.now()<NAVLOCK)return;NAVLOCK=Date.now()+180;
  var rt=SESS.route;if(!rt)return;
  if(SESS.redo&&d<0){loadView();return}          // 見直しをやめて、同じ頁へ戻る
  var len=rt.pages.length,n;
  if(SESS.end&&d<0)n=Math.floor((len-1)/SESS.per)*SESS.per;
  else n=SESS.ri+SESS.per*d;
  SESS.redo=false;SESS.qz=null;
  if(n<0)n=0;
  if(n>=len){SESS.ri=len;SESS.end=true;SESS.rows=[];renderBook();return}
  SESS.ri=n;loadView();
}
// 他の面・板・バックグラウンドで過ごした時間を、次の語の「開くまでの時間」に入れない
function resumeClock(){SESS.tick=Date.now();SESS.skipDt=true}
// 詳細で「知っている」にした語を、頁の状態にも反映する（古い状態のまま再採点しない）
function markKnownInSession(id){
  Object.keys(SESS.st).forEach(function(key){
    if(key.split('|')[1]===id){var s=SESS.st[key];s.pa=true;s.rev=true;s.miss=false;s.ap=true;s.at=-1}
  });
}

// 「また出す」にした語は、頁の上でも伏せた状態へ戻す
function unmarkKnownInSession(id){
  Object.keys(SESS.st).forEach(function(key){
    if(key.split('|')[1]===id){var s=SESS.st[key];s.pa=false;s.rev=false;s.miss=false;s.ap=false;s.at=0;s.snap=null;s.sibs=null;s.g=null;s.pre=null;s.probe=0}
  });
}

// ---- 問い：自己判定（✕を付けなかった・開くのが速かった）が本当かを、客観の結果で確かめる ----
// 2 種類ある。いずれも 4 択＋「分からない」。
//   先に答える問い（pre）  頁の2語。意味を見る前に答える。1語は「不確かさが最大の語」、もう1語は「無作為」（較正に使うのは無作為だけ）
//   頁末の確認（out）     この頁に無い語（前に見た語）から2問。見た直後の短期記憶ではなく、保持を測る
function lev(a,b){
  var m=a.length,n=b.length,d=[],i,j;
  for(j=0;j<=n;j++)d[j]=j;
  for(i=1;i<=m;i++){var prev=d[0];d[0]=i;for(j=1;j<=n;j++){var t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=t}}
  return d[n];
}
// 意味が近すぎる語は誤答に使わない（正解が二つに見えるため）。同じ語釈・漢字2字以上の共有は常に不可、
// 漢字1字の共有は、本人が取り違えた語のときだけ許す
function kanjiOf(s){return String(s).replace(/[^\u4e00-\u9fff]+/g,' ')}
function tooClose(a,b,loose){
  var A=String(a).split(/[・／/]/),B=String(b).split(/[・／/]/);
  if(A.some(function(x){return x&&B.indexOf(x)>=0}))return true;
  var x=kanjiOf(a),y=kanjiOf(b),i;
  for(i=0;i<x.length;i++){
    if(x[i]===' ')continue;
    if(!loose&&y.indexOf(x[i])>=0)return true;
    if(loose&&x[i+1]&&x[i+1]!==' '&&y.indexOf(x[i]+x[i+1])>=0)return true;
  }
  return false;
}
// 紛らわしい誤答：本人が取り違えた語 → 綴りの近い語 → 同じ品詞、の順
function makeItem(k,w,id,rand){
  var c=store.cards[id],cf=(c&&c.cf)||[],pos=w[1],ans=backOf(w),list=[];
  DECKS[k].deck.forEach(function(x){
    if(x[0]===w[0])return;
    var o=backOf(x);if(!o||o===ans)return;
    if(tooClose(w[2],x[2],cf.indexOf(x[0])>=0))return;
    var sc=Math.random()*.6;
    if(cf.indexOf(x[0])>=0)sc+=4;
    var d=lev(x[0].toLowerCase(),w[0].toLowerCase());
    if(d<=2)sc+=2.5;else if(x[0][0]===w[0][0])sc+=.6;
    if(x[1]===pos)sc+=1;
    list.push({w:x[0],o:o,sc:sc});
  });
  list.sort(function(a,b){return b.sc-a.sc});
  var opts=[{t:ans,w:w[0]}],used=[ans];
  for(var i=0;i<list.length&&opts.length<4;i++){
    var o=list[i].o,ok=used.every(function(u){return u.slice(0,2)!==o.slice(0,2)&&u.indexOf(o)<0&&o.indexOf(u)<0});
    if(ok){used.push(o);opts.push({t:o,w:list[i].w})}
  }
  if(opts.length<4)return null;
  for(var a=opts.length-1;a>0;a--){var b=Math.floor(Math.random()*(a+1)),u=opts[a];opts[a]=opts[b];opts[b]=u}
  return{k:k,w:w,id:id,opts:opts,ans:opts.findIndex(function(x){return x.w===w[0]}),pick:-1,rand:!!rand};
}
// 頁ごとに「先に答える」2語を決める（頁の種類が復習・ミスのときだけ。新しい語は問えない）
function assignProbes(pg,pi){
  var key='probe:'+pkey(pg);
  if(key in SESS.done)return;
  SESS.done[key]=0;                                       // 決めたことの印（頁の「済」の数には入れない）
  if(pg.kind!=='rev'&&pg.kind!=='miss')return;
  var els=SESS.rows.filter(function(r){var s=r.s,c=store.cards[r.id];return r.pi===pi&&!s.pa&&!s.rev&&c&&(c.s===1||c.s===2)});
  if(!els.length)return;
  var now=Date.now(),best=null,bu=-1;
  els.forEach(function(r){var p=pNow(store.cards[r.id],now),u=p*(1-p);if(u>bu){bu=u;best=r}});
  best.s.probe=1;
  var rest=els.filter(function(r){return r!==best});
  if(rest.length){var rr=rest[Math.floor(Math.random()*rest.length)];rr.s.probe=2;rr.s.rand=true}
}
function startPre(i){
  var r=SESS.rows[i],it=makeItem(r.k,r.w,r.id,r.s.rand);
  if(!it){r.s.probe=0;revealRow(i);return}
  SESS.qz={items:[it],i:0,pre:true,row:i,t0:Date.now()};
  renderQuiz();
}
function finishPre(){
  var q=SESS.qz;if(!q)return;
  SESS.qz=null;SESS.lastRev=q.row;SESS.tick=Date.now();SESS.lock=Date.now()+220;
  renderBook();
  var el=document.querySelector('.rw[data-i="'+q.row+'"]');if(el&&el.scrollIntoView)el.scrollIntoView({block:'nearest'});
}
function pickQuiz(){
  var here={};SESS.rows.forEach(function(r){here[r.id]=1});
  var now=Date.now(),cand=[];
  DKEYS.forEach(function(k){
    poolOf(k).forEach(function(w){
      var id=k+':'+w[0],c=store.cards[id];
      if(!c||c.s===0||c.s===3||here[id]||now-(c.pt||c.t||0)<12*3600000)return;     // さっき触れた語は除く（保持を測る）
      cand.push({k:k,w:w,id:id,p:pNow(c,now)});
    });
  });
  if(!cand.length)return[];
  var best=null,bu=-1;
  cand.forEach(function(x){var u=x.p*(1-x.p);if(u>bu){bu=u;best=x}});
  var out=[makeItem(best.k,best.w,best.id,false)];
  var rest=cand.filter(function(x){return x!==best});
  if(rest.length){var y=rest[Math.floor(Math.random()*rest.length)];out.push(makeItem(y.k,y.w,y.id,true))}
  return out.filter(Boolean).map(function(it){it.out=true;return it});
}
function quizPick(n){
  var q=SESS.qz,it=q&&q.items[q.i];if(!it||it.pick>=0)return;
  it.pick=n;
  var now=Date.now(),dk=(n===4),ok=!dk&&n===it.ans,c;
  var wrongW=(!ok&&!dk)?it.opts[n].w:null;
  if(q.pre){
    var r=SESS.rows[q.row],s=r.s;c=store.cards[r.id];
    s.dt=Math.min(20000,now-q.t0);s.bad=false;s.rev=true;s.t0=now;
    s.miss=!ok;s.pre={ok:dk?null:ok,cf:wrongW};
    if(!dk&&s.rand&&!s.cald&&c){learnCal(c,pNow(c,now),ok);s.cald=true}   // 較正は無作為の語だけ
    applyRow(r);settlePage(r.pi);
  }else{
    c=cardIn(store.cards,it.id);
    var p0=pNow(c,now),hl0=mBase(c).hl;
    if(!dk&&it.rand)learnCal(c,p0,ok);
    if(ok)sm2Apply(c,2,false);else sm2Apply(c,0,false);                 // 当たれば保持の確認、外れれば要復習へ戻す
    c.t=now;mUpdate(c,p0,hl0,dk?0:null,{ok:dk?null:ok},now);
    if(wrongW)noteConfused(c,wrongW);
  }
  store.cal=calOf();store.cal.n++;if(ok)store.cal.ok++;
  save();buzz(ok?6:14);
  if(q.pre&&store.cfg.tts)speak(it.w[0]);
  renderQuiz();
  if(ok&&q.pre)setTimeout(function(){if(SESS.qz===q)finishPre()},650);
  else if(ok)setTimeout(function(){if(SESS.qz===q&&q.items[q.i]===it)quizNext()},700);
}
function quizNext(){
  var q=SESS.qz;if(!q)return;
  if(q.items[q.i].pick<0)return;
  if(q.i+1>=q.items.length){afterQuiz();return}
  q.i++;renderQuiz();
}
function renderQuiz(){
  var q=SESS.qz,host=$('vBook'),it=q.items[q.i],w=it.w,front=frontOf(w);
  host.className='book';
  var tag=q.pre?'先に答える':'頁の確認 '+(q.i+1)+' / '+q.items.length;
  var msg;
  if(it.pick<0)msg=q.pre?'意味を見る前に答える。分からなければ「分からない」でよい':'前に見た語の確認。分からなければ「分からない」でよい';
  else if(it.pick===it.ans)msg='正解';
  else msg=(it.pick===4?'意味：':'違った。意味：')+backOf(w)+(q.pre?'':'（この語は要復習に戻した）');
  var opts=it.opts.map(function(o,n){
    var st=it.pick<0?'':(n===it.ans?'ok':(n===it.pick?'ng':''));
    return '<button data-qz="'+n+'"'+(it.pick>=0?' disabled':'')+(st?' data-r="'+st+'"':'')+'><i>'+(n+1)+'</i><span>'+esc(o.t)+'</span></button>';
  }).join('')+'<button class="qz-dk" data-qz="4"'+(it.pick>=0?' disabled':'')+(it.pick===4?' data-r="dk"':'')+'><i>5</i><span>分からない</span></button>';
  host.innerHTML='<section class="qz"><div class="qz-h"><h2>'+tag+'</h2></div>'
    +'<div class="qz-q"><div class="qz-w">'+esc(front)+'</div><i class="qz-p">'+esc(w[1]||'')+'</i>'+(w[3]&&store.cfg.mode!=='j2e'?'<div class="qz-ph">'+esc(w[3])+'</div>':'')+'</div>'
    +'<div class="qz-o">'+opts+'</div>'
    +'<div class="qz-r" role="status">'+msg+'</div></section>';
  paintHead();paintSpine();paintBar();
}

// ---- 描画 ----
var NAV_ICON={prev:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 3.5L6 10l6.5 6.5"/></svg>',next:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 3.5L14 10l-6.5 6.5"/></svg>'};
function boldIn(s,word){
  // 例文の中の見出し語を太字にする（語形が変わっていても、語頭が一致すれば拾う）
  // 先に綴りのとおりの語を探す（par が party を拾うような取り違えを防ぐ）。be で始まる句は be を除いて探す
  var e=esc(s),w=esc(word.toLowerCase().replace(/^be /,'')).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  try{var ex=new RegExp('(^|[^A-Za-z])('+w+')(?![A-Za-z])','i');if(ex.test(e))return e.replace(ex,'$1<b>$2</b>')}catch(x){}
  // 句は、間に語が挟まっても（prevent A from）活用していても（is putting on）、語ごとに順に拾う
  if(w.indexOf(' ')>0)try{
    var irr={make:'made',break:'broke',run:'ran'},gap='([^A-Za-z]+(?:[A-Za-z\'&#;0-9-]+[^A-Za-z]+){0,4}?)',ps=w.split(' ').filter(function(x){return!/^(a|an|b)$/.test(x)});
    var rx=new RegExp('(^|[^A-Za-z])'+ps.map(function(x){return '((?:'+x+'|'+x.replace(/e$/,'')+'[a-z]?(?:e|s|es|d|ed|ing)'+(irr[x]?'|'+irr[x]:'')+')(?![A-Za-z]))'}).join(gap),'i');
    if(rx.test(e))return e.replace(rx,function(){var g=[].slice.call(arguments,1,1+ps.length*2);return g.map(function(x,i){return i%2?'<b>'+x+'</b>':x}).join('')});
  }catch(x){}
  try{return e.replace(new RegExp('(^|[^A-Za-z])('+w.slice(0,Math.max(3,w.length-2))+'[A-Za-z]*)','i'),function(m,a1,a2){return a1+'<b>'+a2+'</b>'})}catch(x){return e}
}
// 狭い欄の訳語は、語の途中で切れないように折り返す位置を示す（CSS の keep-all と組む。区切りの「・」では自然に折れる）
function brkJa(t){return esc(String(t)
  .replace(/〜(?=.)/g,'〜\u2060')                            // 「〜」だけが行に残らないようにする
  .replace(/([^\s・、（）〜])(?=(?:する|させる|される|させられる)(?:$|[・、（）]))/g,'$1\u0001')
  .replace(/([をにへでがとの])(?=[一-龠々ァ-ヶ])/g,'$1\u0001')
  .replace(/(.)(?=（)/g,'$1\u0001')
  .replace(/）(?=[^・、）（])/g,'）\u0001')
  .replace(/・/g,'\u2060・\u0001')).split('\u0001').join('<wbr>')}   // \u2060：Safari は keep-all だと「・」の直前で折るため、止める
function rowHtml(i,r){
  var w=r.w,front=frontOf(w),back=backOf(w),e2j=store.cfg.mode!=='j2e';
  var phrase=w[3]?'<span class="rw-ph'+(e2j?'':' ans')+'">'+boldIn(w[3],w[0])+'</span>':'';   // 日本語→英語では、例句が答えになるため開くまで伏せる
  var jp=w[4]?'<span class="rw-pj">'+esc(w[4])+'</span>':'';
  var jp2=w[4]?'<span class="rw-pj2">'+esc(w[4])+'</span>':'';
  return '<div class="rw'+(front.length>10&&front.indexOf(' ')>0?' rw-long':'')+'" data-i="'+i+'">'
    +'<span class="rw-n">'+r.n+'</span>'
    +'<div class="rw-f"><button class="rw-w" data-dt="'+i+'" aria-label="'+esc(front)+'の詳細を開く">'+esc(front)+'</button><i class="rw-p">'+esc(w[1]||'')+'</i></div>'
    +'<div class="rw-b"><span class="rw-m">'+brkJa(back)+'</span>'+jp2+'</div>'
    +'<button class="rw-x" data-x="'+i+'" aria-label="分からなかった（✕を付ける）">'+mark(0)+'</button>'
    +phrase+jp+'</div>';
}
function paintRow(i){
  var r=SESS.rows[i],el=document.querySelector('.rw[data-i="'+i+'"]');if(!r||!el)return;
  el.dataset.s=r.s.pa&&!r.ro?'pas':(r.s.rev?'rev':'hid');
  el.dataset.x=r.s.miss?'1':'0';
  el.dataset.pr=(r.s.probe&&!r.ro&&!r.s.rev)?'1':'0';
  var cc=store.cards[r.id];el.dataset.m=(cc&&cc.m)?'1':'0';
  var x=el.querySelector('.rw-x');if(x){x.setAttribute('aria-pressed',r.s.miss?'true':'false');x.disabled=!r.s.rev||!!r.ro}
}
// 次に開く語の目印：赤シートの縁（燠火は「いま動いているもの」）
function paintNext(){
  var old=document.querySelector('.rw.nx');if(old)old.classList.remove('nx');
  var i=nextHidden();if(i<0)return;
  var el=document.querySelector('.rw[data-i="'+i+'"]');if(el)el.classList.add('nx');
}
function paintBar(){
  var m=$('bMain'),p=$('bPrev'),n=$('bNext');if(!m)return;
  var rt=SESS.route;
  if(SESS.end){m.innerHTML='<span class="bm-l">本棚を開く</span>';m.disabled=false;m.classList.remove('done');p.disabled=!(rt&&rt.pages.length);n.disabled=true;return}
  if(SESS.qz){
    var it=SESS.qz.items[SESS.qz.i];
    m.innerHTML='<span class="bm-l">'+(it.pick<0?'選んでください':(SESS.qz.pre?'頁へ戻る':(SESS.qz.i+1>=SESS.qz.items.length?'確認を終える':'次の問い')))+'</span>';
    m.classList.toggle('done',it.pick>=0);m.disabled=it.pick<0;p.disabled=true;n.disabled=true;return;
  }
  m.disabled=false;
  paintNext();
  var act=SESS.rows.filter(function(r){return !r.s.pa}),open=act.filter(function(r){return r.s.rev}).length,miss=SESS.rows.filter(function(r){return r.s.miss&&!r.ro}).length;
  var more=nextHidden()>=0;
  m.classList.toggle('done',!more);
  if(more)m.innerHTML='<span class="bm-l">意味を開く</span><span class="bm-c num">'+open+' / '+act.length+'</span>';
  else if(SESS.redo)m.innerHTML='<span class="bm-l">この頁を終える</span>';
  else m.innerHTML='<span class="bm-l">この頁を終える</span>'+(miss?'<span class="bm-c num">✕ '+miss+'</span>':'');
  p.disabled=SESS.ri<=0&&!SESS.redo;
  n.disabled=SESS.redo;
}
function renderBook(){
  var host=$('vBook');if(!host)return;
  if(SESS.qz){renderQuiz();return}      // 問いの途中で他の面へ行って戻ったときも、問いを出し直す
  host.className='book'+(SESS.per>1&&!SESS.end&&!SESS.qz?' spread':'');
  if(SESS.end){host.innerHTML=endHtml();paintHead();paintSpine();paintBar();return}
  var cols=[];
  for(var pi=0;pi<SESS.per;pi++){
    var idx=[];SESS.rows.forEach(function(r,i){if(r.pi===pi)idx.push(i)});
    if(!idx.length)continue;
    var pg=SESS.rows[idx[0]].pg;
    cols.push('<section class="pg" aria-label="'+pageLabel(pg)+'"><div class="pg-rows">'
      +idx.map(function(i){return rowHtml(i,SESS.rows[i])}).join('')+'</div></section>');
  }
  host.innerHTML=cols.join('');
  SESS.rows.forEach(function(r,i){paintRow(i)});
  paintHead();paintSpine();paintBar();
}
function endHtml(){
  var rt=SESS.route,k=rt?rt.k:store.cfg.deck,emp=!rt||!rt.pages.length,mix=(k==='*');
  var words=0,miss=0,slow=[],pages=Object.keys(SESS.done).filter(function(x){return x.indexOf('probe:')!==0}).length;
  Object.keys(SESS.st).forEach(function(key){
    var s=SESS.st[key];if(!s||!s.ap||s.pa)return;
    words++;if(s.miss)miss++;else if(!s.bad&&s.dt>SLOW_MS)slow.push([key.split('|')[1].split(':').slice(1).join(':'),s.dt]);
  });
  slow.sort(function(a,b){return b[1]-a[1]});
  var rv=rt&&rt.kind==='review';
  var h='<section class="end"><h2>'+(emp?(rv?'復習する語はありません':'今日の頁はありません'):(rv?'復習はここまで':(rt.kind==='missday'?'やり直しはここまで':'今日はここまで')))+'</h2>';
  if(emp&&rt&&rt.kind==='today')h+='<p class="note">要復習の頁も、新しい頁も、今日の分は済みました。続けたい場合は本棚から選べます。</p>';
  if(pages||words){
    h+='<div class="end-s"><div><span class="num">'+pages+'</span><span class="tag">頁</span></div><div><span class="num">'+words+'</span><span class="tag">語</span></div><div><span class="num">'+miss+'</span><span class="tag">✕</span></div></div>';
    if(slow.length)h+='<p class="note">開くのに時間がかかった語：'+slow.slice(0,5).map(function(x){return '<b>'+esc(x[0])+'</b>'}).join('、')+'</p>';
    var cal=store.cal;
    if(cal&&cal.n>=5)h+='<p class="note">確認の問いの正答 '+cal.ok+' / '+cal.n+'（自分の「分かった」がどれだけ当たっているか）</p>';
  }
  if(rv)h+='<p class="note">復習だけ ∧ '+(mix?'全デッキ':esc(DECKS[k].short))+'</p>';
  else if(mix)h+='<p class="note">混合 ∧ 全デッキ</p>';
  else{var ri=roundInfo(k);h+='<p class="note">'+esc(DECKS[k].short)+' ∧ '+ri.round+'周目 ∧ '+ri.done+' / '+ri.total+' 語</p>'}
  // 今日の分を終えても続けたいとき：あと1頁（10語）。復習が残っていれば復習、なければ新しい頁
  if(rt&&rt.kind==='today')h+='<div class="end-more"><button class="b2" data-more="1">まだ続ける（あと1頁・最大10語）</button><p class="note" id="moreNote" hidden></p></div>';
  h+='<div class="end-more"><button class="b2" data-gohome="1">ホームへ戻る</button></div>';
  return h+'</section>';
}
function paintHead(){
  var rt=SESS.route,k=rt?rt.k:store.cfg.deck,t=$('shelfTxt');if(!t)return;
  var mix=(k==='*'),ri=mix?null:roundInfo(k),pg=SESS.rows.length?SESS.rows[0].pg:null,
    pos=rt&&rt.kind==='today'?'今日 '+Math.min(SESS.ri+1,rt.pages.length)+'/'+rt.pages.length:(rt&&rt.kind==='review'?'復習 '+Math.min(SESS.ri+1,rt.pages.length)+'/'+rt.pages.length:(rt&&rt.kind==='missday'?'やり直し '+Math.min(SESS.ri+1,rt.pages.length)+'/'+rt.pages.length:''));
  t.innerHTML='<span class="sh-d">'+(mix?'混合':esc(DECKS[k].short))+'</span><span class="sh-l">'+(pg?pageLabel(pg)+(SESS.redo?' ∧ もう一度':''):'')+'</span><span class="sh-r">'+pos+((pos&&ri)?' ∧ ':'')+(ri?ri.round+'周目':'')+'</span>';
}
// 頁の進み（経路の頁ごとに一目盛り）。今の頁だけ燠火。
// 「本の続き」は数百頁になるため、目盛は SPINE_MAX 本までとし、超える分は数頁を1本にまとめる（画面幅を超えないように・2027-01-01）
var SPINE_MAX=60;
function paintSpine(){
  var sp=$('spine');if(!sp)return;
  var rt=SESS.route,n=rt?rt.pages.length:0,m=Math.min(n,SPINE_MAX),h='';
  for(var i=0;i<m;i++){
    var a=Math.floor(i*n/m),b=Math.floor((i+1)*n/m),   // この1本が受け持つ頁は a 以上 b 未満
      cur=b>SESS.ri&&a<SESS.ri+SESS.per&&!SESS.end;
    h+='<i class="'+(b<=SESS.ri?'d':'u')+(cur?' c':'')+'"></i>';
  }
  sp.innerHTML=h;
}

// ---- 入力 ----
function continueMore(){
  var rt=SESS.route;if(!rt||rt.kind!=='today')return;
  var nx=rt.k==='*'?mixRoute(true):todayRoute(rt.k,true);
  if(!nx.pages.length){var n=$('moreNote');if(n){n.textContent='続けられる語が残っていません（復習も新しい語もありません）。';n.hidden=false}return}
  openRoute(nx,0);
}
document.addEventListener('click',function(e){
  var dtb=e.target.closest&&e.target.closest('.rw-w[data-dt]');
  if(dtb&&$('vBook').contains(dtb)){var dr=SESS.rows[+dtb.dataset.dt];if(dr)openDetail(dr.k,dr.w,+dtb.dataset.dt);return}
  var mo=e.target.closest&&e.target.closest('[data-more]');
  if(mo){continueMore();return}
  var q=e.target.closest&&e.target.closest('[data-qz]');
  if(q){quizPick(+q.dataset.qz);return}
  var x=e.target.closest&&e.target.closest('.rw-x');
  if(x){toggleMiss(+x.dataset.x);return}
  var row=e.target.closest&&e.target.closest('.rw');
  if(row&&$('vBook').contains(row)){
    var i=+row.dataset.i,r=SESS.rows[i];
    if(!r)return;
    if(!r.s.rev)openRow(i);
    else if(!r.ro&&Date.now()-(r.s.t0||0)>350)openDetail(r.k,r.w);   // 開いた直後の二度押しで詳細が出ないように
  }
});
document.addEventListener('keydown',function(e){
  if(document.body.dataset.face!=='book'||!$('sheet').hidden)return;
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  var g=e.target.tagName;
  if(g==='INPUT'||g==='TEXTAREA'||g==='SELECT')return;
  if(SESS.qz&&/^[1-5]$/.test(e.key)){var n=+e.key-1;if(n<=4)quizPick(n);return}
  if((e.code==='Space'||e.key==='Enter')&&g==='BUTTON')return;      // ボタンに焦点があるときは、そのボタンの動作を優先
  if(e.code==='Space'||e.key==='Enter'){e.preventDefault();mainAction()}
  else if(e.key==='ArrowRight')advance(1);
  else if(e.key==='ArrowLeft')advance(-1);
  else if(e.key==='x'||e.key==='X'){if(SESS.lastRev!=null)toggleMiss(SESS.lastRev)}
});
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState!=='visible')return;
  resumeClock();
  // 開いたまま日をまたいだら、頁の途中でなければ今日の頁を作り直す
  if(SESS.day&&SESS.day!==todayStr()&&document.body.dataset.face==='book'&&!SESS.rows.some(function(r){return r.s.rev&&!r.s.pa&&!r.ro}))openRoute(SESS.route&&SESS.route.k==='*'?mixRoute():todayRoute(store.cfg.deck),0);
});
