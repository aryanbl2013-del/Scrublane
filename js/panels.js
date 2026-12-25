'use strict';
/* ───────── Panels ───────── */
const FX={none:'None',punch:'Punch in',shake:'Shake',flash:'Flash',ramp:'Speed ramp, fast to slow',rampup:'Speed ramp, slow to fast',drift:'Slow push',beat:'Pulse on the beat',glitch:'Glitch'};
const TRANS={none:'Straight cut',mix:'Crossfade',dip:'Dip to black',wipe:'Wipe',slide:'Slide',zoom:'Zoom through',whip:'Whip across',white:'Flash of white'};
const TEXTS={bold:'Bold outline',clean:'Clean',box:'White box',name:'Name tag'},SPOTS={low:'Bottom',mid:'Middle',top:'Top'};
const LOOKKEYS=['look','lookBy','light','contrast','color','warm','vig'];
const MOVES={none:'None',in:'Zoom in',out:'Zoom out',left:'Pan left',right:'Pan right',own:'Your own points'},ENTER={none:'None',in:'Grow slowly',out:'Shrink slowly',left:'Slide in from the left',right:'Slide in from the right',up:'Slide in from below',own:'Your own points'};
const WORDS={bold:'Outline',clean:'Soft shadow',box:'Color box',dark:'Dark box'},ANIMS={none:'None',fade:'Fade',pop:'Pop',rise:'Rise',type:'Typewriter',words:'Word by word',hot:'Highlight each word',boxed:'Box around each word',sing:'Fill in as it is said'};
const TURNS={0:'Upright',90:'Quarter turn right',180:'Upside down',270:'Quarter turn left'},BLENDS={none:'Normal',screen:'Lighten, hides black',multiply:'Darken, hides white',overlay:'Overlay'};
const LOOKS={none:'Original',punchy:'Punchy',film:'Film',faded:'Faded',golden:'Golden hour',night:'Blue night',tape:'Old tape',bw:'Black and white'};
// sharper pictures for the grid of clips, taken one at a time while nothing else is going on
const posters=new Map();let posing=false;
async function pose_(){if(posing||playing||mic||phone()||!V.cards)return;posing=true;
  try{for(let m;!playing&&!mic&&(m=shots().find(m=>m.state==='ready'&&!posters.has(m.id)));){posters.set(m.id,null);const w=320,shot=(v,a,b)=>{const c=el('canvas',{width:w,height:Math.max(8,Math.round(w*b/a))}),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(v,0,0,c.width,c.height);posters.set(m.id,c)};
    if(m.kind==='pic')shot(m.img,m.img.width||m.w,m.img.height||m.h);else{const v=makeVideo(m.url);try{await once(v,'loadeddata',6000);await seek(v,Math.min(m.dur-.05,Math.floor(m.thumbs.length/3)*m.gap));shot(v,v.videoWidth,v.videoHeight)}catch(e){console.warn(m.name,e)}finally{v.removeAttribute('src');v.load()}}
    const at=[...$('mediaList').children].find(d=>d.dataset.id===m.id),old=at&&at.querySelector('.ph canvas'),c=posters.get(m.id);if(old&&c){const copy=el('canvas',{width:c.width,height:c.height,ariaHidden:'true'});copy.getContext('2d').drawImage(c,0,0);old.replaceWith(copy)}}}finally{posing=false}}
const arrived=new Map(); // clip → how it was last shown
function renderBin(){
  const all=assets().filter(m=>m.kind!=='sound'),q=$('find').value.trim().toLowerCase(),list=q?all.filter(m=>m.name.toLowerCase().includes(q)):all;$('binHint').hidden=list.length>0;$('binHint').textContent=q?`No clip is called "${q}".`:finger?'Add videos and pictures from your '+HERE+'.':'Drop videos and pictures anywhere in this window.';$('find').hidden=all.length<6&&!q;
  $('askCams').hidden=clips().filter(m=>m.state==='ready').length<2;
  const key=list.map(m=>m.id+m.state+Math.round(m.progress*100)).join();if(renderBin.key!==key){renderBin.key=key;$('mediaList').replaceChildren(...list.map(m=>{
    const r=el('div',{className:'media',title:m.name});r.dataset.id=m.id;
    const pic=el('div',{className:'ph'}),t=posters.get(m.id)||m.thumbs[Math.floor(m.thumbs.length/3)];
    if(t){const c=el('canvas',{width:t.width,height:t.height,ariaHidden:'true'});c.getContext('2d').drawImage(t,0,0);pic.append(c)}if(m.state==='busy')pic.append(el('i',{style:`transform:scaleX(${m.progress||0})`})); // how far the scan is
    const add=el('button',{textContent:'Add',disabled:m.state!=='ready',title:'Goes after the selected clip, or at the end',onclick:()=>{commit(()=>{const g=newShot(m,m.kind?{move:GLIDES[P.segs.length%4]}:{vol:song?0:1}),i=P.segs.findIndex(s=>s.id===sel);P.segs.splice(i<0?P.segs.length:i+1,0,g);now=starts()[P.segs.indexOf(g)];if(i>=0)sel=g.id;if(P.segs.length===1)fitZoom()});chime('drop');placeHead(true)}});
    add.setAttribute('aria-label','Add '+m.name+' to the timeline');const up=el('button',{textContent:'On top',disabled:m.state!=='ready',title:'Goes over your clips, at the playhead',onclick:()=>addLayer(m)});up.setAttribute('aria-label','Put '+m.name+' on top of your clips');
    const rm=el('button',{className:'quiet',textContent:'Remove',onclick:()=>removeClip(m)});rm.setAttribute('aria-label','Remove '+m.name+' from this project');
    r.append(pic,el('div',{style:'min-width:0'},el('div',{className:'nm',textContent:m.name}),el('div',{className:'sub',textContent:m.state==='ready'&&m.kind?`Picture, ${m.w} × ${m.h}`:m.state==='ready'?fmt(m.dur)+(m.sound?', '+SOUND[m.sound]:''):m.state==='busy'?`Scanning ${Math.round(m.progress*100)}%`:'Waiting'})),el('div',{className:'do'},add,up,rm));
    const was=arrived.get(m.id);arrived.set(m.id,m.state);if(!calm.matches){if(!was)r.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:220,easing:EASE});else if(was!=='ready'&&m.state==='ready')pic.animate([{opacity:0},{opacity:1}],{duration:260})}
    return r}))}
  renderSounds();
  renderButtons();setTimeout(pose_,300);
}
function renderSounds(){
  const list=assets().filter(m=>m.kind==='sound'),key=list.map(m=>m.id).join();if(renderSounds.key===key)return;renderSounds.key=key;
  $('soundList').replaceChildren(...(list.length?list.map(m=>{const add=el('button',{textContent:'Add',title:'Goes under your clips, at the playhead',onclick:()=>addLayer(m)}),rm=el('button',{textContent:'Remove',onclick:()=>removeClip(m)});add.setAttribute('aria-label','Add '+m.name+' at the playhead');rm.setAttribute('aria-label','Remove '+m.name+' from this project');
    const r=el('div',{className:'media',title:m.name,style:'grid-template-columns:minmax(0,1fr)'},el('div',{style:'min-width:0'},el('div',{className:'nm',textContent:m.name}),el('div',{className:'sub',textContent:fmt(m.dur)})),el('div',{className:'do',style:'grid-column:1'},add,rm));r.dataset.id=m.id;return r}):[el('p',{className:'hint',textContent:'Your recordings and sound effects go here. Record voice is just above the timeline.'})]));
  if(!$('blips').firstChild)$('blips').append(fold('Sound effects',el('div',{className:'grid2'},...Object.keys(BLIPS).map(k=>el('button',{textContent:k,title:'Goes under your clips, at the playhead',onclick:()=>{if(!P.segs.length){toast('Add a clip to the timeline first. Everything else goes around it.');return}const m=blip(k);if(!addLayer(m))renderBin()}})))));
  if(!$('hearBox').firstChild){const b=el('input',{type:'checkbox',checked:hearIt});b.onchange=()=>{hearIt=b.checked;try{localStorage.setItem('chop.hear',hearIt?'1':'')}catch(e){}};$('hearBox').append(el('div',{className:'field',title:'Best with headphones, or the microphone picks it up'},el('label',{style:'justify-content:flex-start;gap:8px'},b,'Hear the edit while recording')))}}
