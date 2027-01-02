// ---------- ホーム画面の集計（2026-11-25）----------
// 起動直後に出す画面のための数字。語の記録（store.cards）から導くだけで、新しい保存項目は「学習した日の控え」store.hist だけ。
//   store.hist  { 'Y-M-D': その日に開いた語の数 }（端末内のみ・同期しない）。直近の学習日を数える補助で、
//   無くても card.f（初めて学んだ時刻）・card.pt（最後に確率を更新した時刻）から日が拾える（同期で来た他端末の分も入る）。
//   store.lastAt 直近にこの端末で語を開いた時刻。
var HOME_TIER=[.8,.5];           // 定着 p≥.8／覚えかけ p≥.5／忘れかけ それ未満（着手済み）／未着手
function dayKey(t){var d=new Date(t);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
function startOfDay(t){var d=new Date(t);d.setHours(0,0,0,0);return d.getTime()}
// 語を開いた（採点した）ときに呼ぶ。保存は呼び出し側（applyRow の後の save）に任せる
function noteDay(){
  try{
    var h=store.hist||(store.hist={}),k=todayStr(),ks;
    h[k]=(h[k]||0)+1;store.lastAt=Date.now();
    ks=Object.keys(h);
    if(ks.length>200){ks.sort(function(a,b){return Date.parse(a.replace(/-(\d)(?=-|$)/g,'-0$1'))-Date.parse(b.replace(/-(\d)(?=-|$)/g,'-0$1'))});ks.slice(0,ks.length-120).forEach(function(x){delete h[x]})}
  }catch(e){}
}
// 語の最後に学んだ時刻（確率の更新時刻。無い古い記録は 期日−間隔。メモ・★だけの更新は含めない）
function studiedAt(c){
  if(!c||!(c.s>0))return 0;
  if(c.pk!=null)return c.pt||c.t||0;
  return(c.due&&c.iv)?c.due-c.iv*DAY:(c.t||0);
}
function tierOf(c,now){
  if(!isStarted(c))return 3;
  var p=pNow(c,now);
  return p>=HOME_TIER[0]?0:(p>=HOME_TIER[1]?1:2);
}
function homeStats(){
  var now=Date.now(),s0=sod(),best={},last=store.lastAt||0,todayG={},days={},id,c,t,k,i;
  // 全体：同じ語義の語は1つに束ねて数える（複数デッキの重複を二重に数えない）
  DKEYS.forEach(function(k){
    poolOf(k).forEach(function(w){
      var g=gkW(k,w),c=cardOf(k,w);
      if(!isStarted(c)){if(best[g]===undefined)best[g]=-1}
      else{var p=pNow(c,now);if(!(best[g]>=0)||p>best[g])best[g]=p}
    });
  });
  var tier=[0,0,0,0];
  for(var g in best){var p=best[g];tier[p<0?3:(p>=HOME_TIER[0]?0:(p>=HOME_TIER[1]?1:2))]++}
  var total=tier[0]+tier[1]+tier[2]+tier[3];
  // 学習の日と最後の時刻
  for(id in store.cards){
    c=store.cards[id];if(!c||!inDeck(id))continue;
    if(c.f)days[dayKey(c.f)]=1;
    t=studiedAt(c);
    if(t){days[dayKey(t)]=1;if(t>last)last=t;if(t>=s0)todayG[gkId(id)]=1}
  }
  for(k in (store.hist||{}))days[k]=1;
  var strip=[];
  for(i=13;i>=0;i--)strip.push(!!days[dayKey(now-i*DAY)]);
  // デッキごと
  var decks=DKEYS.map(function(k){
    var pool=poolOf(k),tr=[0,0,0,0],due=0;
    pool.forEach(function(w){var c=cardOf(k,w);tr[tierOf(c,now)]++;if(isDue(c))due++});
    var ri=roundInfo(k);
    return{k:k,total:pool.length,tier:tr,started:pool.length-tr[3],due:due,round:ri.round};
  });
  return{tier:tier,total:total,remember:tier[0]+tier[1],last:last,today:Object.keys(todayG).length,strip:strip,studyDays:strip.filter(Boolean).length,decks:decks};
}
// 新しい語として、これから出る語の数（同じ語義は1語。配分0のデッキは出ないので数えない）
function untouched(){
  var sh=startedHeads(),g={},w0={};
  mixWeights().forEach(function(x){w0[x.k]=x.w});
  (store.cfg.mix===false?[store.cfg.deck]:DKEYS).forEach(function(k){
    if(store.cfg.mix!==false&&!(w0[k]>0))return;
    poolOf(k).forEach(function(w){var h=gkW(k,w);if(!sh[h])g[h]=1});
  });
  return Object.keys(g).length;
}
// 初めて学んだ語の数（今日・昨日。同じ語義は1語）。進みを「昨日から」で読めるようにする
function newlySince(){
  var s0=sod(),y0=startOfDay(s0-DAY/2),a={},b={},id,c,g;
  for(id in store.cards){
    c=store.cards[id];if(!c||!c.f||!(c.s>0)||c.f<y0||!inDeck(id))continue;
    g=gkId(id);if(c.f>=s0)a[g]=1;else b[g]=1;
  }
  return{today:Object.keys(a).length,yest:Object.keys(b).length};
}
// 今日の既定の経路（設定で混合を切ると、選択中のデッキだけ）
function defaultRoute(more){return store.cfg.mix===false?todayRoute(store.cfg.deck,more):mixRoute(more)}

// 扇に開いた本（ホームの図）の元データ。本の頁（10語）ごとに、覚えている見込みの平均・語数・今日の頁の語があるか。記録は読むだけ。
function fanData(rt){
  var now=Date.now(),fl={},pages=[],today=0;
  if(rt&&rt.pages)rt.pages.forEach(function(pg){pg.words.forEach(function(w,i){fl[gkW(kOf(pg,i),w)]=1})});
  DKEYS.forEach(function(k,di){
    var pool=poolOf(k);
    for(var i=0;i<pool.length;i+=PAGE_N){
      var ws=pool.slice(i,i+PAGE_N),sum=0,ok=0,st=0,f=0;
      ws.forEach(function(w){
        var c=cardOf(k,w);
        if(isStarted(c)){var p=pNow(c,now);st++;sum+=p;if(p>=HOME_TIER[1])ok++}
        if(fl[gkW(k,w)])f=1;
      });
      today+=f;pages.push({k:k,d:di,i:i/PAGE_N,n:ws.length,v:sum/ws.length,ok:ok,st:st,f:f});
    }
  });
  return{pages:pages,today:today};
}
