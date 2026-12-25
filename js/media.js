'use strict';
/* ───────── Work in the background ─────────
   Two things need a look at the footage first: playing backwards (`back`: browsers only play forwards, so the preview gets a small copy
   that is already turned around) and stabilizing (`shake`: how the camera moved). Each clip keeps a list of the stretches that are done.
   The export always reads the clip itself. */
const NEEDS={shake:g=>g.steady>0&&!(media.get(g.mid)||{}).kind,back:g=>g.rev&&!g.hold},span=g=>[g.in,g.in+(g.hold?0:g.dur*g.speed)],LOOKING={shake:'Looking at how the camera shakes',back:'Getting it ready to play smoothly'};
const found=(g,kind)=>{const m=media.get(g.mid),[a,b]=span(g);return m&&m[kind]&&m[kind].find(e=>e.a<=a+.02&&e.b>=b-.02)};
const missing=kind=>[...P.segs,...P.layers.filter(g=>g.lane==='v')].filter(g=>{const m=media.get(g.mid);return m&&!m.kind&&NEEDS[kind](g)&&!found(g,kind)&&!(m.gaveUp&&m.gaveUp[kind])});
let chore=null,tendT=0;
function tend(){
  if(chore)return;let g=null,kind=null;for(const k in NEEDS){const a=missing(k);if(a.length){g=a.find(g=>g.id===sel)||a[0];kind=k;break}}if(!g){choreInfo();return}
  const m=media.get(g.mid);let[a,b]=span(g);a-=2;b+=2;for(let grew=true;grew;){grew=false;for(const e of[...(m[kind]||[]),...missing(kind).filter(q=>q.mid===m.id).map(q=>{const[a,b]=span(q);return{a,b}})])if(e.a<b&&e.b>a&&(e.a<a||e.b>b)){a=Math.min(a,e.a);b=Math.max(b,e.b);grew=true}}
  a=Math.max(0,a);b=Math.min(m.dur,b);const me=chore={mid:m.id,kind,p:0},alive=()=>media.get(m.id)===m&&!gone;choreInfo();
  me.done=(async()=>{
    try{const e=await(kind==='back'?turnAround:watchShake)(m,a,b,p=>{me.p=p;choreInfo()},alive);if(e){const old=(m[kind]||[]).filter(o=>o.a>=e.a-.01&&o.b<=e.b+.01);m[kind]=[...(m[kind]||[]).filter(o=>!old.includes(o)),e];for(const o of old)if(o.url)setTimeout(()=>URL.revokeObjectURL(o.url),20000);if(kind==='shake')keepShake()}}
    catch(x){console.warn(kind,m.name,x);if(alive()){m.gaveUp={...m.gaveUp,[kind]:true};if(kind==='shake')toast(`Scrublane couldn't stabilize ${m.name}.`,7000)}}
    chore=null;choreInfo();if(!playing)paint();clearTimeout(tendT);tendT=setTimeout(tend)})()}