function renderSong(){
  $('addSong').textContent=song?'Change':'Add song';$('delSong').hidden=!song;
  const own=[el('p',{className:'hint',textContent:'Written on this '+HERE+' from plain sound waves, without anyone\'s recordings. Every press gives a new one.'}),picker('Mood',Object.fromEntries(Object.entries(TUNES).map(([k,t])=>[k,t.name])),mood,null,v=>mood=v),picker('Length',{'30':'30 seconds','60':'1 minute','120':'2 minutes'},songLen,null,v=>songLen=v),(()=>{const b=button(composing?'Writing the song…':'Make a song',()=>makeSong());b.id='makeSong';b.disabled=composing;return b})()];
  if(!song){folds['Make a song']??=true;$('songBox').replaceChildren(el('p',{className:'hint',textContent:'Cuts follow its beat.'}),fold('Make a song',...own));return}
  const vol=slider('Volume',P.songVol,0,1,.05,v=>Math.round(v*100)+'%',v=>P.songVol=v),off=slider('Starts at',P.songStart,0,Math.max(.1,song.dur-1),.05,fmt,v=>P.songStart=v);
  const shift=tick_('Move the beat by half',P.offbeat,v=>{P.offbeat=v;toast(P.segs.length?'Beat moved. Make another version to cut on it.':'Beat moved.')});shift.title='For songs where the cuts land between the beats';
  const duck=tick_('Quieter while someone talks',P.duck,v=>P.duck=v),secs=v=>v?v.toFixed(1)+' s':'Off';
  const fades=fold('Fades',slider('Fade in',P.fadeIn,0,5,.1,secs,v=>P.fadeIn=v),slider('Fade out',P.fadeOut,0,5,.1,secs,v=>P.fadeOut=v));
  $('songBox').replaceChildren(el('div',{className:'nm',textContent:song.name,style:'overflow:hidden;text-overflow:ellipsis;white-space:nowrap'}),el('div',{className:'hint',textContent:`${song.beats.length>3?Math.round(song.bpm)+' BPM':'No clear beat'}, ${fmt(song.dur)}`}),vol,off,duck,...(song.beats.length>3?[shift]:[]),fades,fold('Make a song',...own));
}
function tick_(name,on,set){const b=el('input',{type:'checkbox',checked:!!on});b.onchange=()=>commit(()=>set(b.checked));return el('div',{className:'field'},el('label',{style:'justify-content:flex-start;gap:8px'},b,name))}
const folds={Text:true}; // which groups are open, kept while you move between clips
function fold(name,...kids){const d=el('details',{open:!!folds[name]},el('summary',{textContent:name}),...kids);d.ontoggle=()=>folds[name]=d.open;return d}
function slider(name,val,min,max,st,show,set,done){
  const id=uid(),out=el('output',{textContent:show(val)}),inp=el('input',{type:'range',id,min,max,step:st});inp.value=val;let live=false,last=+val;const rest=min<0?0:min<1&&max>1?1:null;
  inp.oninput=()=>{const v=+inp.value;if(v!==last&&(v===+inp.min||v===+inp.max||rest!=null&&last!==rest&&(last-rest)*(v-rest)<=0))chime('snap');last=v;if(!live){stop();remember();live=true;renderButtons()}set(+inp.value);follow();touch();out.textContent=show(+inp.value);soon('timeline',renderTimeline);soon('paint',paint)};
  inp.onchange=()=>{if(!live)return;live=false;settle();renderButtons();if(done)done()};
  const lab=el('label',{},name,out);lab.htmlFor=id;return el('div',{className:'field'},lab,inp)}
