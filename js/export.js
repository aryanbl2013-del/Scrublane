'use strict';
/* ───────── Export: encode frame by frame, then write the MP4 ───────── */
const FPS=30;
// Packs sound as AAC, with the browser's encoder or, where that one can't, the one the Android app lends
const webSound=async ac=>{try{return!!window.AudioEncoder&&!!(await AudioEncoder.isConfigSupported(ac)).supported}catch(e){return false}};
async function packSound(ac,L,R,take){
  if(await webSound(ac)){let fail=null;const e=new AudioEncoder({output:take,error:x=>fail=x});e.configure(ac);
    for(let i=0;i<L.length;i+=4800){const n=Math.min(4800,L.length-i),d=new Float32Array(n*2);d.set(L.subarray(i,i+n),0);d.set(R.subarray(i,i+n),n);const a=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(i/48000*1e6),data:d});e.encode(a);a.close()}
    await e.flush();e.close();if(fail)throw fail;return}
  if(!PHONE||!PHONE.soundStart||!PHONE.soundStart(ac.bitrate))throw new Error("This browser can't make AAC sound. Open Scrublane in Google Chrome.");
  const raw=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));let desc=null,at=0; // the app answers "settings|sizes|bytes", each block of sound one after the other
  const give=a=>{if(!a)throw new Error("Scrublane couldn't pack the sound. Try again.");const[k,z,b]=a.split('|');if(k)desc=raw(k);if(!z)return;const u=raw(b);let p=0;for(const n of z.split(',').map(Number)){take(new EncodedAudioChunk({type:'key',timestamp:Math.round(at++*1024/48000*1e6),duration:21333,data:u.subarray(p,p+n)}),{decoderConfig:{codec:ac.codec,sampleRate:48000,numberOfChannels:2,description:desc}});p+=n}};
  for(let i=0;i<L.length;i+=48000){const n=Math.min(48000,L.length-i),d=new Int16Array(n*2);for(let j=0;j<n;j++){d[j*2]=clamp(L[i+j],-1,1)*32767;d[j*2+1]=clamp(R[i+j],-1,1)*32767}const u=new Uint8Array(d.buffer);let t='';for(let j=0;j<u.length;j+=32768)t+=String.fromCharCode.apply(null,u.subarray(j,j+32768));give(PHONE.soundAdd(btoa(t)));if(i%480000===0)await new Promise(r=>setTimeout(r))}
  give(PHONE.soundEnd())}
/* Phones differ in what their video chip takes: some want sizes that divide by 16, some only the simplest kind of H.264. So on Android each way is
   tried with a few real frames, and the first one that works is used. */
const tried=new Map();async function workable(q){
  const ok=async vc=>{try{return!!(await VideoEncoder.isConfigSupported(vc)).supported}catch(e){return false}};if(!/Android/.test(navigator.userAgent))return await ok(q.vc)?q:null;
  const key=JSON.stringify(q.vc);if(tried.has(key))return tried.get(key);const up=n=>Math.ceil(n/16)*16,plain_=vc=>({...vc,codec:'avc1.42'+(vc.codec.startsWith('avc1.')?'00'+vc.codec.slice(-2):'0028')});
  const as=(W,H,vc)=>({...q,W,H,vc:{...vc,width:W,height:H}}),ways=[q,as(up(q.W),up(q.H),q.vc)];if(!q.hevc)ways.push(as(q.W,q.H,plain_(q.vc)),as(up(q.W),up(q.H),plain_(q.vc)));if(!q.hevc&&choice.size==='1080'){const[W,H]=SIZES[P.ratio].map(n=>Math.round(n*2/3/16)*16),vc={...q.vc,bitrate:Math.round(q.vc.bitrate*.45)};ways.push(as(W,H,vc),as(W,H,plain_(vc)))}
  let good=null;for(const w of ways){if(!await ok(w.vc))continue;let n=0,bad=false,desc=false;try{const e=new VideoEncoder({output:(c,m)=>{n++;if(m&&m.decoderConfig&&m.decoderConfig.description)desc=true},error:()=>bad=true}),cv=el('canvas',{width:w.W,height:w.H}),c=cv.getContext('2d',{alpha:false});e.configure(w.vc);
      for(let i=0;i<4&&!bad;i++){c.fillStyle=['#a33','#3a3','#33a','#aa3'][i];c.fillRect(0,0,w.W,w.H);const f=new VideoFrame(cv,{timestamp:Math.round(i/w.fps*1e6),duration:Math.round(1e6/w.fps)});e.encode(f,{keyFrame:!i});f.close()}
      await Promise.race([e.flush(),new Promise((_,no)=>setTimeout(()=>no(new Error('slow')),6000))]);if(e.state!=='closed')e.close()}catch(e){bad=true}
    if(!bad&&n===4&&desc){good=w;break}}
  tried.set(key,good);return good}
