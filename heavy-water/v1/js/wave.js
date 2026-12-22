/* The wave: one static surface in a frame that travels with the breaking point.
   s = metres along the crest (0 = where the lip starts to throw, + = open face ahead)
   q = 0..15 across the wave: back, crest(4), lip tip(7), ceiling(10), face(11,12), trough(13), flats(15)
   Water streams through this shape; the shader does that part. */
const Wave = (() => {
  const BASE = 17; // metres, trough to crest at scale 1
  const back = [[-6,0],[-3.5,.12],[-1.9,.5],[-.8,.88]];
  const shoulder = [...back,[0,1],[.12,.995],[.25,.975],[.38,.945],[.5,.905],[.63,.86],[.78,.79],[1.2,.55],[1.7,.29],[2.5,.07],[3.9,0],[6,0]];
  const steep = [[-6,0],[-3.3,.12],[-1.7,.5],[-.65,.88],[0,1],[.1,1.0],[.18,.985],[.25,.95],[.29,.91],[.32,.86],[.36,.77],[.5,.48],[.82,.19],[1.45,.0],[2.9,-.03],[6,0]];
  const throwing = [[-6,0],[-3.3,.12],[-1.6,.5],[-.6,.88],[0,1],[.32,1.02],[.62,.95],[.86,.76],[.7,.83],[.48,.87],[.24,.8],[.17,.48],[.42,.16],[.98,-.02],[2.8,-.03],[6,0]];
  const barrel = [[-6,0],[-3.3,.12],[-1.6,.48],[-.6,.84],[0,.97],[.55,.95],[1.08,.64],[1.38,-.03],[1.24,.36],[.92,.7],[.4,.83],[.02,.47],[.24,.12],[.75,-.02],[2.8,0],[6,0]];
  const foam = [[-6,0],[-3.4,.1],[-1.8,.33],[-.7,.55],[0,.64],[.4,.65],[.8,.6],[1.15,.5],[1.4,.41],[1.6,.33],[1.8,.25],[2.0,.18],[2.2,.12],[2.5,.05],[3.4,0],[6,0]];
  const mix = (a,b,t) => a.map((p,i)=>[p[0]+(b[i][0]-p[0])*t, p[1]+(b[i][1]-p[1])*t]);
  const sc = (a,h,w=h) => a.map(p=>[p[0]*w*BASE, p[1]*h*BASE]);
  const keys = [
    [-3000, sc(foam,.2,.6)], [-700, sc(foam,.35,.8)], [-150, sc(foam,.75,.95)], [-60, sc(foam,1)],
    [-36, sc(mix(barrel,foam,.12),1)], [-20, sc(barrel,1.02)], [-9, sc(mix(throwing,barrel,.72),1.03)],
    [2, sc(throwing,1.02)], [14, sc(steep,1)], [36, sc(mix(steep,shoulder,.18),.97)], [85, sc(mix(steep,shoulder,.6),.82,.9)],
    [170, sc(shoulder,.58,.85)], [420, sc(shoulder,.36,.8)], [3000, sc(shoulder,.15,.8)]];
  const K = keys.length;
  function ctrl(s, i, out) { // Hermite across the keyframes
    let k = 0; while (k < K-2 && s > keys[k+1][0]) k++;
    const s0=keys[k][0], s1=keys[k+1][0], h=s1-s0, t=Math.max(0,Math.min(1,(s-s0)/h));
    const a=keys[Math.max(0,k-1)], b=keys[k], c=keys[k+1], d=keys[Math.min(K-1,k+2)];
    for (let j=0;j<2;j++) {
      const p0=b[1][i][j], p1=c[1][i][j], m=(p1-p0)/h;
      const ml=k>0?(p0-a[1][i][j])/(s0-a[0]):m, mr=k<K-2?(d[1][i][j]-p1)/(d[0]-s1):m;
      const lim=(x,y)=>x*y<=0?0:2*x*y/(x+y);
      const m0=lim(ml,m)*h, m1=lim(m,mr)*h, t2=t*t, t3=t2*t;
      out[j]=p0*(2*t3-3*t2+1)+m0*(t3-2*t2+t)+p1*(3*t2-2*t3)+m1*(t3-t2);
    }
    // gentle bowl: the wall ahead bends towards shore
    if (s>0) out[0] += 9*Math.exp(-(((s-75)/45)**2));
    return out;
  }
  const c0=[0,0],c1=[0,0],c2=[0,0],c3=[0,0];
  function spline(s,q,out) { // centripetal Catmull-Rom
    q=Math.max(0,Math.min(14.9999,q)); const i=q|0, u=q-i;
    ctrl(s,i,c1); ctrl(s,i+1,c2);
    if (i>0) ctrl(s,i-1,c0); else {c0[0]=2*c1[0]-c2[0]; c0[1]=2*c1[1]-c2[1];}
    if (i<14) ctrl(s,i+2,c3); else {c3[0]=2*c2[0]-c1[0]; c3[1]=2*c2[1]-c1[1];}
    const k=(a,b)=>Math.max(1e-3,Math.sqrt(Math.hypot(a[0]-b[0],a[1]-b[1])));
    const t1=k(c0,c1), t2=t1+k(c1,c2), t3=t2+k(c2,c3), t=t1+(t2-t1)*u;
    for (let j=0;j<2;j++) {
      const A1=(c0[j]*(t1-t)+c1[j]*t)/t1, A2=(c1[j]*(t2-t)+c2[j]*(t-t1))/(t2-t1), A3=(c2[j]*(t3-t)+c3[j]*(t-t2))/(t3-t2);
      const B1=(A1*(t2-t)+A2*t)/t2, B2=(A2*(t3-t)+A3*(t-t1))/(t3-t1);
      out[j]=(B1*(t2-t)+B2*(t-t1))/(t2-t1);
    }
    return out;
  }
  const o=[0,0],oa=[0,0],ob=[0,0];
  // position, normal, downhill tangent and metres-per-q at a point, at wave scale H
  function surf(s,q,H=1) {
    spline(s,q,o); spline(s,q+.04,oa); spline(s+.4,q,ob);
    const P=[s,o[1]*H,o[0]*H];
    const tz=(oa[0]-o[0])*H, ty=(oa[1]-o[1])*H, L=Math.hypot(tz,ty)||1e-4;
    const T=[0,ty/L,tz/L], S=[.4,(ob[1]-o[1])*H,(ob[0]-o[0])*H];
    let N=[T[1]*S[2]-T[2]*S[1], T[2]*S[0]-T[0]*S[2], T[0]*S[1]-T[1]*S[0]]; // T x S, up when flat
    const n=Math.hypot(...N); N=N.map(v=>v/n);
    return {P,N,T,len:L/.04};
  }
  const ss=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x);};
  function build() {
    const cols=[]; for(let i=48;i>0;i--)cols.push(-80-2900*(i/48)**2.6); for(let s=-80;s<=90;s+=1)cols.push(s); for(let i=1;i<=48;i++)cols.push(90+2900*(i/48)**2.6);
    const rows=[]; for(let i=20;i>0;i--)rows.push(-((i/20)**2.4)); 
    for(let i=0;i<=15*12;i++)rows.push(i/12); const inner=rows.length; for(let i=1;i<=26;i++)rows.push(15+(i/26)**2.4);
    const nc=cols.length,nr=rows.length,F=15,v=new Float32Array(nc*nr*F);
    cols.forEach((s,c)=>{
      const line=rows.map(q=>{ if(q<0){spline(s,0,o);return[o[0]+q*2900,o[1]];} if(q>15){spline(s,15,o);return[o[0]+(q-15)*2900,o[1]];} spline(s,q,o);return[o[0],o[1]];});
      const arc=[0]; for(let r=1;r<nr;r++)arc[r]=arc[r-1]+Math.hypot(line[r][0]-line[r-1][0],line[r][1]-line[r-1][1]);
      const a0=arc[20+13*12];
      rows.forEach((q,r)=>{
        const k=(c*nr+r)*F; const y=line[r][1];
        v[k]=s; v[k+1]=y; v[k+2]=line[r][0]; v[k+9]=arc[r]-a0;
        // foam density
        const broken=ss(-34,-62,s), old=1-.45*ss(-140,-700,s);
        let f=.16;                                             // drifting patches
        f=Math.max(f, (q>9.5&&q<13.6? .30-.05*Math.abs(q-12):0)*ss(120,20,s)); // streaks drawn up the face
        f=Math.max(f, broken*old*ss(2.2,4.2,q)*ss(14.75,13.7,q)); // whitewater
        f=Math.max(f, broken*.6*ss(16,14,q));
        f=Math.max(f, .55*broken*ss(.3,3,q)*ss(9,4,q));
        f=Math.max(f, ss(24,2,s)*Math.exp(-(((q-7)/1.1)**2))*.74);       // lip edge
        f=Math.max(f, ss(2,-14,s)*.36*Math.exp(-(((q-5.8)/1.5)**2)));   // outside of the curtain
        f=Math.max(f, ss(-4,-22,s)*Math.exp(-(((line[r][0]-24)/7)**2))*(q>12.8?1:0)); // landing zone
        f=Math.max(f, ss(-16,-40,s)*.75*(q>9?1:0)*ss(15.5,13.5,q));     // foam ball inside
        v[k+10]=f;
        // how thin the water is (glow)
        let th=ss(.35,1,y/(BASE*1.0))*.55*ss(200,40,s)*ss(3.0,4.4,q);
        th=Math.max(th, ss(16,-6,s)*ss(4.4,6,q)*ss(11.6,9.4,q)*1.0);
        v[k+11]=th*(1-broken);
        v[k+12]=ss(9,10.5,q)*ss(13.6,12.2,q)*(1-broken)+ss(4,5.5,q)*ss(9.5,8.5,q)*ss(20,0,s)*(1-broken); // stretch
        v[k+13]=1-.62*ss(8,-14,s)*ss(8,9.5,q)*ss(13.6,12.4,q)*(1-broken); // occlusion in the tube
        v[k+14]=Math.max(ss(3,0,q),ss(14,16,q),ss(110,300,Math.abs(s)));
      });
    });
    const g=(c,r,j)=>v[(Math.max(0,Math.min(nc-1,c))*nr+Math.max(0,Math.min(nr-1,r)))*F+j];
    for(let c=0;c<nc;c++)for(let r=0;r<nr;r++){
      const k=(c*nr+r)*F, t=[0,1,2].map(j=>g(c,r+1,j)-g(c,r-1,j)), s=[0,1,2].map(j=>g(c+1,r,j)-g(c-1,r,j));
      const tl=Math.hypot(...t)||1; const n=[t[1]*s[2]-t[2]*s[1],t[2]*s[0]-t[0]*s[2],t[0]*s[1]-t[1]*s[0]],nl=Math.hypot(...n)||1;
      for(let j=0;j<3;j++){v[k+3+j]=n[j]/nl;v[k+6+j]=t[j]/tl;}
    }
    const idx=new Uint32Array((nc-1)*(nr-1)*6);let m=0;
    for(let c=0;c<nc-1;c++)for(let r=0;r<nr-1;r++){const a=c*nr+r,b=a+nr;idx.set([a,b,a+1,a+1,b,b+1],m);m+=6;}
    // crest and lip-tip positions along s, for shadows and spray (s = -300..300)
    const prof=new Float32Array(601*4);
    for(let i=0;i<=600;i++){const s=i-300;ctrl(s,4,o);ctrl(s,s<20?7:5,oa);prof.set([o[1],o[0],oa[1],oa[0]],i*4);}
    return{v,idx,prof,floats:F};
  }
  return{BASE,surf,build,ss};
})();
