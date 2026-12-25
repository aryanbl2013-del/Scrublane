// The half of the tests that runs inside the editor. It reaches the editor's own variables through
// indirect eval, because a module can't see names that plain scripts declare with let and const.
const G = code => (0, eval)(code);
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(check, what, ms = 60000) {
  const end = Date.now() + ms;
  while (!check()) { if (Date.now() > end) throw new Error('waited too long for ' + what); await wait(100); }
}

// a short video drawn on a canvas; `talk` adds tones with gaps, like someone speaking
async function video(name, W, H, seconds, hue, talk) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), stream = c.captureStream(30);
  let ac;
  if (talk) {
    ac = new AudioContext({ sampleRate: 48000 }); await ac.resume();
    const out = ac.createMediaStreamDestination();
    for (let i = 0; i * 2 + .3 < seconds; i++) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.value = 140 + i * 12; g.gain.value = .35;
      o.connect(g).connect(out); o.start(ac.currentTime + .3 + i * 2); o.stop(ac.currentTime + 1.3 + i * 2);
    }
    stream.addTrack(out.stream.getAudioTracks()[0]);
  }
  const draw = t => {
    x.fillStyle = `hsl(${hue} 50% 40%)`; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 5; i++) {
      x.fillStyle = `hsl(${hue + i * 60} 70% 65%)`; x.beginPath();
      x.arc(W * (.5 + .4 * Math.sin(t * 2 + i)), H * (.5 + .4 * Math.cos(t + i)), Math.min(W, H) * .08, 0, 7); x.fill();
    }
  };
  draw(0);
  const type = talk ? 'video/mp4;codecs=avc1.42E01F,mp4a.40.2' : 'video/mp4;codecs=avc1.42E01F';
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2e6 }), parts = [];
  rec.ondataavailable = e => e.data.size && parts.push(e.data);
  const start = performance.now(); rec.start();
  await new Promise(done => {
    const id = setInterval(() => {
      const t = (performance.now() - start) / 1000;
      if (t >= seconds) { clearInterval(id); done(); } else draw(t);
    }, 1000 / 30);
  });
  await new Promise(r => { rec.onstop = r; rec.stop(); });
  if (ac) ac.close();
  return new File(parts, name, { type: 'video/mp4' });
}

