// ---------- 本・頁（シート）・経路 ----------
// 学習の単位は「頁」＝10語の束。頁には 5 種ある：
//   rev  復習の頁   期日の来た語（遅れの大きい順に上限まで選び、本の順に10語ずつ束ねる）
//   new  新しい頁   まだ触れていない語を、本の順に10語ずつ
//   book 本の頁     本の固定の語順（デッキ配列）で10語ずつ。閲覧と「この頁から通す」用
//   miss ミスの頁   ✕を付けた語のうち、まだ定着していないもの
//   star ★の頁     自分で印を付けた語
// 無作為な順序で積まれた既存の記録でも成り立つよう、復習の頁は「頁の中の語」ではなく「語」から組む
// （実測：復習対象218語が本の97頁中84頁に散っていた。頁単位で復習すると1頁1〜3語のために10語を開かせる）。
// 語の記録（store.cards）は従来のまま。頁そのものは保存しない＝同期の対象は増えない。
var PAGE_N=10;
var SLOW_MS=6000;          // これより遅く開いた語は「遅い（△）」
var BOOK_CACHE={};

// ---------- 同じ語の束ね（2026-11-24）----------
// 複数のデッキに同じ見出し語があっても、語義が同じなら「1つの語」として扱う。カード id（デッキ:語）と既存の記録は変えない。
//   ・新規：別デッキで着手済みの語は新規に出さない　・復習：1日に1度だけ　・採点：同じ群の着手済みカードへ復習の状態を写す
// 語義が分かれる語（IT 専門義など）は SENSE_SEP の札で別群にする（data/senses.js。tools/build_senses.py が生成）。
var SCHED_F=['s','iv','ef','due','rep','lap','pk','hl','pt','lj'];     // 写す項目（閲覧回数・メモ・★・開く時間は写さない）
function gkId(id){var i=id.indexOf(':'),t=SENSE_SEP[id];return id.slice(i+1).toLowerCase()+(t?'#'+t:'')}
function gkW(k,w){return gkId(k+':'+w[0])}
function inDeck(id){var i=id.indexOf(':');return !!DECKS[id.slice(0,i)]}
// 着手済み（学習中・復習中）の群。既知（s=3）は束ねない
function startedHeads(){
  var h={},id,c;
  for(id in store.cards){c=store.cards[id];if(!c||!(c.s>0)||!inDeck(id))continue;h[gkId(id)]=1}
  return h;
}
// id と同じ群で、復習の状態を持つ他のカードの id（既知を除く）
function sibsOf(id){
  var g=gkId(id),out=[],x,c;
  for(x in store.cards){if(x===id)continue;c=store.cards[x];if(!c||!(c.s===1||c.s===2)||!inDeck(x))continue;if(gkId(x)===g)out.push(x)}
  return out;
}
function latestOf(ids){var best=null,bt=-1;ids.forEach(function(x){var t=store.cards[x].t||0;if(t>bt){bt=t;best=x}});return best}
function copySched(to,from){SCHED_F.forEach(function(f){if(from[f]!==undefined)to[f]=from[f];else delete to[f]})}
// 既に食い違っている群を、最後に採点したカードの状態にそろえる（冪等）。変えたら true
function reconcileSenses(){
  var g={},id,c,changed=false;
  for(id in store.cards){c=store.cards[id];if(!c||!inDeck(id)||!(c.s===1||c.s===2))continue;(g[gkId(id)]=g[gkId(id)]||[]).push(id)}
  for(var k in g){
    if(g[k].length<2)continue;
    var lead=store.cards[latestOf(g[k])];
    g[k].forEach(function(x){
      var c2=store.cards[x];if(c2===lead)return;
      if(SCHED_F.some(function(f){return c2[f]!==lead[f]})){copySched(c2,lead);c2.t=lead.t;changed=true}
    });
  }
  return changed;
}
function cardOf(k,w){return store.cards[k+':'+w[0]]}
function pvOf(c){return c?(c.pv||(c.rep?1:0)):0}
function isStarted(c){return !!c&&c.s>0}
function isDue(c){return !!c&&c.s>0&&c.s<3&&(c.s===1||c.due<=eod())}
// 採点の対象（新規・学習中・期日が来た語）。それ以外は ✕ だけが記録に効く
function gradable(c){return !c||c.s===0||isDue(c)}
// 薄く表示する語（既知除外・十分に定着）。開く手間を省く
function passive(c){return !!c&&(c.s===3||(c.s===2&&c.iv>=60&&c.due>eod()))}

