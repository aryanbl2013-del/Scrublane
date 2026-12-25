'use strict';
/* ───────── State ───────── */
const SIZES={'9:16':[1080,1920],'16:9':[1920,1080],'1:1':[1080,1080],'4:5':[1080,1350]};
const media=new Map();            // id → {name,url,file,dur,w,h,thumbs,samples,audio,state}
const songs=new Map();            // id → {id,file,name,buf,dur,beats,phase,bpm,energy,peaks}
let song=null;                    // the one P.songId points at
const project=()=>({segs:[],ratio:'9:16',bars:false,songStart:0,songVol:1,songId:null,hidden:[],name:'Untitled project',marks:[],duck:false,fadeIn:0,fadeOut:.7,offbeat:false,layers:[],cams:[],off:[],capFit:'line'});
const PIECE={in:0,speed:1,zoom:1,x:0,y:0,fit:false,fx:'none',look:'none',lookBy:1,light:0,contrast:0,color:0,warm:0,fade:false,trans:'none',transLen:.4,hold:false,vol:1,clean:false,text:'',tstyle:'bold',tpos:'low',tsize:1,turn:0,mirror:false,rot:0,blur:0,vig:0,move:'none',keys:[],rev:false,steady:0,ear:'',earBy:0};
// what sits on the tracks around the clips (`times`: when each word of a caption is said, in seconds from its start): lane 'v' is pictures and videos on top, lane 'a' is voice and sounds below, lane 't' is words. Row 0 is nearest to the clips
const LAYER={lane:'v',row:0,at:0,in:0,dur:3,speed:1,hold:false,fx:'none',fit:'box',x:0,y:0,size:.5,round:'none',alpha:1,fade:0,vol:0,clean:false,zoom:1,turn:0,mirror:false,rot:0,blend:'none',cut:'',cutBy:.4,move:'none',keys:[],text:'',tstyle:'bold',font:'sans',tint:'#ffffff',anim:'none',cap:false,times:[],hue:'',upper:false,rev:false,steady:0,ear:'',earBy:0,auto:false,doubt:[]},ROWS={v:3,a:4,t:3},BOX={v:'tops',a:'snds',t:'txts'};
// Projects saved by an older Scrublane miss the newer settings. A project file can also come from a stranger, so numbers and lists that make no sense become the normal value, and pieces without a real length stay out.
const LONGEST=1e5,real=n=>typeof n==='number'&&isFinite(n),usual=(D,g)=>{const o={...D,...g};for(const k in D){const d=D[k];if(typeof d==='number'?!real(o[k]):typeof d==='string'?typeof o[k]!=='string':Array.isArray(d)&&!Array.isArray(o[k]))o[k]=d}return o};
const complete=p=>{const q=usual(project(),p),fit=(D,L)=>L.filter(Boolean).map(g=>{const o=usual(D,g);if(o.speed<=0)o.speed=1;o.keys=o.keys.filter(k=>k&&real(k.t));return o}).filter(g=>g.dur>0&&g.dur<LONGEST);
  q.segs=fit(PIECE,q.segs);q.layers=fit(LAYER,q.layers).filter(g=>BOX[g.lane]&&g.at>=0&&g.at<LONGEST);for(const g of q.layers)if('kept'in g){if(g.kept&&typeof g.kept==='object'&&!Array.isArray(g.kept)){g.kept=usual({fx:'none',trans:'none',transLen:.4,text:'',fade:false,whole:false,words:[]},g.kept);g.kept.words=g.kept.words.filter(w=>typeof w==='string')}else delete g.kept}q.marks=q.marks.filter(real);q.cams=q.cams.filter(c=>c&&Array.isArray(c.list));q.off=q.off.filter(k=>/^([vat]\d|main|song)$/.test(k));if(!SIZES[q.ratio])q.ratio='9:16';if(!CAPFIT[q.capFit])q.capFit='line';return q};
