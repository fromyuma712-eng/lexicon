// ---------- ホーム画面（2026-11-25）----------
// 起動直後は単語の頁ではなく、ここを出す。「前回いつ」「いま何語が頭に残っているか」「今日あと何頁か」を一目で。
// 数字は少なく、責めない。休んだ日数は数えて叱らず、戻ったときの負担（溜まった復習は上限まで）だけを告げる。
var HOME_LBL=['定着','覚えかけ','忘れかけ','未着手'];
function hmHM(t){var d=new Date(t);return d.getHours()+':'+('0'+d.getMinutes()).slice(-2)}
function hmLast(t){
  if(!t)return{main:'まだ学習していません',sub:'はじめの頁から始められます',dd:-1};
  var dd=Math.round((sod()-startOfDay(t))/DAY),m=Math.max(0,Math.round((Date.now()-t)/60000)),d=new Date(t);
  if(dd<=0)return{main:'今日 '+hmHM(t),sub:m<1?'たった今':(m<60?m+'分前':Math.floor(m/60)+'時間前'),dd:0};
  if(dd===1)return{main:'昨日 '+hmHM(t),sub:'1日前',dd:1};
  return{main:(d.getMonth()+1)+'月'+d.getDate()+'日（'+'日月火水木金土'.charAt(d.getDay())+'）',sub:dd+'日前',dd:dd};
}
// ミスのやり直しの日付：今日・昨日・それより前は月日
function hmDay(t){
  var dd=Math.round((sod()-t)/DAY),d=new Date(t);
  return dd<=0?'今日':(dd===1?'昨日':(d.getMonth()+1)+'月'+d.getDate()+'日');
}
function hmBar(tr,cls){
  var lab=HOME_LBL.map(function(n,i){return n+' '+fmt(tr[i])+' 語'}).join('、');
  return '<div class="hm-bar'+(cls?' '+cls:'')+'" role="img" aria-label="'+lab+'">'
    +tr.map(function(n,i){return n?'<i class="t'+i+'" style="flex:'+n+' 1 0"></i>':''}).join('')+'</div>';   // 0 語の段は置かない（隙間だけが残って左端がずれるため）
}
// 開きかけの頁があるか（ホームへ出て戻ってきたとき、続きから再開する）
function hmResumable(){
  return !!(SESS.route&&!SESS.end&&SESS.day===todayStr()&&SESS.rows.some(function(r){return r.s.rev&&!r.ro}));
}
var HM={rt:null,resume:false,empty:false};
// ---- 最初の画面：今日の頁数（主役）・扇に開いた本・始める ----
function hmHero(S,L,rt,resume,empty){
  var RV=reviewRoute('*'),MD1=missDayRoute();
  var dp=dayPages(),done=dp.r+dp.n,left=resume?rt.pages.length:(empty?0:rt.pages.length),total=done+left,segs='';
  if(done>0&&total<=24){for(var i=0;i<total;i++)segs+='<i class="'+(i<done?'d':(i===done?'c':''))+'"></i>'}
  var big=(resume&&SESS.route.kind==='today')?Math.max(0,SESS.route.pages.length-SESS.ri):(empty?0:rt.pages.length);   // 復習だけ・本の途中なら、大きな数字は「今日の頁」の残りのまま
  return '<div class="hm-top"><div class="hm-hd">'
    +(big?'<h1 class="hm-h"><span>'+(done||resume?'あと':'今日は')+'</span><span><b class="hm-big num">'+big+'</b>頁</span></h1>':'<h1 class="hm-h fin"><span>今日の頁は</span><span>済みました</span></h1>')
    +(segs?'<div class="hm-segs" role="img" aria-label="今日の進み '+done+' / '+total+'">'+segs+'</div>':'')
    +'<p class="hm-n">前回 '+L.main+(L.sub?'（'+L.sub+'）':'')+(S.today?' ∧ 今日は '+fmt(S.today)+' 語':'')+(L.dd>=3&&(rt.backlog||rt.dueAll)?'。溜まった復習は今日の上限までを出し、残りは明日以降へ回します':'')+'</p></div>'
    +'<figure class="hm-fig"><div id="hmFan" role="img" aria-label="本を扇に開いた図。1枚が1頁で、長く濃い頁ほど覚えている。朱の栞は今日の語がある頁。同じ内容は下のデッキ別の一覧で読める"></div><figcaption id="hmCap" aria-live="polite"></figcaption></figure>'
    +'<div class="hm-act"><button id="hGo" class="hm-go" data-hm="go"></button><p class="hm-n" id="hNote" hidden></p>'
    +(RV.count||MD1.count?'<div class="hm-rvs">'
      +(MD1.count?'<button class="hm-rv" data-hm="miss"><span>'+hmDay(MD1.day)+'のミス</span><b class="num">'+fmt(MD1.count)+' 語</b></button>':'')
      +(RV.count?'<button class="hm-rv" data-hm="rev"><span>復習だけ</span><b class="num">'+fmt(RV.count)+' 語</b></button>':'')+'</div>':'')
    +'</div></div>';
}
function hmSec(name,body,meta){return '<section class="hm-sec"><h2>'+name+(meta?'<span class="num">'+meta+'</span>':'')+'</h2><div class="c">'+body+'</div></section>'}
// 開いたまま日をまたいで戻ったら、今日の残りと直近14日を描き直す
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState==='visible'&&FACE==='home'&&HM.day&&HM.day!==todayStr())renderHome();
});
function renderHome(){
  var host=$('vHome');if(!host)return;
  var S=homeStats(),N=newlySince(),L=hmLast(S.last),rt=defaultRoute(),resume=hmResumable(),empty=!rt.pages.length&&!resume;
  HM.day=todayStr();HM.rt=rt;HM.resume=resume;HM.empty=empty;
  var G=goalStats(),pc=G.total?Math.round(G.sum[0]/G.total*1000)/10:0,perDay=planOf().npp*PAGE_N,U=untouched();
  host.innerHTML='<div class="hm">'+hmHero(S,L,rt,resume,empty)
    +hmSec('覚えている語',
      '<p class="hm-sum"><b class="num">'+fmt(S.remember)+'</b><span class="num">/ '+fmt(S.total)+' 語</span></p>'+hmBar(S.tier)
      +'<ul class="hm-lg">'+HOME_LBL.map(function(n,i){return '<li><i class="t'+i+'"></i><span>'+n+'</span><b class="num">'+fmt(S.tier[i])+'</b></li>'}).join('')+'</ul>'
      +'<p class="hm-n">いま思い出せる見込みの語（推定）。時間が経つほど下がり、復習で戻る。'+(S.total-S.tier[3]?'学び始めた語は '+fmt(S.total-S.tier[3])+' 語（今日 +'+fmt(N.today)+' ∧ 昨日 +'+fmt(N.yest)+'）。':'')+'</p>')
    +hmSec('デッキ別','<div class="hm-dks">'+S.decks.map(function(d){
      return '<button class="hm-dk" data-dk="'+d.k+'" aria-label="'+esc(DECKS[d.k].name)+'の本棚を開く">'
        +'<span class="hm-dn">'+esc(DECKS[d.k].short)+'</span>'+hmBar(d.tier,'sm')
        +'<span class="hm-dc num">'+fmt(d.started)+' / '+fmt(d.total)+'</span><span class="hm-dv num">'+(d.due?'復習 '+fmt(d.due):'')+'</span></button>';
    }).join('')+'</div>')
    // 目標までの距離（骨格語彙の帯ごと）
    +hmSec('目標まで','<div class="gl">'+GOAL_BANDS.map(function(b){
      var t=G.per[b[0]],n=t[0]+t[1]+t[2]+t[3];
      return '<div class="gl-row"><span class="gl-n">'+b[1]+'</span>'+hmBar(t,'sm')+'<span class="gl-c num">'+fmt(t[0])+' / '+fmt(n)+'</span></div>';
    }).join('')+'</div>'
      +'<p class="hm-n">受験と TOEIC の骨格 '+fmt(G.total)+' 語のうち、定着の見込みは '+fmt(G.sum[0])+' 語（最基本の '+fmt(G.basic)+' 語を含む）。'
      +(U&&perDay?'まだ出していない語は、骨格の外も含めて '+fmt(U)+' 語。新しい語を1日 '+perDay+' 語で、ひと通り触れるまで約 '+fmt(Math.ceil(U/perDay))+' 日。':'')+'</p>','定着 '+pc+'%')
    +hmSec('直近14日','<div class="hm-st" role="img" aria-label="直近14日のうち '+S.studyDays+' 日に学習">'
      +S.strip.map(function(on,i){return '<i class="'+(on?'on':'')+(i===13?' td':'')+'"></i>'}).join('')+'</div>'
      +'<div class="hm-sl"><span>13日前</span><span>今日</span></div>',S.studyDays+' 日')
    +'</div>';
  paintHomeBar(rt,resume,empty);
  mountFan(rt);
}
// 今日の札の主ボタン
function paintHomeBar(rt,resume,empty){
  var b=$('hGo');if(!b)return;
  var l,s;
  if(resume){var kd=SESS.route.kind;l='続きから';s=({review:'復習だけ ∧ ',book:'本の続き ∧ ',miss:'ミスの語 ∧ ',missday:'ミスのやり直し ∧ ',star:'★ 印の語 ∧ '}[kd]||'')+'頁 '+Math.min(SESS.ri+1,SESS.route.pages.length)+' / '+SESS.route.pages.length}
  else if(empty){l='まだ続ける';s='あと1頁'}
  else{
    l='はじめる';
    s=(rt.left.r?'復習 '+rt.left.r+' 頁':'')+(rt.left.r&&rt.left.n?' ∧ ':'')+(rt.left.n?'新 '+rt.left.n+' 頁':'');
  }
  b.innerHTML='<span class="bm-t"><span class="bm-l">'+l+'</span><span class="bm-c num">'+s+'</span></span>'+NAV_ICON.next;
}
function homeGo(){
  if(HM.resume){showFace('book');return}
  var rt=HM.empty?defaultRoute(true):defaultRoute();
  if(!rt.pages.length){var n=$('hNote');if(n){n.textContent='続けられる語が残っていません（復習も新しい語もありません）。';n.hidden=false}return}
  openRoute(rt,0);showFace('book');
}
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('[data-gohome]'))showFace('home')});
$('vHome').addEventListener('pointerover',function(e){if(e.pointerType==='mouse'){var b=e.target.closest('[data-dk]');fanHot(b?b.dataset.dk:'')}});
$('vHome').addEventListener('focusin',function(e){var b=e.target.closest('[data-dk]');fanHot(b&&b.matches(':focus-visible')?b.dataset.dk:'')});
$('vHome').addEventListener('pointerleave',function(){fanHot('')});
$('vHome').addEventListener('click',function(e){
  var f=e.target.closest('[data-fp]');
  if(f){store.cfg.deck=f.dataset.fk;save();openRoute(bookRoute(f.dataset.fk,+f.dataset.fp),0);showFace('book');return}
  if(e.target.closest('[data-hm="go"]')){homeGo();return}
  if(e.target.closest('[data-hm="rev"]')){var rv=reviewRoute('*');if(rv.pages.length){openRoute(rv,0);showFace('book')}return}
  if(e.target.closest('[data-hm="miss"]')){var ms=missDayRoute();if(ms.pages.length){openRoute(ms,0);showFace('book')}return}
  var b=e.target.closest('[data-dk]');
  if(b){store.cfg.deck=b.dataset.dk;save();showFace('book');openShelf(b.dataset.dk);return}
});
