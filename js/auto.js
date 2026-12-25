'use strict';
/* ───────── Auto edit ───────── */
const STYLES={
  beat:{name:'Beat montage',desc:'Cuts land on the beat, faster when the song gets loud.'},
  hype:{name:'Hype',desc:'Quick cuts, speed ramps, shakes and flashes. Not safe for people with photosensitive epilepsy.'},
  cinematic:{name:'Cinematic',desc:'Long slow shots, film color, fades and black bars.'},
  highlights:{name:'Highlights',desc:'The best moments of long clips, with their own sound.'},
  talking:{name:'Talking',desc:'Cuts the silences out of someone speaking.'},
  whole:{name:'Full clips',desc:'Every clip in full, in the order you added them. The song goes quiet when someone talks.'}};
const talky=k=>k==='talking'||k==='whole',TUNE={beat:'upbeat',hype:'hard',cinematic:'dreamy',highlights:'upbeat'}; // edits that follow what is said; the mood of a song for the others
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

function scored(){ // rank every sampled moment against all the footage
  const ms=shots().filter(m=>m.state==='ready'),all=ms.flatMap(m=>m.samples);
  const rank=k=>{const v=all.map(s=>s[k]).sort((a,b)=>a-b),n=v.length-1||1;if(v[0]===v[v.length-1])return()=>.5;
    return x=>{let a=0,b=v.length;while(a<b){const c=a+b>>1;v[c]<x?a=c+1:b=c}return clamp(a/n,0,1)}};
  const mo=rank('motion'),sh=rank('sharp'),lo=rank('loud');
  return ms.map(m=>m.kind?{m,s:[{t:0,cut:false,motion:.35,q:.6}]}:({m,s:m.samples.map(s=>({t:s.t,cut:s.cut,motion:mo(s.motion),q:.4*sh(s.sharp)+.4*s.light+.2*lo(s.loud)}))}));
}
function songWindow(len,r,first){ // best stretch to start from: a calmer opening that lifts
  if(!song||song.dur<=len+1)return 0;
  const c=[];beats().forEach((b,i)=>{if((i-song.phase)%4||b+len>song.dur)return;
    let a=0,z=0;for(let k=0;k<20;k++){const e=song.energy(b+len*k/20);k<4?a+=e/4:z+=e/16}c.push({b,v:z-.45*a})});
  c.sort((a,b)=>b.v-a.v);const top=[];for(const x of c){if(top.every(y=>Math.abs(y.b-x.b)>8))top.push(x);if(top.length===3)break}
  return top.length?top[first?0:Math.floor(r()*top.length)].b:0;
}
function musicEdit(kind,len,seed){
  const r=rng(seed*7919),src=scored(),first=!versions.some(v=>v.style===kind);
  if(song&&song.dur>=2)len=len?Math.min(len,song.dur):song.dur;else len=len||30; // a sound of a second or so is no song to cut to
  const start=songWindow(len,r,first);
  let grid,phase=0;
  if(song){const i0=Math.max(0,beats().findIndex(b=>b>=start-.02));grid=beats().slice(i0).filter(b=>b<=start+len+.02).map(b=>b-start);phase=((song.phase-i0)%4+4)%4;if(!(grid[0]<=.05)){grid.unshift(0);phase++}else grid[0]=0}
  if(!grid||grid.length<3){grid=[];phase=0;for(let t=0;t<=len+.01;t+=.5)grid.push(t)}
  const E=t=>song?song.energy(start+t):.6;
  // 1. find the drop: the beat with the biggest jump in loudness
  let dropAt=-1,jump=.22;if(song)grid.forEach((t,i)=>{if(!i||i>grid.length-3)return;const j=E(t+.5)-E(Math.max(0,t-.5));if(j>jump){jump=j;dropAt=i}});
  // 2. choose cut points, always cutting on the drop
  const slots=[],minD={beat:.42,hype:.21,cinematic:1.8}[kind];
  for(let i=0;i<grid.length-1;){
    const e=E(grid[i]+.2),bar=((i-phase)%4+4)%4;
    let n=kind==='beat'?(e>.7?(r()<.4?1:2):e>.35?2:4):kind==='hype'?(e>.7?(r()<.22?.5:1):e>.35?(r()<.6?1:2):2):(e>.65||r()<.5?4:8);
    if(n>=1)n=n>4?(bar===0?n:4-bar):Math.min(n,4-bar);
    while(i+n<grid.length-1&&grid[Math.floor(i+n)]-grid[i]<minD&&n>=1)n+=kind==='cinematic'?4:1;
    if(i<dropAt&&i+n>dropAt)n=dropAt-i;
    if(n===.5&&(grid[i+1]-grid[i])/2<minD)n=1;
    if(n===.5){const mid=(grid[i]+grid[i+1])/2;slots.push({a:grid[i],b:mid,e,bar},{a:mid,b:grid[i+1],e,bar:-1});i++}
    else{const j=Math.min(grid.length-1,i+n);slots.push({a:grid[i],b:grid[j],e,bar});i=j}
  }
  if(slots.length>1&&slots.at(-1).b-slots.at(-1).a<minD){const l=slots.pop();slots.at(-1).b=l.b}
  const drop=dropAt<0?-1:slots.findIndex(s=>s.a===grid[dropAt]);
  // 3. pick a moment for each slot
  const used=new Map(src.map(x=>[x.m.id,[]]));let last=null,repeats=0;
  const segs=slots.map((s,i)=>{
    const d=s.b-s.a,ramp=kind==='hype'&&d>=.55&&(i===drop||r()<.5),speed=kind==='cinematic'?.75:ramp?1.35:kind==='hype'&&s.e>.6?1.15:1;
    let best=null;
    for(const x of src){
      const pic=!!x.m.kind,need=pic?d:Math.min(d*speed,x.m.dur),n=pic?1:Math.max(1,Math.ceil(need/x.m.gap)),u=used.get(x.m.id);
      for(let k=0;k<x.s.length;k++){
        const t=pic?0:Math.min(x.s[k].t,x.m.dur-need);if(k&&x.s[k].t-t>x.m.gap)break;
        let q=0,mo=0,cut=0,c=0;for(let j=k;j<k+n&&j<x.s.length;j++){q+=x.s[j].q;mo+=x.s[j].motion;if(j>k&&x.s[j].cut)cut=1;c++}
        q/=c;mo/=c;
        let over=0;for(const[a,b]of u)over+=pic?need:Math.max(0,Math.min(b,t+need)-Math.max(a,t));
        const want=kind==='cinematic'?.35:.3+.7*s.e;
        const v=q+.9*(1-Math.abs(mo-want))+(i===drop?1.6*mo:0)-1.6*Math.min(1,over/need)-.9*cut-(x.m.id===last&&src.length>1?.45:0)
          -.12*u.length/(1+i/src.length)-(!pic&&d*speed>x.m.dur+.01?1:0)+r()*.35;
        if(!best||v>best.v)best={v,x,t,need,over};
      }
    }
    if(best.over>best.need*.5)repeats++;
    used.get(best.x.m.id).push([best.t,best.t+best.need]);last=best.x.m.id;
    const still=!!best.x.m.kind,g=still?newShot(best.x.m,{dur:d,move:kind==='cinematic'?'none':GLIDES[Math.floor(r()*4)]}):newSeg(best.x.m,{in:best.t,dur:d,speed:Math.min(speed,best.x.m.dur/d),vol:song?0:1});aimAt(g,best.x.m);
    if(kind==='beat'){g.fx=i===drop?'flash':s.bar===0&&s.e>.45?'punch':'none'}
    if(kind==='hype'){g.look='punchy';g.fx=i===drop?'flash':ramp&&!still?'ramp':s.bar===0&&s.e>.6?(r()<.3?'glitch':'shake'):r()<.4?'punch':'none';if(i&&i!==drop&&d>.4&&s.bar===0&&r()<.35){g.trans=r()<.5?'zoom':'whip';g.transLen=.25}}
    if(kind==='cinematic'){g.look='film';g.fx='drift';g.fade=i===0||i===slots.length-1||(s.e<.35&&r()<.5)}
    return g;
  });
  return{segs,songStart:start,songVol:1,bars:kind==='cinematic',repeats};
}
const GLIDES=['in','out','left','right'];
const newShot=(m,o={})=>m.kind==='pic'?newSeg(m,{dur:3,vol:0,hold:true,move:'in',...o}):newSeg(m,o);
function highlightEdit(len,seed){ // the liveliest stretches in the order they were filmed, cut where nobody is mid-sentence
  len=len||60;const r=rng(seed*4447),src=scored().filter(x=>!x.m.kind),all=[];if(!src.length)throw new Error('Highlights needs videos. For photos, pick another style.');
  const footage=src.reduce((s,x)=>s+x.m.dur,0),each=clamp(len/7,2,6);
  for(const x of src){const m=x.m,n=Math.max(1,Math.round(Math.min(each,m.dur)/m.gap)),lo=x.s.map((s,i)=>m.samples[i].loud),top=Math.max(1e-6,...lo);
    for(let k=0;k+n<=x.s.length||k===0;k++){let v=0,cut=0,c=0,peak=0;for(let j=k;j<k+n&&j<x.s.length;j++){v+=.5*x.s[j].motion+.5*x.s[j].q+.35*lo[j]/top;peak=Math.max(peak,x.s[j].motion);if(j>k&&x.s[j].cut)cut=1;c++}all.push({m,a:x.s[k].t,b:Math.min(m.dur,x.s[k].t+Math.min(each,m.dur)),v:v/c+.3*peak-.8*cut+r()*.12})}}
  all.sort((a,b)=>b.v-a.v);const got=[],n=new Map();let sum=0;
  for(const free of[false,true])for(const q of all){if(sum>=len-.5)break;const used=n.get(q.m)||0,gap=free?-each*.6:.4;if(got.some(p=>p.m===q.m&&p.a<q.b+gap&&q.a<p.b+gap)||!free&&src.length>1&&used>=Math.ceil(len/each*1.6*q.m.dur/footage)+1)continue;
    const on=talk(q.m),quiet=t=>!on[Math.floor(t/.02)];let a=q.a,b=q.b;if(on.length){for(let d=0;d<.8;d+=.02)if(quiet(q.a-d)){a=Math.max(0,q.a-d);break}for(let d=0;d<1.2;d+=.02)if(quiet(q.b+d)){b=Math.min(q.m.dur,q.b+d);break}}
    if(b-a>len-sum+.3)b=a+Math.max(1,len-sum);for(const p of got)if(p.m===q.m&&p.a<b&&a<p.b){if(p.a<=a)a=p.b;else b=p.a}if(b-a<.5||got.some(p=>p.m===q.m&&p.a<b-.001&&a<p.b-.001))continue;got.push({...q,a,b});n.set(q.m,used+1);sum+=b-a}
  const order=new Map(src.map((x,i)=>[x.m,i]));got.sort((a,b)=>order.get(a.m)-order.get(b.m)||a.a-b.a);
  return{segs:got.map((q,i)=>{const g=newSeg(q.m,{in:q.a,dur:q.b-q.a,...(i&&got[i-1].m!==q.m?{trans:'mix',transLen:.25}:{})});aimAt(g,q.m);return g}),songStart:0,songVol:.35,bars:false,duck:!!song,short:sum<len-1}}