function lvSig(k){var m=store.cfg.lv[k]||{};return Object.keys(m).sort().map(function(x){return x+(m[x]===false?'0':'1')}).join('')}
// 本に含める語（範囲の絞り込み後）。本の語順＝デッキ配列の順
function poolOf(k){
  var sig=k+'|'+lvSig(k),p=BOOK_CACHE[sig];
  if(!p)p=BOOK_CACHE[sig]=DECKS[k].deck.filter(function(w){return store.cfg.lv[k][String(w[5])]!==false});
  return p;
}
// 頁の語は1つの本（デッキ）とは限らない（混合の頁）。ks[i]＝語 i の所属デッキ。k は代表（本の頁では唯一）
function mkPage(k,kind,words,n,p,ks){return{k:k,kind:kind,n:n,p:p==null?-1:p,words:words,ks:ks||words.map(function(){return k})}}
function kOf(pg,i){return pg.ks[i]}
// 本の頁の配列
function bookOf(k){
  var pool=poolOf(k),pages=[];
  for(var i=0;i<pool.length;i+=PAGE_N)pages.push(mkPage(k,'book',pool.slice(i,i+PAGE_N),pages.length,pages.length));
  return pages;
}
function chunk(k,kind,words){
  var pages=[];
  for(var i=0;i<words.length;i+=PAGE_N)pages.push(mkPage(k,kind,words.slice(i,i+PAGE_N),pages.length));
  return pages;
}
// 本の頁の地図用の状態：未着手／着手の割合／要復習の語数／頁内で最も少ない閲覧回数
function pageInfo(pg){
  var due=0,seen=0,minPv=1e9;
  pg.words.forEach(function(w,i){
    var c=cardOf(kOf(pg,i),w);
    if(isStarted(c))seen++;
    if(isDue(c))due++;
    minPv=Math.min(minPv,pvOf(c));
  });
  return{unseen:seen===0,seen:seen,due:due,visits:minPv===1e9?0:minPv,n:pg.words.length};
}
// 周：全ての語の閲覧回数の最小＋1。済＝今の周で見た語の数
function roundInfo(k){
  var pool=poolOf(k),m=1e9,done=0;
  pool.forEach(function(w){m=Math.min(m,pvOf(cardOf(k,w)))});
  if(m===1e9)m=0;
  pool.forEach(function(w){if(pvOf(cardOf(k,w))>m)done++});
  return{round:m+1,done:done,total:pool.length};
}
// 今日、端末で既にめくった頁数（復習・新規別。日替わりで 0）。端末ごとの数なので同期しない
function dayPages(){
  if(!store.day.pg||store.day.pgd!==todayStr()){store.day.pg={r:0,n:0};store.day.pgd=todayStr()}
  return store.day.pg;
}
function planOf(){
  var npp=store.cfg.npp>=0?store.cfg.npp:Math.max(1,Math.round((store.cfg.npd||30)/PAGE_N));
  return{ppd:store.cfg.ppd>0?store.cfg.ppd:8,npp:npp};
}
// 今日の頁：復習の頁（上限まで）→ 新しい頁（上限まで）。溢れた分は黙って明日へ回る（捨てない）
// more＝「まだ続ける」：今日の上限を越えて、あと1頁（復習が残っていれば復習、なければ新しい頁）だけ出す
function todayRoute(k,more){
  if(reconcileSenses())save();
  var pool=poolOf(k),pl=planOf(),dp=dayPages(),due=[],fresh=[],sh=startedHeads();
  pool.forEach(function(w,i){
    var c=cardOf(k,w);
    if(!c||c.s===0){if(!sh[gkW(k,w)])fresh.push(w)}
    else if(isDue(c))due.push({w:w,i:i,key:c.s===1?0:c.due});
  });
  due.sort(function(a,b){return a.key-b.key||a.i-b.i});
  var rLeft=Math.max(0,pl.ppd-dp.r),nLeft=Math.max(0,pl.npp-dp.n);
  if(more){rLeft=due.length?1:0;nLeft=due.length?0:1}
  var take=due.slice(0,rLeft*PAGE_N).sort(function(a,b){return a.i-b.i}).map(function(x){return x.w});
  var pages=chunk(k,'rev',take).concat(chunk(k,'new',fresh.slice(0,nLeft*PAGE_N)));
  return{kind:'today',k:k,pages:pages,left:{r:Math.ceil(take.length/PAGE_N),n:Math.min(nLeft,Math.ceil(fresh.length/PAGE_N))},backlog:Math.max(0,due.length-take.length),dueAll:due.length};
}

