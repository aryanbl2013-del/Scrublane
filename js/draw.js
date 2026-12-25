'use strict';
/* ───────── Drawing a frame ───────── */
const SANS='-apple-system,"Helvetica Neue",Arial,sans-serif',textFont=(fs,w=800,f=SANS)=>`${w} ${fs}px ${f}`;
const WEIGHT={bold:800,clean:600,box:700,name:700};
const fits=new Map();function fitText(c,text,W,H,size=1,w=800,f=SANS,even=false){ // wraps the words, and makes the letters smaller until every line is inside the picture
  const key=[text,W,H,size,w,f,even].join('|');if(fits.has(key))return fits.get(key);
  let fs=Math.min(W,H)*.082*size,lines;const wrap=max=>{const out=[];for(const p of text.split('\n')){let cur='';for(const w of p.split(' ')){const t=cur?cur+' '+w:w;if(cur&&c.measureText(t).width>max){out.push(cur);cur=w}else cur=t}out.push(cur)}return out};
  for(;;){c.font=textFont(Math.round(fs),w,f);lines=wrap(W*.84);let wide=0;
    for(const t of lines)wide=Math.max(wide,c.measureText(t).width);
    if(wide<=W*.88&&lines.length*fs*1.16<=H*.7||fs<8)break;fs*=.93}
  fs=Math.round(fs);c.font=textFont(fs,w,f);
  if(even&&lines.length>1&&!text.includes('\n')){let a=0,b=W*.84;for(let i=0;i<8;i++){const m=(a+b)/2,t=wrap(m);if(t.length===lines.length){lines=t;b=m}else a=m}} // lines of about the same length, so no word is left alone
  if(fits.size>400)fits.clear();const fit={fs,lines,wide:lines.map(t=>c.measureText(t).width)};fits.set(key,fit);return fit}
function drawText(c,W,H,g){
  const name=g.tstyle==='name',{fs,lines}=fitText(c,g.text,W,H,g.tsize*(name?.62:1),WEIGHT[g.tstyle]),lh=fs*(g.tstyle==='box'?1.36:1.16),n=lines.length,tall=P.bars&&H>W;
  let y0=g.tpos==='top'?H*(tall?.13:.07)+lh*.6:g.tpos==='mid'?H/2-(n-1)*lh/2:H*.74-(n-1)*lh/2;y0=Math.min(y0,H*(tall?.9:.96)-(n-.3)*lh);
  const x=name?W*.09:W/2;c.textAlign=name?'left':'center';c.textBaseline='middle';c.lineJoin='round';c.font=textFont(fs,WEIGHT[g.tstyle]);
  if(name){const w=Math.max(...lines.map(t=>c.measureText(t).width));c.fillStyle='#000000a6';c.beginPath();c.roundRect(x-fs*.75,y0-lh*.5-fs*.4,w+fs*1.35,n*lh+fs*.8,fs*.2);c.fill();c.fillStyle='#fff';c.fillRect(x-fs*.75,y0-lh*.5-fs*.4,fs*.16,n*lh+fs*.8)}
  if(g.tstyle==='box')lines.forEach((t,i)=>{if(!t.trim())return;const w=c.measureText(t).width+fs*.7;c.fillStyle='#fff';c.beginPath();c.roundRect(x-w/2,y0+i*lh-lh*.5,w,lh*1.02,fs*.18);c.fill()});
  lines.forEach((t,i)=>{const y=y0+i*lh;
    if(g.tstyle==='bold'){c.strokeStyle='#000';c.lineWidth=fs*.2;c.strokeText(t,x,y)}
    if(g.tstyle==='clean'){c.shadowColor='#000000b3';c.shadowBlur=fs*.35;c.shadowOffsetY=fs*.04}
    if(name&&i===1)c.font=textFont(fs,400);
    c.fillStyle=g.tstyle==='box'?'#111':'#fff';c.fillText(t,x,y);c.shadowColor='transparent';c.shadowBlur=c.shadowOffsetY=0});
}
/* words on their own track, in their own font and color */
const FONTS={sans:['Standard',SANS,800],round:['Rounded','"Arial Rounded MT Bold","SF Pro Rounded","Segoe UI",Arial,sans-serif',700],tall:['Tall','Impact,"Arial Narrow",sans-serif',400],serif:['Book','Georgia,"Times New Roman",serif',700],type:['Typewriter','"Courier New",Courier,monospace',700],hand:['Handwritten','"Bradley Hand","Segoe Print","Comic Sans MS",cursive',700]};
const ruler_=el('canvas').getContext('2d'),dark=c=>parseInt(c.slice(1,3),16)*.3+parseInt(c.slice(3,5),16)*.59+parseInt(c.slice(5,7),16)*.11<128;
function titleFit(g,W,H){const f=FONTS[g.font]||FONTS.sans,s=g.base||g.size,t=g.text.trim()||' ',r=fitText(ruler_,g.upper?t.toUpperCase():t,W,H,s,f[2],f[1],g.cap),box=/box|dark/.test(g.tstyle);return{...r,f,lh:r.fs*(box?1.36:1.2),k:g.size/s}} // `k`: how much it has grown on the way between two points
const wordy=a=>a==='hot'||a==='boxed'||a==='sing',hueOf=g=>g.hue||(g.tstyle==='box'&&!dark(g.tint)?'#d93a2b':'#ffd84a'); // these show which word is being said
function drawTitle(c,W,H,raw,l){
  if(!raw.text.trim())return;const g=posed(raw,l),{fs,lines,wide,lh,k,f}=titleFit(g,W,H),n=lines.length,p=clamp(l/.28,0,1),q=clamp((g.dur-l)/.2,0,1),st=g.tstyle,box=st==='box'||st==='dark',ink=st==='box'?dark(g.tint)?'#fff':'#111':g.tint;
  let a=g.alpha,z=k,dy=0,left=1e9,hot=-1;
  if(g.anim==='fade')a*=Math.min(p,q);if(g.anim==='pop'){z*=1+2.7*(p-1)**3+1.7*(p-1)**2;a*=Math.min(1,p*3)}if(g.anim==='rise'){dy=(1-p)**3*fs*1.2;a*=p}
  const all=lines.join(' ');if(g.anim==='type')left=Math.ceil(all.length*clamp(l/Math.min(g.dur*.7,all.length*.055),0,1));
  if(g.anim==='words'||wordy(g.anim)){const W_=all.split(' '),timed=g.times.length===W_.filter(Boolean).length,cur=timed?Math.max(0,g.times.findLastIndex(t=>t<=l+1e-6)):0;let x=all.length*clamp(l/g.dur,0,.9999),at=0,n=0;for(const w of W_){if(timed?w&&n++===cur:x<at+w.length+1){hot=at;left=g.anim==='words'?at+w.length:left;break}at+=w.length+1}if(g.anim==='words')hot=-1}
  if(!(a>0&&z>0))return;let upto=hot<0?0:hot+all.slice(hot).split(' ')[0].length;
  c.save();c.globalAlpha=a;c.translate(W/2*(1+g.x/100),H/2*(1+g.y/100)+dy);if(g.rot)c.rotate(g.rot*Math.PI/180);c.scale(z,z);c.textAlign='left';c.textBaseline='middle';c.lineJoin='round';c.font=textFont(fs,f[2],f[1]);
  lines.forEach((line,i)=>{const t=line.slice(0,Math.max(0,left)),x=-wide[i]/2,y=(i-(n-1)/2)*lh;left-=line.length+1;
    if(t.trim()){
      if(box){c.fillStyle=st==='box'?g.tint:'#000000b3';c.beginPath();c.roundRect(x-fs*.35,y-lh*.5,(t===line?wide[i]:c.measureText(t).width)+fs*.7,lh*1.02,fs*.18);c.fill()}
      if(st==='bold'){c.strokeStyle=dark(g.tint)?'#fff':'#000';c.lineWidth=fs*.2;c.strokeText(t,x,y)}
      if(st==='clean'){c.shadowColor='#000000b3';c.shadowBlur=fs*.35*z;c.shadowOffsetY=fs*.04*z}
      c.fillStyle=ink;c.fillText(t,x,y);c.shadowColor='transparent';c.shadowBlur=c.shadowOffsetY=0;
      if(hot>=0||g.anim==='sing'&&upto>0){const hue=hueOf(g),w=hot<0||hot>=line.length?'':line.slice(hot).split(' ')[0],wx=x+c.measureText(line.slice(0,Math.max(0,hot))).width;
        if(g.anim==='sing'){c.fillStyle=hue;c.fillText(line.slice(0,Math.max(0,upto)),x,y)}
        else if(w&&g.anim==='boxed'){c.fillStyle=hue;c.beginPath();c.roundRect(wx-fs*.12,y-fs*.6,c.measureText(w).width+fs*.24,fs*1.16,fs*.16);c.fill();c.fillStyle=dark(hue)?'#fff':'#111';c.fillText(w,wx,y)}
        else if(w){c.fillStyle=hue;c.fillText(w,wx,y)}}}
    hot-=line.length+1;upto-=line.length+1});
  c.restore()}
