// Editor tests. Runs the real pages in headless Chrome and drives them.
//   node apps/test/run.mjs            all tests
//   node apps/test/run.mjs --seed 7   another round of random edits
// Needs Node 22 or newer and Google Chrome (set CHROME to use another path). Nothing is downloaded,
// and every clip and song used here is made on the spot. PAGES points at another copy of the pages.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(process.env.PAGES || join(HERE, '../..'));
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SEED = +(process.argv[process.argv.indexOf('--seed') + 1] || 0) || 1;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8' };

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path === '/__test.js' ? join(HERE, 'in-page.js') : resolve(ROOT, '.' + path);
  if (path !== '/__test.js' && !file.startsWith(ROOT + sep)) return res.writeHead(403).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[file.split('.').pop()] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

if (!existsSync(CHROME)) { console.error(`Chrome not found at ${CHROME}. Set CHROME to its path.`); process.exit(2); }
const profile = await mkdtemp(join(tmpdir(), 'scrublane-test-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
  '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });

let ws, nextId = 0;
const waiting = new Map(), errors = [];
async function connect() {
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    try { port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; } catch { await sleep(100); }
  }
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const done = waiting.get(m.id);
      if (typeof done === 'function') done(m);
      return;
    }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
  };
  await send('Runtime.enable');
  await send('Page.enable');
}
const send = (method, params = {}) => new Promise((ok, no) => {
  const id = ++nextId;
  waiting.set(id, m => { waiting.delete(id); m.error ? no(new Error(m.error.message)) : ok(m.result); });
  ws.send(JSON.stringify({ id, method, params }));
});
async function run(expression, ms = 120000) {
  const r = await Promise.race([send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
    sleep(ms).then(() => { throw new Error('timed out: ' + expression.slice(0, 80)); })]);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function open(page) {
  await send('Page.navigate', { url: BASE + page });
  await sleep(200);
  for (let i = 0; i < 100; i++) {
    if (await run('document.readyState') === 'complete') break;
    await sleep(100);
  }
  await sleep(500);
}
const helpers = () => run("import('/__test.js').then(m=>{window.T=m})");

let failed = 0, passed = 0;
async function test(name, fn) {
  const from = errors.length;
  try {
    await fn();
    if (errors.length > from) throw new Error('page errors: ' + errors.slice(from).join(' | ').slice(0, 600));
    passed++; console.log('ok   ' + name);
  } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 4).join('\n     ')); }
}
const expect = (ok, what) => { if (!ok) throw new Error(what); };
const sound = async () => { const bad = await run('T.problems()'); expect(!bad.length, bad.slice(0, 5).join('; ')); };

try {
  await connect();
  for (const page of ['home.html', 'projects.html', 'about.html', 'index.html'])
    await test(`${page} opens without errors`, async () => { await open(page); });
  await helpers();

  await test('import videos, a talking video and a song', async () => {
    const r = await run('T.load()');
    expect(r.ready === 3, `${r.ready} of 3 videos ready`);
    expect(Math.abs(r.bpm - 120) < 2 || Math.abs(r.bpm - 60) < 1, `song counted at ${r.bpm} BPM`);
  });

  for (const kind of ['beat', 'hype', 'cinematic', 'highlights', 'talking', 'whole'])
    await test(`auto edit: ${kind}`, async () => {
      const r = await run(`T.make('${kind}')`);
      expect(r.pieces > 0 && r.total > 1, `${r.pieces} pieces, ${r.total} s`);
      await sound();
    });

  await test('split, duplicate, delete, then undo and redo', async () => {
    const r = await run('T.basics()');
    expect(r.split === r.before + 1, 'split did not add a piece');
    expect(r.dup === r.split + 1, 'duplicate did not add a piece');
    expect(r.del === r.dup - 1, 'delete did not remove a piece');
    expect(r.undone, 'undo did not bring the edit back');
    expect(r.redone, 'redo did not repeat the changes');
    await sound();
  });

  await test('add text on top', async () => {
    const r = await run('T.words()');
    expect(r === 1, 'the text was not added');
    await sound();
  });

  await test(`2000 random edits keep the timeline valid (seed ${SEED})`, async () => {
    const r = await run(`T.fuzz(${SEED},2000)`, 300000);
    expect(!r.bad, r.bad);
  });

  await test('export makes a playable MP4 of the right length', async () => {
    await run(`T.make('beat')`);
    const r = await run('T.exportIt()', 300000);
    expect(r.w === 720 && r.h === 1280, `size ${r.w}×${r.h}`);
    expect(Math.abs(r.dur - r.want) < .2, `length ${r.dur}, wanted ${r.want}`);
    expect(r.plays, 'the file does not play');
    expect(r.peak > .05, 'the sound is silent');
    expect(r.bright > 5, 'the picture is black');
  });

  await test('a saved project opens the same', async () => {
    const before = await run('T.saved()');
    await open('index.html?project=' + before.pid);
    await helpers();
    const after = await run('T.reopened()');
    expect(after === before.shape, 'the reopened timeline differs');
    await sound();
  });
} catch (e) {
  failed++; console.log('FAIL the test run stopped: ' + e.message);
} finally {
  ws?.close(); chrome.kill(); server.close();
  await sleep(500);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
