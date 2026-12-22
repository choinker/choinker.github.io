{
const $=id=>document.getElementById(id), cv=$('view');
const gl=cv.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});
if(!gl){ $('nogl').hidden=false; throw new Error('WebGL 2 is unavailable'); }
const HDR=!!gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
const BASE=Wave.BASE, cl=(x,a,b)=>Math.max(a,Math.min(b,x)), mixn=(a,b,t)=>a+(b-a)*t, ss=Wave.ss;
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], sub=(a,b)=>add(a,b,-1);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], norm=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n);}, lerp3=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const SUN=norm([.62,.40,-.74]);

// ---------- GL helpers ----------
function prog(v,f){const p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const o=gl.createShader(t);gl.shaderSource(o,s.trim());gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));gl.attachShader(p,o);}
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
  const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i);u[a.name.replace('[0]','')]={l:gl.getUniformLocation(p,a.name),t:a.type};}
  return{p,u};}
function use(P,o){gl.useProgram(P.p);for(const k in o){const u=P.u[k];if(!u)continue;const v=o[k];switch(u.t){case gl.FLOAT:gl.uniform1f(u.l,v);break;case gl.INT:case gl.SAMPLER_2D:gl.uniform1i(u.l,v);break;case gl.FLOAT_VEC2:gl.uniform2fv(u.l,v);break;case gl.FLOAT_VEC3:gl.uniform3fv(u.l,v);break;case gl.FLOAT_VEC4:gl.uniform4fv(u.l,v);break;case gl.FLOAT_MAT4:gl.uniformMatrix4fv(u.l,false,v);}}}
const buf=(d,t=gl.ARRAY_BUFFER,h=gl.STATIC_DRAW)=>{const b=gl.createBuffer();gl.bindBuffer(t,b);gl.bufferData(t,d,h);return b;};
function attrs(list,stride){let o=0;for(const [loc,n,div] of list){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,stride*4,o*4);if(div)gl.vertexAttribDivisor(loc,div);o+=n;}}
const empty=gl.createVertexArray();
function bake(unit,fs,size,fmt,type){const P=prog(SH.quad,fs),t=gl.createTexture(),f=gl.createFramebuffer();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,fmt,size,size,0,gl.RGBA,type,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.viewport(0,0,size,size);gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(empty);gl.useProgram(P.p);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,8);gl.generateMipmap(gl.TEXTURE_2D);gl.bindFramebuffer(gl.FRAMEBUFFER,null);}
bake(1,SH.foamTex,1024,gl.RGBA8,gl.UNSIGNED_BYTE);
bake(2,SH.normTex,1024,HDR?gl.RGBA16F:gl.RGBA8,HDR?gl.HALF_FLOAT:gl.UNSIGNED_BYTE);

// ---------- meshes ----------
const mesh=Wave.build();
const waterVAO=gl.createVertexArray();gl.bindVertexArray(waterVAO);buf(mesh.v);attrs([[0,3],[1,3],[2,3],[3,4],[4,2]],15);buf(mesh.idx,gl.ELEMENT_ARRAY_BUFFER);
gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,601,1,0,gl.RGBA,gl.FLOAT,mesh.prof);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
const quad=new Float32Array([-1,-1,1,-1,-1,1,1,1]);
const sprayVAO=gl.createVertexArray();gl.bindVertexArray(sprayVAO);buf(quad);attrs([[0,2]],2);
const ND=900,drops=new Float32Array(ND*8),dv=Array.from({length:ND},()=>({life:0,p:[0,0,0],v:[0,0,0],s:0,m:1,sd:0,fine:1,a:1}));
const dropVAO=gl.createVertexArray();gl.bindVertexArray(dropVAO);buf(quad);attrs([[0,2]],2);const dropBuf=buf(drops,gl.ARRAY_BUFFER,gl.DYNAMIC_DRAW);attrs([[1,4,1],[2,4,1]],8);
const NW=90,wake=new Float32Array(NW*2*8);const wakeVAO=gl.createVertexArray();gl.bindVertexArray(wakeVAO);const wakeBuf=buf(wake,gl.ARRAY_BUFFER,gl.DYNAMIC_DRAW);attrs([[0,4],[1,4]],8);
const manVAO=gl.createVertexArray();gl.bindVertexArray(manVAO);{const v=[],lo=[-1.9,-.5,-1.7],hi=[1.9,2.6,1.7];const f=[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]];for(const q of f)for(const i of [0,1,2,0,2,3]){const c=q[i];v.push(c&1?hi[0]:lo[0],c&2?hi[1]:lo[1],c&4?hi[2]:lo[2]);}buf(new Float32Array(v));attrs([[0,3]],3);}
gl.bindVertexArray(null);
const PR={sky:prog(SH.quad,SH.sky),water:prog(SH.waterV,SH.waterF),spray:prog(SH.sprayV,SH.sprayF),wake:prog(SH.wakeV,SH.wakeF),man:prog(SH.manV,SH.manF),post:prog(SH.quad,SH.post)};

