#!/usr/bin/env python3
"""Makes the website in docs/ out of home.html and about.html. Same homepage, but it ends in downloads instead of opening the editor.
Run it after changing one of those pages or building the apps:  python3 apps/site.py owner/repository"""
import os, re, sys

TOP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
if len(sys.argv) != 2 or not re.fullmatch(r'[\w-]+/[\w.-]+', sys.argv[1]): sys.exit(__doc__)
REPO = sys.argv[1]; OWNER, NAME = REPO.split('/')
SITE = f'https://{OWNER.lower()}.github.io/{NAME}/'; FILES = f'https://github.com/{REPO}/releases/latest/download/'

def read(p):
    with open(os.path.join(TOP, p), encoding='utf-8') as f: return f.read()
def write(p, s):
    with open(os.path.join(TOP, 'docs', p), 'w', encoding='utf-8') as f: f.write(s)
def change(s, *pairs):
    for a, b in pairs:
        if s.count(a) != 1: sys.exit(f'{s.count(a)} times instead of once: {a[:90]}')
        s = s.replace(a, b)
    return s
def size(name):
    n = os.path.getsize(os.path.join(TOP, 'apps', name)) / 1e6
    return f'{n:.1f} MB' if n >= 1 else f'{n * 1000:.0f} KB'

def get(key, label, name, needs):
    return f'<li><a class="get" data-for="{key}" href="{FILES}{name}">Download for {label}</a><span>{name.split(".")[-1].upper()}, {size(name)}<br>{needs}</span></li>'

DOWNLOADS = '<p id="ios" hidden>There is no iPhone or iPad app yet. Open this page on a computer to get Scrublane.</p><ul id="gets">' + get('mac', 'Mac', 'Scrublane.dmg', 'macOS 13 or newer') + get('windows', 'Windows', 'Scrublane.exe', '64-bit, test version') + get('android', 'Android', 'Scrublane.apk', 'Android 10 or newer, test version') + '</ul>'

INSTALL = f'''<section id="install">
  <h2>Opening it the first time</h2>
  <p class="lead">Scrublane is free and has no paid signature yet, so your device asks if you trust it. Later versions can ask again.</p>
  <div class="ways">
    <div data-for="mac"><h3>Mac</h3><ol><li>Open the DMG and drag Scrublane to Applications.</li><li>Open Scrublane. When the Mac stops it, press Done.</li><li>Go to System Settings, then Privacy &amp; Security, and press Open Anyway.</li></ol><p>Needs Google Chrome or Microsoft Edge.</p></div>
    <div data-for="windows"><h3>Windows</h3><ol><li>Open Scrublane.exe. There is nothing to install.</li><li>If a blue window appears, press More info.</li><li>Press Run anyway.</li></ol><p>Uses Microsoft Edge, which Windows already has.</p></div>
    <div data-for="android"><h3>Android</h3><ol><li>Open the APK from your downloads.</li><li>Allow your browser to install apps when Android asks.</li><li>Go back and press Install.</li></ol><p>The app can't use the internet at all.</p></div>
  </div>
  <p class="lead">Every download has the whole editor in it, with a page that keeps all your projects. You can read <a href="https://github.com/{REPO}">all the code on GitHub</a>.</p>
</section>
'''

