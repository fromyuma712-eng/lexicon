// ---------- 外枠：面の切替・下から出る板（本棚／メニュー／語の詳細） ----------
var FACES=[
  {id:'home',view:'vHome',name:'ホーム',ch:'見渡す'},
  {id:'book',view:'vBook',name:'本',ch:'めくる'},
  {id:'gram',view:'vGram',name:'短文穴埋め',ch:'解く'},
  {id:'listen',view:'vListen',name:'聴解',ch:'聴く'},
  {id:'read',view:'vRead',name:'速読',ch:'測る'},
  {id:'list',view:'vList',name:'一覧',ch:'引く'},
  {id:'set',view:'vSet',name:'設定',ch:'整える'}
];
var FACE='home';
var SHEET={kind:'',onClose:null};

function pushSheetState(){try{history.pushState({sheet:1},'');SHEET.pushed=true}catch(e){}}
function openSheet(kind,html,onClose){
  var s=$('sheet');
  if(s.hidden){SHEET.prev=document.activeElement;if(!SHEET.skipPop)pushSheetState()}   // 戻る処理の途中なら、戻り終えてから積む
  SHEET.kind=kind;SHEET.onClose=onClose||null;
  rPause();gPause();
  $('app').inert=true;
  $('sheetBody').innerHTML=html;
  s.hidden=false;document.body.classList.add('sheet-on');
  $('sheetIn').scrollTop=0;
  var f=$('sheetIn').querySelector('[data-first]');if(f&&f.focus)try{f.focus({preventScroll:true})}catch(e){}
}
function closeSheet(fromPop){
  var s=$('sheet');if(s.hidden)return;
  s.hidden=true;document.body.classList.remove('sheet-on');$('app').inert=false;
  var cb=SHEET.onClose,pv=SHEET.prev;SHEET.kind='';SHEET.onClose=null;SHEET.prev=null;
  if(SHEET.pushed&&fromPop!==true){SHEET.pushed=false;SHEET.skipPop=true;try{history.back()}catch(e){}}
  else SHEET.pushed=false;
  if(cb)cb();
  if(typeof resumeClock==='function')resumeClock();
  rResume();gResume();
  if(pv&&pv.focus&&document.contains(pv))try{pv.focus({preventScroll:true})}catch(e){}
}
// Android の戻るボタンで、板だけを閉じる（頁から出てしまわないように）
window.addEventListener('popstate',function(){
  if(SHEET.skipPop){SHEET.skipPop=false;if(!$('sheet').hidden)pushSheetState();return}
  if(!$('sheet').hidden)closeSheet(true);
});
$('sheet').addEventListener('click',function(e){if(e.target===$('sheet')||e.target.closest('[data-close]'))closeSheet()});
document.addEventListener('keydown',function(e){if(e.key==='Escape')closeSheet()});

function showFace(id){
  closeSheet();
  FACE=id;
  FACES.forEach(function(f){$(f.view).classList.toggle('hide',f.id!==id)});
  document.body.dataset.face=id;
  var f=FACES.filter(function(x){return x.id===id})[0];
  $('faceName').textContent=f.id==='book'?'':f.name;
  $('tabs').classList.toggle('hide',!(id==='home'||id==='list'||id==='set'));
  paintTabs();
  $('findBtn').classList.toggle('hide',!(id==='home'||id==='set'));
  $('shelfBtn').classList.toggle('hide',id!=='book');
  $('spine').classList.toggle('hide',id!=='book');
  $('bar').classList.toggle('hide',id!=='book');
  var practice=(id==='gram'||id==='listen'||id==='read');
  $('pbar').classList.toggle('hide',!practice);
  if(id!=='listen')lStop();
  if(id!=='read')rPause();
  if(id!=='gram')gPause();
  if(id==='home')renderHome();
  if(id==='book'){if(!SESS.route)openRoute(defaultRoute(),0);resumeClock();renderBook()}
  if(id==='list')renderList();
  if(id==='set'){loadSet();renderSyncState()}
  if(id==='gram')renderGram();
  if(id==='listen')renderListen();
  if(id==='read'){renderRead();rResume()}
  if(practice)toTop();
}