const CAPFIT={one:'One word',few:'Up to three words',line:'One line',two:'Two lines'}; // how much of what is said shows at once
let P=project(); // hidden = clips taken out of the left panel, off = tracks that are hidden or silent: 'main', 'song', or a lane and its row like 'a0'
const shut=k=>P.off.includes(k),shutOf=g=>shut(g.lane?g.lane+g.row:'main');
// the song's beats, or the points halfway between them when that switch is on
const beats=()=>!P.offbeat?song.beats:song.half||(song.half=song.beats.slice(0,-1).map((b,i)=>(b+song.beats[i+1])/2));
// `media` holds videos, pictures (kind 'pic') and sounds (kind 'sound'); only videos can be clips
const assets=()=>[...media.values()].filter(m=>!P.hidden.includes(m.id)),clips=()=>assets().filter(m=>!m.kind),shots=()=>assets().filter(m=>m.kind!=='sound'); // clips are videos, shots are videos and pictures
const drops=(p,ok)=>{p.segs=p.segs.filter(g=>ok(g.mid)).map(g=>g.ear&&!ok(g.ear)?{...g,ear:'',earBy:0}:g);for(const g of p.segs)for(const k of['look','trans'])if(typeof g[k]!=='string'||g[k].startsWith('x:')&&!extra(g[k]))g[k]='none';p.layers=(p.layers||[]).filter(g=>g.lane==='t'||ok(g.mid));p.cams=(p.cams||[]).map(c=>({...c,list:c.list.filter(q=>ok(q.mid))})).filter(c=>c.list.length>1);return p}; // leaves out what uses missing files
let past=[],future=[],sel=null,now=0,pps=60,style='beat';
let versions=[],curVer=-1,seedN=1,dirty=false;
let actx=null;const audio=()=>actx||(actx=new AudioContext({sampleRate:48000}));
const decode=async f=>new OfflineAudioContext(2,1,48000).decodeAudioData(await f.arrayBuffer());

const total=()=>P.segs.reduce((s,g)=>s+g.dur,0);
const starts=()=>{let t=0;return P.segs.map(g=>{const s=t;t+=g.dur;return s})};
function segAt(t){let s=0;for(let i=0;i<P.segs.length;i++){const g=P.segs[i];if(t<s+g.dur-1e-6||i===P.segs.length-1)return{i,g,s,local:clamp(t-s,0,g.dur)};s+=g.dur}return null}
const newSeg=(m,o={})=>({id:uid(),mid:m.id,dur:m.dur,...PIECE,...o});
const snapshot=()=>JSON.stringify(P);
const moment=()=>({P:snapshot(),v:curVer});
let undone=[];
function remember(){acted=true;setTimeout(()=>acted=false);hitch();past.push(moment());if(past.length>150)past.shift();undone=future;future=[];touch()}
function settle(){follow(true);tidy();const m=past.at(-1);if(m&&m.v===curVer&&m.P===snapshot()){past.pop();future=undone}} // nothing changed after all, so no undo step
function commit(fn){stop();remember();fn();settle();refresh()}
function step(from,to){if(!from.length)return;stop();chime(from===past?'back':'fwd');keepVersion();const m=from.pop(),back=moment();if(m.v!==curVer){if(m.v>=0)back.w=versions[m.v].P;if(m.w)versions[curVer].P=m.w}to.push(back);P=JSON.parse(m.P);song=songs.get(P.songId)||null;wakeSong();if(m.v!==curVer){curVer=m.v;if(curVer>=0)style=versions[curVer].style}drops(P,id=>media.has(id));refresh()}