// ---------- targets ----------
let W=0,Hh=0,q=1,fbM,fbR,rbC,rbD,texC;
function targets(){
  const dpr=Math.min(devicePixelRatio||1,2),w=Math.max(2,Math.round(cv.clientWidth*dpr*q)),h=Math.max(2,Math.round(cv.clientHeight*dpr*q));if(w===W&&h===Hh)return;W=w;Hh=h;cv.width=w;cv.height=h;
  for(const r of [rbC,rbD])if(r)gl.deleteRenderbuffer(r);if(texC)gl.deleteTexture(texC);fbM=fbM||gl.createFramebuffer();fbR=fbR||gl.createFramebuffer();
  const fmt=HDR?gl.RGBA16F:gl.RGBA8,n=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));
  rbC=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rbC);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,fmt,w,h);
  rbD=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rbD);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.DEPTH_COMPONENT32F,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbM);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,rbC);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rbD);
  texC=gl.createTexture();gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,texC);gl.texStorage2D(gl.TEXTURE_2D,Math.floor(Math.log2(Math.max(w,h)))+1,fmt,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbR);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texC,0);
}

// ---------- matrices (column major) ----------
const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;};
const persp=(f,a,n,z)=>{const t=1/Math.tan(f/2);return new Float32Array([t/a,0,0,0,0,t,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0]);};
const frame=(x,y,z,p)=>new Float32Array([x[0],x[1],x[2],0,y[0],y[1],y[2],0,z[0],z[1],z[2],0,p[0],p[1],p[2],1]);

// ---------- input ----------
const keys={},ptr={on:false,x:0,y:0};let source='keys';
addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('button')&&(e.key===' '||e.key==='Enter'))return;keys[e.key.toLowerCase()]=1;if(/^(arrow|\s)/i.test(e.key))e.preventDefault();if(e.key===' ')hop=time;if(e.key.toLowerCase()==='p'||e.key==='Escape')pause();if(e.key.toLowerCase()==='c'&&Body.on)Body.recalibrate();});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=0;});addEventListener('blur',()=>{for(const k in keys)keys[k]=0;});
cv.addEventListener('pointerdown',e=>{ptr.on=true;ptr.x=e.clientX;ptr.y=e.clientY;ptr.dx=ptr.dy=0;try{cv.setPointerCapture(e.pointerId);}catch(_){}});
cv.addEventListener('pointermove',e=>{if(ptr.on){ptr.dx=(e.clientX-ptr.x)/90;ptr.dy=(e.clientY-ptr.y)/90;}});
for(const n of ['pointerup','pointercancel'])cv.addEventListener(n,()=>{ptr.on=false;});
let wakeD=0,hop=-9,lean=0,tuck=0,reach=0;
function readInput(dt){
  let L=0,T=0,R=0;const k=(...a)=>a.some(x=>keys[x]);
  const manual=k('arrowleft','arrowright','arrowup','arrowdown','a','d','w','s')||ptr.on;
  if(mode==='attract'){const h=(sf.q-11.7);L=cl(Math.sin(time*.8)*.75-h*.55,-1,1)*.8;T=.25+.25*Math.sin(time*.8+1);if(sf.s<1)T=.9;}
  else if(manual||!Body.on){if(k('arrowleft','a'))L-=1;if(k('arrowright','d'))L+=1;if(k('arrowdown','s'))T=1;if(k('arrowup','w'))R=1;if(ptr.on){L=cl(ptr.dx,-1,1);T=cl(ptr.dy,0,1);if(ptr.dy<-.8)R=1;}}
  else{L=Body.lean;T=Body.tuck;R=Body.reach?1:0;if(Body.hop){hop=time;Body.hop=0;}}
  const e=1-Math.exp(-dt*(Body.on&&!manual?16:7));lean+=(L-lean)*e;tuck+=(T-tuck)*e;reach+=(R-reach)*(1-Math.exp(-dt*8));
}

// ---------- game state ----------
let mode='attract',time=0,uH=1,flow=[0,0],peel=12.5,shake=0,wet=0,under=0,fade=0,paused=false,fallT=0;
let best=0;try{best=+localStorage.getItem('heavywater.best')||0;}catch(_){}
const sf={};let ride={},cam={p:[-20,6,20],t:[0,5,0],fov:1},wk=[];
function spawn(drop){Object.assign(sf,{s:drop?22:20,q:drop?10.45:11.6,th:drop?.75:0,v:drop?9:14,roll:0,air:null,balance:1,P:[0,0,0],N:[0,1,0],T:[0,0,1],lit:0});wk=[];
  ride={t:0,score:0,tube:0,tubeNow:0,longest:0,airs:0,top:0,surge:0,next:15,claim:0,carve:0,side:0,drop:drop?1.5:0,msg:0};peel=12.5;under=0;fallT=0;}
spawn(false);
const say=(t,sub='')=>{$('callout').innerHTML='';const b=document.createElement('strong');b.textContent=t;$('callout').append(b);if(sub){const s=document.createElement('span');s.textContent=sub;$('callout').append(s);}$('callout').classList.add('on');ride.msg=2.2;};