const titlesAt=t=>P.layers.filter(g=>g.lane==='t'&&t>=g.at-1e-6&&t<g.at+g.dur-1e-6&&!shutOf(g)).sort((a,b)=>a.row-b.row);
// how big the footage is drawn: over the whole frame, or all of it inside the frame
const spread=(g,vw,vh,W,H,z=g.zoom)=>{const k=(g.fit?Math.min(W/vw,H/vh):Math.max(W/vw,H/vh))*z;return[vw*k,vh*k]};
const sides=(g,w,h)=>g.turn%180?[h,w]:[w,h],rad=d=>d*Math.PI/180; // width and height once it has been turned
// how much of the picture has to cover the frame when it is tilted
const lean=(g,W,H)=>{const s=Math.abs(Math.sin(rad(g.rot))),k=Math.cos(rad(g.rot));return[W*k+H*s,W*s+H*k]};
function putTurned(c,v,g,x,y,w,h){ // `v` in a box of w by h around x, y, turned and mirrored
  c.save();c.translate(x,y);if(g.mirror)c.scale(-1,1);if(g.turn)c.rotate(rad(g.turn));const[a,b]=sides(g,w,h);c.drawImage(v,-a/2,-b/2,a,b);c.restore()}
/* Safari and iPhones can't blur or recolor what is drawn on a canvas, so there a graphics program does the same sums: blur first, then
   brightness, contrast and color strength, each in the way the CSS filters are defined. */
let bareCanvas=!('filter'in CanvasRenderingContext2D.prototype),lens=null;
function tuned(v,w,h,{blur=0,light=1,contrast=1,color=1,fine=1}){
  if(!lens||lens.gl.isContextLost()){const cv=el('canvas'),gl=cv.getContext('webgl2',{antialias:false,alpha:false});if(!gl)return v;const p=gl.createProgram(),add=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,'#version 300 es\n'+s);gl.compileShader(x);gl.attachShader(p,x)};
    add(gl.VERTEX_SHADER,'in vec2 p;out vec2 u;uniform float flip;void main(){u=p*.5+.5;if(flip>0.)u.y=1.-u.y;gl_Position=vec4(p,0.,1.);}');
    add(gl.FRAGMENT_SHADER,`precision highp float;in vec2 u;out vec4 o;uniform sampler2D s;uniform vec2 by;uniform float wide;uniform vec3 k;
      void main(){vec3 c;if(wide>0.){float n=0.;c=vec3(0.);for(int i=-14;i<=14;i++){float x=float(i),w=exp(-.5*x*x/(wide*wide));c+=w*texture(s,u+by*x).rgb;n+=w;}c/=n;}else c=texture(s,u).rgb;
        c=clamp(c*k.x,0.,1.);c=clamp((c-.5)*k.y+.5,0.,1.);c=clamp(mix(vec3(dot(c,vec3(.213,.715,.072))),c,k.z),0.,1.);o=vec4(c,1.);}`);
    gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))return v;gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const q=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(q);gl.vertexAttribPointer(q,2,gl.FLOAT,false,0,0);
    const tex=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);for(const[a,b]of[['WRAP_S','CLAMP_TO_EDGE'],['WRAP_T','CLAMP_TO_EDGE'],['MIN_FILTER','LINEAR'],['MAG_FILTER','LINEAR']])gl.texParameteri(gl.TEXTURE_2D,gl['TEXTURE_'+a],gl[b]);return t};
    lens={cv,gl,src:tex(),mid:tex(),fb:gl.createFramebuffer(),at:n=>gl.getUniformLocation(p,n)}}
  const{cv,gl,src,mid,fb,at}=lens,vw=v.videoWidth||v.width,vh=v.videoHeight||v.height,k=Math.min(fine,vw/w,vh/h,blur?4.5/blur:9),W=Math.max(2,Math.round(w*k)),H=Math.max(2,Math.round(h*k)),wide=blur*k;
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}gl.viewport(0,0,W,H);gl.bindTexture(gl.TEXTURE_2D,src);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,v);
  const small=vw/W>1.5||vh/H>1.5;if(small)gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,small?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);gl.uniform1f(at('wide'),wide);
  if(blur){gl.bindTexture(gl.TEXTURE_2D,mid);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,mid,0);
    gl.bindTexture(gl.TEXTURE_2D,src);gl.uniform1f(at('flip'),0);gl.uniform2f(at('by'),1/W,0);gl.uniform3f(at('k'),1,1,1);gl.drawArrays(gl.TRIANGLES,0,3);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,mid)}
  gl.uniform1f(at('flip'),1);gl.uniform2f(at('by'),0,1/H);gl.uniform3f(at('k'),light,contrast,color);gl.drawArrays(gl.TRIANGLES,0,3);return cv}