// ---------- 全デッキ混合の今日の頁 ----------
// 分野別のデッキを、出題では混ぜる。復習はデッキを横断して「いま答えられる確率 p」の低い順に、
// 新規はデッキごとの配分（設定。既定は TOEIC 中心）に従い、最大剰余法でデッキを交互に選ぶ。同じデッキは続けて2語まで。
var MIXDEF={t:4,a:2,i:2,e:1,k:1,g:3,p:6};      // 熟語 p：新規30語のうち約10句
function mixWeights(){
  var m=store.cfg.mixw||{};
  return DKEYS.map(function(k){return{k:k,w:m[k]!=null?Math.max(0,+m[k]||0):(MIXDEF[k]!=null?MIXDEF[k]:1)}});
}
function spread(refs){        // 同じデッキが3語続かないよう、順序を貪欲に入れ替える（元の優先順は保つ）
  var out=[],rest=refs.slice();
  while(rest.length){
    var n=out.length,last=n?out[n-1].k:null,last2=n>1?out[n-2].k:null,i=0;
    if(n>1&&last===last2){i=rest.findIndex(function(r){return r.k!==last});if(i<0)i=0}
    out.push(rest.splice(i,1)[0]);
  }
  return out;
}
function chunkRefs(kind,refs){
  var pages=[];
  for(var i=0;i<refs.length;i+=PAGE_N){
    var part=refs.slice(i,i+PAGE_N);
    pages.push(mkPage(part[0].k,kind,part.map(function(r){return r.w}),pages.length,-1,part.map(function(r){return r.k})));
  }
  return pages;
}
function mixRoute(more){
  if(reconcileSenses())save();
  var pl=planOf(),dp=dayPages(),seen={},cand=[],ws=mixWeights(),now=Date.now(),sh=startedHeads();
  // 復習：期日が来た語、または確率が低い語。p の低い順（同じなら不確かな語＝p(1−p) が大きい順）
  DKEYS.forEach(function(k){
    poolOf(k).forEach(function(w){
      var c=cardOf(k,w);if(!isStarted(c)||c.s===3)return;
      var p=pNow(c,now);
      if(more&&c.t&&now-c.t<2*3600e3)return;          // 「まだ続ける」では、たった今見た語を繰り返さない
      if(isDue(c)||p<.6)cand.push({k:k,w:w,p:p,u:p*(1-p)});
    });
  });
  cand.sort(function(a,b){return a.p-b.p||b.u-a.u});
  var rMax=more?PAGE_N:Math.max(0,pl.ppd-dp.r)*PAGE_N,take=[];
  for(var i=0;i<cand.length&&take.length<rMax;i++){
    var lw=gkW(cand[i].k,cand[i].w);if(seen[lw])continue;   // 同じ語が2つのデッキにあっても、1日に1度だけ
    seen[lw]=1;take.push(cand[i]);
  }
  // 新規：未着手の語を、デッキごとに本の順で。配分に従って最大剰余法で選ぶ（「まだ続ける」では復習が無いときだけ1頁）
  var nMax=more?(take.length?0:PAGE_N):Math.max(0,pl.npp-dp.n)*PAGE_N,fresh={},sumW=0;
  ws.forEach(function(x){
    fresh[x.k]=poolOf(x.k).filter(function(w){var c=cardOf(x.k,w);return(!c||c.s===0)&&!seen[gkW(x.k,w)]&&!sh[gkW(x.k,w)]});
    if(fresh[x.k].length)sumW+=x.w;
  });
  var got={},nw=[];
  ws.forEach(function(x){got[x.k]=0});
  while(nw.length<nMax&&sumW>0){
    var best=null,bd=-1e9;
    ws.forEach(function(x){
      if(!x.w||got[x.k]>=fresh[x.k].length)return;
      var d=(nw.length+1)*x.w/sumW-got[x.k];            // 配分に対する不足
      if(d>bd){bd=d;best=x}
    });
    if(!best)break;
    var w=fresh[best.k][got[best.k]++];
    if(seen[gkW(best.k,w)])continue;
    seen[gkW(best.k,w)]=1;nw.push({k:best.k,w:w});
  }
  var pages=chunkRefs('rev',spread(take)).concat(chunkRefs('new',spread(nw)));
  var fl=ws.reduce(function(n,x){return n+(fresh[x.k]?Math.min(fresh[x.k].length,1):0)},0);
  return{kind:'today',k:'*',pages:pages,left:{r:Math.ceil(take.length/PAGE_N),n:Math.ceil(nw.length/PAGE_N)},backlog:Math.max(0,cand.length-take.length),dueAll:cand.length,fresh:fl};
}
// 復習だけ：新しい語は出さず、いま復習が要る語（期日が来た語、または確率が低い語）を、確率の低い順に最後まで。
// 1日の上限は掛けない（本人が自分で選んだ練習なので）。k＝'*'（全デッキ）またはデッキの鍵
function reviewRoute(k){
  if(reconcileSenses())save();
  var now=Date.now(),keys=(k==='*')?DKEYS:[k],cand=[],seen={},take=[];
  keys.forEach(function(kk){
    poolOf(kk).forEach(function(w){
      var c=cardOf(kk,w);if(!isStarted(c)||c.s===3)return;
      var p=pNow(c,now);
      if(isDue(c)||p<.6)cand.push({k:kk,w:w,p:p,u:p*(1-p)});
    });
  });
  cand.sort(function(a,b){return a.p-b.p||b.u-a.u});
  cand.forEach(function(x){var g=gkW(x.k,x.w);if(seen[g])return;seen[g]=1;take.push(x)});   // 同じ語義は1度だけ
  var pages=(k==='*')?chunkRefs('rev',spread(take)):chunk(k,'rev',take.map(function(x){return x.w}));
  return{kind:'review',k:k,pages:pages,count:take.length};
}
// まちがえた語だけ：最後に見たとき ✕ のまま残っている語を、いちばん新しい学習日の分だけ、全デッキから。
// その日の分をやり直して ○ になれば、次はその前の日の分が出る。本人が選ぶ練習なので上限は掛けない
function missDayRoute(){
  if(reconcileSenses())save();
  var by={},seen={},top=0,refs=[];
  DKEYS.forEach(function(k){
    poolOf(k).forEach(function(w){
      var c=cardOf(k,w);if(!c||c.s!==1||!(c.lap>0))return;
      var g=gkW(k,w);if(seen[g])return;seen[g]=1;
      var d=startOfDay(studiedAt(c)||0);(by[d]=by[d]||[]).push({k:k,w:w,p:pNow(c)});
      if(d>top)top=d;
    });
  });
  if(top)refs=by[top].sort(function(a,b){return a.p-b.p});
  return{kind:'missday',k:'*',pages:chunkRefs('miss',spread(refs)),count:refs.length,day:top};
}
// 本の続き／指定頁から：本の順に最後まで。from が無ければ、今の周でまだ見ていない語を含む最初の頁
function bookRoute(k,from){
  var pages=bookOf(k),start=from!=null?from:0;
  if(from==null){
    var m=roundInfo(k).round-1;
    for(var i=0;i<pages.length;i++){
      if(pages[i].words.some(function(w){return pvOf(cardOf(k,w))<=m})){start=i;break}
    }
  }
  return{kind:'book',k:k,pages:pages.slice(start)};
}
// ミス・★の頁：語を10語ずつ束ねる
function dynRoute(kind,k){
  var words=[];
  DECKS[k].deck.forEach(function(w){
    var c=cardOf(k,w);if(!c)return;
    if(kind==='miss'&&c.lap>0&&c.s!==3&&(c.s===1||c.iv<21))words.push(w);
    if(kind==='star'&&c.m)words.push(w);
  });
  if(kind==='miss')words.sort(function(a,b){return (cardOf(k,b).lap||0)-(cardOf(k,a).lap||0)});
  return{kind:kind,k:k,pages:chunk(k,kind,words)};
}
function pageOfWord(k,word){
  var pool=poolOf(k);
  for(var i=0;i<pool.length;i++)if(pool[i][0]===word)return Math.floor(i/PAGE_N);
  return -1;
}
// 頁の呼び名（頭の札に出す）
function pageLabel(pg){
  var n=pg.n+1;
  if(pg.kind==='book')return (pg.p+1)+'頁';
  if(pg.kind==='rev')return '復習 '+n;
  if(pg.kind==='new')return '新しい頁 '+n;
  return (pg.kind==='miss'?'ミス ':'★ ')+n;
}