function choreInfo(){const e=$('choreInfo'),g=layer(sel)||P.segs.find(g=>g.id===sel);if(!e||!g)return;const k=Object.keys(NEEDS).find(k=>NEEDS[k](g)&&!found(g,k)),t=k&&!(media.get(g.mid).gaveUp||{})[k]?`${LOOKING[k]}${chore&&chore.kind===k&&chore.mid===g.mid?`, ${Math.round(chore.p*100)}%`:''}`:g.steady&&found(g,'shake')?`Zoomed in ${Math.round((fixOf(found(g,'shake'),g.steady,media.get(g.mid)).z-1)*100)}% to keep the edges out of view.`:'';e.hidden=!t;e.textContent=t}
const shakes=()=>Object.fromEntries([...media.values()].filter(m=>m.shake).map(m=>[m.id,m.shake]));
async function keepShake(){if(!onDisk||gone)return;try{const s=(await db()).transaction('edits','readwrite').objectStore('edits'),e=await wrap(s.get(pid));if(e)s.put({...e,shake:shakes()})}catch(e){console.warn('shake',e)}} // so it doesn't have to look again next time
// a small copy of a stretch of a clip, last frame first. `src` is the moment in the clip each of its frames shows
async function turnAround(m,a,b,tell,alive){
  const F=30,n=Math.max(1,Math.ceil((b-a)*F)),k=Math.min(1,720/Math.min(m.w,m.h)),W=Math.round(m.w*k/2)*2,H=Math.round(m.h*k/2)*2,v=makeVideo(m.url),src=new Float64Array(n),cv=el('canvas',{width:W,height:H}),c=cv.getContext('2d',{alpha:false});let fail=null;
  const V={s:[],parts:[],raw:[],per:15,W,H,fps:F},ve=new VideoEncoder({output:(c,meta)=>{const d=new Uint8Array(c.byteLength);c.copyTo(d);V.s.push({n:d.length,key:c.type==='key'});V.raw.push(d);const k=meta&&meta.decoderConfig;if(k&&k.description&&!V.desc){const q=k.description;V.desc=ArrayBuffer.isView(q)?new Uint8Array(q.buffer,q.byteOffset,q.byteLength).slice():new Uint8Array(q).slice();V.color=k.colorSpace}if(V.raw.length===15){V.parts.push(new Blob(V.raw));V.raw=[]}},error:e=>fail=e});
  try{ve.configure({codec:'avc1.640028',width:W,height:H,bitrate:Math.round(W*H*F*.2),framerate:F,avc:{format:'avc'}});
    if(v.readyState<1)await once(v,'loadedmetadata');
    for(let i=0;i<n;i++){if(!alive())return null;if(fail)throw fail;await seek(v,b-(i+.5)/F);if(v.readyState<2)await once(v,'canplay');src[i]=frameTime(v);c.drawImage(v,0,0,W,H);
      const f=new VideoFrame(cv,{timestamp:Math.round(i/F*1e6),duration:Math.round(1e6/F)});ve.encode(f,{keyFrame:i%15===0});f.close();while(ve.encodeQueueSize>6&&!fail)await new Promise(r=>setTimeout(r,2));if(i%10===0)tell(i/n)}
    await ve.flush();if(fail)throw fail;if(V.raw.length)V.parts.push(new Blob(V.raw));
    return{id:uid(),a,b,F,src,url:URL.createObjectURL(mp4(V,null,n/F))}}
  finally{v.removeAttribute('src');v.load();if(ve.state!=='closed')ve.close()}}
// the moment in the clip that the frame now in a video element belongs to
const momentOf=(v,t)=>{const b=v.tape;return b?b.src[clamp(Math.round(t*b.F),0,b.src.length-1)]:t},holdFrame=v=>{try{return new VideoFrame(v)}catch(e){return null}};
function frameTime(v){const f=holdFrame(v),t=f?f.timestamp/1e6:v.currentTime;if(f)f.close();return momentOf(v,t)}

/* ───────── Stabilizing ─────────
   The camera's movement from each frame to the next (sideways, up, tilt and distance) is found by laying two small frames over each other
   until they match best; whatever moves on its own, like a person walking by, counts less. The path it makes is then smoothed, and every
   frame is shifted and tilted onto the smooth path, zoomed in just enough to keep the edges out of view. */
