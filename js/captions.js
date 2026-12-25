'use strict';
/* ───────── Several cameras ─────────
   Clips that filmed the same moment form a crew: `at` is when each started, on one shared clock. A piece on the timeline can then show
   any of them at the same moment, while one of them (`ear`) gives the sound throughout. */
const crewOf=mid=>P.cams.find(c=>c.list.some(q=>q.mid===mid)),startOf=(c,mid)=>c.list.find(q=>q.mid===mid).at;
const inCrew=(c,mid)=>c.list.some(q=>q.mid===mid),crewFor=g=>crewOf(g.mid)||crewOf(g.ear);
const whenOn=(g,c)=>g.in+(g.ear&&inCrew(c,g.ear)?g.earBy+startOf(c,g.ear):startOf(c,g.mid)); // where a piece starts on the shared clock; its sound decides, as the picture may have been swapped for another
const onCam=(g,c,mid)=>({mid,in:whenOn(g,c)-startOf(c,mid),...(g.ear&&inCrew(c,g.ear)?{earBy:startOf(c,mid)-startOf(c,g.ear)}:{})}); // the same moment, seen by another camera
const films=(g,l)=>{const t=srcTime(g,l);return t>=-.01&&t<=media.get(g.mid).dur-.03};
/* Two recordings of the same moment hold the same sound, however different the microphones. First the rhythm of eight ranges of pitch is laid
   over each other at every possible shift; then a few loud seconds are compared sample by sample, to within a thousandth of a second. */
function rhythm(m){
  if(m.rhythm)return m.rhythm;const N=1024,hop=480,b=m.audio,F=Math.max(0,Math.floor((b.length-N)/hop)+1),T=turns(N),win=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N)),EDGE=[4,8,14,24,42,74,130,230,400],ch=[...Array(b.numberOfChannels).keys()].map(c=>b.getChannelData(c)),re=new Float64Array(N),im=new Float64Array(N),out=EDGE.slice(1).map(()=>new Float32Array(F));
  for(let f=0;f<F;f++){for(let i=0;i<N;i++){let v=0;for(const c of ch)v+=c[f*hop+i];re[i]=v*win[i];im[i]=0}fft(re,im,T);for(let q=0;q<8;q++){let e=0;for(let k=EDGE[q];k<EDGE[q+1];k++)e+=re[k]*re[k]+im[k]*im[k];out[q][f]=Math.log10(e+1e-5)}}
  for(const a of out){const w=50,sum=new Float64Array(F+1);for(let i=0;i<F;i++)sum[i+1]=sum[i]+a[i];const c=a.map((v,i)=>{const p=Math.max(0,i-w),q=Math.min(F,i+w+1);return v-(sum[q]-sum[p])/(q-p)});let s=0;for(const v of c)s+=v*v;s=Math.sqrt(s/F)||1;for(let i=0;i<F;i++)a[i]=clamp(c[i]/s,-3,3)}
  return m.rhythm=out}
function lineUp(A,B){ // how much later B started than A, in seconds, and how sure that is
  const a=rhythm(A),b=rhythm(B),na=a[0].length,nb=b[0].length;if(na<100||nb<100)return null;let N=1;while(N<na+nb)N*=2;const T=turns(N),sum=new Float64Array(N),ea=new Float64Array(na+1),eb=new Float64Array(nb+1);
  for(let q=0;q<8;q++){const re=new Float64Array(N),im=new Float64Array(N);re.set(a[q]);im.set(b[q]);fft(re,im,T);const X=new Float64Array(N),Y=new Float64Array(N); // two real signals in one go
    for(let k=0;k<N;k++){const j=(N-k)%N,ar=(re[k]+re[j])/2,ai=(im[k]-im[j])/2,br=(im[k]+im[j])/2,bi=(re[j]-re[k])/2;X[k]=ar*br+ai*bi;Y[k]=-(ai*br-ar*bi)}fft(X,Y,T);for(let k=0;k<N;k++)sum[k]+=X[k]/N}
  for(let i=0;i<na;i++){let e=0;for(let q=0;q<8;q++)e+=a[q][i]**2;ea[i+1]=ea[i]+e}for(let i=0;i<nb;i++){let e=0;for(let q=0;q<8;q++)e+=b[q][i]**2;eb[i+1]=eb[i]+e}
  const need=Math.min(200,Math.min(na,nb)*.5),z=new Float64Array(na+nb-1);let best=-1; // a match over a longer stretch counts for more
  for(let d=-(nb-1);d<na;d++){const p=Math.max(0,d),q=Math.min(na,d+nb),n=q-p;if(n<need)continue;const v=sum[(d+N)%N]/Math.sqrt((ea[q]-ea[p])*(eb[q-d]-eb[p-d])+1e-9)*Math.sqrt(n),i=d+nb-1;z[i]=v;if(best<0||v>z[best])best=i}
  if(best<0)return null;let next=0;for(let i=0;i<z.length;i++)if(Math.abs(i-best)>30)next=Math.max(next,z[i]);const rough=(best-nb+1)*.01,fine=exact(A,B,rough);
  return{by:fine??rough,sure:z[best],lead:z[best]/(next||1)}}
function exact(A,B,by){ // near a rough answer: the shift at which the sound waves themselves agree, over the loudest seconds both have
  const R=8000,step=6,N=16384,T=turns(N),lo=Math.max(0,by),hi=Math.min(A.audio.duration,by+B.audio.duration),spots=[];for(let t=lo;t+1.6<hi;t+=.8){let e=0;const p=Math.round(t/.02),q=Math.round((t-by)/.02);for(let i=0;i<80;i++)e+=Math.min(A.env[p+i]||0,(B.env[q+i]||0));spots.push({t,e})}
  spots.sort((a,b)=>b.e-a.e);const acc=new Float64Array(N),read=(m,t)=>{const re=new Float64Array(N),d=m.audio.getChannelData(0),s=Math.round(t*48000);for(let i=0;i<R*1.6;i++){let v=0;for(let k=0;k<step;k++)v+=d[s+i*step+k]||0;re[i]=v*(.5-.5*Math.cos(2*Math.PI*i/(R*1.6)))}const im=new Float64Array(N);fft(re,im,T);return[re,im]};
  for(const{t,e}of spots.slice(0,6)){if(e<.05)continue;const[ar,ai]=read(A,t),[br,bi]=read(B,t-by),X=new Float64Array(N),Y=new Float64Array(N);for(let k=0;k<N;k++){const x=ar[k]*br[k]+ai[k]*bi[k],y=ai[k]*br[k]-ar[k]*bi[k],h=Math.hypot(x,y)+1e-9;X[k]=x/h;Y[k]=-y/h}fft(X,Y,T);for(let k=0;k<N;k++)acc[k]+=X[k]/N}
  let top=0,at=0,all=0;const W=Math.round(R*.03);for(let d=-W;d<=W;d++){const v=acc[(d+N)%N];all+=v*v;if(v>top){top=v;at=d}}return top>5*Math.sqrt(all/(2*W+1))?by+at/R:null}
