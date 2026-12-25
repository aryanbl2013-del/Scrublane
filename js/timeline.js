'use strict';
/* ───────── Timeline ───────── */
const tl=$('tl'),lane=$('lane');
const zoomToPps=z=>8*Math.pow(40,z/100);
function fitZoom(){const T=total();if(!T)return;const p=clamp((tl.clientWidth-60)/T,phone()?36:8,320);pps=p;$('zoom').value=100*Math.log(p/8)/Math.log(40);tl.scrollLeft=0}
let tlW=tl.clientWidth; // kept by the ResizeObserver, so drawing never has to measure the page
function dpiCanvas(c,h){const d=devicePixelRatio||1,w=tlW;if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.style.width=w+'px';c.width=Math.round(w*d);c.height=Math.round(h*d)}const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,w,h);return x}
function drawTracks(){
  const w=tlW,sl=tl.scrollLeft-pad(),x=dpiCanvas($('ruler'),22),T=total();
  const st=[.5,1,2,5,10,30,60].find(s=>s*pps>=58)||120;x.font='400 11px "Helvetica Neue",Helvetica,Arial,sans-serif';x.fillStyle='#b3bccd';x.strokeStyle='#4a5c87';
  for(let t=Math.max(0,Math.floor(sl/pps/st))*st;t*pps<sl+w;t+=st){const p=t*pps-sl;x.beginPath();x.moveTo(p+.5,14);x.lineTo(p+.5,22);x.stroke();x.fillText(st<1?t.toFixed(1):Math.floor(t/60)+':'+String(t%60).padStart(2,'0'),p+4,12)}
  x.fillStyle='#F4EDE0';for(const t of P.marks){const p=t*pps-sl;if(p<-8||p>w+8)continue;x.beginPath();x.moveTo(p-4,2);x.lineTo(p+4,2);x.lineTo(p+4,9);x.lineTo(p,14);x.lineTo(p-4,9);x.fill();x.fillRect(p-.75,12,1.5,10)}
  const y=dpiCanvas($('wave'),56);if(!song)return;y.globalAlpha=shut('song')?.3:1;
  const L=T||song.dur,a=Math.max(0,-sl),b=Math.min(w,Math.min(L,song.dur-P.songStart)*pps-sl);if(b<=a)return;
  y.fillStyle='#1f2e50';y.beginPath();y.roundRect(a,0,b-a,56,3);y.fill();
  if(!song.top)for(let i=0;i<song.peaks.length;i+=5)song.top=Math.max(song.top||0,song.peaks[i]);const mx=song.top;y.fillStyle='#8fa3cc';
  for(let p=Math.ceil(a);p<b;p++){const s=P.songStart+(p+sl)/pps,i0=Math.floor(s*100),i1=Math.max(i0+1,Math.floor((s+1/pps)*100));let v=0;for(let i=i0;i<i1;i++)v=Math.max(v,song.peaks[i]||0);const h=v/(mx||1)*40;y.fillRect(p,30-h/2,1,h)}
  beats().forEach((t,i)=>{const p=(t-P.songStart)*pps-sl;if(p<a||p>b)return;const bar=(i-song.phase)%4===0;if(!bar&&pps<22)return;y.fillStyle=bar?'#F4EDE0':'#F4EDE070';y.fillRect(p,bar?46:50,1.5,bar?10:6)});
}
const tiles=Object.assign(new Map(),{wide:0}); // piece id → its element and what was last drawn on it
function makeTile(g){const d=el('div',{className:'seg',tabIndex:0,ariaPressed:'false'}),c=el('canvas',{ariaHidden:'true'}),tag=el('span',{className:'tag'});d.dataset.id=g.id;d.setAttribute('role','button');d.append(c,tag,el('i',{className:'l'}),el('i',{className:'r'}));return{d,c,tag}}
// a label shows only the words that fit on its clip, so none is cut off halfway
const tagW=(()=>{const x=el('canvas').getContext('2d'),seen=new Map();x.font='500 11px "Helvetica Neue",Helvetica,Arial,system-ui,sans-serif';return t=>{if(!seen.has(t))seen.set(t,x.measureText(t).width);return seen.get(t)}})();
const wordsIn=(name,w)=>{if(tagW(name)<w)return name;const a=name.split(/\s+/);while(a.length>1){a.pop();const t=a.join(' ')+'…';if(tagW(t)<w)return t}return''};
const mark=(d,on)=>{d.classList.toggle('on',on);d.setAttribute('aria-pressed',on)};
const put=(o,k,v,set)=>{if(o[k]!==v){o[k]=v;set(v)}};
function drawStrip(t,g,m,w){ // the clip's thumbnails, redrawn only when the footage or the width changes
  const H=g.lane?36:68,key=[g.mid,g.in,g.speed,g.dur,CURVE[g.fx]?g.fx:'',g.hold,g.vol>0,g.rev,g.ear,g.earBy,w,dotKey(g)].join();if(t.strip===key||!m.thumbs.length)return;t.strip=key;
  const tw=H*m.thumbs[0].width/m.thumbs[0].height,cw=Math.min(4000,Math.max(1,Math.round(w))),k=cw/w,c=t.c;if(c.width!==cw||c.height!==H){c.width=cw;c.height=H}const x=c.getContext('2d');
  for(let p=0;p<w;p+=tw){const s=srcTime(g,Math.min(g.dur,(p+Math.min(tw,w)/2)/pps));x.drawImage(m.thumbs[clamp(Math.round(s/m.gap),0,m.thumbs.length-1)],p*k,0,tw*k,H)}
  if(g.ear)m=media.get(g.ear)||m;if(g.lane||!m.env||g.hold||!(g.vol>0)||w<24){dots(x,g,k,H);return} // the clip's sound, along the bottom
  if(!m.top)m.top=m.env.reduce((a,b)=>Math.max(a,b),1e-3);x.fillStyle='#0c1529a6';x.fillRect(0,46,cw,22);x.fillStyle='#F4EDE0b3';
  for(let p=0;p<w;p+=2){const[a0,b0]=[earTime(g,p/pps),earTime(g,(p+2)/pps)].sort((a,b)=>a-b),a=Math.max(0,Math.floor(a0/.02)),b=Math.max(a0<0?0:a+1,Math.floor(b0/.02));let q=0;for(let i=a;i<b;i++)q=Math.max(q,m.env[i]||0);const h=Math.sqrt(q/m.top)*18;x.fillRect(p*k,67-h,1.4*k,h)}dots(x,g,k,H)}
const dotKey=g=>g.move==='own'?g.keys.map(k=>k.t.toFixed(3)).join('/'):'';
function dots(x,g,k,H){if(g.move!=='own')return;x.fillStyle='#F4EDE0';x.strokeStyle='#14213D';for(const p of g.keys)if(p.t>=-.02&&p.t<=g.dur+.02){const u=clamp(p.t*pps,6,g.dur*pps-7),y=H>30?H-9:7;x.beginPath();x.moveTo(u*k,y-5);x.lineTo((u+5)*k,y);x.lineTo(u*k,y+5);x.lineTo((u-5)*k,y);x.closePath();x.fill();x.stroke()}}
function drawPlain(t,g,w){const key=[w,dotKey(g)].join();if(t.strip===key)return;t.strip=key;const cw=Math.min(4000,Math.max(1,Math.round(w)));t.c.width=cw;t.c.height=28;dots(t.c.getContext('2d'),g,cw/w,28)}
const inRow=g=>g.lane==='v'?(rowsOf('v')-1-g.row)*40:g.lane==='t'?(rowsOf('t')-1-g.row)*32:g.row*32+6;
function drawVoice(t,g,m,w){ // a sound's loudness, along its tile
  const key=[g.mid,g.in,g.speed,g.dur,g.rev,w].join();if(t.strip===key||!m.env)return;t.strip=key;if(!m.top)m.top=m.env.reduce((a,b)=>Math.max(a,b),1e-3);
  const cw=Math.min(4000,Math.max(1,Math.round(w))),k=cw/w,c=t.c;c.width=cw;c.height=28;const x=c.getContext('2d');x.fillStyle='#F4EDE0a6';
  for(let p=0;p<w;p+=2){const[a0,b0]=[earTime(g,p/pps),earTime(g,(p+2)/pps)].sort((a,b)=>a-b),a=Math.max(0,Math.floor(a0/.02)),b=Math.max(a0<0?0:a+1,Math.floor(b0/.02));let q=0;for(let i=a;i<b;i++)q=Math.max(q,m.env[i]||0);const h=Math.max(1,Math.sqrt(q/m.top)*22);x.fillRect(p*k,14-h/2,1.4*k,h)}}