function step(dt){
  time+=dt; readInput(dt);
  const live=mode==='ride'||mode==='attract';
  if(mode==='ride'){ride.t+=dt;uH=mixn(uH,1+.32*ss(0,100,ride.t),dt);}
  else uH=mixn(uH,1,dt*.5);
  // sections: every so often the wave runs
  const basePeel=mode==='ride'?12.8+Math.min(3.8,ride.t*.036)+Math.max(0,ride.t-90)*.025:12.2;
  if(mode==='ride'){ride.next-=dt;if(ride.next<0){ride.surge=3.4;ride.next=13+Math.random()*9;say('Section throwing','Tuck down and get in the tube');}ride.surge=Math.max(0,ride.surge-dt);}
  peel=mixn(peel,basePeel+(ride.surge>0?4.6:0),1-Math.exp(-dt*1.6));
  flow[0]=(flow[0]+peel*dt)%480;flow[1]=(flow[1]+13.5*dt)%480;
  if(live)surfStep(dt);else if(mode==='fall')fallStep(dt);
  wakeStep(dt);dropStep(dt);camera(dt);
  shake=Math.max(0,shake-dt*1.3);wet=Math.max(0,wet-dt*.35);
  if(ride.msg>0){ride.msg-=dt;if(ride.msg<=0)$('callout').classList.remove('on');}
}
function surfStep(dt){
  const auto=mode==='attract',S=Wave.surf(sf.s,sf.q,uH);
  if(sf.air){airStep(dt);return;}
  const steep=cl(-S.T[1],0,1);
  let want=lean*1.02;if(ride.drop>0){ride.drop-=dt;want=mixn(want,.62,ss(0,1,ride.drop));}
  // the face is never still: it nudges the nose, and an untended board wanders
  if(!auto)want+=(Math.sin(time*.9)+Math.sin(time*.53+2)*1.2)*.11*(1+ride.t*.008)*(1-tuck*.4)+(sf.q-11.9)*.10;
  sf.th+=(want-sf.th)*(1-Math.exp(-dt*(3.4-tuck*.7)));
  const sn=Math.sin(sf.th),cs=Math.cos(sf.th);
  const drive=6.6*Math.sqrt(steep)*steep**.25+tuck*(sf.s<0?4.6:2.7)-(reach>.5?1.2:0);
  sf.v+=(drive+9.8*steep*sn*.62-.0225*sf.v*sf.v-Math.abs(lean)*.5)*dt;sf.v=cl(sf.v,3,27);
  // slow boards get drawn up the face; trim sits mid face
  const slip=(9.5-sf.v)*.16*steep;
  const down=sf.v*sn*.92-Math.max(0,slip)+ (sf.q>13?-1.6:0);
  sf.s+=(sf.v*cs-peel)*dt;sf.q+=down*dt/Math.max(2,S.len);
  const front=sf.s<4?mixn(13.9,13.3,ss(4,-14,sf.s)):14.35;if(sf.q>front){sf.q=front;sf.v-=3*dt;}
  if(auto){if(sf.s<-6)sf.v+=9*dt;if(sf.s>45)sf.v-=5*dt;sf.q=cl(sf.q,10.7,13);}
  // top of the wave
  if(sf.q<10.15){
    const up=-down;
    if(!auto&&sf.s>3&&up>4.2){sf.air={vy:4.6+up*.62,vz:4.8+up*.22,spin:0,t:0,q:10.2};sf.airP=S.P.slice();ride.airs++;hop=-9;burst(S.P,[2,5,4],46,1.2);return;}
    sf.q=10.15;if(sf.s<3&&!auto)sf.balance-=dt*1.5;else sf.th=Math.max(sf.th,0);
  }
  if(!auto&&time-hop<.12&&sf.s>2&&sf.v>9){hop=-9;sf.air={vy:5.2,vz:2.4,spin:0,t:0,q:sf.q};sf.airP=S.P.slice();ride.airs++;burst(S.P,[0,3,2],24,.8);return;}
  // inside the tube
  const tube=sf.s<-7&&sf.q<13.6;
  if(mode==='ride'){
    if(tube){if(!ride.tubeNow)say('In the tube','Stay low');ride.tubeNow+=dt;ride.tube+=dt;ride.longest=Math.max(ride.longest,ride.tubeNow);ride.score+=dt*320*(1+ride.tubeNow*.35);
      sf.balance-=dt*(tuck<.3?.55:-.10);}
    else{if(ride.tubeNow>1&&sf.s>-4){const b=Math.round(ride.tubeNow*400);ride.score+=b;say('Out of the tube','+'+b);burst(add(sf.P,[-6,1,0]),[9,3,3],70,2.2);wet=.8;}if(sf.s>-4||sf.s<-7)ride.tubeNow=sf.s>-4?0:ride.tubeNow;sf.balance+=dt*.22;}
    // carving pays
    const side=Math.abs(sf.th)>.55?Math.sign(sf.th):0;if(side&&side!==ride.side){if(ride.side&&time-ride.carve<4){ride.score+=Math.round(60+sf.v*8);sf.v+=1.1;}ride.side=side;ride.carve=time;}
    ride.score+=dt*(8+sf.v*1.6)*uH;ride.top=Math.max(ride.top,sf.v);
    if(reach>.8){ride.claim+=dt;ride.score+=dt*140;sf.balance-=dt*.16;if(ride.claim>.8&&ride.claim-dt<=.8)say('Claimed it','Arms up pays double, costs balance');}else ride.claim=0;
    if(Math.abs(lean)>.92&&sf.v<9)sf.balance-=dt*.4;
    sf.balance=cl(sf.balance,0,1);
    if(sf.s<-33)fall('The foam ball caught you');else if(sf.balance<=0)fall(tube?'Clipped by the ceiling':sf.s<3?'Over the falls':'Lost your balance');
  }
  place(dt);
  // rail spray
  const hard=Math.min(2.2,Math.abs(sf.th-(sf.pt||0))/Math.max(dt,.001));sf.pt=sf.th;
  const n=(sf.v-7)*.05+hard*1.1+(tuck*.12);for(let i=0;i<n*dt*60;i++){const side=sf.th>0?-1:1;drop(add(add(sf.P,sf.X,-1.0-Math.random()*.5),sf.Z,side*.15*(hard>.4?1:Math.random()*2-1)),add(add([-4-Math.random()*4,1.2+Math.random()*2.4,(Math.random()-.5)*2],sf.N,1+hard*1.5*Math.random()),sf.Z,side*hard*2.2*Math.random()),(Math.random()<.3?.45:.16)+Math.random()*.25,.4+Math.random()*.6,.62,.9);}
}
function place(dt){const S=Wave.surf(sf.s,sf.q,uH);sf.N=norm(lerp3(sf.N,S.N,1-Math.exp(-dt*14)));sf.P=add(S.P,sf.N,.07+.03*Math.sin(time*9)*cl(sf.v/16,0,1));sf.T=S.T;orient(sf.th,dt);
  // is direct sun on the surfer?
  const k=Math.max(sf.P[2],0)/-SUN[2],i=cl(Math.round(sf.P[0]+k*SUN[0]+300),0,600);const lit=ss(-1,2.5,sf.P[1]+1+k*SUN[1]-mesh.prof[i*4]*uH);sf.lit+=(lit-sf.lit)*Math.min(1,dt*6);}
