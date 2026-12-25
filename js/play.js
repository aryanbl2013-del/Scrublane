'use strict';
/* ───────── Playback ───────── */
let playing=false,nodes=[],t0=0,raf=0,playId=0;
async function play(quiet){
  race=0;if(playing||waking||!P.segs.length)return;if(now>=total()-.05)now=0;
  const me=++playId;playing=true;fresh.clear();$('play').textContent='Pause';$('play').classList.add('on');
  const c=audio();await c.resume();
  const h=segAt(now),r=behind(h.g),v=(r?rear:pool).get(h.g);
  try{if(v.readyState<1)await once(v,'loadedmetadata',4000);await seek(v,r?r.b-srcTime(h.g,h.local):srcTime(h.g,h.local));await topsAt(now,upper)}catch(e){}
  if(!playing||me!==playId)return;
  const when=c.currentTime+.06;t0=when-now;nodes=quiet===true?[]:scheduleSound(c,bus(),now,when);tick();listen();
}
// J, K and L: back, stop and on, faster with every press. Faster than normal is without sound
let race=0;function shuttle(v){if(!P.segs.length||waking||mic)return;if(v===1){play();return}stop();race=v;let last=performance.now();const go=t=>{if(race!==v)return;now=clamp(now+Math.max(0,t-last)/1000*v,0,total());last=t;placeHead(true);paint();if(v<0?now<=0:now>=total()){race=0;return}requestAnimationFrame(go)};requestAnimationFrame(go)}
function stop(){race=0;if(!playing)return;playing=false;playId++;cancelAnimationFrame(raf);for(const n of nodes)try{n.stop()}catch(e){}nodes=[];pool.pause();upper.pause();rear.pause();views.pause();$('play').textContent='Play';$('play').classList.remove('on');paint();if(mic)mic.stop()}
const behind=g=>g.rev&&!g.hold&&found(g,'back'); // the small copy that plays a piece backwards, once it is made
function reel(from,g,l,keep){const r=behind(g),v=(r?rear:from).get(g,keep);steer(v,g,l,r);return v} // the video element of a piece, running at the right place
function cue(from,g,keep){const r=behind(g),w=(r?rear:from).get(g,keep),t=r?Math.max(0,r.b-srcTime(g,0)):srcTime(g,0);if(w.readyState>=1&&!w.seeking&&Math.abs(w.currentTime-t)>.02&&t<w.duration)w.currentTime=t} // waits at its first frame
function steer(v,g,l,r){ // the video element runs loose; this brings it back to the sound
  if(g.rev&&!g.hold&&!r){if(!v.paused)v.pause();const t=Math.max(0,srcTime(g,l)+hair(g));if(v.readyState>=1&&!v.seeking&&Math.abs(v.currentTime-t)>.02)v.currentTime=Math.min(t,v.duration-.04);return} // no copy yet: step back as fast as it can
  const want=r?r.b-srcTime(g,l):srcTime(g,l),off=Math.abs(v.currentTime-want);
  if(g.hold||want>v.duration-.03){if(!v.paused)v.pause();if(v.readyState>=1&&!v.seeking&&g.hold&&off>.02)v.currentTime=want;return}
  v.playbackRate=clamp(rateAt(g,l)+clamp((want-v.currentTime)*4,-.4,.4),.1,8);
  if(v.readyState>=1&&!v.seeking&&off>.14&&want<v.duration-.05)v.currentTime=want;
  if(v.paused&&!v.ended)v.play().catch(()=>{});
}
function tick(){
  if(!playing)return;
  const t=Math.max(now,audio().currentTime-t0-(audio().outputLatency||0));
  if(t>=total()){now=total();stop();placeHead();return}
  now=t;const h=segAt(now),m=mixAt(h),next=P.segs.slice(h.i+1,h.i+(finger?3:4)),keep=[h.g.id,...(m?[m.g.id]:[]),...next.map(g=>g.id)];
  const all=[...keep,...layersAt(now).map(g=>g.id)],v=reel(pool,h.g,h.local,all),mv=m&&reel(pool,m.g,m.l,all);pool.pause(v,mv);for(const g of next)cue(pool,g,all);
  const on=layersAt(now),soon_=P.layers.filter(g=>g.lane==='v'&&g.at>now&&g.at<now+2&&media.get(g.mid)&&!media.get(g.mid).img).sort((a,b)=>a.at-b.at).slice(0,2),stay=[...on,...soon_].map(g=>g.id),top=on.map(g=>{const m=media.get(g.mid),l=now-g.at;if(m.img)return{g,l,v:m.img};return{g,l,v:reel(upper,g,l,[...keep,...stay])}});
  upper.pause(...top.map(t=>t.v));rear.pause(v,mv,...top.map(t=>t.v));for(const g of soon_)cue(upper,g,[...keep,...stay]);
  runViews(h,v);if(v.readyState>=2&&!(v.seeking&&h.local<.1))compose(sctx,screen_.width,screen_.height,h,v,m,mv,top);outline();
  placeHead(true);raf=requestAnimationFrame(tick);
}

/* ───────── Voice recording ─────────
   The microphone is read sample by sample on the same clock that plays the edit, so the voice lands exactly where it was spoken. */