// 24 seconds at 120 beats a minute, quiet for the first 8
function song() {
  const rate = 48000, n = rate * 24, data = new Int16Array(n);
  for (let beat = 0; beat < 48; beat++) {
    const at = beat * rate / 2, loud = beat < 16 ? .35 : .9;
    for (let i = 0; i < rate * .12; i++) data[at + i] = 32000 * loud * Math.exp(-i / 1500) * Math.sin(i * 2 * Math.PI * 70 / rate);
  }
  const head = new DataView(new ArrayBuffer(44)), text = (o, s) => [...s].forEach((c, i) => head.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF'); head.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); head.setUint32(16, 16, true);
  head.setUint16(20, 1, true); head.setUint16(22, 1, true); head.setUint32(24, rate, true); head.setUint32(28, rate * 2, true);
  head.setUint16(32, 2, true); head.setUint16(34, 16, true); text(36, 'data'); head.setUint32(40, n * 2, true);
  return new File([head, data], 'beat.wav', { type: 'audio/wav' });
}

export async function load() {
  const videos = [await video('wide.mp4', 640, 360, 6, 200), await video('tall.mp4', 360, 640, 6, 20), await video('talk.mp4', 360, 640, 7, 120, true)];
  await G('addFiles')(videos);
  await G('addFiles')([song()], 'song');
  await until(() => G("[...media.values()].filter(m=>m.state==='ready').length") === 3 && G('!!song'), 'the import');
  return { ready: 3, bpm: G('song.bpm') };
}

export async function make(kind) {
  G(`style='${kind}'; $('len').value='15'; makeEdit()`);
  await wait(100);
  return { pieces: G('P.segs.length'), total: +G('total()').toFixed(2) };
}

// everything that must be true of a timeline, whatever was done to it
export function problems() {
  return G(`(()=>{
    const bad=[],T=total(),ids=new Set();
    for(const g of[...P.segs,...P.layers]){
      if(ids.has(g.id))bad.push('id used twice '+g.id);ids.add(g.id);
      if(!(g.dur>0)||!isFinite(g.dur))bad.push('length '+g.dur);
      if(!(g.in>=-1e-6))bad.push('start in footage '+g.in);
      if(g.mid&&!media.has(g.mid))bad.push('missing media '+g.mid)}
    for(const g of P.segs){const m=media.get(g.mid);if(m&&!m.kind&&!g.hold&&!CURVE[g.fx]&&g.in+g.dur*g.speed>m.dur+.06)bad.push('piece runs '+(g.in+g.dur*g.speed-m.dur).toFixed(2)+' s past its footage')}
    for(const g of P.layers){
      if(!(g.at>=-1e-6)||T&&g.at>T)bad.push('starts outside the video at '+g.at);
      if(clash(g,g.row))bad.push('two things overlap on '+g.lane+g.row)}
    return bad})()`);
}

export function basics() {
  const pieces = () => G('P.segs.length'), shape = () => G('JSON.stringify(P.segs)');
  G(`sel=null; now=starts()[0]+P.segs[0].dur/2`);
  const before = pieces(), start = shape();
  G('splitHere()'); const split = pieces();
  G('dupSel()'); const dup = pieces();
  G('removeSel()'); const del = pieces(), end = shape();
  G('step(past,future); step(past,future); step(past,future)');
  const undone = shape() === start;
  G('step(future,past); step(future,past); step(future,past)');
  return { before, split, dup, del, undone, redone: shape() === end };
}

export function words() {
  G('now=1; addText(); closeSheet()');
  return G("P.layers.filter(g=>g.lane==='t').length");
}

// many edits in a row, in an order that depends only on the seed, checked after each one
export function fuzz(seed, times) {
  const r = G('rng')(seed), pick = list => list[Math.floor(r() * list.length)], done = [];
  const acts = {
    split: 'splitHere()', del: 'removeSel()', dup: 'dupSel()', trimStart: 'trimHere(true)', trimEnd: 'trimHere(false)',
    freeze: 'freezeHere()', mark: 'markHere()', left: 'moveSel(-1)', right: 'moveSel(1)', text: 'addText(); closeSheet()',
    undo: 'step(past,future)', redo: 'step(future,past)',
  };
  const names = Object.keys(acts);
  for (let i = 0; i < times; i++) {
    if (!G('P.segs.length') || G('P.segs.length') > 150) G("style='beat'; makeEdit()");
    const ids = G('[...P.segs,...P.layers].map(g=>g.id)'), name = pick(names);
    G(`sel=${JSON.stringify(pick(ids) ?? null)}; now=${r()}*total()`);
    done.push(name);
    try { G(acts[name]); } catch (e) { return { bad: `edit ${i} (${done.slice(-6).join(', ')}) threw ${e.message}` }; }
    const bad = problems();
    if (bad.length) return { bad: `after edit ${i} (${done.slice(-6).join(', ')}): ${bad.slice(0, 3).join('; ')}` };
  }
  return {};
}

export async function exportIt() {
  G("choice.size='720'; choice.fps='30'; choice.codec='h264'");
  const want = G('total()'), out = await G('exportVideo(()=>{})');
  const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(out.blob);
  await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('the MP4 will not load')); });
  const result = { w: v.videoWidth, h: v.videoHeight, dur: v.duration, want };
  const c = document.createElement('canvas'); c.width = c.height = 8;
  const x = c.getContext('2d', { willReadFrequently: true });
  await new Promise(r => { v.onseeked = r; v.currentTime = v.duration / 2; });
  x.drawImage(v, 0, 0, 8, 8);
  result.bright = Math.max(...x.getImageData(0, 0, 8, 8).data.filter((_, i) => i % 4 !== 3));
  const audio = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await out.blob.arrayBuffer());
  result.peak = audio.getChannelData(0).reduce((p, s) => Math.max(p, Math.abs(s)), 0);
  v.currentTime = 0; await v.play(); await wait(700);
  result.plays = v.currentTime > .2; v.pause();
  return result;
}

const shapeOf = () => G(`JSON.stringify([P.segs.map(g=>[g.mid,+g.dur.toFixed(3),+g.in.toFixed(3)]),P.layers.map(g=>[g.lane,g.row,+g.at.toFixed(3),+g.dur.toFixed(3),g.text])])`);

export async function saved() {
  G('dirty=true'); await G('save()');
  await until(() => G("$('saved').textContent") === 'Saved', 'the save');
  return { pid: G('pid'), shape: shapeOf() };
}

export async function reopened() {
  await until(() => G('opened&&!opening&&!waking'), 'the project to open');
  return shapeOf();
}
