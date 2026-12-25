'use strict';
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const uid=()=>Math.random().toString(36).slice(2,10);
const fmt=t=>{t=Math.round(Math.max(0,t)*10)/10;return Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0')};
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};
// a popover, so it also shows over an open window and in full screen
let toastT;function toast(m,ms=4500){const t=$('toast');t.textContent=m;if(t.matches(':popover-open'))t.hidePopover();t.showPopover();clearTimeout(toastT);toastT=setTimeout(()=>t.hidePopover(),ms);if(!acted)chime('no')}
const hush=()=>{const t=$('toast');if(t.matches(':popover-open'))t.hidePopover()};$('toast').onclick=hush;{const wait_=()=>{};$('toast').addEventListener('toggle',e=>{for(const k of['touchstart','touchmove'])e.newState==='open'?document.addEventListener(k,wait_,{passive:false}):document.removeEventListener(k,wait_,{passive:false})})}for(const d of document.querySelectorAll('dialog')){const open=d.showModal.bind(d);d.showModal=()=>{hush();open()}}

/* ───────── Click sounds ─────────
   Short sounds made from plain waves, with an audio output of their own, so they can never end up in the edit or the export.
   Each line of a sound: a wave (or 'air', filtered noise), from this pitch to that one, when it starts, how long it lasts, how loud.
   Silent while the edit plays or a voice is recorded. One action makes one sound: the last in this list that was asked for. */
const CHIMES={
  tap:[['triangle',640,400,0,.045,.09],['air',2600,2600,0,.012,.05]],
  pick:[['sine',520,440,0,.04,.07]],
  snap:[['sine',1750,1500,0,.016,.05],['air',4200,4200,0,.006,.03]],
  on:[['triangle',560,560,0,.05,.07],['sine',840,840,.045,.09,.06]],
  off:[['triangle',700,700,0,.05,.07],['sine',466,466,.045,.09,.06]],
  open:[['sine',392,560,0,.13,.05],['air',1200,2400,0,.1,.012]],
  shut:[['sine',540,370,0,.11,.05],['air',2200,1100,0,.08,.012]],
  drop:[['sine',230,125,0,.1,.17],['air',900,700,0,.02,.05]],
  back:[['sine',560,400,0,.09,.07]],
  fwd:[['sine',400,560,0,.09,.07]],
  gone:[['sine',400,165,0,.16,.09],['air',1500,600,0,.07,.02]],
  cut:[['air',5200,4600,0,.012,.1],['air',3600,3000,.04,.018,.11],['sine',300,210,.04,.05,.08]],
  no:[['triangle',208,196,0,.07,.12],['triangle',208,185,.1,.1,.12]],
  made:[0,1,2,3,4].map(i=>['sine',[523,587,659,784,1047][i],[523,587,659,784,1047][i],i*.045,.12+i*.05,.045]),
  done:[0,1,2,3].map(i=>['sine',[523,659,784,1047][i],[523,659,784,1047][i],i*.09,.6,.06])};
let quiet_=false,bell=null,wish=null,rung=0,restT=0,acted=false;try{quiet_=localStorage.getItem('chop.chimes')==='off'}catch(e){}
function voice(c,out,[wave,f0,f1,at,len,loud],t){
  const g=c.createGain(),end=t+at+len;let n;g.gain.setValueAtTime(0,t+at);g.gain.linearRampToValueAtTime(loud,t+at+Math.min(.004,len/3));g.gain.exponentialRampToValueAtTime(1e-4,end);g.connect(out);
  if(wave==='air'){n=c.createBufferSource();n.buffer=voice.air||(voice.air=(()=>{const b=new AudioBuffer({length:4800,sampleRate:48000}),d=b.getChannelData(0);for(let i=0;i<4800;i++)d[i]=Math.random()*2-1;return b})());n.loop=true;const f=c.createBiquadFilter();f.type='bandpass';f.Q.value=.9;f.frequency.setValueAtTime(f0,t+at);f.frequency.linearRampToValueAtTime(f1,end);n.connect(f).connect(g)}
  else{n=c.createOscillator();n.type=wave;n.frequency.setValueAtTime(f0,t+at);n.frequency.exponentialRampToValueAtTime(f1,end);n.connect(g)}
  n.start(t+at);n.stop(end+.005)}
const mute=()=>quiet_||playing||!!mic;
function warm(){ // on the way down, so the sound is on time when the button comes up; the output rests again after a while
  if(quiet_)return;if(!bell)try{bell=new AudioContext({latencyHint:'interactive'})}catch(e){return}if(bell.state!=='running')bell.resume().catch(()=>{});clearTimeout(restT);restT=setTimeout(()=>bell.suspend().catch(()=>{}),6000)}