const soft_=el('canvas',{width:144,height:144}).getContext('2d',{alpha:false});
// how hard the last beat still sounds, 1 on it and fading
function pulse(g,l){const i=P.segs.findIndex(q=>q.id===g.id),t=(i<0?0:starts()[i])+l;if(!song||song.beats.length<3)return Math.exp(-(t%.5)*8);const B=beats(),x=t+P.songStart+1e-4;let a=0,b=B.length;while(a<b){const k=a+b>>1;B[k]<=x?a=k+1:b=k}return a?Math.exp(-(x-B[a-1])*8):0}
function drawFrame(c,W,H,g,l,v){
  if(g)g=posed(g,l);
  c.globalCompositeOperation='source-over';c.globalAlpha=1;c.fillStyle='#000';c.fillRect(0,0,W,H);
  if(!g)return;if(g.steady&&v)v=steadied(v,g,W,H);
  const u=clamp(l/g.dur,0,1),[vw,vh]=sides(g,v&&v.videoWidth,v&&v.videoHeight),turned=g.turn||g.mirror||g.rot,fog=g.blur/100*Math.min(W,H)*.05;
  if(vw&&v.readyState>=2){
    let z=g.zoom,dx=0,dy=0;
    if(g.fx==='punch')z*=1+.14*Math.exp(-l*7);
    if(g.fx==='flash')z*=1+.1*Math.exp(-l*6);
    if(CURVE[g.fx])z*=1+.08*CURVE[g.fx](u);
    if(g.fx==='drift')z*=1.01+.07*u;if(g.fx==='beat')z*=1.01+.09*pulse(g,l);if(g.fx==='glitch')z*=1+.05*Math.exp(-l*9);
    if(g.fx==='shake'){const a=Math.exp(-l*6);z*=1.03+.07*a;dx=W*.022*a*Math.sin(l*75);dy=W*.018*a*Math.sin(l*61+1)}
    if(fog)z*=1+fog*4/Math.min(W,H);let[w,h]=spread(g,vw,vh,W,H,z);const[nw,nh]=lean(g,W,H);if(g.rot&&!g.fit){const s=Math.max(1,nw/w,nh/h);w*=s;h*=s}
    const adjust=[fog&&`blur(${fog}px)`,g.light&&`brightness(${1+g.light/200})`,g.contrast&&`contrast(${1+g.contrast/200})`,g.color&&`saturate(${1+g.color/100})`].filter(Boolean).join(' ');
    const turnedBy=bareCanvas&&adjust&&{fine:g.rot?1.6:1,blur:fog,light:1+g.light/200,contrast:1+g.contrast/200,color:1+g.color/100},src=v;if(turnedBy)v=tuned(src,...sides(g,w,h),turnedBy);else if(adjust)c.filter=adjust;
    if(g.fit&&(w<W-1||h<H-1)){ // a soft, darker copy of the picture fills the rest of the frame
      const k=Math.max(W/vw,H/vh)*1.2,bw=144*vw*k/W,bh=144*vh*k/H;if(!bareCanvas)soft_.filter='blur(7px)';turned?putTurned(soft_,v,g,72,72,bw,bh):soft_.drawImage(v,72-bw/2,72-bh/2,bw,bh);
      c.imageSmoothingQuality='high';c.globalAlpha=.55;c.drawImage(bareCanvas?tuned(soft_.canvas,144,144,{blur:7}):soft_.canvas,0,0,W,H);c.globalAlpha=1;c.imageSmoothingQuality='low';if(turnedBy)v=tuned(src,...sides(g,w,h),turnedBy)}
    if(turned){c.save();c.translate(W/2+dx,H/2+dy);c.rotate(rad(g.rot));putTurned(c,v,g,Math.max(0,w-nw)/2*g.x/100,Math.max(0,h-nh)/2*g.y/100,w,h);c.restore()}
    else c.drawImage(v,(W-w)/2+dx+Math.max(0,w-W)/2*g.x/100,(H-h)/2+dy+Math.max(0,h-H)/2*g.y/100,w,h);
    if(adjust&&!bareCanvas)c.filter='none';
    const self=(op,a)=>{c.globalCompositeOperation=op;c.globalAlpha=a;c.drawImage(c.canvas,0,0,W,H)},fill=(op,a,col)=>{c.globalCompositeOperation=op;c.globalAlpha=a;c.fillStyle=col;c.fillRect(0,0,W,H)};
    if(g.warm)fill('soft-light',Math.abs(g.warm)/100*.55,g.warm>0?'#ff8a1f':'#1f7bff');
    if(g.look==='punchy'){self('soft-light',.6);self('overlay',.15)}
    if(g.look==='film'){self('soft-light',.35);fill('soft-light',.28,'#ff9d52');fill('lighten',.8,'#0b1c26')}
    if(g.look==='bw'){fill('saturation',1,'#808080');self('soft-light',.45)}
    if(g.look==='faded'){fill('saturation',.35,'#808080');fill('lighten',.9,'#28292f');fill('soft-light',.2,'#ffd9b0')}
    if(g.look==='golden'){self('soft-light',.3);fill('soft-light',.45,'#ffa53a');fill('screen',.1,'#ff7a3c')}
    if(g.look==='night'){fill('saturation',.25,'#808080');fill('multiply',.45,'#5f7dff');self('soft-light',.4)}
    if(g.look==='tape'){c.globalCompositeOperation='screen';c.globalAlpha=.2;c.drawImage(c.canvas,W*.008,0,W,H);fill('saturation',.2,'#808080');fill('lighten',.85,'#23222c');c.globalCompositeOperation='source-over';c.globalAlpha=.16;c.fillStyle='#000';const n=H/240;for(let y=0;y<H;y+=2*n)c.fillRect(0,y,W,n)}
    c.globalCompositeOperation='source-over';
    const x=extra(g.look);if(x){const r=graded(c.canvas,W,H,x,g.lookBy);if(r){c.globalAlpha=1;c.drawImage(r,0,0,W,H)}}
    if(g.fx==='glitch'&&l<.42){const a=1-l/.42,q=rng(1+Math.floor(l*20)*97),n=7;c.globalAlpha=1;for(let i=0;i<n;i++)if(q()<.75){const y=Math.floor(q()*H*.95),h=Math.max(2,Math.floor(H*(.02+q()*.09))),x=Math.round((q()-.5)*W*.22*a);c.drawImage(c.canvas,0,y,W,Math.min(h,H-y),x,y,W,Math.min(h,H-y))}
      c.globalCompositeOperation='screen';c.globalAlpha=.45*a;c.drawImage(c.canvas,W*.018*a,0,W,H);c.globalCompositeOperation='source-over';c.globalAlpha=1}
    if(g.vig){c.globalAlpha=g.vig/100;const s=c.createRadialGradient(0,0,.45,0,0,1.25);s.addColorStop(0,'#0000');s.addColorStop(1,'#000');c.save();c.translate(W/2,H/2);c.scale(W/2,H/2);c.fillStyle=s;c.fillRect(-1,-1,2,2);c.restore()}
    if(g.fx==='flash'){c.globalAlpha=.85*Math.exp(-l*9);c.fillStyle='#fff';c.fillRect(0,0,W,H)}
    if(g.fade){const f=Math.min(.45,g.dur/3);c.globalAlpha=clamp(1-Math.min(g.fade==='out'?f:l,g.fade==='in'?f:g.dur-l)/f,0,1);c.fillStyle='#000';c.fillRect(0,0,W,H)}
    c.globalAlpha=1;
  }
  if(bare)return;
  if(P.bars)drawBars(c,W,H);
  if(g.text.trim())drawText(c,W,H,g);
}
let over_=null,bare=false; // bare: without the words and the bars, because something still goes between
// where something on top sits in the frame
function boxOf(g,m,W,H){
  if(g.lane==='t'){const{fs,lines,wide,lh,k}=titleFit(g,W,H),w=(Math.max(...wide)+fs*.7)*k,h=lines.length*lh*k;return{x:W/2*(1+g.x/100)-w/2,y:H/2*(1+g.y/100)-h/2,w,h}}
  const[mw,mh]=sides(g,m.w,m.h);
  if(g.fit==='fill'){const k=Math.max(W/mw,H/mh)*g.zoom,w=mw*k,h=mh*k;return{x:(W-w)/2+Math.max(0,w-W)/2*g.x/100,y:(H-h)/2+Math.max(0,h-H)/2*g.y/100,w,h}}
  const q=Math.min(mw,mh),vw=g.round==='circle'?q:mw,vh=g.round==='circle'?q:mh,k=Math.min(W/vw,H/vh)*g.size,w=vw*k,h=vh*k;return{x:W/2*(1+g.x/100)-w/2,y:H/2*(1+g.y/100)-h/2,w,h}}