/* ───────── Tracks around the clips ───────── */
const layer=id=>P.layers.find(g=>g.id===id),newLayer=(m,o={})=>({id:uid(),mid:m.id,...LAYER,...o});
const layersAt=t=>P.layers.filter(g=>g.lane==='v'&&t>=g.at-1e-6&&t<g.at+g.dur-1e-6&&media.has(g.mid)&&!shutOf(g)).sort((a,b)=>a.row-b.row);
// each one hangs on the clip it starts over, so it moves along when that clip moves
let hitched=[],known=new Set();
function hitch(){known=new Set(P.segs.map(g=>g.id));hitched=P.layers.map(g=>{const h=segAt(g.at);return h&&{id:g.id,seg:h.g.id,off:g.at-h.s,at:g.at,row:g.row,src:srcTime(h.g,h.local),o:{...h.g}}}).filter(Boolean);hitch.off=[...P.off];hitch.put=null}
function follow(done){ // `done`: the change is final, so captions of footage that was cut away can go too
  if(!hitched.length)return;for(const r of hitched){const g=layer(r.id);if(g&&r.put&&g.at===r.put.at&&g.row===r.put.row){g.at=r.at;g.row=r.row}}for(const r of hitched){const g=layer(r.id);r.mine=!!g&&g.at===r.at&&g.row===r.row}if(hitch.put===P.off.join())P.off=[...hitch.off]; // back to how it was before the change began, except what is being moved by hand
  const S=starts(),where=new Map(P.segs.map((g,i)=>[g.id,i])),gone=new Set();let moved=false;
  for(const r of hitched){const g=layer(r.id),i=where.get(r.seg),q=P.segs[i];if(!g||g.at!==r.at)continue;if(!q){if(done&&g.cap)gone.add(g);continue}
    let off=r.off,s=S[i];
    const way=q.rev?-1:1;if(q.mid===r.o.mid&&q.speed===r.o.speed&&q.fx===r.o.fx&&q.rev===r.o.rev&&!CURVE[q.fx]&&!q.hold)off+=way*(srcTime(r.o,0)-srcTime(q,0))/q.speed; // the start was trimmed
    const n=P.segs[i+1];if(r.o.hold&&off>=q.dur-1e-6&&n&&n.hold&&!known.has(n.id)){s=S[i+1];off-=q.dur} // a still that was split
    else if(off>=q.dur-1e-6&&q.dur<r.o.dur-1e-6){ // its moment is no longer in this piece: split off into a new one, or cut away
      const j=P.segs.findIndex(p=>!known.has(p.id)&&p.mid===r.o.mid&&p.rev===r.o.rev&&!p.hold&&r.src>=p.in-1e-3&&r.src<p.in+p.dur*p.speed+1e-3);
      if(j>=0){s=S[j];off=(r.o.rev?-1:1)*(r.src-srcTime(P.segs[j],0))/P.segs[j].speed}else if(done&&g.cap){gone.add(g);continue}}
    if(off<0&&done&&g.cap){if(g.dur+off<.15){gone.add(g);continue}g.dur+=off;g.times=sooner(g.times,-off)}
    const at=Math.max(0,s+Math.max(0,off));if(Math.abs(at-g.at)>1e-6){g.at=at;moved=true}}
  if(gone.size){P.layers=P.layers.filter(g=>!gone.has(g));moved=true}
  if(done)return;if(moved||strays().length)tidy();for(const r of hitched){const g=layer(r.id);r.put=g&&r.mine&&{at:g.at,row:g.row}}hitch.put=P.off.join()}
const clash=(g,row)=>P.layers.some(q=>q!==g&&q.lane===g.lane&&q.row===row&&q.at<g.at+g.dur-.001&&g.at<q.at+q.dur-.001);
const strays=()=>{const T=total();return T?P.layers.filter(g=>g.at>T-.05):[]}; // what starts after the video is over
// the closest place to `want` on a track where it fits between the others and before the end; `loose` things are longer than what is left and may start anywhere
function slide(g,want,row,loose){
  const T=total()||LONGEST,L=P.layers.filter(q=>q!==g&&q.lane===g.lane&&q.row===row&&q.at<T).sort((a,b)=>a.at-b.at);let a=0,best=null;
  for(const q of[...L,null]){const hi=q?q.at-g.dur:loose?Math.max(a,T-.3):T-g.dur;if(hi>=a-(q?1e-6:.02)&&a<T-.05){const at=clamp(want,a,Math.max(a,hi));if(best==null||Math.abs(at-want)<Math.abs(best-want))best=at}if(q)a=Math.max(a,q.at+q.dur)}
  return best}
function place(g,n=ROWS[g.lane]){ // its own row if that is free, else the nearest free one
  const rows=[...Array(n).keys()].sort((a,b)=>Math.abs(a-g.row)-Math.abs(b-g.row)||b-a),free=rows.find(r=>!clash(g,r));if(free==null)return false;g.row=free;return true}
