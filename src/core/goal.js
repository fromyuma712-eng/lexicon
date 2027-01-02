// ---------- 語帯：目標までの距離（S3）と、難しさの事前情報（S4）。2026-11-30 ----------
// 設計（DESIGN_log_and_vocab.md §2）はサーバー集計を想定したが、語の状態はすべて端末の記録にあるため端末内で数える
// （通信不能でも表示でき、同期で届いた他端末の分も入る）。
var GOAL_BANDS=[['1','頻出 〜1000'],['2','1001〜2000'],['3','2001〜2809'],['4','TOEIC補完'],['5','学術']];
var BANDMAP=null,KNOWNSET=null,HEADCARDS=null;
function bandMap(){
  if(!BANDMAP){BANDMAP={};KNOWNSET={};
    GOAL_BANDS.forEach(function(b){BAND_WORDS[b[0]].split('|').forEach(function(w){BANDMAP[w]=+b[0]})});
    KNOWN_BASIC.split('|').forEach(function(w){KNOWNSET[w]=1});
  }
  return BANDMAP;
}
function isKnownBasic(w){bandMap();return !!KNOWNSET[String(w).toLowerCase()]}
// 見出し語（小文字）→ その語を持つカード id の一覧
function headCards(){
  if(!HEADCARDS){HEADCARDS={};DKEYS.forEach(function(k){DECKS[k].deck.forEach(function(w){var h=w[0].toLowerCase();(HEADCARDS[h]||(HEADCARDS[h]=[])).push(k+':'+w[0])})})}
  return HEADCARDS;
}
// 帯ごとの内訳 [定着, 覚えかけ, 忘れかけ, 未着手]。最基本語は定着に数える。どのデッキにも無い語は母数から除く
function goalStats(now){
  now=now||Date.now();var bm=bandMap(),hc=headCards(),per={},sum=[0,0,0,0],basic=0,out=0,w;
  GOAL_BANDS.forEach(function(b){per[b[0]]=[0,0,0,0]});
  for(w in bm){
    var b=String(bm[w]),t=3;
    if(KNOWNSET[w]){t=0;basic++}
    else{
      var ids=hc[w];if(!ids){out++;continue}
      var best=-1;
      ids.forEach(function(id){var c=store.cards[id];if(isStarted(c)){var p=pNow(c,now);if(p>best)best=p}});
      if(best>=0)t=best>=HOME_TIER[0]?0:(best>=HOME_TIER[1]?1:2);
    }
    per[b][t]++;sum[t]++;
  }
  var total=sum[0]+sum[1]+sum[2]+sum[3];
  return{per:per,sum:sum,total:total,basic:basic,out:out};
}
// S4：初めて見た語の見込みの補正。頻度の高い語ほど事前に知っている・覚えやすいと置く。
// 値は未検証の仮置き（学習記録がたまれば帯ごとの正答率で較正する）。効くのは新しく見た語の初期値だけで、既存の記録は変えない
var PRIOR_ADJ={known:.15,1:.1,2:.05,3:0,4:0,5:-.1};
function priorAdj(word){
  var w=String(word).toLowerCase(),b=bandMap()[w];
  if(KNOWNSET[w])return PRIOR_ADJ.known;
  return b?PRIOR_ADJ[b]:0;
}
