"""Puts Scrublane's icon, manifest, name and version in a Windows resource object (.syso), which the Go linker adds to Scrublane.exe.
Use: resource.py out.syso 16.png 24.png ... (named by size)"""
import os, struct, sys
VERSION = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "version.txt")).read().strip()
A, B, C = map(int, VERSION.split("."))
SIZES = [int(os.path.splitext(os.path.basename(p))[0]) for p in sys.argv[2:]]
pics = [open(p, "rb").read() for p in sys.argv[2:]]
group = struct.pack("<HHH", 0, 1, len(SIZES)) + b"".join(struct.pack("<BBBBHHIH", n % 256, n % 256, 0, 0, 1, 32, len(p), i + 1) for i, (n, p) in enumerate(zip(SIZES, pics)))
manifest = b'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0"><trustInfo xmlns="urn:schemas-microsoft-com:asm.v3"><security><requestedPrivileges><requestedExecutionLevel level="asInvoker" uiAccess="false"/></requestedPrivileges></security></trustInfo><application xmlns="urn:schemas-microsoft-com:asm.v3"><windowsSettings><dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2</dpiAwareness></windowsSettings></application></assembly>'''
def part(key, value=b"", kids=b"", text=0, size=None):  # one piece of the version details, padded to 4 bytes
    pad = lambda b: b + b"\0" * (-len(b) % 4)
    b = pad(struct.pack("<HHH", 0, len(value) if size is None else size, text) + (key + "\0").encode("utf-16le")) + value
    b = (pad(b) if kids else b) + kids
    return pad(struct.pack("<H", len(b)) + b[2:])
words = {"CompanyName": "Scrublane", "FileDescription": "Scrublane", "FileVersion": VERSION, "InternalName": "Scrublane", "OriginalFilename": "Scrublane.exe", "ProductName": "Scrublane", "ProductVersion": VERSION}
texts = b"".join(part(k, (v + "\0").encode("utf-16le"), text=1, size=len(v) + 1) for k, v in words.items())
fixed = struct.pack("<13I", 0xFEEF04BD, 0x10000, A << 16 | B, C << 16, A << 16 | B, C << 16, 0x3F, 0, 0x40004, 1, 0, 0, 0)
version = part("VS_VERSION_INFO", fixed, part("StringFileInfo", kids=part("040904B0", kids=texts, text=1), text=1) + part("VarFileInfo", kids=part("Translation", struct.pack("<HH", 0x409, 1200)), text=1))
tree = {3: {i + 1: p for i, p in enumerate(pics)}, 14: {1: group}, 16: {1: version}, 24: {1: manifest}}
# Three directory levels (type, id, language), then the data entries, then the data.
leaves = [(t, i, d) for t in tree for i, d in tree[t].items()]
l1 = 16 + 8 * len(tree); l2 = sum(16 + 8 * len(v) for v in tree.values()); l3 = 24 * len(leaves)
head = lambda n: struct.pack("<IIHHHH", 0, 0, 0, 0, 0, n)
out = head(len(tree)); at = l1
for t in tree:
    out += struct.pack("<II", t, 0x80000000 | at); at += 16 + 8 * len(tree[t])
k = 0
for t in tree:
    out += head(len(tree[t]))
    for i in tree[t]:
        out += struct.pack("<II", i, 0x80000000 | (l1 + l2 + 24 * k)); k += 1
e0 = l1 + l2 + l3
for k in range(len(leaves)): out += head(1) + struct.pack("<II", 0x409, e0 + 16 * k)
pos = e0 + 16 * len(leaves); blob = b""; relocs = []
for k, (_, _, d) in enumerate(leaves):
    relocs.append(e0 + 16 * k); out += struct.pack("<IIII", pos + len(blob), len(d), 0, 0); blob += d + b"\0" * (-len(d) % 8)
out += blob
rel = b"".join(struct.pack("<IIH", r, 0, 3) for r in relocs)  # IMAGE_REL_AMD64_ADDR32NB
coff = struct.pack("<HHIIIHH", 0x8664, 1, 0, 60 + len(out) + len(rel), 1, 0, 0)
coff += struct.pack("<8sIIIIIIHHI", b".rsrc", 0, 0, len(out), 60, 60 + len(out), 0, len(relocs), 0, 0x40000040)
coff += out + rel + struct.pack("<8sIhHBB", b".rsrc", 0, 1, 0, 3, 0) + struct.pack("<I", 4)
open(sys.argv[1], "wb").write(coff)