function orient(th,dt){let N=sf.N;let T=norm(sub(sf.T,N.map(v=>v*dot(sf.T,N)))),X0=norm(cross(N,T)); // X0 points down the line
  let X=norm(add(X0.map(v=>v*Math.cos(th)),T,Math.sin(th)));sf.roll+=(cl(lean*.55,-.6,.6)-sf.roll)*Math.min(1,dt*8);
  let Z=cross(X,N),Y=norm(add(N.map(v=>v*Math.cos(sf.roll)),Z,Math.sin(sf.roll)));Z=cross(X,Y);const e=1-Math.exp(-dt*14);
  sf.X=norm(sf.X?lerp3(sf.X,X,e):X);sf.Y=norm(sub(sf.Y?lerp3(sf.Y,Y,e):Y,[0,0,0]));sf.Z=norm(cross(sf.X,sf.Y));sf.Y=cross(sf.Z,sf.X);}
function airStep(dt){const a=sf.air;a.t+=dt;a.vy-=9.8*dt;a.spin+=lean*dt*4.2;sf.s+=(sf.v*.95-peel)*dt;sf.airP[0]=sf.s;sf.airP[1]+=a.vy*dt;sf.airP[2]+=a.vz*dt;sf.P=sf.airP.slice();
  sf.N=norm(lerp3(sf.N,[-.1,1,.25],dt*3));orient(.25+a.spin,dt);sf.lit=1;
  if(a.vy<0){let hit=0;for(let k=10.2;k<14.4;k+=.1){const S=Wave.surf(sf.s,k,uH);if(S.P[2]>=sf.airP[2]){hit=[k,S];break;}}
    if(!hit||sf.airP[1]<=hit[1].P[1]+.1){sf.q=hit?hit[0]:14.2;const turns=Math.abs(a.spin)/6.283,off=Math.abs(turns-Math.round(turns));sf.air=null;sf.pt=sf.th=.5;burst(sf.P,[0,3,4],60,1.3);shake=.5;wet=Math.max(wet,.5);
      if(mode==='ride'){if(off>.3&&turns>.3){sf.balance-=.55;say('Rough landing');}else{const b=Math.round(300+a.t*400+Math.round(turns)*900);ride.score+=b;say(turns>.6?Math.round(turns)*360+' air':'Air drop','+'+b);sf.v+=1.5;}if(sf.balance<=0)fall('Landed off balance');}
    }}}
function fall(why){if(mode!=='ride')return;mode='fall';fallT=0;ride.why=why;sf.vel=[1,5,5];sf.spin=[Math.random()-.5,1,Math.random()-.5];shake=1.4;wet=1;burst(sf.P,[0,6,4],120,2.4);$('hud').classList.add('off');Snd.crash();}
function fallStep(dt){fallT+=dt;sf.vel[1]-=9.8*dt;sf.P=add(sf.P,[-7*dt,sf.vel[1]*dt,sf.vel[2]*dt]);sf.s=sf.P[0];if(sf.P[1]<-.4){sf.P[1]=-.4;sf.vel[1]*=-.2;}
  const r=(v,ax,a)=>{const c=Math.cos(a),s=Math.sin(a),k=norm(ax);return add(add(v.map(x=>x*c),cross(k,v),s),k,dot(k,v)*(1-c));};for(const n of ['X','Y','Z'])sf[n]=r(sf[n],sf.spin,dt*5);
  if(fallT>1.15)under=Math.min(1,under+dt*2.6);if(fallT>2.9&&mode==='fall'){mode='done';results();}}