// sliders for place and size show the value at the playhead, also when it moves between two points
let live_=[];const poseSlider=(g,name,k,min,max,st,show,read=v=>v)=>{const e=slider(name,read(shown(g)[k]),min,max,st,show,v=>setPose(g,{[k]:read(v)})),inp=e.querySelector('input'),out=e.querySelector('output');live_.push(()=>{if(inp.matches(':active'))return;const v=read(shown(g)[k]);inp.value=v;out.textContent=show(v)});return e};
function sync(){if(!live_.length)return;const g=layer(sel)||P.segs.find(g=>g.id===sel);if(g&&g.move==='own'&&!$('clipPane').hidden)for(const f of live_)f()}
function moveFold(g){
  const opts=g.lane?ENTER:MOVES,kids=[picker('Move',opts,g.move,v=>{if(v==='own'){const K=g.move==='none'?[{t:localOf(g),...vals(g)}]:path(g);g.move='own';g.keys=K}else{if(g.move==='own')Object.assign(g,vals(posed(g,0)));g.move=v;g.keys=[]}})];
  if(g.move==='own'){const b=el('button',{onclick:()=>commit(()=>{const l=localOf(g),i=pointAt(g,l);if(i<0)setPose(g,{});else if(g.keys.length>1)g.keys=g.keys.filter((_,j)=>j!==i);else{Object.assign(g,vals(posed(g,l)));g.move='none';g.keys=[]}})}),name=()=>{const l=localOf(g);b.textContent=pointAt(g,l)<0?'Add a point':'Remove this point'};name();live_.push(name);
    const hop_=by=>{const a=points(),t=by<0?a.findLast(t=>t<now-.02):a.find(t=>t>now+.02);if(t!=null)jump(t)};
    kids.push(el('div',{className:'two'},el('button',{textContent:'Previous',onclick:()=>hop_(-1)}),el('button',{textContent:'Next',onclick:()=>hop_(1)})),el('div',{className:'two'},b),el('p',{className:'hint',textContent:'Move the playhead, then change the place or size. It glides from one point to the next.'}))}
  return fold('Movement',...kids)}
function tint(name,val,set){const id=uid(),i=el('input',{type:'color',id,value:val});let live=false;i.oninput=()=>{if(!live){stop();remember();live=true}set(i.value);touch();soon('paint',paint)};i.onchange=()=>{if(live){live=false;settle();renderButtons()}};const l=el('label',{},name,i);l.htmlFor=id;return el('div',{className:'field'},l)}
const allOf=()=>V.easy?[button('Show all settings',()=>setEasy(false))]:[];
const button=(text,onclick,title='')=>el('button',{className:'wideBtn',textContent:text,onclick,title});
function picker(name,opts,val,set,act){const id=uid(),s=el('select',{id});for(const k in opts)s.append(el('option',{value:k,textContent:opts[k]}));s.value=val;s.disabled=Object.keys(opts).length<2;s.onchange=()=>act?act(s.value):commit(()=>set(s.value));const lab=el('label',{textContent:name});lab.htmlFor=id;return el('div',{className:'field'},lab,s)}
function renderClip(){
  const g=P.segs.find(s=>s.id===sel),p=$('clipPane'),up=layer(sel);live_=[];
  if(up){if(up.lane==='t')renderText(up,p);else{renderClip.id=null;renderLayer(up,p)}return}
  if(many.size>1){renderMany(p);return}
  if(!g){p.replaceChildren(el('p',{className:'hint',textContent:Tap+' a clip in the timeline to change it.'}));return}
  const m=media.get(g.mid);let was={in:g.in,dur:g.dur,speed:g.speed};
  const typing=document.activeElement&&document.activeElement.id==='segText'&&renderClip.id===g.id?document.activeElement.selectionStart:-1;renderClip.id=g.id;
  const txt=el('textarea',{id:'segText',value:g.text,placeholder:'Shown while this clip plays'});let live=false;
  txt.oninput=()=>{if(!live){stop();remember();live=true;renderButtons()}g.text=txt.value;touch();soon('timeline',renderTimeline);soon('paint',paint)};txt.onblur=()=>{if(live){live=false;settle();renderButtons()}};
  const tl_=el('label',{textContent:'What it says'});tl_.htmlFor='segText';
  const pct=v=>v>0?'+'+v:''+v,side=v=>pct(Math.round(v)),set=k=>v=>g[k]=v,adj=(name,k)=>slider(name,g[k],-100,100,1,pct,set(k));
  const em=media.get(g.ear||g.mid)||m,quiet=m.sound==='none'?'This clip has no sound.':m.sound==='long'?'This clip is too long for Scrublane to load its sound.':"Scrublane can't read this clip's sound, so it plays silent.";
  p.replaceChildren(el('div',{className:'nm',textContent:m.name,style:'font-weight:500;overflow:hidden;text-overflow:ellipsis'}),el('div',{className:'hint',id:'segInfo'}),
    ...camFields(g),picker('Swap clip',Object.fromEntries(shots().filter(c=>c.state==='ready').map(c=>[c.id,c.name])),g.mid,null,v=>swapSeg(g,media.get(v))),
    picker('Effect',g.hold?Object.fromEntries(Object.entries(FX).filter(([k])=>!CURVE[k])):FX,g.fx,set('fx')),
    ...(P.segs[0]===g?[]:[picker('Starts with',withExtras(TRANS,g.trans,'glsl','wipe'),g.trans,null,v=>pickExtra(g,'trans',v)),...pro(extraField(g,'trans')),...(g.trans==='none'||V.easy?[]:[slider('Transition length',g.transLen,.1,1.5,.05,v=>v.toFixed(2)+' s',set('transLen'))])]),
    ...(g.hold?[]:[slider('Speed',g.speed,.25,3,.05,v=>+v.toFixed(2)+'×',v=>{g.speed=v;const need=was.dur*v;if(need>m.dur){g.dur=m.dur/v;g.in=0}else{g.dur=was.dur;g.in=g.rev?clamp(was.in+was.dur*was.speed-need,0,m.dur-need):Math.min(was.in,m.dur-need)}clipInfo(g)},()=>was={in:g.in,dur:g.dur,speed:g.speed}),
      ...pro(tick_('Play backwards',g.rev,set('rev')))]),...(m.kind?[]:pro(steadyField(g))),
    ...pro(tick_('Fade in and out',g.fade,set('fade')),...(P.segs.length>1?[button('Move up on top of the clips',()=>onTop(g))]:[])),
    fold('Text',el('div',{className:'field'},tl_,txt),picker('Style',TEXTS,g.tstyle,set('tstyle')),picker('Position',SPOTS,g.tpos,set('tpos')),slider('Size',g.tsize,.5,1.6,.05,v=>Math.round(v*100)+'%',set('tsize'))),
    fold('Framing',picker('Shape',{fill:'Fill the frame',fit:'Show the whole picture'},g.fit?'fit':'fill',v=>g.fit=v==='fit'),poseSlider(g,'Zoom','zoom',1,3.75,.01,v=>Math.round(v*100)+'%'),...pro(poseSlider(g,'Left or right','x',-100,100,1,side),poseSlider(g,'Up or down','y',-100,100,1,side),poseSlider(g,'Tilt','rot',-45,45,.5,deg)),picker('Turn',TURNS,g.turn,v=>g.turn=+v),tick_('Mirror',g.mirror,set('mirror')),...(g.hold||g.fit||g.turn||!m.samples.some(s=>s.fx!=null)?[]:[button('Follow the action',()=>followIt(g),'Keeps what moves inside the frame')]),el('p',{className:'hint',textContent:'You can also drag the picture in the preview.'})),...pro(moveFold(g)),
    fold('Color',picker('Look',withExtras(LOOKS,g.look,'cube'),g.look,null,v=>pickExtra(g,'look',v)),...pro(extraField(g,'look')),...(extra(g.look)?[slider('Look strength',g.lookBy,0,1,.05,v=>Math.round(v*100)+'%',set('lookBy'))]:[]),button('Fix the colors',()=>fixColors([g]),'Evens out light, contrast and color casts'),...(P.segs.length>1?[button('Fix the colors of every clip',()=>fixColors(P.segs))]:[]),...(P.segs[0]===g?[]:pro(button('Match the clip before',()=>matchColors(g),'Gives it the light and color of the clip before it'))),adj('Brightness','light'),...pro(adj('Contrast','contrast'),adj('Color strength','color')),adj('Warmth','warm'),...pro(slider('Dark corners',g.vig,0,100,1,v=>v||'Off',set('vig')),slider('Blur',g.blur,0,100,1,v=>v||'Off',set('blur'))),...(P.segs.length>1?[button('Use on all clips',()=>{commit(()=>{for(const q of P.segs)for(const k of LOOKKEYS)q[k]=g[k]});toast('Every clip has this color now. Undo takes it back.')},'Gives every clip these colors. Blur stays on this clip only')]:[])),
    ...(g.hold?[]:[fold('Sound',...(em.audio?[slider('Volume',g.vol,0,2,.05,v=>v?Math.round(v*100)+'%':'Off',set('vol')),...(CURVE[g.fx]||V.easy?[]:[button('Put sound on its own track',()=>splitSound(g),'Then the sound can start before the picture, or run on after it')]),tick_('Clean up speech',g.clean,set('clean')),el('p',{className:'hint',textContent:'Cuts low rumble and turns the background down between words.'})]:[el('p',{className:'hint field',textContent:quiet})]))]),...allOf());clipInfo(g);
  if(typing>=0){txt.focus({preventScroll:true});txt.setSelectionRange(typing,typing)} // the panel was redrawn under someone typing
}
const deg=v=>(v>0?'+':'')+Math.round(v*2)/2+'°';
function textBox(g,p,id){ // typing in it is one undo step
  const typing=document.activeElement&&document.activeElement.id==='segText'&&renderClip.id===g.id?document.activeElement.selectionStart:-1;renderClip.id=g.id;
  const txt=el('textarea',{id:'segText',value:g.text});let live=false;const was={...g};txt.oninput=()=>{if(!live){stop();remember();live=true;renderButtons();Object.assign(was,g)}g.text=txt.value;g.times=refit(was,g.text);touch();soon('timeline',renderTimeline);soon('paint',paint)};txt.onblur=()=>{if(live){live=false;settle();renderButtons()}};
  const l=el('label',{textContent:'Text'});l.htmlFor='segText';return[el('div',{className:'field',style:'margin-top:8px'},l,txt),()=>{if(typing>=0){txt.focus({preventScroll:true});txt.setSelectionRange(typing,typing)}}]}
