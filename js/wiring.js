'use strict';
/* ───────── Wiring ───────── */
$('addClips').onclick=()=>$('clipFile').click();$('addSong').onclick=()=>$('songFile').click();
$('emptyBtn').onclick=()=>{const n=$('emptyBtn').dataset.next;n==='auto'?openSheet('auto'):n==='make'?makeNow():$('clipFile').click()};
for(const[f,how]of[['clipFile'],['songFile','song'],['soundFile','sound']])$(f).onchange=e=>{addFiles(e.target.files,how);e.target.value=''};
for(const id of['lookFile','transFile'])$(id).onchange=e=>{const g=P.segs.find(g=>g.id===sel);addExtras([...e.target.files],g);e.target.value=''};
$('emptySong').onclick=()=>$('songFile').click();$('addSound').onclick=()=>$('soundFile').click();$('rec').onclick=$('micStop').onclick=record;
$('delSong').onclick=removeSong;
let naming=null; // the name before you started typing; what you type is saved as you go
$('name').oninput=()=>{const v=$('name').value.trim();if(naming===null){naming=P.name;remember();renderButtons()}P.name=v||naming;document.title=P.name+' in Scrublane';touch()};
$('name').onkeydown=e=>{if(e.key==='Escape'&&naming!==null)P.name=naming;if(e.key==='Enter'||e.key==='Escape')$('name').blur()};
$('name').onblur=()=>{if(naming!==null){naming=null;settle();touch();renderButtons()}$('name').value=P.name;document.title=P.name+' in Scrublane'};
$('name').onmousedown=e=>{const n=$('name');if(P.name==='Untitled project'&&document.activeElement!==n&&!e.button){e.preventDefault();n.focus();n.select()}}; // so a first name replaces it
$('find').oninput=()=>renderBin();
// after picking from a list with the mouse, the keys go back to the timeline
let byMouse=false;addEventListener('pointerdown',()=>byMouse=true,true);addEventListener('keydown',()=>byMouse=false,true);
addEventListener('change',e=>{const t=e.target;if(t.tagName==='SELECT')chime('tap');if(t.type==='checkbox')chime(t.checked?'on':'off');if(byMouse&&(t.tagName==='SELECT'||t.id==='zoom'))t.blur()});
/* a frame around the selected thing on top, with corners to resize it */
let covers=false;try{covers=!!localStorage.getItem('chop.covers')}catch(e){}
function outline(){
  {const e=$('cover'),s=screen_,on=covers&&P.ratio==='9:16'&&P.segs.length>0&&!document.body.classList.contains('cinema');e.hidden=!on;if(on){const k=[s.offsetLeft,s.offsetTop,s.offsetWidth,s.offsetHeight].join();if(outline.cover!==k){outline.cover=k;e.style.cssText=`left:${s.offsetLeft}px;top:${s.offsetTop}px;width:${s.offsetWidth}px;height:${s.offsetHeight}px`}}}
  const o=$('outline'),g=layer(sel),on=g&&g.lane!=='a'&&g.fit!=='fill'&&!shutOf(g)&&now>=g.at-1e-6&&now<g.at+g.dur&&!mic&&P.segs.length;put(outline,'on',!!on,v=>o.hidden=!v);if(!on)return;
  const W=screen_.width,H=screen_.height,q=posed(g,now-g.at),b=boxOf(q,media.get(g.mid),W,H),key=[b.x,b.y,b.w,b.h,q.rot,screen_.offsetLeft,screen_.offsetTop,screen_.offsetWidth].join();if(outline.key===key)return;outline.key=key;
  const k=screen_.offsetWidth/W;o.style.cssText=`left:${screen_.offsetLeft+b.x*k}px;top:${screen_.offsetTop+b.y*k}px;width:${b.w*k}px;height:${b.h*k}px;transform:rotate(${q.rot}deg)`}
function follow_(e,apply,done){ // runs `apply` once a frame while the pointer is down
  let last=null;const go=()=>{const v=last;last=null;if(v)apply(v)},move=v=>{last=v;soon('frame',go)},up=v=>{queue.delete('frame');go();done(v)};
  track(e,move,up)}
