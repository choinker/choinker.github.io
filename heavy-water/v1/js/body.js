/* Camera -> body landmarks -> {lean, tuck, arms, reach}. Video never leaves this page. */
const Body = (() => {
  const B = { on:false, seen:false, lean:0, tuck:0, reach:false, hop:0, arms:null, state:'off', calib:0 };
  let video, stream, pose, busy=false, base=null, timer=0, lastSeen=0, prevY=0, prevT=0, hold=[], canvas, onState=()=>{};
  const url = f => new URL('../pose/'+f, document.baseURI).href;
  const set = (s,msg) => { B.state=s; onState(s,msg); };
  const loadScript = src => new Promise((ok,no)=>{const e=document.createElement('script');e.src=src;e.onload=ok;e.onerror=()=>no(new Error('load '+src));document.head.append(e);});

  async function start(v, c, cb) {
    video=v; canvas=c; onState=cb||onState;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('No camera API'),{name:'NotFoundError'});
    set('asking');
    stream = await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:30},facingMode:'user'}});
    try {
      video.srcObject=stream; await video.play();
      set('loading');
      if (!pose) {
        if (!window.Pose) await loadScript(url('pose.js'));
        pose = new Pose({locateFile:url});
        pose.setOptions({modelComplexity:0,smoothLandmarks:true,enableSegmentation:false,minDetectionConfidence:.5,minTrackingConfidence:.5});
        pose.onResults(results);
        await pose.initialize();
      }
      B.on=true; recalibrate(); loop();
    } catch(e) { stop(); throw e; }
  }
  function stop(){ B.on=false; B.seen=false; clearTimeout(timer); if(stream)stream.getTracks().forEach(t=>t.stop()); stream=null; if(video)video.srcObject=null; B.arms=null; B.lean=B.tuck=0; set('off'); }
  function recalibrate(){ base=null; hold=[]; B.calib=0; set('calibrating'); }
  async function loop(){
    if(!B.on)return;
    const t0=performance.now();
    if(!busy && video.readyState>=2){ busy=true; try{ await pose.send({image:video}); }catch(e){ console.warn('pose',e); } busy=false; }
    if(B.on) timer=setTimeout(loop, Math.max(8, 42-(performance.now()-t0)));
  }
  const cl=(x,a,b)=>Math.max(a,Math.min(b,x));
  function results(r){ feed(r.poseLandmarks, r.poseWorldLandmarks, performance.now()/1000); }

  // Separate from the camera so it can be checked with made-up landmarks.
  function feed(L, W, now) {
    draw(L);
    const vis=i=>L&&L[i]&&(L[i].visibility??1)>.5;
    if(!L||!vis(11)||!vis(12)){ if(now-lastSeen>.6){B.seen=false;B.reach=false;B.lean*=.8;B.tuck*=.8;} return; }
    lastSeen=now; B.seen=true;
    const asp=4/3*((video&&video.videoWidth)?(video.videoWidth/video.videoHeight)/(4/3):1);
    const p=i=>[L[i].x*asp,L[i].y], mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
    const sL=p(11),sR=p(12),sm=mid(sL,sR),nose=p(0),hips=vis(23)&&vis(24)&&L[23].y<1.02?mid(p(23),p(24)):null;
    const head=vis(0)?nose:[sm[0],sm[1]-.2];
    const width=Math.hypot(sL[0]-sR[0],sL[1]-sR[1]), unit=Math.max(width,Math.hypot(sm[0]-head[0],sm[1]-head[1])*1.25);
    const tilt=Math.atan2(sL[1]-sR[1],Math.max(.02,Math.abs(sL[0]-sR[0]))); // + when the player's own left side drops
    if(!base){ // stand still for a moment
      hold.push([sm[0],sm[1],unit,now,tilt]); while(hold.length&&now-hold[0][3]>1.5)hold.shift();
      const a=hold.reduce((s,h)=>[s[0]+h[0],s[1]+h[1],s[2]+h[2],s[3]+h[4]],[0,0,0,0]).map(v=>v/hold.length);
      const still=hold.every(h=>Math.hypot(h[0]-a[0],h[1]-a[1])<a[2]*.22);
      B.calib=still?cl((now-hold[0][3])/1.25,0,1):0; if(!still)hold=hold.slice(-2);
      if(B.calib>=1&&hold.length>5){ base={x:a[0],y:a[1],u:a[2],tilt:cl(a[3],-.2,.2)}; prevY=0; set('ready'); }
      return;
    }
    // Lean is the tilt of the torso plus how far the shoulders have moved sideways.
    const dx=(sm[0]-base.x)/base.u;                 // image right = player's left
    let ang=(tilt-base.tilt)*.9; if(hips) ang=ang*.4+Math.atan2(sm[0]-hips[0],Math.max(.05,hips[1]-sm[1]))*1.3;
    let lean=-(dx*.85+ang*1.05); const dead=.09; lean=Math.sign(lean)*Math.max(0,Math.abs(lean)-dead)/(.72-dead);
    const drop=(sm[1]-base.y)/base.u;
    const tuck=cl((drop-.10)/.55,0,1);
    const vy=prevT?(prevY-drop)/Math.max(.02,now-prevT):0; if(vy>2.1&&B.tuck>.3)B.hop=now; prevY=drop; prevT=now;
    B.lean+=(cl(lean,-1,1)-B.lean)*.55; B.tuck+=(tuck-B.tuck)*.55;
    B.reach=vis(15)&&vis(16)&&L[15].y<head[1]-.02&&L[16].y<head[1]-.02;
    // very slow drift correction, only near neutral
    if(Math.abs(B.lean)<.25&&B.tuck<.15){base.x+=(sm[0]-base.x)*.004;base.y+=(sm[1]-base.y)*.004;}
    // arm directions in the player's own frame: right, up, forward
    const w=W&&W.length?W:L, dir=(a,b)=>{const v=[-(w[b].x-w[a].x),-(w[b].y-w[a].y),-(w[b].z-w[a].z)*.7],n=Math.hypot(...v)||1;return v.map(x=>x/n);};
    B.arms={r:vis(14)?[dir(12,14),vis(16)?dir(14,16):dir(12,14)]:null, l:vis(13)?[dir(11,13),vis(15)?dir(13,15):dir(11,13)]:null};
  }
  const bones=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];
  function draw(L){
    if(!canvas)return; const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height; g.clearRect(0,0,w,h); if(!L)return;
    const ok=i=>(L[i].visibility??1)>.4; g.lineCap='round';
    for(const [c,lw] of [['rgba(4,24,28,.65)',7],['#fff',3]]){g.strokeStyle=c;g.lineWidth=lw;g.beginPath();for(const [a,b] of bones)if(ok(a)&&ok(b)){g.moveTo(L[a].x*w,L[a].y*h);g.lineTo(L[b].x*w,L[b].y*h);}
      if(ok(0)){const r=Math.abs(L[11].x-L[12].x)*w*.26+4;g.moveTo(L[0].x*w+r,L[0].y*h);g.arc(L[0].x*w,L[0].y*h,r,0,7);}g.stroke();}
  }
  return Object.assign(B,{start,stop,recalibrate,feed});
})();
