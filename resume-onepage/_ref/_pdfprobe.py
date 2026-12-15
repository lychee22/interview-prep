import re
import sys
import zlib

# Inspect an Edge/Skia-produced PDF: per page, list 14pt heading positions, text lines with
# font size / y (top-left origin: y = Tm y * 0.24 in CSS px), and image draws.
data = open(sys.argv[1], 'rb').read()
cm_scale = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0

objs = {}
for m in re.finditer(rb'(\d+) 0 obj(.*?)endobj', data, re.S):
    objs[int(m.group(1))] = m.group(2)
pages = [n for n, b in objs.items() if re.search(rb'/Type\s*/Page[\s/>]', b)]


def stream_of(n):
    b = objs.get(n, b'')
    m = re.search(rb'stream\r?\n(.*?)\r?\nendstream', b, re.S)
    if not m:
        return None
    raw = m.group(1)
    try:
        return zlib.decompress(raw)
    except Exception:
        return raw


for p in pages:
    b = objs[p]
    c = re.search(rb'/Contents\s+(\d+) 0 R', b)
    mbox = re.search(rb'/MediaBox\s*\[([^\]]+)\]', b)
    print(f'=== page {p}: MediaBox={mbox.group(1).decode() if mbox else None} contents={c.group(1).decode() if c else None}')
    if not c:
        continue
    dec = stream_of(int(c.group(1)))
    s = dec.decode('latin1')
    # Top-level cm scale (first "cm" after stream start)
    top = re.match(r'\.?\d*\.?\d+ 0 0 -\.?\d*\.?\d+ 0 \d+\.?\d* cm', s)
    print('  top cm:', top.group(0) if top else None)
    # Walk through, tracking current font size and the inner cm scale
    cur_size = None
    inner_scale = None
    lines = []
    for tok in re.finditer(r'/(F\d+) ([\d.]+) Tf|q\s*$|(\d+\.?\d*) 0 0 (\d+\.?\d*) (\d+\.?\d*) (\d+\.?\d*) cm|1 0 0 -1 (\d+\.?\d*) (\d+\.?\d*) Tm|<([0-9A-Fa-f]+)> Tj|(\[[^\]]*\]) TJ|Q', s, re.M):
        if tok.group(1):
            cur_size = float(tok.group(2))
        elif tok.group(3):
            inner_scale = float(tok.group(3))
        elif tok.group(6):
            x, y = float(tok.group(6)), float(tok.group(7))
            pending = (x, y, cur_size)
        elif tok.group(8) or tok.group(9):
            pass
    # Simpler: pair "Tf / Tm / Tj" triples sequentially
    pending = None
    size = None
    scale = None
    for tok in re.finditer(r'/(F\d+) ([\d.]+) Tf|([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm|1 0 0 -1 ([\d.]+) ([\d.]+) Tm|<([0-9A-Fa-f]+)> Tj', s):
        if tok.group(1):
            size = float(tok.group(2))
        elif tok.group(3):
            scale = float(tok.group(3))
        elif tok.group(7):
            pending = (float(tok.group(7)), float(tok.group(8)), size)
        elif tok.group(9) and pending:
            x, y, sz = pending
            lines.append((y * (scale or 1), x * (scale or 1), sz, len(tok.group(9)) // 4))
            pending = None
    print('  text runs:', len(lines))
    for y, x, sz, n in lines[:200]:
        print(f'   y={y:7.1f} x={x:6.1f} size={sz} glyphs={n}')