async function lineUpAll(ms,tell){ // every pair is compared, and the surest matches hold the group together
  const at=new Map(),pairs=[],able=ms.filter(m=>m.audio);let n=0;for(const m of able){tell(n++/(able.length*2));await new Promise(r=>setTimeout(r));rhythm(m)}
  const all=able.length*(able.length-1)/2;let k=0;for(let i=0;i<able.length;i++)for(let j=i+1;j<able.length;j++){tell(.5+k++/all/2);await new Promise(r=>setTimeout(r));const d=lineUp(able[i],able[j]);if(d&&(d.sure>9&&d.lead>1.25||d.sure>18))pairs.push({a:able[i],b:able[j],...d})}
  for(const m of able)m.rhythm=null;pairs.sort((p,q)=>q.sure-p.sure);const group=new Map(ms.map(m=>[m,{list:[m]}]));for(const m of ms)at.set(m,0);
  for(const p of pairs){const g=group.get(p.a),h=group.get(p.b);if(g===h)continue;const by=at.get(p.a)+p.by-at.get(p.b);for(const m of h.list){at.set(m,at.get(m)+by);group.set(m,g)}g.list.push(...h.list)}
  let main=null;for(const g of group.values())if(!main||g.list.length>main.list.length)main=g;const zero=Math.min(...main.list.map(m=>at.get(m)));
  return ms.map(m=>{const ok=main.list.length>1&&group.get(m)===main;return{mid:m.id,at:ok?at.get(m)-zero:0,ok}})}
function camShots(crew,ear,cut){ // which camera shows when, on the shared clock: the first one wherever it films, or a cut every few seconds
  const L=crew.list.map(q=>({...q,m:media.get(q.mid),end:q.at+media.get(q.mid).dur-.04})),t1=Math.max(...L.map(q=>q.end)),e=L.find(q=>q.mid===ear),out=[],r=rng(crew.list.length*31+7),src=cut?scored():[],on=e&&e.m.env?talk(e.m):null;let t=Math.min(...L.map(q=>q.at)),last=null;const used=new Map();
  const speaks=(q,a,b)=>{if(!q.m.env)return 0;if(!q.mean)q.mean=q.m.env.reduce((s,v)=>s+v,0)/q.m.env.length||1;let s=0,n=0;for(let i=Math.floor((a-q.at)/.02);i<(b-q.at)/.02;i+=2){s+=q.m.env[i]||0;n++}return clamp(s/(n||1)/q.mean,0,3)/3};
  while(t<t1-.05){const here=L.filter(q=>q.at<=t+.001&&q.end>t+.1);if(!here.length){t=Math.min(...L.filter(q=>q.at>t).map(q=>q.at),t1);continue}
    let q=here[0],end=q.end;
    if(cut&&here.length>1){const len=2.4+r()*3.2,long=here.filter(q=>q.end-t>1.2),score=q=>{const s=src.find(x=>x.m===q.m).s,p=s.filter(s=>s.t>=t-q.at&&s.t<=t-q.at+len);return p.reduce((a,s)=>a+s.q,0)/(p.length||1)+.9*speaks(q,t,t+len)-(q===last?2:0)-.12*(used.get(q)||0)+r()*.35};q=(long.length?long:here).map(q=>({q,v:score(q)})).sort((a,b)=>b.v-a.v)[0].q;used.set(q,(used.get(q)||0)+1);end=Math.min(q.end,t+len);
      if(on){let b=null;for(let d=-.7;d<=.7;d+=.02){const i=Math.round((end+d-e.at)/.02);if(on[i]&&!on[i-1]&&(b==null||Math.abs(d)<Math.abs(b)))b=d}if(b!=null&&end+b<=q.end&&end+b-t>1)end+=b-.06} // cut where someone starts to talk
      if(t1-end<1.2)end=Math.min(q.end,t1)}
    else for(const o of L)if(L.indexOf(o)<L.indexOf(q)&&o.at>t&&o.at<end)end=o.at; // an earlier one in the list takes over when it starts
    if(cut&&here.length===1)for(const o of L)if(o.at>t+1&&o.at<end)end=o.at;
    const b=out.at(-1);if(b&&b.q===q&&Math.abs(b.b-t)<.001)b.b=end;else out.push({q,a:t,b:end});last=q;t=end}
  const pieces=[];for(const{q,a,b}of out)for(const[x,y]of e?[[a,Math.min(b,e.at)],[Math.max(a,e.at),Math.min(b,e.end)],[Math.max(a,e.end),b]]:[[a,b]])if(y-x>.05)pieces.push(newSeg(q.m,{in:Math.max(0,x-q.at),dur:y-x,...(e&&x>=e.at-.001&&y<=e.end+.001?{ear,earBy:q.at-e.at}:{})})); // outside of the shared sound every camera has its own
  return pieces}
let camWork=null;
function askCams(){stop();const ms=clips().filter(isReady),few=ms.length<=4,crew=crewOf((P.segs.find(g=>g.id===sel)||{}).mid);camWork=null;
  $('camHint').textContent='Choose clips that filmed the same moment, up to nine. Scrublane lines them up by their sound.';$('camSet').hidden=true;$('camGo').textContent='Line them up';$('camGo').onclick=findCams;
  $('camList').replaceChildren(...ms.map(m=>{const b=el('input',{type:'checkbox',checked:crew?crew.list.some(q=>q.mid===m.id):few});b.dataset.mid=m.id;b.onchange=camCount;return el('label',{className:'cam'},b,el('span',{textContent:m.name}),el('small',{textContent:fmt(m.dur)+(m.audio?'':', no sound')}))}));camCount();$('cams').showModal();chime('open')}