function smallFrame(v,w,h,cv){ // brightness without its slow changes, so light that changes doesn't look like movement
  const c=cv.getContext('2d',{willReadFrequently:true});c.imageSmoothingQuality='medium';c.drawImage(v,0,0,w,h);const d=c.getImageData(0,0,w,h).data,n=w*h,g=new Float32Array(n);for(let i=0;i<n;i++)g[i]=d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11;
  const blur=(a,r)=>{const t=new Float32Array(n),o=new Float32Array(n);for(let y=0;y<h;y++){let s=0;const q=y*w;for(let x=-r;x<=r;x++)s+=a[q+clamp(x,0,w-1)];for(let x=0;x<w;x++){t[q+x]=s;s+=a[q+Math.min(w-1,x+r+1)]-a[q+Math.max(0,x-r)]}}
    for(let x=0;x<w;x++){let s=0;for(let y=-r;y<=r;y++)s+=t[clamp(y,0,h-1)*w+x];for(let y=0;y<h;y++){o[y*w+x]=s/((2*r+1)**2);s+=t[Math.min(h-1,y+r+1)*w+x]-t[Math.max(0,y-r)*w+x]}}return o};
  const fine=blur(g,1),wide=blur(g,Math.round(w/16)),a=fine.map((v,i)=>v-wide[i]),L=[{w,h,a}];
  while(Math.min(L.at(-1).w,L.at(-1).h)>=48){const p=L.at(-1),W=p.w>>1,H=p.h>>1,q=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=2*y*p.w+2*x;q[y*W+x]=(p.a[i]+p.a[i+1]+p.a[i+p.w]+p.a[i+p.w+1])/4}L.push({w:W,h:H,a:q})}
  return L}
function shiftBetween(A,B){ // how the picture moved from A to B: {x, y} as a part of the width, r (tilt), s (growth) and how well they match
  let top=A.length-1,p=[0,0,0,0];{const{w,h,a}=A[top],b=B[top].a,R=Math.ceil(w*.14);let best=1e9; // first a rough guess, by trying
    for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){let s=0,n=0;for(let y=Math.max(0,-dy);y<Math.min(h,h-dy);y+=2)for(let x=Math.max(0,-dx);x<Math.min(w,w-dx);x+=2){s+=Math.abs(a[y*w+x]-b[(y+dy)*w+x+dx]);n++}s=s/n*(1+.002*(dx*dx+dy*dy)**.5);if(s<best){best=s;p[0]=dx;p[1]=dy}}}
  let match=0;for(let l=top;l>=0;l--){const{w,h,a}=A[l],b=B[l].a,cx=(w-1)/2,cy=(h-1)/2;if(l<top){p[0]*=2;p[1]*=2}let sig=0;
    for(let it=0;it<(l?8:12);it++){const H=new Float64Array(10),G=new Float64Array(4);let err=0,n=0,ab=0,aa=0,bb=0;
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const X=x-cx,Y=y-cy,u=x+p[0]-p[2]*Y+p[3]*X,v=y+p[1]+p[2]*X+p[3]*Y,ui=Math.floor(u),vi=Math.floor(v);if(ui<0||vi<0||ui>=w-1||vi>=h-1)continue;
        const i=y*w+x,j=vi*w+ui,fu=u-ui,fv=v-vi,q=(b[j]*(1-fu)+b[j+1]*fu)*(1-fv)+(b[j+w]*(1-fu)+b[j+w+1]*fu)*fv,e=q-a[i],k=sig?1/(1+(e/sig)**2)**2:1;err+=Math.abs(e);n++;ab+=k*q*a[i];aa+=k*a[i]*a[i];bb+=k*q*q;
        const gx=(a[i+1]-a[i-1])/2,gy=(a[i+w]-a[i-w])/2,j2=gy*X-gx*Y,j3=gx*X+gy*Y;
        H[0]+=k*gx*gx;H[1]+=k*gx*gy;H[2]+=k*gx*j2;H[3]+=k*gx*j3;H[4]+=k*gy*gy;H[5]+=k*gy*j2;H[6]+=k*gy*j3;H[7]+=k*j2*j2;H[8]+=k*j2*j3;H[9]+=k*j3*j3;G[0]+=k*gx*e;G[1]+=k*gy*e;G[2]+=k*j2*e;G[3]+=k*j3*e}
      if(n<w*h*.2)return null;sig=Math.max(.5,1.2*err/n);match=ab/Math.sqrt(aa*bb+1e-9);
      const M=[[H[0],H[1],H[2],H[3],G[0]],[H[1],H[4],H[5],H[6],G[1]],[H[2],H[5],H[7],H[8],G[2]],[H[3],H[6],H[8],H[9],G[3]]];for(let c=0;c<4;c++)M[c][c]=M[c][c]*1.0001+1e-3;
      for(let c=0;c<4;c++)for(let r=0;r<4;r++)if(r!==c){const f=M[r][c]/M[c][c];for(let k=c;k<5;k++)M[r][k]-=f*M[c][k]}
      const D=M.map((r,c)=>r[4]/r[c]);for(let c=0;c<4;c++)p[c]-=D[c];if(Math.hypot(D[0],D[1])<.003&&Math.abs(D[2])*w<.004)break}}
  const w=A[0].w;return{x:p[0]/w,y:p[1]/w,r:p[2],s:p[3],match}}
