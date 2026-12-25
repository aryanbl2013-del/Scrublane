'use strict';
/* ───────── Saving ─────────
   Database "chop" (the old name, kept so saved projects still open), shared with projects.html. "projects" holds the cards {id, name, edited, dur, size, thumb};
   "edits" holds each timeline and its versions; "media" holds the clip and song files, one record each.
   Everything is written in one transaction, so a save either happens completely or not at all. */
const wrap=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
let base=null;
const db=()=>base||(base=new Promise((ok,no)=>{const r=indexedDB.open('chop',2);
  r.onupgradeneeded=()=>{const d=r.result,has=n=>d.objectStoreNames.contains(n);if(!has('projects'))d.createObjectStore('projects',{keyPath:'id'});if(!has('edits'))d.createObjectStore('edits',{keyPath:'id'});if(!has('media'))d.createObjectStore('media',{keyPath:'key'}).createIndex('pid','pid')};
  r.onblocked=()=>toast('Close your other Scrublane tabs so this one can save.',8000);
  r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();base=null};ok(r.result)};r.onerror=()=>{base=null;no(r.error)}}));
let pid=null,opened=false,opening=false,waking=false,onDisk=false,gone=false,failed=false,rev=null,coverDue=false,savedName=null,lastDoc='',saveT=0,saving=null;const stored=new Set();
const say=t=>{if($('saved').textContent!==t)$('saved').textContent=t};
function touch(){if(!opened||gone)return;clearTimeout(tendT);tendT=setTimeout(tend,400);dirty=true;clearTimeout(saveT);saveT=setTimeout(save,1000)}
const isReady=m=>m.state==='ready';
function doc(){ // clips taken out of the panel are not saved, so nothing saved may point at them
  const ids=new Set(assets().filter(isReady).map(m=>m.id)),lean=p=>drops({...p,hidden:[]},id=>ids.has(id));
  return{P:lean(P),versions:versions.map((v,i)=>({style:v.style,P:JSON.stringify(lean(i===curVer?P:JSON.parse(v.P)))})),curVer,seedN,style,len:$('len').value,order:[...ids]}}
async function pack(m){
  const r={key:pid+'/'+m.id,pid,id:m.id,name:m.name,file:m.file,dur:m.dur};if(extras.has(m.id))return{...r,kind:m.kind};
  if(songs.has(m.id))return{...r,kind:'song',finder:m.finder,beats:m.beats,phase:m.phase,bpm:m.bpm,curve:m.curve,peaks:m.peaks};
  if(m.kind)return{...r,kind:m.kind,w:m.w,h:m.h,env:m.env};
  const w=m.thumbs[0].width,h=m.thumbs[0].height,c=el('canvas',{width:w*m.thumbs.length,height:h}),x=c.getContext('2d');m.thumbs.forEach((t,i)=>x.drawImage(t,i*w,0));
  return{...r,kind:'clip',w:m.w,h:m.h,gap:m.gap,samples:m.samples,env:m.env,sound:m.sound,tw:w,sprite:await new Promise(k=>c.toBlob(k,'image/jpeg',.85))}}
let coverKey='',coverPic=null;
async function cover(){ // the picture on the project's card: the middle of the first piece
  const g=P.segs[0],m=g?media.get(g.mid):shots().find(isReady);if(!m)return null;
  const t=g?srcTime(g,g.dur/2):m.dur/3,key=m.id+'@'+t.toFixed(2);if(key===coverKey)return coverPic;
  const v=m.img||makeVideo(m.url);
  try{if(v.readyState<2)await once(v,'loadeddata');await seek(v,t);const W=640,H=400,c=el('canvas',{width:W,height:H}),k=Math.max(W/v.videoWidth,H/v.videoHeight),w=v.videoWidth*k,h=v.videoHeight*k;c.getContext('2d').drawImage(v,(W-w)/2,(H-h)/2,w,h);
    coverPic=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));coverKey=key}catch(e){console.warn(e)}finally{if(!m.img){v.removeAttribute('src');v.load()}}
  return coverPic}