function renderLayers(live,from,to,T){
  const nv=rowsOf('v'),na=rowsOf('a'),nt=rowsOf('t'),extra=nt*32+nv*40+(na?na*32+6:0),late=P.layers.some(g=>g.at>=T),E=T||Infinity;
  put(tiles,'nt',nt,v=>$('txts').style.height=v*32+'px');put(tiles,'nv',nv,v=>$('tops').style.height=v*40+'px');put(tiles,'na',na,v=>$('snds').style.height=(v?v*32+6:0)+'px');
  put(tiles,'dock',phone()?Math.min(212+extra,Math.max(212,Math.round(innerHeight*.42))):V.dock?dockFit(V.dock):Math.min(232+extra,Math.max(232,Math.round(innerHeight*.52))),v=>document.documentElement.style.setProperty('--dock',v+'px'));
  for(const g of P.layers){const m=media.get(g.mid),words=g.lane==='t';if(!m&&!words)continue;const w=(Math.min(g.at+g.dur,E)-g.at)*pps,left=g.at*pps,box=$(BOX[g.lane]);live.add(g.id);
    let t=tiles.get(g.id);if(!t){tiles.set(g.id,t=makeTile(g));t.d.classList.add('lay')}const d=t.d;if(d.parentNode!==box)box.append(d);
    put(t,'left',left,v=>d.style.left=v+'px');put(t,'width',Math.max(2,w-1),v=>d.style.width=v+'px');put(t,'topAt',inRow(g),v=>d.style.top=v+'px');put(t,'on',g.id===sel,v=>mark(d,v));put(t,'off',shutOf(g),v=>d.classList.toggle('muted',v));put(t,'late',g.at>=T,v=>d.classList.toggle('late',v));
    put(t,'label',`${words?'Text':g.lane==='a'?'Sound':m.kind==='pic'?'Picture on top':'Video on top'}, ${nameOf(g)}, at ${fmt(g.at)}, ${g.dur.toFixed(1)} seconds`,v=>d.setAttribute('aria-label',v));
    const name=words?nameOf(g):m.name.replace(/\.\w{2,4}$/,'');put(t,'bits',w>30?wordsIn(name,w-18):'',v=>t.tag.textContent=v);
    if(left<to&&left+w>from)words?drawPlain(t,g,w):g.lane==='a'?drawVoice(t,g,m,w):drawStrip(t,g,m,w)}
  for(const[id,n]of[['txts',nt],['tops',nv],['snds',na]]){let p=$(id).querySelector('.past');if(!late||!n){if(p)p.remove();continue}if(!p){p=el('div',{className:'past'});$(id).append(p)}p.style.left=T*pps+'px'}
}
/* Clips slide to their new places after a change: the timeline is drawn as it should be, and what moved starts from where it was. */
const calm=matchMedia('(prefers-reduced-motion:reduce)'),EASE='cubic-bezier(.2,.8,.2,1)';let glid=0;
function glide(){
  const t0=performance.now(),rush=t0-glid<90;glid=t0;if(calm.matches||rush||playing||document.hidden){renderTimeline();return}
  const was=new Map(),same=tiles.pps===pps;for(const[id,t]of tiles)was.set(id,{d:t.d,box:t.d.parentNode,x:t.left,left:t.left,y:t.topAt||0,w:t.width});renderTimeline();
  const from=tl.scrollLeft-pad()-60,to=from+tlW+120,near_=(x,w)=>x<to&&x+w>from;let n=0;
  for(const[id,t]of tiles){const o=was.get(id),x=t.left,y=t.topAt||0;if(!near_(x,t.width)&&!(o&&near_(o.x,o.w)))continue;
    if(o){if(!same||o.box!==t.d.parentNode)continue;const dx=o.x-x,dy=o.y-y;if(Math.abs(dx)+Math.abs(dy)>.5)t.d.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:220,easing:EASE});continue}
    const half=same&&[...was].some(([k,q])=>q.box===t.d.parentNode&&tiles.get(k)&&tiles.get(k).left===q.left&&tiles.get(k).width<q.w-1&&x>q.left&&x+t.width<=q.left+q.w+1); // the second half of a cut only steps aside
    if(half)t.d.animate([{transform:'translateX(6px)'},{transform:'none'}],{duration:180,easing:EASE});else t.d.animate([{opacity:0,transform:'translateY(6px) scale(.96)'},{opacity:1,transform:'none'}],{duration:220,delay:Math.min(260,16*n++),fill:'backwards',easing:EASE})}
  if(!same)return;const lost=[...was].filter(([id,o])=>!tiles.has(id)&&o.box&&near_(o.x,o.w));if(lost.length>8)return;
  for(const[,o]of lost){o.d.classList.remove('on');o.d.classList.add('ghost');o.d.removeAttribute('tabindex');o.d.setAttribute('aria-hidden','true');o.box.append(o.d);o.d.animate([{opacity:1,transform:'none'},{opacity:0,transform:'scale(.9)'}],{duration:150,easing:'ease-out'}).finished.then(()=>o.d.remove(),()=>o.d.remove())}}
function caught(t,to='snap'){ // while dragging: a line and a tick when it catches on something
  const c=$('catch');if(caught.at===t)return;caught.at=t;c.hidden=t==null||to!=='snap';if(t!=null){chime('snap');c.style.transform=`translateX(${t*pps}px)`}}
/* The names of the tracks, left of the timeline. A press on the eye or the speaker takes that track out of the picture or the sound, also in the finished video. */
function renderHeads(){
  const nt=rowsOf('t'),nv=rowsOf('v'),na=rowsOf('a'),key=[nt,nv,na,!!song,P.off].join();if(renderHeads.key===key)return;renderHeads.key=key;
  const box=$('headBox'),had=box.contains(document.activeElement)&&document.activeElement.dataset.k,rows=[],n=(name,all,r)=>all>1?name+' '+(r+1):name;
  for(let r=0;r<nt;r++)rows.push(['t'+r,n('Text',nt,r),22+(nt-1-r)*32,28,'eye']);
  for(let r=0;r<nv;r++)rows.push(['v'+r,n('On top',nv,r),22+nt*32+(nv-1-r)*40,36,'eye']);
  const y=22+nt*32+nv*40;rows.push(['main','Clips',y,68,'ear']);for(let r=0;r<na;r++)rows.push(['a'+r,n('Sound',na,r),y+74+r*32,28,'ear']);
  if(song)rows.push(['song','Song',y+76+(na?na*32+6:0),56,'ear']);
  box.replaceChildren(...rows.sort((a,b)=>a[2]-b[2]).map(([k,name,top,h,kind])=>{const off=shut(k),what=kind==='eye'?off?'Show':'Hide':off?'Turn on':'Mute',b=el('button',{className:'pic '+kind,textContent:what+' '+name,title:what,onclick:()=>flip(k)});b.dataset.k=k;b.setAttribute('aria-pressed',off);
    return el('div',{className:'head'+(off?' no':''),style:`top:${top}px;height:${h}px`},el('span',{textContent:name}),b)}));
  if(had){const b=box.querySelector(`[data-k="${had}"]`);if(b)b.focus({preventScroll:true})}}