const picked=()=>[...$('camList').querySelectorAll('input:checked')].map(b=>media.get(b.dataset.mid)).filter(Boolean);
function camCount(){const n=picked().length;$('camGo').disabled=n<2||n>9}
async function findCams(){
  const ms=picked(),me=camWork={};$('camGo').disabled=true;for(const b of $('camList').querySelectorAll('input'))b.disabled=true;
  try{while(waking&&camWork===me)await new Promise(r=>setTimeout(r,100));const L=await lineUpAll(ms,p=>{if(camWork===me)$('camHint').textContent=`Listening, ${Math.round(p*100)}%`});if(camWork!==me||!$('cams').open)return;
    const good=L.filter(q=>q.ok),lost=L.length-good.length;L.sort((a,b)=>b.ok-a.ok||ms.findIndex(m=>m.id===a.mid)-ms.findIndex(m=>m.id===b.mid));
    $('camHint').textContent=!good.length?"Scrublane found no sound these clips share. Set when each one starts, or go back and check that you chose the right clips.":lost?`${good.length} clips are lined up. Scrublane found no shared sound for the other ${lost===1?'one':lost}, so set when ${lost===1?'it starts':'they start'}.`:'All clips are lined up.';
    $('camList').replaceChildren(...L.map((q,i)=>{const n=el('input',{type:'number',step:.01,value:+q.at.toFixed(3)});n.setAttribute('aria-label','When '+media.get(q.mid).name+' starts, in seconds');n.oninput=()=>{q.at=isFinite(n.valueAsNumber)?n.valueAsNumber:0};return el('div',{className:'cam'},el('b',{textContent:i+1}),el('span',{textContent:media.get(q.mid).name}),el('small',{textContent:q.ok?'starts at':'set by hand, starts at'}),n)}));
    const able=L.filter(q=>media.get(q.mid).audio),loud=q=>{const e=media.get(q.mid).env;return e?[...e].sort((a,b)=>a-b)[Math.floor(e.length*.9)]:0},s=$('camEar');s.replaceChildren(...able.map(q=>el('option',{value:q.mid,textContent:media.get(q.mid).name})),el('option',{value:'',textContent:'Each camera its own'}));s.value=able.length?able.slice().sort((a,b)=>media.get(b.mid).dur*(loud(b)>.01)-media.get(a.mid).dur*(loud(a)>.01))[0].mid:'';
    chime(good.length?'done':'no');$('camSet').hidden=false;$('camGo').disabled=false;$('camGo').textContent='Put on timeline';$('camGo').onclick=()=>putCams(L)}
  catch(e){console.warn('cameras',e);if(camWork===me){$('camHint').textContent="Scrublane couldn't line these clips up. Close this and try again."}}}
function putCams(L){
  const ear=$('camEar').value,zero=Math.min(...L.map(q=>q.at)),crew={id:uid(),list:L.map(q=>({mid:q.mid,at:q.at-zero}))},pieces=camShots(crew,ear,$('camCut').checked);$('cams').close();if(!pieces.length)return;const first=!P.segs.length;
  commit(()=>{const mine=new Set(L.map(q=>q.mid));P.cams=[...P.cams.map(c=>({...c,list:c.list.filter(q=>!mine.has(q.mid))})).filter(c=>c.list.length>1),crew];
    const i=P.segs.findIndex(g=>g.id===sel);P.segs.splice(i<0?P.segs.length:i+1,0,...pieces);sel=pieces[0].id;now=starts()[P.segs.indexOf(pieces[0])];if(song&&P.songVol>0)P.duck=true});if(first)fitZoom();showTab('clip');refresh();chime('made');placeHead(true);
  toast(`${pieces.length>1?`${pieces.length} pieces from ${L.length} cameras.`:'Lined up.'} Press Play, then click a camera or press its number to cut to it.`,8000)}
const crewAt=h=>h&&!h.g.hold&&!h.g.rev?crewFor(h.g):null;
/* Cuts to another camera. While the edit plays, the cut comes at the playhead; otherwise the whole piece changes (or as much of it as that camera filmed). */
function toCam(mid,piece){
  const live=playing&&!piece,h=piece?{g:piece,i:P.segs.indexOf(piece),s:starts()[P.segs.indexOf(piece)],local:clamp(now-starts()[P.segs.indexOf(piece)],0,piece.dur)}:segAt(now),c=h&&crewFor(h.g);if(!c||h.g.mid===mid||h.g.hold||!media.get(mid)||mic)return;
  let g=h.g;const trial={...g,...onCam(g,c,mid)},m=media.get(mid),a=(0-trial.in)/g.speed,b=(m.dur-.03-trial.in)/g.speed,[la,lb]=g.rev?[g.dur-b,g.dur-a]:[a,b],plainRun=!CURVE[g.fx],from=Math.max(0,la),to=Math.min(g.dur,lb);
  if(!plainRun&&(from>0||to<g.dur)||to-from<.1||live&&(h.local<la-.01||h.local>lb-.1)){toast(`${m.name} wasn't filming at this moment.`);return}
  if(!live)stop();remember();const cut=l=>{const i=P.segs.indexOf(g),was=now;now=starts()[i]+l;const q=cutHere('cut');now=was;if(!q)return;if(live)fresh.add(q.b.id);P.segs.splice(i,1,q.a,q.b);follow(true);hitch();return q};
  if(live&&h.local>=.1&&g.dur-h.local>=.1){const q=cut(h.local);if(q)g=q.b;const lb_=lb-h.local;if(lb_<g.dur-.1){const q=cut(lb_);if(q)g=q.a}}
  else{if(from>.1){const q=cut(from);if(q)g=q.b}const left=to-Math.max(0,from>.1?from:0);if(left<g.dur-.1){const q=cut(left);if(q)g=q.a}}
  const old=g.mid;Object.assign(g,onCam(g,c,mid));g.in=clamp(g.in,0,Math.max(0,m.dur-g.dur*g.speed));sel=g.id;
  if(live){follow(true);hitched=[]; // what was left over from cuts made since you pressed Play goes along, so the camera stays until your next cut
    for(let q;(q=P.segs[P.segs.indexOf(g)+1])&&fresh.has(q.id)&&crewFor(q)===c&&q.trans==='none'&&q.speed===g.speed&&q.fx===g.fx&&!q.hold&&!g.rev&&q.ear===g.ear&&Math.abs(whenOn(q,c)-whenOn(g,c)-g.dur*g.speed)<.003&&g.in+(g.dur+q.dur)*g.speed<=m.dur;){g.dur+=q.dur;P.segs.splice(P.segs.indexOf(q),1)}
    // the video that was running in the small view takes over at once, and the other one goes there
    const x=views.a.find(s=>s.key==='cam'+mid&&s.mid===mid),y=pool.a.find(s=>s.key===h.g.id&&s.mid===old);if(x&&x.v.readyState>=2&&!x.v.seeking){views.a=views.a.filter(s=>s!==x);if(y){pool.a=pool.a.filter(s=>s!==y);y.key='cam'+old;views.a.push(y)}for(const s of pool.a)if(s.key===g.id)s.key=null;x.key=g.id;x.use=performance.now();pool.a.push(x)}
    settle();touch();renderTimeline();renderClip();renderButtons()}
  else{settle();refresh()}}