$('outline').addEventListener('pointerdown',e=>{const g=layer(sel);if(!e.target.dataset.x||!g||e.button)return;e.preventDefault();e.stopPropagation();stop();
  const q=posed(g,localOf(g)),r=screen_.getBoundingClientRect(),cx=r.left+r.width/2*(1+q.x/100),cy=r.top+r.height/2*(1+q.y/100),d0=Math.max(8,Math.hypot(e.clientX-cx,e.clientY-cy)),size=shown(g).size;let moved=false;
  follow_(e,v=>{if(!P.layers.includes(g))return;if(!moved){moved=true;remember()}const s=size*Math.hypot(v.clientX-cx,v.clientY-cy)/d0;setPose(g,{size:g.lane==='t'?clamp(s,.3,3):clamp(s,.1,2)});showPose();paint()},()=>{if(moved){settle();refresh()}})});
function guides(x,y){const s=screen_;$('midX').hidden=!x;$('midY').hidden=!y;if(x)$('midX').style.cssText=`left:${s.offsetLeft+s.offsetWidth/2}px;top:${s.offsetTop}px;height:${s.offsetHeight}px`;if(y)$('midY').style.cssText=`top:${s.offsetTop+s.offsetHeight/2}px;left:${s.offsetLeft}px;width:${s.offsetWidth}px`} // the middle of the picture
function dragTop(e,g){ // in the preview; it catches on the middle and near the edges
  const was=sel===g.id,play_=playing;stop();select(g.id);const m=media.get(g.mid),W=screen_.width,H=screen_.height,k=W/screen_.getBoundingClientRect().width,o={x:shown(g).x,y:shown(g).y};let moved=false;
  const b=boxOf(shown(g),m,W,H),ex=100*(1-(b.w+W*.08)/W),ey=100*(1-(b.h+W*.08)/H),stick=(v,lim,span)=>{for(const t of[0,lim,-lim])if(Math.abs(v-t)*span/200<7*k)return t;return v};let held='';
  follow_(e,v=>{if(!P.layers.includes(g))return;const dx=(v.clientX-e.clientX)*k,dy=(v.clientY-e.clientY)*k;if(!moved){if(Math.hypot(dx,dy)<4*k)return;moved=true;remember()}
    const rx=o.x+dx/W*200,ry=o.y+dy/H*200,sx=stick(rx,ex,W),sy=stick(ry,ey,H),k_=[sx===rx?'':sx,sy===ry?'':sy].join('|');if(k_!==held){held=k_;if(k_!=='|')chime('snap')}guides(sx===0,sy===0);
    setPose(g,{x:Math.round(clamp(sx,-100,100)*10)/10,y:Math.round(clamp(sy,-100,100)*10)/10});showPose();paint()},v=>{guides();if(moved){chime('drop');settle();refresh()}else if(was&&!play_&&v.type==='pointerup')play()})}
/* drag the picture to choose what is in the frame; a plain click plays or pauses */
screen_.addEventListener('pointerdown',e=>{
  const h=segAt(now);if(!h||e.button)return;e.preventDefault();
  {const r=screen_.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*screen_.width,y=(e.clientY-r.top)/r.height*screen_.height,hit=[...layersAt(now),...titlesAt(now)].reverse().find(g=>{const q=posed(g,now-g.at),b=boxOf(q,media.get(g.mid),screen_.width,screen_.height),dx=x-b.x-b.w/2,dy=y-b.y-b.h/2,s=Math.sin(rad(q.rot)),k=Math.cos(rad(q.rot));return Math.abs(dx*k+dy*s)<=b.w/2&&Math.abs(dy*k-dx*s)<=b.h/2});if(hit&&hit.fit!=='fill'){dragTop(e,hit);return}}
  const was=playing;stop();
  const g=h.g,m=media.get(g.mid),W=screen_.width,H=screen_.height,k=W/screen_.getBoundingClientRect().width,z=shown(g),[w,q]=spread(z,...sides(g,m.w,m.h),W,H),[nw,nh]=lean(z,W,H),fill=z.rot&&!g.fit?Math.max(1,nw/w,nh/q):1,ox=Math.max(0,w*fill-nw)/2,oy=Math.max(0,q*fill-nh)/2,o={x:z.x,y:z.y};let moved=false,last=null;
  const apply=()=>{const v=last;last=null;if(!v||!P.segs.includes(g))return;const dx=v.clientX-e.clientX,dy=v.clientY-e.clientY;
    if(!moved){if(Math.hypot(dx,dy)<4)return;moved=true;if(ox<1&&oy<1){toast(g.fit?'The whole picture is already in the frame.':'Zoom in first, then drag to choose what shows.');return}remember();select(g.id)}
    setPose(g,{...(ox>=1?{x:Math.round(clamp(o.x+dx*k/ox*100,-100,100))}:{}),...(oy>=1?{y:Math.round(clamp(o.y+dy*k/oy*100,-100,100))}:{})});showPose();paint()};
  const move=v=>{last=v;soon('frame',apply)},up=v=>{queue.delete('frame');apply();
    if(!moved){if(!was&&v.type==='pointerup')play();return}if(ox>=1||oy>=1){settle();refresh()}};
  track(e,move,up)});
