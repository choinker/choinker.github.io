/* All GLSL lives here. */
const GL_HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
const vec3 SUN=normalize(vec3(.62,.40,-.74)); const vec3 SUNC=vec3(1.0,.83,.62)*4.2;
#define sat(x) clamp(x,0.,1.)
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
`;
const GL_SKY = `
uniform sampler2D uFoamT; uniform float uT;
vec3 sky(vec3 d,float full){
  float mu=dot(d,SUN),h=max(d.y,0.),m=max(mu,0.);
  vec3 c=mix(vec3(.43,.57,.69),vec3(.035,.13,.34),1.-exp(-h*3.6));
  c+=vec3(1.,.58,.27)*(.24*pow(m,5.)+.55*pow(m,24.))+vec3(1.,.80,.55)*2.6*pow(m,180.);
  vec2 p=d.xz/(h+.10);
  float n=textureLod(uFoamT,p*.030+uT*.0006,full>.5?0.:3.).g*.62+textureLod(uFoamT,p*vec2(.085,.11)-uT*.0009,full>.5?0.:3.).g*.38;
  float cov=smoothstep(.50,.70,n)*smoothstep(.015,.20,h);
  vec3 cl=mix(vec3(.86,.84,.82),vec3(.25,.32,.42),smoothstep(.54,.80,n))+vec3(1.9,1.25,.70)*pow(m,8.)*(1.-smoothstep(.52,.76,n));
  c=mix(c,cl,cov*.88);
  return c;
}
vec3 haze(vec3 d){vec3 e=normalize(vec3(d.x,.015,d.z));float m=max(dot(e,SUN),0.);return vec3(.43,.56,.67)+vec3(1.,.60,.30)*(.24*pow(m,5.)+.4*pow(m,24.));}
`;
const SH = {
quad:`#version 300 es
out vec2 v;void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,1.,1.);}`,

// ---- tiling textures, rendered once ----
foamTex: GL_HEAD+`in vec2 v;out vec4 o;
float vn(vec2 p,float P){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 #define H(a) h22(mod(i+a,P)+P*.37).x
 return mix(mix(H(vec2(0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1)),f.x),f.y);}