// How many silent samples this device's AAC encoder adds at the front: a click goes in, and where it comes out tells
let aacLate=0;async function aacDelay(ac){
  if(aacLate)return aacLate;const usual=/Mac/.test(navigator.userAgent)?2112:1024;
  try{const N=9216,at=4000,d=new Float32Array(N*2),out=[],got=[];let desc=null;for(let i=0;i<64;i++)d[at+i]=d[N+at+i]=.8*Math.sin(i*.9)*Math.exp(-i/12);
    await packSound(ac,d.subarray(0,N),d.subarray(N),(c,m)=>{out.push(c);if(m&&m.decoderConfig&&!desc)desc=m.decoderConfig});
    const k=new AudioDecoder({output:b=>{const x=new Float32Array(b.numberOfFrames);b.copyTo(x,{planeIndex:0,format:'f32-planar'});got.push(x);b.close()},error:()=>{}});k.configure(desc);for(const c of out)k.decode(c);await k.flush();k.close();
    let n=0,top=0,where=-1;for(const x of got){for(let i=0;i<x.length;i++)if(Math.abs(x[i])>top){top=Math.abs(x[i]);where=n+i}n+=x.length}let own=0,o=0;for(let i=0;i<64;i++)if(Math.abs(d[at+i])>o){o=Math.abs(d[at+i]);own=i}
    aacDelay.seen=where-at-own;if(top<.1||aacDelay.seen<0||aacDelay.seen>4200)throw new Error('unclear');aacLate=/Mac/.test(navigator.userAgent)?usual:Math.round(aacDelay.seen/16)*16||usual}catch(e){aacLate=usual}
  return aacLate}
let cancelExp=false,expUrl=null;
const CHOICE={size:'1080',fps:'30',codec:'h264',quality:'high',loud:'social'};let choice={...CHOICE};
try{const c=JSON.parse(localStorage.getItem('chop.export')||'{}');for(const k in CHOICE)if(typeof c[k]==='string')choice[k]=c[k]}catch(e){}
function videoSettings(){ // what the chosen size, speed and quality mean for the encoder
  const k={'720':2/3,'1080':1,'4k':2}[choice.size]||1,[W,H]=SIZES[P.ratio].map(n=>Math.round(n*k)),fps=+choice.fps||30,hevc=choice.codec==='hevc',rate=W*H*fps,step=rate<63e6?0:rate<126e6?1:rate<252e6?2:3;
  return{W,H,fps,hevc,vc:{codec:hevc?`hvc1.1.6.L${[120,123,150,153][step]}.B0`:`avc1.6400${['28','2a','33','34'][step]}`,width:W,height:H,bitrate:Math.round(rate*({small:.06,good:.12}[choice.quality]||.193)*(hevc?.6:1)),framerate:fps,...(hevc?{hevc:{format:'hevc'}}:{avc:{format:'avc'}})}}}