function talkingEdit(seed){
  const segs=[],quiet=[];let n=0,saved=0;
  const pad=[.1,.05,.16][(seed-1)%3],minGap=[.45,.28,.7][(seed-1)%3];
  for(const m of clips().filter(m=>m.state==='ready')){
    if(!m.env){quiet.push(m.name);continue}
    const h=.02,db=Array.from(m.env,v=>20*Math.log10(v+1e-5)),so=[...db].sort((a,b)=>a-b),lo=so[Math.floor(so.length*.1)],hi=so[Math.floor(so.length*.92)];
    if(hi<-55){quiet.push(m.name);continue}
    const th=hi-lo<8?-99:lo+(hi-lo)*.42,runs=[];
    db.forEach((v,i)=>{if(v<=th)return;const t=i*h,l=runs.at(-1);if(l&&t-l[1]<minGap)l[1]=t+h;else runs.push([t,t+h])});
    let end=0;
    for(const[a,b]of runs){if(b-a<.12)continue;const i=Math.max(end,a-pad),o=Math.min(m.dur,b+pad+.04);if(o-i<.15)continue;
      segs.push(newSeg(m,{in:i,dur:o-i,zoom:n++%2?1.12:1}));saved+=i-end;end=o}
    saved+=m.dur-end;
  }
  if(!segs.length)throw new Error(quiet.length?"There's no speech to cut around: these clips have no sound Scrublane can read.":'No speech found.');
  return{segs,songStart:0,songVol:.15,bars:false,saved};
}
function wholeEdit(seed){return{segs:shots().filter(m=>m.state==='ready').map((m,i)=>newShot(m,{...(m.kind?{move:GLIDES[i%4]}:{}),trans:i?['none','mix','dip'][(seed-1)%3]:'none'})),songStart:0,songVol:.5,duck:true,bars:false}}
const tuneIt=()=>!song&&!talky(style)&&$('tune').checked;
async function makeNow(){ // what the button does: a song first if there is none, and captions after if someone talks
  if(composing||waking)return;if(tuneIt()){const n=+$('len').value;if(!await makeSong(TUNE[style],n>60?'120':n>30?'60':'30'))return}
  const n=versions.length;makeEdit();if(versions.length===n)return;if(talky(style)&&$('say').checked&&!capsOf().length&&await canHear()&&!$('caps').open){askCaptions();hearCaptions()}}