function flip(k){if(mic)return;const on=playing,off=!shut(k);commit(()=>P.off=off?[...P.off,k]:P.off.filter(x=>x!==k));chime(off?'off':'on');if(on)play()}
tl.addEventListener('scroll',()=>$('headBox').style.transform=`translateY(${-tl.scrollTop}px)`,{passive:true});$('heads').addEventListener('wheel',e=>tl.scrollTop+=e.deltaY,{passive:true});
/* How loud the edit is while it plays, left and right, in decibels below the loudest a video can hold. The tips turn coral when it is too loud. */
const METER={at:[-60,-60],hold:[-60,-60],hot:0,last:0,run:0};
function bus(){const c=audio();if(bus.c===c)return bus.n;const g=c.createGain(),s=c.createChannelSplitter(2);g.channelCount=2;g.channelCountMode='explicit';bus.ears=[0,1].map(i=>{const a=c.createAnalyser();a.fftSize=2048;s.connect(a,i);return a});bus.buf=new Float32Array(2048);g.connect(c.destination);g.connect(s);bus.c=c;return bus.n=g}
function listen(){cancelAnimationFrame(METER.run);if(phone()||!V.meter)return;const t=performance.now(),dt=Math.min(.1,(t-METER.last)/1000);METER.last=t;let live=playing;
  for(let i=0;i<2;i++){let p=0;if(playing&&bus.ears){bus.ears[i].getFloatTimeDomainData(bus.buf);for(const v of bus.buf)p=Math.max(p,Math.abs(v))}const d=Math.max(-60,20*Math.log10(p+1e-9));if(p>1)METER.hot=t+1500;METER.at[i]=Math.max(d,METER.at[i]-40*dt,-60);METER.hold[i]=d>=METER.hold[i]?d:Math.max(METER.at[i],METER.hold[i]-12*dt);if(METER.hold[i]>-60)live=true}
  drawMeter();if(live)METER.run=requestAnimationFrame(listen)}
function drawMeter(){const c=$('meter'),d=devicePixelRatio||1,w=43,h=tiles.tall||0;if(!h||phone()||!V.meter)return;if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d)}
  const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,w,h);const top=12,long=h-top-10,y=v=>top+long*Math.min(1,-Math.min(0,v)/60);x.font='400 10px "Helvetica Neue",Helvetica,Arial,sans-serif';x.textAlign='right';x.fillStyle='#97a1b7';
  for(const v of long>170?[0,-6,-12,-18,-24,-36,-48]:[0,-12,-24,-36,-48])x.fillText(v,w-5,y(v)+3.5);
  for(let i=0;i<2;i++){const a=6+i*7;x.fillStyle='#22325a';x.fillRect(a,top,5,long);for(const[from,to,col]of[[-60,-12,'#8fa3cc'],[-12,-3,'#F4EDE0'],[-3,0,'#FF6B5B']]){const v=Math.min(to,METER.at[i]);if(v>from){x.fillStyle=col;x.fillRect(a,y(v),5,y(from)-y(v))}}
    if(METER.hold[i]>-59){x.fillStyle='#F4EDE0';x.fillRect(a,y(METER.hold[i]),5,1)}if(METER.hot>performance.now()){x.fillStyle='#FF6B5B';x.fillRect(a,top-5,5,3)}}}
function renderTimeline(){
  const T=total(),live=new Set(),from=tl.scrollLeft-pad()-300,to=from+tlW+600;put(tiles,'pad',pad(),v=>document.body.style.setProperty('--pad',v+'px'));let at=0;
  put(tiles,'wide',phone()?tlW+T*pps:Math.max(tlW,(T||Math.max(song?song.dur:0,...P.layers.map(g=>g.at+g.dur)))*pps+160),v=>$('inner').style.width=v+'px');
  P.segs.forEach((g,i)=>{
    const m=media.get(g.mid),w=g.dur*pps,left=at*pps;at+=g.dur;live.add(g.id);let t=tiles.get(g.id);if(!t)tiles.set(g.id,t=makeTile(g));const d=t.d;
    if(d.parentNode!==lane||!renderTimeline.still&&lane.children[i]!==d)lane.insertBefore(d,lane.children[i]||null);
    put(t,'left',left,v=>d.style.left=v+'px');put(t,'width',Math.max(2,w-1),v=>d.style.width=v+'px');put(t,'on',g.id===sel||many.has(g.id),v=>mark(d,v));
    put(t,'label',`Clip ${i+1}, ${m.name}, ${g.dur.toFixed(1)} seconds`,v=>d.setAttribute('aria-label',v));
    const bits=[];if(w>40){if(g.trans!=='none'&&i)bits.push(TRANS[g.trans]||(extra(g.trans)||{name:'Transition'}).name);if(g.hold)bits.push(m.kind?'Photo':'Still');else if(g.speed!==1)bits.push(+g.speed.toFixed(2)+'×');if(g.rev&&!g.hold)bits.push('Backwards');{const c=crewOf(g.mid);if(c)bits.unshift('Camera '+(c.list.findIndex(q=>q.mid===g.mid)+1))}if(g.fx!=='none')bits.push(FX[g.fx]);if(g.text.trim())bits.push('Text');while(bits.length&&tagW(bits.join(' · '))>w-18)bits.pop()}put(t,'bits',bits.join(' · '),v=>t.tag.textContent=v);
    if(left<to&&left+w>from)drawStrip(t,g,m,w)});
  renderLayers(live,from,to,T);
  for(const[id,t]of tiles)if(renderTimeline.keep===id)t.d.style.visibility=live.has(id)?'':'hidden';else if(!live.has(id)){t.d.remove();tiles.delete(id)}
  tiles.pps=pps;drawTracks();renderHeads();drawMeter();placeHead();
}
const clock=[...'  '].map(()=>document.createTextNode(''));{const b=el('b');b.append(clock[0]);$('time').append(b,' / ',clock[1])}
function placeHead(follow){
  $('ph').style.transform=`translateX(${now*pps}px)`;put(clock,'now',fmt(now),v=>clock[0].data=v);put(clock,'end',fmt(total()),v=>clock[1].data=v);
  capMark();
  if(phone()){const x=now*pps;if(!held&&Math.abs(tl.scrollLeft-x)>=1)tl.scrollLeft=x}
  else if(follow){const p=now*pps-tl.scrollLeft;if(p>tlW*.9||p<0)tl.scrollLeft=now*pps-tlW*.1}
}
function snapEnd(t,head){if(!$('snap').checked)return t;let b=t,bd=9/pps;if(Math.abs(head-t)<bd){bd=Math.abs(head-t);b=head}for(const x of P.marks){const d=Math.abs(x-t);if(d<bd){bd=d;b=x}}if(song)for(const x of beats()){const d=Math.abs(x-P.songStart-t);if(d<bd){bd=d;b=x-P.songStart}}return b}

/* From the video to a track on top, and back. Colors, effects and text of a clip only show in the video itself: they are kept (`kept`) for when it comes back down. */
const KEPT=['fx','trans','transLen','text','fade'],kin=k=>['none','in','out'].includes(k);
function asTop(g){
  const whole=g.fit,K=kin(g.move)?[]:path(g).map(k=>({...k,size:whole?k.zoom:1,alpha:1,...(whole?{zoom:1,x:0,y:0}:{})}));
  return{...LAYER,...g,id:uid(),lane:'v',row:0,at:0,fx:'none',text:'',fit:whole?'box':'fill',size:whole?g.zoom:1,zoom:whole?1:g.zoom,x:whole?0:g.x,y:whole?0:g.y,fade:g.fade?Math.min(.45,g.dur/3):0,move:kin(g.move)?g.move:'own',keys:K,kept:Object.fromEntries(KEPT.map(k=>[k,g[k]]).concat([['whole',whole]]))}}
function asClip(g){
  const m=media.get(g.mid),pic=m&&m.kind==='pic',F=g.fit==='fill',w={...PIECE,...(g.kept||{})},o=Object.fromEntries(Object.keys(PIECE).map(k=>[k,k in g?g[k]:PIECE[k]])),own=F&&g.move==='own'&&g.keys.length>0;
  Object.assign(o,{id:uid(),mid:g.mid,dur:g.dur,fit:!F&&!!w.whole,zoom:F?Math.max(1,g.zoom):1,x:F?g.x:0,y:F?g.y:0,rot:F?g.rot:0,move:own?'own':F&&kin(g.move)?g.move:'none',keys:own?g.keys.map(k=>({t:k.t,zoom:Math.max(1,k.zoom),x:k.x,y:k.y,rot:k.rot,...(k.lin?{lin:true}:{})})):[],fade:g.fade?w.fade||true:false,fx:g.hold&&CURVE[w.fx]?'none':w.fx,trans:w.trans,transLen:w.transLen,text:w.text});
  if(pic)Object.assign(o,{hold:true,in:0,steady:0});for(const k of['look','trans'])if(typeof o[k]!=='string'||o[k].startsWith('x:')&&!extra(o[k]))o[k]='none';return o}
