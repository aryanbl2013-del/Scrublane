'use strict';
/* ───────── Import ───────── */
const once=(t,ok,ms=15000)=>new Promise((res,rej)=>{
  if(t.error)return rej(new Error('media error'));
  let k,away=false;const done=f=>e=>{clearTimeout(k);t.removeEventListener(ok,a);t.removeEventListener('error',b);f(e)};
  // Chrome may hold videos back while another tab is in front, so the clock only counts while this one is
  const late=()=>{if(document.hidden){away=true;k=setTimeout(late,1000)}else if(away){away=false;k=setTimeout(late,ms)}else done(()=>rej(new Error('timeout')))()};
  const a=done(res),b=done(()=>rej(new Error('media error')));k=setTimeout(late,ms);
  t.addEventListener(ok,a);t.addEventListener('error',b)});
function makeVideo(url){const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=url;return v}
async function seek(v,t){t=clamp(t,0,Math.max(0,(v.duration||0)-.04));if(Math.abs(v.currentTime-t)<1e-4&&v.readyState>=2&&!v.seeking)return;
  const p=once(v,'seeked',6000);v.currentTime=t;await p}

async function addFiles(files,how){ // `how` is 'song' or 'sound' when a button asked for one
  files=[...files];
  const isAudio=f=>f.type.startsWith('audio/')||/\.(mp3|m4a|wav|aac|flac|ogg)$/i.test(f.name);
  const isPic=f=>f.type.startsWith('image/')||/\.(png|jpe?g|webp|gif|avif|heic)$/i.test(f.name);
  const isVideo=f=>f.type.startsWith('video/')||/\.(mp4|mov|m4v|webm)$/i.test(f.name);
  // everything that went wrong ends up in one message, so no name is lost
  const isSubs=f=>/\.(srt|vtt)$/i.test(f.name);{const s=files.find(isSubs);if(s){files=files.filter(f=>!isSubs(f));openSubs(s)}}
  const isExtra=f=>/\.(cube|glsl)$/i.test(f.name),looks=files.filter(isExtra);if(looks.length){files=files.filter(f=>!isExtra(f));await addExtras(looks,P.segs.find(g=>g.id===sel));if(!files.length)return}
  const isProject=f=>/\.scrublane$/i.test(f.name);if(files.some(isProject)){files=files.filter(f=>!isProject(f));toast('That is a whole project. Open it on your projects page, with Open project file.',7000);if(!files.length)return}
  const notes={},list=a=>a.length<3?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a.at(-1),tell=(kind,name,say)=>{(notes[kind]=notes[kind]||{names:[],say}).names.push(name);
    const all=Object.values(notes);toast(all.map(n=>n.say(list(n.names),n.names.length>1)).join(' '),4500+2500*all.length)};
  for(const f of files)if(!isAudio(f)&&!isVideo(f)&&!isPic(f)){const own=/\.(prfpset|mogrt|ffx|aep|prproj|drx|dctl|3dl|look|setting|moti|motn|motr)$/i.test(f.name);tell(own?'own':'other',f.name,(n,s)=>own?`Skipped ${n}. ${s?'Those files only work':'That file only works'} in the program ${s?'they were':'it was'} made for. Scrublane can import looks as .cube and transitions as .glsl.`:`Skipped ${n}. Scrublane opens videos, pictures and sounds.`)}
  const same=f=>assets().some(m=>m.name===f.name&&m.file.size===f.size&&m.file.lastModified===f.lastModified),added=[];
  for(const f of files){if(isAudio(f)||!isVideo(f)&&!isPic(f))continue;if(same(f)){tell('same',f.name,(n,s)=>`${n} ${s?'are':'is'} already in this project.`);continue}
    chime('drop');const m={id:uid(),name:f.name,file:f,url:URL.createObjectURL(f),state:'wait',dur:0,thumbs:[],samples:[],progress:0,...(isVideo(f)?{}:{kind:'pic'})};media.set(m.id,m);added.push(m)}
  renderBin();
  // the first sound becomes the song when there is none yet; the rest go to the sounds
  const heard_=files.filter(isAudio),s=how==='song'||how!=='sound'&&!song?heard_.shift():null;if(s)await loadSong(s,tell);
  for(const f of heard_){if(same(f)){tell('same',f.name,(n,s)=>`${n} ${s?'are':'is'} already in this project.`);continue}
    try{const m=await soundOf(f,f.name);media.set(m.id,m);touch();if(how!=='sound')tell('sounds',f.name,(n,s)=>`${n} ${s?'are':'is'} under Sounds. To use another song, press Change.`)}
    catch(e){console.warn(f.name,e);tell('bad',f.name,n=>`${n} won't open. Try an MP3, M4A or WAV.`)}renderBin()}
  for(const m of added){
    if(!media.has(m.id))continue;
    try{await analyse(m,tell);m.state='ready';touch()}
    catch(e){if(!media.has(m.id))continue;console.warn(m.name,e);media.delete(m.id);URL.revokeObjectURL(m.url);tell('bad',m.name,n=>`${n} won't open. This browser can't read ${n===m.name?'its format':'their format'}; try ${m.kind?'a JPG or PNG':'an MP4 or MOV'}.`)}
    renderBin();
  }
}