STYLE = '''
/* only on the website: the downloads */
#dawn{height:auto;min-height:max(100vh,760px)}
#gets{list-style:none;padding:0;margin:32px 0 0;display:flex;flex-wrap:wrap;gap:16px 24px}
#gets li{display:flex;flex-direction:column;gap:8px;font-size:15px;line-height:1.4;max-width:250px}#gets span{color:#33415f}
.get{align-self:flex-start;background:var(--navy);color:var(--cream);text-decoration:none;font-size:18px;font-weight:500;line-height:24px;border-radius:8px;padding:12px 24px;transition:background .16s,transform .16s}
.get:hover{background:var(--navy3)}.get:active{transform:scale(.97)}.get.mine{background:var(--coral);color:var(--navy)}.get.mine:hover{background:var(--coral2)}
#ios{margin-top:24px;max-width:28em;font-size:18px}
#install{position:relative;z-index:6;background:var(--navy);padding:clamp(72px,11vh,120px) var(--pad)}
#install h2{font-size:clamp(34px,4vw,56px)}#install .lead{color:var(--dim);max-width:36em;margin-top:16px}#install a{color:var(--cream);text-underline-offset:3px}
.ways{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(24px,4vw,56px);margin:40px 0}
.ways>div{border-top:1px solid #f4ede040;padding-top:20px}
#real{display:block;width:100%;height:auto;margin-top:clamp(32px,5vh,56px);border-radius:8px}
.ways h3{font-size:26px;font-weight:400;letter-spacing:-.02em;margin-bottom:12px}.ways ol{padding-left:1.2em}.ways li+li{margin-top:8px}.ways p{color:var(--dim);margin-top:16px;font-size:16px}
@media(max-width:860px){.ways{grid-template-columns:1fr}#gets{gap:16px}#gets li{max-width:none;gap:4px}#dawn{min-height:max(100vh,820px)}}
</style>'''

DEVICE = '''/* the download for this device comes first, in coral */
{const ua=navigator.userAgent,ipad=/Mac/.test(ua)&&navigator.maxTouchPoints>1,mine=/iPhone|iPad|iPod/.test(ua)||ipad?'ios':/Android/.test(ua)?'android':/Windows/.test(ua)?'windows':/Mac/.test(ua)?'mac':'';
if(mine==='ios'){$('ios').hidden=false;if(innerWidth<861)$('dawn').style.minHeight='960px'} // the extra line needs room above the mountains
for(const box of[$('gets'),document.querySelector('.ways')]){const e=[...box.children].find(e=>e.matches(`[data-for=${mine||'x'}]`)||e.querySelector(`[data-for=${mine||'x'}]`));if(e)box.prepend(e)}
const a=document.querySelector(`.get[data-for=${mine||'x'}]`);if(a)a.classList.add('mine')}
</script>
</body>'''

home = read('home.html')
home, n = re.subn(r'<script>\n// after the first visit[\s\S]*?</script>', '<script>const skip=false</script>', home)
if n != 1: sys.exit('the part that skips the intro was not found')
home = change(home,
    ('<link rel="icon" href="data:,">', f'<link rel="icon" href="icon.png">\n<link rel="canonical" href="{SITE}">\n<meta property="og:title" content="Scrublane: drop your clips, get the edit">\n<meta property="og:description" content="A free video editor that finds the beat, picks the best moments and cuts your clips for you.">\n<meta property="og:image" content="{SITE}editor.png">\n<meta property="og:url" content="{SITE}">\n<meta property="og:type" content="website">\n<meta name="twitter:card" content="summary_large_image">'),
    ('<a class="open" href="projects.html">Open Scrublane</a></nav>', '<a class="open" href="#get">Download</a></nav>'),
    ('<section id="dawn">', '<section id="dawn"><span id="get"></span>'),
    ('<a class="open" href="projects.html">Open Scrublane</a></div>\n</section>\n', DOWNLOADS + '</div>\n</section>\n' + INSTALL),
    ('then export in up to 4K.</p>', 'then export in up to 4K.</p>\n  <img id="real" src="editor.png" width="1440" height="860" loading="lazy" alt="The Scrublane editor, with clips on the left, the video in the middle and the timeline below">'),
    ('Scrublane runs right here.', 'Scrublane runs on your own computer or phone.'),
    ('\n</style>', STYLE), ('</script>\n</body>', DEVICE))
about = change(read('about.html'), ('<a href="projects.html">Your projects</a>', '<a href="index.html">Home</a>'),
    ('<h2>Names of others</h2>', f'<h2>Contact</h2>\n<p>Questions, a problem, or something here that belongs to you? <a href="https://github.com/{REPO}/issues">Write it on GitHub</a>. Everyone can read what you write there, so leave out private details.</p>\n\n<h2>Names of others</h2>'), ('\n</style>', '\nmain a{color:var(--words);text-underline-offset:3px}\n</style>'))
for name, page in (('index', home), ('about', about)):
    if 'projects.html' in page: sys.exit(f'{name} still opens the editor')
    write(name + '.html', page)
write('.nojekyll', '')
print('made', SITE)