// ---- 下タブ（ホーム・設定・一覧にだけ出る。学習面と練習面では上のメニューから移る） ----
function paintTabs(){
  var on=FACE==='home'?'home':(FACE==='set'?'set':'');
  Array.prototype.forEach.call(document.querySelectorAll('#tabs button'),function(b){b.classList.toggle('on',b.dataset.tab===on)});
}
function openPractice(){
  var ids=['gram','listen','read','list'];
  openSheet('menu','<div class="sh-head"><h2 class="sh-t">練習</h2><button class="sh-x" data-close aria-label="閉じる">'+XICON+'</button></div>'
    +'<div class="sh-list">'+FACES.filter(function(f){return ids.indexOf(f.id)>=0}).map(function(f){
      return '<button class="sh-row" data-face="'+f.id+'"><span class="sh-n">'+f.name+'</span><span class="sh-c">'+f.ch+'</span></button>';
    }).join('')+'</div>');
}
$('tabs').addEventListener('click',function(e){
  var b=e.target.closest('button[data-tab]');if(!b)return;
  var k=b.dataset.tab;
  if(k==='home')showFace('home');
  else if(k==='learn'){if(FACE!=='home')showFace('home');homeGo()}
  else if(k==='shelf'){showFace('book');openShelf()}
  else if(k==='drill')openPractice();
  else if(k==='set')showFace('set');
});

// ---- メニュー ----
function openMenu(){
  openSheet('menu','<div class="sh-head"><h2 class="sh-t">移動</h2><button class="sh-x" data-close aria-label="閉じる">'+XICON+'</button></div>'
    +'<div class="sh-list">'+FACES.map(function(f){
      return '<button class="sh-row'+(f.id===FACE?' on':'')+'" data-face="'+f.id+'"><span class="sh-n">'+f.name+'</span><span class="sh-c">'+f.ch+'</span></button>';
    }).join('')+'</div>');
}
var PLAYIC='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6.5 4v12l9-6z"/></svg>';
var XICON='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>';