/* The sound of an MP4 or MOV without loading its pictures: the index in the file says where each bit of sound is, and only those are read.
   Anything unusual goes the ordinary way, through the whole file. */
async function tapSound(f){
  const at=async(a,n)=>new DataView(await f.slice(a,a+n).arrayBuffer()),name=(d,p)=>String.fromCharCode(d.getUint8(p),d.getUint8(p+1),d.getUint8(p+2),d.getUint8(p+3));let moov=null;
  for(let p=0,n=0;p+8<=f.size&&n<200;n++){const d=await at(p,16);if(d.byteLength<8)break;let z=d.getUint32(0),h=8;if(z===1){z=d.getUint32(8)*2**32+d.getUint32(12);h=16}if(!z)z=f.size-p;if(z<8)break;if(name(d,4)==='moov'){if(z>6e7)return null;moov=await at(p+h,z-h);break}if(!n&&name(d,4)!=='ftyp')return null;p+=z}
  if(!moov)return null;
  const kids=(a,b)=>{const o=[];for(let p=a;p+8<=b;){const z=moov.getUint32(p);if(z<8||p+z>b)break;o.push({t:name(moov,p+4),a:p+8,b:p+z});p+=z}return o},find=(q,...path)=>{for(const t of path){if(!q)return null;q=kids(q.a,q.b).find(k=>k.t===t)}return q},all=kids(0,moov.byteLength);if(all.some(k=>k.t==='mvex'))return null;
  const mvhd=all.find(k=>k.t==='mvhd'),scale=moov.getUint32(mvhd.a+(moov.getUint8(mvhd.a)===1?20:12)),trak=all.filter(k=>k.t==='trak').find(k=>{const h=find(k,'mdia','hdlr');return h&&name(moov,h.a+8)==='soun'});if(!trak)return null;
  const mdhd=find(trak,'mdia','mdhd'),ts=moov.getUint32(mdhd.a+(moov.getUint8(mdhd.a)===1?20:12)),T=find(trak,'mdia','minf','stbl'),get=t=>find(T,t),sd=get('stsd'),en=kids(sd.a+8,sd.b)[0];if(!en||en.t!=='mp4a')return null;
  // the decoder's settings sit at the end of the esds box: tag 5, a length, then the kind of AAC, the rate and the channels
  const ver=moov.getUint16(en.a+8),inner=kids(en.a+28+(ver===1?16:ver===2?36:0),en.b),es=inner.find(k=>k.t==='esds')||find({a:en.a+28+(ver===1?16:0),b:en.b},'wave','esds');if(!es)return null;
  let p=es.a+4,cfg=null;const len=()=>{let v=0,b;do{b=moov.getUint8(p++);v=v<<7|b&127}while(b&128);return v};for(let n=0;p<es.b&&n<6;n++){const tag=moov.getUint8(p++),z=len();if(tag===3){const fl=moov.getUint8(p+2);p+=3+(fl&128?2:0)+(fl&64?1+moov.getUint8(p+3):0)+(fl&32?2:0)}else if(tag===4){if(moov.getUint8(p)!==0x40)return null;p+=13}else if(tag===5){cfg=[moov.getUint8(p),moov.getUint8(p+1)];break}else p+=z}
  if(!cfg)return null;const kind=cfg[0]>>3,rate=(cfg[0]&7)<<1|cfg[1]>>7,ch=cfg[1]>>3&15;if(kind!==2||rate>12||ch<1||ch>2)return null;
  const z=get('stsz'),one=moov.getUint32(z.a+4),N=moov.getUint32(z.a+8),size=i=>one||moov.getUint32(z.a+12+i*4),co=get('stco')||get('co64'),big=co.t==='co64',C=moov.getUint32(co.a+4),off=i=>big?moov.getUint32(co.a+8+i*8)*2**32+moov.getUint32(co.a+12+i*8):moov.getUint32(co.a+8+i*4),sc=get('stsc'),S=moov.getUint32(sc.a+4),tt=get('stts');
  if(!N||moov.getUint32(tt.a+4)!==1||moov.getUint32(tt.a+12)!==1024)return null; // one steady stream of blocks
  const parts=[];let i=0,run=0;for(let c=0;c<C&&i<N;c++){while(run+1<S&&moov.getUint32(sc.a+8+(run+1)*12)<=c+1)run++;const n=Math.min(N-i,moov.getUint32(sc.a+12+run*12));let L=0;for(let k=0;k<n;k++)L+=size(i+k);const last=parts.at(-1);if(last&&last.o+last.n===off(c)&&last.n<4e6){last.n+=L}else parts.push({o:off(c),n:L,i});i+=n}
  if(i<N)return null;let sum=0;for(let k=0;k<N;k++)sum+=size(k);const out=new Uint8Array(sum+N*7);let w=0,k=0;
  for(let q=0;q<parts.length;q+=8){const got=await Promise.all(parts.slice(q,q+8).map(p=>f.slice(p.o,p.o+p.n).arrayBuffer()));for(const g of got){const u=new Uint8Array(g);let r=0;while(r<u.length&&k<N){const n=size(k++),h=n+7;out[w]=255;out[w+1]=241;out[w+2]=(kind-1)<<6|rate<<2|ch>>2;out[w+3]=(ch&3)<<6|h>>11;out[w+4]=h>>3&255;out[w+5]=(h&7)<<5|31;out[w+6]=252;out.set(u.subarray(r,r+n),w+7);w+=h;r+=n}}}
  if(k<N)return null;const b=await new OfflineAudioContext(2,1,48000).decodeAudioData(out.buffer);
  // where the sound starts, as the file's edit list has it: a bit to skip, or a silence first
  let skip=0,wait=0;const el_=find(trak,'edts','elst');if(el_){const v=moov.getUint8(el_.a)===1,n=moov.getUint32(el_.a+4);for(let e=0;e<n;e++){const q=el_.a+8+e*(v?20:12),dur=v?moov.getUint32(q)*2**32+moov.getUint32(q+4):moov.getUint32(q),hi=moov.getInt32(q+(v?8:4)),mt=v?hi*2**32+moov.getUint32(q+12):hi;if(mt<0)wait+=dur/scale;else{skip=mt/ts;break}}}
  tapSound.last={skip,wait};const a=Math.round((skip-wait)*48000);if(!a)return b;const o=new AudioBuffer({numberOfChannels:b.numberOfChannels,length:Math.max(1,b.length-a),sampleRate:48000});for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);a>0?o.copyToChannel(d.subarray(a),c):o.copyToChannel(d,c,-a)}return o}