const views=new Pool(9),fresh=new Set();
function eachView(h,c){return c.list.map(q=>({mid:q.mid,g:q.mid===h.g.mid?null:{...h.g,...onCam(h.g,c,q.mid),id:'cam'+q.mid,steady:0}}))} // `g`: a piece that would show that camera now; none for the one on screen
function renderAngles(){ // one button for each camera, as long as the timeline has any
  const h=segAt(now),c=crewAt(h)||P.cams.find(c=>P.segs.some(g=>crewOf(g.mid)===c)),box=$('angles');box.hidden=!c;if(!c){if(renderAngles.key){renderAngles.key='';box.replaceChildren();views.clear()}return}
  const key=c.id+c.list.map(q=>q.mid).join();if(renderAngles.key!==key){renderAngles.key=key;views.clear();box.replaceChildren(...c.list.map((q,i)=>{const m=media.get(q.mid),b=el('button',{title:`${i+1}. ${m.name}`,onclick:()=>toCam(q.mid)},el('canvas',{width:Math.round(144*Math.min(2.4,m.w/m.h)),height:144,ariaHidden:'true'}),el('span',{textContent:i+1}));b.dataset.mid=q.mid;b.setAttribute('aria-label',`Camera ${i+1}, ${m.name}`);return b}))}
  const on=crewAt(h)===c;for(const b of box.children){const now_=on&&b.dataset.mid===h.g.mid;if(b.getAttribute('aria-pressed')!==String(now_))b.setAttribute('aria-pressed',now_);if(b.disabled===on)b.disabled=!on}}
function drawView(mid,v){const b=[...$('angles').children].find(b=>b.dataset.mid===mid);if(!b)return;const cv=b.firstChild,c=cv.getContext('2d');if(!v){if(cv.dataset.off)return;cv.dataset.off=1;c.fillStyle='#0c1529';c.fillRect(0,0,cv.width,cv.height);c.fillStyle='#b3bccd';c.font='500 20px "Helvetica Neue",Helvetica,Arial,sans-serif';c.textAlign='center';c.fillText(cv.width<130?'Off':'Not filming',cv.width/2,cv.height/2+7);return}
  delete cv.dataset.off;const vw=v.videoWidth||v.width,vh=v.videoHeight||v.height,k=Math.max(cv.width/vw,cv.height/vh);c.drawImage(v,(cv.width-vw*k)/2,(cv.height-vh*k)/2,vw*k,vh*k)}
function runViews(h,v){ // while playing
  const c=crewAt(h);renderAngles();if(!c){views.pause();return}const L=eachView(h,c),keep=L.map(q=>'cam'+q.mid);for(const{mid,g}of L){if(!g){if(v.readyState>=2)drawView(mid,v);continue}if(!films(g,h.local)){drawView(mid,null);continue}const w=views.get(g,keep);steer(w,g,h.local);if(w.readyState>=2&&!w.seeking)drawView(mid,w)}}
let viewing=false,viewAgain=false;
async function stillViews(){ // while paused, at its own pace, so the preview never waits for it
  if(viewing){viewAgain=true;return}viewing=true;do{viewAgain=false;renderAngles();const h=segAt(now),c=crewAt(h);if(!c||playing)break;const L=eachView(h,c),keep=L.map(q=>'cam'+q.mid);
    for(const{mid,g}of L){if(viewAgain||playing)break;const q=g||{...h.g,id:'cam'+mid,steady:0};if(!films(q,h.local)){drawView(mid,null);continue}try{const w=views.get(q,keep);if(w.readyState<1)await once(w,'loadedmetadata');await seek(w,srcTime(q,h.local));if(w.readyState<2)await once(w,'canplay',3000);if(!playing)drawView(mid,w)}catch(e){}}}while(viewAgain&&!playing);viewing=false}
function moveCam(g,by){ // corrects when a camera started; what shows of it moves, its place in the edit stays
  const c=crewOf(g.mid),mid=g.mid,q=c.list.find(q=>q.mid===mid);P.cams=P.cams.map(o=>o===c?{...o,list:o.list.map(x=>x===q?{...x,at:x.at+by}:x)}:o);
  for(const p of P.segs){if(p.mid===mid){const was=p.in;p.in=clamp(was-by,0,Math.max(0,media.get(mid).dur-(p.hold?.05:p.dur*p.speed)));if(p.ear&&p.ear!==mid)p.earBy+=was-p.in}else if(p.ear===mid)p.earBy-=by}}
function camFields(g){const c=crewOf(g.mid);if(!c||g.hold)return[];const names=Object.fromEntries(c.list.map((q,i)=>[q.mid,`${i+1}. ${media.get(q.mid).name}`])),sounds={'':'Each camera its own',...Object.fromEntries(c.list.filter(q=>media.get(q.mid).audio).map(q=>[q.mid,media.get(q.mid).name]))};let was=0;
  return[picker('Camera',names,g.mid,null,v=>{toCam(v,g);if(P.segs.includes(g)&&g.mid!==v)renderClip()}),picker('Sound from',sounds,sounds[g.ear]?g.ear:'',v=>{const all=crewOf(g.mid);for(const p of P.segs)if(crewFor(p)===all)Object.assign(p,v?{ear:v,earBy:whenOn(p,all)-startOf(all,v)-p.in}:{ear:'',earBy:0})}),
    slider('Line up by hand',0,-1,1,.01,v=>(v>0?'+':'')+v.toFixed(2)+' s',v=>{moveCam(g,v-was);was=v},()=>renderClip())]}

/* ───────── Captions ─────────
   In the Mac app, the Mac itself can recognize the words and when each is said (macOS 26, English). Otherwise they come from you,
   and are spread over the moments that hold talking, long words taking longer. */
