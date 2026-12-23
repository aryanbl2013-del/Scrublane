# Puts both engines in one file that a page can load: hear.js
import base64, gzip, json, sys
out, *kinds = sys.argv[1:]
def pack(path): return base64.b64encode(gzip.compress(open(path, 'rb').read(), 9, mtime=0)).decode()
o = {k.split('=')[0]: {'js': pack(k.split('=')[1] + '/hear.js'), 'wasm': pack(k.split('=')[1] + '/hear.wasm')} for k in kinds}
open(out, 'w').write('// Speech recognition for captions: whisper.cpp 1.9.6, MIT license, Copyright (c) 2023-2026 The ggml authors. Made by apps/hear/build.sh, see about.html for the licenses.\n'
                     'self.HEAR=' + json.dumps(o, separators=(',', ':')) + ';\n')