// ---- 本棚 ----
function shelfDeckBar(k){
  return '<div class="sh-decks">'+DKEYS.map(function(d){return '<button data-deck="'+d+'" class="'+(d===k?'on':'')+'">'+esc(DECKS[d].short)+'</button>'}).join('')+'</div>';
}
function countWords(rt){var n=0;rt.pages.forEach(function(p){n+=p.words.length});return n}
function openShelf(k){
  k=k||(SESS.route&&SESS.route.k!=='*'?SESS.route.k:store.cfg.deck);
  var ri=roundInfo(k),td=todayRoute(k),mx=mixRoute(),bk=bookRoute(k),miss=dynRoute('miss',k),star=dynRoute('star',k),pages=bookOf(k),rv=reviewRoute('*'),rk=reviewRoute(k);
  var first=bk.pages.length?bk.pages[0].p+1:1;
  var h='<div class="sh-head"><h2 class="sh-t">本棚</h2><button class="sh-x" data-close aria-label="閉じる">'+XICON+'</button></div>'
    +shelfDeckBar(k)
    +'<div class="sh-round"><span class="num">'+ri.round+'</span><span class="tag">周目</span><span class="sh-rp num">'+fmt(ri.done)+' / '+fmt(ri.total)+' 語</span></div>'
    +'<div class="sh-list">'
    +'<button class="sh-row" data-route="mix" data-first><span class="sh-n">今日の頁（全デッキ混合）</span><span class="sh-c num">'+(mx.left.r?'復習 '+mx.left.r:'')+(mx.left.r&&mx.left.n?' ∧ ':'')+(mx.left.n?'新 '+mx.left.n:'')+(mx.pages.length?'':'なし')+(mx.backlog?' ∧ 先送り '+mx.backlog+' 語':'')+'</span></button>'
    +'<button class="sh-row" data-route="today"><span class="sh-n">このデッキの今日の頁</span><span class="sh-c num">'+(td.left.r?'復習 '+td.left.r:'')+(td.left.r&&td.left.n?' ∧ ':'')+(td.left.n?'新 '+td.left.n:'')+(td.pages.length?'':'なし')+(td.backlog?' ∧ 先送り '+td.backlog+' 語':'')+'</span></button>'
    +'<button class="sh-row" data-route="review"'+(rv.count?'':' disabled')+'><span class="sh-n">復習だけ（全デッキ）</span><span class="sh-c num">'+rv.count+' 語</span></button>'
    +'<button class="sh-row" data-route="reviewk"'+(rk.count?'':' disabled')+'><span class="sh-n">復習だけ（このデッキ）</span><span class="sh-c num">'+rk.count+' 語</span></button>'
    +'<button class="sh-row" data-route="book"><span class="sh-n">本の続き</span><span class="sh-c num">'+first+'頁から</span></button>'
    +'<button class="sh-row" data-route="miss"'+(miss.pages.length?'':' disabled')+'><span class="sh-n">ミスの語</span><span class="sh-c num">'+countWords(miss)+' 語</span></button>'
    +'<button class="sh-row" data-route="star"'+(star.pages.length?'':' disabled')+'><span class="sh-n">★ 印の語</span><span class="sh-c num">'+countWords(star)+' 語</span></button>'
    +'</div>'
    +'<h3 class="sh-cap">頁を選んで開く</h3>'
    +'<div class="pmap">'+pages.map(function(pg,i){
      var f=pageInfo(pg),c=f.unseen?'u':(f.visits>ri.round-1?'d':'s');
      return '<button class="pm '+c+(f.due?' q':'')+'" data-page="'+i+'" aria-label="'+(i+1)+'頁"><span class="num">'+(i+1)+'</span></button>';
    }).join('')+'</div>'
    +'<p class="sh-leg"><span><i class="pm"></i>未着手</span><span><i class="pm s"></i>着手済み</span><span><i class="pm d"></i>この周で全語を見た</span><span><i class="pm q"></i>要復習の語がある</span></p>';
  openSheet('shelf',h);
  $('sheetBody').dataset.k=k;
}
$('sheetBody').addEventListener('click',function(e){
  var t=e.target,b;
  // body にも data-face が付くため、必ず button に限る（付けないと板の中の全てのタップが面の切替に化ける）
  if((b=t.closest('button[data-face]'))){showFace(b.dataset.face);return}
  if((b=t.closest('[data-deck]'))){var k=b.dataset.deck;store.cfg.deck=k;save();openShelf(k);return}
  if((b=t.closest('[data-route]'))){
    if(b.disabled)return;
    var k2=$('sheetBody').dataset.k,r=b.dataset.route,rt;
    store.cfg.deck=k2;
    if(r==='mix')rt=mixRoute();else if(r==='review')rt=reviewRoute('*');else if(r==='reviewk')rt=reviewRoute(k2);else if(r==='today')rt=todayRoute(k2);else if(r==='book')rt=bookRoute(k2);else rt=dynRoute(r,k2);
    closeSheet();openRoute(rt,0);return;
  }
  if((b=t.closest('[data-page]'))){
    var k3=$('sheetBody').dataset.k;store.cfg.deck=k3;
    closeSheet();openRoute(bookRoute(k3,+b.dataset.page),0);return;
  }
  if((b=t.closest('[data-act]')))detailAct(b.dataset.act);
});