const decodeClip=async f=>{try{const b=await tapSound(f);if(b)return b}catch(e){console.info('sound, the long way',e)}if(f.size>=5e8||finger&&f.size>=3e8)throw new Error('too big');return decode(f)};

async function soundOf(file,name){
  if(file.size>5e8)throw new Error('too big');const audio=await decode(file);if(audio.duration<.05)throw new Error('empty');
  return{id:uid(),kind:'sound',name,file,url:URL.createObjectURL(file),state:'ready',dur:audio.duration,audio,env:envelope(audio,.02),thumbs:[],samples:[],progress:1}}
// a picture is kept as a canvas, turned the right way up and no larger than a 4K frame needs
// so a picture can stand in for a video wherever one is drawn
const film=c=>Object.assign(c,{videoWidth:c.width,videoHeight:c.height,readyState:4,duration:1e6,currentTime:0,seeking:false,paused:true,ended:false,pause(){},load(){},play:async()=>{}});
async function openPic(m){
  const i=new Image();i.src=m.url;await i.decode();const k=Math.min(1,3840/Math.max(i.naturalWidth,i.naturalHeight)),w=Math.round(i.naturalWidth*k),h=Math.round(i.naturalHeight*k);if(!w||!h)throw new Error('no picture');
  const draw=(w,h)=>{const c=el('canvas',{width:w,height:h}),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(i,0,0,w,h);return c};m.img=film(draw(w,h));m.w=w;m.h=h;m.thumbs=[draw(Math.max(8,Math.round(48*w/h)),48)];m.gap=1}
