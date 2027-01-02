// 保存・デッキ・正規化・共通の小道具（原本 2026-11-22 から切り出し。同期の互換のため保存形式は変えない）
// ---------- error visibility ----------
window.onerror=function(msg,src,line){
  // 共有シートなど、ブラウザ側が差し込むスクリプトの失敗は、行の分からない「Script error.」で届く。アプリの異常ではないので出さない
  if(!line&&/^Script error\.?$/.test(msg))return;
  try{
    var d=document.createElement('div');
    d.className='fault';
    d.textContent='スクリプトエラー: '+msg+'（行'+line+'）';
    document.body.appendChild(d);
  }catch(e){}
};
// ---------- storage (localStorage不可でも動作継続) ----------
var MEMSTORE={};var canStore=true;
try{localStorage.setItem('__t','1');localStorage.removeItem('__t')}catch(e){canStore=false}
function lsGet(k){try{return canStore?localStorage.getItem(k):(MEMSTORE[k]||null)}catch(e){return MEMSTORE[k]||null}}
function lsSet(k,v){try{if(canStore){localStorage.setItem(k,v);return}}catch(e){}MEMSTORE[k]=v}
// ---------- decks ----------
function dedup(arr){var m={};arr.forEach(function(w){m[w[0]]=w});return Object.keys(m).map(function(k){return m[k]})}
// name=正式名 / short=切替の見出し / lm=レベル値→表示名
function mkDeck(name,short,arr,lm){
  return{name:name,short:short,deck:dedup(arr),levels:Object.keys(lm),ln:function(l){return lm[l]||l}};
}
var DECKS={
  t:mkDeck('TOEIC','TOEIC',WORDS_TOEIC,{'600':'600点','730':'730点','860':'860点','990':'990点'}),
  p:mkDeck('熟語・連語','熟語',WORDS_PHRASE,{'1':'句動詞','2':'動詞＋名詞','3':'前置詞','4':'副詞','5':'つなぎ','6':'構文','7':'会話'}),
  a:mkDeck('ACADEMIC','ACAD',WORDS_ACAD,{'1':'基礎','2':'中級','3':'発展'})
};
DECKS.e=mkDeck('英検2級','英検2',WORDS_EIKEN2,{'1':'基礎','2':'中核','3':'難'});
DECKS.k=mkDeck('関関同立','関関同立',WORDS_KKDR,{'1':'標準','2':'発展','3':'最難'});
DECKS.i=mkDeck('IT・開発','IT',WORDS_IT,{'1':'基本','2':'開発','3':'専門'});
if(WORDS_CORE.length)DECKS.g=mkDeck('頻出基礎語','基礎',WORDS_CORE,{'1':'頻出','2':'標準','3':'周辺'});
var DKEYS=Object.keys(DECKS);
var DAY=86400000,KEY='vocabSrsV2';
var store=null;
try{store=JSON.parse(lsGet(KEY))}catch(e){}
function zeroByDeck(){var o={};DKEYS.forEach(function(k){o[k]=0});return o}
function normalizeStore(){
if(!store||!store.cards)store={cards:{},cfg:{deck:'t',npd:30,mode:'e2j',tts:true,muted:false,lv:{}},day:{d:'',n:{}}};
if(!store.cfg)store.cfg={deck:'t',npd:30,mode:'e2j',tts:true,muted:false,lv:{}};
if(!store.cfg.lv)store.cfg.lv={};
if(!store.day)store.day={d:'',n:{}};
if(!store.day.n)store.day.n={};
if(store.cfg.muted===undefined)store.cfg.muted=false;
// デッキ追加時に既存の保存データを壊さないよう、欠けているキーだけを補う
DKEYS.forEach(function(k){if(!store.cfg.lv[k])store.cfg.lv[k]={};if(store.day.n[k]===undefined)store.day.n[k]=0});
// 文法・速読の状態は別枠(store.dayの丸ごと上書きに巻き込まれないよう独立させる)
if(!store.gr)store.gr={cards:{},lv:{},cat:'all',day:{d:'',n:0}};
if(!store.gr.lv)store.gr.lv={};
if(store.gr.cat===undefined)store.gr.cat='all';
if(!store.gr.day)store.gr.day={d:'',n:0};
if(!store.read)store.read={attempts:{}};
if(!store.read.attempts)store.read.attempts={};
// 保存済みの選択デッキが存在しない場合(公開ビルドで高校デッキを選択中だった等)はTOEICへ戻す
if(!DECKS[store.cfg.deck])store.cfg.deck='t';
// 同期のための印：語の最終更新時刻 t・初めて学んだ時刻 f・消した語の墓標 del・設定の更新時刻 setT
if(!store.del)store.del={};
if(!store.gr.del)store.gr.del={};
if(!store.setT)store.setT=0;
if(!store.hist)store.hist={};   // ホーム画面用：学習した日の控え（端末内のみ）
}
normalizeStore();
// 一度きりの移行：同期版より前に今日学んだ語には「初めて学んだ時刻 f」が無く、他の端末で今日の新規数に数えられない。
// 旧カウンタ（その端末で今日学んだ語数）の分だけ、今日学んだと推せる語に f を補い、時刻 t を付けて同期先へ送る
function migrateFirstSeen(){
  if(store.migF)return false;
  store.migF=1;
  var s0=sod(),now=Date.now(),changed=false;
  function fill(map,prefix,quota){
    if(!(quota>0))return;
    var have=0,cand=[[],[],[]],id,c;
    for(id in map){c=map[id];if(id.indexOf(prefix)!==0||!c)continue;
      if(c.f>=s0){have++;continue}
      if(c.f||c.t||!c.rep)continue;
      var last=(c.s===2&&c.due&&c.iv)?c.due-c.iv*DAY:0;          // 最後に採点した時刻（期日−間隔）
      if(c.s===2){if(last>=s0)cand[0].push([id,last])}
      else if(c.s===1)cand[1].push([id,0]);
      else if(c.s===3)cand[2].push([id,0]);
    }
    var left=quota-have;
    cand[0].concat(cand[1],cand[2]).forEach(function(x){
      if(left<=0)return;
      map[x[0]].f=x[1]||now;map[x[0]].t=now;left--;changed=true;
    });
  }
  if(store.day.d===todayStr())DKEYS.forEach(function(k){fill(store.cards,k+':',store.day.n[k])});
  if(store.gr.day.d===todayStr())fill(store.gr.cards,'',store.gr.day.n);
  return changed;
}
var MIGRATED=migrateFirstSeen();
function saveLocal(){lsSet(KEY,JSON.stringify(store))}
function save(){saveLocal();syncDirty()}
function todayStr(){var d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
if(store.day.d!==todayStr()){store.day={d:todayStr(),n:zeroByDeck()};save()}
if(store.gr.day.d!==todayStr()){store.gr.day={d:todayStr(),n:0};save()}
function dk(){return store.cfg.deck}
function D(){return DECKS[dk()]}
function cid(w){return dk()+':'+w[0]}
function newCard(){return{s:0,iv:0,ef:2.5,due:0,rep:0,lap:0}}
function cardIn(map,id){return map[id]||(map[id]=newCard())}
function st(id){return cardIn(store.cards,id)}
function eod(){var d=new Date();d.setHours(23,59,59,999);return d.getTime()}
function sod(){var d=new Date();d.setHours(0,0,0,0);return d.getTime()}
function newToday(map,prefix,legacy){var s0=sod(),n=0;for(var id in map){if(id.indexOf(prefix)===0&&map[id]&&map[id].f>=s0)n++}return Math.max(n,legacy||0)}
function vNew(){return newToday(store.cards,dk()+':',store.day.d===todayStr()?store.day.n[dk()]:0)}
function gNew(){return newToday(store.gr.cards,'',store.gr.day.d===todayStr()?store.gr.day.n:0)}
function lvOn(w){return store.cfg.lv[dk()][String(w[5])]!==false}
function shuffle(a){for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t}}
function $(id){return document.getElementById(id)}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')}
function fmt(n){return String(n).replace(/\B(?=(\d{3})+(?!\d))/g,',')}
var REDUCE=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
// 触覚：押せたことをごく軽く返す（対応端末のみ）
function buzz(ms){try{if(navigator.vibrate)navigator.vibrate(ms)}catch(e){}}
