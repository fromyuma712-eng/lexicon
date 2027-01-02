// SM-2 系の遷移（純粋関数）。原本から無改変で切り出し
// 純粋なSM-2遷移関数。g=0(✕)/1(△)/2(○)/3(◎)。戻り値は再出題オフセット(6/9)かnull
function sm2Apply(c,g,wasNew){
  c.rep++;
  var wasReview=(c.s===2);
  if(g===3){c.s=3;c.due=0;return null}
  if(g===0){c.lap++;c.s=1;c.iv=0;c.ef=Math.max(1.3,c.ef-0.2);return 6}
  if(g===1){
    if(wasReview){c.iv=Math.max(1,Math.round(c.iv*1.2));c.ef=Math.max(1.3,c.ef-0.05);c.due=Date.now()+c.iv*DAY;return null}
    c.s=1;return 9;
  }
  if(wasReview){c.iv=Math.round(c.iv*c.ef);c.ef=Math.min(3,c.ef+0.03)}
  else{c.iv=wasNew?3:1;c.s=2}
  c.due=Date.now()+c.iv*DAY;
  return null;
}