async function watchShake(m,a,b,tell,alive){ // the camera's path between two moments of a clip: a place for each frame, and where a new shot starts
  const v=makeVideo(m.url),k=192/Math.max(m.w,m.h),w=Math.max(32,Math.round(m.w*k)),h=Math.max(32,Math.round(m.h*k)),cv=el('canvas',{width:w,height:h}),T=[],X=[],Y=[],R=[],cuts=[];
  try{if(v.readyState<2)await once(v,'loadeddata');
    let step=1/30;{let last=null,near=[];for(let t=a;t<Math.min(b,a+.25)&&near.length<4;t+=1/240){await seek(v,t);const q=frameTime(v);if(last!=null&&q>last+1e-4)near.push(q-last);last=q}if(near.length)step=Math.min(...near.slice(near.length>1?1:0))}
    const hop=step*Math.max(1,Math.round(1/60/step)),end=Math.min(b,m.dur-.03);let prev=null,x=0,y=0,r=0,at=-1;
    for(let t=a+step*.5,n=0;t<end+hop;n++){if(!alive())return null;await seek(v,Math.min(t,m.dur-.03));if(v.readyState<2)await once(v,'canplay');const q=frameTime(v);
      if(q<=at+1e-4){t+=step/2;if(t>=end)break;continue}
      const f=smallFrame(v,w,h,cv),d=prev&&shiftBetween(prev,f);if(prev&&(!d||d.match<.75||Math.abs(d.s)>.12||Math.abs(d.r)>.2||Math.hypot(d.x,d.y)>.3))cuts.push(T.length);else if(d){x+=d.x;y+=d.y;r+=d.r}
      T.push(q);X.push(x);Y.push(y);R.push(r);prev=f;at=q;t=q+hop+step*.5;if(n%10===0)tell(clamp((q-a)/(b-a),0,1))}
    if(T.length<2)throw new Error('too short');return{a,b,t:Float64Array.from(T),x:Float64Array.from(X),y:Float64Array.from(Y),r:Float64Array.from(R),cuts}}
  finally{v.removeAttribute('src');v.load()}}
