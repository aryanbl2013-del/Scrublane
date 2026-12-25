'use strict';
/* ───────── Song: beats and energy ───────── */
async function loadSong(f,tell){
  $('songBox').replaceChildren(el('p',{className:'hint',textContent:'Finding the beat…'}));
  try{
    const buf=await decode(f);
    const b=await findBeats(buf);
    const s={id:uid(),file:f,name:f.name,buf,dur:buf.duration,finder:FINDER,...b};songs.set(s.id,s);commit(()=>{song=s;P.songId=s.id;P.songStart=0;P.offbeat=false});return;
  }catch(e){console.warn(e);tell('song',f.name,n=>`${n} won't open. Try an MP3, M4A or WAV file.`)}
  renderSong();refresh();
}
function fft(re,im,T=fft){const n=re.length;
  for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let len=2;len<=n;len<<=1){const h=len>>1,st=n/len;for(let i=0;i<n;i+=len)for(let k=0;k<h;k++){const c=T.cos[k*st],s=T.sin[k*st],a=i+k,b=a+h,xr=re[b]*c-im[b]*s,xi=re[b]*s+im[b]*c;re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi}}}
const turns=n=>({cos:Float64Array.from({length:n/2},(_,i)=>Math.cos(2*Math.PI*i/n)),sin:Float64Array.from({length:n/2},(_,i)=>-Math.sin(2*Math.PI*i/n))});
const FINDER=4; // goes up when the beat finder gets better, so songs saved with an older one are heard again
async function findBeats(buf){
  const sr=22050,N=1024,hop=256,off=new OfflineAudioContext(1,Math.ceil(buf.duration*sr),sr),s=off.createBufferSource();
  s.buffer=buf;s.connect(off.destination);s.start();
  const x=(await off.startRendering()).getChannelData(0);
  fft.cos=new Float64Array(N/2);fft.sin=new Float64Array(N/2);for(let i=0;i<N/2;i++){fft.cos[i]=Math.cos(2*Math.PI*i/N);fft.sin[i]=-Math.sin(2*Math.PI*i/N)}
  const win=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N));
  const F=Math.max(1,Math.floor((x.length-N)/hop)+1),low=new Float32Array(F),fps=sr/hop,EDGE=[1,6,19,91,256,512],BAND=new Uint8Array(N/2).map((_,k)=>Math.max(0,EDGE.findLastIndex(e=>k>=e))),WIDE=[5,10,20,40,80,160,320,512],WW=[2,1.5,1,1,1,1,1,.5],wide=new Float32Array(F),bands=[0,1,2,3,4].map(()=>new Float32Array(F)); // up to about 110, 390, 1950, 5500 and 11000 Hz
  let prev=new Float32Array(N/2),cur=new Float32Array(N/2),was=new Float32Array(N/2);const re=new Float64Array(N),im=new Float64Array(N);
  for(let f=0;f<F;f++){
    for(let i=0;i<N;i++){re[i]=(x[f*hop+i]||0)*win[i];im[i]=0}
    fft(re,im);let b=0;
    for(let q=0,k=1;q<8;q++){let v=0;const n=WIDE[q]-k;for(;k<WIDE[q];k++){const p=Math.hypot(re[k],im[k]),e=Math.log1p(10*p);cur[k]=Math.sqrt(p);const d=cur[k]-prev[k];
      if(f&&d>0){bands[BAND[k]][f]+=d;if(k<8)b+=d}if(f&&e>was[k])v+=e-was[k];was[k]=e}wide[f]+=v/n*WW[q]}
    low[f]=b;[prev,cur]=[cur,prev];
    if(f%4000===3999)await new Promise(r=>setTimeout(r));
  }
  // how much more than its surroundings each moment jumps, in units of the usual jump
  const R=Math.round(fps*.5),jumps=a=>{const o=new Float32Array(F);let run=0;for(let i=0;i<Math.min(R,F);i++)run+=a[i];
    for(let i=0;i<F;i++){if(i+R<F)run+=a[i+R];if(i-R-1>=0)run-=a[i-R-1];o[i]=Math.max(0,a[i]-run/(Math.min(F-1,i+R)-Math.max(0,i-R)+1))}
    // measured against the few seconds around it, so quiet parts of a song count as well
    const sq=new Float64Array(F+1);for(let i=0;i<F;i++)sq[i+1]=sq[i]+o[i]*o[i];const w=Math.round(fps*3),whole=Math.sqrt(sq[F]/F)||1;
    return o.map((v,i)=>{const a=Math.max(0,i-w),b=Math.min(F,i+w);return v/(Math.sqrt((sq[b]-sq[a])/(b-a))+.15*whole)})};
  // the thump of kicks and snares, from about 110 to 390 Hz, counts most: bass notes and hi-hats often play between the beats
  const O=new Float32Array(F);bands.forEach((b,k)=>{const w=[.5,2,1.2,.5,.1][k],q=jumps(b);for(let i=0;i<F;i++)O[i]+=w*Math.min(q[i],5)/2});
  // The tempo comes from the whole sound and the drums together. A real beat repeats after one, two and four beats, so all three have to hold:
  // multiplied, one weak repeat is enough to rule a tempo out. Added up, a tempo a third too slow used to win in fast songs.
  const unit=a=>{let v=0,m=0;for(const x of a)m+=x/F;for(const x of a)v+=(x-m)**2;v=Math.sqrt(v/F)||1;return a.map(x=>(x-m)/v)};
  const parts=[wide,bands[0],bands[1]].map(b=>unit(jumps(b))),drums=unit(O),pace=drums.map((v,i)=>.5*v+.5*parts[0][i]+.25*parts[1][i]+.5*parts[2][i]);
  const lo=Math.floor(fps*60/200),hi=Math.ceil(fps*60/60),raw=[],ac=[];
  for(let L=0;L<=hi*4+6;L++){let v=0;for(let i=L;i<F;i++)v+=pace[i]*pace[i-L];raw[L]=v/Math.max(1,F-L,F*.3)}
  const near=(L,w)=>{let m=.02*raw[0];for(let i=L-w;i<=L+w;i++)m=Math.max(m,raw[i]||0);return m/(raw[0]||1)};
  for(let L=lo-1;L<=hi+1;L++)ac[L]=near(L,0)*near(2*L,1)*near(4*L,2)**2*Math.exp(-.5*(Math.log2(fps*60/L/120)/.9)**2);
  let best=lo;for(let L=lo;L<=hi;L++)if(ac[L]>ac[best])best=L;
  const den=raw[best-1]-2*raw[best]+raw[best+1];let per=best+(den<0?clamp(.5*(raw[best-1]-raw[best+1])/den,-.5,.5):0);
  // beat tracking by dynamic programming (Ellis 2007), held close to the tempo so it doesn't zigzag between a drum and the gap after it
  const C=new Float32Array(F),B=new Int32Array(F).fill(-1);
  for(let i=0;i<F;i++){let m=0,mj=-1;for(let d=Math.round(per/2);d<=Math.round(per*2);d++){const j=i-d;if(j<0)break;const q=Math.log(d/per),v=C[j]-400*q*q;if(v>m){m=v;mj=j}}C[i]=O[i]+m;B[i]=mj}
  let end=F-1;for(let i=Math.max(0,F-Math.round(per*2));i<F;i++)if(C[i]>C[end])end=i;
  let fr=[];for(let i=end;i>=0;i=B[i])fr.push(i);fr.reverse();
  // Most songs keep one steady tempo. If one even grid fits about as well as the beats found one by one, it is used instead,
  // because it can't slip where the music goes quiet.
  if(fr.length>8){const near=new Float32Array(F);for(let i=0;i<F;i++)near[i]=Math.max(O[i],.8*(O[i-1]||0),.8*(O[i+1]||0));
    const fit=(q,a)=>{let v=0,n=0;for(let x=a;x<F;x+=q){v+=near[Math.round(x)]||0;n++}return v/n};let g=null;const fine=per*per/F/2;
    for(let q=per*.985;q<=per*1.015;q+=fine)for(let a=0;a<q;a+=2){const v=fit(q,a);if(!g||v>g.v)g={v,q,a}}
    for(let a=g.a-2;a<=g.a+2;a+=.5)for(let q=g.q-fine;q<=g.q+fine;q+=fine/3){if(a<0)continue;const v=fit(q,a);if(v>g.v)g={v,q,a}}
    // Where the beat falls: a grid twice as fine also touches the hits a slow count skips, so it decides most, and then every other point of it is kept.
    // Square roots, so many fair hits count for more than a few loud ones.
    const top=g.v,even=(q,a)=>{let v=0,n=0;for(let x=a;x<F;x+=q){v+=Math.sqrt(near[Math.round(x)]||0);n++}return v/n};let w=null;
    for(let a=0;a<g.q;a+=.5){const v=even(g.q,a)+8*even(g.q/2,a%(g.q/2));if(!w||v>w.v)w={v,a}}g.a=w.a;
    const loose=fr.reduce((s,f)=>s+near[f],0)/fr.length;
    if(top>0.7*loose){fr=[];for(let x=g.a;x<F;x+=g.q)fr.push(Math.round(x));per=g.q}}
  const beats=fr.map(f=>(f*hop+N/2)/sr);
  // bar line: the beat-in-four with the strongest bass hits
  const ph=[0,0,0,0];fr.forEach((f,i)=>{let v=0;for(let j=-3;j<=3;j++)v=Math.max(v,low[f+j]||0);ph[i%4]+=v});
  const phase=ph.indexOf(Math.max(...ph));
  // smoothed loudness, 0–1 against the song's own range
  const e=envelope(buf,.05),sm=new Float32Array(e.length),w=10;for(let i=0;i<e.length;i++){let a=0,n=0;for(let j=Math.max(0,i-w);j<=Math.min(e.length-1,i+w);j++){a+=e[j];n++}sm[i]=a/n}
  const so=[...sm].sort((a,b)=>a-b),p=so[Math.floor(so.length*.1)],q=so[Math.floor(so.length*.95)];
  const flat=q-p<q*.15;
  const curve={sm,p,q,flat};return{beats,phase,bpm:60*fps/per,curve,energy:energyOf(curve),peaks:envelope(buf,.01)};
}
function energyOf({sm,p,q,flat}){return t=>flat?.6:clamp((sm[Math.round(t/.05)]||0)-p,0,q-p)/(q-p||1)}