function drawTop(c,W,H,{g,l,v}){
  g=posed(g,l);const m=media.get(g.mid);if(!m||!v||v instanceof HTMLVideoElement&&v.readyState<2)return;if(g.steady&&!m.kind)v=steadied(v,g,W,H);
  const b=boxOf(g,m,W,H),f=Math.min(g.fade,g.dur/2),a=g.alpha*(f>0?clamp(Math.min(l,g.dur-l)/f,0,1):1);if(!(a>0&&b.w>0))return;
  c.save();c.globalAlpha=a;c.imageSmoothingQuality='high';if(g.blend!=='none')c.globalCompositeOperation=g.blend;
  if(g.rot){c.translate(b.x+b.w/2,b.y+b.h/2);c.rotate(rad(g.rot));c.translate(-b.x-b.w/2,-b.y-b.h/2)}
  if(g.fit!=='fill'&&g.round!=='none'){c.beginPath();c.roundRect(b.x,b.y,b.w,b.h,Math.min(b.w,b.h)*(g.round==='circle'?.5:.08));c.clip()}
  let vw=v.videoWidth||v.width,vh=v.videoHeight||v.height;if(g.cut){v=cutOut(v,vw,vh,Math.min(1,1.5*Math.max(b.w,b.h)/Math.min(vw,vh)),g);vw=v.videoWidth||v.width;vh=v.videoHeight||v.height}
  if(g.fit!=='fill'&&g.round==='circle'){const q=Math.min(vw,vh);if(g.turn||g.mirror){const k=b.w/q,[w,h]=sides(g,vw*k,vh*k);putTurned(c,v,g,b.x+b.w/2,b.y+b.h/2,w,h)}else c.drawImage(v,(vw-q)/2,(vh-q)/2,q,q,b.x,b.y,b.w,b.h)}
  else if(g.turn||g.mirror)putTurned(c,v,g,b.x+b.w/2,b.y+b.h/2,b.w,b.h);else c.drawImage(v,b.x,b.y,b.w,b.h);
  c.restore()}
/* one color made see-through, like a green screen: how far each dot's color is from it, whatever its brightness */
let glass=null;
function cutOut(v,vw,vh,k,g){
  if(!glass||glass.gl.isContextLost()){const cv=el('canvas'),gl=cv.getContext('webgl',{antialias:false});if(!gl)return v;const p=gl.createProgram(),add=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);gl.attachShader(p,x)};
    add(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}');
    add(gl.FRAGMENT_SHADER,`precision mediump float;varying vec2 u;uniform sampler2D s;uniform vec3 key;uniform float by;
      vec2 tone(vec3 c){return vec2(dot(c,vec3(-.169,-.331,.5)),dot(c,vec3(.5,-.419,-.081)));}
      void main(){vec4 c=texture2D(s,u);float d=distance(tone(c.rgb),tone(key)),a=smoothstep(by,by+.09,d),rim=1.-smoothstep(by+.05,by+.3,d);
        if(key.g>key.r&&key.g>key.b)c.g=mix(c.g,min(c.g,max(c.r,c.b)),rim);else if(key.b>key.r)c.b=mix(c.b,min(c.b,max(c.r,c.g)),rim);
        gl_FragColor=vec4(c.rgb,1.)*a*c.a;}`);
    gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))return v;gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const q=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(q);gl.vertexAttribPointer(q,2,gl.FLOAT,false,0,0);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const[a,b]of[['WRAP_S','CLAMP_TO_EDGE'],['WRAP_T','CLAMP_TO_EDGE'],['MIN_FILTER','LINEAR'],['MAG_FILTER','LINEAR']])gl.texParameteri(gl.TEXTURE_2D,gl['TEXTURE_'+a],gl[b]);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    glass={cv,gl,key:gl.getUniformLocation(p,'key'),by:gl.getUniformLocation(p,'by')}}
  const{cv,gl}=glass,w=Math.max(2,Math.round(vw*k)),h=Math.max(2,Math.round(vh*k));if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  gl.viewport(0,0,w,h);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,v);gl.uniform3f(glass.key,...[1,3,5].map(i=>parseInt(g.cut.slice(i,i+2),16)/255));gl.uniform1f(glass.by,g.cutBy*.4);gl.drawArrays(gl.TRIANGLES,0,3);return cv}
