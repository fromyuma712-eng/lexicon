// ---------- 知識の推定（2026-11-22。設計は DESIGN.md「知識の推定」） ----------
// 語ごとに「いま答えられる確率 p」を持つ。p = pk × 2^(−経過日数 / hl)（hl＝半減期・日）。
// 観測が来るたびにベイズ更新する。観測には 2 種類ある：
//   客観  先に答える問い（意味を見る前の 4 択）・頁末の確認の問い。当たりやすさ（推測）と、うっかり誤りを見込む
//   主観  ✕・開くまでの時間（J0＝✕／分からない、J1＝遅い、J2＝速い）。本人の甘さを較正表 store.cal.j から学ぶ
// 客観と主観を別々に持つので、（真に覚えている／分かったつもり／実は知っている／真に覚えていない）が分かれる。
// 記録の追加項目（同期はカード丸ごと新しい方を採るので一緒に流れる）：pk,hl,pt（確率・半減期・その時刻）、lj（直近の主観 0/1/2）、
//   qn,qk（客観の問いの回数・正答）、cf（取り違えた語、最大3件）。無い記録は SM-2 の状態から既定値を作る。
var MD={kOK:.95,uOK:.30,kNG:.05,uNG:.70};   // L(正|知)=.95・L(正|不知)=.30（4択に消去法を見込む）
var P_FLOOR=.08,HALF_MIN=.5,HALF_MAX=365,PK_LO=.01,PK_HI=.995;

function calOf(){
  var c=store.cal;if(!c)c=store.cal={n:0,ok:0};
  if(!c.j)c.j={k:[1,3,6],u:[6,3,1]};        // 事前：知っている語は速く開く、知らない語は✕か遅い（ディリクレの重み。合計10）
  if(!c.m)c.m={n:0,ll:0,llb:0};              // 予測の対数損失（モデル／定数 .55 との比較）
  return c;
}
function mBase(c){
  if(c.pk!=null)return{pk:c.pk,hl:c.hl||Math.max(1,c.iv||1),pt:c.pt||c.t||Date.now()};
  var iv=c.iv||0;
  return{pk:c.rep>0?.8:.5,hl:Math.max(c.s===1?2:1,iv),pt:(c.due&&iv)?c.due-iv*DAY:(c.t||Date.now())};
}
// いま答えられる確率
function pNow(c,now){
  if(!c||c.s===0)return 0;
  if(c.s===3)return .97;
  var m=mBase(c),d=Math.max(0,((now||Date.now())-m.pt)/DAY);
  return Math.max(P_FLOOR,m.pk*Math.pow(2,-d/m.hl));     // 忘却は 0 まで落ちない（再認の残り）
}
function bayes(p,lk,lu){var a=p*lk,b=(1-p)*lu;return a/((a+b)||1e-9)}
function clamp(x,a,b){return Math.min(b,Math.max(a,x))}
function mSet(c,p,hl,now){c.pk=clamp(p,PK_LO,PK_HI);c.hl=clamp(hl,HALF_MIN,HALF_MAX);c.pt=now||Date.now()}
function lkJ(J){var t=calOf().j,K=t.k,U=t.u;return[K[J]/(K[0]+K[1]+K[2]),U[J]/(U[0]+U[1]+U[2])]}

// 本人の「開くまでの時間」の中央値（遅いかどうかの基準）。60秒だけ使い回す
var MED={t:0,v:4000};
function medOpen(){
  var n=Date.now();if(n-MED.t<60000)return MED.v;
  var a=[];for(var id in store.cards){var r=store.cards[id].r;if(r>0)a.push(r)}
  if(a.length>=20){a.sort(function(x,y){return x-y});MED.v=a[a.length>>1]}
  MED.t=n;return MED.v;
}
// 主観の段階。✕＝0、遅い＝1、速い＝2。計測が当てにならないとき（中断・30秒超）は null（更新に使わない）
function jOf(miss,dt,bad){
  if(miss)return 0;
  if(bad||dt>=30000||dt<=0)return null;
  return dt>1.5*medOpen()?1:2;
}