function wakeStep(dt){for(const w of wk){w.s-=peel*dt*.96;w.age+=dt;w.q-=5.5*dt/w.len;}wk=wk.filter(w=>w.age<4.2&&w.q>10&&w.s>-24);
  if((mode==='ride'||mode==='attract')&&!sf.air){const l=wk[wk.length-1];if(!l||Math.hypot(l.s-sf.s,(l.q-sf.q)*l.len)>.55){const S=Wave.surf(sf.s,sf.q,uH);wk.push({s:sf.s-.9,q:sf.q,age:0,len:S.len,d:(wakeD=(wakeD+.55)%420),k:.55+.4*cl(Math.abs(sf.th),0,1)});if(wk.length>NW)wk.shift();}}}
function drop(p,v,s,m,a,fine){let b=dv[drop.i=((drop.i||0)+1)%ND];Object.assign(b,{life:m,m,p:p.slice(),v,s,a,fine,sd:Math.random()*6});}
function burst(p,v,n,s){for(let i=0;i<n;i++){const r=()=>Math.random()*2-1;drop(add(p,[r()*.7,r()*.3,r()*.7]),[v[0]*Math.random()+r()*3-3,v[1]*(.4+Math.random())+r(),v[2]*Math.random()+r()*3],(.15+Math.random()*.5)*s,.7+Math.random()*.9,.55,.75);}}
function dropStep(dt){dv.forEach((b,i)=>{const o=i*8;if(b.life<=0){drops[o+4]=0;return;}b.life-=dt;b.v[1]-=8*dt;b.v[2]-=3*dt;b.p=add(b.p,b.v,dt);const L=b.life/b.m;drops.set([b.p[0],b.p[1],b.p[2],b.s*(1+1.6*(1-L)),b.a*Math.min(1,L*1.6)*Math.min(1,(1-L)*12),b.sd,b.fine,0],o);});}

// ---------- camera ----------
function camera(dt){
  const inT=ss(2,-9,sf.s),wide=cv.clientWidth/cv.clientHeight,P=sf.P,v=cl(sf.v/22,0,1);
  let off=lerp3([-9.6,2.5,6.0],[-6.0,.75,1.5],inT),look=lerp3([9,1.6,-3.2],[14,1.1,2.2],inT),fov=mixn(1.02,1.18,inT)+v*.10;
  if(mode==='attract'||mode==='done'){off=[-15,3.2,17];look=wide<1?[6,-7,-4]:[3,.2,-5];fov=.98;}
  if(mode==='fall'){off=[-10,3.5,15];look=[0,1.5,0];}
  if(sf.air){off=add(off,[-2,-1.2,2.5]);look=add(look,[-3,1,0]);}
  if(wide<1){off=add(off,[-3,.8,2]);fov+=.22;}
  let to=add(P,off);to[1]=Math.max(to[1],mode==='fall'?1.4:1.3);
  if(inT>.4&&mode!=='fall'){const S=Wave.surf(P[0]+off[0],12.5,uH);to[1]=Math.max(to[1],S.P[1]+1.1);to[2]=Math.max(to[2],S.P[2]+1.2);}
  const e=1-Math.exp(-dt*(mode==='ride'?4.6:2.2)),e2=1-Math.exp(-dt*6);
  if(!cam.ok){cam.p=to;cam.t=add(P,look);cam.ok=1;}
  cam.p=lerp3(cam.p,to,e);cam.t=lerp3(cam.t,add(P,look),e2);cam.fov=mixn(cam.fov,fov,e);
  // never let the lens dip under the face
  if(under<.1){for(let k=10.4;k<14.8;k+=.2){const S=Wave.surf(cam.p[0],k,uH),d=dot(sub(cam.p,S.P),S.N);if(Math.hypot(...sub(cam.p,S.P))<2.2&&d<.8)cam.p=add(cam.p,S.N,.8-d);}cam.p[1]=Math.max(cam.p[1],.9);}
}