// ---- 語の詳細（印・メモ・既知にする） ----
var DET=null;
// ri：学習面の行の番号。まだ開いていない語は、意味を覆ったままにする（先に意味が見えて、測りが狂わないように）
function openDetail(k,w,ri){
  DET={k:k,w:w,id:k+':'+w[0],ri:(ri==null?-1:ri)};
  var cover=(ri!=null&&ri>=0&&SESS.rows[ri]&&!SESS.rows[ri].s.rev&&!SESS.rows[ri].ro);
  var ja=cover&&store.cfg.mode==='j2e';                 // 日本語→英語で未開：見せるのは意味だけ。英語・音声・例句は答えなので伏せる
  var kn=knownIds(DET.id).length>0;
  var c=store.cards[DET.id]||{},pg=pageOfWord(k,w[0]);
  var h='<div class="sh-head"><span class="sh-t sub">'+esc(DECKS[k].short)+' ∧ '+esc(DECKS[k].ln(w[5]))+(pg>=0?' ∧ '+(pg+1)+'頁':'')+'</span><button class="sh-x" data-close aria-label="閉じる">'+XICON+'</button></div>'
    +'<div class="dt">'+(ja?'<div class="dt-m">'+esc(w[2])+' <span class="tag">'+esc(w[1]||'')+'</span></div><button class="dt-m dt-cov" data-act="open" aria-label="英語を開く"></button>'
    :'<div class="dt-w">'+esc(w[0])+' <i>'+esc(w[1]||'')+'</i></div>'
    +'<div class="dt-pl"><button class="b3" data-act="speak">'+PLAYIC+'単語を再生</button>'+(w[3]?'<button class="b3" data-act="speakp">'+PLAYIC+'例文を再生</button>':'')+'</div>'
    +(cover?'<button class="dt-m dt-cov" data-act="open" aria-label="意味を開く"></button>':'<div class="dt-m">'+esc(w[2])+'</div>')
    +(w[3]?'<div class="dt-p"><div>'+(typeof boldIn==='function'?boldIn(w[3],w[0]):esc(w[3]))+'</div>'+(cover?'':'<span>'+esc(w[4]||'')+'</span>')+'</div>':''))
    +'<div class="dt-s num">閲覧 '+pvOf(c)+' ∧ ✕ '+(c.lap||0)+(c.r?' ∧ 平均 '+(c.r/1000).toFixed(1)+' 秒':'')+'</div>'
    +'<div class="dt-a"><button class="b2" data-act="star" aria-pressed="'+(c.m?'true':'false')+'">'+(c.m?'★ 印を外す':'☆ 印を付ける')+'</button>'
    +(kn?'<button class="b2" data-act="unknown">もう一度出す（いまは「知っている」）</button></div>':(cover||c.s>0||sibsOf(DET.id).length?'':'<button class="b2" data-act="enroll">復習に入れる</button>')+'<button class="b2" data-act="known">知っている（もう出さない）</button></div>')
    +'<label class="dt-n"><span class="tag">メモ</span><textarea id="dtMemo" rows="3" placeholder="語源・混同した語・覚え方など" maxlength="300">'+esc(c.n||'')+'</textarea></label></div>';
  openSheet('detail',h,saveMemo);
}
function saveMemo(){
  if(!DET)return;var m=$('dtMemo');if(!m)return;
  var v=m.value.trim().slice(0,300),c=store.cards[DET.id];
  if((c&&c.n||'')===v)return;
  c=cardIn(store.cards,DET.id);c.n=v;c.t=Date.now();save();
}
function detailAct(a){
  if(!DET)return;
  if(a==='open'){var ri=DET.ri;closeSheet();if(ri>=0)openRow(ri);return}
  if(a==='speak')speak(DET.w[0],true);
  else if(a==='speakp')speak(DET.w[3]||DET.w[0],true);
  else if(a==='star'){var c=cardIn(store.cards,DET.id);c.m=c.m?0:1;c.t=Date.now();save();var b=document.querySelector('[data-act="star"]');b.textContent=c.m?'★ 印を外す':'☆ 印を付ける';b.setAttribute('aria-pressed',c.m?'true':'false')}
  else if(a==='known'){                                   // 同じ語義で学習中の他デッキのカードも、まとめて「知っている」にする
    closeSheet();                                         // 先に閉じて、書きかけのメモを保存してから控えを取る
    var t=Date.now(),ids=[DET.id].concat(sibsOf(DET.id)),back=undoPoint(ids),nm=DET.w[0];
    ids.forEach(function(id){var x=cardIn(store.cards,id);sm2Apply(x,3,x.s===0);x.t=t;if(!x.f)x.f=t;markKnownInSession(id)});
    save();refreshFace();
    toast(nm+' は、もう出しません',back);
  }
  else if(a==='enroll'){                                  // 引いた語を、次の復習から出す（まだ学んでいない語だけ）
    closeSheet();
    var t3=Date.now(),b3=undoPoint([DET.id]),y=cardIn(store.cards,DET.id);
    y.s=1;y.iv=0;y.due=t3;y.t=t3;y.f=t3;mFirst(y,0,t3,priorAdj(DET.w[0]));
    save();refreshFace();
    toast(DET.w[0]+' を、次の復習に入れました',b3);
  }
  else if(a==='unknown'){                                 // 取り消し：復習待ちへ戻す（閲覧回数・メモ・推定値は残る）
    var t2=Date.now();
    knownIds(DET.id).forEach(function(id){var x=store.cards[id];x.s=1;x.iv=0;x.due=t2;x.t=t2;unmarkKnownInSession(id)});
    save();closeSheet();refreshFace();
  }
}
// 元に戻すための控え。語の記録と、頁の上の状態を、押す前の形へ戻す関数を返す。
// 控えた後に別の操作や同期で変わった語は、新しい記録を残すため戻さない
function undoPoint(ids){
  var old={},ss={};
  ids.forEach(function(id){old[id]=store.cards[id]?clone(store.cards[id]):null});
  Object.keys(SESS.st).forEach(function(key){if(ids.indexOf(key.split('|')[1])>=0)ss[key]=clone(SESS.st[key])});
  var mark=null;setTimeout(function(){mark={};ids.forEach(function(id){mark[id]=store.cards[id]?store.cards[id].t:0})},0);
  return function(){
    var now=Date.now();
    ids.forEach(function(id){
      var c=store.cards[id];if(!c||!mark||c.t!==mark[id])return;
      var o=old[id]||newCard();                           // 記録の無かった語は「未着手」に戻す（消すと、同期先の新しい記録が戻ってくる）
      o.t=now;store.cards[id]=o;
      Object.keys(ss).forEach(function(key){
        if(key.split('|')[1]!==id||!SESS.st[key])return;
        var s=SESS.st[key],z=ss[key];Object.keys(s).forEach(function(f){delete s[f]});Object.keys(z).forEach(function(f){s[f]=z[f]});
        if(s.ap)s.at=now;
      });
    });
    save();refreshFace();
  };
}
// ---- 知らせの帯（部品集 ui-kit の toast を、この単語帳の意匠と旧い書き方に合わせたもの） ----
var TOAST={id:0};
function toast(text,undo,stay){
  var w=$('toast');clearTimeout(TOAST.id);
  w.innerHTML='<span>'+esc(text)+'</span>'+(undo?'<button data-t="undo">元に戻す</button>':'')+(undo&&!stay?'':'<button data-t="x">閉じる</button>');
  w.hidden=false;TOAST.undo=undo||null;
  if(!stay)TOAST.id=setTimeout(hideToast,undo?8000:4000);
}
function hideToast(){clearTimeout(TOAST.id);$('toast').hidden=true;TOAST.undo=null}
$('toast').addEventListener('click',function(e){
  var b=e.target.closest('button');if(!b)return;
  var f=TOAST.undo;hideToast();if(b.dataset.t==='undo'&&f)f();
});
function refreshFace(){if(FACE==='book')renderBook();else if(FACE==='list')renderList()}
// 同じ語義で「知っている」にしてあるカードの id
function knownIds(id){
  var g=gkId(id);
  return (headCards()[id.slice(id.indexOf(':')+1).toLowerCase()]||[]).filter(function(x){var c=store.cards[x];return c&&c.s===3&&gkId(x)===g});
}

// ---- 消音（自動の発音を止める。聴解の再生中なら一時停止） ----
function renderMuteBtn(){
  var b=$('muteBtn');
  b.classList.toggle('off',store.cfg.muted);
  b.setAttribute('aria-pressed',store.cfg.muted?'true':'false');
  b.setAttribute('aria-label','消音');
}
function toggleMute(){
  store.cfg.muted=!store.cfg.muted;
  if(store.cfg.muted){if(LS.playing)lPause();else voiceCancel()}
  save();renderMuteBtn();
}