// 一度の開示（行を開いた／確かめた）での更新。p0・hl0 は、この開示で SM-2 を動かす前の値
//   pre = {ok:true|false|null}  先に答える問いの結果（null＝「分からない」を選んだ＝客観の情報なし）
function mUpdate(c,p0,hl0,J,pre,now){
  var p=p0,hl=hl0;
  if(pre&&pre.ok!=null){
    if(pre.ok){p=bayes(p,MD.kOK,MD.uOK);hl*=1.4}else{p=bayes(p,MD.kNG,MD.uNG);hl=Math.max(HALF_MIN,hl*.4)}
    c.qn=(c.qn||0)+1;if(pre.ok)c.qk=(c.qk||0)+1;
  }
  // 正誤の分かった問いでは、主観は重ねて数えない（✕は誤答から自動で付くため二重になる）
  if(J!=null&&!(pre&&pre.ok!=null)){var l=lkJ(J);p=bayes(p,l[0],l[1]);hl*=(J===0?.5:(J===1?1.1:1.3))}
  if(J!=null)c.lj=J;
  mSet(c,p,hl,now);
}
// 初めて見た語の初期値（まだ何も知らない状態から、見た直後の見込み）
// adj＝難しさの事前情報（core/goal.js の priorAdj）
function mFirst(c,J,now,adj){mSet(c,(J===0?.45:.6)+(adj||0),J===0?1:3,now);if(J!=null)c.lj=J}

// 取り違えた語の記録（紛らわしい選択肢づくりに使う。最大3件）
function noteConfused(c,w){
  if(!w)return;var a=c.cf||(c.cf=[]);
  var i=a.indexOf(w);if(i>=0)a.splice(i,1);
  a.unshift(w);if(a.length>3)a.length=3;
}

// ---- 較正：先に答える問いのうち「無作為に選んだ語」だけで学ぶ ----
// 直前の主観 lj と、いまの客観の結果 q（知っている事後確率）を対にして表へ足す。選び方に偏りがあると表が歪むので、無作為の枠に限る
function learnCal(c,p0,ok){
  var cal=calOf(),pp=p0*MD.kOK+(1-p0)*MD.uOK;                   // 正答の予測確率
  cal.m.n++;cal.m.ll+=-Math.log(clamp(ok?pp:1-pp,1e-3,1));cal.m.llb+=-Math.log(ok?.55:.45);
  if(c.lj==null)return;
  var q=ok?bayes(p0,MD.kOK,MD.uOK):bayes(p0,MD.kNG,MD.uNG);
  cal.j.k[c.lj]+=q;cal.j.u[c.lj]+=1-q;
}

// ---- 見立て（画面には数でなく「要確認」程度の印だけ出す。ここは設定面の集計用） ----
function quadOf(c,now){
  if(!c||c.s===0)return null;
  var p=pNow(c,now),J=c.lj;
  if(J==null)return null;
  if(J>=1)return p>=.5?'true':'false';          // 主観で自信あり：真に覚えている／分かったつもり
  return p>=.5?'hidden':'unknown';              // 主観で自信なし：実は知っている／真に覚えていない
}
function knowReport(){
  var q={true:0,false:0,hidden:0,unknown:0,none:0},now=Date.now(),cal=calOf();
  for(var id in store.cards){var c=store.cards[id];if(!c||c.s===0)continue;var x=quadOf(c,now);q[x||'none']++}
  var k=cal.j.k,u=cal.j.u,K=k[0]+k[1]+k[2],U=u[0]+u[1]+u[2];
  return{q:q,over:(u[1]+u[2])/U,under:k[0]/K,n:cal.m.n,ll:cal.m.n?cal.m.ll/cal.m.n:0,llb:cal.m.n?cal.m.llb/cal.m.n:0};
}