/* two fingers on the picture: what is chosen, or else the clip, gets bigger, smaller or turned */
{const down=new Map();let two=null;const spot=()=>{const[a,b]=[...down.values()];return{d:Math.max(20,Math.hypot(a.x-b.x,a.y-b.y)),a:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI}};
$('view').addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;down.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(down.size===2){e.preventDefault();e.stopPropagation();for(const id of down.keys())if(id!==e.pointerId)dispatchEvent(new PointerEvent('pointercancel',{pointerId:id,pointerType:'touch'}));const h=segAt(now),g=layer(sel)||h&&h.g;stop();
    if(g&&g.lane!=='a')two={g,...spot(),was:{...shown(g)},k:g.lane&&g.fit!=='fill'?'size':'zoom',moved:false}}},true);
const go=()=>{if(!two||down.size<2)return;const{g,was,k}=two;if(!P.segs.includes(g)&&!P.layers.includes(g)){two=null;return}const n=spot(),z=was[k]*n.d/two.d;let turn=n.a-two.a;turn=(turn+540)%360-180;
  if(!two.moved){if(Math.abs(n.d-two.d)<8&&Math.abs(turn)<4)return;two.moved=true;remember();if(sel!==g.id)select(g.id)}
  const rot=was.rot+(Math.abs(turn)<6?0:turn-6*Math.sign(turn));setPose(g,{[k]:k==='zoom'?clamp(z,1,3.75):g.lane==='t'?clamp(z,.3,3):clamp(z,.1,2),...(g.lane?{rot:Math.round((rot+540)%360-180)}:{})});showPose();paint()};
addEventListener('pointermove',e=>{const p=down.get(e.pointerId);if(!p)return;p.x=e.clientX;p.y=e.clientY;if(two)soon('two',go)});
for(const k of['pointerup','pointercancel'])addEventListener(k,e=>{if(!e.isTrusted&&k==='pointercancel')return;if(!down.delete(e.pointerId)||!two)return;const t=two;two=null;queue.delete('two');if(t.moved){settle();refresh()}})}
/* pinch, or scroll with Ctrl or Cmd, zooms around the mouse; a plain wheel moves along the timeline */
tl.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey){e.preventDefault();const x=e.clientX-tl.getBoundingClientRect().left,t=(x+tl.scrollLeft)/pps;pps=clamp(pps*Math.exp(-e.deltaY*(e.ctrlKey&&Math.abs(e.deltaY)<50?.01:.002)),8,320);$('zoom').value=100*Math.log(pps/8)/Math.log(40);renderTimeline();tl.scrollLeft=t*pps-x}
  else if(!e.shiftKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)&&tl.scrollHeight<=tl.clientHeight+1){e.preventDefault();tl.scrollLeft+=e.deltaY*(e.deltaMode?16:1)}},{passive:false});
$('freeze').onclick=freezeHere;$('mark').onclick=markHere;
$('home').onclick=async e=>{if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();await save();location.href='projects.html'};
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(dirty)save()}else if(coverDue){lastDoc='';touch()}});
/* Chrome keeps a page you left frozen for the Back button, and that would hold on to the files of a project you then delete.
   So a saved project lets go of everything on the way out, and opens again from storage if you come back. */