/* ───────── Making a song ─────────
   A whole song from nothing but sums: drums, bass, chords and a tune, with an opening, a build, a drop and an ending. No recordings are used, so
   nobody else's music is in it. The same number always gives the same song. */
const TUNES={
  upbeat:{name:'Upbeat',bpm:124,kick:'x...x...x...x...',snare:'....x.......x...',hat:'..x...x...x...x.',open:'..x...x...x...x.',bass:'..x..xx...x..x.x',saw:'sawtooth',lead:'square',cut:2600},
  hard:{name:'Hard',bpm:142,kick:'x......x..x.....',snare:'........x.......',hat:'x.x.x.x.x.xxx.x.',open:'..............x.',bass:'x......x..x.....',saw:'sawtooth',lead:'square',cut:2600,deep:true},
  chill:{name:'Chill',bpm:86,kick:'x......x..x.....',snare:'....x.......x...',hat:'x.x.x.x.x.x.x.xx',open:'................',bass:'x.....x...x...x.',saw:'triangle',lead:'sine',cut:900,swing:.17,soft:true},
  dreamy:{name:'Dreamy',bpm:104,kick:'x...x...x...x...',snare:'....x.......x...',hat:'..x...x...x...x.',open:'......x.......x.',bass:'x.x.x.x.x.x.x.x.',saw:'sawtooth',lead:'triangle',cut:1700}};
