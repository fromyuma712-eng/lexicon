// ---------- Part 5（短文穴埋め）2026-11-30 作り直し ----------
// 紙の側：分野の目次、数問ずつの一区切り、✕と△の印、本番形式は解答用紙（番号の升）を見渡して自由に行き来する。
// デジタルの側：選択肢の順を毎回入れ替える（位置で覚えない）・1問ごとの時間・分野別の成績・忘れた頃に戻す・単語帳へ引く。
// 記録：問題ごとは store.gr.cards（同期の gcards。SM-2）、本番形式の結果は store.read.attempts['p5exam']（同期の reads。追記のみ）。
// 内部の面の id は 'gram' のまま（同期の形式と面の切替を変えない）。
var G_SET=5;               // 演習の一組の問数
var G_SEC=20000;           // 本番形式の 1 問の目安（対策上の通例。公式の規定ではない）
var G_EXAM_ID='p5exam';
// 本番形式の分野の内訳（公開されている分析からの推定。公式の配分は公表されていない）
var G_MIX={30:{'語彙':10,'品詞':8,'前置詞・接続詞':5,'動詞の形':4,'代名詞・関係詞':2,'比較・その他':1},
           10:{'語彙':3,'品詞':3,'前置詞・接続詞':2,'動詞の形':1,'代名詞・関係詞':1}};
var GR={set:null,exam:null};