/* captions stay with what is said when the same footage is cut another way: every word goes to where its moment is now */
function carryCaps(was){
  const C=capsOf();if(!C.length||was===P.segs)return;const S=starts(),old=t=>{let s=0;for(const g of was){if(t<s+g.dur-1e-6||g===was.at(-1))return{mid:g.mid,at:srcTime(g,clamp(t-s,0,g.dur))};s+=g.dur}};
  const spot=t=>{const o=old(t);if(!o)return null;let best=null;P.segs.forEach((g,i)=>{if(g.mid!==o.mid||g.hold)return;const a=srcTime(g,0),b=srcTime(g,g.dur),lo=Math.min(a,b),hi=Math.max(a,b),d=Math.max(0,lo-o.at,o.at-hi);if(!best||d<best.d)best={d,t:S[i]+Math.min(g.dur,Math.abs(clamp(o.at,lo,hi)-a)/g.speed)}});return best};
  const all=C.map(g=>({g,W:wordsOf(g).map(w=>spot(w.s)),end:spot(g.at+g.dur-.01)})),every=all.flatMap(q=>q.W);if(!every.length||every.filter(w=>w&&w.d<.3).length<every.length*.5)return; // other footage, or an edit that has little of it
  const now_=[];for(const{g,W,end}of all){const T=W.filter(Boolean).map(w=>w.t);if(!T.length){now_.push(g);continue}const at=Math.min(...T),to=end&&end.t>at?end.t+.01:at;Object.assign(g,{at,dur:Math.max(.3,to-at,Math.max(...T)-at+.1),times:g.times.length===W.length?W.map(w=>w?Math.max(0,w.t-at):0):[]});now_.push(g)}
  now_.sort((a,b)=>a.at-b.at).forEach((g,i)=>{const n=now_[i+1];if(n&&n.at<g.at+g.dur&&n.at-g.at>.1)g.dur=n.at-g.at})}