float fbm(vec2 u,float P){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(u*P,P);P*=2.;a*=.5;u+=.137;}return s;}
vec2 wor(vec2 u,float P){vec2 p=u*P,i=floor(p),f=fract(p);float a=9.,b=9.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),r=g+h22(mod(i+g,P)+P)-f;float d=length(r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return vec2(a,b);}
void main(){
 vec2 w=vec2(fbm(v,4.),fbm(v+.5,4.))-.5, w2=vec2(fbm(v+.21,12.),fbm(v+.71,12.))-.5;
 vec2 u=v+w*.16+w2*.05;
 float s=0.; vec2 a=wor(u,7.),b=wor(u+w2*.02,17.),c=wor(u,41.),d=wor(u,90.);
 float l1=1.-smoothstep(0.,.42,a.y-a.x),l2=1.-smoothstep(0.,.45,b.y-b.x),l3=1.-smoothstep(0.,.5,c.y-c.x);
 float big=fbm(v+.33,3.);
 float lace=l1*.36+l2*.34+l3*.20+(1.-d.x)*.10; lace=lace*.75+(big-.35)*.9;
 float bub=(1.-c.x)*.45+(1.-d.x)*.35+fbm(v,24.)*.3;
 o=vec4(sat(lace),sat((fbm(v,5.)-.2)*1.65),sat(bub),fbm(v+.4,9.));
}`,
normTex: GL_HEAD+`in vec2 v;out vec4 o;
void main(){vec2 g=vec2(0.);float h=0.;
 for(int i=0;i<64;i++){float f=float(i),k=3.*pow(1.062,f)*(.8+.4*h11(f+3.)),a=(h11(f*1.7+9.)-.5)*3.6+1.57;
  vec2 K=floor(vec2(cos(a),sin(a))*k+.5);if(dot(K,K)<1.)K=vec2(1.,3.);float L=length(K),p=6.28318*(dot(K,v)+h11(f*5.3));
  float e=exp(sin(p)-1.),amp=.085*pow(L/20.,-.12);g+=K/L*amp*e*cos(p)*1.7;h+=amp*e;}
 o=vec4(g*.5+.5,h,1.);}`,

// ---- sky ----
sky: GL_HEAD+GL_SKY+`in vec2 v;out vec4 o;uniform mat4 uInv;uniform vec3 uCam;
float ridge(float a,float s){return texture(uFoamT,vec2(a*.19+s,s)).g*.7+texture(uFoamT,vec2(a*.8+s,.3+s)).a*.22+texture(uFoamT,vec2(a*3.1,s)).a*.05;}
void main(){vec4 p=uInv*vec4(v*2.-1.,1.,1.);vec3 d=normalize(p.xyz/p.w-uCam);
 vec3 c=sky(d,1.);float mu=dot(d,SUN);c+=vec3(1.,.9,.72)*90.*smoothstep(.99985,.99996,mu);
 float a=atan(d.z,d.x);                     // a = 0 looks down the line
 for(int i=0;i<3;i++){float f=float(i);float env=smoothstep(-.30-f*.14,.12,a)*smoothstep(2.6,1.3,a);
  float h=(.035+.052*f*.55)*env*(ridge(a,.17+f*.31)*1.6-.12);
  float e=fwidth(d.y)*1.2;float m=smoothstep(h+e,h-e,d.y)*step(.0005,h);
  vec3 rock=mix(vec3(.09,.13,.13),vec3(.18,.19,.16),texture(uFoamT,vec2(a*3.,d.y*14.)).g);
  c=mix(c,mix(haze(d),rock,.16+.17*f),m);}
 c=mix(haze(d),c,smoothstep(-.004,.035,d.y));
 o=vec4(c,1.);}`,

// ---- water ----
waterV: GL_HEAD+`layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 t;layout(location=3)in vec4 m;layout(location=4)in vec2 m2;
uniform mat4 uVP;uniform float uH,uT;uniform vec2 uFlow;uniform sampler2D uFoamT;
out vec3 P,N,T;out vec4 M;out float AO,FAR;
void main(){vec3 q=vec3(p.x,p.yz*uH);float arc=m.x*uH;vec2 w=vec2(p.x+uFlow.x,arc+uFlow.y);
 vec3 nn=n;
 // swell outside the wave
 float A=m2.y*.9;vec2 D[4]=vec2[4](vec2(.02,.105),vec2(.05,.07),vec2(-.06,.12),vec2(.16,.13));
 for(int i=0;i<4;i++){float f=dot(D[i],w)+float(i)*1.7;float a=A*(.75-.16*float(i));q.y+=a*sin(f);nn.xz-=D[i]*a*cos(f);}
 // boiling whitewater
 float f=smoothstep(.62,1.,m.y);
 if(f>0.){float a=textureLod(uFoamT,w/vec2(60.,48.)+vec2(0.,uT*.02),2.).g-.45,b=textureLod(uFoamT,w/16.+vec2(uT*.05,uT*.09),2.).g-.45;q+=n*f*(a*6.5+b*2.6)*smoothstep(900.,150.,abs(p.x));}
 // ragged lip
 float lip=smoothstep(.55,.9,m.y)*m.w;q+=vec3(0.,1.,.6)*lip*(textureLod(uFoamT,w/vec2(16.,48.),2.).g-.5)*1.3;
 P=q;N=normalize(nn);T=t;M=vec4(arc,m.yzw);AO=m2.x;FAR=m2.y;gl_Position=uVP*vec4(q,1.);}`,
waterF: GL_HEAD+GL_SKY+`in vec3 P,N,T;in vec4 M;in float AO,FAR;out vec4 o;
uniform vec3 uCam;uniform vec2 uFlow;uniform float uH;uniform sampler2D uNormT,uProf;uniform vec4 uBoard;uniform vec3 uBoardF;
float crest(float s){float x=clamp(s+300.,0.,599.);int i=int(x);return mix(texelFetch(uProf,ivec2(i,0),0).x,texelFetch(uProf,ivec2(i+1,0),0).x,fract(x));}
void main(){
 vec3 V=uCam-P;float dist=length(V);V/=dist;
 vec3 n0=normalize(N);if(dot(n0,V)<0.&&dist<400.)n0=-n0;            // underside of the lip
 vec3 t0=normalize(T-n0*dot(T,n0)),s0=cross(n0,t0);
 vec2 w=vec2(P.x+uFlow.x,M.x+uFlow.y);float str=M.w;
 // surface detail: swell chop to capillary ripples
 vec2 g=(texture(uNormT,w/60.).xy-.5)*.55+(texture(uNormT,w.yx/24.+uT*.011).xy-.5).yx*.50
       +(texture(uNormT,w/7.5+vec2(uT*.03,-uT*.05)).xy-.5)*.52+(texture(uNormT,w.yx/2.5-uT*.06).xy-.5).yx*.34;
 vec2 rib=(texture(uNormT,vec2(w.x/15.,w.y/120.)).xy-.5);g+=vec2(rib.x*1.25,rib.y*.15)*str;     // long draw lines up the face
 float calm=mix(1.,.72,str);g*=calm*2.;
 vec3 n=normalize(n0-s0*g.x-t0*g.y);
 float nv=sat(dot(n,V)),rough=sat(dist/500.);
 // sun shadow cast by the wave itself
 float k=max(P.z,0.)/-SUN.z;float sh=P.z<0.?1.:smoothstep(-1.,2.5,P.y+k*SUN.y-crest(P.x+k*SUN.x)*uH);
 sh*=smoothstep(.55,.97,AO);
 if(M.z>.3)sh=max(sh,smoothstep(.2,.8,dot(n0,SUN)));
 // reflection
 vec3 R=reflect(-V,n);R.y=abs(R.y)+.02;R=normalize(R);
 float F=.02+.98*pow(1.-nv,5.)*mix(1.,.55,rough);
 vec3 refl=sky(R,0.);
 // reflections aimed back at the wall see water, not sky
 float wall=smoothstep(.0,-.5,R.z)*smoothstep(.75,.1,R.y)*smoothstep(70.,8.,P.z)*step(0.,P.z)*smoothstep(260.,60.,P.x)*smoothstep(-.1,.4,n0.y);
 refl=mix(refl,vec3(.03,.13,.15),wall*.85);refl*=mix(.35,1.,AO);
 // body colour
 float up=sat(P.y/(17.*uH));float toSun=pow(sat(dot(-V,SUN)*.5+.5),2.2);
 float mott=texture(uFoamT,vec2(w.x/24.,w.y/96.)).g;float vein=texture(uFoamT,vec2(w.x/7.5,w.y/48.)).a*.6+texture(uFoamT,vec2(w.x/2.5,w.y/30.)).a*.4;vein=smoothstep(.25,.75,vein);
 vec3 deep=mix(vec3(.002,.018,.034),vec3(.003,.040,.055),up);
 vec3 body=deep*(1.+.5*sat(n.y))+vec3(.003,.034,.036)*(.3+1.*mott)*AO;
 float slopeGlow=sat(-dot(n,SUN)*.6+.55);
 vec3 sss=vec3(.012,.215,.150)*M.z*(.25+1.5*toSun)*(.30+.75*mott+.75*vein)*(.7+1.3*slopeGlow);
 sss+=vec3(.07,.44,.27)*pow(M.z,3.)*toSun*(.25+1.1*vein);
 sss+=vec3(.005,.070,.062)*up*up*(1.-smoothstep(150.,400.,abs(P.x)))*(.4+toSun);
 body+=sss*mix(1.,.8,AO);
 // entrained bubbles below the surface near foam
 float f0=M.y;
 vec2 fa=w/vec2(20.,24.),fb=w/vec2(7.5,60.);
 vec4 A=texture(uFoamT,fa+g*.012),B=texture(uFoamT,fb+g*.01),C=texture(uFoamT,w/5.+g*.02),Dd=texture(uFoamT,w/60.);
 float pat=mix(A.r,B.r*.75+texture(uFoamT,vec2(w.x/2.5,w.y/24.)).r*.25,str);pat=mix(pat,pat*.7+C.r*.3,smoothstep(90.,20.,dist));
 float dens=f0*(.55+.9*Dd.g);dens=mix(dens,f0,smoothstep(.7,1.,f0));
 dens*=mix(1.,.55,rough*step(f0,.4));
 // trails: board shadow on the water
 vec3 bd=P-uBoard.xyz;float al=dot(bd,uBoardF);float bs=exp(-(dot(bd,bd)-al*al)*3.5-al*al*.42);body*=1.-.75*bs*uBoard.w;F*=1.-.6*bs*uBoard.w;
 float lo=1.-dens*1.12;float foam=smoothstep(lo,lo+.22,pat);float halo=smoothstep(lo-.26,lo+.2,pat);
 body+=vec3(.022,.17,.155)*halo*(.5+.3*sh)*mix(.45,1.,AO);
 vec3 col=mix(body,refl,F);
 // sun glitter
 vec3 H=normalize(V+SUN);float nh=sat(dot(n,H)),e=mix(900.,120.,sat(dist/250.));
 col+=SUNC*sh*(1.-foam)*(pow(nh,e)*(e+8.)/60.)*(.02+.98*pow(1.-sat(dot(V,H)),5.))*1.1;
 // foam: lit like snow with bubbles
 float dx=texture(uFoamT,fa+vec2(.012,0.)).b-A.b,dy=texture(uFoamT,fa+vec2(0.,.012)).b-A.b;
 float e1=texture(uFoamT,w/60.+vec2(.02,0.)).g-Dd.g,e2=texture(uFoamT,w/60.+vec2(0.,.02)).g-Dd.g;
 vec3 fn=normalize(n0-s0*(dx*.9+e1*2.6)-t0*(dy*.9+e2*2.6));
 float cav=mix(.55,1.05,smoothstep(.2,.8,A.b))*mix(.68,1.08,smoothstep(.2,.75,Dd.g));
 vec3 amb=mix(vec3(.09,.19,.25),vec3(.42,.55,.67),fn.y*.5+.5)*mix(.35,1.,AO);
 float wrap=sat((dot(fn,SUN)+.35)/1.35);
 vec3 fc=(amb+SUNC*.26*(sh*wrap+.22*toSun*(1.-sh*.5)*AO))*cav*.95;
 col=mix(col,fc,foam*mix(.72,.97,smoothstep(.3,.9,f0)));
 // air
 float fg=1.-exp(-dist/1500.);fg=max(fg,.28*smoothstep(-40.,-260.,P.x)*sat(dist/220.));
 col=mix(col,haze(-V),sat(fg));
 o=vec4(col,1.);}`,

// ---- spray ----
sprayV: GL_HEAD+`layout(location=0)in vec2 c;layout(location=1)in vec4 ip;layout(location=2)in vec4 iq;
uniform mat4 uVP;uniform vec3 uRt,uUp,uCam;uniform float uT,uH;uniform int uMode;uniform sampler2D uProf;
out vec2 uv;out vec4 K;out vec3 W;out float sd;
vec4 pr(float s){float x=clamp(s+300.,0.,599.);int i=int(x);return mix(texelFetch(uProf,ivec2(i,0),0),texelFetch(uProf,ivec2(i+1,0),0),fract(x))*uH;}
void main(){vec3 p;float sz,a,rot,fine=0.;
 if(uMode==1){p=ip.xyz;sz=ip.w;a=iq.x;rot=iq.y;sd=iq.y;fine=iq.z;}
 else{float id=float(gl_InstanceID),per=1.6+2.4*h11(id*1.3),tt=uT/per+h11(id*2.1),L=fract(tt),cy=floor(tt);
  float r1=h11(id*3.7+cy*7.1),r2=h11(id*5.3+cy*3.3),r3=h11(id*7.9+cy*1.7),r4=h11(id*9.1+cy*5.9),t=L*per;sd=r4;rot=r3*6.28+t*(r2-.5)*.8;
  float kind=mod(id,10.);
  if(kind<3.){ // plume torn off the lip by the offshore wind
   float s=mix(-46.,46.,pow(r1,1.15));s=s>0.?s*1.3:s;vec4 q=pr(s);float g=smoothstep(62.,6.,s);
   p=vec3(s,q.x,q.y)+vec3(-6.*t,(3.5+7.*r2)*t-2.3*t*t,-(6.+13.*r3)*t);sz=(.35+2.8*t)*(.6+r4);a=.62*g*smoothstep(0.,.06,L)*pow(1.-L,1.5);fine=.75*(1.-L);}
  else if(kind<4.){ // beads falling off the curtain
   float s=mix(-34.,12.,r1);vec4 q=pr(s);p=vec3(s,q.z,q.w)+vec3(-3.*t,(r2*4.)*t-4.9*t*t,(1.+4.*r3)*t);sz=.25+.9*t;a=.5*(1.-L);fine=1.;}
  else if(kind<8.){ // the lip detonating in the trough
   float s=-12.-60.*pow(r1,1.2);vec4 q=pr(max(s,-34.));float pw=smoothstep(-10.,-30.,s);
   p=vec3(s,.5,q.w-2.+7.*r4)+vec3(-5.*t,(6.+19.*r2*r2)*pw*t-4.6*t*t,(1.+8.*r3)*t);p.y=max(p.y,.6);
   sz=(1.1+3.0*t)*(.55+.9*r4);a=.80*pw*smoothstep(0.,.05,L)*pow(1.-L,1.3);fine=1.-L*1.3;}
  else if(kind<9.){ // tumbling front of the whitewater
   float s=-42.-260.*r1*r1;vec4 q=pr(max(s,-290.));p=vec3(s,q.x*(.15+.8*r2),mix(36.,4.,r2)*uH*.95)+vec3(-3.*t,3.*r3*t-1.5*t*t,3.*t);sz=2.2+4.5*r4+t;a=.42*sin(3.14*L);fine=.3;}
  else{ // hanging mist
   float s=-20.-190.*r1;p=vec3(s-4.*t,3.+22.*r2*uH,30.*r3-14.-5.*t);sz=11.+18.*r4;a=.11*sin(3.14*L);}
 }
 a*=smoothstep(sz*.35,sz*1.4+1.,distance(p,uCam));
 float cs=cos(rot),sn=sin(rot);vec2 e=c*sz;uv=c;vec2 r=mat2(cs,sn,-sn,cs)*e;
 W=p+uRt*r.x+uUp*r.y;K=vec4(rot,a,fine,sz);gl_Position=a<.004?vec4(2.,2.,2.,1.):uVP*vec4(W,1.);}`,
sprayF: GL_HEAD+GL_SKY+`in vec2 uv;in vec4 K;in vec3 W;in float sd;out vec4 o;uniform vec3 uCam;
void main(){float r=length(uv);if(r>1.)discard;
 vec2 q=uv*.16+vec2(sd*7.3,sd*3.1);float n=texture(uFoamT,q).g,n2=texture(uFoamT,q*2.7+.3).g,n3=texture(uFoamT,q*6.).a;
 float body=n*.55+n2*.3+n3*.15;
 float a=smoothstep(.95,.0,r+(.5-body)*1.9);a*=a;               // torn vapour
 float dr=0.;for(int l=0;l<3;l++){float S=5.+float(l)*5.5;vec2 g=uv*S+sd*37.,i=floor(g),f=fract(g);vec2 h=h22(i+float(l)*19.);
  float on=step(.42+.5*r,h11(dot(i,vec2(7.1,3.7))+sd*11.));dr=max(dr,on*smoothstep(.20*h.x+.06,.0,length((f-.2-.6*h)*vec2(1.,.75))));} // individual drops
 a=mix(a,a*.38+dr*.95*smoothstep(1.,.5,r),sat(K.z));
 vec3 V=normalize(W-uCam);float fs=pow(max(dot(V,SUN),0.),6.);
 vec3 c=vec3(.40,.52,.62)*(.62+.24*uv.y+.55*body)+SUNC*(.050+.26*fs)*(.6+.6*body);
 a*=K.y;float d=distance(W,uCam);c=mix(c,haze(V),1.-exp(-d/1500.));o=vec4(c*sat(a),sat(a));}`,

// ---- wake ----
wakeV: GL_HEAD+`layout(location=0)in vec4 p;layout(location=1)in vec4 q;uniform mat4 uVP;out vec4 K;out vec3 W;void main(){K=q;W=p.xyz;gl_Position=uVP*vec4(p.xyz,1.);gl_Position.z-=.0004*gl_Position.w;}`,
wakeF: GL_HEAD+GL_SKY+`in vec4 K;in vec3 W;out vec4 o;uniform vec3 uCam;
void main(){float e=1.-abs(K.x),wd=.16+.42*pow(K.w,.75);vec2 m=vec2(K.x*wd,K.y);vec4 t=texture(uFoamT,m/6.),u=texture(uFoamT,m/2.1+.4);
 float core=smoothstep(.9,.0,K.w)*smoothstep(0.,.6,e),rails=smoothstep(.0,.18,e)*smoothstep(.62,.2,e);
 float d=K.z*sat(core*.88+rails*.80+.38*smoothstep(0.,.3,e));float p=t.r*.5+u.r*.35+u.b*.15;float a=smoothstep(1.02-d,1.22-d,p+.10);
 vec3 c=vec3(.62,.73,.80)*(.62+.5*u.b);o=vec4(c*a,a)*.9;}`,

// ---- surfer and board: a signed distance field posed from the player's joints ----
manV: GL_HEAD+`layout(location=0)in vec3 p;uniform mat4 uVP,uM;out vec3 L;void main(){L=p;gl_Position=uVP*uM*vec4(p,1.);}`,
manF: GL_HEAD+GL_SKY+`in vec3 L;out vec4 o;uniform mat4 uVP,uM;uniform vec3 uCamL,uSunL,uUpL,uJ[17];uniform float uLit,uTube;
// 0 pelvis 1 chest 2 neck 3 head 4 shR 5 elR 6 haR 7 shL 8 elL 9 haL 10 hipR 11 knR 12 anR 13 hipL 14 knL 15 anL 16 face dir
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float cone(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 q=p-a,d=b-a;float h=sat(dot(q,d)/dot(d,d));return length(q-d*h)-mix(r1,r2,h);}
float muscle(vec3 p,vec3 a,vec3 b,float r1,float r2,float bulge){vec3 q=p-a,d=b-a;float h=sat(dot(q,d)/dot(d,d));return length(q-d*h)-mix(r1,r2,h)-bulge*sin(3.14*min(h*1.35,1.));}
float board(vec3 p){float x=p.x/1.55;float ax=abs(x);float w=.275*pow(max(1.-pow(ax,x>0.?2.1:2.7),0.),.62);
 float r=.16*pow(max(x,0.),2.6)+.05*pow(max(-x,0.),2.);vec3 q=vec3(max(abs(p.x)-1.52,0.),p.y-r-.02,p.z);
 float th=.036*(1.-.55*ax*ax);float dz=max(abs(q.z)-w+.02,0.);float d=length(vec3(q.x,max(abs(q.y)-th*.4,0.),dz))-th*.55;
 vec3 f=p-vec3(-1.22,-.09,0.);f.z=abs(f.z)-.12*step(-1.3,p.x);float fin=max(length(f.xy*vec2(1.,.8))-.09,abs(f.z)-.006);return min(d*.7,fin*.8);}