const STEADY={1:[.18,1.08],2:[.45,1.18],3:[1.1,1.35]},fixes=new WeakMap(); // how long a stretch it is smoothed over, in seconds, and how far it may zoom in
function fixOf(e,much,m){ // what every frame has to be moved by
  let all=fixes.get(e);if(!all)fixes.set(e,all={});if(all[much])return all[much];
  const[sig,most]=STEADY[much],n=e.t.length,tall=m.h/m.w,o={x:new Float64Array(n),y:new Float64Array(n),r:new Float64Array(n),z:1},runs=[0,...e.cuts,n];
  for(let q=0;q+1<runs.length;q++){const lo=runs[q],hi=runs[q+1];let from=lo;for(let i=lo;i<hi;i++){while(e.t[from]<e.t[i]-3*sig)from++;let s0=0,s1=0,s2=0;const S={x:[0,0],y:[0,0],r:[0,0]};
      for(let j=from;j<hi&&e.t[j]<=e.t[i]+3*sig;j++){const d=e.t[j]-e.t[i],k=Math.exp(-d*d/(2*sig*sig));s0+=k;s1+=k*d;s2+=k*d*d;for(const c of['x','y','r']){S[c][0]+=k*e[c][j];S[c][1]+=k*d*e[c][j]}}
      const det=s0*s2-s1*s1;for(const c of['x','y','r'])o[c][i]=(det>1e-9*s0*s0?(s2*S[c][0]-s1*S[c][1])/det:S[c][0]/s0)-e[c][i]}} // a straight line through the neighbours, so a pan stays a pan up to the very ends
  const need=(i,f)=>{const a=o.r[i]*f,s=Math.sin(a),k=Math.cos(a),x=o.x[i]*f,y=o.y[i]*f,w=.5-Math.abs(x*k+y*s),h=tall/2-Math.abs(y*k-x*s),as=Math.abs(s);return w<=0||h<=0?99:Math.max((.5*k+tall/2*as)/w,(.5*as+tall/2*k)/h)};
  let z=1;for(let i=0;i<n;i++)z=Math.max(z,need(i,1));
  if(z>most){ // some frames would have to move too far: hold the correction back around them, gently
    z=most;const F=new Float64Array(n).fill(1);for(let i=0;i<n;i++)if(need(i,1)>z){let a=0,b=1;for(let k=0;k<14;k++){const c=(a+b)/2;need(i,c)>z?b=c:a=c}F[i]=a}
    const W=.35,low=new Float64Array(n);for(let i=0,a=0;i<n;i++){while(e.t[a]<e.t[i]-W)a++;let v=1;for(let j=a;j<n&&e.t[j]<=e.t[i]+W;j++)v=Math.min(v,F[j]);low[i]=v}
    for(let i=0,a=0;i<n;i++){while(e.t[a]<e.t[i]-W)a++;let v=0,c=0;for(let j=a;j<n&&e.t[j]<=e.t[i]+W;j++){const k=1+Math.cos(Math.PI*(e.t[j]-e.t[i])/W);v+=k*low[j];c+=k}const f=Math.min(F[i],c?v/c:low[i]);o.x[i]*=f;o.y[i]*=f;o.r[i]*=f}}
  o.z=z;return all[much]=o}
const steadyCv=new Map();
function steadied(v,g,W,H){ // the frame on its smooth path, the same shape as the clip, to be drawn like any other frame.
  // A playing video can move on between asking for its time and drawing it, so one frame is held for both
  const m=media.get(g.mid),e=m&&found(g,'shake');if(!e||v.readyState<2||!v.videoWidth)return v;
  const o=fixOf(e,g.steady,m),f=holdFrame(v),t=momentOf(v,f?f.timestamp/1e6:v.currentTime);let a=0,b=e.t.length-1;while(b-a>1){const c=a+b>>1;e.t[c]<=t+1e-4?a=c:b=c}
  const u=e.cuts.includes(b)?t+1e-4<e.t[b]?0:1:clamp((t-e.t[a])/(e.t[b]-e.t[a]),0,1),at=k=>o[k][a]+(o[k][b]-o[k][a])*u;
  const vw=v.videoWidth,vh=v.videoHeight,k=Math.min(1,Math.max(W,H)/Math.min(vw,vh)*Math.max(1,g.zoom)),w=Math.round(vw*k),h=Math.round(vh*k);let c=steadyCv.get(g.id);steadyCv.delete(g.id);
  if(!c){if(steadyCv.size>7)c=steadyCv.values().next().value,steadyCv.delete(steadyCv.keys().next().value);else c=el('canvas').getContext('2d',{alpha:false})}steadyCv.set(g.id,c);const cv=c.canvas;if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  c.setTransform(1,0,0,1,w/2+at('x')*w*o.z,h/2+at('y')*w*o.z);c.rotate(at('r'));c.scale(o.z,o.z);c.imageSmoothingQuality='high';c.drawImage(f||v,-w/2,-h/2,w,h);if(f)f.close();cv.videoWidth=w;cv.videoHeight=h;cv.readyState=4;return cv}
async function shakeReady(tell=()=>{}){for(tend();missing('shake').length;){if(cancelExp)throw new Error('cancelled');if(chore){tell(chore.p);await Promise.race([chore.done,new Promise(r=>setTimeout(r,200))])}else{tend();await new Promise(r=>setTimeout(r,50))}}}