async function exportVideo(onProgress){
  if(!window.VideoEncoder||!window.AudioEncoder&&!PHONE)throw new Error(PHONE?'This phone needs a newer Android System WebView. Update it in the Play Store, then open Scrublane again.':'This browser is missing the video encoder. Open Scrublane in Google Chrome.');
  const ac={codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2,bitrate:192000};
  if(finger){pool.clear();upper.clear();rear.clear();views.clear()} // a phone can only have so many videos open
  const way=await workable(videoSettings());if(!way)throw new Error("This "+HERE+" can't make a video with these settings. Try 1080p, 30 frames a second and H.264.");
  const{W,H,fps,hevc,vc}=way,T=total(),N=Math.max(1,Math.round(T*fps));
  if(!await webSound(ac)&&!(PHONE&&PHONE.soundStart))throw new Error("This browser can't make AAC sound. Open Scrublane in Google Chrome.");
  // frames are packed half a second at a time, so Chrome can keep a long video on disk instead of in memory
  let fail=null;const V={s:[],parts:[],raw:[],per:fps/2,W,H,fps,hevc},A={s:[],parts:[],raw:[],per:23};
  const pack=X=>{if(X.raw.length){X.parts.push(new Blob(X.raw));X.raw=[]}};
  const take=(X)=>(c,meta)=>{const d=new Uint8Array(c.byteLength);c.copyTo(d);X.s.push({n:d.length,key:c.type==='key'});X.raw.push(d);if(X.raw.length===X.per)pack(X);const k=meta&&meta.decoderConfig;if(k&&k.description&&!X.desc){const q=k.description;X.desc=ArrayBuffer.isView(q)?new Uint8Array(q.buffer,q.byteOffset,q.byteLength).slice():new Uint8Array(q).slice();X.color=k.colorSpace}};
  await shakeReady(()=>$('expText').textContent='Looking at how the camera shakes. Keep '+(finger?'Scrublane':'this tab')+' open.');
  // sound
  await wakeSong();const off=new OfflineAudioContext(2,Math.ceil(T*48000),48000);scheduleSound(off,off.destination,0,0);
  const mix=await off.startRendering(),chans=[mix.getChannelData(0),mix.getChannelData(1)],goal={social:-14,tv:-23}[choice.loud];let lufs=loudness(chans);
  level(chans,goal&&isFinite(lufs)?10**(clamp(goal-lufs,-40,20)/20):1);lufs=loudness(chans);
  await packSound(ac,chans[0],chans[1],take(A));pack(A);A.late=await aacDelay(ac);
  // picture
  const cv=el('canvas',{width:W,height:H}),c=cv.getContext('2d',{alpha:false}),px=new Pool(3),up=new Pool(4);
  const ve=new VideoEncoder({output:take(V),error:e=>fail=e});ve.configure(vc);
  const at=async(g,l,keep,warm)=>{const v=px.get(g,keep);
    try{if(warm)await v.play().catch(()=>{});v.pause(); // once a video has played, Chrome keeps loading them when another tab is in front
      if(v.readyState<1)await once(v,'loadedmetadata');
      await seek(v,srcTime(g,l)+hair(g));if(v.readyState<2)await once(v,'canplay');return v}
    catch(e){console.warn(e);throw new Error(`Scrublane couldn't read ${media.get(g.mid).name}. Remove it, add it again, and export once more.`)}};
  try{
    for(let f=0;f<N;f++){
      if(cancelExp)throw new Error('cancelled');if(fail)throw fail;
      const h=segAt(f/fps),m=mixAt(h),v=await at(h.g,h.local,m?[m.g.id]:[],!f),mv=m&&await at(m.g,m.l,[h.g.id]);
      let top;try{top=await topsAt(f/fps,up)}catch(e){console.warn(e);throw new Error("Scrublane couldn't read one of the videos on top. Remove it, add it again, and export once more.")}
      compose(c,W,H,h,v,m,mv,top);
      const fr=new VideoFrame(cv,{timestamp:Math.round(f/fps*1e6),duration:Math.round(1e6/fps)});ve.encode(fr,{keyFrame:f%(fps*2)===0});fr.close();
      while(ve.encodeQueueSize>6&&!fail)await new Promise(r=>{ve.addEventListener('dequeue',r,{once:true});setTimeout(r,200)});
      if(f%5===0)onProgress(f/N);
    }
    await ve.flush();if(fail)throw fail;if(cancelExp)throw new Error('cancelled');pack(V);
  }finally{px.clear();up.clear();over_=null;if(ve.state!=='closed')ve.close()}
  onProgress(1);return{blob:mp4(V,A,T),W,H,fps,lufs};
}
function mp4(V,A,T){
  const te=new TextEncoder(),u8=(...a)=>Uint8Array.from(a),nums=a=>{const d=new DataView(new ArrayBuffer(a.length*4));for(let i=0;i<a.length;i++)d.setUint32(i*4,a[i]);return new Uint8Array(d.buffer)},u16=(...a)=>{const d=new DataView(new ArrayBuffer(a.length*2));a.forEach((v,i)=>d.setUint16(i*2,v&0xffff));return new Uint8Array(d.buffer)},u32=(...a)=>nums(a); // `nums` takes a list of any length; a long video has too many frames to pass as arguments
  const box=(t,...p)=>{const n=8+p.reduce((s,x)=>s+x.length,0),o=new Uint8Array(n);o.set(u32(n));o.set(te.encode(t),4);let k=8;for(const x of p){o.set(x,k);k+=x.length}return o};
  const ident=u32(0x10000,0,0,0,0x10000,0,0,0,0x40000000),ms=Math.round(T*1000),VT=V.fps*1000;
  const trk=(X,dt,ts)=>{X.dt=dt;X.ts=ts;X.chunks=[];const per=X.per;for(let i=0;i<X.s.length;i+=per)X.chunks.push({i,n:Math.min(per,X.s.length-i),t:i*dt/ts})};
  trk(V,1000,VT);if(A)trk(A,1024,48000);else A={parts:[],chunks:[],s:[]}; // without sound there is only a picture track
  const all=V.parts.reduce((s,b)=>s+b.size,0)+A.parts.reduce((s,b)=>s+b.size,0),big=all>4e9,wide=n=>[Math.floor(n/2**32),n]; // past 4 GB the places in the file need twice the room
  const order=[...V.chunks.map(c=>({c,X:V})),...A.chunks.map(c=>({c,X:A}))].sort((a,b)=>a.c.t-b.c.t);
  const cs=V.color||{},pri={bt709:1,smpte170m:6}[cs.primaries]||1,trc={bt709:1,smpte170m:6,'iec61966-2-1':13}[cs.transfer]||1,mat={bt709:1,smpte170m:6}[cs.matrix]||1;
  const stbl=(X,entry,sync)=>{const sc=[];X.chunks.forEach((c,i)=>{if(!i||c.n!==X.chunks[i-1].n)sc.push(i+1,c.n,1)});
    return box('stbl',box('stsd',u32(0,1),entry),box('stts',u32(0,1,X.s.length,X.dt)),...(sync?[box('stss',u32(0,X.s.filter(s=>s.key).length),nums(X.s.flatMap((s,i)=>s.key?[i+1]:[])))]:[]),
      box('stsc',u32(0,sc.length/3),nums(sc)),box('stsz',u32(0,0,X.s.length),nums(X.s.map(s=>s.n))),box(big?'co64':'stco',u32(0,X.chunks.length),nums(big?X.chunks.flatMap(c=>wide(c.off||0)):X.chunks.map(c=>c.off||0))))};
  const trak=(id,X,hd,w,h,vol,mh,entry,sync,shift)=>box('trak',box('tkhd',u32(3,0,0,id,0,ms,0,0),u16(0,0,vol,0),ident,u32(w*65536,h*65536)),
    box('edts',box('elst',u32(0,1,ms,shift,0x10000))),
    box('mdia',box('mdhd',u32(0,0,0,X.ts,X.s.length*X.dt),u16(0x55c4,0)),box('hdlr',u32(0,0),te.encode(hd),u32(0,0,0),te.encode('Scrublane\0')),
      box('minf',mh,box('dinf',box('dref',u32(0,1),box('url ',u32(1)))),stbl(X,entry,sync))));
  const vEntry=box(V.hevc?'hvc1':'avc1',u32(0),u16(0,1),u32(0,0,0,0),u16(V.W,V.H),u32(0x480000,0x480000,0),u16(1),new Uint8Array(32),u16(24,0xffff),box(V.hevc?'hvcC':'avcC',V.desc),box('colr',te.encode('nclx'),u16(pri,trc,mat),u8(cs.fullRange?128:0)));
  const asc=A.desc||u8(0x11,0x90),dsi=[5,asc.length,...asc],dcd=[4,13+dsi.length,0x40,0x15,0,0,0,...u32(192000),...u32(192000),...dsi],es=[3,3+dcd.length+3,0,2,0,...dcd,6,1,2];
  const aEntry=box('mp4a',u32(0),u16(0,1),u32(0,0),u16(2,16,0,0),u32(48000*65536),box('esds',u32(0),u8(...es)));
  const moov=()=>box('moov',box('mvhd',u32(0,0,0,1000,ms,0x10000),u16(0x100,0),u32(0,0),ident,u32(0,0,0,0,0,0,3)),
    trak(1,V,'vide',V.W,V.H,0,box('vmhd',u32(1,0,0)),vEntry,true,0),...(A.s.length?[trak(2,A,'soun',0,0,0x100,box('smhd',u32(0,0)),aEntry,false,A.late)]:[]));
  const ftyp=box('ftyp',te.encode('isom'),u32(512),te.encode('isomiso2avc1mp41'));
  const head=big?[u32(1),te.encode('mdat'),u32(...wide(all+16))]:[u32(all+8),te.encode('mdat')];
  let pos=ftyp.length+moov().length+(big?16:8);const data=[];
  for(const{c,X}of order){const b=X.parts[c.i/X.per];c.off=pos;data.push(b);pos+=b.size}
  return new Blob([ftyp,moov(),...head,...data],{type:'video/mp4'});
}
const ASK=[['size','Size',{'720':'720p, smaller file','1080':'1080p','4k':'4K'}],['fps','Frames per second',{'30':'30','60':'60'}],['quality','Quality',{small:'Small file',good:'Good',high:'Best'}],['codec','Video type',{h264:'H.264, plays anywhere',hevc:'HEVC, smaller file'}],['loud','Loudness',{mix:'As it sounds now',social:'Social media (-14 LUFS)',tv:'TV (-23 LUFS)'}]];
const GOALS={post:['TikTok, YouTube, Instagram',{...CHOICE}],send:['Sending to someone, small file',{...CHOICE,size:'720',quality:'small'}],keep:['Keeping, in 4K',{...CHOICE,size:'4k',loud:'mix'}]},goalOf=()=>Object.keys(GOALS).find(k=>Object.keys(CHOICE).every(c=>choice[c]===GOALS[k][1][c]))||'own';
function askExport(){ // the choices, before anything is made
  stop();$('expTitle').textContent='Export video';$('expForm').hidden=$('expGo').hidden=false;$('expBar').hidden=$('expVid').hidden=$('expSave').hidden=$('expShare').hidden=true;$('expCancel').textContent='Cancel';$('expPic').hidden=false;$('expSrt').hidden=!capsOf().length;
  const hint=async()=>{const{W,H,vc}=videoSettings();$('expText').textContent=`${fmt(total())}, ${W} × ${H}, about ${Math.max(1,Math.round((vc.bitrate+192e3)*total()/8e6))} MB${P.layers.some(g=>lateBy(g)>.05)?'. Whatever runs past the end of your clips is left out':''}`;
    let ok=true;try{ok=!window.VideoEncoder||!!await workable(videoSettings())}catch(e){ok=false}if(vc.codec!==videoSettings().vc.codec)return;$('expGo').disabled=!ok;if(!ok)$('expText').textContent="This "+HERE+" can't make that kind of video. Try another file type or size."};
  const keep_=()=>{try{localStorage.setItem('chop.export',JSON.stringify(choice))}catch(e){}hint()},goal=el('select',{id:'exp-for'}),fill=()=>{const at=goalOf();goal.replaceChildren(...Object.entries(GOALS).map(([k,g])=>el('option',{value:k,textContent:g[0]})),...(at==='own'?[el('option',{value:'own',textContent:'Your own choices'})]:[]));goal.value=at};fill();
  goal.onchange=()=>{if(!GOALS[goal.value])return;Object.assign(choice,GOALS[goal.value][1]);for(const k in CHOICE)$('exp-'+k).value=choice[k];fill();keep_()};
  const more=el('details',{id:'expMore',open:!V.easy||goalOf()==='own'},el('summary',{textContent:'More choices'}),...ASK.map(([k,name,opts])=>{const s=el('select',{id:'exp-'+k});for(const o in opts)s.append(el('option',{value:o,textContent:opts[o]}));s.value=choice[k];if(!s.value)s.value=choice[k]=CHOICE[k];s.onchange=()=>{choice[k]=s.value;fill();keep_()};const l=el('label',{textContent:name});l.htmlFor=s.id;return el('div',{className:'pair'},l,s)})),gl=el('label',{textContent:'For'});gl.htmlFor=goal.id;$('expForm').replaceChildren(el('div',{className:'pair'},gl,goal),more);
  hint();if(!$('exp').open){$('exp').showModal();chime('open')}$('expGo').focus()}