async function analyse(m,tell){
  m.state='busy';renderBin();if(m.kind==='pic')return openPic(m);
  const v=makeVideo(m.url);
  try{await scan(m,v)}finally{v.removeAttribute('src');v.load()}
  if(m.dur<(finger?600:1200)){
    try{m.audio=await decodeClip(m.file);
      const env=envelope(m.audio,.02);m.env=env;
      for(const s of m.samples){const a=Math.floor(s.t/.02),b=Math.ceil((s.t+m.gap)/.02);let x=0;for(let i=a;i<b&&i<env.length;i++)x=Math.max(x,env[i]);s.loud=x}
    }catch(e){m.audio=null;m.sound=await hasSound(m.file)?'unreadable':'none';
      if(m.sound==='unreadable')tell('mute',m.name,n=>`Scrublane can't read the sound in ${n}, so it will play silent. The picture still works.`)}
  }else{m.sound='long';tell('long',m.name,(n,s)=>`${n} ${s?'are':'is'} too long for Scrublane to load the sound, so it will play silent. The picture still works.`)}
}
// looks for a sound track's marker in the file, to tell a silent clip from one whose sound can't be read
async function hasSound(f){
  const mb=1<<20,dec=new TextDecoder('latin1');
  for(const b of[f.slice(0,mb),f.slice(Math.max(0,f.size-4*mb))])if(/soun|A_(OPUS|VORBIS|AAC|MPEG|PCM|FLAC|AC3|EAC3|DTS)/.test(dec.decode(await b.arrayBuffer())))return true;
  return false}
const SOUND={none:'no sound',unreadable:"sound can't be read",long:'no sound (too long)'};
/* Where the subject is in a small picture: what moves, what has skin tones and what is sharp, with a pull to the middle.
   `sure` says how much it is in one place; a picture that is busy everywhere counts as "in the middle". */
function subject(g,prev,d,W,H){
  const X=new Float32Array(W),Y=new Float32Array(H);let all=0,move=0;if(prev)for(let i=0;i<g.length;i++)move+=Math.abs(g[i]-prev[i]);move/=g.length;
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x,R=d[i*4],G=d[i*4+1],B=d[i*4+2],skin=R>95&&G>40&&B>20&&R>G+12&&R>B+18&&R-G<100&&G>B*.85?1:0,edge=Math.abs(g[i]-g[i+1])+Math.abs(g[i]-g[i+W]),mo=prev?Math.max(0,Math.abs(g[i]-prev[i])-1.2*move):0;
    const v=(3*mo+.5*edge+.12*skin)*(1.15-.5*Math.abs(x/W-.5)-.4*Math.abs(y/H-.45));X[x]+=v;Y[y]+=v;all+=v}
  if(all<1e-6)return{fx:.5,fy:.5,sure:0};
  const mid=A=>{let s=0;for(let i=0;i<A.length;i++){s+=A[i];if(s>=all/2)return(i+.5)/A.length}return .5},fx=mid(X),fy=mid(Y);let near=0;for(let x=0;x<W;x++)if(Math.abs((x+.5)/W-fx)<.16)near+=X[x];
  return{fx,fy,sure:clamp((near/all-.38)/.35,0,1)}}
// the place in the frame that keeps that spot in view, as the Framing sliders count it
function placeFor(g,m,f){const[W,H]=SIZES[P.ratio],[w,h]=spread(g,m.w,m.h,W,H),one=(at,big,box)=>big-box<1?0:Math.round(clamp((.5-at)*big/((big-box)/2)*100,-100,100));return{x:one(g.mirror?1-f.fx:f.fx,w,W),y:one(f.fy,h,H)}}
function spotAt(m,a,b){let x=0,y=0,k=0,n=0;for(const s of m.samples)if(s.fx!=null&&s.t>=a-m.gap&&s.t<=b+m.gap){const v=s.sure+.02;x+=s.fx*v;y+=s.fy*v;k+=v;n++}if(!n)return null;const sure=clamp(1.3*(k/n-.02),0,1);return{fx:.5+(x/k-.5)*sure,fy:.5+(y/k-.5)*sure*.6,sure}}
function aimAt(g,m){ // for a new piece whose footage has another shape than the frame
  if(g.fit||g.turn)return;const f=m.kind?m.spot||(m.spot=spotOf(m.img)):spotAt(m,...span(g));if(f&&f.sure>.05)Object.assign(g,placeFor({...g,zoom:Math.max(g.zoom,g.move==='left'||g.move==='right'?1.25:1)},m,f),g.move==='left'||g.move==='right'?{x:0}:{})}