let painting=false,again=false;
async function paint(){ // paused preview
  if(playing)return;if(painting){again=true;return}
  painting=true;
  do{again=false;const h=segAt(now);
    if(!h)drawFrame(sctx,screen_.width,screen_.height,null);
    else try{const m=mixAt(h),at=async(g,l,keep)=>{const v=pool.get(g,keep);if(v.readyState<1)await once(v,'loadedmetadata');await seek(v,srcTime(g,l)+(g.rev?hair(g):0));if(v.readyState<2)await once(v,'canplay',3000);return v};
      const v=await at(h.g,h.local,m?[m.g.id]:[]),mv=m&&await at(m.g,m.l,[h.g.id]),top=await topsAt(now,upper);
      if(!playing&&!again)compose(sctx,screen_.width,screen_.height,h,v,m,mv,top)}catch(e){console.warn(e)}
  }while(again&&!playing);
  painting=false;outline();sync();stillViews();
}

/* ───────── Sound (same code for preview and export) ───────── */
// which 20 ms steps of a clip hold speech or another clear sound, louder than the clip's own background
function talk(m){
  if(m.talk)return m.talk;const n=m.env?m.env.length:0,on=new Uint8Array(n);if(!n)return m.talk=on;
  const db=Array.from(m.env,v=>20*Math.log10(v+1e-5)),so=[...db].sort((a,b)=>a-b),lo=so[Math.floor(n*.1)],hi=so[Math.floor(n*.92)];
  if(hi>-50){const th=hi-lo<8?-99:lo+(hi-lo)*.42;for(let i=0;i<n;i++)if(db[i]>th)for(let j=Math.max(0,i-6);j<=Math.min(n-1,i+10);j++)on[j]=1}
  return m.talk=on}
// a piece plays its own sound, or, with several cameras, the sound of the clip `ear`; `earBy` is how far that clip's clock is ahead
const earTime=(g,l)=>srcTime(g,l)+(g.ear?g.earBy:0),heard=g=>{const m=media.get(g.ear||g.mid);return !g.hold&&g.vol>0&&m&&m.audio&&!shutOf(g)?m:null};
const STEP=.05;
function said(T){ // which steps of the whole edit have someone talking
  const c=new Uint8Array(Math.ceil(T/STEP)+1);let t=0;
  const add=(g,at)=>{const m=heard(g);if(!m)return;const on=talk(m);for(let i=Math.ceil(at/STEP);i*STEP<at+g.dur&&i<c.length;i++)if(on[Math.floor(earTime(g,i*STEP-at)/.02)])c[i]=1};
  for(const g of P.segs){add(g,t);t+=g.dur}for(const g of P.layers)add(g,g.at);return c}
function duckCurve(T){ // the song's level over the whole edit: down just before someone talks, back up slowly after
  const c=Float32Array.from(said(T),v=>v?.25:1),n=c.length;
  for(let i=n-2;i>=0;i--)c[i]=Math.min(c[i],c[i+1]+.2);for(let i=1;i<n;i++)c[i]=Math.min(c[i],c[i-1]+.06);return c}
function turned(ctx,b,at,long){ // a stretch of a sound, back to front
  const r=b.sampleRate,a=Math.max(0,Math.round(at*r)),n=Math.max(1,Math.min(b.length-a,Math.round(long*r))),o=ctx.createBuffer(b.numberOfChannels,n,r);for(let c=0;c<b.numberOfChannels;c++)o.copyToChannel(b.getChannelData(c).slice(a,a+n).reverse(),c);return o}