const wideFilm=()=>SIZES[P.ratio][0]>SIZES[P.ratio][1],capLimit=()=>{const c=wideFilm()?40:24;return{one:[c,1],few:[18,3],line:[c,99],two:[c*2-4,99]}[P.capFit]||[c,99]}; // letters and words on one caption
const WEAK=new Set('a an the to of and or but in on at my your our their his her its is are was were i we you he she they for with from as if so that this than'.split(' ')); // a line should rather not end on these
function evenly(ws,word=w=>w){ // one sentence over a few captions: about equally long, and cut at a comma or before the word that starts something new
  const[max,most]=capLimit(),T=ws.map(word),n=T.length,all=T.reduce((a,t)=>a+t.length+1,-1),aim=Math.min(max,all/Math.max(1,Math.ceil(all/max),Math.ceil(n/most))),best=[0],from=[0];
  for(let j=1;j<=n;j++){best[j]=Infinity;let len=-1;const last=T[j-1],stop=j===n?0:/[,;:]["'”’)]*$/.test(last)?-.3:WEAK.has(last.toLowerCase())?.2:0;for(let i=j-1;i>=0&&j-i<=most;i--){len+=T[i].length+1;if(len>max&&i<j-1)break;const c=best[i]+.5+stop+((len-aim)/max)**2*2;if(c<best[j]){best[j]=c;from[j]=i}}}
  const out=[];for(let j=n;j>0;j=from[j])out.unshift(ws.slice(from[j],j));return out}
const ends=w=>/[.!?…]["'”’)]*$/.test(w);
function capLines(text){
  const out=[];for(const p of text.split(/\n+/)){let cur=[];const shut=()=>{if(cur.length)out.push(...evenly(cur).map(l=>l.join(' ')));cur=[]};for(const w of tokens(p)){cur.push(w);if(ends(w))shut()}shut()}
  return out}
function spreadOver(lines){ // [start, end, words] for each line
  const T=total(),on=[];said(T).forEach((v,i)=>{if(v&&i*STEP<T)on.push(i*STEP)});const heard_=on.length*STEP>=1;if(!heard_){on.length=0;for(let t=0;t<T;t+=STEP)on.push(t)}
  const len=lines.map(l=>l.length+3),all=len.reduce((a,b)=>a+b,0),K=[];let at=0;
  lines.forEach((l,i)=>{const a=on[Math.min(on.length-1,Math.floor(at/all*on.length))];at+=len[i];const b=on[Math.max(0,Math.min(on.length,Math.floor(at/all*on.length))-1)]+STEP;K.push([a,Math.min(T,b),l])});
  K.forEach((k,i)=>{const next=K[i+1]?K[i+1][0]:T;if(next-k[1]<.5||k[1]-k[0]<.6)k[1]=Math.min(next,Math.max(k[1]+.5,k[0]+.6))});return{K:K.filter(k=>k[1]-k[0]>.05),heard:heard_}}
const capsOf=()=>P.layers.filter(g=>g.cap).sort((a,b)=>a.at-b.at);
const LOOKED=['font','tstyle','tint','hue','upper','anim'],PLACED=['size','x','y','rot','alpha'],lowY=()=>wideFilm()?70:48;
function putCaptions(K,hot,also){ // in place of the captions that were there, in their style. `also` changes something else in the same step, and leaves you where you were
  const was=capsOf()[0],look=was?Object.fromEntries([...LOOKED,...PLACED].map(k=>[k,was[k]])):{size:.8,y:lowY()};if(hot!=null)look.anim=hot?wordy(look.anim)?look.anim:'hot':wordy(look.anim)?'none':look.anim||'none';
  commit(()=>{if(also)also();P.layers=P.layers.filter(g=>!g.cap);const mine=K.map(([a,b,text,times=[],doubt=[]])=>newLayer({id:null},{lane:'t',cap:true,at:a,dur:b-a,text,times,doubt,...look}));P.layers.push(...mine);
    for(const g of P.layers)if(g.lane==='t'&&!g.cap&&clash(g,g.row))place(g);tidy();if(also)sel=null;else if(mine.length){sel=mine[0].id;now=mine[0].at+Math.min(.3,mine[0].dur/2)}if(!also)for(const g of mine)unhide(g)});if(mine_())showTab('caps');placeHead(true)}
const mine_=()=>P.layers.some(g=>g.cap);
function regroup(fit){const was=P.capFit;if(fit===was)return;const W=capsOf().flatMap(wordsOf);if(!W.length)return;P.capFit=fit;const K=capsFrom(wordGroups(W),0);P.capFit=was;putCaptions(K,null,()=>P.capFit=fit)}
const tokens=t=>t.split(/\s+/).filter(Boolean),plain=w=>w.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')||w;
// words over a stretch of time, long ones taking longer
function share(ws,s,e){const all=ws.reduce((a,w)=>a+w.length+1,0);let at=s;return ws.map(w=>{const d=(e-s)*(w.length+1)/all,o={w,s:at,e:at+d};at+=d;return o})}
function wordsOf(g){const ws=tokens(g.text),T=g.times,in_=t=>g.at+clamp(t,0,g.dur),W=T.length!==ws.length?share(ws,g.at,g.at+g.dur):ws.map((w,i)=>({w,s:in_(T[i]),e:in_(i+1<T.length?T[i+1]:g.dur)}));if(g.doubt&&g.doubt.length)for(const w of W)if(g.doubt.includes(plain(w.w)))w.p=0;return W}
/* new words get the times of the old ones they match (the longest run of words both have, in order); words in between share the time in between */
function retime(ws,old){
  const A=ws.map(plain),B=old.map(o=>plain(o.w)),out=ws.map(()=>null);let lo=0,a=A.length,b=B.length,hits=0;const pair=(i,j)=>{out[i]={w:ws[i],s:old[j].s,e:old[j].e,j};hits++};
  while(lo<a&&lo<b&&A[lo]===B[lo])pair(lo,lo++);while(a>lo&&b>lo&&A[a-1]===B[b-1])pair(--a,--b);
  const n=a-lo,m=b-lo;if(n&&m&&n*m<=4e6){const L=new Uint16Array((n+1)*(m+1)),at=(i,j)=>i*(m+1)+j;for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[at(i,j)]=A[lo+i]===B[lo+j]?L[at(i+1,j+1)]+1:Math.max(L[at(i+1,j)],L[at(i,j+1)]);
    for(let i=0,j=0;i<n&&j<m;)if(A[lo+i]===B[lo+j])pair(lo+i++,lo+j++);else L[at(i+1,j)]>=L[at(i,j+1)]?i++:j++}
  for(let i=0;i<out.length;){if(out[i]){i++;continue}let k=i;while(k<out.length&&!out[k])k++;const p=out[i-1],q=out[k],j0=p?p.j+1:0,j1=q?q.j:old.length;
    if(j1>j0)share(ws.slice(i,k),old[j0].s,old[j1-1].e).forEach((o,d)=>out[i+d]={...o,j:j0});
    else if(p){const j=p.j;share([p.w,...ws.slice(i,k)],p.s,p.e).forEach((o,d)=>out[i-1+d]={...o,j})}
    else if(q){const j=q.j;share([...ws.slice(i,k),q.w],q.s,q.e).forEach((o,d)=>out[i+d]={...o,j})}
    i=k}
  return{ws:out,hits}}
function refit(g,text){const ws=tokens(text);if(!g.times.length||!ws.length)return[];const old=wordsOf(g);return old.length?retime(ws,old).ws.map(w=>w.s-g.at):[]}
function capsFrom(groups,pad=.25){ // groups of words that belong together on screen
  const T=pad?total():Math.max(total(),groups.at(-1).at(-1).e),K=[];groups.forEach((ws,i)=>{if(!ws.length)return;const next=groups[i+1],stop=next&&next.length?next[0].s:T,a=ws[0].s,end=ws.at(-1).e,b=Math.min(T,stop-end<.5?stop:Math.max(end+pad,a+.6));if(b-a>.05)K.push([a,b,ws.map(w=>w.w).join(' '),ws.map(w=>w.s-a),[...new Set(ws.filter(w=>w.p<SURE).map(w=>plain(w.w)))]])});return K}
function askCaptions(){stop();const c=capsOf();$('capText').value=c.map(g=>g.text).join('\n');$('capHot').checked=c.length>0&&wordy(c[0].anim);$('capHint').textContent='';$('capHear').hidden=true;capColors();$('caps').showModal();chime('open');$('capText').focus();
  capWays().then(l=>{if(l&&!c.length)$('capHot').checked=true})}
const modelLink=m=>MODEL_AT+m.file;
async function capWays(){ // what this device can do in the language that is picked
  const[mac,v,can]=await Promise.all([macHears(),voiceKept(),canHear()]),t=tongue();if(listening)return can;
  $('capHear').hidden=!can;$('capLangs').hidden=!mac&&!v;$('capModel').hidden=!!can;$('modelHave').hidden=!v;if(v)$('modelHave').firstChild.textContent=`Speech model added, ${MODELS[v.size].mb} MB.`;
  $('modelSay').textContent=`Add a speech model once. It works without internet, and your video stays on this ${HERE}.`;$('modelName').textContent=mac?`Let Scrublane write them in ${TONGUES[t]}`:'Let Scrublane write them';
  $('capHint').textContent=can?'Scrublane can listen to your clips and write them, or you can type what is said.'+(t!=='en'?' It understands English best, so expect more mistakes.':''):'Type or paste what is said. Scrublane spreads the words over the parts where it hears talking.';capColors();return can}
function capColors(){const first=!$('capHear').hidden&&!$('capText').value.trim();$('capHear').className='wideBtn'+(first?' main':'');$('capGo').className=first?'solid':'main'}
function makeCaptions(){
  const text=$('capText').value.trim(),hot=$('capHot').checked;$('caps').close();if(!text){if(capsOf().length)commit(()=>{P.layers=P.layers.filter(g=>!g.cap);tidy()});return}
  const c=capsOf(),lines=text.split(/\n+/).map(l=>l.trim()).filter(Boolean),say=n=>`${n} ${n===1?'caption':'captions'}`;
  if(c.length){ // you changed some words: every caption and every word that stays keeps its time
    const look=()=>{for(const g of c)g.anim=hot?wordy(g.anim)?g.anim:'hot':wordy(g.anim)?'none':g.anim};
    if(c.map(g=>g.text).join('\n').trim()===text){commit(look);return}
    const L=capLines(text),ws=L.flatMap(tokens),old=c.flatMap(wordsOf),{ws:W,hits}=retime(ws,old);
    if(hits>=ws.length*.3){
      if(lines.length===c.length)commit(()=>{c.forEach((g,i)=>{g.times=refit(g,lines[i]);g.text=lines[i]});look()});
      else{let at=0;putCaptions(capsFrom(L.map(l=>W.slice(at,at+=tokens(l).length))),hot)}
      toast('Captions changed.');return}}
  const{K,heard}=spreadOver(capLines(text));putCaptions(K,hot);toast(heard?`Made ${say(K.length)}. Drag any that come too early or too late.`:"Scrublane didn't hear talking, so the captions are spread over the whole video.",6500)}

/* Listening. The Scrublane app on a Mac with macOS 26 answers at /words, in English. Everywhere else, and for other languages, there is an optional speech model:
   a file the person adds once. It runs in this page with whisper.cpp, which is in hear.js and only loaded when it is needed. */
let macEars=null,speechFile=null,listening=null;
const TONGUES={en:'English',da:'Danish',nl:'Dutch',fi:'Finnish',fr:'French',de:'German',id:'Indonesian',it:'Italian',no:'Norwegian',pl:'Polish',pt:'Portuguese',ru:'Russian',es:'Spanish',sv:'Swedish',tr:'Turkish',uk:'Ukrainian'};
const MODEL_AT='https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/',MODELS={base:{file:'ggml-base-q5_1.bin',mb:60,bytes:59707625,sum:'422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898'},tiny:{file:'ggml-tiny-q5_1.bin',mb:32,bytes:32152673,sum:'818710568da3ca15689e31a743197b520007872ff9576237bda97bd1b469c3d7'}};
const tongue=()=>{let t='';try{t=localStorage.getItem('chop.tongue')||''}catch(e){}return Object.hasOwn(TONGUES,t)?t:'en'};
const macHears=()=>macEars||(macEars=location.protocol!=='http:'?Promise.resolve(null):fetch('/words').then(async r=>{if(!r.ok)return null;const l=(await r.json()).langs.filter(l=>/^en-/.test(l));return l.includes(navigator.language)?navigator.language:l.includes('en-US')?'en-US':l[0]||null}).catch(()=>null).then(l=>{if(!l)macEars=null;return l}));
const VOICE=SHELF+'/speech',voiceKept=()=>speechFile||(speechFile=db().then(d=>wrap(d.transaction('media').objectStore('media').get(VOICE))).then(r=>r&&MODELS[r.size]&&r.file?r:null).catch(()=>null).then(r=>{if(!r)speechFile=null;return r}));
const canHear=async()=>{const[mac,v]=await Promise.all([macHears(),voiceKept()]);return mac&&tongue()==='en'?{mac}:v?{model:v.file}:null}; // null when nothing here understands the language
async function keepVoice(rec){const tx=(await db()).transaction('media','readwrite'),done=new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error||new Error('not kept'))});rec?tx.objectStore('media').put(rec):tx.objectStore('media').delete(VOICE);await done;speechFile=null;earsOn=!!await canHear();renderAuto();await capWays()}
async function addVoice(f){
  const say=t=>$('capHint').textContent=t,size=Object.keys(MODELS).find(k=>MODELS[k].bytes===f.size);
  if(!size){say(/^ggml-/.test(f.name)?`${f.name} is not complete, or it is another model. Use one of the two downloads below.`:`${f.name} is not a speech model. Use one of the two downloads below.`);return}
  $('modelAdd').disabled=true;say('Checking the file…');
  try{const b=await f.arrayBuffer(),sum=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(v=>v.toString(16).padStart(2,'0')).join('');if(sum!==MODELS[size].sum){say(`${f.name} is damaged. Download it again.`);return}
    await keepVoice({key:VOICE,pid:SHELF,id:'speech',name:f.name,kind:'speech',size,file:new Blob([b])});chime('done');say('The speech model is ready. You can delete the downloaded file.')}
  catch(e){console.warn('speech model',e);say(e&&e.name==='QuotaExceededError'?`There is not enough room on this ${HERE} for the speech model.`:"Scrublane couldn't keep the speech model. Try again.")}
  finally{$('modelAdd').disabled=false}}