async function savePicture(){ // the frame at the playhead, as large as the video would be
  $('expPic').disabled=true;const px=new Pool(2),up=new Pool(4);
  try{cancelExp=false;await shakeReady();const{W,H}=videoSettings(),t=Math.min(now,Math.max(0,total()-1/FPS)),h=segAt(t),m=mixAt(h),cv=el('canvas',{width:W,height:H}),at=async(g,l,keep)=>{const v=px.get(g,keep);if(v.readyState<1)await once(v,'loadedmetadata');await seek(v,srcTime(g,l)+hair(g));if(v.readyState<2)await once(v,'canplay');return v};
    const v=await at(h.g,h.local,m?[m.g.id]:[]),mv=m&&await at(m.g,m.l,[h.g.id]);compose(cv.getContext('2d',{alpha:false}),W,H,h,v,m,mv,await topsAt(t,up));
    keepFile(await new Promise(k=>cv.toBlob(k,'image/png')),'png')}
  catch(e){console.warn(e);$('expText').textContent="Scrublane couldn't save that frame. Move the playhead a little and try again."}finally{px.clear();up.clear();over_=null;$('expPic').disabled=false}}
/* A finished file goes to the downloads, to the phone's share window, or, inside the Android app, over to the app in pieces */
const PHONE=window.ScrublanePhone;
async function hand(b,name,how='save'){
  if(PHONE){const id=PHONE.start(name,b.type||'application/octet-stream',how);if(!id)throw new Error('no room');for(let i=0;i<b.size;i+=1572864){const t=await new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result.slice(f.result.indexOf(',')+1));f.onerror=no;f.readAsDataURL(b.slice(i,i+1572864))});if(!PHONE.add(id,t)){PHONE.done(id,'drop');throw new Error('no room')}}if(!PHONE.done(id,how))throw new Error('no room');return}
  if(how==='share'){await navigator.share({files:[new File([b],name,{type:b.type})]});return}
  const u=URL.createObjectURL(b);el('a',{href:u,download:name}).click();setTimeout(()=>URL.revokeObjectURL(u),6e5)}
