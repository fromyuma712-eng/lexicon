// ---------- 速読（2026-11-30 作り直し）----------
// 紙：本文と設問が一望でき、根拠に線を引き、知らない語に印を付ける。
// デジタル：読む時間と解く時間を分けて測る（旧版は合算を WPM と呼んでいた）・根拠の箇所に自動で線・
//   本文の語を押すと単語帳の同じ語が開く（★・メモを付ければ、本の面の★の頁に出る）。
// 記録は store.read.attempts（同期の reads）。新しい記録は rms（読む時間）を持ち、wpm は読む時間だけから出す
var R_MAXWPM=600;          // これを超える値は読み飛ばし・押し間違いとして計測に入れない
var RS={p:null,view:'toc',ans:[],order:[],read:null,solve:null,tab:'q',timer:0,last:null};

// 二段組みの境目（faces.css の 900px と同じ）。回転でまたいだら下端の帯を組み直す
var R_WIDE=matchMedia('(min-width:900px)');
R_WIDE.addEventListener('change',function(){if(FACE==='read'&&RS.view==='solve')rBar()});

function rWords(t){return t.trim().split(/\s+/).length}
function rNewKind(id){return attemptsOf(id).filter(function(a){return a.rms&&a.wpm>0})}
function rTick(){
  var el=$('rTimer');if(!el){clearInterval(RS.timer);RS.timer=0;return}
  var w=RS.view==='read'?RS.read:RS.solve;if(w)el.textContent=fmtTime(w.ms());
}
function rRun(){clearInterval(RS.timer);RS.timer=setInterval(rTick,500)}
// 他の面や画面外に居た時間は数えない
function rPause(){if(RS.view==='read'&&RS.read)RS.read.stop();if(RS.view==='solve'&&RS.solve)RS.solve.stop()}
function rResume(){
  if(FACE!=='read'||document.visibilityState==='hidden'||!$('sheet').hidden)return;
  if(RS.view==='read'&&RS.read){RS.read.start();rRun()}
  if(RS.view==='solve'&&RS.solve){RS.solve.start();rRun()}
}
document.addEventListener('visibilitychange',function(){document.visibilityState==='hidden'?rPause():rResume()});
function rStart(id){
  var p=READING_P.filter(function(x){return x.id===id})[0];if(!p)return;
  RS.p=p;RS.view='read';RS.tab='q';RS.read=new Watch().start();RS.solve=null;
  RS.ans=p.qs.map(function(){return -1});RS.order=p.qs.map(function(q){return permOf(q.ch.length)});
  renderRead();toTop();rRun();
}
function rToc(){clearInterval(RS.timer);RS.view='toc';RS.p=null;renderRead();toTop()}
function rToSolve(){RS.read.stop();RS.solve=new Watch().start();RS.view='solve';RS.tab='q';renderRead();toTop()}
function rSubmit(){
  if(RS.ans.indexOf(-1)>=0)return;
  RS.solve.stop();clearInterval(RS.timer);
  var p=RS.p,correct=0;p.qs.forEach(function(q,i){if(RS.ans[i]===q.a)correct++});
  var rms=Math.max(1,RS.read.ms()),qms=RS.solve.ms(),wpm=Math.round(rWords(p.body)/(rms/60000));
  if(wpm>R_MAXWPM)wpm=0;
  var a={ts:Date.now(),elapsedMs:rms+qms,correct:correct,total:p.qs.length,wpm:wpm,rms:rms,qms:qms};
  addAttempt(p.id,a);RS.last=a;RS.view='check';renderRead();toTop();
}
// 解説の中の英語の断片が本文にあれば、そこを根拠として線を引く
function rEvidence(p){
  var body=p.body.replace(/’/g,"'").toLowerCase(),out=[];
  p.qs.forEach(function(q,qi){
    var frags=String(q.ex).replace(/’/g,"'").match(/[A-Za-z0-9][A-Za-z0-9 ,.:$%'\-]*[A-Za-z0-9%]/g)||[];
    frags.forEach(function(f){
      f=f.replace(/^'+|'+$/g,'').toLowerCase();
      if(f.length<8||f.indexOf(' ')<0)return;
      var at=body.indexOf(f);if(at>=0)out.push({s:at,e:at+f.length,q:qi+1});
    });
  });
  out.sort(function(a,b){return a.s-b.s||b.e-a.e});
  var merged=[];
  out.forEach(function(x){if(!merged.length||x.s>=merged[merged.length-1].e)merged.push(x)});
  return merged;
}
function rWordSpans(t){
  return t.split(/([A-Za-z][A-Za-z'’\-]*)/).map(function(x,i){return i%2?'<span class="wd" data-wd="'+esc(x)+'">'+esc(x)+'</span>':esc(x)}).join('');
}
function rMarkedBody(p){
  var h='',pos=0;
  rEvidence(p).forEach(function(m){
    h+=rWordSpans(p.body.slice(pos,m.s))+'<mark>'+rWordSpans(p.body.slice(m.s,m.e))+'<sup>'+m.q+'</sup></mark>';pos=m.e;
  });
  return h+rWordSpans(p.body.slice(pos));
}
// 本文の語 → 単語帳の見出し語（語尾を落とした形も試す）
var WIDX=null;
function rLookup(s){
  if(!WIDX){WIDX={};DKEYS.forEach(function(k){DECKS[k].deck.forEach(function(w){var h=w[0].toLowerCase();if(!WIDX[h])WIDX[h]=[k,w]})})}
  var x=s.toLowerCase().replace(/’/g,"'").replace(/'s$|'$/,''),c=[x];
  if(/ies$|ied$/.test(x))c.push(x.slice(0,-3)+'y');
  if(/es$/.test(x))c.push(x.slice(0,-2));
  if(/s$/.test(x))c.push(x.slice(0,-1));
  if(/ed$/.test(x))c.push(x.slice(0,-2),x.slice(0,-1),x.slice(0,-3));
  if(/ing$/.test(x))c.push(x.slice(0,-3),x.slice(0,-3)+'e',x.slice(0,-4));
  if(/ly$/.test(x))c.push(x.slice(0,-2));
  for(var i=0;i<c.length;i++)if(WIDX[c[i]])return{hit:WIDX[c[i]]};
  return{hit:null,basic:c.some(isKnownBasic)};
}
function rTapWord(s){
  var r=rLookup(s),n=$('rLook');
  if(r.hit){if(n)n.textContent='';openDetail(r.hit[0],r.hit[1]);return}
  if(n)n.textContent=s+'：'+(r.basic?'最基本語のため単語帳には入れていません。':'単語帳に無い語です。');
  speak(s,true);
}
function rQHtml(i,reveal){
  var q=RS.p.qs[i];
  return '<div class="pf-q-h"><span class="pf-n num">'+(i+1)+'</span><span class="tag">'+esc(q.skill||'')+'</span></div>'
    +'<p class="pf-stem en">'+esc(q.q)+'</p>'+pfOpts(q.ch,RS.order[i],RS.ans[i],q.a,reveal,'data-rq="'+i+'"')
    +(reveal?'<div class="pf-ex"><b>'+(RS.ans[i]===q.a?'正解':'不正解')+'</b>'+esc(q.ex)+'</div>':'');
}
// 読む速さの推移（読む時間を分けて測った記録だけ）
function rTrend(att){
  var v=att.map(function(a){return a.wpm}),max=Math.max.apply(null,v);
  return '<div class="rt" role="img" aria-label="読む速さの推移 '+v.join('、')+' WPM">'+v.map(function(x,i){
    return '<span><b class="num">'+x+'</b><i style="height:'+Math.max(4,Math.round(x/max*72))+'px"'+(i===v.length-1?' class="now"':'')+'></i></span>';
  }).join('')+'</div>';
}
function rTocHtml(){
  return pfHead('目次',READING_P.length+' 本')+'<div class="pf-toc">'+READING_P.map(function(p){
    var a=attemptsOf(p.id),last=a.length?a[a.length-1]:null;
    return '<button class="pf-row" data-rid="'+p.id+'"><span class="pf-t">'+esc(p.title)+'</span>'
      +'<span class="pf-s">'+esc(p.genre)+' ∧ '+p.level+'点 ∧ '+rWords(p.body)+'語'+(p.focus?' ∧ '+esc(p.focus):'')+'</span>'
      +'<span class="pf-m num">'+(last?last.correct+'/'+last.total+(last.rms&&last.wpm?' ∧ '+last.wpm+' WPM':'')+' ∧ '+fmtMD(last.ts):'未')+'</span></button>';
  }).join('')+'</div><p class="note">先に本文だけを読み、次に設問を解きます。速さは本文を読んだ時間から出します。</p>';
}
function rBar(){
  if(FACE!=='read')return;
  if(RS.view==='toc'){
    var next=READING_P.filter(function(p){return !attemptsOf(p.id).length})[0]
      ||READING_P.slice().sort(function(a,b){return attemptsOf(a.id).slice(-1)[0].ts-attemptsOf(b.id).slice(-1)[0].ts})[0];
    setPBar({label:'次の一本を読む',count:rWords(next.body)+' 語',fn:function(){rStart(next.id)}});
    return;
  }
  if(RS.view==='read'){setPBar({label:'読み終えた → 設問へ',fn:rToSolve},{label:'やめる',fn:rToc});return}
  if(RS.view==='solve'){
    var left=RS.ans.filter(function(a){return a<0}).length;
    var flip={label:RS.tab==='q'?'本文':'設問',fn:function(){RS.tab=RS.tab==='q'?'text':'q';$('rSplit').dataset.tab=RS.tab;toTop();rBar()}};
    setPBar({label:'答え合わせ',count:left?'残り '+left+' 問':'',disabled:left>0,done:!left,fn:rSubmit},R_WIDE.matches?{label:'やめる',fn:rToc}:flip);
    return;
  }
  setPBar({label:'目次へ',done:true,fn:rToc},{label:'再読',fn:function(){rStart(RS.p.id)}});
}
function renderRead(){
  var v=$('vRead'),h='',p=RS.p;
  v.classList.toggle('wide',RS.view==='solve'||RS.view==='check');
  if(RS.view==='toc')h=rTocHtml();
  else if(RS.view==='read'){
    h='<div class="rbar"><span class="tag">'+esc(p.genre)+' ∧ '+rWords(p.body)+'語</span><b class="num" id="rTimer">'+fmtTime(RS.read.ms())+'</b></div>'
      +'<h2 class="pf-title">'+esc(p.title)+'</h2><div class="passage">'+esc(p.body)+'</div>';
  }else if(RS.view==='solve'){
    h='<div class="rbar"><span class="tag">設問</span><b class="num" id="rTimer">'+fmtTime(RS.solve.ms())+'</b></div>'
      +'<div class="r-split" id="rSplit" data-tab="'+RS.tab+'"><div class="r-text"><h2 class="pf-title">'+esc(p.title)+'</h2><div class="passage">'+esc(p.body)+'</div></div>'
      +'<div class="r-qs">'+p.qs.map(function(q,i){return '<div class="pf-q" id="rq'+i+'">'+rQHtml(i,false)+'</div>'}).join('')+'</div></div>';
  }else{
    var a=RS.last,hist=rNewKind(p.id);
    h=pfHead('丸付け')+'<div class="r-res"><div><span class="tag">読む速さ</span><b class="num">'+(a.wpm||'—')+'</b><span class="note">'+(a.wpm?'WPM ∧ '+fmtTime(a.rms):'計測外（速すぎる）')+'</span></div>'
      +'<div><span class="tag">正答</span><b class="num">'+a.correct+'/'+a.total+'</b></div>'
      +'<div><span class="tag">解く時間</span><b class="num">'+fmtTime(a.qms)+'</b></div></div>'
      +(hist.length>1?rTrend(hist.slice(-10)):'')
      +'<div class="r-split check" id="rSplit"><div class="r-text">'+pfHead('本文')
      +'<p class="note">線は解説が引いている箇所（番号は設問）</p><p class="note" id="rLook" role="status"></p>'
      +'<div class="passage">'+rMarkedBody(p)+'</div></div>'
      +'<div class="r-qs">'+p.qs.map(function(q,i){return '<div class="pf-q">'+rQHtml(i,true)+'</div>'}).join('')+'</div></div>';
  }
  v.innerHTML='<section class="pf">'+h+'</section>';
  rBar();
}
$('vRead').addEventListener('click',function(e){
  var w=e.target.closest('[data-wd]');
  if(w){rTapWord(w.dataset.wd);return}
  var b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.rid)rStart(b.dataset.rid);
  else if(b.dataset.rq!==undefined){var i=+b.dataset.rq;RS.ans[i]=+b.dataset.o;$('rq'+i).innerHTML=rQHtml(i,false);buzz(4);rBar()}
});
