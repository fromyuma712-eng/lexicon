// ---------- 一覧（引く）と設定 ----------
function stateLab(c){
  if(!c||c.s===0)return'未';
  if(c.s===3)return'既知';
  if(c.s===1)return'学習中';
  return c.iv>=60?'定着':c.iv+'日';
}
// 検索語があるときは全デッキから探す（どのデッキの語か分からなくても引けるように）。綴りの一致 → 前方一致 → 部分一致の順
function renderList(){
  var k=store.cfg.deck,q=($('q').value||'').trim().toLowerCase(),out=[],LIM=150;
  $('listHead').innerHTML='<div class="sh-decks">'+DKEYS.map(function(d){return '<button data-ldeck="'+d+'" class="'+(d===k&&!q?'on':'')+'">'+esc(DECKS[d].short)+'</button>'}).join('')+'</div>';
  (q?DKEYS:[k]).forEach(function(d){
    DECKS[d].deck.forEach(function(w,i){
      var e=w[0].toLowerCase(),r=0;
      if(q){r=e===q?0:(e.indexOf(q)===0?1:(e.indexOf(q)>0?3:(String(w[2]).toLowerCase().indexOf(q)>=0?2:-1)));if(r<0)return}
      out.push({k:d,w:w,r:r,i:out.length});
    });
  });
  if(q)out.sort(function(a,b){return a.r-b.r||a.i-b.i});
  var n=out.length;out=out.slice(0,LIM);
  $('rows').innerHTML=(q?'<p class="note">全デッキから '+fmt(n)+' 件'+(n>LIM?'（先頭の'+LIM+'件を表示）':'')+'</p>':'')+out.map(function(o){
    var w=o.w,c=store.cards[o.k+':'+w[0]],pg=pageOfWord(o.k,w[0]);
    return '<button class="lr" data-k="'+o.k+'" data-w="'+esc(w[0])+'"><span class="lr-p num">'+(pg>=0?pg+1:'—')+'</span><span class="lr-w">'+esc(w[0])+'<i>'+esc(w[1]||'')+(q?' ∧ '+esc(DECKS[o.k].short):'')+'</i></span><span class="lr-m">'+esc(w[2])+'</span><span class="lr-s">'+(c&&c.m?'★ ':'')+stateLab(c)+'</span></button>';
  }).join('')+(!q&&n>LIM?'<p class="note">先頭の'+LIM+'語まで。検索すると全デッキから引けます。</p>':'');
}
$('listHead').addEventListener('click',function(e){var b=e.target.closest('[data-ldeck]');if(b){store.cfg.deck=b.dataset.ldeck;$('q').value='';save();renderList()}});
$('rows').addEventListener('click',function(e){
  var b=e.target.closest('.lr');if(!b)return;
  var k=b.dataset.k,w=DECKS[k].deck.filter(function(x){return x[0]===b.dataset.w})[0];
  if(w)openDetail(k,w);
});
$('q').oninput=renderList;

