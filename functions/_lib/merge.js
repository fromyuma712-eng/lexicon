// 併合（可換・結合的・冪等）。旧 Vercel 版 api/sync.js から無改変で移した。端末側 src/core/sync.js と同じ規則。
export function syncMerge(a,b){
  a=a||{};b=b||{};
  function newer(x,y){
    if(!x)return y;if(!y)return x;
    var k=['t','rep','due','iv','s','lap'];
    for(var i=0;i<k.length;i++){var p=+x[k[i]]||0,q=+y[k[i]]||0;if(p!==q)return p>q?x:y}
    return JSON.stringify(x)>=JSON.stringify(y)?x:y;
  }
  function cards(ca,da,cb,db){
    ca=ca||{};da=da||{};cb=cb||{};db=db||{};
    var oc={},od={},ids={},id;
    [ca,da,cb,db].forEach(function(m){for(var k in m)ids[k]=1});
    for(id in ids){
      var d=Math.max(+da[id]||0,+db[id]||0),c=newer(ca[id],cb[id]);
      if(c&&(!d||(+c.t||0)>d))oc[id]=c;else if(d)od[id]=d;
    }
    return[oc,od];
  }
  function later(x,y){
    if(!x)return y||null;if(!y)return x;
    var p=+x.t||0,q=+y.t||0;
    if(p!==q)return p>q?x:y;
    return JSON.stringify(x)>=JSON.stringify(y)?x:y;
  }
  var v=cards(a.cards,a.del,b.cards,b.del),g=cards(a.gcards,a.gdel,b.gcards,b.gdel);
  var reads={},ra=a.reads||{},rb=b.reads||{};
  Object.keys(ra).concat(Object.keys(rb)).forEach(function(pid){
    if(reads[pid])return;
    var m={};
    (ra[pid]||[]).concat(rb[pid]||[]).forEach(function(x){if(x&&x.ts&&(!m[x.ts]||JSON.stringify(x)>JSON.stringify(m[x.ts])))m[x.ts]=x});
    reads[pid]=Object.keys(m).map(Number).sort(function(p,q){return p-q}).slice(-20).map(function(ts){return m[ts]});
  });
  return{v:1,cards:v[0],del:v[1],gcards:g[0],gdel:g[1],set:later(a.set,b.set),reads:reads};
}