let left=false;
addEventListener('pagehide',e=>{if(!e.persisted||dirty||saving||!onDisk)return;left=gone=true;P.segs=[];P.layers=[];song=null;stop();pool.clear();upper.clear();rear.clear();views.clear();for(const m of media.values())URL.revokeObjectURL(m.url);media.clear();songs.clear();for(const id of['mediaList','clipPane','songBox'])$(id).replaceChildren()});
addEventListener('pageshow',e=>{if(e.persisted&&left)location.reload()});
$('ratio').onchange=e=>commit(()=>P.ratio=e.target.value);
$('undo').onclick=()=>step(past,future);$('redo').onclick=()=>step(future,past);
$('play').onclick=()=>mic&&mic.cancel?mic.cancel():playing?stop():play();$('toStart').onclick=()=>{stop();now=0;tl.scrollLeft=0;placeHead();paint()};
$('split').onclick=splitHere;$('del').onclick=removeSel;$('dup').onclick=dupSel;$('make').onclick=makeNow;$('export').onclick=askExport;
$('tabAuto').onclick=()=>showTab('auto');$('tabClip').onclick=()=>showTab('clip');$('tabCaps').onclick=()=>showTab('caps');
$('zoom').oninput=()=>soon('zoom',()=>{const at=now*pps-tl.scrollLeft;pps=zoomToPps(+$('zoom').value);renderTimeline();tl.scrollLeft=now*pps-clamp(at,0,tlW)});
$('expGo').onclick=runExport;
$('expCancel').onclick=()=>{if(!$('expBar').hidden)cancelExp=true;else if(!expUrl)$('exp').close();else{const v=$('expVid'),u=expUrl;v.pause();$('exp').close();expUrl=expBlob=null;setTimeout(()=>{if(v.src===u){v.removeAttribute('src');v.load()}},300);setTimeout(()=>URL.revokeObjectURL(u),60000)}}; // a save that has just started may still be reading it
$('exp').addEventListener('cancel',e=>{e.preventDefault();$('expCancel').click()});
const fileName=ext=>{const name=P.name==='Untitled project'?'scrublane':P.name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g,'-').replace(/^[.\s-]+|[.\s-]+$/g,'')||'scrublane',d=new Date(),p=n=>String(n).padStart(2,'0');return`${name} ${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${ext}`};
for(const[id,how]of[['expSave','save'],['expShare','share']])$(id).onclick=async()=>{$(id).disabled=true;try{await hand(expBlob,fileName('mp4'),how)}catch(e){giveUp(e)}$(id).disabled=false};$('expPic').onclick=savePicture;$('expSrt').onclick=()=>keepFile(new Blob([srtFile()],{type:'text/plain'}),'srt');
$('askCams').onclick=askCams;$('camCancel').onclick=()=>$('cams').close();$('cams').onclose=()=>camWork=null;$('addText').onclick=addText;$('addCaps').onclick=openCaps;$('capFirst').onclick=$('capAgain').onclick=askCaptions;$('capGone').onclick=()=>{commit(()=>{P.layers=P.layers.filter(g=>!g.cap);tidy()});chime('gone');toast('The captions are gone. Undo brings them back.')};for(const x of $('capViews').children)x.onclick=()=>{capView=x.dataset.v;renderCaps()};$('capFind').oninput=renderCaps;$('capSwapGo').onclick=swapWords;$('capWith').onkeydown=e=>{if(e.key==='Enter')swapWords()};$('capCancel').onclick=()=>$('caps').close();$('capGo').onclick=makeCaptions;$('capHear').onclick=hearCaptions;$('capCheck').onclick=capCheck;for(const[k,n]of Object.entries(TONGUES))$('capLang').append(el('option',{value:k,textContent:n}));$('capLang').value=tongue();$('capLang').onchange=()=>{try{localStorage.setItem('chop.tongue',$('capLang').value)}catch(e){}capWays();canHear().then(l=>{earsOn=!!l;renderAuto()})};$('modelGet').href=modelLink(MODELS.base);$('modelSmall').href=modelLink(MODELS.tiny);$('modelAdd').onclick=()=>$('modelFile').click();$('modelFile').onchange=()=>{const f=$('modelFile').files[0];$('modelFile').value='';if(f)addVoice(f)};$('modelOff').onclick=()=>keepVoice(null).then(()=>{$('capHint').textContent='The speech model is gone. Your captions stay.'}).catch(e=>console.warn('speech model',e));$('capText').oninput=capColors;$('caps').onclose=()=>{if(listening&&!$('caps').open)listening.abort()};$('capOpen').onclick=()=>$('capFile').click();$('capFile').onchange=e=>{const f=e.target.files[0];if(f)openSubs(f);e.target.value=''};
const cinema=()=>{const on=document.body.classList.toggle('cinema');$('big').textContent=on?'Leave full screen':'Full screen'};
const fullScreen=()=>{if(phone()||!document.fullscreenEnabled){if(P.segs.length)cinema();return}if(document.fullscreenElement)document.exitFullscreen();else if(P.segs.length)$('view').requestFullscreen().catch(()=>toast("This browser won't show the preview full screen."))};$('big').onclick=$('bigToo').onclick=$('full').onclick=fullScreen;$('cutBack').onclick=()=>hop(-1);$('cutNext').onclick=()=>hop(1);$('stepBack').onclick=()=>jump(now-1/FPS);$('stepNext').onclick=()=>jump(now+1/FPS);document.addEventListener('fullscreenchange',()=>$('big').textContent=document.fullscreenElement?'Leave full screen':'Full screen');
// after a click with the mouse, the space bar goes back to playing
document.addEventListener('click',e=>{const b=e.target.closest('button,summary,input[type=checkbox],#zoom');if(!b)return;if(byMouse&&!b.closest('dialog'))b.blur();if(!/checkbox|range/.test(b.type))chime('tap')});
for(const d of document.querySelectorAll('dialog'))d.addEventListener('close',()=>chime('shut'));
$('covers').checked=covers;$('covers').onchange=()=>{covers=$('covers').checked;try{localStorage.setItem('chop.covers',covers?'1':'')}catch(e){}outline()};$('keyList').hidden=finger;
$('chimes').checked=!quiet_;$('chimes').onchange=()=>{quiet_=!$('chimes').checked;try{localStorage.setItem('chop.chimes',quiet_?'off':'on')}catch(e){}if(!quiet_)warm()};
document.addEventListener('keydown',e=>{
  if($('setup').contains(e.target)||$('exp').open||$('keys').open||$('caps').open||$('cams').open||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)&&e.target.type!=='range'&&e.target.type!=='checkbox')return;
  const k=e.key.toLowerCase(),cmd=e.metaKey||e.ctrlKey;
  if(cmd&&k==='z'){e.preventDefault();e.shiftKey?step(future,past):step(past,future)}
  else if(e.ctrlKey&&k==='y'){e.preventDefault();step(future,past)}
  else if(cmd&&!e.altKey&&!e.shiftKey&&(k==='c'||k==='x')){if(getSelection().isCollapsed&&copySel()){e.preventDefault();if(k==='x')removeSel()}}
  else if(cmd&&!e.altKey&&!e.shiftKey&&k==='v'){if(copied){e.preventDefault();if(!e.repeat)pasteHere()}}
  else if(cmd&&!e.altKey&&!e.shiftKey&&k==='a'){e.preventDefault();pickAll()}
  else if(cmd||e.repeat&&/^([jklsdqwfmrtp?]|backspace|delete)$/.test(k))return; // holding a key down must not eat clip after clip
  else if(e.altKey&&(k==='arrowleft'||k==='arrowright')&&e.target.type!=='range'){e.preventDefault();moveSel(k==='arrowleft'?-1:1)}
  else if(e.altKey&&(k==='arrowup'||k==='arrowdown')&&layer(sel)&&e.target.type!=='range'){e.preventDefault();const g=layer(sel);nudge(0,(k==='arrowup')===(g.lane!=='a')?1:-1)}
  else if(e.altKey)return;
  else if(k==='escape'&&mic&&mic.cancel)mic.cancel();
  else if(k===' '&&!/^(BUTTON|SUMMARY|A)$/.test(e.target.tagName)&&e.target.type!=='checkbox'){e.preventDefault();mic&&mic.cancel?mic.cancel():playing||race?stop():play()}
  else if(k==='j')shuttle(race<0?Math.max(-8,race*2):-1);else if(k==='k'){mic&&mic.cancel?0:stop()}else if(k==='l')shuttle(race>0?Math.min(8,race*2):playing?2:1);
  else if(/^[1-9]$/.test(k)&&crewAt(segAt(now))){const q=crewAt(segAt(now)).list[k-1];if(q)toCam(q.mid)}
  else if(k==='s')P.segs.length&&splitHere();else if(k==='d')dupSel();else if(k==='q'||k==='w')P.segs.length&&trimHere(k==='q');else if(k==='f')freezeHere();else if(k==='m')markHere();else if(k==='r')record();else if(k==='t'){if(P.segs.length){e.preventDefault();addText()}}else if(k==='p')fullScreen();else if(k==='?')showKeys();
  else if((k==='arrowup'||k==='arrowdown')&&e.target.type!=='range'){e.preventDefault();hop(k==='arrowup'?-1:1)}
  else if((k==='home'||k==='end')&&e.target.type!=='range'){e.preventDefault();jump(k==='home'?0:total())}
  else if(k==='backspace'||k==='delete'){e.preventDefault();removeSel()}
  else if((k==='arrowleft'||k==='arrowright')&&e.target.type!=='range'){e.preventDefault();jump(now+(k==='arrowleft'?-1:1)*(e.shiftKey?1:1/FPS))}
});
const KEYS=[['Space','Play or pause'],['J, K, L','Back, stop, forward. Again for faster'],['Shift and click','Choose several clips'],[(/Mac/.test(navigator.platform)?'⌘':'Ctrl')+' A','Choose all clips'],['Drag a clip up or down','Put it on top of the others, or back between them'],['Alt and drag','Move the footage inside a clip, or drag its edge to move the cut'],['← →','One frame back or forward'],['Shift ← →','One second back or forward'],['↑ ↓','Previous or next cut, marker or point'],['Home, End','Start or end'],['S','Split at the playhead'],['Q, W','Cut away everything before or after the playhead'],['D','Duplicate the selected clip'],['F','Freeze the picture at the playhead'],['T','Add text'],['1 to 9','Cut to that camera'],[/Mac/.test(navigator.userAgent)?'⌘ C, ⌘ X, ⌘ V':'Ctrl C, Ctrl X, Ctrl V','Copy, cut and paste'],['M','Add or remove a marker'],['R','Record your voice, or stop'],['P','Preview full screen'],['Delete','Delete the selected clip'],['Alt ← →','Move the selected clip'],['Alt ↑ ↓','Move something on another track up or down'],[/Mac/.test(navigator.userAgent)?'⌘ Z, ⇧ ⌘ Z':'Ctrl Z, Ctrl Y','Undo or redo']];
function showKeys(){if(!$('keyList').firstChild)$('keyList').append(...KEYS.flatMap(([k,t])=>[el('dt',{textContent:k}),el('dd',{textContent:t})]));$('keys').showModal();chime('open')}
for(const b of document.querySelectorAll('[data-sheet]'))b.onclick=()=>openSheet(b.dataset.sheet);for(const b of document.querySelectorAll('[data-close]'))b.onclick=closeSheet;
$('barText').onclick=addText;$('barCaps').onclick=openCaps;$('barSplit').onclick=splitHere;$('barDup').onclick=dupSel;$('barDel').onclick=removeSel;$('barBack').onclick=()=>{select(null);chime('shut')};
$('view').addEventListener('click',e=>{if(document.body.dataset.sheet&&e.target===$('view'))closeSheet()});
small.addEventListener('change',()=>{if($('setup').matches(':popover-open'))$('setup').hidePopover();layOut();setView();tlW=tl.clientWidth;tiles.dock=0;refresh()});layOut();setView();
$('setup').addEventListener('beforetoggle',e=>{if(e.newState==='open'){drawSetup();chime('open')}else chime('shut')});
for(const b of $('themes').children)b.onclick=()=>{try{b.dataset.v?localStorage.setItem('chop.theme',b.dataset.v):localStorage.removeItem('chop.theme')}catch(e){}if(b.dataset.v)document.documentElement.dataset.theme=b.dataset.v;paintTheme();drawSetup()};
for(const b of $('shapes').children)b.onclick=()=>{Object.assign(V,SHAPES[b.dataset.v](),{noBin:false,noSide:false});resized();drawSetup()};
$('asCards').onclick=()=>{V.cards=!V.cards;setView(true)};
for(const b of $('modes').children)b.onclick=()=>setEasy(b.dataset.v==='easy');
$('setReset').onclick=()=>{Object.assign(V,USUAL,{off:[],easy:V.easy});resized();drawSetup()};
for(const[id,right]of[['edgeL',false],['edgeR',true],['edgeD',null]]){const e=$(id),key=()=>right==null?'dock':(right!==V.swap)?'side':'bin',now_=()=>right==null?$('dock').offsetHeight:wideOf(key()),to=v=>{const k=key();V[k]=k==='dock'?dockFit(v):Math.round(clamp(v,k==='bin'?180:220,560));V[k]=k==='dock'?V[k]:wideOf(k)};
  e.addEventListener('pointerdown',d=>{if(d.button)return;d.preventDefault();e.classList.add('on');const v0=now_(),x=d.clientX,y=d.clientY;let moved=false;track(d,m=>{const by=right==null?y-m.clientY:right?x-m.clientX:m.clientX-x;if(!moved&&Math.abs(by)<3)return;moved=true;soon('edge',()=>{to(v0+by);setView();tiles.dock=0;renderTimeline()})},()=>{e.classList.remove('on');if(moved)soon('edge-end',resized)})});
  e.addEventListener('dblclick',()=>{V[key()]=0;resized()});
  e.addEventListener('keydown',k=>{const by=right==null?{ArrowUp:16,ArrowDown:-16}:right?{ArrowLeft:16,ArrowRight:-16}:{ArrowLeft:-16,ArrowRight:16};if(k.key==='Enter'){V[key()]=0;resized()}else if(by[k.key]){k.preventDefault();k.stopPropagation();to(now_()+by[k.key]);resized()}})}