const MOST=9;
function tidy(){ // nothing overlaps in a row, nothing starts after the end, and there are no empty rows in between. What has nowhere to go gets a track of its own
  const T=total();for(const g of strays())g.at=Math.max(0,T-g.dur);
  for(const lane of['v','a','t']){const L=P.layers.filter(g=>g.lane===lane).sort((a,b)=>a.cap-b.cap||a.row-b.row||a.at-b.at);for(let n=0,more=true;more&&n<4;n++){more=false;for(const g of L)if(clash(g,g.row)){const was=g.row;if(!place(g)&&!place(g,MOST)){let b=null;for(let r=0;r<MOST;r++){const at=slide(g,g.at,r,false);if(at!=null&&(!b||Math.abs(at-g.at)<Math.abs(b.at-g.at)))b={at,row:r}}if(!b)for(let r=0;r<MOST;r++){let a=0;for(const q of[...P.layers.filter(q=>q!==g&&q.lane===lane&&q.row===r).sort((x,y)=>x.at-y.at),{at:T,dur:0}]){if(q.at-a>Math.max(.3,b?b.dur:0))b={at:a,row:r,dur:Math.min(g.dur,q.at-a)};a=Math.max(a,q.at+q.dur)}}if(b)Object.assign(g,b)}if(g.row!==was)more=true}} // one that moves can make room for another
    const used=[...new Set(L.map(g=>g.row))].sort((a,b)=>a-b);for(const g of L)g.row=used.indexOf(g.row);
    P.off=P.off.flatMap(k=>k[0]!==lane||k.length>2?[k]:used.includes(+k[1])?[lane+used.indexOf(+k[1])]:[])}
  if(!P.songId)P.off=P.off.filter(k=>k!=='song')}
const rowsOf=lane=>P.layers.reduce((n,g)=>g.lane===lane?Math.max(n,g.row+1):n,0);
const unhide=g=>{P.off=P.off.filter(k=>k!==g.lane+g.row)}; // what you just added can be seen and heard
const lateBy=g=>g.at+g.dur-total(),nameOf=g=>g.lane==='t'?g.text.trim().split('\n')[0]||'Text':media.get(g.mid).name;
function warnLate(g){const by=lateBy(g);if(by>.05)toast(`${nameOf(g)} is ${by.toFixed(1)} seconds longer than what is left of your video, so it stops where your clips end. Add more clips to use the rest.`,6500)}
function addLayer(m,o={}){
  if(!P.segs.length){toast('Add a clip to the timeline first. Everything else goes around it.');return null}
  const T=total(),at=now<T-.3?now:Math.max(0,T-3),words=!m.id,pic=m.kind==='pic'||words,snd=m.kind==='sound',g=newLayer(m,{lane:words?'t':snd?'a':'v',at,dur:pic?Math.min(3,Math.max(.5,T-at)):snd?m.dur:Math.min(m.dur,Math.max(.5,T-at)),...(snd?{vol:1}:words?{size:1,text:'Your text'}:pic?{size:.6}:{size:.45,x:45,y:-50}),...o});
  if(!P.layers.some(q=>q.lane===g.lane))g.row=0;
  if(!place(g)){toast(`All ${ROWS[g.lane]} tracks are taken here. Move the playhead, or make room first.`);return null}
  commit(()=>{P.layers.push(g);sel=g.id;unhide(g)});chime('drop');showTab('clip');placeHead(true);if(!o.at&&o.at!==0)warnLate(g);return g}
function addText(){if(addLayer({id:null})){openSheet('clip');const t=$('segText');if(t){t.focus();t.select()}}}
// the clip's own sound as a separate thing below, so it can start before the picture or run on after it
function splitSound(g){const s=starts()[P.segs.indexOf(g)],m=media.get(g.ear||g.mid),a=g.in+(g.ear?g.earBy:0),b=a+g.dur*g.speed,lo=Math.max(0,a),hi=Math.min(m.dur,b);if(hi-lo<.1){toast('This camera has no sound of its own here.');return}
  const q=newLayer(m,{lane:'a',at:s+(g.rev?b-hi:lo-a)/g.speed,in:lo,dur:(hi-lo)/g.speed,speed:g.speed,rev:g.rev,vol:g.vol||1,clean:g.clean});
  if(!place(q)){toast(`All ${ROWS.a} sound tracks are taken here. Make room first.`);return}
  commit(()=>{g.vol=0;P.layers.push(q);sel=q.id});chime('drop');showTab('clip');toast('The sound is now on its own track. The clip itself is silent.')}

/* ───────── Movement ─────────
   A piece can move by itself: a ready-made move, or points in time (`keys`, in seconds from its start) that it glides between.
   Points may lie before its start or after its end, so both halves of a split piece go on exactly as before. */