/* ───────── Imported looks and transitions ─────────
   Files people bring along: a color table (.cube), an open transition (.glsl), or a picture of which the dark parts change first.
   A piece points at one with 'x:' and its id. They are only numbers, a picture, or a program for the graphics chip, which can't reach the page, the files or the internet. */
const extras=new Map(),EXTRA=['cube','glsl','wipe'],extra=k=>typeof k==='string'&&k.startsWith('x:')?extras.get(k.slice(2)):null; // id → {id,name,kind,file,…}; `bad`: this device can't show it, but it stays in the project
const withExtras=(base,val,...kinds)=>({...base,...Object.fromEntries([...extras.values()].filter(x=>kinds.includes(x.kind)&&(!x.gone||val==='x:'+x.id)).map(x=>['x:'+x.id,x.name]))});
const usedExtras=text=>[...new Set([...text.matchAll(/x:(\w+)/g)].map(m=>m[1]))].map(id=>extras.get(id)).filter(Boolean);
const nope=t=>Object.assign(new Error(t),{plain:true});
function readCube(text){
  let n=0,one=0,lo=[0,0,0],hi=[1,1,1];const v=[];
  for(const raw of text.split(/\r\n?|\n/)){const s=raw.trim();if(!s||s[0]==='#')continue;const w=s.split(/\s+/);
    if(/^[a-z_]/i.test(s)){const a=w.slice(1).map(Number);if(w[0]==='LUT_3D_SIZE')n=a[0];else if(w[0]==='LUT_1D_SIZE')one=a[0];else if(w[0]==='DOMAIN_MIN')lo=a.slice(0,3);else if(w[0]==='DOMAIN_MAX')hi=a.slice(0,3);else if(/^LUT_[13]D_INPUT_RANGE$/.test(w[0])){lo=Array(3).fill(a[0]);hi=Array(3).fill(a[1])}continue}
    if(w.length<3)throw nope('is damaged');v.push(+w[0],+w[1],+w[2]);if(v.length>9e5)throw nope('is too big. Export it with 65 steps or fewer')}
  if(n&&one)throw nope('has two color tables in it. Export it as one 3D table');if(!n&&!one)throw nope("isn't a color table");
  if(n>65)throw nope('is too big. Export it with 65 steps or fewer');
  const len=n?n**3:one;if(!Number.isInteger(len)||len<2||n===1||v.length!==len*3||!v.every(isFinite)||lo.length<3||hi.length<3||!lo.every((a,i)=>isFinite(a)&&isFinite(hi[i])&&hi[i]>a))throw nope('is damaged');
  if(n)return{n,lo,hi,v:Float32Array.from(v)};
  const m=65,o=new Float32Array(m**3*3),at=(x,k)=>{const q=x*(one-1),i=Math.min(one-2,Math.floor(q));return v[i*3+k]+(v[i*3+3+k]-v[i*3+k])*(q-i)}; // a curve for each color becomes an ordinary table
  for(let b=0,p=0;b<m;b++)for(let g=0;g<m;g++)for(let r=0;r<m;r++){o[p++]=at(r/(m-1),0);o[p++]=at(g/(m-1),1);o[p++]=at(b/(m-1),2)}return{n:m,lo,hi,v:o}}
async function readPattern(file){ // stretched from its darkest to its lightest part, so every pattern starts and ends on time
  let b;try{b=await createImageBitmap(file)}catch(e){throw nope("won't open. Try a JPG or PNG")}const k=Math.min(1,1024/Math.max(b.width,b.height)),c=el('canvas',{width:Math.max(1,Math.round(b.width*k)),height:Math.max(1,Math.round(b.height*k))}),x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#000';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);b.close();
  const I=x.getImageData(0,0,c.width,c.height),d=I.data;let lo=255,hi=0;for(let i=0;i<d.length;i+=4){const y=d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722;d[i]=y;if(y<lo)lo=y;if(y>hi)hi=y}
  if(hi-lo<16)throw nope('has no dark and light parts, so it can\'t be a transition');for(let i=0;i<d.length;i+=4)d[i]=d[i+1]=d[i+2]=(d[i]-lo)/(hi-lo)*255;return I}
function sheet_(gl,p){ // one triangle that covers the whole picture
  gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const q=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(q);gl.vertexAttribPointer(q,2,gl.FLOAT,false,0,0)}
function build_(gl,vert,frag){const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);gl.attachShader(p,x);gl.deleteShader(x)}
  gl.linkProgram(p);if(gl.getProgramParameter(p,gl.LINK_STATUS))return p;gl.deleteProgram(p);return null}
function flat_(gl,unit){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const[a,b]of[['WRAP_S','CLAMP_TO_EDGE'],['WRAP_T','CLAMP_TO_EDGE'],['MIN_FILTER','LINEAR'],['MAG_FILTER','LINEAR']])gl.texParameteri(gl.TEXTURE_2D,gl['TEXTURE_'+a],gl[b])}
let grader=null;
function graded(src,W,H,x,by){ // the picture in the colors of the table, or null when that can't be done here
  if(!x.lut||x.bad)return null;
  if(!grader||grader.gl.isContextLost()){const cv=el('canvas'),gl=cv.getContext('webgl2',{antialias:false,alpha:false});if(!gl)return null;
    const p=build_(gl,'#version 300 es\nin vec2 p;out vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}',`#version 300 es
      precision highp float;precision highp sampler3D;in vec2 u;out vec4 o;uniform sampler2D s;uniform sampler3D t;uniform float n,by;uniform vec3 lo,hi;
      void main(){vec3 c=texture(s,u).rgb,q=clamp((c-lo)/(hi-lo),0.,1.);o=vec4(mix(c,clamp(texture(t,(q*(n-1.)+.5)/n).rgb,0.,1.),by),1.);}`);if(!p)return null;
    sheet_(gl,p);flat_(gl,0);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);const at={};for(const k of['s','t','n','by','lo','hi'])at[k]=gl.getUniformLocation(p,k);gl.uniform1i(at.s,0);gl.uniform1i(at.t,1);grader={cv,gl,at,has:new Map()}}
  const{cv,gl,at,has}=grader;if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
  gl.activeTexture(gl.TEXTURE1);let t=has.get(x.id);if(!t){if(has.size>7){const[k,old]=has.entries().next().value;gl.deleteTexture(old);has.delete(k)}
    t=gl.createTexture();gl.bindTexture(gl.TEXTURE_3D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage3D(gl.TEXTURE_3D,0,gl.RGB16F,x.lut.n,x.lut.n,x.lut.n,0,gl.RGB,gl.FLOAT,x.lut.v);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    for(const a of['WRAP_S','WRAP_T','WRAP_R'])gl.texParameteri(gl.TEXTURE_3D,gl['TEXTURE_'+a],gl.CLAMP_TO_EDGE);for(const a of['MIN_FILTER','MAG_FILTER'])gl.texParameteri(gl.TEXTURE_3D,gl['TEXTURE_'+a],gl.LINEAR);has.set(x.id,t)}
  gl.bindTexture(gl.TEXTURE_3D,t);gl.activeTexture(gl.TEXTURE0);gl.viewport(0,0,W,H);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
  gl.uniform1f(at.n,x.lut.n);gl.uniform1f(at.by,by);gl.uniform3fv(at.lo,x.lut.lo);gl.uniform3fv(at.hi,x.lut.hi);gl.drawArrays(gl.TRIANGLES,0,3);return gl.isContextLost()?null:cv}