function steadyField(g){const others=P.segs.filter(q=>q!==g&&q.steady!==g.steady&&!(media.get(q.mid)||{}).kind);return el('div',{},picker('Stabilize',{0:'Off',1:'A little',2:'Normal',3:'Strong'},g.steady,v=>g.steady=+v),el('p',{className:'hint',id:'choreInfo',role:'status',hidden:true,style:'margin-top:4px'}),
  ...(!g.lane&&g.steady&&others.length?[button('Stabilize every clip like this',()=>{commit(()=>{for(const q of P.segs)if(!(media.get(q.mid)||{}).kind)q.steady=g.steady});toast('Every clip is stabilized now. Undo takes it back.')})]:[]))}
function renderText(g,p){
  const set=k=>v=>g[k]=v,pct=v=>Math.round(v*100)+'%',side=v=>(v>0?'+':'')+Math.round(v),[box,back]=textBox(g,p),others=P.layers.filter(q=>q.lane==='t'&&q!==g&&q.cap===g.cap);
  p.replaceChildren(el('div',{textContent:g.cap?'Caption':'Text',style:'font-weight:500'}),el('div',{className:'hint',id:'segInfo'}),box,
    picker('Font',Object.fromEntries(Object.entries(FONTS).map(([k,f])=>[k,f[0]])),g.font,set('font')),picker('Style',WORDS,g.tstyle,set('tstyle')),tint('Color',g.tint,set('tint')),picker('Animation',ANIMS,g.anim,null,v=>{commit(()=>g.anim=v);renderClip()}),...(wordy(g.anim)?[tint('Highlight',hueOf(g),set('hue'))]:[]),tick_('All capitals',g.upper,set('upper')),
    poseSlider(g,'Size','size',.3,3,.05,pct),...(others.length?[button(g.cap?'Use this style on all captions':'Use this style on all text',()=>{commit(()=>{for(const q of others){for(const k of[...LOOKED,...(g.cap?PLACED:[])])q[k]=shown(g)[k];if(g.cap){q.move='none';q.keys=[]}}});toast(g.cap?'All captions look like this one now.':'All text looks like this now.')})]:[]),...(g.cap?[button('See all captions',openCaps)]:[]),
    ...pro(fold('Place',poseSlider(g,'Left or right','x',-100,100,1,side),poseSlider(g,'Up or down','y',-100,100,1,side),poseSlider(g,'Tilt','rot',-180,180,1,deg),poseSlider(g,'See-through','alpha',0,1,.05,v=>v>0?pct(v):'Off',v=>1-v),el('p',{className:'hint',textContent:'You can also drag it in the preview, or pull a corner.'})),moveFold(g)),...allOf());
  layerInfo(g);back()}