const unpack=async s=>new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const engine=()=>self.HEAR?Promise.resolve(self.HEAR):new Promise((ok,no)=>{const s=el('script',{src:'hear.js'});s.onload=()=>self.HEAR?ok(self.HEAR):no(new Error('hear.js is empty'));s.onerror=()=>{s.remove();no(new Error('hear.js is missing'))};document.head.append(s)});
const HEARER=`if(!/^em-pthread/.test(self.name))onmessage=async e=>{const d=e.data;try{const M=await Hear({instantiateWasm:(needs,done)=>{WebAssembly.instantiate(d.wasm,needs).then(r=>done(r.instance,r.module),e=>postMessage({no:String(e)}));return{}},model:new Uint8Array(await d.model.arrayBuffer()),at:0,cores:d.cores,onStep:p=>postMessage({p})});
if(!M._hear_open())throw new Error('the model does not open');M.model=null;const a=M._malloc(d.x.length*4);M.HEAPF32.set(d.x,a>>2);const r=M.UTF8ToString(M._hear_run(a,d.x.length,d.cores,M.stringToNewUTF8(d.lang)));if(!r)throw new Error('it stopped');postMessage({r:JSON.parse(r)})}catch(e){postMessage({no:String(e&&e.message||e)})}}`;
async function modelHears(model,lang,x,signal,step){ // 16 kHz sound in, [language, sentences...] out
  const all=await engine(),many=self.crossOriginIsolated&&typeof SharedArrayBuffer==='function',E=all[many?'many':'one'],[js,wasm]=await Promise.all([unpack(E.js),unpack(E.wasm)]);if(signal.aborted)return null;
  const url=URL.createObjectURL(new Blob([js,'\n',HEARER],{type:'text/javascript'})),w=new Worker(url);let stop=null;
  try{return await new Promise((ok,no)=>{stop=()=>ok(null);signal.addEventListener('abort',stop);w.onmessage=({data:d})=>d.r?ok(d.r):d.no?no(new Error(d.no)):step(d.p);w.onerror=e=>{e.preventDefault();no(new Error(e.message||'the engine did not start'))};w.postMessage({wasm,model,x,lang,cores:many?clamp(Math.floor((navigator.hardwareConcurrency||4)/2),2,6):1},[x.buffer])})}
  finally{signal.removeEventListener('abort',stop);w.terminate();URL.revokeObjectURL(url)}}