async function save(){clearTimeout(saveT);if(!opened||gone)return;if(saving){await saving;return dirty?save():undefined}return saving=write().finally(()=>saving=null)}
async function write(){
  const body=doc(),text=JSON.stringify(body),keep=[...assets().filter(isReady),...(song?[song]:[]),...usedExtras(text)],ids=new Set(keep.map(m=>m.id)),add=keep.filter(m=>!stored.has(m.id)||m.reheard),drop=[...stored].filter(id=>!ids.has(id));
  const scanning=assets().some(m=>!isReady(m));
  if(!onDisk&&!keep.length&&P.name==='Untitled project'){dirty=scanning;return}
  if(text===lastDoc&&add.every(m=>m.reheard)&&!drop.length){ // new beats alone wait for the next real change, so opening a project never counts as editing it
    dirty=scanning;failed=false;if(!waking)say('Saved');return}
  say('Saving…');dirty=scanning;
  try{
    const recs=[];for(const m of add)recs.push(await pack(m));const pic=document.hidden?undefined:await Promise.race([cover(),new Promise(r=>setTimeout(r,3000))]),d=await db(); // never hold up a save for the picture
    coverDue=pic===undefined;
    const tx=d.transaction(['projects','edits','media'],'readwrite'),done=new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error||new Error('save stopped'))});done.catch(()=>{});
    const ps=tx.objectStore('projects'),old=await wrap(ps.get(pid));
    if(onDisk&&!old){tx.abort();gone=true;dirty=false;say('Deleted');toast('This project was deleted in another tab, so it is no longer being saved.',9000);return}
    if(onDisk&&old.rev!==rev){tx.abort(); // another tab saved it since: keep both
      const n=P.name.slice(0,55)+' copy';for(const m of[...past,...future]){const q=JSON.parse(m.P);if(q.name===P.name){q.name=n;m.P=JSON.stringify(q)}}
      P.name=n;pid=uid()+uid();onDisk=false;savedName=null;lastDoc='';stored.clear();$('name').value=n;document.title=n+' in Scrublane';toast(`This project was also changed in another tab. To keep both, this one is now saved as ${n}.`,10000);return write()}
    let name=body.P.name;if(old&&old.name!==savedName&&name===savedName){name=body.P.name=old.name;if(P.name===savedName)P.name=name;for(const m of[...past,...future]){const q=JSON.parse(m.P);if(q.name===savedName){q.name=name;m.P=JSON.stringify(q)}}if(document.activeElement!==$('name'))$('name').value=P.name;document.title=P.name+' in Scrublane'} // renamed on the projects page
    const next=uid();try{const ms=tx.objectStore('media');for(const id of drop)ms.delete(pid+'/'+id);for(const r of recs)ms.put(r);
      tx.objectStore('edits').put({id:pid,...body,shake:shakes()});ps.put({id:pid,name,rev:next,edited:Date.now(),dur:body.P.segs.reduce((s,g)=>s+g.dur,0),size:keep.reduce((s,m)=>s+m.file.size,0),thumb:pic===undefined?(old?old.thumb:null):pic})}catch(e){try{tx.abort()}catch(_){}throw e}
    await done;
    for(const id of drop)stored.delete(id);for(const m of add){stored.add(m.id);m.reheard=false}lastDoc=JSON.stringify(body);savedName=name;rev=next;failed=false;
    await adopt(add.filter(m=>media.has(m.id)));
    if(!onDisk){onDisk=true;history.replaceState(null,'',location.pathname+'?project='+pid);if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}
    say(waking?'Loading sound…':dirty&&!scanning?'Saving…':'Saved');
  }catch(e){
    console.warn('save',e);dirty=true;say('Not saved');
    if(!failed)toast(e&&e.name==='QuotaExceededError'?"There's no room left to save this project. Remove clips or delete old projects. You can keep editing, but export before you close this tab.":"Scrublane couldn't save this project. You can keep editing, but export before you close this tab.",12000);
    failed=true}
}
// from here on, use Scrublane's own copy of a clip, so moving or deleting the original doesn't matter
async function adopt(list){if(!list.length)return;try{const s=(await db()).transaction('media').objectStore('media'),got=await Promise.all(list.map(m=>wrap(s.get(pid+'/'+m.id))));
  list.forEach((m,i)=>{if(!got[i]||!media.has(m.id))return;const old=m.url;m.file=got[i].file;m.url=URL.createObjectURL(m.file);if(!playing&&!painting&&!$('exp').open){pool.forget(m.id);upper.forget(m.id);views.forget(m.id);setTimeout(()=>URL.revokeObjectURL(old),20000)}})}catch(e){console.warn('adopt',e)}}