/* every caption in a list, to read and correct, and one style for all of them */
const CAPLOOKS={plain:['Clean',{font:'sans',tstyle:'clean',tint:'#ffffff',hue:'',upper:false,anim:'none'}],loud:['Highlight',{font:'sans',tstyle:'bold',tint:'#ffffff',hue:'#ffd84a',upper:false,anim:'hot'}],
  boxed:['Word box',{font:'round',tstyle:'clean',tint:'#ffffff',hue:'#ff6b5b',upper:false,anim:'boxed'}],tall:['Tall',{font:'tall',tstyle:'bold',tint:'#ffffff',hue:'#ff6b5b',upper:true,anim:'hot'}],
  sing:['Fill in',{font:'round',tstyle:'bold',tint:'#ffffff',hue:'#7fe3c4',upper:false,anim:'sing'}],dark:['Dark bar',{font:'sans',tstyle:'dark',tint:'#ffffff',hue:'',upper:false,anim:'none'}],
  light:['Light bar',{font:'sans',tstyle:'box',tint:'#ffffff',hue:'',upper:false,anim:'none'}],book:['Film',{font:'serif',tstyle:'clean',tint:'#fff3d6',hue:'',upper:false,anim:'none'}]};
let capView='words',capLive=null,capOn=null;const capRows=new Map();
function openCaps(){if(!mine_()||!phone()&&!$('side').offsetWidth){askCaptions();return}if(phone())openSheet('caps');else showTab('caps')}
function capDone(){if(!capLive)return;capLive=null;settle();renderButtons()} // typing in one caption is one undo step
function capRow(g){
  const id=g.id,at=el('button',{title:'Go there',onclick:()=>{select(id);const g=layer(id);jump(g.at+Math.min(.02,g.dur/2))}}),t=el('textarea',{rows:1,spellcheck:true}),out=el('button',{className:'out',title:'Takes the picture and sound of these words out too'}),note=el('div',{className:'doubt',hidden:true}),d=el('div',{className:'cap'},at,t,note,out);
  const some=()=>{const v=t.value,a=t.selectionStart,b=t.selectionEnd;return b>a&&v.slice(a,b).trim()&&v.slice(a,b).trim()!==v.trim()?[tokens(v.slice(0,a)+'\u0001').length-1,tokens(v.slice(0,b).trimEnd()).length]:null},name=()=>out.textContent=some()?'Cut these words out of the video':'Cut this out of the video';name();for(const k of['select','keyup','pointerup','focus'])t.addEventListener(k,()=>setTimeout(name));
  out.onclick=()=>{capDone();const g=layer(id);if(!g)return;const p=some(),W=wordsOf(g),K=p?W.slice(p[0],p[1]):W,n=K.length&&cutOut([[K[0].s,p&&p[1]<W.length?K.at(-1).e:g.at+g.dur]]);if(n){chime('gone');toast(`Cut ${n.toFixed(1)} seconds out of the video. Undo takes it back.`)}};
  t.onfocus=()=>{const g=layer(id);if(!g)return;stop();if(sel!==id)select(id);if(now<g.at||now>=g.at+g.dur)jump(g.at+Math.min(.02,g.dur/2))};
  t.oninput=()=>{const g=layer(id);if(!g)return;if(!capLive||capLive.id!==id){capDone();stop();remember();renderButtons();capLive={id,was:{...g}}}g.text=t.value;g.times=refit(capLive.was,g.text);tallRow(t);capNote(g,note);capCount();touch();soon('timeline',renderTimeline);soon('paint',paint)};
  t.onblur=capDone;
  t.onkeydown=e=>{const C=capsOf(),i=C.findIndex(g=>g.id===id),a=t.selectionStart,same=a===t.selectionEnd;if(i<0||e.isComposing)return;const go=(g,where)=>{const r=g&&capRows.get(g.id);if(!r)return;e.preventDefault();r.t.focus();r.t.setSelectionRange(where,where)};
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();capSplit(id,a)}
    else if(e.key==='Backspace'&&same&&!a&&C[i-1]){e.preventDefault();capJoin(C[i-1].id,id)}
    else if(e.key==='Delete'&&same&&a===t.value.length&&C[i+1]){e.preventDefault();capJoin(id,C[i+1].id)}
    else if(e.key==='ArrowUp'&&same&&!a)go(C[i-1],0);else if(e.key==='ArrowDown'&&same&&a===t.value.length)go(C[i+1],C[i+1]&&C[i+1].text.length)};
  return{d,at,t,note}}
// words the speech model was less sure of. Correct one or say it is right, and the mark goes
const SURE=.6,doubts=g=>{const out=[];if(g.doubt&&g.doubt.length)for(const m of g.text.matchAll(/\S+/g))if(g.doubt.includes(plain(m[0])))out.push({g,w:m[0].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'')||m[0],a:m.index+(m[0].match(/^[^\p{L}\p{N}]+(?=.*[\p{L}\p{N}])/u)||[''])[0].length});return out};
function capNote(g,note){
  const L=doubts(g),key=L.map(q=>q.w+q.a).join('|');if(note.dataset.key===key)return;note.dataset.key=key;note.hidden=!L.length;
  note.replaceChildren(...(L.length?['Not sure:',...L.map(q=>el('button',{className:'word',textContent:q.w,title:'Choose this word, then type over it',onclick:()=>toDoubt(q)})),el('button',{textContent:'Looks right',onclick:()=>{capDone();const h=layer(g.id);if(h)commit(()=>h.doubt=[]);renderCaps()}})]:[]))}