const canShare=(b,name)=>{if(PHONE)return true;try{return!!navigator.canShare&&navigator.canShare({files:[new File([b.slice(0,8)],name,{type:b.type})]})}catch(e){return false}};
const giveUp=e=>{if(e&&e.name==='AbortError')return;console.warn(e);toast("Scrublane couldn't hand over the file. Check that there is room on this "+HERE+', then try again.',7000)};
const keepFile=(b,ext)=>hand(b,fileName(ext)).catch(giveUp);
let expBlob=null,awake=null;const stayOn=on=>{if(PHONE)PHONE.awake(!!on);else if(on)navigator.wakeLock&&navigator.wakeLock.request('screen').then(l=>awake=l).catch(()=>{});else if(awake){awake.release().catch(()=>{});awake=null}}; // the screen stays on while a video is made
async function runExport(){
  stop();cancelExp=false;const d=$('exp');$('expTitle').textContent='Exporting';$('expText').textContent='Keep '+(finger?'Scrublane':'this tab')+' open until it finishes.';$('expBar').hidden=false;$('expBar').value=0;$('expForm').hidden=$('expGo').hidden=$('expVid').hidden=$('expSave').hidden=$('expShare').hidden=$('expPic').hidden=$('expSrt').hidden=true;$('expCancel').textContent='Cancel';if(!d.open)d.showModal();
  const t=performance.now();stayOn(true);
  try{
    const o=await exportVideo(p=>{$('expBar').value=p;const s=(performance.now()-t)/1000;if(p>.08&&s>3)$('expText').textContent=`About ${Math.max(1,Math.round(s/p-s))} seconds left. Keep ${finger?'Scrublane':'this tab'} open.`}),b=o.blob;
    if(expUrl)URL.revokeObjectURL(expUrl);expUrl=URL.createObjectURL(b);
    $('expTitle').textContent='Your video is ready';$('expText').textContent=`${fmt(total())}, ${(b.size/1e6).toFixed(1)} MB, ${o.W} × ${o.H}${isFinite(o.lufs)?`, ${o.lufs.toFixed(1)} LUFS`:''}`;
    $('expVid').src=expUrl;$('expVid').hidden=$('expSave').hidden=false;expBlob=b;$('expShare').hidden=!canShare(b,'video.mp4');chime('done');
  }catch(e){if(e.message==='cancelled'){d.close();return}console.error(e);chime('no');$('expTitle').textContent="The export didn't finish";$('expText').textContent=e.message||String(e)}
  finally{stayOn(false);if(finger)paint()}
  $('expBar').hidden=true;$('expCancel').textContent='Close';
}