let mic=null,hearIt=false;try{hearIt=!!localStorage.getItem('chop.hear')}catch(e){}
const TAP=`registerProcessor('tap',class extends AudioWorkletProcessor{process(i){const c=i[0][0];if(c)this.port.postMessage({t:currentTime,d:c.slice()});return true}})`;
function wavFile(x,rate,name){ // 16-bit, one channel
  const d=new DataView(new ArrayBuffer(44+x.length*2)),w=(p,t)=>{for(let i=0;i<4;i++)d.setUint8(p+i,t.charCodeAt(i))};w(0,'RIFF');d.setUint32(4,36+x.length*2,true);w(8,'WAVE');w(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);w(36,'data');d.setUint32(40,x.length*2,true);
  for(let i=0;i<x.length;i++)d.setInt16(44+i*2,clamp(x[i],-1,1)*32767,true);return new File([d.buffer],name,{type:'audio/wav'})}
async function record(){
  if(mic){mic.cancel?mic.cancel():stop();return}closeSheet();
  if(!P.segs.length||waking)return;stop();if(now>=total()-.3)now=0;placeHead(true);paint();
  const me=mic={off:false};me.cancel=()=>{me.off=true;end()};
  let stream=null,node=null,src=null;const c=audio(),show=t=>$('micText').textContent=t;
  const end=()=>{if(mic===me)mic=null;$('mic').hidden=true;$('micBar').style.transform='scaleX(0)';if(node)node.port?node.port.onmessage=null:node.onaudioprocess=null;if(src)src.disconnect();if(node)node.disconnect();if(stream)for(const t of stream.getTracks())t.stop();renderButtons();outline()};
  $('mic').hidden=false;show('Allow the microphone');renderButtons();outline();
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:hearIt,noiseSuppression:true,autoGainControl:true,channelCount:1}});if(me.off){end();return}
    await c.resume();src=c.createMediaStreamSource(stream);const got=[];let on=false;
    const hear=(t,d)=>{let p=0;for(let i=0;i<d.length;i+=4)p=Math.max(p,Math.abs(d[i]));me.peak=Math.max(p,(me.peak||0)*.9);if(on)got.push({t,d})};
    try{if(!record.ready){await c.audioWorklet.addModule('data:text/javascript,'+encodeURIComponent(TAP));record.ready=true}node=new AudioWorkletNode(c,'tap',{numberOfOutputs:0});node.port.onmessage=e=>hear(e.data.t,e.data.d);src.connect(node)}
    catch(e){console.warn(e);node=c.createScriptProcessor(2048,1,1);node.onaudioprocess=e=>hear(e.playbackTime-2048/c.sampleRate,e.inputBuffer.getChannelData(0).slice());src.connect(node);node.connect(c.destination)}
    for(let n=3;n;n--){show(`Starts in ${n}`);for(let i=0;i<20;i++){await new Promise(r=>setTimeout(r,50));if(me.off)return;$('micBar').style.transform=`scaleX(${Math.min(1,Math.sqrt(me.peak||0))})`}}
    const from=now;on=true;me.cancel=null;let over=false;
    me.stop=()=>{if(over)return;over=true;const until=now,zero=t0+(stream.getAudioTracks()[0].getSettings().latency||0)+(c.outputLatency||0);setTimeout(()=>{end();keep(got,from,until,zero)},300)};
    await play(!hearIt);if(!playing){if(!over)end();return}
    const meter=()=>{if(over||mic!==me)return;show(`Recording ${fmt(now-from)}`);$('micBar').style.transform=`scaleX(${Math.min(1,Math.sqrt(me.peak||0))})`;requestAnimationFrame(meter)};meter();
  }catch(e){console.warn('microphone',e);const was=me.off;end();if(!was)toast(e.name==='NotAllowedError'?PHONE?"The microphone is blocked. Allow it for Scrublane in your phone's app settings.":'The microphone is blocked. Allow it for this page in the browser, and for Chrome in your '+HERE+'\'s privacy settings.':e.name==='NotFoundError'?'No microphone was found on this '+HERE+'.':"The microphone didn't start. Close other programs that use it, then try again.",9000)}
  async function keep(got,from,until,zero){ // `zero` is the clock's time at the very start of the edit
    const rate=c.sampleRate,n=Math.round((until-from)*rate);if(n<rate*.2){toast('That was too short to keep.');return}
    const x=new Float32Array(n);let top=0;for(const{t,d}of got){const at=Math.round((t-zero-from)*rate);for(let i=Math.max(0,-at);i<d.length&&at+i<n;i++){x[at+i]=d[i];top=Math.max(top,Math.abs(d[i]))}}
    if(top<.002){toast('The recording is silent. Check that the right microphone is chosen on this '+HERE+'.',8000);return}
    const taken=new Set([...media.values()].map(m=>m.name));let k=1;while(taken.has('Voice '+k))k++;
    try{const m=await soundOf(wavFile(x,rate,`Voice ${k}.wav`),'Voice '+k);media.set(m.id,m);const g=addLayer(m,{at:from,dur:m.dur});
      if(g&&song&&P.songVol>0&&!P.duck){P.duck=true;refresh();toast('Recorded. The song now gets quieter while you talk.')}else if(g)toast('Recorded.');else renderBin()}
    catch(e){console.warn(e);toast("Scrublane couldn't keep that recording. Try again.")}}
}