function scheduleSound(ctx,out,from,when,noSong){
  const T=total(),nodes=[],curve=(p,c,at,d)=>{if(c.length>1&&d>.001)p.setValueCurveAtTime(c,at,d)};
  if(!noSong&&song&&song.buf&&P.songVol>0&&!shut('song')&&P.songStart+from<song.dur){
    const s=ctx.createBufferSource(),g=ctx.createGain(),long=Math.min(T,song.dur-P.songStart),end=when+long-from,fi=Math.min(P.fadeIn,long/2),fo=Math.max(.01,Math.min(P.fadeOut,long/2)),level=t=>P.songVol*Math.min(1,fi?t/fi:1,(long-t)/fo);s.buffer=song.buf;
    g.gain.setValueAtTime(level(from),when);
    if(from<fi)g.gain.linearRampToValueAtTime(P.songVol,when+fi-from);
    if(from<long-fo)g.gain.setValueAtTime(P.songVol,end-fo);
    g.gain.linearRampToValueAtTime(0,end);
    let last=g;if(P.duck){const k=ctx.createGain(),c=duckCurve(T).subarray(Math.floor(from/STEP));curve(k.gain,c,when,(c.length-1)*STEP);g.connect(k);last=k}
    s.connect(g);last.connect(out);s.start(when,P.songStart+from,long-from);nodes.push(s)}
  // one piece of sound: `l` seconds into the piece, starting at `at`, with its rise and its tail in seconds
  const sound=(g,m,l,at,d,rise,fall,tail)=>{let off=earTime(g,l),long=0,wait=0;if(g.rev){ // turned around, from the latest moment to the earliest
      const lo=Math.max(0,earTime(g,l+d+tail)),hi=Math.min(m.audio.duration,off);long=hi-lo;wait=(off-hi)/rateAt(g,l);if(long<.001||wait>=d)return}else if(off>=m.audio.duration)return;else if(off<0){wait=-off/rateAt(g,l);off=0;if(wait>=d)return}
    const s=ctx.createBufferSource(),v=ctx.createGain();s.buffer=g.rev?turned(ctx,m.audio,off-wait*rateAt(g,l)-long,long):m.audio;s.playbackRate.setValueAtTime(rateAt(g,l),at);if(CURVE[g.fx])s.playbackRate.linearRampToValueAtTime(rateAt(g,g.dur),at+d);
    v.gain.setValueAtTime(rise[0]*g.vol,at);if(rise[1]>0)v.gain.linearRampToValueAtTime(g.vol,at+rise[1]);v.gain.setValueAtTime(g.vol*fall[0],at+Math.max(rise[1],d-fall[1]));v.gain.linearRampToValueAtTime(0,at+d+tail);
    let last=s;
    if(g.clean){ // rumble out, words a little clearer, and the background down between them
      const low=ctx.createBiquadFilter(),mid=ctx.createBiquadFilter(),gate=ctx.createGain(),on=talk(m),n=Math.max(2,Math.ceil((d+tail)/.02)+1),c=new Float32Array(n);
      low.type='highpass';low.frequency.value=100;mid.type='peaking';mid.frequency.value=3000;mid.gain.value=3;
      for(let j=0;j<n;j++)c[j]=on[Math.floor(earTime(g,l+j*.02)/.02)]?1:.15;for(let j=n-2;j>=0;j--)c[j]=Math.max(c[j],c[j+1]-.25);for(let j=1;j<n;j++)c[j]=Math.max(c[j],c[j-1]-.08);
      curve(gate.gain,c,at,(n-1)*.02);s.connect(low).connect(mid).connect(gate);last=gate}
    last.connect(v).connect(out);if(g.rev)s.start(at+wait,0,long);else s.start(at+wait,off,earTime(g,l+d+tail)-off);nodes.push(s)};
  let t=0,past=0;
  // cuts between cameras that share one sound: it plays on through them in one go
  const joined=i=>{const g=P.segs[i],q=P.segs[i+1];return g.ear&&q&&q.ear===g.ear&&q.trans==='none'&&!g.hold&&!q.hold&&!CURVE[g.fx]&&!CURVE[q.fx]&&g.speed===q.speed&&g.rev===q.rev&&g.vol===q.vol&&g.clean===q.clean&&Math.abs(earTime(q,0)-earTime(g,g.dur))<.003};
  P.segs.forEach((g,i)=>{const a=t;t+=g.dur;if(i<past)return;let b=t,z=i;while(joined(z))b+=P.segs[++z].dur;past=z+1;const m=heard(g);if(b<=from+.01||!m)return;
    const l=Math.max(0,from-a),d=b-a-l;
    if(noSong&&g.rev)return; // nobody can read words that are spoken backwards
    // under a transition the piece before plays on while it fades out
    const e=Math.min(.008,d/4),tail=Math.max(0,Math.min(mixLen(z+1),(g.rev?earTime(g,b-a):m.audio.duration-earTime(g,b-a))/rateAt(g,g.dur)-.01));
    sound(g,m,l,when+Math.max(0,a-from),d,[0,Math.max(e,mixLen(i)-l)],[1,tail?0:e],tail)});
  for(const g of P.layers){const m=heard(g),b=Math.min(T,g.at+g.dur);if(!m||b<=from+.01||g.at>=T||noSong&&g.rev)continue;
    // it ends with the clips; started in the middle of a fade, it picks up where the fade is
    const l=Math.max(0,from-g.at),d=b-g.at-l,e=Math.min(.008,d/4),f=Math.min(g.fade,g.dur/2),out_=Math.max(e,Math.min(d,f-(g.at+g.dur-b)));
    sound(g,m,l,when+Math.max(0,g.at-from),d,l<f?[l/f,Math.min(f-l,d-e)]:[0,e],[Math.min(1,f?(g.dur-l-d+out_)/f:1),out_],0)}
  return nodes;
}
/* Loudness as streaming services measure it (ITU-R BS.1770, in LUFS) */
function loudness(chans){
  const hop=4800,n=Math.floor(chans[0].length/hop),E=new Float64Array(n);
  for(const x of chans){let a1=0,a2=0,b1=0,b2=0,c1=0,c2=0;for(let i=0;i<n*hop;i++){const v=x[i],y=1.53512485958697*v-2.69169618940638*a1+1.19839281085285*a2+1.69065929318241*b1-.73248077421585*b2,z=y-2*b1+b2+1.99004745483398*c1-.99007225036621*c2;a2=a1;a1=v;b2=b1;b1=y;c2=c1;c1=z;E[i/hop|0]+=z*z}}
  const B=[];for(let i=0;i+4<=n;i++)B.push((E[i]+E[i+1]+E[i+2]+E[i+3])/(4*hop));
  const lufs=p=>-.691+10*Math.log10(p+1e-12),mean=a=>a.reduce((s,v)=>s+v,0)/(a.length||1),one=B.filter(p=>lufs(p)>-70);if(!one.length)return -Infinity;
  const gate=lufs(mean(one))-10;return lufs(mean(one.filter(p=>lufs(p)>gate)))}