function toDoubt(q){const r=capRows.get(q.g.id);if(!r)return;capCheck.at=[q.g.id,q.a];r.t.focus();r.t.onfocus();capMark();r.t.setSelectionRange(q.a,q.a+q.w.length);r.d.scrollIntoView({block:'nearest'})}
function capCount(){const n=capsOf().reduce((a,g)=>a+doubts(g).length,0),b=$('capCheck');b.hidden=!n;b.textContent=n===1?'Check 1 word that may be wrong':`Check ${n} words that may be wrong`}
function capCheck(){ // one after another, from where you were
  capDone();if($('capFind').value){$('capFind').value='';renderCaps()}const L=capsOf().flatMap(doubts);if(!L.length)return;const[id,a]=capCheck.at||[],from=layer(id);toDoubt(from&&L.find(q=>q.g.at>from.at+1e-6||q.g===from&&q.a>a)||L[0])}
const tallRow=CSS.supports('field-sizing','content')?()=>{}:t=>{t.style.height='0';t.style.height=t.scrollHeight+'px'};
function capFocus(id,where){const r=capRows.get(id);if(r){r.t.focus();r.t.setSelectionRange(where,where)}}
function capSplit(id,c){ // the words behind the cursor become the next caption, from the moment they are said
  capDone();const g=layer(id);if(!g)return;const a=g.text.slice(0,c).trim(),b=g.text.slice(c).trim();if(!a||!b)return;if(g.dur<.11){toast('This caption is too short to split.');return}const all=a+' '+b,W=wordsOf({...g,text:all,times:refit(g,all)}),n=tokens(a).length,cut=clamp(W[n].s,g.at+Math.max(.05,g.dur*.1),g.at+g.dur-Math.max(.05,g.dur*.1)),timed=g.times.length>0,l=cut-g.at,end=g.at+g.dur;let q;
  commit(()=>{Object.assign(g,bake(g));q={...g,id:uid(),at:cut,dur:end-cut,text:b,times:timed?W.slice(n).map(w=>Math.max(0,w.s-cut)):[],keys:shifted(g.keys,l)};g.dur=l;g.text=a;g.times=timed?W.slice(0,n).map(w=>Math.min(l,w.s-g.at)):[];P.layers.push(q);sel=q.id});chime('cut');capFocus(q.id,0)}
function capJoin(one,two){
  capDone();const a=layer(one),b=layer(two);if(!a||!b)return;const x=a.text.trim(),y=b.text.trim(),W=[...wordsOf({...a,text:x}),...wordsOf({...b,text:y})],timed=a.times.length+b.times.length>0;
  commit(()=>{if(x&&y||!x){a.dur=Math.max(a.at+a.dur,b.at+b.dur)-a.at;a.times=timed?W.map(w=>w.s-a.at):[]}a.text=[x,y].filter(Boolean).join(' ');a.doubt=[...a.doubt||[],...b.doubt||[]];P.layers=P.layers.filter(g=>g!==b);sel=a.id;tidy()});capFocus(a.id,x.length)}