vec2 map(vec3 p){
 float bd=board(p);vec2 r=vec2(bd,1.);
 float bb=length(p-uJ[0]*.5-uJ[1]*.5)-1.35;if(bb>.3)return vec2(min(bd,bb),1.);
 vec3 cr=normalize(uJ[4]-uJ[7]),sp=normalize(uJ[2]-uJ[0]);
 vec3 mid=mix(uJ[0],uJ[1],.45);
 float t=cone(p,uJ[0]-cr*.055,uJ[0]+cr*.055,.115,.115);
 t=smin(t,cone(p,mid-cr*.04,mid+cr*.04,.105,.105),.10);
 t=smin(t,cone(p,uJ[1]-cr*.085,uJ[1]+cr*.085,.125,.125),.12);
 t=smin(t,cone(p,uJ[7],uJ[4],.068,.068),.09);
 t=smin(t,cone(p,uJ[1]+sp*.08,uJ[2],.085,.055),.06);
 float a=muscle(p,uJ[4],uJ[5],.056,.040,.010);a=smin(a,muscle(p,uJ[5],uJ[6],.041,.026,.009),.03);
 float b=muscle(p,uJ[7],uJ[8],.056,.040,.010);b=smin(b,muscle(p,uJ[8],uJ[9],.041,.026,.009),.03);
 float l=muscle(p,uJ[10],uJ[11],.088,.058,.012);l=smin(l,muscle(p,uJ[11],uJ[12],.056,.036,.017),.035);
 float m=muscle(p,uJ[13],uJ[14],.088,.058,.012);m=smin(m,muscle(p,uJ[14],uJ[15],.056,.036,.017),.035);
 float suit=smin(smin(t,min(a,b),.05),min(l,m),.07);
 if(suit<r.x)r=vec2(suit,2.);
 float vest=t-.020;vest=max(vest,-dot(p-mix(uJ[0],uJ[1],.18),sp));vest=max(vest,dot(p-uJ[1],sp)-.15);vest=max(vest,abs(dot(p-uJ[1],cr))-.165);
 if(vest<r.x)r=vec2(vest,3.);
 // hands, feet, head
 vec3 fr=normalize(uJ[6]-uJ[5]),fl=normalize(uJ[9]-uJ[8]);
 float sk=min(cone(p,uJ[6],uJ[6]+fr*.10,.034,.020),cone(p,uJ[9],uJ[9]+fl*.10,.034,.020));
 vec3 toe=vec3(.05,-.015,-.17);
 sk=min(sk,min(cone(p,uJ[12]+vec3(0.,-.02,.04),uJ[12]+toe,.038,.024),cone(p,uJ[15]+vec3(0.,-.02,.04),uJ[15]+toe*vec3(-.4,1.,1.),.038,.024)));
 vec3 fd=normalize(uJ[16]),hu=normalize(uJ[3]-uJ[2]),hp=p-uJ[3];
 float hd=length(vec3(dot(hp,cross(fd,hu))*1.18,dot(hp,hu)*.88,dot(hp,fd)))-.103;
 hd=smin(hd,length(hp-fd*.035+hu*.065)-.058,.06);hd=smin(hd,length(hp-fd*.112+hu*.012)-.012,.03);
 sk=min(sk,smin(hd,cone(p,uJ[2]-hu*.04,uJ[3]-hu*.05,.052,.050),.03));
 if(sk<r.x)r=vec2(sk,4.);
 float hair=length(vec3(dot(hp,cross(fd,hu))*1.12,dot(hp-hu*.012,hu)*.9,dot(hp+fd*.02,fd)))-.113;
 hair=max(hair,dot(hp,fd)*.9-dot(hp,hu)*.9-.018);hair=smin(hair,length(hp+fd*.085+hu*.065)-.045,.05);
 hair+=.006*sin(p.x*70.+p.y*30.)*sin(p.z*80.);
 if(hair<r.x)r=vec2(hair,5.);
 return r;}