/* The model only gets the parts where someone talks, close together: it makes up words in silence and loses count of the time in a pause. `talks(t)` says if there is a voice at t. */
async function modelWords(model,lang,x,talks,signal,step){
  const R=16000,D=.05,T=x.length/R,L=[];for(let t=0;t<T;t+=D)if(talks(t)){const p=L.at(-1);if(p&&t-p[1]<.7)p[1]=t+D;else L.push([t,t+D])}
  const parts=[];for(const[a,b]of L){if(b-a<.15)continue;const s=Math.max(0,a-.2,parts.length?parts.at(-1).b:0);parts.push({a:s,b:Math.min(T,b+.25)})}if(!parts.length)return[];
  const gap=.4;let n=0;for(const p of parts){p.at=n;n+=p.b-p.a+gap}const y=new Float32Array(Math.ceil((n+1)*R));for(const p of parts)y.set(x.subarray(Math.floor(p.a*R),Math.floor(p.b*R)),Math.floor(p.at*R));
  const r=await modelHears(model,lang,y,signal,step);if(!r)return[];
  const out=[];let was='',same=0;
  for(const S of r.slice(1)){const text=S.map(k=>k[2]).join('').trim(),W=tokens(text);if(!W.length||!/[\p{L}\p{N}]/u.test(text)||/^[[(♪*].*[\])♪*]$/u.test(text))continue;
    if((S.at(-1)[1]-S[0][0])/W.length>1.3||S.reduce((a,k)=>a+k[3],0)/S.length<.3)continue; // made up: a few words spread over a long time, or wild guesses
    same=text===was?same+1:0;was=text;if(same>1)continue; // stuck in a loop
    for(const[s,e,t,p]of S){let q=parts[0];for(const o of parts)if(o.at<=(s+Math.max(s,e))/2+.02)q=o;const in_=v=>q.a+clamp(v-q.at,0,q.b-q.a);out.push([in_(s),Math.max(in_(e),in_(s)+.02),t,p])}}
  return out}
function heardWords(raw,x,rate){ // pieces of words put together, without the silence that is counted in front of a word after a pause
  const out=[];let fresh=true;for(const[s,e,t,sure=1]of raw){const w=tokens(t);if(!w.length){fresh=true;continue}const parts=share(w,s,e);for(const p of parts)p.p=sure;if(!fresh&&!/^\s/.test(t)&&out.length){const l=out.at(-1),p=parts.shift();l.w+=p.w;l.e=Math.max(l.e,p.e);if(/[\p{L}\p{N}]/u.test(p.w))l.p=Math.min(l.p,p.p)}out.push(...parts);fresh=/\s$/.test(t)}
  const hop=Math.round(rate*.02);for(const w of out){if(w.e-w.s<=.2+.07*w.w.length)continue;
    const a=Math.floor(w.s/.02),n=Math.floor((w.e-w.s)/.02),db=[];for(let i=0;i<n;i++){let q=0;for(let k=(a+i)*hop;k<(a+i+1)*hop&&k<x.length;k++)q+=x[k]*x[k];db.push(10*Math.log10(q/hop+1e-10))}
    const top=Math.max(...db),low=Math.min(...db);if(top-low<8)continue;const th=Math.max(top-25,low+(top-low)*.42);let j=n-1;while(j>0&&db[j]<th)j--;let i=j,quiet=0;for(let k=j;k>=0&&quiet<12;k--)if(db[k]>=th){i=k;quiet=0}else quiet++; // the last stretch of sound, with gaps up to a quarter of a second
    const s=w.s+i*.02,e=Math.min(w.e,w.s+(j+1)*.02);w.s=Math.max(w.s,s-.03);w.e=Math.max(e,w.s+.05)}
  return out}
/* Someone talking in a fast or slow clip is misheard, so the Mac gets to hear every moment at the speed it was filmed at.
   `at[k]` is where `k` steps into the edit are in that version; null when the edit has nothing fast or slow with sound. */
