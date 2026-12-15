import re
import sys
import zlib

sys.path.insert(0, __file__.rsplit('\\', 1)[0] if '__file__' in globals() else '.')
from _pdfobj import load_objects, stream_of  # noqa: E402

# Extract text with positions from a Type0/Identity-H PDF produced by Skia (Edge printToPDF).
# Each text run: font size, x, y (top-left origin, CSS px = pt * 96/72), unicode string.
data = open(sys.argv[1], 'rb').read()
out_path = sys.argv[2] if len(sys.argv) > 2 else None
objs = load_objects(data)

# Build cid->unicode maps from ToUnicode CMaps
cmaps = {}
for fn, b in objs.items():
    m = re.search(rb'/ToUnicode\s+(\d+) 0 R', b)
    if not m:
        continue
    dec = stream_of(objs, int(m.group(1)))
    if not dec:
        continue
    s = dec.decode('latin1')
    mp = {}
    for bf in re.finditer(r'beginbfchar(.*?)endbfchar', s, re.S):
        for a, c in re.findall(r'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', bf.group(1)):
            mp[int(a, 16)] = bytes.fromhex(c).decode('utf-16-be', 'replace')
    for br in re.finditer(r'beginbfrange(.*?)endbfrange', s, re.S):
        body = br.group(1)
        for a, c_, d in re.findall(r'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', body):
            lo, hi, st = int(a, 16), int(c_, 16), int(d, 16)
            for i in range(hi - lo + 1):
                mp[lo + i] = chr(st + i)
        for a, arr in re.findall(r'<([0-9A-Fa-f]+)>\s*\[([^\]]*)\]', body):
            lo = int(a, 16)
            for i, c in enumerate(re.findall(r'<([0-9A-Fa-f]+)>', arr)):
                mp[lo + i] = bytes.fromhex(c).decode('utf-16-be', 'replace')
    cmaps[fn] = mp

# Font resource name -> (cid map) per page: /Font <</F8 8 0 R ...>>
def font_map(page_body):
    fm = {}
    for name, num in re.findall(rb'/(F\d+)\s+(\d+) 0 R', page_body):
        fm[name.decode()] = int(num)
    return fm


def decode(hexstr, cmap):
    bs = bytes.fromhex(hexstr)
    out = []
    for i in range(0, len(bs) - 1, 2):
        cid = (bs[i] << 8) | bs[i + 1]
        out.append(cmap.get(cid, '\ufffd'))
    return ''.join(out)


def page_runs(page_num):
    b = objs[page_num]
    c = re.search(rb'/Contents\s+(\d+) 0 R', b)
    dec = stream_of(objs, int(c.group(1)))
    s = dec.decode('latin1')
    fm = font_map(b)
    # content may reference an XObject Form (Skia often emits the page as a single form)
    runs = []
    size = None
    x = y = 0.0
    cm = (1, 0, 0, 1, 0, 0)  # a b c d e f
    stack = []
    font = None
    tokens = re.finditer(
        r'/(F\d+) ([\d.]+) Tf'
        r'|(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) cm'
        r'|q|Q'
        r'|1 0 0 -1 (-?[\d.]+) (-?[\d.]+) Tm'
        r'|(-?[\d.]+) (-?[\d.]+) Td'
        r'|<([0-9A-Fa-f\s]+)> Tj'
        r'|\[((?:<[0-9A-Fa-f\s]+>|[^\]])*)\] TJ'
        r'|/(X\d+) Do', s)
    for t in tokens:
        if t.group(1):
            font = t.group(1); size = float(t.group(2))
        elif t.group(3):
            stack.append(cm)
            a, bb, cc, d, e, f = (float(t.group(i)) for i in range(3, 9))
            cm = mul(cm, (a, bb, cc, d, e, f))
        elif t.group(0) == 'Q' and stack:
            cm = stack.pop()
        elif t.group(9):
            x, y = float(t.group(9)), float(t.group(10))
        elif t.group(11):
            x += float(t.group(11)); y += float(t.group(12))
        elif t.group(13) or t.group(14):
            hx = t.group(13) if t.group(13) else ''.join(re.findall(r'<([0-9A-Fa-f\s]+)>', t.group(14)))
            cmap = cmaps.get(fm.get(font), {})
            txt = decode(re.sub(r'\s', '', hx), cmap)
            # apply CTM
            X = cm[0] * x + cm[2] * y + cm[4]
            Y = cm[1] * x + cm[3] * y + cm[5]
            runs.append((round(Y, 2), round(X, 2), round(size * cm[3], 2), txt))
    return runs


def mul(m1, m2):
    a1, b1, c1, d1, e1, f1 = m1
    a2, b2, c2, d2, e2, f2 = m2
    return (a1 * a2 + b1 * c2, a1 * b2 + b1 * d2, c1 * a2 + d1 * c2, c1 * b2 + d1 * d2, e1 * a2 + f1 * c2 + e1, e1 * b2 + f1 * d2 + f1)


pages = [n for n, b in objs.items() if re.search(rb'/Type\s*/Page[\s/>]', b)]
order = []
for n, b in objs.items():
    if re.search(rb'/Type\s*/Pages', b):
        kids = re.search(rb'/Kids\s*\[([^\]]+)\]', b)
        if kids:
            order = [int(k) for k in re.findall(rb'(\d+) 0 R', kids.group(1))]
if not order:
    order = sorted(pages)

lines = []
for pi, p in enumerate(order, 1):
    lines.append(f'===== PAGE {pi} (obj {p}) =====')
    runs = page_runs(p)
    # merge runs on the same baseline in reading order
    runs.sort(key=lambda r: (round(r[0]), r[1]))
    cur_y = None
    buf = None
    for Y, X, sz, txt in runs:
        if cur_y is None or abs(Y - cur_y) > 1.0:
            if buf is not None:
                lines.append(buf)
            cur_y = Y
            buf = f'y={Y:7.2f} x={X:6.2f} size={sz:5.1f} | {txt}'
        else:
            buf += txt
    if buf is not None:
        lines.append(buf)
    print(f'page {pi}: {len(runs)} text runs', file=sys.stderr)

text = '\n'.join(lines)
if out_path:
    open(out_path, 'w', encoding='utf-8').write(text)
    print('written', out_path, len(text), 'chars', file=sys.stderr)
else:
    print(text)