function chime(name){if(mute())return;const all=Object.keys(CHIMES);if(!wish)setTimeout(ring,8);if(!wish||all.indexOf(name)>all.indexOf(wish))wish=name}
function ring(){const name=wish,t=performance.now();wish=null;if(!name||mute()||!navigator.userActivation.hasBeenActive||t-rung<35&&name!=='done')return;rung=t;warm();if(bell)for(const v of CHIMES[name])voice(bell,bell.destination,v,bell.currentTime+.003)}
addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')warm()},true);addEventListener('pointerup',e=>{if(e.pointerType==='touch')warm()},true); // starting the sound takes a moment, and a finger that has just come down can't wait
addEventListener('keydown',e=>{if(!/^(TEXTAREA|INPUT)$/.test(e.target.tagName)||/range|checkbox/.test(e.target.type))warm()},true);

/* work that follows the mouse waits for the next frame, and only the latest request of each kind runs */
const queue=new Map();let frameId=0;
function flush(){cancelAnimationFrame(frameId);frameId=0;const q=[...queue.values()];queue.clear();for(const f of q)f()}
function soon(kind,fn){queue.delete(kind);queue.set(kind,fn);if(!frameId)frameId=requestAnimationFrame(flush)}

/* ───────── Phones ─────────
   On a small screen the same page lays itself out for one hand (see the styles). The timeline then runs past a playhead that stays in the middle. */
const small=matchMedia('(max-width:767px),(max-height:500px) and (pointer:coarse)'),phone=()=>small.matches,finger=matchMedia('(pointer:coarse)').matches,HERE=finger?/iPad|Tablet/.test(navigator.userAgent)?'tablet':'phone':'computer',Tap=finger?'Tap':'Click';
const pad=()=>phone()?Math.round(tlW/2):0,zeroX=()=>lane.getBoundingClientRect().left; // where the timeline's zero is, on the page
let held=false; // while something on the timeline is dragged it must not run along
const TITLES={bin:'Clips',sound:'Sound',auto:'Auto edit',clip:'Change',caps:'Captions',more:'More'},homes=new Map();
function openSheet(k){if(!phone())return;const was=document.body.dataset.sheet;document.body.dataset.sheet=k;for(const id of['binTitle','sideTitle','moreTitle'])$(id).textContent=TITLES[k];const side=k==='auto'||k==='clip'||k==='caps';if(side)showTab(k);const a=$(k==='more'?'more':side?'side':'bin');if(was!==k)a.scrollTop=0;$('dock').inert=$('bar').inert=true;chime('open')}
function closeSheet(){if(!document.body.dataset.sheet)return;const a=document.activeElement;if(a&&a.closest('aside'))a.blur();delete document.body.dataset.sheet;$('dock').inert=$('bar').inert=false;chime('shut')}
function layOut(){ // on a phone some of the buttons live in the panel called More
  const on=phone();for(const id of['name','ratio','modes','rec','freeze','mark','showKeys','showSetup','snap']){const e=id==='snap'?$('snap').closest('label'):$(id);if(on){if(!homes.has(id)){const m=document.createComment(id);e.before(m);homes.set(id,m);$('at-'+id).append(e)}}else if(homes.has(id)){homes.get(id).replaceWith(e);homes.delete(id)}}
  if(on)$('bigToo').before($('transport'));else $('under').append($('transport'));
  if(!on){delete document.body.dataset.sheet;$('dock').inert=$('bar').inert=false}document.body.classList.remove('cinema');document.body.style.setProperty('--pad',(on?Math.round($('tl').clientWidth/2):0)+'px')}
if(window.visualViewport){const fit=()=>{const v=visualViewport,typing=innerHeight-v.height>120;document.body.style.setProperty('--vh',typing?v.height+'px':'100%');if(phone())scrollTo(0,0)};visualViewport.addEventListener('resize',fit)} // the keyboard takes its part of the screen
// follows one finger, or the mouse, until it lets go
function track(e,move,up){const id=e.pointerId,m=v=>{if(v.pointerId===id)move(v)},u=v=>{if(v.pointerId!==id)return;for(const[k,f]of[['pointermove',m],['pointerup',u],['pointercancel',u]])removeEventListener(k,f);up(v)};for(const[k,f]of[['pointermove',m],['pointerup',u],['pointercancel',u]])addEventListener(k,f)}
/* A finger on the timeline scrolls it. A tap chooses, and holding still for a moment picks the thing up; the handles of what is chosen work at once. */
let lifted=false;
function grip(e,begin,tap){
  if(e.pointerType!=='touch'||e.target.matches('.on>i'))return begin(e);const x=e.clientX,y=e.clientY;let t=setTimeout(()=>{t=0;lifted=true;try{navigator.vibrate&&navigator.vibrate(12)}catch(e){}begin(e,true)},340);
  track(e,v=>{if(t&&Math.hypot(v.clientX-x,v.clientY-y)>9){clearTimeout(t);t=0}},v=>{if(t){clearTimeout(t);if(v.type==='pointerup')tap(e)}setTimeout(()=>lifted=false)})}

/* ───────── View: panels, sizes and buttons, the way you like them ─────────
   `bin` and `side` are widths, `dock` the height of the timeline (0 means as large as it needs). Phones have their own layout and only use the theme. */