function capMatch(){ // what is in the search box, as whole words where it starts and ends with a letter
  const q=$('capFind').value.trim();if(!q)return null;const w=/[\p{L}\p{N}]/u,e=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+');return new RegExp((w.test(q[0])?'(?<![\\p{L}\\p{N}])':'')+e+(w.test(q.at(-1))?'(?![\\p{L}\\p{N}])':''),'giu')}
$('capTidy').onclick=()=>{capDone();const{ums,gaps}=slack(),n=cutOut([...ums,...gaps]);if(n){chime('gone');toast(`Your video is ${n.toFixed(1)} seconds shorter. Undo takes it back.`)}};
function swapWords(){const re=capMatch(),to=$('capWith').value.trim();if(!re)return;let n=0;const C=capsOf().map(g=>[g,g.text.replace(re,()=>{n++;return to}).replace(/ {2,}/g,' ').trim()]);
  if(!n){toast(`No caption has the word "${$('capFind').value.trim()}".`);return}
  commit(()=>{for(const[g,t]of C)if(t!==g.text){g.times=refit(g,t);g.text=t}P.layers=P.layers.filter(g=>!g.cap||g.text.trim());tidy()});$('capFind').value=to;renderCaps();chime('done');toast(`Changed ${n} ${n===1?'place':'places'}.`)}
function capMark(){ // the caption you are at
  if($('capPane').hidden||capView!=='words')return;const s=!playing&&layer(sel),g=s&&s.cap?s:P.layers.find(g=>g.cap&&now>=g.at-1e-6&&now<g.at+g.dur-1e-6),id=g?g.id:null;if(id===capOn)return;
  const old=capRows.get(capOn),r=capRows.get(id);if(old)old.d.classList.remove('on');capOn=id;if(!r)return;r.d.classList.add('on');if(r.d.contains(document.activeElement))return;
  const p=$('side'),a=r.d.getBoundingClientRect(),b=p.getBoundingClientRect();if(a.top<b.top+48||a.bottom>b.bottom-16)p.scrollTop+=a.top-b.top-b.height*.4}
function renderCaps(){
  if($('capPane').hidden)return;const C=capsOf();$('capNone').hidden=C.length>0;$('capHas').hidden=!C.length;$('capFirst').disabled=!P.segs.length;if(!C.length){for(const r of capRows.values())r.d.remove();capRows.clear();capOn=null;return}
  for(const b of $('capViews').children)b.setAttribute('aria-pressed',b.dataset.v===capView);$('capWords').hidden=capView!=='words';$('capStyle').hidden=capView!=='look';if(capView==='look'){renderCapStyle(C);return}
  const q=$('capFind').value.trim().toLowerCase(),box=$('capList'),live=new Set();$('capFind').hidden=C.length<4&&!q;$('capSwap').hidden=!q;let k=0;
  for(const g of C){if(q&&!g.text.toLowerCase().includes(q)&&!(capLive&&capLive.id===g.id))continue;live.add(g.id);let r=capRows.get(g.id);if(!r)capRows.set(g.id,r=capRow(g));if(box.children[k]!==r.d)box.insertBefore(r.d,box.children[k]||null);k++;
    const at=fmt(g.at);if(r.at.textContent!==at){r.at.textContent=at;r.at.setAttribute('aria-label','Go to '+at);r.t.setAttribute('aria-label','Caption at '+at)}if(r.t.value!==g.text){r.t.value=g.text;tallRow(r.t)}capNote(g,r.note)}capCount();
  for(const[id,r]of capRows)if(!live.has(id)){capRows.delete(id);r.d.remove()}
  if(!capRows.has(capOn))capOn=null;capMark();
  const{ums,gaps}=slack(),n=ums.length+gaps.length,say=(k,w)=>k?`${k} ${w}${k===1?'':'s'}`:'';$('capTidy').hidden=!n;if(n)$('capTidy').textContent='Cut out '+[say(ums.length,'um'),say(gaps.length,'pause')].filter(Boolean).join(' and ')}
function renderCapStyle(C){
  const g=C[0],all=fn=>v=>{for(const q of capsOf())fn(q,v)},set=k=>all((q,v)=>q[k]=v),still=k=>all((q,v)=>{if(q.move==='own')Object.assign(q,vals(posed(q,0)));q[k]=v;q.move='none';q.keys=[]}),again=fn=>v=>{commit(()=>fn(v));renderCaps()};
  const looks=el('div',{id:'capLooks',role:'group',ariaLabel:'Looks'},...Object.values(CAPLOOKS).map(([name,look])=>{const c=el('canvas',{width:240,height:120,ariaHidden:'true'}),on=Object.keys(look).every(k=>C.every(q=>q[k]===look[k]));
    drawTitle(c.getContext('2d'),240,120,{...LAYER,lane:'t',cap:true,...look,text:'Read this now',times:[0,1,2],size:look.font==='serif'?2.5:2.9,dur:3},1.5);const b=el('button',{onclick:()=>{commit(()=>{for(const q of capsOf())Object.assign(q,look)});renderCaps()}},c,name);b.setAttribute('aria-pressed',on);return b}));
  const spots={[lowY()]:'Bottom',0:'Middle',[-66]:'Top'},own=!(g.y in spots)||g.x||C.some(q=>q.y!==g.y||q.x!==g.x);let moved=0;
  $('capStyle').replaceChildren(looks,picker('Show at once',CAPFIT,P.capFit,null,v=>{regroup(v);renderCaps()}),
    picker('Place',{...(own?{own:'Your own'}:{}),low:'Bottom',mid:'Middle',top:'Top'},own?'own':g.y===0?'mid':g.y<0?'top':'low',v=>{if(v==='own')return;still('x')(0);still('y')(v==='low'?lowY():v==='mid'?0:-66)}),
    slider('Size',g.size,.3,2,.05,v=>Math.round(v*100)+'%',still('size')),
    slider('Timing',0,-2,2,.05,v=>v?Math.abs(v).toFixed(2)+' s '+(v<0?'earlier':'later'):'As it is',v=>{const C=capsOf(),by=clamp(v-moved,-C[0].at,Math.max(0,total()-.2-C.at(-1).at));moved+=by;for(const q of C)q.at+=by;for(const q of P.layers)if(q.lane==='t'&&!q.cap&&clash(q,q.row))place(q)},()=>refresh()),
    picker('Font',Object.fromEntries(Object.entries(FONTS).map(([k,f])=>[k,f[0]])),g.font,null,again(set('font'))),picker('Style',WORDS,g.tstyle,null,again(set('tstyle'))),picker('Animation',ANIMS,g.anim,null,again(set('anim'))),
    tint('Color',g.tint,set('tint')),...(wordy(g.anim)?[tint('Highlight',hueOf(g),set('hue'))]:[]),tick_('All capitals',g.upper,set('upper')))}
function layerInfo(g){const e=$('segInfo');if(e)e.textContent=`${g.dur.toFixed(2)} seconds, starts at ${fmt(g.at)}`;choreInfo()}
function renderLayer(g,p){
  const m=media.get(g.mid),set=k=>v=>g[k]=v,pct=v=>Math.round(v*100)+'%',side=v=>(v>0?'+':'')+Math.round(v),full=g.fit==='fill',secs=v=>v?v.toFixed(1)+' s':'Off';
  // faster means shorter, so the same part of the footage plays
  const speed=slider('Speed',g.speed,.25,3,.05,v=>+v.toFixed(2)+'×',v=>{const k=g.speed/v;g.dur*=k;g.keys=g.keys.map(q=>({...q,t:q.t*k}));g.speed=v;if(clash(g,g.row))place(g);layerInfo(g)},()=>refresh());
  p.replaceChildren(el('div',{className:'nm',textContent:m.name,style:'font-weight:500;overflow:hidden;text-overflow:ellipsis'}),el('div',{className:'hint',id:'segInfo'}),
    ...(g.lane==='v'?[picker('Shape',{box:'Smaller, on top',fill:'Fill the frame'},g.fit,v=>{g.fit=v;g.x=g.y=0}),
      ...(full?[poseSlider(g,'Zoom','zoom',1,3.75,.01,pct)]:[poseSlider(g,'Size','size',.1,2,.01,pct),picker('Corners',{none:'Square',soft:'Rounded',circle:'Circle'},g.round,set('round'))]),
      poseSlider(g,'Left or right','x',-100,100,1,side),poseSlider(g,'Up or down','y',-100,100,1,side),...(full?[]:[el('p',{className:'hint',textContent:'You can also drag it in the preview, or pull a corner.'})]),
      ...pro(poseSlider(g,'See-through','alpha',0,1,.05,v=>v>0?pct(v):'Off',v=>1-v)),...(m.kind==='pic'||g.hold?[]:[speed,...pro(tick_('Play backwards',g.rev,set('rev')),steadyField(g))]),
      ...pro(fold('Turn and mirror',poseSlider(g,'Tilt','rot',-180,180,1,deg),picker('Turn',TURNS,g.turn,v=>g.turn=+v),tick_('Mirror',g.mirror,set('mirror'))),moveFold(g),
      fold('Green screen and overlays',tick_('Remove a color',g.cut,v=>g.cut=v?cornerColor(m):''),...(g.cut?[tint('Color to remove',g.cut,set('cut')),slider('How much',g.cutBy,.05,1,.01,pct,set('cutBy'))]:[]),picker('Blend',BLENDS,g.blend,set('blend'))))]:[]),
    ...(g.lane==='v'?pro(button('Move down between the clips',()=>between(g))):[]),...(g.lane==='a'||m.audio?[slider('Volume',g.vol,0,2,.05,v=>v?pct(v):'Off',set('vol'))]:[]),...(g.lane==='a'?pro(tick_('Play backwards',g.rev,set('rev'))):[]),
    slider('Fade in and out',g.fade,0,3,.1,secs,set('fade')),
    ...(g.lane==='a'||m.audio?[tick_('Clean up speech',g.clean,set('clean')),el('p',{className:'hint',textContent:'Cuts low rumble and turns the background down between words.'})]:[]),...allOf());layerInfo(g)}
function clipInfo(g){const e=$('segInfo');if(e)e.textContent=g.hold?`${media.get(g.mid).kind?'Photo':'Still picture'}, ${g.dur.toFixed(2)} seconds`:`${g.dur.toFixed(2)} seconds, from ${fmt(srcTime(g,0))}${g.rev?' back':''}`;choreInfo()}
function showTab(t){$('autoPane').hidden=t!=='auto';$('clipPane').hidden=t!=='clip';$('capPane').hidden=t!=='caps';$('tabCaps').setAttribute('aria-pressed',t==='caps');$('tabAuto').setAttribute('aria-pressed',t==='auto');$('tabClip').setAttribute('aria-pressed',t==='clip');if(t==='clip')renderClip();if(t==='caps')renderCaps()}
let earsOn=false;setTimeout(()=>canHear().then(l=>{if(l){earsOn=true;renderAuto()}}),600);$('tune').onchange=()=>renderAuto();
function renderAuto(){
  if(!$('styles').firstChild)$('styles').append(...Object.entries(STYLES).map(([k,s])=>{const b=el('button',{className:'style',onclick:()=>{style=k;renderAuto()}},el('b',{textContent:s.name}),el('span',{textContent:s.desc}));b.dataset.k=k;return b}));
  for(const b of $('styles').children)b.setAttribute('aria-pressed',b.dataset.k===style);
  $('lenField').hidden=$('boomField').hidden=talky(style);$('len').lastElementChild.disabled=!song;if(!song&&$('len').value==='0')$('len').value='30';$('tuneField').hidden=!!song||talky(style);$('sayField').hidden=!talky(style)||!earsOn||capsOf().length>0;
  $('versField').hidden=!versions.length;
  $('vers').replaceChildren(...versions.map((v,i)=>{const b=el('button',{textContent:i+1,title:STYLES[v.style].name,onclick:()=>useVersion(i)});b.setAttribute('aria-label',`Version ${i+1}, ${STYLES[v.style].name}`);b.setAttribute('aria-pressed',i===curVer);return b}));
  renderButtons();
}
function renderButtons(){
  const ms=shots(),ready=ms.some(m=>m.state==='ready'),busy=ms.some(m=>m.state!=='ready'),has=P.segs.length>0,on=P.segs.some(g=>g.id===sel)||!!layer(sel);$('rec').disabled=!has&&!mic||waking;$('rec').firstChild.textContent=mic?'Stop':'Record';$('rec').lastChild.hidden=!!mic;$('rec').classList.toggle('on',!!mic);
  $('make').disabled=!ready||busy||composing||waking;$('make').textContent=busy?'Scanning clips…':composing?'Writing the song…':versions.some(v=>v.style===style)?'Make another version':'Make edit';
  $('bigToo').disabled=!has;$('export').disabled=$('play').disabled=$('toStart').disabled=$('split').disabled=$('freeze').disabled=$('addText').disabled=$('addCaps').disabled=!has;$('big').hidden=!has;for(const id of['cutBack','stepBack','stepNext','cutNext','full'])$(id).disabled=!has;$('mark').disabled=!has&&!song;$('del').disabled=$('dup').disabled=!on;
  // only the next step is coral: add clips, then make an edit, then export
  $('make').className=has||!ready||busy||!phone()?'solid':'main';$('export').className=has?'main':'solid';
  $('undo').disabled=!past.length;$('redo').disabled=!future.length;
  $('barMain').hidden=on;$('barClip').hidden=!on;$('barText').disabled=$('barCaps').disabled=!has;$('barAuto').className=has||!ready||busy?'':'main';document.body.classList.toggle('blank',!has);if(!on&&document.body.dataset.sheet==='clip')closeSheet();
  if(waking){$('play').disabled=$('export').disabled=true}
  $('empty').hidden=has;if(has&&$('screen').style.visibility==='hidden'&&!calm.matches)$('screen').animate([{opacity:0,transform:'scale(.985)'},{opacity:1,transform:'none'}],{duration:320,easing:EASE});$('screen').style.visibility=has?'visible':'hidden';
  $('emptyTitle').textContent=opening?'Opening your project':!ms.length?finger?'Add your clips and a song':'Drop your clips and a song here':busy?'Looking through your clips':'Ready to edit';
  $('emptyText').textContent=opening?'':!ms.length?`Everything stays on this ${HERE}.`:busy?'Scrublane is finding the good moments.':talky(style)||song?'Pick a style, then make an edit.':$('tune').checked?'Scrublane writes a song and cuts your clips to it. You can also add your own.':'Add a song so the cuts can follow its beat.';
  {const b=$('emptyBtn'),next=!ms.length?'clips':phone()?'auto':'make';b.hidden=opening||ms.length>0&&busy;b.dataset.next=next;b.disabled=composing;b.className='main';b.textContent=composing?'Writing the song…':{clips:'Add clips',auto:'Pick a style',make:'Make edit'}[next];$('emptySong').hidden=b.hidden||!ms.length||!!song||composing;$('emptySong').textContent='Add song'}
}
function sizeScreen(){const[w,h]=SIZES[P.ratio];if(screen_.width!==w/2||screen_.height!==h/2){screen_.width=w/2;screen_.height=h/2;$('view').style.setProperty('--tall',h/w)}$('ratio').value=P.ratio}
function refresh(){touch();if(document.activeElement!==$('name'))$('name').value=P.name;document.title=P.name+' in Scrublane';if(!P.segs.some(g=>g.id===sel)&&!layer(sel))sel=null;if(many.size){many=new Set(chosen().map(g=>g.id));if(many.size<2||!many.has(sel))many.clear()}now=clamp(now,0,total());sizeScreen();renderBin();glide();renderSong();renderClip();renderCaps();renderAuto();if(!sel&&!$('clipPane').hidden)showTab('auto');paint()}
