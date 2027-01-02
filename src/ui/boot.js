// ---------- 起動 ----------
function afterSync(){
  if(FACE==='home')renderHome();
  if(FACE==='gram')renderGram();   // 解いている途中の一組は GR に残るので、描き直しても失われない
  if(FACE==='book'){paintHead();paintSpine()}
  if(FACE==='list')renderList();
  if(FACE==='set')loadSet();
}
if(!canStore){var wb=$('warnBar');wb.style.display='block';wb.textContent='この環境では進捗を保存できません（閲覧のみ）。Safari や Chrome の通常のタブで開き直してください。'}
$('muteBtn').onclick=toggleMute;
$('menuBtn').onclick=openMenu;
$('findBtn').onclick=function(){$('q').value='';showFace('list');$('q').focus()};
$('shelfBtn').onclick=function(){openShelf()};
$('bPrev').innerHTML=NAV_ICON.prev;
$('bNext').innerHTML=NAV_ICON.next;
$('bPrev').onclick=function(){advance(-1)};
$('bNext').onclick=function(){advance(1)};
$('bMain').onclick=mainAction;
renderMuteBtn();
bindSet();
// 回転・分割表示で1頁／見開きが変わったら組み直す（状態は SESS.st に残るので、開いた語・✕は失われない）
window.addEventListener('resize',function(){
  if(FACE!=='book'||!SESS.route||SESS.redo||SESS.qz||SESS.end)return;
  if(perView()!==SESS.per)loadView();
});
// 電波の無い所でも開けるようにする（控えを出すのは通信できないときだけ。sw.js）
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register('sw.js').catch(function(){});
showFace('home');   // 起動直後はホーム。頁の経路は「はじめる」を押したとき（または本の面へ入ったとき）に組む
(function(){
  var m=location.hash.match(/sync=([A-Za-z2-7-]+)/);
  if(m){history.replaceState(null,'',location.pathname+location.search);
    if(syncUsable()&&normCode(m[1])!==SYNC.code){
      SYNC_PENDING=normCode(m[1]);showFace('set');
      if($('syncIn'))$('syncIn').value=fmtCode(SYNC_PENDING);
      return}}
  if(MIGRATED)saveLocal();
  if(SYNC.code)syncNow(true);
})();