const plainly=g=>g.look==='none'&&!g.light&&!g.contrast&&!g.color&&!g.warm&&!g.blur&&!g.vig&&!g.text.trim()&&g.fx==='none',sayKept=g=>{if(!plainly(g))toast('Colors, effects and text of a clip only show between the other clips. They come back when you move it down again.',7000)};
// what was said in a clip goes along with it
function wordsAlong(id,L){const W=[];for(const r of hitched)if(r.seg===id){const c=layer(r.id);if(c&&c.cap){c.at=Math.max(0,L.at+r.off);W.push(c.id)}}L.kept.words=W;hitched=hitched.filter(r=>r.seg!==id)}
const alone=g=>g.kept?{kept:{...g.kept,words:[]}}:{}; // a copy leaves the captions with the first one
const wordsOn=g=>((g.kept||{}).words||[]).map(layer).filter(c=>c&&c.cap&&c.at>g.at-.5&&c.at<g.at+g.dur).map(c=>[c,c.at-g.at]);
function wordsBack(W,G){const s=starts()[P.segs.indexOf(G)];for(const[c,off]of W)c.at=Math.max(0,s+off);const ids=W.map(([c])=>c.id);hitched=hitched.filter(r=>!ids.includes(r.id))}
function onTop(g){ // the button: up from where it is
  if(P.segs.length<2){toast('The last clip has to stay. Add another one first.');return}const L=asTop(g),at=starts()[P.segs.indexOf(g)];
  commit(()=>{P.segs=P.segs.filter(q=>q!==g);const T=total();L.at=L.dur>T?0:clamp(at,0,T-L.dur);if(!place(L))place(L,MOST);P.layers.push(L);wordsAlong(g.id,L);unhide(L);sel=L.id;now=L.at});chime('drop');placeHead(true);showTab('clip');sayKept(g)}
function between(g){ // the button: down to the nearest cut
  const G=asClip(g),W=wordsOn(g),S=[...starts(),total()];let k=0;S.forEach((t,i)=>{if(Math.abs(t-g.at)<Math.abs(S[k]-g.at))k=i});
  commit(()=>{P.layers=P.layers.filter(q=>q!==g);P.segs.splice(k,0,G);wordsBack(W,G);sel=G.id;now=starts()[k]});chime('drop');placeHead(true);showTab('clip')}
const rollBy=x=>{const q=tl.getBoundingClientRect(),r=(x-q.right+40)/40,l=(q.left+40-x)/40,d=Math.min(1.2,Math.max(r,l));return d<=0||l>r&&tl.scrollLeft<=0?0:(r>l?1:-1)*(1.5+10*d*d)};
/* moving and trimming what is around the clips: sideways in time, up and down between tracks */
function near(t,own){ // the closest thing to snap to: playhead, cuts, markers, beats and the ends of the other tracks
  if(!$('snap').checked)return null;let b=null,bd=9/pps;const T=total(),try_=x=>{const d=Math.abs(x-t);if(d<bd){bd=d;b=x}};
  try_(0);try_(T);try_(near.head);for(const x of starts())try_(x);for(const x of P.marks)try_(x);for(const g of P.layers)if(g!==own){try_(g.at);try_(g.at+g.dur)}
  if(song)for(const x of beats())try_(x-P.songStart);return b}
function dragLayer(e,whole){
  const d=e.target.closest('.lay:not(.ghost)');if(!d||e.button)return;e.preventDefault();stop();const g=layer(d.dataset.id);if(!g)return;
  const m=media.get(g.mid),edge=!whole&&e.target.tagName==='I'?e.target.className:'',rest=P.segs.slice(),o={...g},x0=e.clientX,y0=e.clientY,sl0=tl.scrollLeft,free=!m||m.kind==='pic'||g.hold,h={v:-40,t:-32,a:32}[g.lane],T=total()||LONGEST,loose=o.at+o.dur>T+.01,others=P.layers.filter(q=>q!==g&&q.lane===g.lane),beside=others.filter(q=>q.row===o.row),next=Math.min(T,...beside.filter(q=>q.at>o.at).map(q=>q.at)),prev=Math.max(0,...beside.filter(q=>q.at<o.at).map(q=>q.at+q.dur)),top=Math.min(Math.max(ROWS[g.lane]-1,o.row),Math.max(-1,...others.map(q=>q.row))+1);let moved=false,last=null,G=null,slot=-1;const W=wordsOn(g);const isDown=()=>!!G&&P.segs.includes(G);near.head=now;
  select(g.id);chime('pick');tiles.get(g.id).d.focus({preventScroll:true});for(const a of tiles.get(g.id).d.getAnimations())a.finish();
  const apply=()=>{const ev=last;last=null;if(!ev||!P.layers.includes(g)&&!isDown())return;const dx=ev.clientX-x0+tl.scrollLeft-sl0,dy=ev.clientY-y0;
    if(!moved){if(Math.hypot(dx,dy)<4)return;moved=true;remember();renderButtons();tiles.get(g.id).d.style.zIndex=3}
    const by=dx/pps,end=o.at+o.dur;
    if(!edge&&g.lane==='v'&&rest.length&&dy>16&&ev.clientY>lane.getBoundingClientRect().top+(isDown()?0:12)){ // down between the clips
      const want=o.at+by;let k=0,d=1/0,t=0;for(let j=0;j<=rest.length;j++){if(Math.abs(t-want)<d){d=Math.abs(t-want);k=j}if(j<rest.length)t+=rest[j].dur}
      if(!isDown()||k!==slot){if(!isDown()){G=G||asClip({...g,...o});P.layers=P.layers.filter(q=>q!==g);sel=G.id;renderTimeline.keep=g.id}slot=k;P.segs=[...rest.slice(0,k),G,...rest.slice(k)];follow();now=starts()[k];glide();caught(k,'place');paint()}
      return}
    if(isDown()){P.segs=rest.slice();follow();P.layers.push(g);sel=g.id;slot=-1}
    if(edge==='r'){const max=Math.min(free?600:o.dur+spare(o,m)[1]/o.speed,next-o.at),e0=Math.min(end,T),p=near(e0+by,g),t=p??e0+by;g.dur=clamp(t-o.at,Math.min(.1,max),max);if(loose&&o.at+g.dur>T-1e-3)g.dur=o.dur;caught(p!=null&&Math.abs(g.at+g.dur-p)<1e-6?p:null);if(!free&&o.rev)g.in=Math.max(0,o.in+(o.dur-g.dur)*o.speed)}
    else if(edge==='l'){const least=Math.max(prev,free?0:o.at-spare(o,m)[0]/o.speed),p=near(o.at+by,g),t=p??o.at+by;g.at=clamp(t,Math.min(o.at,least),Math.max(o.at,Math.min(end,T)-.1));caught(p!=null&&Math.abs(g.at-p)<1e-6?p:null);g.dur=end-g.at;g.keys=shifted(o.keys,g.at-o.at);g.times=sooner(o.times,g.at-o.at);if(!free&&!o.rev)g.in=Math.max(0,o.in+(g.at-o.at)*o.speed)}
    else{const a=o.at+by,p=near(a,g),q=near(a+o.dur,g);const head=p!=null&&(q==null||Math.abs(p-a)<=Math.abs(q-a-o.dur));const want=clamp(head?p:q!=null?q-o.dur:a,0,loose?T-.3:Math.max(0,T-o.dur)),row=clamp(o.row+Math.round(dy/h),0,top);
      let at=slide(g,want,row,loose);if(at!=null&&(row===g.row||Math.abs(at-want)*pps<60))g.row=row;else at=slide(g,want,g.row,loose)??g.at; // a track that is taken here keeps it out
      g.at=at;caught(Math.abs(at-want)>1e-6?at>want?at:at+o.dur:head?p:q!=null&&q>=o.dur?q:null)}
    now=clamp(edge==='r'?g.at+g.dur-.02:g.at,0,Math.max(0,total()-.02));renderTimeline();layerInfo(g);paint()};
  const roll=()=>{if(!roll.ev)return;const to=rollBy(roll.ev.clientX);if(to&&moved){tl.scrollLeft+=to;last=roll.ev;soon('drag',apply)}roll.id=requestAnimationFrame(roll)};
  const move=ev=>{last=roll.ev=ev;soon('drag',apply);if(!roll.id)roll.id=requestAnimationFrame(roll)};
  held=true;const up=()=>{cancelAnimationFrame(roll.id);roll.ev=null;queue.delete('drag');apply();caught(null);letGo();renderTimeline.keep=null;{const t=tiles.get(g.id);if(t)t.d.style.visibility=''}
    if(isDown()){wordsBack(W,G);settle();refresh();showTab('clip');chime('drop');return}
    if(!P.layers.includes(g)){refresh();return}
    if(!moved){if(!phone())now=clamp((x0-zeroX())/pps,0,total());placeHead();paint();return}
    const t=tiles.get(g.id);if(t)t.d.style.zIndex='';if(!place(g)){Object.assign(g,o);toast('Every track is taken there, so it went back.')}else{chime('drop');warnLate(g)}
    tidy();settle();refresh()};
  track(e,move,up)}
