// ---------- ホームの図：扇に開いた本（2027-01-02。three.js の星図を置き換えた）----------
// 1枚＝本の1頁（10語）。長さと濃さ＝覚えている見込み。燠火の栞＝今日の頁に入っている語のある所。両端の板＝表紙。
// 立体は WebGL2 を直接使う（同じ形を約600枚まとめて描くだけなので、ライブラリを積まない）。
// WebGL2 が使えない・設定でオフ・描画面を失ったときは、同じ計算を正面から見た平面図（canvas 2D）で描く。読める内容は同じ。
// 必要なときだけ描く・画面外と非表示では止める・画素数に上限、は _docs/web3d の stage 部品と同じ決まり。
var FAN={R0:.10,BASE:.36,TIP:.64,D:.62,GAP:7,YAW:-.52,PITCH:.30,FOV:.44,obj:null,prev:null,opened:false,sel:-1,data:null,hot:-1,ok:null};
var FAN_RM=window.matchMedia?matchMedia('(prefers-reduced-motion:reduce)'):{matches:false};
function glWanted(){
  if(FAN.ok===null){try{var c=document.createElement('canvas'),g=c.getContext('webgl2',{failIfMajorPerformanceCaveat:true});FAN.ok=!!g;if(g){var x=g.getExtension('WEBGL_lose_context');if(x)x.loseContext()}}catch(e){FAN.ok=false}}
  return FAN.ok&&lsGet('lexGl')!=='0';
}
function fanLen(v){return FAN.BASE+FAN.TIP*v}
// 頁ごとの角度。左端（π）から右端（0）へ本の順。デッキの境目に隙間を空ける
function fanLayout(pages){
  var n=pages.length,gaps=0,i;
  for(i=1;i<n;i++)if(pages[i].d!==pages[i-1].d)gaps++;
  var unit=(Math.PI-.10)/(n+gaps*FAN.GAP),a=Math.PI-.05,prev=-1;
  pages.forEach(function(p){if(prev>=0&&p.d!==prev)a-=unit*FAN.GAP;prev=p.d;p.a=a-unit/2;a-=unit});
  return unit;
}
function fanColors(){
  var cs=getComputedStyle(document.documentElement),h=function(n){var s=cs.getPropertyValue(n).trim(),m=/^#(..)(..)(..)$/.exec(s)||['','88','88','88'];return[1,2,3].map(function(i){return parseInt(m[i],16)/255})};
  return{bg:h('--bg'),ink:h('--ink'),em:h('--ember')};
}
// 点の行列（奥行き軸まわりでなく縦軸で回し、少し見下ろす）
function fanView(w,h,yaw){
  var cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(FAN.PITCH),sp=Math.sin(FAN.PITCH),f=1/Math.tan(FAN.FOV/2),as=w/h;
  function rot(x,y,z){var X=cy*x+sy*z,Z=-sy*x+cy*z;return[X,cp*y-sp*Z,sp*y+cp*Z]}
  // 本の外形が必ず収まる距離と中心を求める（角度を変えても切れない）
  var pts=[],D=FAN.D/2;FAN.hull.forEach(function(q){pts.push(rot(q[0],q[1],D),rot(q[0],q[1],-D))})
  var dist=3,ox=0,oy=.45;
  for(var k=0;k<6;k++){
    var x0=9,x1=-9,y0=9,y1=-9;
    pts.forEach(function(p){var q=dist-p[2],x=(p[0]-ox)*f/as/q,y=(p[1]-oy)*f/q;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)});
    ox+=(x0+x1)/2*dist*as/f;oy+=(y0+y1)/2*dist/f;
    dist*=Math.max((x1-x0)/2/.97,(y1-y0)/2/(1-Math.min(.34,44/h)));
  }
    return{dist:dist,ox:ox,oy:oy,f:f,as:as,
    proj:function(x,y,z){var r=rot(x,y,z),q=dist-r[2];return[((r[0]-ox)*f/as/q*.5+.5)*w,(.5-(r[1]-oy)*f/q*.5)*h]},
    // 画面の点 → 本の座標での視線（始点と向き）
    ray:function(px,py){
      var nx=(px/w*2-1)*as/f,ny=(1-py/h*2)/f,inv=function(v){var y=cp*v[1]+sp*v[2],z=-sp*v[1]+cp*v[2];return[cy*v[0]-sy*z,y,sy*v[0]+cy*z]};
      return{o:inv([ox,oy,dist]),d:inv([nx,ny,-1])};
    },
    mat:function(){ // 列優先の mvp
      var n=.1,fr=20,a=f/as,b=f,c=(fr+n)/(n-fr),d=2*fr*n/(n-fr);
      var m=[[cy,0,sy,-ox],[sp*sy,cp,-sp*cy,-oy],[-cp*sy,sp,cp*cy,-dist]];
      return new Float32Array([a*m[0][0],b*m[1][0],c*m[2][0],-m[2][0],a*m[0][1],b*m[1][1],c*m[2][1],-m[2][1],a*m[0][2],b*m[1][2],c*m[2][2],-m[2][2],a*m[0][3],b*m[1][3],c*m[2][3]+d,-m[2][3]]);
    }};
}
function fanPageAt(x,y,slack){
  var r=Math.hypot(x,y),a=Math.atan2(y,x),P=FAN.data.pages,u=FAN.data.unit;
  if(r<FAN.R0||y<-.02)return-1;
  var lo=0,hi=P.length-1;while(lo<hi){var m=(lo+hi)>>1;if(P[m].a>a)lo=m+1;else hi=m}
  if(lo>0&&Math.abs(P[lo-1].a-a)<Math.abs(P[lo].a-a))lo--;
  return Math.abs(P[lo].a-a)<=u*FAN.GAP/2&&r<=fanLen(P[lo].v)+(P[lo].f?.12:0)+(slack||0)?lo:-1;
}
var FAN_VS='#version 300 es\n'+
 'in vec4 v;in vec3 nr;in vec4 i0;in vec4 i1;uniform mat4 M;uniform float uOpen,uMix,uSel,uHot,uDim;out float k;out float e;out float r;'+
 // v=(内外,左右,奥行,-) i0=(角度,半幅,前の値,今の値) i1=(種類 0頁 1栞 2表紙,番号,デッキ,乱れ)
 'void main(){float val=mix(i0.z,i0.w,uMix),L='+'BASE'+'+'+'TIP'+'*val,sel=step(abs(i1.y-uSel),.5)*step(i1.x,1.5);'+
 'float ri=R0,ro=L+sel*.10,z=v.z*D*.5,hw=i0.y;'+
 'if(i1.x>1.5){ro=1.03;}else if(i1.x>.5){ri=ro-.01;ro=ri+.10;z=mix(D*.44,D*.34,v.z*-.5+.5);}'+
 'hw*=1.+sel*1.6*step(i1.x,.5);'+
 'float a=mix(1.5708,i0.x,uOpen)+v.y*hw*mix(.35,1.,uOpen);r=mix(ri,ro,v.x);'+
 'vec3 p=vec3(cos(a)*r,sin(a)*r,z);'+
 'vec2 ax=vec2(cos(a),sin(a));vec3 n=vec3(ax*nr.x+vec2(-ax.y,ax.x)*nr.y,nr.z);'+
 'float l=dot(n,normalize(vec3(-.45,.72,.62)))*.5+.5;'+
 'float tone=i1.x>1.5?.62:.17+.83*pow(val,.85);tone=mix(tone,1.,sel);'+
 'float hot=uHot<0.?1.:(abs(i1.z-uHot)<.5||i1.x>1.5?1.:.34);'+
 'k=tone*hot*mix(.50,1.04,l)*(1.+i1.w);e=i1.x>.5&&i1.x<1.5?mix(.8,1.,l)*hot:0.;gl_Position=M*vec4(p,1.);}';
