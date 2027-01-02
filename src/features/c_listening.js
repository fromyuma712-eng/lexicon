// ---------- 聴解（2026-11-30 作り直し）----------
// 紙とCD：まず通して聴いて解き、丸付けのあと台本を見ながら聴き直し、聞き取れなかった所に印を付ける。
// デジタル：一文ずつの再生・速さの切り替え・聴いた回数の記録。台本は本の面と同じ赤シートで伏せ、自分で開く。
// 記録は store.read.attempts（同期の reads）。聞き取れなかった文の印は「題の id＋#x」に、そのつど新しい時刻で追記する
// （併合は時刻ごとの和集合なので、最も新しい 1 件がいまの印になる）
var L_RATES=[0.8,1,1.2];
// q＝読み上げる文の並び、at＝その何番目か、on＝いま鳴っている文
var LS={p:null,view:'toc',sents:[],ans:[],order:[],plays:0,watch:null,shown:{},miss:{},q:[],at:0,whole:false,on:-1,playing:false,paused:false,status:''};

function lRate(){return L_RATES.indexOf(store.cfg.lrate)>=0?store.cfg.lrate:1}
function lMarks(id){var l=attemptsOf(id+'#x');return l.length?(l[l.length-1].miss||[]):[]}
function lSaveMarks(){
  var key=LS.p.id+'#x',m=Object.keys(LS.miss).filter(function(i){return LS.miss[i]}).map(Number);
  var l=store.read.attempts[key]||[];
  l.push({ts:Date.now(),miss:m});while(l.length>3)l.shift();
  store.read.attempts[key]=l;save();
}
// 台本は文ごとに分ける（聴き取れなかった所を一文で指せるように。長い一続きは端末が途中で切ることもある）
var L_ABBR=/\b(Mr|Mrs|Ms|Dr|St|No|a\.m|p\.m)\.$/;
function lSentences(p){
  var who=[],out=[];
  p.turns.forEach(function(t){
    if(who.indexOf(t.who)<0)who.push(t.who);
    var w=who.indexOf(t.who)%2,buf='';
    t.text.split(/\s+/).forEach(function(tok){
      buf+=(buf?' ':'')+tok;
      if(/[.!?]["’”]?$/.test(tok)&&!L_ABBR.test(tok)){out.push({name:t.who,who:w,text:buf});buf=''}
    });
    if(buf)out.push({name:t.who,who:w,text:buf});
  });
  return out;
}
function lStop(){voiceCancel();LS.playing=false;LS.paused=false;LS.on=-1}
function lPos(){return(LS.at+1)+'/'+LS.q.length+' 文'}
function lMarkOn(i){
  var prev=$('ls'+LS.on),stage=$('stage').getBoundingClientRect(),follow=false;
  if(prev){var r=prev.getBoundingClientRect();follow=r.bottom>stage.top&&r.top<stage.bottom;prev.classList.remove('on')}
  LS.on=i;
  var el=$('ls'+i);
  if(el){el.classList.add('on');if(follow&&LS.q.length>1)el.scrollIntoView({block:'nearest'})}   // 設問を読み返している間は画面を動かさない
}
// いまの位置から読み上げる。本人が押した再生なので、消音の設定でも鳴らす
function lRun(){
  var base=LS.at,items=LS.q.slice(base).map(function(i){return LS.sents[i]});
  LS.playing=true;LS.paused=false;lMarkOn(LS.q[base]);lStatus('再生中');lBar();
  voicePlay(items,{rate:.95*lRate(),
    line:function(n){LS.at=base+n;lMarkOn(LS.q[LS.at]);lBar()},
    end:function(why){
      LS.playing=false;
      if(why==='stopped'){LS.paused=true;lStatus('一時停止中');lBar();return}
      lMarkOn(-1);LS.paused=false;
      if(why==='end'){if(LS.whole)LS.plays++;lStatus('再生が終わりました。')}
      else lStatus(why==='unsupported'?'このブラウザは音声読み上げに対応していません。':'再生できませんでした。端末の音声設定を確認してください。');
      lBar();
    }});
}
function lSpeak(idx,whole){LS.q=idx;LS.at=0;LS.whole=!!whole;lRun()}
function lPause(){
  if(!LS.playing)return;
  voiceCancel();LS.playing=false;LS.paused=true;lStatus('一時停止中');lBar();
}
function lHalt(){lStop();lPaintLines();lStatus('停止しました。');lBar()}
function lPlayAll(){lSpeak(LS.sents.map(function(t,i){return i}),true)}
function lStatus(t){LS.status=t;var e=$('lStatus');if(e)e.textContent=t}
function lStart(id){
  var p=LISTENING_P.filter(function(x){return x.id===id})[0];if(!p)return;
  lStop();
  var miss={};lMarks(id).forEach(function(i){miss[i]=true});
  LS={p:p,view:'solve',sents:lSentences(p),ans:p.qs.map(function(){return -1}),order:p.qs.map(function(q){return permOf(q.ch.length)}),
    plays:0,watch:new Watch().start(),shown:{},miss:miss,q:[],at:0,whole:false,on:-1,playing:false,paused:false,status:'下の「再生」で通して聴きます。'};
  renderListen();toTop();
}
function lToc(){lStop();LS.view='toc';LS.p=null;renderListen();toTop()}
function lSubmit(){
  if(LS.ans.indexOf(-1)>=0)return;
  lStop();
  var p=LS.p,correct=0;p.qs.forEach(function(q,i){if(LS.ans[i]===q.a)correct++});
  LS.watch.stop();
  addAttempt(p.id,{ts:Date.now(),elapsedMs:LS.watch.ms(),correct:correct,total:p.qs.length,wpm:0,plays:LS.plays,rate:lRate()});
  LS.view='check';LS.correct=correct;renderListen();toTop();
}
function lRateBar(){
  return '<div class="pf-chips" role="group" aria-label="読み上げの速さ">'+L_RATES.map(function(r){
    return '<button class="lv'+(lRate()===r?' on':'')+'" data-lrate="'+r+'" aria-pressed="'+(lRate()===r)+'">×'+r.toFixed(1)+'</button>';
  }).join('')+'</div>';
}
function lQHtml(i,reveal){
  var q=LS.p.qs[i];
  return '<div class="pf-q-h"><span class="pf-n num">'+(i+1)+'</span><span class="tag">'+esc(q.skill||'')+'</span></div>'
    +'<p class="pf-stem en">'+esc(q.q)+'</p>'+pfOpts(q.ch,LS.order[i],LS.ans[i],q.a,reveal,'data-lq="'+i+'"')
    +(reveal?'<div class="pf-ex"><b>'+(LS.ans[i]===q.a?'正解':'不正解')+'</b>'+esc(q.ex)+'</div>':'');
}
// 台本の一文＝本の面の一語と同じ：伏せてあり、押すと開く。✕は聞き取れなかった文
function lLineHtml(i){
  var t=LS.sents[i],open=!!LS.shown[i];
  return '<button class="ls-play" data-lp="'+i+'" aria-label="'+(i+1)+'文目を聴く">'+SPK+'</button>'
    +'<button class="ls-text" data-lo="'+i+'" aria-expanded="'+open+'"><i class="tag">'+esc(t.name)+'</i>'
    +(open?'<span>'+esc(t.text)+'</span>':'<span class="ls-sheet" aria-label="伏せています。押すと開きます"></span>')+'</button>'
    +'<button class="rw-x ls-x" data-lx="'+i+'" aria-pressed="'+(!!LS.miss[i])+'" aria-label="聞き取れなかった（✕）">'+mark(0)+'</button>';
}
function lPaintLines(){
  if(LS.view!=='check')return;
  LS.sents.forEach(function(t,i){
    var el=$('ls'+i);if(!el)return;
    el.innerHTML=lLineHtml(i);el.dataset.x=LS.miss[i]?'1':'0';el.classList.toggle('on',LS.on===i);
  });
}
function lTocHtml(){
  return pfHead('目次',LISTENING_P.length+' 本')+'<div class="pf-toc">'+LISTENING_P.map(function(p){
    var a=attemptsOf(p.id),last=a.length?a[a.length-1]:null,m=lMarks(p.id).length;
    return '<button class="pf-row" data-lid="'+p.id+'"><span class="pf-t">'+esc(p.title)+'</span>'
      +'<span class="pf-s">'+esc(p.focus)+' ∧ '+p.level+'点</span>'
      +'<span class="pf-m num">'+(last?last.correct+'/'+last.total+' ∧ '+fmtMD(last.ts)+(m?' ∧ ✕'+m+'文':''):'未')+'</span></button>';
  }).join('')+'</div><p class="note">音声は端末の英語読み上げです。声は設定で選べます。声と抑揚は端末によって異なり、本番の録音とは違います。台本は答え合わせのあとに出ます。</p>';
}
function lBar(){
  if(FACE!=='listen')return;
  if(LS.view==='toc'){
    var next=LISTENING_P.filter(function(p){return !attemptsOf(p.id).length})[0]
      ||LISTENING_P.slice().sort(function(a,b){return attemptsOf(a.id).slice(-1)[0].ts-attemptsOf(b.id).slice(-1)[0].ts})[0];
    setPBar({label:'次の一本を聴く',count:esc(next.title),fn:function(){lStart(next.id)}});
    return;
  }
  var resume={label:'続きから',count:LS.paused?lPos():'',fn:lRun},toc={label:'目次',fn:lToc};
  var pause={label:'一時停止',count:LS.playing?lPos():'',fn:lPause};
  if(LS.view==='solve'){
    var left=LS.ans.filter(function(a){return a<0}).length;
    if(!left)setPBar({label:'答え合わせ',done:true,fn:lSubmit},LS.playing?{label:'一時停止',fn:lPause}:(LS.paused?{label:'続きから',fn:lRun}:{label:'再生',fn:lPlayAll}));
    else if(LS.playing)setPBar(pause,{label:'最初から',fn:lPlayAll});
    else if(LS.paused)setPBar(resume,toc);
    else setPBar({label:LS.plays?'もう一度聴く':'再生する',count:'残り '+left+' 問',fn:lPlayAll},toc);
    return;
  }
  var marked=Object.keys(LS.miss).filter(function(i){return LS.miss[i]}).map(Number).filter(function(i){return LS.sents[i]});
  var halt={label:'停止',fn:lHalt};
  if(LS.playing)setPBar(pause,halt);
  else if(LS.paused)setPBar(resume,halt);
  else if(marked.length)setPBar({label:'✕の文を聴き直す',count:marked.length+' 文',fn:function(){lSpeak(marked)}},toc);
  else setPBar({label:'通して聴き直す',fn:lPlayAll},toc);
}
function renderListen(){
  var v=$('vListen'),h='';
  if(LS.view==='toc')h=lTocHtml();
  else{
    var p=LS.p,check=LS.view==='check';
    h=pfHead(check?'丸付け':'聴いて解く',p.level+'点')+'<h2 class="pf-title">'+esc(p.title)+'</h2>'
      +lRateBar()+'<p class="note" id="lStatus" role="status">'+esc(LS.status)+'</p>';
    if(check)h+='<div class="pf-score"><span class="num">'+LS.correct+'</span><span class="pf-of num">/ '+p.qs.length+'</span></div>'
      +'<p class="note">通して聴いた回数 '+LS.plays+' 回。</p>';
    h+=p.qs.map(function(q,i){return '<div class="pf-q" id="lq'+i+'">'+lQHtml(i,check)+'</div>'}).join('');
    if(check)h+=pfHead('台本',LS.sents.length+' 文')
      +'<p class="note">まず音だけで聴き、それから開きます。聞き取れなかった文に✕を付けると、そこだけ続けて聴けます。</p>'
      +'<button class="b2" data-lall="1">全文を開く</button>'
      +'<div class="ls">'+LS.sents.map(function(t,i){return '<div class="ls-row" id="ls'+i+'"></div>'}).join('')+'</div>';
  }
  v.innerHTML='<section class="pf">'+h+'</section>';
  lPaintLines();lBar();
}
$('vListen').addEventListener('click',function(e){
  var b=e.target.closest('button');if(!b||b.disabled)return;
  var d=b.dataset;
  if(d.lid)lStart(d.lid);
  else if(d.lrate){
    store.cfg.lrate=+d.lrate;saveLocal();
    [].forEach.call(b.parentNode.children,function(x){var on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
    if(LS.playing)lRun();                                   // 鳴っている文を、新しい速さで読み直す
  }
  else if(d.lq!==undefined){var i=+d.lq;LS.ans[i]=+d.o;$('lq'+i).innerHTML=lQHtml(i,false);buzz(4);lBar()}
  else if(d.lp!==undefined)lSpeak([+d.lp]);
  else if(d.lo!==undefined){LS.shown[+d.lo]=!LS.shown[+d.lo];lPaintLines()}
  else if(d.lx!==undefined){var j=+d.lx;LS.miss[j]=!LS.miss[j];buzz(LS.miss[j]?12:5);lSaveMarks();lPaintLines();lBar()}
  else if(d.lall){LS.sents.forEach(function(t,k){LS.shown[k]=true});lPaintLines()}
});
// 画面を離れたら、位置を覚えて一時停止
document.addEventListener('visibilitychange',function(){if(document.hidden)lPause()});