const letGo=()=>{held=false;if(phone())now=clamp(tl.scrollLeft/pps,0,total())}; // the view stays where it is
for(const id of['txts','tops','snds']){$(id).addEventListener('pointerdown',e=>{if(e.target===$(id))scrub(e);else grip(e,dragLayer,tapOn)});$(id).addEventListener('keydown',e=>{const d=e.key==='Enter'&&e.target.closest('.lay'),g=d&&layer(d.dataset.id);if(g){select(g.id);jump(g.at)}})}

// a tap: on a phone it chooses, and once more opens what can be changed; on a tablet the playhead goes there too
function tapOn(e){const d=e.target.closest('.seg,.lay');if(!d)return;const id=d.dataset.id,again=sel===id;stop();chime('pick');select(id);if(phone()){if(again)openSheet('clip')}else jump((e.clientX-zeroX())/pps)}
lane.addEventListener('pointerdown',e=>{const d=e.shiftKey&&!e.button&&e.target.closest('.seg');if(d&&P.segs.some(g=>g.id===sel)){e.preventDefault();chime('pick');pickTo(d.dataset.id);return}if(e.target===lane)scrub(e);else grip(e,dragSeg,tapOn)});
const putClip=(m,i)=>{commit(()=>{const g=newShot(m,m.kind?{move:GLIDES[P.segs.length%4]}:{vol:song?0:1});P.segs.splice(i,0,g);now=starts()[P.segs.indexOf(g)];sel=g.id;if(P.segs.length===1)fitZoom()});chime('drop');placeHead(true)};
function dragIn(e){ // a clip goes between the others, or above them; a sound goes below
  const r=e.target.closest('.media');if(!r||e.button||e.pointerType==='touch'||phone()||e.target.closest('button'))return;const m=media.get(r.dataset.id);if(!m||m.state&&m.state!=='ready')return;
  e.preventDefault();const x0=e.clientX,y0=e.clientY,snd=m.kind==='sound';let box=null,to=null;const line=()=>{let b=$('drop');if(!b){b=el('div',{id:'drop'});lane.append(b)}return b};
  const end=v=>{document.removeEventListener('keydown',esc,true);if(box)box.remove();if($('drop'))$('drop').remove();const t=to;to=null;if(!box||!t||v.type!=='pointerup')return;t.i!=null?putClip(m,t.i):addLayer(m,{at:t.at})},esc=k=>{if(k.key==='Escape'){k.stopPropagation();to=null;if(box)box.style.opacity=0;x1=true}};let x1=false;document.addEventListener('keydown',esc,true);
  track(e,v=>{if(x1)return;if(!box){if(Math.hypot(v.clientX-x0,v.clientY-y0)<5)return;stop();const c=r.querySelector('canvas');let k=null;if(c){k=el('canvas',{width:c.width,height:c.height});k.getContext('2d').drawImage(c,0,0)}box=el('div',{id:'carry',ariaHidden:'true'},...(k?[k]:[el('span',{textContent:m.name})]));document.body.append(box)}
    box.style.transform=`translate(${v.clientX+10}px,${v.clientY+10}px)`;const q=tl.getBoundingClientRect(),l=lane.getBoundingClientRect(),in_=v.clientX>=q.left&&v.clientX<=q.right&&v.clientY>=q.top&&v.clientY<=q.bottom;to=null;if(!in_){if($('drop'))$('drop').remove();return}
    const t=Math.max(0,(v.clientX-zeroX())/pps),b=line();if(snd||P.segs.length&&v.clientY<l.top-2){to={at:P.segs.length?Math.min(t,Math.max(0,total()-.3)):0};b.style.cssText=`transform:translateX(${to.at*pps-1}px);opacity:.6`;return}
    const S=starts();let i=P.segs.findIndex((g,k)=>t<S[k]+g.dur/2);if(i<0)i=P.segs.length;to={i};b.style.cssText=`transform:translateX(${(i<P.segs.length?S[i]:total())*pps-1}px)`},end)}