async function openProject(){
  const id=new URLSearchParams(location.search).get('project');
  if(!id){pid=uid()+uid();opened=true;loadShelf();if(dirty||media.size)touch();return}
  opening=true;renderButtons();
  try{
    const tx=(await db()).transaction(['projects','edits','media']),[row,e,recs]=await Promise.all([wrap(tx.objectStore('projects').get(id)),wrap(tx.objectStore('edits').get(id)),wrap(tx.objectStore('media').index('pid').getAll(id))]);
    if(!row||!e){pid=uid()+uid();history.replaceState(null,'',location.pathname);toast("That project isn't on this "+HERE+" any more, so this is a new one.",7000);return}
    pid=id;onDisk=true;savedName=row.name;rev=row.rev;
    recs.sort((a,b)=>e.order.indexOf(a.id)-e.order.indexOf(b.id));
    for(const r of recs){stored.add(r.id);
      if(EXTRA.includes(r.kind)){const x={id:r.id,name:String(r.name),kind:r.kind,file:r.file,dur:0};extras.set(x.id,x);try{await openExtra(x)}catch(e){console.warn(x.name,e);x.bad=true;toast(`${x.name} ${e.plain?e.message:"won't open"}. ${x.kind==='cube'?'Clips show without it':'You see a crossfade instead'}.`,7000)}continue}
      if(r.kind==='song'){songs.set(r.id,{...r,buf:null,energy:energyOf(r.curve)});continue}
      if(r.kind==='pic'||r.kind==='sound'){const{key,pid:_,...q}=r,m={...q,url:URL.createObjectURL(r.file),state:'ready',thumbs:[],samples:[],audio:null,progress:1};if(r.kind==='pic')try{await openPic(m)}catch(x){console.warn(r.name,x);stored.delete(r.id);toast(`Scrublane couldn't open the picture ${r.name}.`,7000);continue}media.set(r.id,m);continue}
      const thumbs=[];try{const b=await createImageBitmap(r.sprite);for(let x=0;x<b.width;x+=r.tw){const c=el('canvas',{width:r.tw,height:b.height});c.getContext('2d').drawImage(b,-x,0);thumbs.push(c)}b.close()}catch(x){console.warn(r.name,x)}
      const{key,sprite,kind,tw,pid:_,...m}=r;media.set(r.id,{...m,url:URL.createObjectURL(r.file),state:'ready',thumbs,audio:null,progress:1})}
    for(const id in e.shake||{}){const m=media.get(id);if(m)m.shake=e.shake[id]}
    P=drops(complete({...e.P,name:row.name}),id=>media.has(id));tidy();song=songs.get(P.songId)||null;versions=e.versions.map(v=>({style:v.style,P:JSON.stringify(complete(JSON.parse(v.P)))}));curVer=versions[e.curVer]?e.curVer:-1;seedN=e.seedN;style=e.style;$('len').value=e.len;
    lastDoc=JSON.stringify(doc());waking=true;
    (async()=>{const bad=[];say('Loading sound…');
      for(const m of[...media.values(),...songs.values()])try{if(songs.has(m.id)){m.buf=await decode(m.file);if(m.finder!==FINDER){Object.assign(m,await findBeats(m.buf),{finder:FINDER,reheard:true,half:null});if(m===song){renderSong();renderTimeline()}}}else if(m.env&&!m.audio)m.audio=await(m.kind?decode:decodeClip)(m.file)}catch(x){console.warn(m.name,x);bad.push(m.name)}
      waking=false;say('Saved');if(bad.length)toast(`Scrublane couldn't load the sound of ${bad.join(', ')}.`,8000);renderButtons()})();
  }catch(x){console.error(x);pid=uid()+uid();onDisk=false;savedName=null;lastDoc='';stored.clear();media.clear();songs.clear();P=project();song=null;versions=[];curVer=-1;waking=false;history.replaceState(null,'',location.pathname);toast("Scrublane couldn't open that project. It's still on your projects page.",9000)}
  finally{opening=false;opened=true;renderBin();fitZoom();refresh();dirty=false;loadShelf()}
}