function spotOf(c){const W=64,H=36,x=el('canvas',{width:W,height:H}).getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(c,0,0,W,H);const d=x.getImageData(0,0,W,H).data,g=new Float32Array(W*H);for(let i=0;i<g.length;i++)g[i]=(d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11)/255;return subject(g,null,d,W,H)}
/* What a clip looks like, from the small pictures of it: how bright its middle is, how far dark and light are apart, how strong its colors
   are, and whether things that should be gray lean to orange or blue. The sums are the ones the picture itself goes through. */
function colorsOf(g,with_){
  const m=media.get(g.mid),px=[],src=m.thumbs&&m.thumbs.length?m.thumbs:m.img?[m.img]:[];if(!src.length)return null;const n=Math.min(6,src.length),a=g.hold?g.in:Math.min(srcTime(g,0),srcTime(g,g.dur)),b=g.hold?g.in:Math.max(srcTime(g,0),srcTime(g,g.dur)),c=el('canvas',{width:32,height:32}),x=c.getContext('2d',{willReadFrequently:true}),seen=new Set();
  for(let i=0;i<n;i++){const k=src.length===1?0:clamp(Math.round((a+(b-a)*(i+.5)/n)/(m.gap||1)),0,src.length-1);if(seen.has(k))continue;seen.add(k);x.drawImage(src[k],0,0,32,32);const d=x.getImageData(0,0,32,32).data;for(let j=0;j<d.length;j+=4)px.push([d[j]/255,d[j+1]/255,d[j+2]/255])}
  const L=with_?1+with_.light/200:1,C=with_?1+with_.contrast/200:1,K=with_?1+with_.color/100:1,lum=[];let chroma=0,lean=0,gray=0;
  for(const p of px){let q=p.map(v=>clamp((clamp(v*L,0,1)-.5)*C+.5,0,1));const y=q[0]*.213+q[1]*.715+q[2]*.072;q=q.map(v=>clamp(y+(v-y)*K,0,1));const hi=Math.max(...q),lo=Math.min(...q);lum.push(y);chroma+=hi-lo;if(hi-lo<.22&&y>.12&&y<.92){lean+=q[0]-q[2];gray++}}
  lum.sort((a,b)=>a-b);const at=u=>lum[Math.floor(u*(lum.length-1))];return{mid:at(.5),low:at(.05),high:at(.95),chroma:chroma/px.length,lean:gray>px.length*.15?lean/gray+(with_?with_.warm/400:0):null}}
function goodColors(g){ // part of the way to an even picture, so a night stays a night
  const c=colorsOf(g);if(!c)return null;const light=clamp(((c.mid+(.45-c.mid)*.55)/Math.max(.02,c.mid)-1)*200,-40,70),L=1+light/200,wide=Math.max(.08,Math.min(1,c.high*L)-c.low*L),contrast=clamp((.78/wide-1)*.5*200,-20,40);
  return{light:Math.round(light),contrast:Math.round(contrast),color:c.chroma<.03?0:Math.round(clamp((.26/c.chroma-1)*35,-12,25)),warm:c.lean==null?0:Math.round(clamp(-c.lean*160,-30,30))}}
function fixColors(list){const todo=list.map(g=>[g,goodColors(g)]).filter(q=>q[1]);if(!todo.length){toast("Scrublane can't see the colors of this clip.");return}commit(()=>{for(const[g,c]of todo)Object.assign(g,c)});chime('done');toast(todo.length>1?`Evened out the colors of ${todo.length} clips. Undo takes it back.`:'Evened out the colors. Undo takes it back.')}
function matchColors(g){
  const p=P.segs[P.segs.indexOf(g)-1],a=p&&colorsOf(p,p),b=colorsOf(g);if(!a||!b){toast("Scrublane can't see the colors of these clips.");return}
  const light=clamp((a.mid/Math.max(.02,b.mid)-1)*200,-90,100),L=1+light/200,contrast=clamp(((a.high-a.low)/Math.max(.08,Math.min(1,b.high*L)-b.low*L)-1)*200,-60,80);
  commit(()=>Object.assign(g,{light:Math.round(light),contrast:Math.round(contrast),color:Math.round(clamp((a.chroma/Math.max(.03,b.chroma)-1)*100,-60,60)),warm:a.lean==null||b.lean==null?p.warm:Math.round(clamp((a.lean-b.lean)*300,-60,60)),look:p.look,lookBy:p.lookBy,vig:p.vig}));chime('done');toast('This clip now looks like the one before it. Undo takes it back.')}