// turns the whole mix up or down, and holds back only the peaks that would go over the top
function level(chans,gain,top=.89){
  const B=48,n=Math.ceil(chans[0].length/B),need=new Float32Array(n).fill(1),soft=new Float32Array(n+1);
  for(let b=0;b<n;b++){let p=0;for(const x of chans)for(let i=b*B,e=Math.min(x.length,i+B);i<e;i++)p=Math.max(p,Math.abs(x[i]));if(p*gain>top)need[b]=top/(p*gain)}
  const low=new Float32Array(n);for(let b=0;b<n;b++){let m=1;for(let j=Math.max(0,b-4);j<=Math.min(n-1,b+5);j++)m=Math.min(m,need[j]);low[b]=m}
  for(let b=1;b<n;b++)low[b]=Math.min(low[b],low[b-1]+.012); // lets go gently
  for(let b=0;b<=n;b++){let a=0,k=0;for(let j=b-4;j<b+4;j++)if(j>=0&&j<n){a+=low[j];k++}soft[b]=Math.min(a/k,b?need[b-1]:1,b<n?need[b]:1)}
  for(const x of chans)for(let i=0;i<x.length;i++){const b=i/B|0,f=(i-b*B)/B;x[i]*=gain*(soft[b]+(soft[b+1]-soft[b])*f)}
}