void main(){vec3 ro=uCamL,rd=normalize(L-uCamL);float t=max(length(L-uCamL)-4.6,.02);vec2 h=vec2(1.,0.);
 // start at the near side of the box
 vec3 m=1./rd,n1=(vec3(-1.9,-.5,-1.7)-ro)*m,n2=(vec3(1.9,2.6,1.7)-ro)*m,a=min(n1,n2),b=max(n1,n2);t=max(max(a.x,max(a.y,a.z)),.02);float te=min(b.x,min(b.y,b.z));
 bool hit=false;float px=t*.0006;
 for(int i=0;i<80;i++){h=map(ro+rd*t);if(h.x<max(.0012,px)){hit=true;break;}t+=h.x*.92;if(t>te)break;}
 if(!hit)discard;
 vec3 p=ro+rd*t;vec2 e=vec2(.0025,0.);
 vec3 n=normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));
 float ao=sat(map(p+n*.12).x/.12)*.5+sat(map(p+n*.04).x/.04)*.5;ao=.3+.7*ao;
 float sh=1.,st=.03;for(int i=0;i<18;i++){float d=map(p+uSunL*st).x;sh=min(sh,10.*d/st);st+=clamp(d,.03,.2);if(sh<.02||st>1.6)break;}sh=sat(sh);
 vec3 alb;float gl=.04,sp=40.;
 if(h.y<1.5){alb=vec3(.86,.85,.80);float x=p.x;alb=mix(alb,vec3(.80,.10,.045),step(.55,x)-step(.62,x)+step(.70,x));if(abs(p.z)<.006)alb*=.35;if(x<-.62&&x>-1.2&&abs(p.z)<.17)alb=vec3(.05);if(p.y<-.02+.1*max(x,0.))alb*=.8;gl=.06;sp=220.;}
 else if(h.y<2.5){alb=vec3(.013,.015,.018);gl=.05;sp=46.;}
 else if(h.y<3.5){alb=vec3(.78,.075,.03);float y=dot(p-uJ[1],normalize(uJ[2]-uJ[0]));if(abs(y+.02)<.010||abs(y+.16)<.010)alb=vec3(.02);gl=.045;sp=50.;}
 else if(h.y<4.5){alb=vec3(.46,.24,.145);gl=.05;sp=36.;}
 else{alb=vec3(.055,.030,.016);gl=.06;sp=24.;}
 float up=dot(n,uUpL)*.5+.5;
 vec3 amb=mix(vec3(.05,.17,.18),vec3(.46,.58,.70),up)*mix(1.,.55,uTube);
 float nl=sat(dot(n,uSunL));vec3 c=alb*(amb*ao*1.15+SUNC*nl*sh*.55*uLit);
 vec3 H=normalize(uSunL-rd);float fr=pow(1.-sat(dot(n,-rd)),4.);
 c+=SUNC*gl*2.2*pow(sat(dot(n,H)),sp)*sh*uLit*sp*.02;
 c+=mix(vec3(.08,.20,.22),vec3(.62,.74,.86),up)*(gl*.6+fr*.42)*ao;
 c+=SUNC*.10*pow(1.-sat(dot(n,-rd)),3.)*sat(dot(rd,uSunL)*.5+.5)*(.25+.75*uLit);
 vec4 q=uVP*uM*vec4(p,1.);gl_FragDepth=q.z/q.w*.5+.5;o=vec4(c,1.);}`,

// ---- lens and grade ----
post: GL_HEAD+`in vec2 v;out vec4 o;uniform sampler2D uC,uFoamT;uniform vec2 uR;uniform float uT,uSpeed,uWet,uUnder,uFade;
vec3 aces(vec3 x){return sat((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14));}
void main(){vec2 u=v,d=v-.5;float as=uR.x/uR.y;
 float lens=0.;if(uWet>.01){ // droplets on the housing glass
  for(int l=0;l<2;l++){float S=l==0?7.:15.;vec2 g=vec2(v.x*as,v.y)*S;g.y+=uT*(l==0?.12:.05);vec2 i=floor(g),f=fract(g)-.5;vec2 r=h22(i+float(l)*31.);
   float R=.10+.26*r.x*r.y;vec2 q=f-(r-.5)*.5;q.y*=.8;float k=length(q)/R;float on=step(1.-uWet*.34,h11(dot(i,vec2(3.1,17.7))));if(k<1.){u-=q/S*on*.75*(1.-k*k);lens+=on*(1.-k*k)*(.05+.10*smoothstep(-.2,.6,q.y/R));}}}
 if(uUnder>0.){vec2 z=texture(uFoamT,v*.4+vec2(uT*.03,-uT*.06)).ga-.5;u+=z*.10*uUnder;}
 vec3 c=vec3(0.);float bl=uSpeed*.035*dot(d,d)*2.;float j=h22(gl_FragCoord.xy+fract(uT)*91.).x;
 for(int i=0;i<6;i++){float t=(float(i)+j)/6.;vec2 q=u-d*bl*t*2.;c+=textureLod(uC,q,0.).rgb;}c/=6.;
 vec3 b=vec3(0.);for(int i=3;i<7;i++){float L=exp2(float(i));vec2 px=L/uR*.75;
  b+=min(textureLod(uC,u+px*vec2(1,1),float(i)).rgb+textureLod(uC,u+px*vec2(-1,1),float(i)).rgb+textureLod(uC,u+px*vec2(1,-1),float(i)).rgb+textureLod(uC,u-px,float(i)).rgb,vec3(24.))*.0625;}
 c=mix(c,b,.09+lens*2.);
 c=mix(c,vec3(.02,.16,.17)*(1.2-v.y*-.6)+c*vec3(.05,.22,.2)+vec3(.35,.5,.5)*pow(texture(uFoamT,v*vec2(as,1.)*.7+vec2(uT*.05,uT*-.16)).r,3.)*.5,uUnder);
 c=aces(c*1.02);c=mix(c,c*c*(3.-2.*c),.30);c=max(mix(vec3(dot(c,vec3(.25,.6,.15))),c,1.12),0.);c*=1.-.55*dot(d,d)*1.3;
 c=pow(c,vec3(1./2.2));c+=(h22(gl_FragCoord.xy+fract(uT*7.)*113.).x-.5)*.022;
 o=vec4(c*(1.-uFade),1.);}`
};