const CHORDS=[[0,5,2,6],[0,3,5,4],[5,3,0,4],[0,2,3,5],[0,6,5,6]],SCALE=[0,2,3,5,7,8,10];
const hit=(long,f)=>{const n=Math.round(long*48000),b=new AudioBuffer({length:n,sampleRate:48000}),d=b.getChannelData(0);let v=0;for(let i=0;i<n;i++){v=f(i/48000,i,v);d[i]=v}return b};
async function compose_(kind,secs,seed){
  const T=TUNES[kind],r=rng(seed*6151+kind.length),bpm=T.bpm+Math.round(r()*6-3),beat=60/bpm,step=beat/4,bars=Math.max(4,Math.round(secs/(beat*4))),N=Math.ceil((bars*beat*4+2)*48000),c=new OfflineAudioContext(2,N,48000);
  const root=45+Math.floor(r()*8),prog=CHORDS[Math.floor(r()*CHORDS.length)],note=(deg,oct=0)=>440*2**((root+SCALE[(deg%7+7)%7]+12*(Math.floor(deg/7)+oct)-69)/12);
  // how full each bar is: 0 only chords, 1 a groove, 2 building up, 3 everything, 4 the last bar
  const drop=Math.max(2,Math.min(16,Math.round(bars*.28/2)*2)),rest=bars>=20?Math.round(bars*.6/4)*4:-1,plan=Array.from({length:bars},(_,i)=>i===bars-1?4:i<drop?(i<drop/2?0:i===drop-1?2:1):rest>0&&i>=rest&&i<rest+4?(i===rest+3?2:0):3);
  const noise=new AudioBuffer({length:96000,sampleRate:48000});{const d=noise.getChannelData(0),q=rng(9);for(let i=0;i<d.length;i++)d[i]=q()*2-1}const Z=noise.getChannelData(0);
  const out=c.createGain(),squash=c.createWaveShaper(),drums=c.createGain(),pump=c.createGain(),wet=c.createGain(),room=c.createConvolver(),echo=c.createDelay(2),back=c.createGain(),side=c.createStereoPanner();
  squash.curve=Float32Array.from({length:1025},(_,i)=>Math.tanh((i-512)/512*1.6)/Math.tanh(1.6));out.gain.value=.62;out.connect(squash).connect(c.destination);drums.connect(out);pump.connect(out);
  const ir=new AudioBuffer({numberOfChannels:2,length:86400,sampleRate:48000});for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch),q=rng(21+ch);for(let i=0;i<d.length;i++)d[i]=(q()*2-1)*Math.exp(-i/48000*3.4)}room.buffer=ir;wet.gain.value=T.soft?.32:.24;wet.connect(room).connect(pump);
  echo.delayTime.value=step*3;back.gain.value=.36;side.pan.value=.35;echo.connect(back).connect(echo);echo.connect(side).connect(pump);echo.connect(wet);
  const tune=c.createGain(),send=c.createGain();send.gain.value=.55;tune.connect(pump);tune.connect(send).connect(echo);
  let ph=0;const kick=hit(.42,(t,i)=>{if(!i)ph=0;ph+=(T.deep?42:47)+(T.soft?70:135)*Math.exp(-t*36);return(Math.sin(ph/48000*2*Math.PI)*Math.exp(-t*(T.deep?6:8))+(t<.004?Z[i]*.4:0))*.95}),
    snare=hit(.28,(t,i)=>(Z[i]*.75*Math.exp(-t*(T.soft?26:17))+Math.sin(2*Math.PI*188*t)*.5*Math.exp(-t*24))*(T.soft?.5:.72)),
    shut=hit(.06,(t,i)=>(Z[i+1]-Z[i])*.34*Math.exp(-t*(T.soft?95:75))),ring_=hit(.3,(t,i)=>(Z[i+1]-Z[i])*.26*Math.exp(-t*13)),crash=hit(1.9,(t,i)=>(Z[i%95000+1]-Z[i%95000])*.4*Math.exp(-t*2.3)),boom=hit(1.6,t=>Math.sin(2*Math.PI*(38*t+6*(1-Math.exp(-t*9))))*Math.exp(-t*2.6)*.9);
  const one=(b,t,v=1,to=drums)=>{const s=c.createBufferSource(),g=c.createGain();s.buffer=b;g.gain.value=v;s.connect(g).connect(to);s.start(t)};
  const tone=(type,f,t,long,v,to,{cut=0,slide=0,a=.006,off=0}={})=>{const o=c.createOscillator(),g=c.createGain();o.type=type;o.detune.value=off;o.frequency.setValueAtTime(slide?f*slide:f,t);if(slide)o.frequency.exponentialRampToValueAtTime(f,t+.07);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.setValueAtTime(v,t+Math.max(a,long*.55));g.gain.linearRampToValueAtTime(0,t+long);
    if(cut){const q=c.createBiquadFilter();q.type='lowpass';q.frequency.setValueAtTime(cut*2.2,t);q.frequency.exponentialRampToValueAtTime(cut,t+long*.6);o.connect(q).connect(g)}else o.connect(g);g.connect(to);o.start(t);o.stop(t+long+.01)};
  const pads=c.createBiquadFilter();pads.type='lowpass';pads.Q.value=.8;pads.connect(pump);pads.connect(wet);
  // the tune: one phrase of two bars that comes back over every chord, now and then with other notes at its end
  const line=Array.from({length:32},(_,i)=>r()<(i%4===0?.8:i%2===0?.5:T.soft?.08:.2)?[0,2,4,7,9,4,6,2][Math.floor(r()*8)]:null),turn=line.map((v,i)=>i<20?v:r()<.5?[0,2,4,7,11][Math.floor(r()*5)]:null);
  const at=(b,i)=>b*beat*4+i*step+(i%2&&T.swing?step*T.swing*1.6:0);
  for(let b=0;b<bars;b++){
    const p=plan[b],t=b*beat*4,ch=prog[b%4],full=p===3;
    if(p===4){for(const q of[0,2,4,7])for(const o of[-7,7])tone(T.saw,note(ch*0+q),t,beat*4,.045,pads,{off:o});tone('sine',note(0,-1),t,beat*4,.4,pump);one(kick,t);one(crash,t,.7);one(boom,t,.5);pads.frequency.setValueAtTime(T.cut,t);pads.frequency.exponentialRampToValueAtTime(200,t+beat*4);continue}
    const open_=p===0?.28:p===1?.5:p===2?.6:1;pads.frequency.setValueAtTime(T.cut*open_,t);if(p===2)pads.frequency.exponentialRampToValueAtTime(T.cut*2.4,t+beat*4-.02);
    for(const q of[0,2,4,...(r()<.5?[6]:[7])])for(const o of[-8,8])tone(T.saw,note(ch+q),t,beat*4+.03,(T.saw==='triangle'?.075:T.deep?.06:.036)*(full?1:1.25),pads,{off:o,a:p===0?.12:.02});
    for(let i=0;i<16;i++){const w=at(b,i);
      if(p>=1&&p!==2&&T.kick[i]==='x'){one(kick,w,p===3?1:.8);const g=pump.gain;g.setValueAtTime(T.soft?.7:.34,w);g.linearRampToValueAtTime(1,w+Math.min(.24,step*2.6))}
      if(p>=1&&p!==2&&T.snare[i]==='x')one(snare,w,full?1:.6);
      if(p===2&&(i<8?i%4===0:i<12?i%2===0:true))one(snare,w,.25+.5*i/16);
      if(p>=1&&T.hat[i]==='x')one(shut,w,(i%4===0?.8:.55)*(full?1:.7));if(full&&T.open[i]==='x')one(ring_,w,.7);
      if(full&&T.bass[i]==='x'){const n=1+[...T.bass.slice(i+1)+'x'].indexOf('x');if(T.deep)tone('sine',note(ch,-1),w,step*n*1.02,.75,pump,{slide:i?1:1.5});else tone(T.soft?'triangle':'sawtooth',note(ch,-1),w,step*Math.min(n,3)*.96,T.soft?.42:.3,pump,{cut:T.soft?500:520})}
      const k=(b%4>1?turn:line)[(b%2)*16+i];if(k!=null&&(p===3||p===0&&i%4===0||p===1&&i%2===0)){const v=(T.lead==='sine'?.2:T.lead==='triangle'?.16:T.deep?.1:.055)*(full?1:.75);tone(T.lead,note(ch+k,1),w,step*(T.soft?2.4:1.5),v,tune,{cut:T.lead==='sine'||T.lead==='triangle'?0:2400})}}
    if(p===2){const s=c.createBufferSource(),q=c.createBiquadFilter(),g=c.createGain();s.buffer=noise;s.loop=true;q.type='bandpass';q.Q.value=1.2;q.frequency.setValueAtTime(400,t);q.frequency.exponentialRampToValueAtTime(7000,t+beat*4);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.2,t+beat*3.9);g.gain.linearRampToValueAtTime(0,t+beat*4);s.connect(q).connect(g).connect(out);s.start(t);s.stop(t+beat*4)}
    if(full&&plan[b-1]!==3){one(crash,t,.8);one(boom,t,.8)}}
  const buf=await c.startRendering(),L=[buf.getChannelData(0),buf.getChannelData(1)];level(L,10**(clamp(-12.5-loudness(L),-20,20)/20));for(const x of L)for(let i=0,n=24000;i<n;i++)x[N-1-i]*=i/n;
  return{buf,bpm,beats:Array.from({length:bars*4+1},(_,i)=>i*beat),phase:0}}