// ---- 設定 ----
function loadSet(){
  var pl=planOf();   // 表示は実際の出題に使う値と同じ所から取る
  $('cPpd').value=pl.ppd;
  $('cNpp').value=pl.npp;
  $('cMode').value=store.cfg.mode||'e2j';
  $('cTts').checked=!!store.cfg.tts;
  $('cChk').checked=store.cfg.chk!==false;
  $('cGl').checked=glWanted();applyTheme();
  $('cMix').checked=store.cfg.mix!==false;
  $('cMixW').innerHTML=mixWeights().map(function(x){
    return '<label class="mw"><span>'+esc(DECKS[x.k].short)+'</span><input type="number" min="0" max="9" inputmode="numeric" data-mw="'+x.k+'" value="'+x.w+'"></label>';
  }).join('');
  loadVoices();
  renderKnow();
  renderLvls();
}
// 読み上げの声。一覧は端末ごとに違うので同期しない
function loadVoices(){
  var l=voiceList(),pair=voicePair();
  $('cVoice').innerHTML='<option value="">自動'+(l.length?'（'+esc(l[0].name)+'）':'')+'</option>'+l.map(function(v){
    return '<option value="'+esc(v.voiceURI)+'">'+esc(v.name)+' ∧ '+esc(v.lang)+'</option>';
  }).join('');
  $('cVoice').value=l.some(function(v){return v.voiceURI===store.cfg.voice})?store.cfg.voice:'';
  $('cVoiceNote').textContent=!l.length?'この端末では英語の声が見つかりません。'
    :'聴解の会話の相手は '+pair[1].name+' が読みます。端末に高品質な英語の声を追加すると、この一覧に現れる場合があります。';
}
function renderLvls(){
  var k=store.cfg.deck,d=DECKS[k];
  $('bReset').textContent=d.name+' の進捗をリセットする';
  $('cLvlDeck').textContent=' ∧ '+d.short;
  $('cLvls').innerHTML=d.levels.map(function(l){
    var on=store.cfg.lv[k][l]!==false;
    return '<button class="lv'+(on?' on':'')+'" data-lv="'+l+'" aria-pressed="'+on+'">'+esc(d.ln(l))+'</button>';
  }).join('');
}
function setNum(el,key,lo,hi,def){
  var v=parseInt(el.value,10);if(!(v>=lo))v=def;if(v>hi)v=hi;
  store.cfg[key]=v;store.setT=Date.now();save();
}
function voiceTest(){voicePlay([{text:'The delivery will arrive this evening.'},{text:'Good. Please let me know.',who:1}],{rate:.95})}
function bindSet(){
  $('cPpd').onchange=function(){setNum(this,'ppd',1,40,8);this.value=store.cfg.ppd};
  $('cNpp').onchange=function(){setNum(this,'npp',0,20,planOf().npp);this.value=store.cfg.npp};
  $('cMode').onchange=function(){store.cfg.mode=this.value;store.setT=Date.now();save()};
  $('cTts').onchange=function(){store.cfg.tts=this.checked;store.setT=Date.now();save()};
  $('cVoice').onchange=function(){store.cfg.voice=this.value;saveLocal();loadVoices();voiceTest()};
  $('cVoiceTest').onclick=voiceTest;
  if(canSpeak())speechSynthesis.addEventListener('voiceschanged',function(){if(FACE==='set')loadVoices()});
  $('cChk').onchange=function(){store.cfg.chk=this.checked;save()};
  $('cGl').onchange=function(){lsSet('lexGl',this.checked?'1':'0')};
  $('cTheme').onclick=function(e){var b=e.target.closest('[data-th]');if(b){lsSet('lexTheme',b.dataset.th);applyTheme()}};
  $('cMix').onchange=function(){store.cfg.mix=this.checked;save()};
  $('cMixW').onchange=function(e){
    var el=e.target.closest('[data-mw]');if(!el)return;
    var v=parseInt(el.value,10);if(!(v>=0))v=0;if(v>9)v=9;
    store.cfg.mixw=store.cfg.mixw||{};store.cfg.mixw[el.dataset.mw]=v;el.value=v;save();
  };
  $('cLvls').onclick=function(e){
    var b=e.target.closest('.lv');if(!b)return;
    var k=store.cfg.deck,l=b.dataset.lv,on=store.cfg.lv[k][l]!==false;
    store.cfg.lv[k][l]=!on;store.setT=Date.now();save();renderLvls();
  };
  $('bExp').onclick=function(){dl('lexicon-progress_'+todayStr().replace(/-/g,'')+'.json',JSON.stringify(store,null,1),'application/json')};
  $('bImp').onchange=function(){
    var f=this.files[0];if(!f)return;var r=new FileReader();
    r.onload=function(){try{var o=JSON.parse(r.result);if(!o||!o.cards)throw 0;
      if(!confirm('読み込むと、この端末の進捗が置き換わります。よろしいですか？'))return;
      store=o;normalizeStore();saveLocal();location.reload()}catch(e){toast('読み込めない形式です',null,true)}};
    r.readAsText(f);this.value='';
  };
  $('bReset').onclick=function(){
    var k=store.cfg.deck;
    if(!confirm(DECKS[k].name+' の進捗をすべて消します。元に戻せません。よろしいですか？'))return;
    var ids=Object.keys(store.cards).filter(function(id){return id.indexOf(k+':')===0}),now=Date.now();
    ids.forEach(function(id){delete store.cards[id];store.del[id]=now});
    store.setT=now;save();toast('消しました');
  };
}
function dl(name,content,type){
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:type}));a.download=name;
  document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},500);
}

// 知識の見立て：語の数と本人の較正。語ごとの確率は見せない（確率を狙った答え方になるため）。印は「要確認」だけ
function renderKnow(){
  var r=knowReport(),q=r.q,tot=q.true+q.false+q.hidden+q.unknown;
  var h='<table class="kt"><tr><th></th><th>確かな根拠で自信あり</th><th>自信なし</th></tr>'
    +'<tr><th>いま答えられる見込み</th><td><b class="num">'+q.true+'</b> 真に覚えている</td><td><b class="num">'+q.hidden+'</b> 実は知っている</td></tr>'
    +'<tr><th>答えられない見込み</th><td><b class="num">'+q.false+'</b> 分かったつもり（要確認）</td><td><b class="num">'+q.unknown+'</b> 真に覚えていない</td></tr></table>';
  h+='<p class="note">対象 '+tot+' 語（前の回の自己判定が記録されている語）。見込みは、先に答える問い・頁末の確認の結果と、忘れ方の推定から出している。</p>';
  if(r.n>=10)h+='<p class="note">本人の傾向（問い '+r.n+' 回から推定）：知らない語を「分かった」とする率 '+Math.round(r.over*100)+'% ∧ 知っている語を「分からない」とする率 '+Math.round(r.under*100)+'%。予測の損失 '+r.ll.toFixed(3)+'（定数予測 '+r.llb.toFixed(3)+'）'+(r.ll<r.llb?'＝定数より当たっている':'＝まだ定数を下回っていない')+'。</p>';
  else h+='<p class="note">傾向の推定には、先に答える問いがあと '+(10-r.n)+' 回ほど要る。</p>';
  $('knowBox').innerHTML=h;
}