function makeEdit(){
  const ready=shots().filter(m=>m.state==='ready');if(!ready.length)return;
  let out;try{out=style==='whole'?wholeEdit(versions.filter(v=>v.style==='whole').length+1):style==='talking'?talkingEdit(versions.filter(v=>v.style==='talking').length+1):style==='highlights'?highlightEdit(+$('len').value,seedN++):musicEdit(style,+$('len').value,seedN++)}catch(e){console.warn(e);toast(e.message);return}
  stop();keepVersion();remember();const was=P.segs;
  P={...P,segs:out.segs,songStart:out.songStart,songVol:out.songVol,bars:out.bars,...(out.duck?{duck:true}:{}),layers:P.layers.filter(g=>!g.auto)};if($('boom').checked&&!talky(style))dress(out);if(talky(style))carryCaps(was);tidy(); // the sounds of the last edit may leave an empty row
  versions.push({style,P:snapshot()});curVer=versions.length-1;now=0;sel=null;showTab('auto');closeSheet();fitZoom();refresh();chime('made');
  if(out.saved!=null)toast(`Cut ${out.saved.toFixed(1)} seconds of silence.`);
  else if(out.repeats>out.segs.length*.15)toast("There isn't enough footage for this length, so some moments repeat. Add clips or go shorter.",6500);
  else if(style==='highlights'){if(out.short)toast("There isn't more to show in these clips, so the edit is a bit shorter.")}
  else if(!song&&!talky(style))toast('No song yet, so the cuts follow a steady 120 BPM.');
}
// sound effects for a fresh edit: a riser into the drop, a hit on it, and a whoosh over the liveliest cuts. `auto` marks them, so the next version starts clean
function dress(out){const S=starts(),put_=(name,at,vol)=>{const m=blip(name),g=newLayer(m,{lane:'a',at:Math.max(0,at),dur:m.dur,vol,auto:true});if(place(g))P.layers.push(g)};let last=-9;
  const drop=P.segs.findIndex(g=>g.fx==='flash');if(drop>0){if(S[drop]>1.9)put_('Riser',S[drop]-1.8,.5);put_('Hit',S[drop],.8);last=S[drop]}
  P.segs.forEach((g,i)=>{if(!i||i===drop||Math.abs(S[i]-last)<1.5||drop>0&&S[i]>S[drop]-2&&S[i]<S[drop])return;if(/ramp|shake|glitch/.test(g.fx)||/zoom|whip|mix/.test(g.trans)||style==='highlights'){put_('Whoosh',S[i]-.27,.5);last=S[i]}})}
function keepVersion(){if(curVer>=0)versions[curVer].P=snapshot()}
function useVersion(i){if(i===curVer)return;stop();keepVersion();remember();past.at(-1).w=versions[i].P; /* as it was, in case pieces of a removed clip drop out below */ const{ratio,songId,hidden,name,layers,cams,off,capFit}=P;const shift=P.offbeat,was=P.segs;P=JSON.parse(versions[i].P);if(P.songId!==songId)P.songStart=0;const own=P.layers.filter(g=>g.auto);Object.assign(P,{ratio,songId,hidden,name,layers:[...layers.filter(g=>!g.auto),...own],cams,off,capFit,offbeat:shift}); /* a voice recorded since then stays */ drops(P,id=>media.has(id)&&!hidden.includes(id));if(talky(versions[i].style))carryCaps(was);tidy();curVer=i;style=versions[i].style;now=0;sel=null;fitZoom();refresh()}