function followIt(g){ // points every half second, evened out so the frame glides
  const m=media.get(g.mid),n=Math.max(2,Math.ceil(g.dur/.5)+1),at=i=>Math.min(g.dur,i*g.dur/(n-1)),raw=Array.from({length:n},(_,i)=>{const t=srcTime(g,at(i));return spotAt(m,t-.35,t+.35)});if(raw.some(f=>!f)||raw.every(f=>f.sure<.08)){toast("Scrublane can't tell what to follow here. Drag the picture in the preview instead.");return}
  let S=raw;for(let k=0;k<2;k++)S=S.map((f,i)=>{const a=S[Math.max(0,i-1)],b=S[Math.min(n-1,i+1)];return{fx:(a.fx+2*f.fx+b.fx)/4,fy:(a.fy+2*f.fy+b.fy)/4}});
  commit(()=>{if(g.zoom<1.1)g.zoom=1.1;g.move='own';g.keys=S.map((f,i)=>({t:at(i),...vals(g),...placeFor(g,m,f),lin:true}))});chime('made');toast('The frame now follows what moves. Undo takes it back.')}
async function scan(m,v){
  if(v.readyState<1)await once(v,'loadedmetadata');
  if(!isFinite(v.duration)){v.currentTime=1e7;await once(v,'durationchange').catch(()=>{});}
  m.dur=v.duration;m.w=v.videoWidth;m.h=v.videoHeight;
  if(!m.w||!isFinite(m.dur)||m.dur<.1)throw new Error('no picture');
  const gap=Math.max(.2,m.dur/240),W=64,H=36,small=el('canvas',{width:W,height:H}),sx=small.getContext('2d',{willReadFrequently:true});
  const th=48,tw=Math.max(16,Math.round(th*m.w/m.h));let prev=null,raw=[];
  for(let t=0;t<m.dur-.03;t+=gap){
    if(!media.has(m.id))throw new Error('removed');
    await seek(v,t);
    sx.drawImage(v,0,0,W,H);
    const d=sx.getImageData(0,0,W,H).data,g=new Float32Array(W*H);let sum=0,sq=0,edge=0,diff=0;
    for(let i=0;i<g.length;i++){g[i]=(d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11)/255;sum+=g[i];sq+=g[i]*g[i]}
    for(let y=0;y<H-1;y++)for(let x=0;x<W-1;x++){const i=y*W+x;edge+=Math.abs(g[i]-g[i+1])+Math.abs(g[i]-g[i+W])}
    if(prev)for(let i=0;i<g.length;i++)diff+=Math.abs(g[i]-prev[i]);
    const prevWas=prev;prev=g;const n=g.length,mean=sum/n;
    raw.push({...subject(g,prevWas,d,W,H),t,diff:diff/n,edge:edge/n,mean,con:Math.sqrt(Math.max(0,sq/n-mean*mean))});
    const c=el('canvas',{width:tw,height:th});c.getContext('2d').drawImage(v,0,0,tw,th);m.thumbs.push(c);
    m.progress=t/m.dur;if(raw.length%8===0)renderBin();
  }
  m.gap=gap;
  if(raw.length>1)raw[0].diff=raw[1].diff;
  // a scene cut is one lone spike; steady high values are just fast motion
  m.samples=raw.map((r,i)=>({t:r.t,fx:r.fx,fy:r.fy,sure:r.sure,cut:i>0&&r.diff>.12&&r.diff>2.2*Math.max(i>1?raw[i-1].diff:0,raw[i+1]?raw[i+1].diff:0),motion:r.diff/Math.sqrt(gap/.2),sharp:r.edge,
    light:clamp(Math.min(r.mean/.18,(1-r.mean)/.12),0,1)*clamp(r.con/.08,0,1),loud:0}));
}
function envelope(buf,hop){const n=Math.round(buf.sampleRate*hop),N=Math.ceil(buf.length/n),out=new Float32Array(N);
  for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<N;i++){let s=0;const e=Math.min(d.length,(i+1)*n);for(let j=i*n;j<e;j++)s+=d[j]*d[j];out[i]+=s/n}}
  for(let i=0;i<N;i++)out[i]=Math.sqrt(out[i]/buf.numberOfChannels);return out}