// ---------- surfer rig ----------
const J=new Float32Array(17*3),arm={r:[[.8,.25,.5],[.9,.35,.2]],l:[[-.8,.3,.1],[-.8,.5,.3]]};
function rig(dt){
  const c=cl(tuck*.8+.18+(sf.air?.35:0)+Math.abs(lean)*.10,0,1),wob=Math.sin(time*5.3)*.02+Math.sin(time*8.1)*.012,un=(1-sf.balance)*.5*Math.sin(time*11);
  const set=(i,v)=>J.set(v,i*3),lz=lean*.16;
  const ankF=[.40,.10,-.02],ankB=[-.42,.10,.03];
  const hip=[-.05-.05*c,mixn(.93,.50,c)+wob,.10*c+lz*.9+un*.05];
  const yaw=.75-.25*c,f=[Math.sin(yaw),0,-Math.cos(yaw)],r=[Math.cos(yaw),0,Math.sin(yaw)];
  const bend=.18+.62*c;let sp=norm([f[0]*Math.sin(bend)+.10,Math.cos(bend),f[2]*Math.sin(bend)+lean*.30+un*.2]);
  const rr=norm(sub(r,sp.map(v=>v*dot(r,sp)))),ff=cross(sp,rr); // chest frame
  const fw=dot(ff,f)>0?ff:ff.map(v=>-v);
  const ch=add(hip,sp,.40),nk=add(hip,sp,.555);
  const hu=norm([sp[0]*.45,1,sp[2]*.45]),hd=add(add(nk,hu,.165),fw,.035);
  set(0,hip);set(1,ch);set(2,nk);set(3,hd);
  const R=add(add(hip,sp,.47),rr,.185),Lh=add(add(hip,sp,.47),rr,-.185);
  const def={r:[[.72,.05+.12*Math.sin(time*2.1),.62],[.72,.22,.55]],l:[[-.88,.02+.12*Math.sin(time*1.7+1),.12],[-.75,.42,.42]]};
  for(const s of ['r','l']){const u=Body.on&&Body.seen&&mode==='ride'&&Body.arms&&Body.arms[s];
    for(let k=0;k<2;k++){let d=def[s][k];if(u){const down=ss(-.55,-.95,u[0][1]);d=lerp3(d,u[k],mixn(.95,.35,down));}
      if(!u&&reach>.05)d=lerp3(d,[s==='r'?.3:-.3,1,.05],reach);
      if(mode==='fall'||mode==='done')d=[Math.sin(time*7+k+(s==='r'?0:2)),Math.cos(time*6+k*2),Math.sin(time*5+k)];
      arm[s][k]=norm(lerp3(arm[s][k],norm(d),1-Math.exp(-dt*14)));}}
  const w=d=>[0,1,2].map(i=>rr[i]*d[0]+(i===1?1:0)*d[1]*.6+sp[i]*d[1]*.4+fw[i]*d[2]);
  const eR=add(R,norm(w(arm.r[0])),.285),hR=add(eR,norm(w(arm.r[1])),.255),eL=add(Lh,norm(w(arm.l[0])),.285),hL=add(eL,norm(w(arm.l[1])),.255);
  set(4,R);set(5,eR);set(6,hR);set(7,Lh);set(8,eL);set(9,hL);
  const leg=(h,a,out,i)=>{const d=sub(a,h),L=Math.min(Math.hypot(...d),.875),n=norm(d),A=.44,Bn=.44,x=(L*L+A*A-Bn*Bn)/(2*L),y=Math.sqrt(Math.max(0,A*A-x*x));let o=norm(sub(out,n.map(v=>v*dot(out,n))));const kn=add(add(h,n,x),o,y);set(i,h);set(i+1,kn);set(i+2,a);};
  leg(add(hip,[.10,-.05,0]),ankF,[.75,.1,-.65],10);leg(add(hip,[-.10,-.05,0]),ankB,[-.1,.1,-1],13);
  set(16,norm(add([.92,.02,-.38],fw,.25)));
}