for(const id of['mediaList','soundList'])$(id).addEventListener('pointerdown',dragIn);
function dragSeg(e,whole){
  const d=e.target.closest('.seg');if(!d||e.button)return;e.preventDefault();stop();
  const g=P.segs.find(s=>s.id===d.dataset.id),edge=whole?'':e.target.className,m=media.get(g.mid),i=P.segs.indexOf(g),s0=starts()[i],x0=e.clientX,sl0=tl.scrollLeft,head=now,o={...g};let moved=false,to=i,edgeT=0;
  const slip=!edge&&!whole&&e.altKey&&!g.hold,A=edge==='l'?P.segs[i-1]:g,B=edge==='l'?g:P.segs[i+1],roll2=edge&&e.altKey&&A&&B,oa={...A},ob={...B},rest=P.segs.filter(q=>q!==g),y0=e.clientY;let L=null;const isUp=()=>!!L&&P.layers.includes(L);
  select(g.id);(lane.querySelector(`[data-id="${g.id}"]`)||lane).focus({preventScroll:true});
  chime('pick');const cur=tiles.get(g.id).d;for(const a of cur.getAnimations())a.finish();const lane0=lane.getBoundingClientRect().left+tl.scrollLeft;let last=null;
  const apply=()=>{
    const ev=last;last=null;if(!ev||!P.segs.includes(g)&&!isUp())return; // an undo in the middle of a drag ends it
    const dx=ev.clientX-x0+tl.scrollLeft-sl0;if(!moved){if(Math.abs(dx)<4&&(edge||slip||y0-ev.clientY<12))return;moved=true;remember();renderButtons()}
    if(slip){const by=clamp(-dx/pps*o.speed*(o.rev?-1:1),-o.in,Math.max(0,m.dur-o.in-o.dur*o.speed));g.in=o.in+by;renderTimeline();clipInfo(g);paint()}
    else if(roll2){const lo=Math.max(.1-oa.dur,ob.hold?-60:-spare(ob,media.get(ob.mid))[0]/ob.speed),hi=Math.min(ob.dur-.1,oa.hold?60:spare(oa,media.get(oa.mid))[1]/oa.speed),by=clamp(dx/pps,Math.min(0,lo),Math.max(0,hi));
      A.dur=oa.dur+by;if(oa.rev&&!oa.hold)A.in=Math.max(0,oa.in-by*oa.speed);B.dur=ob.dur-by;if(!ob.rev&&!ob.hold)B.in=Math.max(0,ob.in+by*ob.speed);B.keys=shifted(ob.keys,by);now=starts()[P.segs.indexOf(B)]-(edge==='r'?.02:0);renderTimeline();clipInfo(g);paint()}
    else if(edge==='r'||edge==='l'){
      const min=.1,sp=o.hold?0:o.speed; // a still can be any length, up to a minute
      if(edge==='r'){const max=sp?o.dur+spare(o,m)[1]/sp:60;const raw=s0+o.dur+dx/pps,at=snapEnd(raw,head);g.dur=clamp(at-s0,min,Math.max(min,max));caught(at!==raw&&Math.abs(s0+g.dur-at)<1e-6?at:null);if(o.rev)g.in=Math.max(0,o.in+(o.dur-g.dur)*sp)}
      else{const max=sp?o.dur+spare(o,m)[0]/sp:60,at=head>s0&&head<s0+o.dur&&$('snap').checked&&Math.abs(s0+dx/pps-head)<9/pps?s0+o.dur-(head-s0):snapEnd(s0+o.dur-dx/pps);g.dur=clamp(at-s0,min,max);caught(at!==s0+o.dur-dx/pps&&Math.abs(s0+g.dur-at)<1e-6?at:null);if(!o.rev)g.in=Math.max(0,o.in+(o.dur-g.dur)*sp);g.keys=shifted(o.keys,o.dur-g.dur)}
      now=edge==='r'?Math.max(s0,s0+g.dur-.02):s0;follow();renderTimeline();clipInfo(g);paint();
    }else{
      const want=s0+dx/pps,above=lane.getBoundingClientRect().top-ev.clientY;
      if(rest.length&&y0-ev.clientY>20&&above>(isUp()?0:8)){ // up onto a track of its own
        const fresh=!isUp();if(fresh){L=L||asTop(g);P.segs=rest.slice();follow();P.layers.push(L);sel=L.id;to=-1;renderTimeline.keep=g.id}
        const T=total(),loose=L.dur>T,most=Math.min(ROWS.v-1,Math.max(-1,...P.layers.filter(q=>q!==L&&q.lane==='v').map(q=>q.row))+1),aim=clamp(want,0,loose?T-.3:Math.max(0,T-L.dur)),r0=clamp(Math.floor(above/40),0,most);
        const spots=[...Array(most+1).keys()].sort((a,b)=>Math.abs(a-r0)-Math.abs(b-r0)).map(row=>({row,at:slide(L,aim,row,loose)})).filter(q=>q.at!=null),best=spots.find(q=>Math.abs(q.at-aim)*pps<60)||spots.sort((a,b)=>Math.abs(a.at-aim)-Math.abs(b.at-aim))[0];
        if(best){Object.assign(L,best);now=L.at;fresh?glide():renderTimeline();caught(best.row,'place');paint();return}}
      if(isUp()){P.layers=P.layers.filter(q=>q!==L);sel=g.id;to=-1}
      let k=0,d=1/0,t=0;for(let j=0;j<=rest.length;j++){if(Math.abs(t-want)<d){d=Math.abs(t-want);k=j}if(j<rest.length)t+=rest[j].dur}
      cur.classList.add('lift');cur.style.zIndex=2;if(k!==to){to=k;P.segs=[...rest.slice(0,k),g,...rest.slice(k)];follow();renderTimeline.still=true;glide();renderTimeline.still=false;caught(k,'place')}
    }};
  // near the left or right end of the timeline the view moves along
  const roll=()=>{edgeT=0;if(!roll.ev)return;const by=rollBy(roll.ev.clientX);if(!by||!moved)return;const was=tl.scrollLeft;tl.scrollLeft+=by;if(tl.scrollLeft!==was){last=roll.ev;soon('drag',apply)}edgeT=requestAnimationFrame(roll)};
  const move=ev=>{last=roll.ev=ev;soon('drag',apply);if(!edgeT&&edge!=='l')edgeT=requestAnimationFrame(roll)};
  held=true;const up=()=>{cancelAnimationFrame(edgeT);roll.ev=null;
    queue.delete('drag');apply();caught(null);letGo();cur.classList.remove('lift');cur.style.zIndex=cur.style.visibility='';renderTimeline.keep=null;
    if(isUp()){wordsAlong(g.id,L);unhide(L);settle();refresh();showTab('clip');chime('drop');sayKept(g);return}
    if(!P.segs.includes(g)){refresh();return}
    if(!moved){if(!phone())now=clamp((x0-lane0+tl.scrollLeft)/pps,s0,s0+g.dur-.01);placeHead();paint();return}
    if(edge!=='l'&&edge!=='r'&&!slip&&!phone())now=starts()[P.segs.indexOf(g)];
    settle();refresh();chime('drop')};
  track(e,move,up)}
lane.addEventListener('keydown',e=>{if(e.key==='Enter'){const d=e.target.closest('.seg');if(d){chime('pick');select(d.dataset.id);jump(starts()[P.segs.findIndex(g=>g.id===sel)])}}});
function scrub(e){
  if(phone()){ // the ruler and the empty parts: pull the timeline along, or tap to let go of what is chosen
    if(e.pointerType==='touch'&&e.target!==$('ruler')){grip(e,()=>{},()=>select(null));return}
    stop();const from=now,x=e.clientX;let far=false;track(e,v=>{if(Math.abs(v.clientX-x)>4)far=true;if(far)soon('scrub',()=>{now=clamp(from-(v.clientX-x)/pps,0,total());placeHead();paint()})},()=>{if(!far)select(null)});return}
  if(e.pointerType==='touch'&&e.target!==$('ruler')){grip(e,()=>{},()=>jump((e.clientX-zeroX())/pps));return}
  stop();const go=ev=>{now=clamp((ev.clientX-zeroX())/pps,0,total());placeHead();paint()};go(e);track(e,ev=>soon('scrub',()=>go(ev)),ev=>{queue.delete('scrub');if(ev.type==='pointerup')go(ev)})}
$('ruler').addEventListener('pointerdown',scrub);$('wave').addEventListener('pointerdown',scrub);
tl.addEventListener('scroll',()=>{
  if(phone()&&!playing&&!held&&P.segs.length&&Math.abs(tl.scrollLeft-now*pps)>=1){now=clamp(tl.scrollLeft/pps,0,total());placeHead();soon('paint',paint)} // on a phone, scrolling is how you move through the edit
  soon('timeline',renderTimeline)},{passive:true});
tl.addEventListener('pointerdown',()=>{if(phone()&&playing)stop()},true);
tl.addEventListener('touchmove',e=>{if((lifted||pinch)&&e.cancelable)e.preventDefault()},{passive:false});tl.addEventListener('contextmenu',e=>{if(finger)e.preventDefault()});
/* two fingers on the timeline make it longer or shorter, around the moment between them */
let pinch=null;const gap2=t=>Math.max(20,Math.abs(t[0].clientX-t[1].clientX));
tl.addEventListener('touchstart',e=>{if(e.touches.length!==2||lifted)return;const x=(e.touches[0].clientX+e.touches[1].clientX)/2;pinch={d:gap2(e.touches),pps,x:x-tl.getBoundingClientRect().left,t:(x-zeroX())/pps}},{passive:false}); // not passive, or the browser may take the finger over before a hold is noticed
tl.addEventListener('touchmove',e=>{if(!pinch||e.touches.length<2)return;const d=gap2(e.touches);soon('pinch',()=>{if(!pinch)return;pps=clamp(pinch.pps*d/pinch.d,8,320);$('zoom').value=100*Math.log(pps/8)/Math.log(40);renderTimeline();if(!phone())tl.scrollLeft=pinch.t*pps-pinch.x})},{passive:true});
for(const k of['touchend','touchcancel'])tl.addEventListener(k,e=>{if(e.touches.length<2)pinch=null});

let many=new Set(); // several clips: shift and a press takes everything up to there
function pickTo(id){const i=P.segs.findIndex(g=>g.id===sel),j=P.segs.findIndex(g=>g.id===id);if(i<0||j<0){select(id);return}many=new Set(P.segs.slice(Math.min(i,j),Math.max(i,j)+1).map(g=>g.id));shown_()}
function pickAll(){if(P.segs.length<2)return;if(!P.segs.some(g=>g.id===sel))sel=P.segs[0].id;many=new Set(P.segs.map(g=>g.id));shown_()}
function shown_(){stop();if(many.size<2)many.clear();renderTimeline();showTab('clip');renderButtons();outline()}
const chosen=()=>P.segs.filter(g=>many.has(g.id));
function renderMany(p){
  const C=chosen(),same=k=>C.every(g=>g[k]===C[0][k])?C[0][k]:'',mixed=(o,v)=>v===''?{'':'Different',...o}:o,all=k=>v=>{if(v!=='')commit(()=>{for(const g of C)if(k!=='trans'||P.segs[0]!==g)g[k]=v})};
  p.replaceChildren(el('div',{textContent:`${C.length} clips`,style:'font-weight:500'}),el('div',{className:'hint',textContent:`${C.reduce((a,g)=>a+g.dur,0).toFixed(1)} seconds together`}),
    picker('Starts with',mixed(TRANS,same('trans')),same('trans'),null,all('trans')),picker('Look',mixed(LOOKS,same('look')),same('look'),null,all('look')),
    slider('Volume',C[0].vol,0,2,.05,v=>v?Math.round(v*100)+'%':'Off',v=>{for(const g of C)if(!g.hold)g.vol=v}),
    button('Fix the colors',()=>fixColors(C)),button('Duplicate',dupSel),button('Delete',removeSel))}
