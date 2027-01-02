// ---------- 練習面の共通部品（文法・聴解・速読）2026-11-30 作り直し ----------
// 3 面とも同じ型：目次（全体と自分の印が見える）→ 本文（終わりのある一区切り）→ 丸付け → ✕ だけ見直し。
// 紙の約束（頁・全体・終わり・印・主権）は画面に表し、デジタルの働き（計測・記憶・音声・照合）は裏で支える。
// 操作は本の面と同じく下端の帯（親指の届く所）。

function setPBar(main,sub){
  var bar=$('pbar'),m=$('pMain'),s=$('pSub');
  bar.classList.toggle('hide',!main);
  PB.main=main?main.fn:null;PB.sub=sub?sub.fn:null;
  if(!main)return;
  m.innerHTML='<span class="bm-l">'+main.label+'</span>'+(main.count?'<span class="bm-c num">'+main.count+'</span>':'');
  m.disabled=!!main.disabled;m.classList.toggle('done',!!main.done);
  s.hidden=!sub;bar.classList.toggle('solo',!sub);
  if(sub){s.textContent=sub.label;s.disabled=!!sub.disabled}
}
var PB={main:null,sub:null};
$('pMain').onclick=function(){if(PB.main)PB.main()};
$('pSub').onclick=function(){if(PB.sub)PB.sub()};
function toTop(){$('stage').scrollTop=0}
function permOf(n){var a=[];for(var i=0;i<n;i++)a.push(i);shuffle(a);return a}   // shuffle はその場で混ぜ、値は返さない
function fmtTime(ms){var s=Math.max(0,Math.floor(ms/1000)),m=Math.floor(s/60);s%=60;return m+':'+(s<10?'0':'')+s}
function fmtMD(ts){var d=new Date(ts);return(d.getMonth()+1)+'/'+d.getDate()}
function attemptsOf(id){return store.read.attempts[id]||[]}
function addAttempt(id,a){
  var l=store.read.attempts[id]||(store.read.attempts[id]=[]);
  l.push(a);while(l.length>20)l.shift();
  if(typeof noteDay==='function')noteDay();
  save();
}
// 見出しと、右肩の一言
function pfHead(tag,meta){
  return '<div class="pg-h"><h2>'+tag+'</h2>'+(meta?'<span class="sec-meta num">'+meta+'</span>':'')+'</div>';
}
// 選択肢。order は表示順（元の番号の並び）。pick は選んだ元の番号（-1＝未選択）。reveal なら正誤を示す
function pfOpts(choices,order,pick,answer,reveal,attr){
  return '<div class="pf-opts">'+order.map(function(o,n){
    var st='';
    if(reveal){if(o===answer)st='ok';else if(o===pick)st='ng'}
    else if(o===pick)st='sel';
    return '<button '+attr+' data-o="'+o+'"'+(reveal?' disabled':'')+(st?' data-r="'+st+'"':'')+' aria-pressed="'+(o===pick)+'">'
      +'<i>'+'ABCD'.charAt(n)+'</i><span>'+esc(choices[o])+'</span>'
      +(st==='ok'?'<b>正解</b>':(st==='ng'?'<b>選択</b>':''))+'</button>';
  }).join('')+'</div>';
}
// 中断を計測に入れない時計
function Watch(){this.acc=0;this.since=0}
Watch.prototype.start=function(){if(!this.since)this.since=Date.now();return this};
Watch.prototype.stop=function(){if(this.since){this.acc+=Date.now()-this.since;this.since=0}return this};
Watch.prototype.ms=function(){return this.acc+(this.since?Date.now()-this.since:0)};