function realTime(T){
  const D=.01,n=Math.ceil(T/D)+1,far=new Float32Array(n).fill(9),rate=new Float32Array(n).fill(1);let odd=false,t=0;
  const add=(g,at)=>{if(heard(g)&&!g.rev)for(let k=Math.max(0,Math.ceil(at/D));k<n&&k*D<at+g.dur;k++){const v=clamp(rateAt(g,k*D-at),.25,4),d=Math.abs(Math.log(v));if(d<far[k]){far[k]=d;rate[k]=v}}}; // of sounds at the same time, the one closest to normal counts
  for(const g of P.segs){add(g,t);t+=g.dur}for(const g of P.layers)add(g,g.at);
  const at=new Float64Array(n+1);for(let k=0;k<n;k++){at[k+1]=at[k]+D*rate[k];if(rate[k]<.9||rate[k]>1.4)odd=true}
  if(!odd)return null;
  const back=s=>{let a=0,b=n;while(b-a>1){const m=a+b>>1;at[m]<=s?a=m:b=m}return Math.min(T,(a+(s-at[a])/(at[a+1]-at[a]))*D)};
  const play=(x,hz)=>{const y=new Float32Array(Math.ceil(at[n]*hz));let k=0;for(let i=0;i<y.length;i++){const s=i/hz;while(k<n-1&&at[k+1]<=s)k++;const p=(k*D+(s-at[k])/rate[k])*hz,j=Math.floor(p);y[i]=j+1<x.length?x[j]+(x[j+1]-x[j])*(p-j):0}return y};
  return{back,play}}
const third=x=>Float32Array.from({length:Math.floor(x.length/3)},(_,k)=>{const i=k*3+1;return((x[i-2]||0)+2*x[i-1]+3*x[i]+2*x[i+1]+(x[i+2]||0))/9}); // 48 to 16 kHz, plenty for speech
function wordGroups(ws){ // what fits on one caption: up to the end of a sentence, a pause, or as many words as may show at once
  const all=[],out=[];let p=null;for(const w of ws){if(!p||w.s-p.e>.6||ends(p.w))all.push([]);all.at(-1).push(w);p=w}
  for(const g of all.flatMap(g=>evenly(g,w=>w.w))){const c=out.at(-1);if(c&&g[0].s-c[0].s<.12)c.push(...g);else out.push(g)} // nothing flashes by
  return out}
async function hearCaptions(){
  if(listening)return;const me=listening=new AbortController(),say=t=>{if(listening===me)$('capHint').textContent=t},T=total();
  const busy=on=>{for(const id of['capHear','capGo','capOpen','capText','capLang','modelOff'])$(id).disabled=on;stayOn(on)};busy(true);$('capHear').textContent='Listening…';say(`This stays on your ${HERE}.`);
  const done=()=>{if(listening!==me)return;listening=null;busy(false);$('capHear').textContent='Write them for me'};
  me.signal.addEventListener('abort',done);
  try{
    const can=await canHear(),lang=tongue();if(me.signal.aborted)return;if(!can){done();capWays();return}if(can.model)say(`This stays on your ${HERE}. A long video can take a few minutes.`);while(waking&&!me.signal.aborted)await new Promise(r=>setTimeout(r,200));if(me.signal.aborted)return;
    // at 48 kHz, as everywhere: at another rate Chrome ends the sound of slow clips too early
    const real=realTime(T),rate=48000,off=new OfflineAudioContext(1,Math.max(1,Math.ceil(T*rate)),rate);scheduleSound(off,off.destination,0,0,true);
    const x=(await off.startRendering()).getChannelData(0);let top=0;for(const v of x)top=Math.max(top,Math.abs(v));if(me.signal.aborted)return;
    if(top<.003){say("There's nothing to listen to: the clips on your timeline are silent. Select a clip and turn up its Volume, or record your voice.");return}
    for(let i=0;i<x.length;i++)x[i]*=.9/top;
    const y=third(real?real.play(x,rate):x),still=()=>!me.signal.aborted;let raw;
    if(can.mac){const r=await fetch('/words?lang='+can.mac,{method:'POST',body:wavFile(y,rate/3,'edit.wav'),signal:me.signal});if(!r.ok)throw new Error('words '+r.status);raw=await r.json()}
    else{const on=said(T);raw=await modelWords(can.model,lang,y,t=>on[Math.floor((real?real.back(t):t)/STEP)],me.signal,p=>{if(still())$('capHear').textContent=`Listening… ${Math.min(99,p)}%`})}
    if(!still())return;const K=capsFrom(wordGroups(heardWords(raw.map(([s,e,...t])=>real?[real.back(s),real.back(e),...t]:[s,e,...t]),x,rate).filter(w=>w.s<T)));
    if(!K.length){say(`Scrublane heard no ${TONGUES[lang]} words. You can still type what is said.`);return}
    done();$('caps').close();putCaptions(K,$('capHot').checked);chime('done');{const n=capsOf().reduce((a,g)=>a+doubts(g).length,0);toast(`Wrote ${K.length} ${K.length===1?'caption':'captions'}.`+(n?` ${n===1?'1 word':n+' words'} may be wrong. Check under Captions.`:' Correct any word under Captions.'),6500)}}
  catch(e){if(me.signal.aborted)return;console.warn('captions',e);say("Scrublane couldn't listen this time. Try again, or type what is said.")}
  finally{done()}}
async function openSubs(f){
  const K=[],sec=s=>{const p=s.replace(',','.').split(':').map(Number);return p.reduce((a,v)=>a*60+v,0)};
  if(!P.segs.length){toast('Add a clip to the timeline first. Captions go over it.');return}
  for(const b of(await f.text()).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split(/\n[ \t]*\n/)){const m=b.match(/((?:\d+:)?\d+:\d+[.,]\d+)[ \t]*-->[ \t]*((?:\d+:)?\d+:\d+[.,]\d+)[^\n]*\n([\s\S]+)/);if(!m)continue;const text=m[3].replace(/<[^>]*>|\{\\[^}]*\}/g,'').trim(),a=sec(m[1]),z=sec(m[2]);if(text&&z>a&&a<total())K.push([a,z,text])}
  if(!K.length){toast(`Scrublane found no captions in ${f.name} that fall inside your video.`,6500);return}
  if($('caps').open)$('caps').close();K.sort((a,b)=>a[0]-b[0]);K.forEach((k,i)=>{if(K[i+1]&&k[1]>K[i+1][0]&&K[i+1][0]>k[0]+.1)k[1]=K[i+1][0]});putCaptions(K);toast(`Added ${K.length} ${K.length===1?'caption':'captions'} from ${f.name}.`)}
function srtFile(){const p=(n,k=2)=>String(n).padStart(k,'0'),t=s=>{const m=Math.round(s*1000);return`${p(Math.floor(m/36e5))}:${p(Math.floor(m/6e4)%60)}:${p(Math.floor(m/1000)%60)},${p(m%1000,3)}`},T=total();return capsOf().filter(g=>g.at<T&&g.text.trim()).map((g,i)=>`${i+1}\n${t(g.at)} --> ${t(Math.min(T,g.at+g.dur))}\n${g.text.trim().replace(/\n\s*\n/g,'\n')}\n`).join('\n')}