function select(id){many.clear();sel=id;for(const[k,t]of tiles)put(t,'on',k===id,v=>mark(t.d,v));const g=layer(id);showTab(!$('capPane').hidden&&(!id||g&&g.cap)?'caps':id?'clip':'auto');renderButtons();outline()}
// the two halves of a piece, cut at the playhead; together they show exactly what the whole did
function cutHere(what){
  const h=segAt(now);if(!h||h.local<.1||h.g.dur-h.local<.1){toast(`Move the playhead to the middle of a clip, then ${what}.`);return null}
  const g=h.g,K=bake(g),cut=srcTime(g,h.local),a={...g,...K,in:g.rev?cut:g.in},b={...g,...K,id:uid(),in:g.rev?g.in:cut,dur:g.dur-h.local};b.keys=shifted(b.keys,h.local);a.dur=h.local;
  b.trans='none';
  if(CURVE[g.fx]){a.speed=Math.abs(cut-srcTime(g,0))/a.dur;b.speed=Math.abs(srcTime(g,g.dur)-cut)/b.dur;a.fx=b.fx='none'}else if(g.fx!=='drift')b.fx='none';
  if(g.fade){a.fade=g.fade==='out'?false:'in';b.fade=g.fade==='in'?false:'out'} // the cut itself stays invisible
  if(!g.hold)b.in=Math.min(b.in,media.get(b.mid).dur-b.dur*b.speed);return{...h,a,b}}
// a part of a piece, from `a` to `b` seconds into it, that shows exactly what the whole did there
function partOf(g,a,b,id){
  const K=bake(g),x=srcTime(g,a),y=srcTime(g,b),q={...g,...K,id,dur:b-a,in:g.hold?g.in:Math.min(x,y)};q.keys=shifted(q.keys,a);if(a>1e-3){q.trans='none';if(g.fx!=='drift')q.fx='none'}
  if(CURVE[g.fx]){q.speed=Math.abs(y-x)/q.dur;q.fx='none'}if(g.fade){const f=a<1e-3&&g.fade!=='out',l=b>g.dur-1e-3&&g.fade!=='in';q.fade=f&&l?true:f?'in':l?'out':false}return q}
function cutOut(R){ // takes stretches of time out of the edit; captions lose the words said there, and everything after moves up
  const T=total(),S=starts(),keep=[],segs=[];R=R.map(([a,b])=>[Math.max(0,a),Math.min(T,b)]).filter(([a,b])=>b-a>.03).sort((a,b)=>a[0]-b[0]);if(!R.length)return 0;
  P.segs.forEach((g,i)=>{const s=S[i];let parts=[[s,s+g.dur]];for(const[a,b]of R)parts=parts.flatMap(([c,d])=>b<=c||a>=d?[[c,d]]:[[c,a],[b,d]].filter(([p,q])=>q-p>=.1));parts.forEach(([c,d],k)=>{keep.push([c,d]);segs.push(d-c>g.dur-1e-6?g:partOf(g,c-s,d-s,k?uid():g.id))})});
  if(!segs.length){toast('That would leave nothing of your video.');return 0}
  const map=t=>{let n=0;for(const[a,b]of keep){if(t<=a)break;n+=Math.min(t,b)-a}return n},gone=t=>!keep.some(([a,b])=>t>=a-1e-6&&t<b+1e-6),left=map(T);
  commit(()=>{hitched=[];P.segs=segs;P.marks=[...new Set(P.marks.filter(t=>t>T||!gone(t)).map(t=>t>T?t-T+left:map(t)))];
    P.layers=P.layers.filter(g=>{const a=g.at>T?g.at-T+left:map(g.at);if(!g.cap){g.at=a;return true}const W=wordsOf(g),K=W.filter(w=>!gone((w.s+w.e)/2)),b=map(g.at+g.dur);if(!K.length||b-a<.05)return false;if(K.length<W.length)g.text=K.map(w=>w.w).join(' ');if(g.times.length)g.times=K.map(w=>Math.max(0,map(w.s)-a));g.at=a;g.dur=b-a;return true});now=map(now);tidy()});
  placeHead(true);return T-left}
const UM=/^(u+h*m+|u+h+|e+r+m*|e+h+m+|h+m+|m+h+m+|a+h+)$/;
function slack(){ // the ums, and the silences between the words, in the captions there are
  const W=capsOf().filter(g=>g.times.length).flatMap(wordsOf),ums=[],gaps=[];W.forEach((w,i)=>{if(UM.test(plain(w.w)))ums.push([w.s,w.e]);const n=W[i+1];if(n&&n.s-w.e>.5)gaps.push([w.e,n.s-.15])});return{ums,gaps}}
// the same actions for something on another track; true when they took care of it
function onLayer(what){
  const g=layer(sel);if(!g)return false;const m=media.get(g.mid),still=!m||m.kind==='pic',l=now-g.at;
  if(what==='del'){commit(()=>{P.layers=P.layers.filter(q=>q!==g);sel=null;tidy()});chime('gone');return true}
  if(what==='dup'){const c={...g,...alone(g),id:uid(),at:clamp(g.at+g.dur,0,Math.max(0,total()-g.dur))};if(!place(c)){toast('Every track is taken here. Make room first.');return true}commit(()=>{P.layers.push(c);sel=c.id});chime('drop');warnLate(c);return true}
  if(l<.1||g.dur-l<.1){toast(`Move the playhead over ${nameOf(g)}, then ${what==='split'?'split':'trim'}.`);return true}
  const cut=srcTime(g,l);commit(()=>{Object.assign(g,bake(g));if(what==='split'){const b={...g,id:uid(),at:now,in:still?0:g.rev?g.in:cut,dur:g.dur-l,fade:0,keys:shifted(g.keys,l),times:sooner(g.times,l)};if(g.kept){const W=g.kept.words||[],late=id=>(layer(id)||{at:0}).at>=now;b.kept={...g.kept,words:W.filter(late)};g.kept={...g.kept,words:W.filter(id=>!late(id))}}g.dur=l;g.fade=0;if(g.rev)g.in=cut;P.layers.push(b);sel=b.id}else if(what==='start'){g.dur-=l;g.at=now;g.keys=shifted(g.keys,l);g.times=sooner(g.times,l);if(!still&&!g.rev)g.in=cut}else{g.dur=l;if(!still&&g.rev)g.in=cut}});chime('cut');return true}
function nudge(by,row){const g=layer(sel);if(!g)return false;commit(()=>{if(row){const to=clamp(g.row+row,0,ROWS[g.lane]-1),q=P.layers.find(q=>q!==g&&q.lane===g.lane&&q.row===to&&q.at<g.at+g.dur&&g.at<q.at+q.dur);if(q&&!P.layers.some(p=>p!==g&&p!==q&&p.lane===g.lane&&p.row===g.row&&p.at<q.at+q.dur&&q.at<p.at+p.dur))q.row=g.row;g.row=to;tidy()}else{const at=slide(g,g.at+by/FPS,g.row,lateBy(g)>.01);if(at!=null)g.at=at}});const t=tiles.get(sel);if(t)t.d.focus({preventScroll:true});return true}
function splitHere(){if(onLayer('split'))return;const h=cutHere('split');if(!h)return;commit(()=>{P.segs.splice(h.i,1,h.a,h.b);sel=h.b.id});chime('cut')}
function trimHere(start){if(onLayer(start?'start':'end'))return;const h=cutHere('trim');if(!h)return;const keep=start?h.b:h.a,fx=CURVE[h.g.fx]?'none':h.g.fx;commit(()=>{P.segs[h.i]={...keep,id:h.g.id,fade:h.g.fade,trans:h.g.trans,fx};sel=h.g.id;now=start?h.s:h.s+keep.dur-.02});chime('cut');placeHead(true)}
// holds the picture at the playhead for a while; the clip carries on after it
function freezeHere(){
  closeSheet();  const h=segAt(now);if(!h)return;const g=h.g;if(g.hold){toast('This is already a still picture. Drag its edge to change how long it lasts.');return}
  const still={...g,...vals(posed(g,h.local)),move:'none',keys:[],rev:false,id:uid(),in:clamp(srcTime(g,h.local)+(g.rev?hair(g):0),0,Math.max(0,media.get(g.mid).dur-.05)),dur:1.5,speed:1,hold:true,fx:'none',trans:'none',fade:false,vol:0};
  const first=h.local<.1,last=g.dur-h.local<.1,cut=first||last?null:cutHere('freeze');
  commit(()=>{if(cut)P.segs.splice(h.i,1,cut.a,still,cut.b);else if(first){still.trans=g.trans;g.trans='none';P.segs.splice(h.i,0,still)}else P.segs.splice(h.i+1,0,still);sel=still.id;now=starts()[P.segs.indexOf(still)]});chime('drop');placeHead(true)}