// ---------- draw ----------
function draw(dt){
  targets();rig(dt);
  const sk=shake*shake*.35+(sf.s<-6?.05:.012)*cl(sf.v/16,0,1),j=f=>(Math.sin(time*f)+Math.sin(time*f*1.7+1))*sk;
  const eye=add(cam.p,[j(17),j(21),j(19)]),tgt=add(cam.t,[j(13)*2,j(16)*2,0]);
  const f=norm(sub(tgt,eye)),roll=(mode==='ride'?-lean*.07:0)+j(9)*.03,r0=norm(cross(f,[0,1,0])),u0=cross(r0,f),r=add(r0.map(v=>v*Math.cos(roll)),u0,Math.sin(roll)),u=cross(r,f);
  const V=new Float32Array([r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-dot(r,eye),-dot(u,eye),dot(f,eye),1]);
  const t=Math.tan(cam.fov/2),a=W/Hh,VP=mul(persp(cam.fov,a,.15,7000),V);
  // inverse for a far-plane point only: rays from the eye
  const inv=new Float32Array([r[0]*t*a,r[1]*t*a,r[2]*t*a,0,u[0]*t,u[1]*t,u[2]*t,0,0,0,0,0,f[0]+eye[0],f[1]+eye[1],f[2]+eye[2],1]);
  const com={uVP:VP,uT:time,uH,uFlow:flow,uCam:eye,uFoamT:1,uNormT:2,uProf:3,uRt:r,uUp:u};
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbM);gl.viewport(0,0,W,Hh);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
  gl.bindVertexArray(empty);use(PR.sky,{...com,uInv:inv});gl.drawArrays(gl.TRIANGLES,0,3);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  gl.bindVertexArray(waterVAO);use(PR.water,{...com,uBoard:[...sf.P,sf.air||mode==='fall'?0:1],uBoardF:sf.X});gl.drawElements(gl.TRIANGLES,mesh.idx.length,gl.UNSIGNED_INT,0);
  if(under<.98){const M=frame(sf.X,sf.Y,sf.Z,sf.P),d=sub(eye,sf.P),loc=v=>[dot(v,sf.X),dot(v,sf.Y),dot(v,sf.Z)];gl.enable(gl.CULL_FACE);gl.cullFace(gl.FRONT);
    gl.bindVertexArray(manVAO);use(PR.man,{...com,uM:M,uCamL:loc(d),uSunL:loc(SUN),uUpL:loc([0,1,0]),uLit:sf.lit,uTube:ss(-2,-12,sf.s)});gl.uniform3fv(PR.man.u.uJ.l,J);gl.drawArrays(gl.TRIANGLES,0,36);gl.disable(gl.CULL_FACE);}
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  // wake
  if(wk.length>2){let n=0;const pts=wk.map(w=>Wave.surf(w.s,w.q,uH));for(let i=0;i<wk.length;i++){const w=wk[i],S=pts[i],A=pts[Math.max(0,i-1)].P,B=pts[Math.min(wk.length-1,i+1)].P,sd=norm(cross(sub(B,A),S.N)),wd=.16+.42*w.age**.75;
      for(const e of [-1,1]){const p=add(add(S.P,sd,e*wd),S.N,.05);wake.set([p[0],p[1],p[2],1,e,w.d,w.k*Math.min(1,(4.2-w.age)/2.6)*(i<2?0:1),w.age],n);n+=8;}}
    gl.bindBuffer(gl.ARRAY_BUFFER,wakeBuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,wake.subarray(0,n));gl.bindVertexArray(wakeVAO);use(PR.wake,com);gl.drawArrays(gl.TRIANGLE_STRIP,0,n/8);}
  gl.bindVertexArray(sprayVAO);use(PR.spray,{...com,uMode:0});gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,q>.62?3600:2200);
  gl.bindBuffer(gl.ARRAY_BUFFER,dropBuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,drops);gl.bindVertexArray(dropVAO);use(PR.spray,{...com,uMode:1});gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,ND);
  gl.disable(gl.BLEND);gl.depthMask(true);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fbM);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,fbR);gl.blitFramebuffer(0,0,W,Hh,0,0,W,Hh,gl.COLOR_BUFFER_BIT,gl.NEAREST);gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0,gl.DEPTH_ATTACHMENT]);
  gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,texC);gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,Hh);gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(empty);
  use(PR.post,{uC:4,uFoamT:1,uR:[W,Hh],uT:time%100,uSpeed:mode==='ride'?cl((sf.v-8)/12,0,1.3):0,uWet:mode==='attract'?0:ss(.25,1,wet),uUnder:under,uFade:fade});gl.drawArrays(gl.TRIANGLES,0,3);
}

// ---------- sound: filtered noise, no files ----------
const Snd=(()=>{let ac,g,lo,hi,loG,hiG,on=true;return{
  start(){if(ac){ac.resume();return;}try{ac=new (window.AudioContext||webkitAudioContext)();const b=ac.createBuffer(2,ac.sampleRate*4,ac.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);let l=0;for(let i=0;i<d.length;i++){const w=Math.random()*2-1;l=(l+.03*w)/1.03;d[i]=l*2.4+w*.12;}}
    g=ac.createGain();g.gain.value=on?.7:0;g.connect(ac.destination);const mk=(t,f)=>{const s=ac.createBufferSource();s.buffer=b;s.loop=true;const x=ac.createBiquadFilter();x.type=t;x.frequency.value=f;const y=ac.createGain();y.gain.value=0;s.connect(x);x.connect(y);y.connect(g);s.start(0,Math.random()*3);return[x,y];};[lo,loG]=mk('lowpass',260);[hi,hiG]=mk('bandpass',2400);}catch(_){ac=null;}},
  tick(){if(!ac)return;const t=ac.currentTime,near=ss(45,-15,sf.s),tb=ss(-4,-14,sf.s);lo.frequency.setTargetAtTime(under>.5?120:mixn(240,480,near),t,.15);loG.gain.setTargetAtTime(paused?0:.5+.9*near,t,.15);hi.frequency.setTargetAtTime(mixn(1500+sf.v*90,900,tb),t,.1);hiG.gain.setTargetAtTime(paused||under>.5?0:.10+.012*sf.v+.2*near,t,.1);},
  crash(){if(!ac)return;const t=ac.currentTime;loG.gain.cancelScheduledValues(t);loG.gain.setValueAtTime(3,t);},
  mute(){on=!on;if(g)g.gain.value=on?.7:0;return on;}};})();