/* .glsl transitions follow the open format of gl-transitions: a function `transition` that gives the color at a place, with `progress` from 0 to 1.
   Their settings are uniforms with the normal value in a comment behind them. */
let mixer=null;
const PATTERN='uniform sampler2D map_;uniform vec2 crop_;vec4 transition(vec2 p){float v=texture2D(map_,(p-.5)*crop_+.5).r;return mix(getFromColor(p),getToColor(p),smoothstep(v,v+.06,progress*1.06));}';
function defaults(code){const o={};for(const m of code.matchAll(/uniform\s+(?:(?:low|medium|high)p\s+)?\w+\s+(\w+)\s*(?:\/\*([^*]*)\*\/)?\s*;[ \t]*(?:\/\/([^\n]*))?/g)){const t=(m[2]||m[3]||'').replace(/^\s*=?\s*/,'').replace(/\b[ib]?vec[234]\b/g,''),n=/^\s*true/.test(t)?[1]:(t.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[]).map(Number);o[m[1]]=n}return o}
function mixed(a,b,W,H,x,k){ // the picture between two pieces, or null when that can't be done here
  if(x.bad||x.kind==='cube')return null;
  if(!mixer||mixer.gl.isContextLost()){const cv=el('canvas'),gl=cv.getContext('webgl',{antialias:false,alpha:false});if(!gl)return null;gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);for(const i of[0,1,2])flat_(gl,i);mixer={cv,gl,has:new Map(),map:null}}
  const{cv,gl,has}=mixer;let q=has.get(x.id);
  if(q===undefined){q=null;const code=x.kind==='wipe'?PATTERN:x.code,p=build_(gl,'attribute vec2 p;varying vec2 u_;void main(){u_=p*.5+.5;gl_Position=vec4(p,0.,1.);}',`precision highp float;varying vec2 u_;uniform sampler2D from_,to_;uniform float progress,ratio;vec4 getFromColor(vec2 p){return texture2D(from_,p);}vec4 getToColor(vec2 p){return texture2D(to_,p);}
${code}
void main(){gl_FragColor=vec4(transition(u_).rgb,1.);}`);
    if(p){sheet_(gl,p);const usual=x.usual||{},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(const[i,name]of['from_','to_','map_'].entries())gl.uniform1i(gl.getUniformLocation(p,name),i);
      for(let i=0;i<n;i++){const u=gl.getActiveUniform(p,i),v=usual[u.name];if(!v||!v.length||u.size>1)continue;const at=gl.getUniformLocation(p,u.name),w={[gl.FLOAT]:1,[gl.INT]:1,[gl.BOOL]:1,[gl.FLOAT_VEC2]:2,[gl.FLOAT_VEC3]:3,[gl.FLOAT_VEC4]:4,[gl.INT_VEC2]:2,[gl.INT_VEC3]:3,[gl.INT_VEC4]:4}[u.type];if(!w)continue;
        const l=Array.from({length:w},(_,j)=>v.length===1?v[0]:v[j]||0),whole=[gl.INT,gl.BOOL,gl.INT_VEC2,gl.INT_VEC3,gl.INT_VEC4].includes(u.type);gl[`uniform${w}${whole?'i':'f'}v`](at,l)}
      q={p,k:gl.getUniformLocation(p,'progress'),r:gl.getUniformLocation(p,'ratio'),crop:gl.getUniformLocation(p,'crop_')}}
    has.set(x.id,q)}
  if(!q)return null;if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}gl.viewport(0,0,W,H);gl.useProgram(q.p);
  if(x.pic){if(mixer.map!==x.id){gl.activeTexture(gl.TEXTURE2);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,x.pic);mixer.map=x.id}const s=W/H/(x.pic.width/x.pic.height);gl.uniform2f(q.crop,Math.min(1,s),Math.min(1,1/s))} // fills the frame and keeps its shape
  [a,b].forEach((v,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,v)});
  gl.uniform1f(q.k,k);gl.uniform1f(q.r,W/H);gl.drawArrays(gl.TRIANGLES,0,3);return gl.isContextLost()?null:cv}
/* A transition that never ends would freeze the graphics chip for the whole computer. So its size is counted with everything it calls written out,
   and every loop gets a counter that stops it: the bigger the program, the fewer rounds. */