function markHere(){if(!P.segs.length&&!song)return;const i=P.marks.findIndex(t=>Math.abs(t-now)<.05);commit(()=>{P.marks=i<0?[...P.marks,now].sort((a,b)=>a-b):P.marks.filter((_,j)=>j!==i)});chime(i<0?'on':'off')}
function hop(by){const all=[0,...starts(),total(),...P.marks.filter(t=>t<=total()),...points()].sort((a,b)=>a-b),t=by<0?all.findLast(t=>t<now-.02):all.find(t=>t>now+.02);if(t!=null)jump(t)}
const points=()=>{const g=layer(sel)||P.segs.find(g=>g.id===sel);if(!g||g.move!=='own')return[];const s=g.lane?g.at:starts()[P.segs.indexOf(g)];return g.keys.filter(k=>k.t>=0&&k.t<=g.dur).map(k=>s+Math.min(k.t,g.dur-.01))}; // the selected thing's points
function moveSel(by){if(nudge(by))return;const i=P.segs.findIndex(g=>g.id===sel),to=i+by;if(i<0||to<0||to>=P.segs.length)return;commit(()=>{const[g]=P.segs.splice(i,1);P.segs.splice(to,0,g);now=starts()[to]});placeHead(true);const t=tiles.get(sel);if(t)t.d.focus({preventScroll:true})}
function removeSel(){if(many.size>1){const i=P.segs.findIndex(g=>many.has(g.id));commit(()=>{P.segs=P.segs.filter(g=>!many.has(g.id));many.clear();sel=(P.segs[i]||P.segs[i-1]||{}).id||null;now=clamp(now,0,total())});chime('gone');return}
  if(onLayer('del'))return;const i=P.segs.findIndex(g=>g.id===sel);if(i<0)return;commit(()=>{P.segs.splice(i,1);sel=(P.segs[i]||P.segs[i-1]||{}).id||null;now=clamp(now,0,total())});chime('gone')}
function removeClip(m){
  if(m.state!=='ready'){media.delete(m.id);URL.revokeObjectURL(m.url);renderBin();return}
  const n=[...P.segs,...P.layers].filter(g=>g.mid===m.id).length;
  commit(()=>{P.hidden.push(m.id);drops(P,id=>id!==m.id);tidy()});chime('gone');
  toast(n?`Removed ${m.name} and the ${n===1?'piece':n+' pieces'} using it. Undo brings everything back.`:`Removed ${m.name}. Undo brings it back.`)}
function removeSong(){const n=song.name;commit(()=>{song=null;P.songId=null;P.songStart=0});chime('gone');toast(`Removed ${n}. Undo brings it back.`)}
// where the liveliest stretch of a clip starts that no other piece shows
function bestFrom(m,need,but){const s=scored().find(x=>x.m===m).s,n=Math.max(1,Math.ceil(need/m.gap)),used=P.segs.filter(q=>q!==but&&q.mid===m.id).map(span);let best=null;
  for(let k=0;k<s.length;k++){const t=Math.max(0,Math.min(s[k].t,m.dur-need));let v=0,c=0,cut=0,over=0;for(let j=k;j<k+n&&j<s.length;j++){v+=s[j].q+.5*s[j].motion;if(j>k&&s[j].cut)cut=1;c++}
    for(const[a,b]of used)over+=Math.max(0,Math.min(b,t+need)-Math.max(a,t));v=v/c-1.6*Math.min(1,over/need)-.9*cut;if(!best||v>best.v)best={v,t}}return best?best.t:0}
// another clip in the same place for the same time, starting at its best moment that isn't used yet
function swapSeg(g,m){
  const crew=crewOf(m.id);if(crew&&crewFor(g)===crew&&!g.hold){const to=onCam(g,crew,m.id);if(to.in>-.05&&to.in+g.dur*g.speed<=m.dur+.02){commit(()=>Object.assign(g,to,{in:clamp(to.in,0,Math.max(0,m.dur-g.dur*g.speed))}));return}} // another camera of the same moment stays in step
  if(m.kind){commit(()=>{Object.assign(g,{mid:m.id,in:0,speed:1,hold:true,rev:false,steady:0,vol:0,ear:'',earBy:0,...(CURVE[g.fx]?{fx:'none'}:{}),...(g.move==='none'?{move:'in'}:{})});aimAt(g,m)});return}
  const was=media.get(g.mid);if(was&&was.kind){commit(()=>{const d=Math.min(g.dur,m.dur);Object.assign(g,{hold:false,move:'none',keys:[],vol:song?0:1,dur:d,mid:m.id,in:0});const best=bestFrom(m,d,g);g.in=best;aimAt(g,m)});return}
  const speed=g.hold?g.speed:Math.min(g.speed,m.dur/g.dur),need=g.hold?.1:g.dur*speed,s=scored().find(x=>x.m===m).s,n=Math.max(1,Math.ceil(need/m.gap)),used=P.segs.filter(q=>q!==g&&q.mid===m.id).map(span);let best=null;
  for(let k=0;k<s.length;k++){const t=Math.min(s[k].t,m.dur-need);let v=0,c=0,cut=0,over=0;for(let j=k;j<k+n&&j<s.length;j++){v+=s[j].q+.5*s[j].motion;if(j>k&&s[j].cut)cut=1;c++}
    for(const[a,b]of used)over+=Math.max(0,Math.min(b,t+need)-Math.max(a,t));v=v/c-1.6*Math.min(1,over/need)-.9*cut;if(!best||v>best.v)best={v,t}}
  const slow=speed<g.speed-1e-6,at=Math.max(0,best.t),keep=g.ear&&!slow&&!g.rev;commit(()=>Object.assign(g,{mid:m.id,in:at,speed,...(keep?{earBy:g.in+g.earBy-at}:{ear:'',earBy:0})})); // over a shared sound the new picture just covers it
  if(slow)toast(`${m.name} is shorter than this piece, so it plays slower to fill it.`)}
function dupSel(){if(many.size>1){const C=chosen(),i=P.segs.indexOf(C.at(-1));commit(()=>{const N=C.map(g=>({...g,id:uid()}));P.segs.splice(i+1,0,...N);many=new Set(N.map(g=>g.id));sel=N[0].id});chime('drop');return}
  if(onLayer('dup'))return;const i=P.segs.findIndex(g=>g.id===sel);if(i<0)return;commit(()=>{const c={...P.segs[i],id:uid()};P.segs.splice(i+1,0,c);sel=c.id});chime('drop')}
let copied=null;
function copySel(){const g=layer(sel)||P.segs.find(g=>g.id===sel);if(!g)return false;copied=JSON.stringify(g);return true}
function pasteHere(){
  if(!copied)return;const g={...JSON.parse(copied),id:uid()};if(g.lane!=='t'&&!assets().some(m=>m.id===g.mid)){toast('What you copied uses a clip that is no longer in this project.');return}
  if(g.lane){if(!P.segs.length)return;Object.assign(g,alone(g));g.at=g.dur>total()?now:Math.min(now,total()-g.dur);if(!place(g)){toast(`All ${ROWS[g.lane]} tracks are taken here. Move the playhead, or make room first.`);return}commit(()=>{P.layers.push(g);sel=g.id});chime('drop');warnLate(g);return}
  const i=P.segs.findIndex(q=>q.id===sel),h=i<0&&segAt(now);commit(()=>{P.segs.splice(i<0?h?h.i+1:0:i+1,0,g);sel=g.id;now=starts()[P.segs.indexOf(g)]});chime('drop');placeHead(true)}
const jump=t=>{stop();now=clamp(t,0,total());placeHead(true);paint()};