function gLvs(){var s={};GRAMMAR_Q.forEach(function(q){s[q[6]]=1});return Object.keys(s).map(Number).sort(function(a,b){return a-b})}
function gLvOn(l){return store.gr.lv[String(l)]!==false}
function gPool(cat){return GRAMMAR_Q.filter(function(q){return gLvOn(q[6])&&(!cat||q[5]===cat)})}
function gCats(){var s={};GRAMMAR_Q.forEach(function(q){s[q[5]]=1});return Object.keys(s)}
// u 未着手／q 解き直し（学習中か期日が来た）／d 定着／s 着手済み
function gState(q){
  var c=store.gr.cards[q[0]];
  if(!c||c.s===0)return'u';
  if(c.s===3)return'd';
  if(isDue(c))return'q';
  return c.iv>=21?'d':'s';
}
function gMissed(q){var c=store.gr.cards[q[0]];return !!c&&c.lap>0&&c.s!==3&&(c.s===1||c.iv<21)}
function gSeen(q){var c=store.gr.cards[q[0]];return(c&&c.t)||0}
// 端末が違っても同じになる並び（原稿の隣どうしが似た問いになるのを崩す）
function gHash(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
// 未着手の並び：分野の割合を保ったまま交ぜる
function gFresh(pool){
  var by={};
  pool.forEach(function(q){(by[q[5]]||(by[q[5]]=[])).push(q)});
  var key={};
  Object.keys(by).forEach(function(cat){
    var all=by[cat].slice().sort(function(a,b){return gHash(a[0])-gHash(b[0])});
    all.forEach(function(q,i){key[q[0]]=(i+.5)/all.length});
  });
  return pool.filter(function(q){return gState(q)==='u'}).sort(function(a,b){return key[a[0]]-key[b[0]]||gHash(a[0])-gHash(b[0])});
}
// 今日の一組：解き直し（古い順）→ 未着手。どちらも無ければ、最も長く解いていない問い
function gPlan(pool){
  var due=pool.filter(function(q){return gState(q)==='q'});
  due.sort(function(a,b){return gSeen(a)-gSeen(b)});
  var list=due.concat(gFresh(pool)).slice(0,G_SET);
  if(list.length)return{list:list,due:Math.min(due.length,G_SET),fresh:list.length-Math.min(due.length,G_SET),extra:false};
  list=pool.slice().sort(function(a,b){return gSeen(a)-gSeen(b)}).slice(0,G_SET);
  return{list:list,due:0,fresh:0,extra:true};
}

// ---- 記録（演習と本番で共通。書き込み式・冪等：△を付け外すたびに、控えへ戻して採点し直す） ----
function gApply(it){
  if(it.pick<0)return;
  var id=it.q[0],map=store.gr.cards,c0=map[id],now=Date.now(),first=!it.ap;
  if(it.ap){
    if(c0&&c0.t===it.at){if(it.snap)map[id]=clone(it.snap);else delete map[id]}
    else it.snap=c0?clone(c0):null;
  }else{it.snap=c0?clone(c0):null;it.g=gradable(c0)}
  var c=cardIn(map,id),wasNew=(c.s===0),ok=it.pick===it.q[3];
  var g=!ok?0:(it.unsure?1:2);
  if(wasNew)c.f=now;
  if(it.g||!ok)sm2Apply(c,g,wasNew);else c.rep++;
  c.t=now;c.r=it.ms;it.at=now;it.ap=true;
  if(first&&typeof noteDay==='function')noteDay();
}
function gItem(q){return{q:q,order:permOf(q[2].length),pick:-1,unsure:false,ms:0,ap:false,snap:null,at:0,g:true}}
function gStem(q){return esc(q[1]).replace('___','<span class="blank" role="img" aria-label="空欄"></span>')}
// 解説：着眼点 → 和訳 → 単語帳にある語は引けるようにする
function gExHtml(it,label){
  var q=it.q,words='';
  if(q[5]==='語彙'||q[5]==='品詞'){
    var seen={},b=[];
    it.order.forEach(function(o){
      var s=q[2][o];if(/\s/.test(s))return;
      var r=rLookup(s);
      if(!r.hit||seen[r.hit[1][0]])return;
      seen[r.hit[1][0]]=1;
      b.push('<button class="pf-w" data-gw="'+esc(s)+'">'+esc(r.hit[1][0])+'</button>');
    });
    if(b.length)words='<div class="pf-words"><span class="tag">単語帳で引く</span>'+b.join('')+'</div>';
  }
  return '<div class="pf-ex" role="status"><b>'+label+'</b>'+esc(q[4])+(q[7]?'<span class="pf-ja">'+esc(q[7])+'</span>':'')+'</div>'+words;
}

// ---- 演習（5 問ずつ） ----
function gStart(list,title,opt){
  if(!list.length)return;
  gPause();GR.exam=null;
  GR.set={title:title,cat:opt&&opt.cat,redo:!!(opt&&opt.redo),last:Date.now(),items:list.map(gItem)};
  renderGram();toTop();
}
function gStartToday(cat){var p=gPlan(gPool(cat));gStart(p.list,cat||'今日の組',{cat:cat})}
function gAnswer(i,o){
  var it=GR.set.items[i];if(!it||it.pick>=0)return;
  var now=Date.now();
  it.pick=o;it.ms=Math.min(120000,now-GR.set.last);GR.set.last=now;
  if(!GR.set.redo){gApply(it);save()}
  buzz(o===it.q[3]?6:14);gPaintItem(i);gPaintFoot();gBar();
}
function gUnsure(i){
  var it=GR.set.items[i];if(!it)return;
  it.unsure=!it.unsure;buzz(5);
  if(!GR.set.redo&&it.pick>=0){gApply(it);save()}
  gPaintItem(i);gPaintFoot();
}
function gLeft(){return GR.set.items.filter(function(x){return x.pick<0}).length}
function gItemHtml(i){
  var it=GR.set.items[i],q=it.q,done=it.pick>=0,ok=it.pick===q[3];
  // 分野名は解くまで伏せる（本番は混ざって出るため、分野が手掛かりになる）
  return '<div class="pf-q-h"><span class="pf-n num">'+(i+1)+'</span><span class="tag">'+(done?esc(q[5])+' ∧ ':'')+q[6]+'</span>'
    +'<button class="pf-flag" data-gu="'+i+'" aria-pressed="'+it.unsure+'" aria-label="自信がない印">△ 自信なし</button></div>'
    +'<p class="pf-stem">'+gStem(q)+'</p>'
    +pfOpts(q[2],it.order,it.pick,q[3],done,'data-gq="'+i+'"')
    +(done?gExHtml(it,ok?'正解':'不正解'):'');
}
function gPaintItem(i){var el=$('gq'+i);if(el){el.innerHTML=gItemHtml(i);el.dataset.x=(GR.set.items[i].pick>=0&&GR.set.items[i].pick!==GR.set.items[i].q[3])?'1':'0'}}
function gPaintFoot(){
  var f=$('gFoot');if(!f)return;
  var s=GR.set;
  if(gLeft()){f.innerHTML='';return}
  var right=s.items.filter(function(x){return x.pick===x.q[3]}).length;
  var uns=s.items.filter(function(x){return x.unsure}).length;
  f.innerHTML=pfHead('丸付け')+'<div class="pf-score"><span class="num">'+right+'</span><span class="pf-of num">/ '+s.items.length+'</span></div>'
    +'<p class="note">'+(s.redo?'見直しは記録に数えません。':('✕ '+(s.items.length-right)+' 問'+(uns?' ∧ △ '+uns+' 問':'')+'。印の付いた問いは、早めにもう一度出ます。'))+'</p>';
}

// ---- 本番形式（解答中は正誤を出さない。時間を測り、最後にまとめて丸付け） ----
function gExamPick(n){
  var mix=G_MIX[n],list=[];
  Object.keys(mix).forEach(function(cat){
    // 水準の絞り込みは使わない（本番は混ざって出る）。解いていない問い → 古い問いの順
    var a=GRAMMAR_Q.filter(function(q){return q[5]===cat});
    shuffle(a);a.sort(function(x,y){return gSeen(x)-gSeen(y)});
    list=list.concat(a.slice(0,mix[cat]));
  });
  shuffle(list);
  return list;
}
function gExamStart(n){
  GR.set=null;
  GR.exam={items:gExamPick(n).map(gItem),at:0,done:false,all:false,total:new Watch(),q:null,tick:0};
  GR.exam.items.forEach(function(it){it.w=new Watch()});
  renderGram();toTop();
}
function gExamRunning(){return !!(GR.exam&&!GR.exam.done&&FACE==='gram'&&$('sheet').hidden&&document.visibilityState!=='hidden')}
function gResume(){
  if(!gExamRunning())return;
  var e=GR.exam;
  e.total.start();e.items[e.at].w.start();
  if(!e.tick)e.tick=setInterval(gClock,500);
  gClock();
}
function gPause(){
  var e=GR&&GR.exam;if(!e)return;
  e.total.stop();e.items.forEach(function(it){it.w.stop()});
  if(e.tick){clearInterval(e.tick);e.tick=0}
}
function gClock(){
  var el=$('gClk');if(!el||!GR.exam)return;
  var ms=GR.exam.total.ms(),lim=GR.exam.items.length*G_SEC;
  el.textContent=fmtTime(ms);
  el.classList.toggle('over',ms>lim);
}
function gGo(i){
  var e=GR.exam;if(!e||e.done||i<0||i>=e.items.length)return;
  e.items[e.at].w.stop();e.at=i;
  renderGram();toTop();
}
function gExamAnswer(o){
  var e=GR.exam,it=e.items[e.at];
  it.pick=o;buzz(5);gPaintExamQ();gBar();   // 丸付けまで何度でも選び直せる
}
function gBlank(){return GR.exam.items.filter(function(x){return x.pick<0}).length}
function gExamFinish(){
  var e=GR.exam;if(!e||e.done)return;
  gPause();e.done=true;
  var by={},right=0;
  e.items.forEach(function(it){
    var cat=it.q[5],ok=it.pick===it.q[3],b=by[cat]||(by[cat]=[0,0,0]);   // [正答, 出題, ミリ秒]
    it.ms=it.w.ms();b[1]++;b[2]+=it.ms;if(ok){b[0]++;right++}
    gApply(it);
  });
  e.right=right;e.by=by;e.ms=e.total.ms();
  addAttempt(G_EXAM_ID,{ts:Date.now(),n:e.items.length,right:right,ms:e.ms,blank:gBlank(),by:by});
  buzz(10);renderGram();toTop();
}
function gGrid(){
  var e=GR.exam;
  return '<div class="gx-grid" role="group" aria-label="解答用紙">'+e.items.map(function(it,i){
    var c=(it.pick>=0?'a':'')+(it.unsure?' f':'')+(i===e.at?' now':'');
    return '<button class="'+c+' num" data-gn="'+i+'" aria-label="'+(i+1)+'問'+(it.pick>=0?'、解答済み':'、未解答')+(it.unsure?'、後で見直す':'')+'"'+(i===e.at?' aria-current="true"':'')+'>'+(i+1)+'</button>';
  }).join('')+'</div>';
}
function gExamQHtml(){
  var e=GR.exam,it=e.items[e.at];
  return '<div class="pf-q-h"><span class="pf-n num">'+(e.at+1)+'</span>'
    +'<button class="pf-flag" data-gf="1" aria-pressed="'+it.unsure+'">△ 後で見直す</button></div>'
    +'<p class="pf-stem">'+gStem(it.q)+'</p>'
    +pfOpts(it.q[2],it.order,it.pick,it.q[3],false,'data-gx="1"');
}
function gPaintExamQ(){
  var q=$('gxQ'),g=$('gxG');
  if(q)q.innerHTML=gExamQHtml();
  if(g)g.innerHTML=gGrid();
}
function gExamHtml(){
  var e=GR.exam,n=e.items.length;
  return pfHead('本番形式',(e.at+1)+' / '+n)
    +'<div class="rbar"><span class="note">経過 ∧ 目安 '+fmtTime(n*G_SEC)+'</span><b class="num" id="gClk">'+fmtTime(e.total.ms())+'</b></div>'
    +'<div class="pf-q" id="gxQ">'+gExamQHtml()+'</div><div id="gxG">'+gGrid()+'</div>'
    +'<p class="note">塗り＝解答済み ∧ 下線＝後で見直す</p>'
    +'<div class="gx-acts">'+(gBlank()&&e.at===n-1?'<button class="b2" data-gend="1">未解答を残して丸付け</button>':'')
    +'<button class="b2" data-gquit="1">やめる（記録しない）</button></div>';
}
function gSecs(ms,n){return n?(ms/n/1000).toFixed(0)+' 秒':'—'}
function gByTable(by){
  return '<div class="gx-tbl">'+gCats().filter(function(c){return by[c]}).map(function(c){
    var b=by[c];
    return '<div class="gx-row"><span class="gx-c">'+esc(c)+'</span><span class="gx-bar"><i style="width:'+Math.round(b[0]/b[1]*100)+'%"></i></span>'
      +'<span class="num">'+b[0]+' / '+b[1]+'</span><span class="num gx-s">'+gSecs(b[2],b[1])+'</span></div>';
  }).join('')+'</div>';
}
function gResultHtml(){
  var e=GR.exam,n=e.items.length,lim=n*G_SEC;
  var show=e.items.map(function(it,i){return{it:it,i:i}}).filter(function(x){return e.all||x.it.pick!==x.it.q[3]||x.it.unsure});
  return pfHead('丸付け','本番形式 '+n+' 問')
    +'<div class="pf-score"><span class="num">'+e.right+'</span><span class="pf-of num">/ '+n+'</span></div>'
    +'<p class="note">所要 '+fmtTime(e.ms)+'（目安 '+fmtTime(lim)+'）∧ 1問平均 '+gSecs(e.ms,n)+(gBlank()?' ∧ 未解答 '+gBlank()+' 問':'')+'</p>'
    +pfHead('分野別','正答 ∧ 平均時間')+gByTable(e.by)
    +'<p class="note">点数への換算は行いません（本番の換算式は公開されていないため）。</p>'
    +pfHead(e.all?'全問':'✕と△の問い',show.length+' 問')
    +(show.length?show.map(function(x){
      var it=x.it,ok=it.pick===it.q[3];
      return '<div class="pf-q" data-x="'+(ok?0:1)+'"><div class="pf-q-h"><span class="pf-n num">'+(x.i+1)+'</span><span class="tag">'+esc(it.q[5])+' ∧ '+it.q[6]+'</span><span class="gx-t num">'+(it.ms/1000).toFixed(0)+' 秒</span></div>'
        +'<p class="pf-stem">'+gStem(it.q)+'</p>'+pfOpts(it.q[2],it.order,it.pick,it.q[3],true,'')
        +gExHtml(it,ok?'正解（△）':(it.pick<0?'未解答':'不正解'))+'</div>';
    }).join(''):'<p class="note">✕も△もありません。</p>')
    +(show.length<n?'<div class="gx-acts"><button class="b2" data-gall="1">全問の解説を表示</button></div>':'');
}

// ---- 下端の帯 ----
function gBar(){
  var s=GR.set,e=GR.exam;
  var toc={label:'目次',fn:function(){gPause();GR.set=null;GR.exam=null;renderGram();toTop()}};
  if(e&&!e.done){
    var n=e.items.length,blank=gBlank(),prev={label:'前の問い',disabled:e.at===0,fn:function(){gGo(GR.exam.at-1)}};
    if(!blank)setPBar({label:'丸付けする',count:n+' 問 解答済み',done:true,fn:gExamFinish},prev);
    else if(e.at<n-1)setPBar({label:'次の問い',count:'未解答 '+blank,fn:function(){gGo(GR.exam.at+1)}},prev);
    else{
      var first=0;while(e.items[first].pick>=0)first++;
      if(first===e.at)setPBar({label:'この問いが未解答',disabled:true},prev);
      else setPBar({label:'未解答の問いへ',count:blank+' 問',fn:function(){gGo(first)}},prev);
    }
    return;
  }
  if(e){
    var wr=e.items.filter(function(x){return x.pick!==x.q[3]}).map(function(x){return x.q});
    if(wr.length)setPBar({label:'✕の問いを解き直す',count:wr.length+' 問',done:true,fn:function(){gStart(wr,'本番形式の✕',{redo:true})}},toc);
    else setPBar({label:'目次へ',done:true,fn:toc.fn});
    return;
  }
  if(!s){
    var pool=gPool(),p=gPlan(pool);
    setPBar({label:p.extra?'復習を5問':'今日の5問をはじめる',count:p.extra?'':((p.due?'解き直し '+p.due:'')+(p.due&&p.fresh?' ∧ ':'')+(p.fresh?'新 '+p.fresh:'')),
      disabled:!pool.length,fn:function(){gStartToday()}});
    return;
  }
  var left=gLeft();
  if(left){setPBar({label:'残り '+left+' 問',disabled:true},toc);return}
  var wrong=s.items.filter(function(x){return x.pick!==x.q[3]}).map(function(x){return x.q});
  if(wrong.length&&!s.redo)setPBar({label:'✕の問いをもう一度',count:wrong.length+' 問',done:true,fn:function(){gStart(wrong,s.title,{cat:s.cat,redo:true})}},toc);
  else setPBar({label:'次の5問',done:true,fn:function(){gStartToday(s.cat)}},toc);
}

// ---- 目次 ----
function gExamRow(n){
  var last=attemptsOf(G_EXAM_ID).filter(function(a){return a.n===n}).slice(-1)[0];
  return '<button class="pf-row" data-gexam="'+n+'"><span class="pf-t">'+(n===30?'本番形式 30問':'短縮版 10問')+'</span>'
    +'<span class="pf-s">目安 '+fmtTime(n*G_SEC)+' ∧ 解答中は正誤を出しません</span>'
    +'<span class="pf-m num">'+(last?'前回 '+last.right+' / '+last.n+'<br>'+fmtTime(last.ms):'未受験')+'</span></button>';
}
function gHistHtml(){
  var l=attemptsOf(G_EXAM_ID);
  if(!l.length)return'';
  var by={},recent=l.slice(-3);
  recent.forEach(function(a){for(var c in a.by){var b=by[c]||(by[c]=[0,0,0]);for(var i=0;i<3;i++)b[i]+=a.by[c][i]}});
  return pfHead('分野別の成績','直近 '+recent.length+' 回')+gByTable(by)
    +'<p class="note">'+l.slice(-5).reverse().map(function(a){return fmtMD(a.ts)+' '+a.right+'/'+a.n+'（'+fmtTime(a.ms)+'）'}).join(' ∧ ')+'</p>';
}
function gTocHtml(){
  var pool=gPool(),n={u:0,q:0,s:0,d:0};
  pool.forEach(function(q){n[gState(q)]++});
  var miss=pool.filter(gMissed).length;
  return pfHead('本番形式','Part 5 は 30問')
    +'<div class="pf-toc">'+gExamRow(30)+gExamRow(10)+'</div>'
    +gHistHtml()
    +pfHead('分野の演習',pool.length+' 問')
    +'<p class="note">解き直し '+n.q+' ∧ 未着手 '+n.u+' ∧ 着手済み '+n.s+' ∧ 定着 '+n.d+'</p>'
    +'<div class="pf-toc">'+gCats().map(function(cat){
      var qs=gPool(cat);
      return '<button class="pf-row cat" data-gcat="'+esc(cat)+'"'+(qs.length?'':' disabled')+'><span class="pf-t">'+esc(cat)+'</span>'
        +'<span class="pf-cells sm">'+qs.map(function(q){return '<i class="'+gState(q)+(gMissed(q)?' x':'')+'"></i>'}).join('')+'</span></button>';
    }).join('')
    +'<button class="pf-row cat" data-gmiss="1"'+(miss?'':' disabled')+'><span class="pf-t">まちがい帳</span><span class="pf-m num">'+miss+' 問</span></button></div>'
    +'<p class="note sh-leg">枠＝未着手 ∧ 薄＝着手済み ∧ ■＝定着 ∧ 斜線＝解き直し ∧ 下線＝間違えたことがある</p>'
    +'<div class="tag sh-cap">演習に出す水準</div><div class="pf-chips">'+gLvs().map(function(l){
      return '<button class="lv'+(gLvOn(l)?' on':'')+'" data-glv="'+l+'" aria-pressed="'+gLvOn(l)+'">'+l+'点</button>';
    }).join('')+'</div>'
    +'<p class="note">問題はすべて自作です。水準は作成時の目安で、得点との対応は検証していません。本番形式の分野の内訳は公開された分析からの推定です。</p>';
}
function renderGram(){
  var v=$('vGram'),e=GR.exam;
  if(e)v.innerHTML='<section class="pf">'+(e.done?gResultHtml():gExamHtml())+'</section>';
  else if(!GR.set)v.innerHTML='<section class="pf">'+gTocHtml()+'</section>';
  else{
    var s=GR.set;
    v.innerHTML='<section class="pf">'+pfHead(esc(s.title)+(s.redo?' ∧ もう一度':''),s.items.length+' 問')
      +s.items.map(function(it,i){return '<div class="pf-q" id="gq'+i+'"></div>'}).join('')+'<div id="gFoot"></div></section>';
    s.items.forEach(function(it,i){gPaintItem(i)});gPaintFoot();
  }
  if(FACE==='gram'){gBar();gResume()}
}
$('vGram').addEventListener('click',function(ev){
  var b=ev.target.closest('button');if(!b||b.disabled)return;
  var d=b.dataset;
  if(d.gq!==undefined)gAnswer(+d.gq,+d.o);
  else if(d.gx!==undefined)gExamAnswer(+d.o);
  else if(d.gu!==undefined)gUnsure(+d.gu);
  else if(d.gf!==undefined){var it=GR.exam.items[GR.exam.at];it.unsure=!it.unsure;buzz(5);gPaintExamQ()}
  else if(d.gn!==undefined)gGo(+d.gn);
  else if(d.gend!==undefined)gExamFinish();
  else if(d.gquit!==undefined){gPause();GR.exam=null;renderGram();toTop()}
  else if(d.gall!==undefined){GR.exam.all=true;renderGram()}
  else if(d.gw!==undefined){var r=rLookup(d.gw);if(r.hit)openDetail(r.hit[0],r.hit[1])}
  else if(d.gexam!==undefined)gExamStart(+d.gexam);
  else if(d.gcat!==undefined)gStartToday(d.gcat);
  else if(d.gmiss)gStart(gPool().filter(gMissed).slice(0,G_SET),'まちがい帳');
  else if(d.glv){store.gr.lv[d.glv]=!gLvOn(d.glv);store.setT=Date.now();save();renderGram()}
});
document.addEventListener('visibilitychange',function(){document.visibilityState==='hidden'?gPause():gResume()});
