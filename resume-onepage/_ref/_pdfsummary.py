import re
import sys
import zlib

# Per-page summary of an Edge/Skia PDF: text y-ranges (CSS px, via Tm * scale), headings, and filled
# rectangles in the footer blue (#4183ff -> .2549 .5137 1).
data = open(sys.argv[1], 'rb').read()
objs = {}
for m in re.finditer(rb'(\d+) 0 obj(.*?)endobj', data, re.S):
    objs[int(m.group(1))] = m.group(2)
order = []
for n, b in objs.items():
    if re.search(rb'/Type\s*/Pages', b):
        kids = re.search(rb'/Kids\s*\[([^\]]+)\]', b)
        order = [int(k) for k in re.findall(rb'(\d+) 0 R', kids.group(1))]
        break

for idx, p in enumerate(order, 1):
    b = objs[p]
    c = re.search(rb'/Contents\s+(\d+) 0 R', b)
    dec = zlib.decompress(re.search(rb'stream\r?\n(.*?)\r?\nendstream', objs[int(c.group(1))], re.S).group(1)).decode('latin1')
    lines = dec.split('\n')
    scale = None
    tx = ty = 0.0
    size = None
    ys = []
    blue_rects = []
    cur_color = None
    for ln in lines:
        s = ln.strip()
        m = re.match(r'([\d.]+) 0 0 ([\d.]+) ([\d.]+) (-?[\d.]+) cm$', s)
        if m:
            scale = float(m.group(1)); tx = float(m.group(3)); ty = float(m.group(4)); continue
        m = re.match(r'/(F\d+) ([\d.]+) Tf$', s)
        if m:
            size = float(m.group(2)); continue
        m = re.match(r'1 0 0 -1 ([\d.]+) (-?[\d.]+) Tm$', s)
        if m:
            ys.append((size, float(m.group(1)), float(m.group(2)) - ty / scale)); continue
        if s.endswith(' rg'):
            cur_color = s
            continue
        m = re.match(r'(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+) re$', s)
        if m and cur_color and cur_color.startswith('.2549 .5137 1'):
            y = float(m.group(2)) - ty / scale
            blue_rects.append((round(float(m.group(1)), 1), round(y, 1), round(float(m.group(3)), 1), round(float(m.group(4)), 1)))
    body = sorted(set(round(t[2]) for t in ys if t[2] > 140))
    heads = [(t[0], round(t[2])) for t in ys if t[0] >= 14 and t[2] > 60]
    print(f'=== page {idx} (obj {p}): text runs={len(ys)}  body y-range={body[0] if body else None}..{body[-1] if body else None}  headings={heads}')
    print('   blue rects:', blue_rects)