window.phoneBack=()=>{if($('setup').matches(':popover-open')){$('setup').hidePopover();return true}const d=document.querySelector('dialog[open]');if(d){d.dispatchEvent(new Event('cancel',{cancelable:true}))&&d.close();return true}if(document.body.classList.contains('cinema')){cinema();return true}if(document.body.dataset.sheet){closeSheet();return true}if(sel){select(null);return true}$('home').click();return true};window.phoneSaid=t=>{acted=true;toast(t);acted=false};
$('showKeys').onclick=showKeys;$('keysClose').onclick=()=>$('keys').close();
let over=0;const hasFiles=e=>e.dataTransfer&&[...e.dataTransfer.types].includes('Files');
addEventListener('dragenter',e=>{if(hasFiles(e)){over++;document.body.classList.add('over')}});
addEventListener('dragleave',e=>{if(hasFiles(e)&&--over<=0){over=0;document.body.classList.remove('over')}});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();over=0;document.body.classList.remove('over');if(e.dataTransfer.files.length&&!$('exp').open)addFiles(e.dataTransfer.files)});
addEventListener('beforeunload',e=>{if((dirty||saving)&&(P.segs.length||media.size))e.preventDefault()});
new ResizeObserver(()=>{tlW=tl.clientWidth;tiles.tall=tl.offsetHeight;soon('timeline',renderTimeline)}).observe(tl);
new ResizeObserver(outline).observe(screen_);addEventListener('resize',()=>{setView();soon('timeline',renderTimeline)});
$('split').title='Split. S. Q and W cut away what is before or after the playhead';$('del').title='Delete. Delete key';$('dup').title='Duplicate. D';$('play').title='Space';$('toStart').title='Back to the start. Home';$('undo').title='Undo';$('redo').title='Redo';
renderBin();renderSong();refresh();openProject();