var FAN_FS='#version 300 es\nprecision mediump float;in float k;in float e;in float r;uniform vec3 bg,ink,em;out vec4 o;'+
 'void main(){float g=mix(.45,1.,smoothstep(.08,.40,r));o=vec4(e>0.?mix(bg,em,e):mix(bg,ink,clamp(k*g,.10,1.)),1.);}';

function fanGL(canvas){
  var gl=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power',failIfMajorPerformanceCaveat:true});if(!gl)throw new Error('WebGL2');
  var P,ib,n=0,U={},vao,dead=false;
  function sh(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)&&!gl.isContextLost())throw new Error(gl.getShaderInfoLog(o));return o}
  function init(){
    var q={BASE:FAN.BASE,TIP:FAN.TIP,R0:FAN.R0,D:FAN.D},vs=FAN_VS.replace(/\b(BASE|TIP|R0|D)\b/g,function(m){return q[m].toFixed(3)});
    P=gl.createProgram();gl.attachShader(P,sh(gl.VERTEX_SHADER,vs));gl.attachShader(P,sh(gl.FRAGMENT_SHADER,FAN_FS));
    ['v','nr','i0','i1'].forEach(function(a,i){gl.bindAttribLocation(P,i,a)});gl.linkProgram(P);
    ['M','uOpen','uMix','uSel','uHot','bg','ink','em'].forEach(function(u){U[u]=gl.getUniformLocation(P,u)});
    // 扇形の板：内外・左右・奥行の8隅を、面ごとの向きで 36 点
    var f=[[2,1,0,0,1],[2,-1,0,0,-1],[0,1,1,0,0],[1,1,0,1,0],[1,-1,0,-1,0]],d=[];
    f.forEach(function(F){[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]].forEach(function(c){
      var p=[0,0,0],o=[0,1,2].filter(function(x){return x!==F[0]});p[F[0]]=F[0]===0?1:F[1];
      p[o[0]]=o[0]===0?c[0]:c[0]*2-1;p[o[1]]=c[1]*2-1;d.push(p[0],p[1],p[2],0,F[2],F[3],F[4])})});
    vao=gl.createVertexArray();gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(d),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,28,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,28,16);
    ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ib);
    [2,3].forEach(function(l,i){gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(l,1)});
    gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
  }
  init();
  return{
    lost:function(){dead=true},restore:function(){dead=false;init()},
    set:function(D){
      var a=[];D.pages.forEach(function(p,i){var j=((i*7919)%13)/13*.16-.08;a.push(p.a,D.unit*.47,p.v0,p.v,0,i,p.d,j);if(p.f)a.push(p.a,.006,p.v0,p.v,1,i,p.d,0)});
      a.push(Math.PI+.012,.014,1,1,2,-9,-9,0,-.012,.014,1,1,2,-9,-9,0);
      n=a.length/8;gl.bindBuffer(gl.ARRAY_BUFFER,ib);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.STATIC_DRAW);
    },
    draw:function(s){
      if(dead)return;gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(P);gl.bindVertexArray(vao);
      gl.uniformMatrix4fv(U.M,false,s.view.mat());gl.uniform1f(U.uOpen,s.open);gl.uniform1f(U.uMix,s.mix);gl.uniform1f(U.uSel,FAN.sel<0?-5:FAN.sel);gl.uniform1f(U.uHot,FAN.hot);
      gl.uniform3fv(U.bg,s.col.bg);gl.uniform3fv(U.ink,s.col.ink);gl.uniform3fv(U.em,s.col.em);gl.drawArraysInstanced(gl.TRIANGLES,0,30,n);
    }};
}
// 平面図：正面から見た同じ本
function fanFlat(canvas){
  var g=canvas.getContext('2d');
  return{flat:true,set:function(){},lost:function(){},restore:function(){},draw:function(s){
    var D=FAN.data,W=canvas.width,H=canvas.height,R=Math.min(W/2/1.05,(H-s.dpr*40)/1.03),cx=W/2,cy=H-s.dpr*6,c=s.col;
    FAN.flatR={R:R/s.dpr,cx:cx/s.dpr,cy:cy/s.dpr};
    var mixc=function(a,b,t){return'rgb('+a.map(function(x,i){return Math.round((x+(b[i]-x)*t)*255)}).join(',')+')'};
    g.clearRect(0,0,W,H);
    function w(a,hw,r0,r1,f){g.beginPath();g.arc(cx,cy,r0*R,-(a+hw),-(a-hw));g.arc(cx,cy,r1*R,-(a-hw),-(a+hw),true);g.closePath();g.fillStyle=f;g.fill()}
    D.pages.forEach(function(p,i){var on=i===FAN.sel,h=FAN.hot<0||p.d===FAN.hot?1:.34;w(p.a,D.unit*(on?1.2:.46),FAN.R0,fanLen(p.v)+(on?.1:0),mixc(c.bg,c.ink,on?1:(.17+.83*Math.pow(p.v,.85))*h))});
    D.pages.forEach(function(p){if(p.f)w(p.a,.006,fanLen(p.v),fanLen(p.v)+.09,mixc(c.bg,c.em,1))});
    w(Math.PI+.012,.014,FAN.R0,1.03,mixc(c.bg,c.ink,.62));w(-.012,.014,FAN.R0,1.03,mixc(c.bg,c.ink,.62));
  }};
}
function buildFan(three){
  var cv=document.createElement('canvas');cv.className='fan';cv.setAttribute('aria-hidden','true');
  var E=three?fanGL(cv):fanFlat(cv),o={canvas:cv,three:three,yaw:FAN.YAW,vel:0},raf=0,seen=true,lost=false,t0=0,anim=0,drag=null,w=0,h=0,dpr=1,view=null,col=null,last=0;
  function kick(){if(!raf&&seen&&!document.hidden&&!lost)raf=requestAnimationFrame(frame)}
  function frame(now){
    raf=0;if(!w||!h||!FAN.data)return;
    var more=false,k=1;
    if(anim){if(!t0)t0=now;k=Math.min(1,(now-t0)/(anim===1?1100:800));k=1-Math.pow(1-k,4);if(k<1)more=true}
    if(!drag&&Math.abs(o.vel)>.0004){o.yaw=Math.max(-1.05,Math.min(1.05,o.yaw+o.vel));o.vel*=.92;more=true}
    view=fanView(w,h,o.yaw);
    E.draw({view:view,open:anim===1?k:1,mix:anim?k:1,col:col,dpr:dpr});
    fanLabels(o,view,w,h);cv.dataset.frames=+(cv.dataset.frames||0)+1;
    if(more)kick();else{anim=0;t0=0}
  }
  o.kick=kick;
  o.colors=function(){col=fanColors();kick()};
  o.resize=function(){
    w=cv.clientWidth;h=cv.clientHeight;if(!w||!h)return;
    dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt(2.4e6/(w*h)));cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);kick();
  };
  // kind 1＝最初に開く／2＝前に見たときからの伸び／0＝動かさない
  o.set=function(kind){anim=FAN_RM.matches||document.hidden||!three?0:kind;t0=0;E.set(FAN.data);o.colors();if(document.hidden)frame(0)};   // 裏で開いたときも最初の1枚は描いておく
  o.hit=function(x,y){
    if(!FAN.data)return-1;
    if(!three){var f=FAN.flatR;return f?fanPageAt((x-f.cx)/f.R,(f.cy-y)/f.R,.03):-1}
    if(!view)return-1;
    var r=view.ray(x,y),z0=FAN.D/2,i;if(Math.abs(r.d[2])<1e-4)return-1;
    for(i=0;i<=40;i++){var z=(r.d[2]<0?1:-1)*(z0-FAN.D*i/40),t=(z-r.o[2])/r.d[2],p=fanPageAt(r.o[0]+r.d[0]*t,r.o[1]+r.d[1]*t,.02);if(t>0&&p>=0)return p}
    return-1;
  };
  cv.addEventListener('pointerdown',function(e){drag={x:e.clientX,y:e.clientY,yaw:o.yaw,px:e.clientX,far:false};o.vel=0;try{cv.setPointerCapture(e.pointerId)}catch(_){}});
  cv.addEventListener('pointermove',function(e){
    if(!drag){if(e.pointerType==='mouse'){var b=cv.getBoundingClientRect();cv.style.cursor=o.hit(e.clientX-b.left,e.clientY-b.top)>=0?'pointer':(three?'grab':'')}return}
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>8)drag.far=true;
    if(!three||!drag.far)return;
    o.vel=(e.clientX-drag.px)*.0012;drag.px=e.clientX;o.yaw=Math.max(-1.05,Math.min(1.05,drag.yaw+(e.clientX-drag.x)*.006));kick();
  });
  cv.addEventListener('pointerup',function(e){var d=drag;drag=null;if(!d)return;if(d.far){if(FAN_RM.matches)o.vel=0;kick();return}var b=cv.getBoundingClientRect();fanSelect(o.hit(e.clientX-b.left,e.clientY-b.top))});
  cv.addEventListener('pointercancel',function(){drag=null});
  cv.addEventListener('webglcontextlost',function(e){e.preventDefault();lost=true;E.lost()});
  cv.addEventListener('webglcontextrestored',function(){lost=false;E.restore();E.set(FAN.data);kick()});
  if('IntersectionObserver' in window)new IntersectionObserver(function(es){seen=es[es.length-1].isIntersecting;kick()}).observe(cv);
  if('ResizeObserver' in window)new ResizeObserver(function(){o.resize()}).observe(cv);
  document.addEventListener('visibilitychange',kick);
  return o;
}
// デッキの名。扇の外側に置き、重なる分は枚数の少ない方から出さない
function fanLabels(o,view,w,h){
  var L=FAN.labels;if(!L)return;
  var box=[];
  L.forEach(function(l){
    var c=Math.cos(l.a),s=Math.sin(l.a),r=l.r+.07,p;
    if(o.three){var m=view.proj(0,0,0),q0=view.proj(c*r,s*r,FAN.D/2),q1=view.proj(c*r,s*r,-FAN.D/2);p=Math.hypot(q0[0]-m[0],q0[1]-m[1])>Math.hypot(q1[0]-m[0],q1[1]-m[1])?q0:q1;c=(p[0]-m[0])/Math.hypot(p[0]-m[0],p[1]-m[1]);s=Math.sqrt(Math.max(0,1-c*c))}else{var f=FAN.flatR;if(!f)return;p=[f.cx+c*r*f.R,f.cy-s*r*f.R]}
    if(!l.w){l.w=l.el.offsetWidth;l.h=l.el.offsetHeight}
    var x=p[0]-l.w*(.5-c*.5),y=p[1]-l.h*(.5+s*.5);x=Math.max(0,Math.min(w-l.w,x));y=Math.max(0,Math.min(h-l.h,y));
    var hit=box.some(function(b){return x<b[0]+b[2]+8&&x+l.w+8>b[0]&&y<b[1]+b[3]&&y+l.h>b[1]});
    l.el.style.visibility=hit?'hidden':'visible';if(hit)return;
    box.push([x,y,l.w,l.h]);l.el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)';
  });
}
function fanSelect(i){
  FAN.sel=i===FAN.sel?-1:i;
  var c=$('hmCap');if(c)c.innerHTML=fanCaption();
  if(FAN.obj)FAN.obj.kick();
}
function fanCaption(){
  var p=FAN.sel>=0&&FAN.data?FAN.data.pages[FAN.sel]:null;
  if(!p)return '<span>1枚＝1頁。覚えるほど長く濃い</span>'+(FAN.data&&FAN.data.today?'<span class="k"><i></i>今日の語</span>':'');
  return '<span><b>'+esc(DECKS[p.k].short)+' '+(p.i+1)+'頁</b>　'+(p.st?'覚えている語 '+p.ok+' / '+p.n:'まだ開いていない')+'</span>'
    +'<button data-fp="'+p.i+'" data-fk="'+p.k+'">この頁を開く</button>';
}
function mountFan(rt){
  var slot=$('hmFan');if(!slot)return;
  var D=fanData(rt),three=glWanted(),kind=FAN.opened?0:1,old=FAN.data;
  // 前に見たときからの伸びだけを動かす（学習して戻ったとき、増えた頁が伸びる）
  D.pages.forEach(function(p,i){var q=old&&old.pages.length===D.pages.length?old.pages[i]:null;p.v0=q?q.v:p.v;if(q&&Math.abs(q.v-p.v)>.004&&!kind)kind=2;if(kind===1)p.v0=p.v});
  D.unit=fanLayout(D.pages);FAN.data=D;
  // 外形：表紙2枚と、角度を24に割った中で一番長い頁
  var H=[];D.pages.forEach(function(p){var b=Math.floor(p.a/Math.PI*24),l=fanLen(p.v)+(p.f?.1:.02);if(!H[b]||H[b][1]<l)H[b]=[p.a,l]});
  FAN.hull=[[1.03,0],[-1.03,0]].concat(H.filter(Boolean).map(function(h){return[Math.cos(h[0])*h[1],Math.sin(h[0])*h[1]]}));FAN.sel=-1;FAN.hot=-1;
  try{
    if(!FAN.obj||FAN.obj.three!==three)FAN.obj=buildFan(three);
  }catch(e){FAN.ok=false;FAN.obj=buildFan(false)}
  slot.textContent='';slot.appendChild(FAN.obj.canvas);
  var by={};D.pages.forEach(function(p){var b=by[p.d]||(by[p.d]={k:p.k,a0:p.a,a1:p.a,r:0,c:0});b.a1=p.a;b.r=Math.max(b.r,fanLen(p.v)+(p.f?.1:0));b.c++});
  FAN.labels=Object.keys(by).map(function(d){var b=by[d],s=document.createElement('span');s.className='fan-l';s.setAttribute('aria-hidden','true');s.textContent=DECKS[b.k].short;slot.appendChild(s);return{el:s,a:(b.a0+b.a1)/2,r:b.r,c:b.c}}).sort(function(a,b){return b.c-a.c});
  var c=$('hmCap');if(c)c.innerHTML=fanCaption();
  FAN.obj.resize();FAN.obj.set(kind);FAN.opened=true;
}
// デッキの行に触れている間、本の中のその範囲だけを残して薄くする
function fanHot(k){var d=k?DKEYS.indexOf(k):-1;if(d!==FAN.hot){FAN.hot=d;if(FAN.obj)FAN.obj.kick()}}