const wavOf=(b,name)=>{const L=b.getChannelData(0),R=b.numberOfChannels>1?b.getChannelData(1):null,ch=R?2:1,d=new DataView(new ArrayBuffer(44+b.length*2*ch)),w=(p,t)=>{for(let i=0;i<4;i++)d.setUint8(p+i,t.charCodeAt(i))},r=b.sampleRate;w(0,'RIFF');d.setUint32(4,36+b.length*2*ch,true);w(8,'WAVE');w(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,ch,true);d.setUint32(24,r,true);d.setUint32(28,r*2*ch,true);d.setUint16(32,2*ch,true);d.setUint16(34,16,true);w(36,'data');d.setUint32(40,b.length*2*ch,true);
  for(let i=0,p=44;i<b.length;i++){d.setInt16(p,clamp(L[i],-1,1)*32767,true);p+=2;if(R){d.setInt16(p,clamp(R[i],-1,1)*32767,true);p+=2}}return new File([d.buffer],name,{type:'audio/wav'})};
// a song written here lets go of its sound once another one takes its place, and gets it back from its file when an undo brings it in
async function wakeSong(){const s=song;if(s&&!s.buf&&!waking&&s.file)try{s.buf=await decode(s.file)}catch(e){console.warn(e)}}
let mood='upbeat',songLen='60',composing=false;
async function makeSong(kind=mood,secs=songLen){
  if(composing)return;composing=true;let good=false;renderSong();renderButtons();
  try{const seed=1+Math.floor(Math.random()*1e6),q=await compose_(kind,+secs,seed),taken=new Set([...songs.values()].map(s=>s.name));let k=1;while(taken.has(`${TUNES[kind].name} ${k}`))k++;const name=`${TUNES[kind].name} ${k}`,b=await findBeats(q.buf);
    const s={id:uid(),file:wavOf(q.buf,name+'.wav'),name,buf:q.buf,dur:q.buf.duration,finder:FINDER,...b,beats:q.beats,phase:0,bpm:q.bpm};for(const o of songs.values())if(o.made)o.buf=null;s.made=true;songs.set(s.id,s);composing=false;commit(()=>{song=s;P.songId=s.id;P.songStart=0;P.offbeat=false});good=true;chime('made');toast(P.segs.length?`${name} is in. Make another version to cut on its beat.`:`${name} is ready, ${Math.round(q.bpm)} BPM.`)}
  catch(e){console.warn('song',e);toast("Scrublane couldn't make a song just now. Try again.")}
  composing=false;renderSong();renderButtons();return good}