const USUAL={bin:0,side:0,dock:0,noBin:false,noSide:false,swap:false,names:true,heads:true,meter:true,cards:true,easy:true,off:[]},V={...USUAL,off:[]};
const CAN={split:'Split',dup:'Duplicate',del:'Delete',freeze:'Freeze',mark:'Marker',snap:'Snap',toStart:'Back to start',rec:'Record voice',addText:'Add text',addCaps:'Captions'};
try{const had=localStorage.getItem('chop.view'),v=JSON.parse(had||'{}');V.easy=typeof v.easy==='boolean'?v.easy:!had; /* whoever set things up before there was a choice keeps every tool */for(const k of['bin','side','dock'])if(Number.isFinite(v[k]))V[k]=clamp(v[k],0,2000);for(const k of['noBin','noSide','swap','names','heads','meter','cards'])if(typeof v[k]==='boolean')V[k]=v[k];if(Array.isArray(v.off))V.off=v.off.filter(k=>CAN[k])}catch(e){}
const dockFit=h=>Math.round(clamp(h,150,Math.max(150,innerHeight-48-160)));
const wideOf=k=>{const n=innerWidth<=1000,w=V[k]||(k==='bin'?n?208:280:n?232:312),room=innerWidth-320,o=k==='bin'?V.noSide?0:200:V.noBin?0:180;return Math.round(clamp(w,k==='bin'?180:220,Math.max(k==='bin'?180:220,Math.min(560,room-o))))};
function setView(keep){
  const b=document.body,on=!phone(),left=V.swap?'side':'bin',right=V.swap?'bin':'side',shut=k=>k==='bin'?V.noBin:V.noSide;b.classList.toggle('desk',on);for(const k of['heads','meter','cards'])b.classList.toggle(k,on&&V[k]&&(k==='cards'||!V.easy));b.classList.toggle('easy',V.easy);for(const c of $('modes').children)c.setAttribute('aria-pressed',(c.dataset.v==='easy')===V.easy);$('asCards').textContent=$('asCards').title=V.cards?'Show as a list':'Show as pictures';b.classList.toggle('swap',on&&V.swap);b.classList.toggle('bare',on&&(!V.names||innerWidth<1380));
  $('bin').classList.toggle('off',on&&V.noBin);$('side').classList.toggle('off',on&&V.noSide);$('edgeL').classList.toggle('off',shut(left));$('edgeR').classList.toggle('off',shut(right));
  if(on){b.style.setProperty('--a',shut(left)?'0px':wideOf(left)+'px');b.style.setProperty('--b',shut(right)?'0px':wideOf(right)+'px')}
  $('edgeL').setAttribute('aria-valuenow',wideOf(left));$('edgeR').setAttribute('aria-valuenow',wideOf(right));
  for(const k in CAN)(k==='snap'?$('snap').closest('label'):$(k)).classList.toggle('off',on&&V.off.includes(k));
  $('tools').querySelector('.bar').classList.toggle('off',V.off.includes('snap')||['split','dup','del','freeze','mark'].every(k=>V.off.includes(k)));
  if(keep)try{localStorage.setItem('chop.view',JSON.stringify(V))}catch(e){}}
function setEasy(v){if(V.easy===v)return;V.easy=v;setView(true);tiles.dock=0;tlW=tl.clientWidth;if(v&&many.size)many.clear();refresh();if($('setup').matches(':popover-open'))drawSetup()}
const pro=(...kids)=>V.easy?[]:kids; // only with every tool on screen
function drawSetup(){ // the ticks and what is pressed
  const tick=(name,on,set)=>{const c=el('input',{type:'checkbox',checked:on});c.onchange=()=>{set(c.checked);setView(true);tiles.dock=0;renderTimeline();drawShapes()};return el('label',{},c,el('span',{textContent:name}))};
  $('setPanels').replaceChildren(tick('Clips panel',!V.noBin,v=>V.noBin=!v),tick('Edit panel',!V.noSide,v=>V.noSide=!v),tick('Swap sides',V.swap,v=>V.swap=v),tick('Names on buttons',V.names,v=>V.names=v),...pro(tick('Track names',V.heads,v=>V.heads=v),tick('Sound meter',V.meter,v=>V.meter=v)));
  $('setButtons').replaceChildren(...Object.entries(CAN).filter(([k])=>!V.easy||!/^(freeze|mark|snap)$/.test(k)).map(([k,n])=>tick(n,!V.off.includes(k),v=>V.off=v?V.off.filter(x=>x!==k):[...V.off,k])));
  let t='';try{t=localStorage.getItem('chop.theme')||''}catch(e){}for(const b of $('themes').children)b.setAttribute('aria-pressed',b.dataset.v===t);drawShapes()}
const SHAPES={usual:()=>({bin:0,side:0,dock:0}),picture:()=>({bin:200,side:240,dock:176}),time:()=>({bin:220,side:260,dock:Math.round(innerHeight*.5)})};
function drawShapes(){for(const b of $('shapes').children){const s=SHAPES[b.dataset.v]();b.setAttribute('aria-pressed',!V.noBin&&!V.noSide&&Object.keys(s).every(k=>s[k]===V[k]))}}
function resized(){setView(true);tiles.dock=0;renderTimeline()}