// ---------- screens ----------
const show=id=>{for(const e of document.querySelectorAll('.screen'))e.hidden=e.id!==id;};
const msg=t=>{$('note').textContent=t;$('note').hidden=!t;};
function begin(){show('');msg('');spawn(true);mode='ride';paused=false;cam.ok=0;fade=1;wet=.3;$('hud').classList.remove('off');$('cambox').hidden=!Body.on;say('Drop in',Body.on?'Lean to steer':'Left and right steer');Snd.start();}
function results(){show('results');$('hud').classList.add('off');const sc=Math.round(ride.score),rec=sc>best;if(rec){best=sc;try{localStorage.setItem('heavywater.best',best);}catch(_){}}
  $('why').textContent=ride.why;$('final').textContent=sc.toLocaleString();$('bestline').textContent=rec?'Your best ride so far':'Best '+best.toLocaleString();
  $('rTime').textContent=ride.t.toFixed(1)+' s';$('rTube').textContent=ride.longest.toFixed(1)+' s';$('rTop').textContent=Math.round(ride.top*3.6)+' km/h';$('rAir').textContent=ride.airs;$('again').focus();}
function pause(){if(mode!=='ride')return;paused=!paused;$('paused').hidden=!paused;last=performance.now();}
async function camStart(){
  const b=$('goCam');b.disabled=true;msg('');Snd.start();
  try{await Body.start($('video'),$('bones'),s=>{
      if(s==='asking')msg('Waiting for camera permission. If the page reloads after you allow it, press the button again.');
      if(s==='loading')msg('Loading body tracking, about 12 MB the first time.');
      if(s==='calibrating'){msg('');if(mode!=='ride'){show('calib');$('cambox').hidden=false;}}
      if(s==='ready'&&mode!=='ride')begin();});}
  catch(e){console.warn(e);show(mode==='done'?'results':'title');$('cambox').hidden=true;
    msg(e.name==='NotAllowedError'?'The camera is blocked here. Open this page in Chrome or Safari and allow the camera, or play with the arrow keys.':e.name==='NotFoundError'?'No camera found. You can still play with the arrow keys or by dragging.':'Body tracking could not start ('+(e.message||e.name||'unknown error').slice(0,90)+'). You can still play with the arrow keys.');}
  b.disabled=false;
}
$('goCam').onclick=camStart;$('goKeys').onclick=()=>{if(Body.on)Body.stop();begin();};
$('again').onclick=()=>{if(Body.on){show('calib');$('cambox').hidden=false;mode='attract';spawn(false);cam.ok=0;Body.recalibrate();}else begin();};
$('toTitle').onclick=()=>{if(Body.on)Body.stop();$('cambox').hidden=true;mode='attract';spawn(false);cam.ok=0;show('title');};
$('skip').onclick=()=>{Body.stop();$('cambox').hidden=true;begin();};
$('resume').onclick=pause;$('pauseBtn').onclick=pause;$('recal').onclick=()=>Body.recalibrate();
$('mute').onclick=()=>{const on=Snd.mute();$('mute').textContent=on?'Sound on':'Sound off';$('mute').setAttribute('aria-pressed',on);};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='ride'&&!paused)pause();});

let last=performance.now(),acc=0,frames=0,hudT=0;
function hud(dt){hudT-=dt;if(hudT>0)return;hudT=.08;
  $('score').textContent=Math.round(ride.score).toLocaleString();$('speed').textContent=Math.round(sf.v*3.6);$('height').textContent=Math.round(BASE*uH*3.281);
  $('bal').style.width=sf.balance*100+'%';$('hud').classList.toggle('low',sf.balance<.4);
  $('tubeTime').textContent=ride.tubeNow>0?ride.tubeNow.toFixed(1)+' s in the tube':'';
  if(Body.on){$('leanDot').style.left=50+lean*46+'%';$('tuckBar').style.height=tuck*100+'%';$('camState').textContent=Body.state==='calibrating'?'Stand still':Body.seen?(tuck>.4?'Tucked':lean<-.25?'Leaning left':lean>.25?'Leaning right':reach>.5?'Arms up':'Centred'):'Step back into view';
    $('calBar').style.width=Body.calib*100+'%';$('calText').textContent=!Body.seen?'Step back until your head and shoulders are in the picture.':'Good. Hold still, standing tall.';}}
function tickFrame(now){
  requestAnimationFrame(tickFrame);
  let dt=Math.min(.05,(now-last)/1000);last=now;if(document.hidden)return;
  if(!paused){step(dt);fade=Math.max(0,fade-dt*1.8);}
  hud(dt);Snd.tick();draw(paused?0:dt);
  // hold a playable frame rate by trading resolution
  acc+=dt;if(++frames===45){const f=acc/45;if(f>.0235&&q>.45)q=Math.max(.45,q*.86);else if(f<.0172&&q<1&&!tickFrame.up){q=Math.min(1,q*1.08);}if(f>.0235)tickFrame.up=1;acc=frames=0;}
}
$('best').textContent=best?'Best ride '+best.toLocaleString():'';
for(let i=0;i<150;i++)step(1/60);draw(.016);$('loading').remove();show('title');requestAnimationFrame(tickFrame);
window.game={sf,Body,step,draw,begin,fall,get s(){return{mode,time,peel,uH,q,W,Hh,lean,tuck,ride,cam,sf};},set(o){if('mode' in o)mode=o.mode;if('uH' in o)uH=o.uH;if('fade' in o)fade=o.fade;if('paused' in o)paused=o.paused;},keys};
}