/* short sounds for cuts and jokes, made the same way */
const BLIPS={Whoosh:[.55,(t,i,v,z)=>{const e=Math.sin(Math.PI*Math.min(1,t/.55))**2,k=.03+.32*Math.sin(Math.PI*t/.55);return v+(z*e-v)*k}],
  Hit:[1.3,(t,i,v,z)=>Math.tanh(2.2*(Math.sin(2*Math.PI*(42*t+7*(1-Math.exp(-t*14))))*Math.exp(-t*3.6)+(t<.05?z*.7*Math.exp(-t*60):0)+z*.06*Math.exp(-t*6)))*.8],
  Riser:[1.8,(t,i,v,z)=>{const u=t/1.8;return(z*.35*u*u+Math.sin(2*Math.PI*(160*t+190*t*t))*.3*u)*Math.min(1,(1.8-t)*60)}],
  Pop:[.12,t=>Math.sin(2*Math.PI*(420*t+2600*t*t))*Math.exp(-t*38)*.9],
  Snap:[.16,(t,i,v,z)=>z*(Math.exp(-t*90)+(t>.012?.8*Math.exp(-(t-.012)*70):0))*.7],
  Ding:[1.4,t=>(Math.sin(2*Math.PI*1318*t)*.5+Math.sin(2*Math.PI*2637*t)*.22+Math.sin(2*Math.PI*3951*t)*.1)*Math.exp(-t*4)*Math.min(1,t*600)],
  Shutter:[.2,(t,i,v,z)=>z*.7*(Math.exp(-t*140)+(t>.09?Math.exp(-(t-.09)*110):0))],
  Laser:[.4,t=>Math.sin(2*Math.PI*(1500*t-1500*t*t))*Math.exp(-t*7)*.5]};
function blip(name){ // the sound, ready to put on a track; one copy per project
  const have=assets().find(m=>m.kind==='sound'&&m.blip===name||m.kind==='sound'&&m.name===name);if(have)return have;const[long,f]=BLIPS[name],q=rng(name.length*77),b=hit(long,(t,i,v)=>f(t,i,v,q()*2-1));let top=0;for(const v of b.getChannelData(0))top=Math.max(top,Math.abs(v));for(let d=b.getChannelData(0),i=0;i<d.length;i++)d[i]*=.8/top;
  const file=wavOf(b,name+'.wav'),m={id:uid(),kind:'sound',blip:name,name,file,url:URL.createObjectURL(file),state:'ready',dur:b.duration,audio:b,env:envelope(b,.02),thumbs:[],samples:[],progress:1};media.set(m.id,m);return m}