const POSE=g=>g.lane?['x','y','size','zoom','rot','alpha']:['zoom','x','y','rot'],vals=g=>Object.fromEntries(POSE(g).map(k=>[k,g[k]]));
function path(g){
  if(g.move==='own')return g.keys;if(g.move==='none')return[];const d=g.dur,z=!g.lane||g.fit==='fill'?'zoom':'size',v=vals(g),two=(a,b,t=d)=>[{t:0,...v,...a},{t,...v,...b,lin:t===d}],q=Math.min(.5,d/2);
  if(g.move==='in')return two({},{[z]:g[z]*1.25});if(g.move==='out')return two({[z]:g[z]*1.25},{});
  if(!g.lane){const z=Math.max(1.25,g.zoom),s=g.move==='left'?1:-1;return two({zoom:z,x:-80*s},{zoom:z,x:80*s})}
  return two(g.move==='up'?{y:230}:{x:g.move==='left'?-230:230},{},q)}
function posed(g,l){ // the piece as it looks `l` seconds after it starts
  const K=path(g);if(!K.length)return g;const n=K.findIndex(k=>k.t>l),b=K[n<0?K.length-1:n],a=n>0?K[n-1]:b,u=b===a?0:(l-a.t)/(b.t-a.t),e=b.lin?u:u*u*(3-2*u),o={...g,base:g.size};
  for(const k of POSE(g))o[k]=a[k]+(b[k]-a[k])*e;return o}
const shifted=(K,by)=>K.map(k=>({...k,t:k.t-by})),sooner=(T,by)=>T.map(t=>t-by),bake=g=>g.move==='none'?{}:{move:'own',keys:path(g)};
const localOf=g=>clamp(now-(g.lane?g.at:starts()[P.segs.indexOf(g)]),0,g.dur),shown=g=>g.move==='own'?posed(g,localOf(g)):g,pointAt=(g,l)=>g.keys.findIndex(k=>Math.abs(k.t-l)<.02);
const showPose=()=>{for(const f of live_)f()}; // the sliders follow a drag in the preview
function setPose(g,o){ // a change of place or size goes into the point at the playhead, or makes one there
  if(g.move!=='own'){Object.assign(g,o);return}
  const l=localOf(g),i=pointAt(g,l),k={...(i<0?{t:l,...vals(posed(g,l))}:g.keys[i]),...o};g.keys=[...g.keys.filter((_,j)=>j!==i),k].sort((a,b)=>a.t-b.t)}

/* where in the footage a piece is, `l` seconds after it starts. "ramp" starts fast and settles into slow motion, "rampup" does the
   opposite; both use the same footage as a steady piece. After its end (l > dur, under a transition) a piece just runs on.
   `in` is always the earliest moment a piece shows. Played backwards (`rev`), it starts at the latest one and ends at `in`. */
const CURVE={ramp:u=>u*(1.65-.65*u),rampup:u=>u*(.35+.65*u)};
const rateAt=(g,l)=>{if(g.hold)return 0;const u=clamp(l/g.dur,0,1);return g.speed*(g.fx==='ramp'?1.65-1.3*u:g.fx==='rampup'?.35+1.3*u:1)};
const srcTime=(g,l)=>{if(g.hold)return g.in;const c=CURVE[g.fx],s=c?g.in+g.speed*g.dur*c(clamp(l/g.dur,0,1))+rateAt(g,g.dur)*Math.max(0,l-g.dur):g.in+g.speed*l;return g.rev?2*g.in+g.speed*g.dur-s:s};
const hair=g=>g.hold?0:g.rev?-.001:.001; // a moment right between two frames belongs to the one that is about to show
const spare=(g,m)=>{const a=g.in,b=Math.max(0,m.dur-g.in-g.dur*g.speed);return g.rev?[b,a]:[a,b]}; // unused footage before its start and after its end, in seconds
// the transition a moment falls in: the piece before it (`g`, at `l`) and how far along it is, 0 to 1
const mixLen=i=>i>0&&P.segs[i]&&P.segs[i].trans!=='none'?Math.min(P.segs[i].transLen,P.segs[i].dur*.6):0;
function mixAt(h){const n=mixLen(h.i);if(!(h.local<n))return null;const g=P.segs[h.i-1];return{g,l:g.dur+h.local,k:h.local/n}}
