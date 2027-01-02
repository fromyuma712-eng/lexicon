// ---------- 読み上げ（2026-11-30）----------
// 端末の音声合成を使う。注意点：
// ・Apple 端末の英語音声の一覧には効果音まがいの声が混じり、先頭は Albert・Bad News。必ず選り分ける
// ・全文をまとめて予約する（文間が詰まり、押した操作の中で speak() が終わるので iOS でも止まらない）
// ・直前の読み上げがあるときだけ取り消して少し待つ（直後の speak() は呑まれることがある）
// ・終了の通知が落ちる端末があるので、見張りで補う
var VOICE={job:0,timer:0,watch:0,keep:[]};
var VOICE_NOVELTY=/^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Wobble|Deranged|Hysterical|Fred|Good News|Jester|Junior|Kathy|Organ|Pipe Organ|Superstar|Ralph|Trinoids|Whisper|Zarvox|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|ささやき声|オルガン|スーパースター|トリノイド|ベル|道化|震え)($|\s|\(|（)/;
var VOICE_GOOD=/^(Samantha|Ava|Allison|Zoe|Evan|Nathan|Joelle|Noelle|Nicky|Susan|Tom|Alex|Aaron|Daniel|Karen|Moira|Kate|Serena|Oliver|Arthur|Martha)\b/;
var VOICE_F=/^(Samantha|Ava|Allison|Zoe|Joelle|Noelle|Nicky|Susan|Karen|Moira|Tessa|Kate|Serena|Martha)\b|Female|\b(Aria|Jenny|Zira)\b/;
var VOICE_M=/^(Evan|Nathan|Tom|Alex|Aaron|Daniel|Rishi|Oliver|Arthur|Gordon)\b|\bMale\b|\b(Guy|David|Mark)\b/;

function canSpeak(){return'speechSynthesis'in window&&'SpeechSynthesisUtterance'in window}
function voiceScore(v){
  var n=v.name,id=n+' '+v.voiceURI;
  var s=/^en[-_]US/i.test(v.lang)?40:(/^en[-_]GB/i.test(v.lang)?30:(/^en[-_](AU|CA|IE)/i.test(v.lang)?20:10));
  if(VOICE_GOOD.test(n))s+=50;
  if(/^(Google|Microsoft)/.test(n))s+=40;
  if(/premium|プレミアム|natural|neural/i.test(id))s+=35;
  else if(/enhanced|拡張|高品質/i.test(id))s+=20;
  return s;
}
// 英語の声のうち使えるもの。良い順
function voiceList(){
  if(!canSpeak())return[];
  return speechSynthesis.getVoices().filter(function(v){
    if(!/^en([-_]|$)/i.test(v.lang)||VOICE_NOVELTY.test(v.name))return false;
    return VOICE_GOOD.test(v.name)||!/eloquence|speech\.synthesis\.voice/i.test(v.voiceURI);
  }).sort(function(a,b){return voiceScore(b)-voiceScore(a)||a.name.localeCompare(b.name)});
}
function voiceGender(v){return VOICE_F.test(v.name)?'f':(VOICE_M.test(v.name)?'m':'')}
// [主の声, 会話の相手の声]。相手はできれば性別の違う声
function voicePair(){
  var l=voiceList();if(!l.length)return[null,null];
  var a=l.filter(function(v){return v.voiceURI===store.cfg.voice})[0]||l[0],g=voiceGender(a);
  var rest=l.filter(function(v){return v.name!==a.name});
  var b=rest.filter(function(v){var x=voiceGender(v);return x&&g&&x!==g})[0]||rest[0]||a;
  return[a,b];
}
function voiceText(t){return String(t).replace(/[~〜…]+/g,' ').trim()}
function voiceCancel(){
  VOICE.job++;clearTimeout(VOICE.timer);clearInterval(VOICE.watch);VOICE.keep=[];
  if(!canSpeak())return false;
  var s=speechSynthesis,busy=s.speaking||s.pending;
  if(busy)s.cancel();
  return busy;
}
// items=[{text, who:0|1}]。opt={rate, line(n), end('end'|'stopped'|'error'|'unsupported')}
function voicePlay(items,opt){
  if(!canSpeak()){if(opt.end)opt.end('unsupported');return}
  var busy=voiceCancel(),job=VOICE.job,s=speechSynthesis;
  function done(why){if(job!==VOICE.job)return;voiceCancel();if(opt.end)opt.end(why)}
  function start(){
    if(job!==VOICE.job)return;
    if(s.paused)s.resume();
    var pair=voicePair(),started=false,idle=0,ticks=0;
    VOICE.keep=items.map(function(it,n){     // 参照を持っておく（回収されると終了の通知が来ない）
      var u=new SpeechSynthesisUtterance(voiceText(it.text)),v=pair[it.who?1:0];
      u.lang=v?v.lang.replace('_','-'):'en-US';if(v)u.voice=v;
      u.rate=opt.rate||.95;
      if(it.who&&pair[0]===pair[1])u.pitch=.85;
      u.onstart=function(){if(job!==VOICE.job)return;started=true;if(opt.line)opt.line(n)};
      if(n===items.length-1)u.onend=function(){done('end')};
      u.onerror=function(e){done(e&&(e.error==='interrupted'||e.error==='canceled')?'stopped':'error')};
      return u;
    });
    VOICE.keep.forEach(function(u){s.speak(u)});
    VOICE.watch=setInterval(function(){
      ticks++;
      if(s.speaking||s.pending){idle=0;return}
      if(started){if(++idle>=2)done('end')}
      else if(ticks>=8)done('error');
    },500);
  }
  if(busy)VOICE.timer=setTimeout(start,90);else start();
}
// 語や例句の発音。force＝本人が発音の釦を押した。消音でも鳴らす
function speak(t,force){
  if(store.cfg.muted&&!force)return;
  voicePlay([{text:t}],{rate:.95});
}
if(canSpeak()){
  speechSynthesis.getVoices();                          // 一覧は後から届くので、先に呼んでおく
  document.addEventListener('visibilitychange',function(){if(document.hidden)voiceCancel()});
}