function tame(raw){
  const code=raw.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,' ');if(/\\|##/.test(code)||/#\s*define[^\n]*\b(?:for|while|do)\b/.test(code)||/\bloops_\b/.test(code)||/#\s*(?:extension|pragma|version)/.test(code))return null;
  const parts=[];let rest=code.replace(/#\s*define\s+(\w+)([^\n]*)/g,(_,n,b)=>{parts.push([n,b]);return''}); // what is written behind each name
  for(const m of rest.matchAll(/\b(\w+)\s*\([^(){};]*\)\s*\{/g)){let i=m.index+m[0].length,deep=1;while(i<rest.length&&deep)deep+=rest[i]==='{'?1:rest[i]==='}'?-1:0,i++;if(!/^(?:if|for|while|switch)$/.test(m[1]))parts.push([m[1],rest.slice(m.index+m[0].length,i)])}
  const names=new Set(parts.map(p=>p[0])),known=new Map(),cost=n=>{if(known.has(n))return known.get(n);known.set(n,0);let c=0;for(const[k,b]of parts)if(k===n){c+=b.length;for(const w of b.match(/\w+/g)||[])if(names.has(w)){c+=cost(w);if(c>1e7)break}}known.set(n,c);return c},size=cost('transition');
  if(size>6e4)return null;const most=Math.round(clamp(6e6/Math.max(1,size),50,2000));
  let o='',p=0;for(const m of code.matchAll(/\bfor\s*\(/g)){let i=m.index+m[0].length,deep=1;while(i<code.length&&deep)deep+=code[i]==='('?1:code[i]===')'?-1:0,i++;o+=code.slice(p,i)+` if(++loops_>${most})break;else `;p=i}
  return'int loops_=0;'+o+code.slice(p)}
async function openExtra(x){ // reads the file and tries it out once, small at first, so a slow or broken one never reaches the timeline
  if(x.lut||x.pic||x.code)return x;const no="can't be used on this "+HERE;
  if(x.kind==='cube'){if(x.file.size>2.5e7)throw nope('is too big. Export it with 65 steps or fewer');x.lut=readCube(await x.file.text());const c=el('canvas',{width:8,height:8});if(!graded(c,8,8,x,1)){x.lut=null;throw nope(no)}return x}
  if(x.kind==='wipe')x.pic=await readPattern(x.file);
  else{if(x.file.size>6e4)throw nope('is too big for a transition');let t=(await x.file.text()).replace(/^\s*uniform\s+(?:sampler2D\s+(?:from|to)(?:\s*,\s*(?:from|to))*|float\s+(?:progress|ratio))\s*;/gm,'');if(!/\bvec4\s+transition\s*\(/.test(t))throw nope("isn't a transition Scrublane knows");
    if(/uniform\s+(?:\w+\s+)?sampler/.test(t))throw nope('needs an extra picture, so it can\'t be used');x.usual=defaults(t);if(/texture2D\s*\(\s*(?:from|to)\b/.test(t))t='#define from from_\n#define to to_\n'+t;x.code=tame(t);if(!x.code)throw nope('does too much or works in a way Scrublane doesn\'t allow')}
  const fail=t=>{if(mixer)mixer.has.delete(x.id);x.pic=x.code=null;throw nope(t)};
  // from one dot to a small picture, at a few moments; the first go doesn't count, because the chip still has to get ready
  for(const[w,h,most]of[[1,1,60],[16,16,60],[96,96,80],[640,360,160]]){const c=el('canvas',{width:w,height:h});c.getContext('2d').fillRect(0,0,w,h);const go=k=>{const t=performance.now();if(!mixed(c,c,w,h,x,k))fail(!mixer||x.kind==='wipe'?no:"has a mistake in it, so it can't be used");const gl=mixer.gl;gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));return gl.getError()||gl.isContextLost()?1e9:performance.now()-t};
    if(w<2)go(.5);for(const k of[.02,.3,.5,.7,.98])if(go(k)>most&&go(k)>most)fail('is too heavy for this '+HERE);await new Promise(r=>setTimeout(r))}
  return x}
// the ones you brought along stay on a shelf of their own, for the next project
const SHELF='shelf';
async function loadShelf(){try{for(const r of await wrap((await db()).transaction('media').objectStore('media').index('pid').getAll(SHELF)))if(EXTRA.includes(r.kind)&&!extras.has(r.id))extras.set(r.id,{id:r.id,name:r.name,kind:r.kind,file:r.file,dur:0});if(P.segs.length)renderClip()}catch(e){console.warn('shelf',e)}}
async function shelve(x,on){try{const tx=(await db()).transaction('media','readwrite'),s=tx.objectStore('media');on?s.put({key:SHELF+'/'+x.id,pid:SHELF,id:x.id,name:x.name,kind:x.kind,file:x.file}):s.delete(SHELF+'/'+x.id);await new Promise((r,n)=>{tx.oncomplete=r;tx.onabort=()=>n(tx.error)})}catch(e){console.warn('shelf',e)}}
const spot=x=>x.kind==='cube'?'look':'trans';
async function addExtras(files,g){ // `g`: the piece that gets it
  const bad=[],good=[];for(const f of files){const kind=/\.cube$/i.test(f.name)?'cube':/\.glsl$/i.test(f.name)?'glsl':'wipe',name=f.name.replace(/\.\w+$/,'').slice(0,40)||'Imported';
    let x=[...extras.values()].find(x=>x.kind===kind&&x.name===name&&x.file.size===f.size);
    try{if(!x)x={id:uid(),name,kind,file:f,dur:0};await openExtra(x);x.gone=false;extras.set(x.id,x);await shelve(x,true);good.push(x)}catch(e){if(!e.plain)console.warn(f.name,e);bad.push(`${f.name} ${e.plain?e.message:"won't open"}.`)}}
  const x=good.at(-1),fits=g&&P.segs.includes(g)?good.filter(x=>spot(x)==='look'||P.segs[0]!==g):[];if(fits.length){commit(()=>{for(const x of fits)g[spot(x)]='x:'+x.id});chime('drop')}else if(x){renderClip();chime('drop')}else chime('no');
  toast([...bad,...(x?[fits.length?`Added ${good.map(x=>x.name).join(', ')}. You can use it in every project.`:`Added ${good.map(x=>x.name).join(', ')}. Choose a clip to use it: looks are under Color, transitions under Starts with, from the second clip on.`]:[])].join(' '),5000+3000*bad.length)}
async function pickExtra(g,k,v){const x=extra(v);if(x&&!x.bad)try{await openExtra(x)}catch(e){toast(`${x.name} ${e.plain?e.message:"won't open"}.`,6000);renderClip();return}if(P.segs.includes(g))commit(()=>{g[k]=v})}
function dropExtra(x){commit(()=>{for(const g of P.segs)for(const k of['look','trans'])if(g[k]==='x:'+x.id)g[k]='none';x.gone=true});shelve(x,false);refresh();chime('gone');toast(`${x.name} is off your list. Projects that use it keep it.`)}
function extraField(g,k){const x=extra(g[k]),look=k==='look';return el('div',{},el('div',{className:'two'},el('button',{textContent:look?'Import a look':'Import a transition',title:look?'A .cube file, as most video editors use':'A .glsl file, or a black and white picture of which the dark parts change first',onclick:()=>$(look?'lookFile':'transFile').click()}),...(x?[el('button',{textContent:'Take off the list',onclick:()=>dropExtra(x)})]:[])),...(x?[]:[el('p',{className:'hint',style:'margin-top:4px',textContent:look?'Opens .cube files.':'Opens .glsl files, and black and white pictures: the dark parts change first.'})]))}

function cornerColor(m){ // the color to take out is most likely the one in the corners
  const t=m.thumbs[m.thumbs.length>>1];if(!t)return'#00b140';const d=t.getContext('2d').getImageData(0,0,t.width,t.height).data,at=(x,y)=>[0,1,2].map(i=>d[(y*t.width+x)*4+i]),w=t.width-3,q=[at(2,2),at(w,2),at(2,t.height>>1),at(w,t.height>>1)];
  q.sort((a,b)=>(Math.max(...b)-Math.min(...b))-(Math.max(...a)-Math.min(...a)));return'#'+q[1].map(v=>v.toString(16).padStart(2,'0')).join('')}
const drawBars=(c,W,H)=>{const b=W>H?Math.round((H-W/2.39)/2):Math.round(H*.09);c.fillStyle='#000';c.fillRect(0,0,W,b);c.fillRect(0,H-b,W,b)};
// one whole frame: the clips, what is on top of them, and then the words, so nothing covers those
function compose(c,W,H,h,v,m,mv,top){under(c,W,H,h,v,m,mv,top);const t=h.s+h.local;for(const g of titlesAt(t))drawTitle(c,W,H,g,t-g.at)}
function under(c,W,H,h,v,m,mv,top){
  if(!top.length)return drawMoment(c,W,H,h,v,m,mv);
  bare=true;try{drawMoment(c,W,H,h,v,m,mv)}finally{bare=false}
  for(const t of top)drawTop(c,W,H,t);
  if(P.bars)drawBars(c,W,H);
  const words=(g,a)=>{if(g.text.trim()&&a>0){c.globalAlpha=a;drawText(c,W,H,g);c.globalAlpha=1}};
  if(m&&mv&&mv.readyState>=2){words(m.g,1-m.k);words(h.g,m.k)}else words(h.g,1)}
// the videos and pictures on top at one moment, each at the right place
const topsAt=(t,p)=>{const a=layersAt(t),keep=a.map(g=>g.id);return Promise.all(a.map(async g=>{const m=media.get(g.mid),l=t-g.at;if(m.img)return{g,l,v:m.img};
  const v=p.get(g,keep);if(v.readyState<1)await once(v,'loadedmetadata');await seek(v,srcTime(g,l)+hair(g));if(v.readyState<2)await once(v,'canplay',3000);return{g,l,v}}))};
// one moment of the edit; `m` and `mv` are the piece before and its video, while a transition runs
function drawMoment(c,W,H,h,v,m,mv){
  if(!m||!mv||mv.readyState<2)return drawFrame(c,W,H,h.g,h.local,v);
  const t=h.g.trans,e=m.k*m.k*(3-2*m.k);
  if(t==='dip'||t==='white'){const late=m.k>=.5;late?drawFrame(c,W,H,h.g,h.local,v):drawFrame(c,W,H,m.g,m.l,mv);c.globalAlpha=1-Math.abs(2*m.k-1);c.fillStyle=t==='white'?'#fff':'#000';c.fillRect(0,0,W,H);c.globalAlpha=1;return}
  if(!over_||over_.canvas.width!==W||over_.canvas.height!==H)over_=el('canvas',{width:W,height:H}).getContext('2d',{alpha:false});
  if(t==='zoom'||t==='whip'){ // both pictures move, and faint copies along the way blur them
    const grow=(z,a)=>{c.globalAlpha=a;c.drawImage(over_.canvas,W/2-W*z/2,H/2-H*z/2,W*z,H*z)},run=x=>{const w=W*.1*Math.sin(Math.PI*m.k);for(let i=0;i<5;i++){c.globalAlpha=1/(i+1);c.drawImage(over_.canvas,x-w+(i-2)*w/2,0,W+2*w,H)}};
    drawFrame(over_,W,H,m.g,m.l,mv);c.globalCompositeOperation='source-over';if(t==='zoom'){for(let i=0;i<4;i++)grow(1+e*(.9+i*.12),1/(i+1))}else{c.fillStyle='#000';c.globalAlpha=1;c.fillRect(0,0,W,H);run(-W*e)}
    drawFrame(over_,W,H,h.g,h.local,v);if(t==='zoom'){const a=clamp((m.k-.25)/.5,0,1);for(let i=0;i<4;i++)grow(1.5-.5*e+i*.05*(1-e),a/(i+1))}else{c.save();c.beginPath();c.rect(W*(1-e),0,W,H);c.clip();run(W*(1-e));c.restore()}
    c.globalAlpha=1;return}
  drawFrame(c,W,H,m.g,m.l,mv);drawFrame(over_,W,H,h.g,h.local,v);
  {const x=extra(t),r=x&&mixed(c.canvas,over_.canvas,W,H,x,m.k);if(r){c.globalAlpha=1;c.globalCompositeOperation='source-over';c.drawImage(r,0,0,W,H);return}} // one that can't be shown here becomes a crossfade
  if(t==='wipe'){const x=Math.round(W*e);if(x)c.drawImage(over_.canvas,0,0,x,H,0,0,x,H)}
  else if(t==='slide')c.drawImage(over_.canvas,Math.round(W*(1-e)),0);
  else{c.globalAlpha=m.k;c.drawImage(over_.canvas,0,0);c.globalAlpha=1}
}

/* a few video elements, shared between timeline pieces so the next one is ready before its cut */
class Pool{
  constructor(n,tape=g=>({id:g.mid,url:media.get(g.mid).url})){this.n=n;this.tape=tape;this.a=[]} // `tape`: which file a piece is played from
  get(g,keep=[]){
    const m=media.get(g.mid);if(m&&m.img)return m.img;const t=this.tape(g);let s=this.a.find(s=>s.key===g.id);if(s&&s.mid===t.id){s.use=performance.now();return s.v}
    if(s)s.key=null; // the piece shows another clip now
    const free=this.a.filter(s=>!keep.includes(s.key));
    s=free.find(s=>s.mid===t.id)||(this.a.length<this.n?null:free.sort((a,b)=>a.use-b.use)[0]);
    if(!s){s={v:makeVideo(t.url),mid:t.id};this.a.push(s)}
    else if(s.mid!==t.id){s.v.pause();s.v.src=t.url;s.mid=t.id}
    s.v.tape=t.src?t:null;
    s.v.pause();s.key=g.id;s.use=performance.now();return s.v}
  forget(id){for(const s of this.a)if(s.mid===id)s.mid=s.key=null}
  pause(...but){for(const s of this.a)if(!but.includes(s.v)&&!s.v.paused)s.v.pause()}
  clear(){for(const s of this.a){s.v.pause();s.v.removeAttribute('src');s.v.load();s.v.dispatchEvent(new Event('error'))}this.a=[]} // whatever still waits for one of them stops waiting
}
const pool=new Pool(finger?4:5),upper=new Pool(finger?3:5),rear=new Pool(10,g=>found(g,'back')),screen_=$('screen'),sctx=screen_.getContext('2d');
