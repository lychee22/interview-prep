import re
import sys
import zlib

# Parse a PDF that stores objects inside /ObjStm object streams (PDF 1.5+ xref streams).
# Produces a flat dict {objnum: body} with streams left as raw bytes (decompressed on demand).
data = open(sys.argv[1], 'rb').read()


def load_objects(data):
    objs = {}
    # Regular objects (outside object streams)
    for m in re.finditer(rb'(?<![0-9])(\d+) 0 obj(.*?)endobj', data, re.S):
        objs[int(m.group(1))] = m.group(2)
    # Object streams
    for n, b in list(objs.items()):
        if not re.search(rb'/Type\s*/ObjStm', b):
            continue
        m = re.search(rb'stream\r?\n(.*?)\r?\nendstream', b, re.S)
        if not m:
            continue
        try:
            dec = zlib.decompress(m.group(1))
        except Exception as e:
            print('objstm', n, 'decompress failed', e, file=sys.stderr)
            continue
        count = int(re.search(rb'/N\s+(\d+)', b).group(1))
        first = int(re.search(rb'/First\s+(\d+)', b).group(1))
        hdr = dec[:first].split()
        nums = [int(x) for x in hdr]
        for i in range(count):
            objnum = nums[2 * i]
            off = nums[2 * i + 1]
            end = nums[2 * i + 3] if i + 1 < count else len(dec) - first
            objs[objnum] = dec[first + off:first + end].strip(b'\n')
    return objs


def stream_of(objs, n):
    b = objs.get(n, b'')
    m = re.search(rb'stream\r?\n(.*?)\r?\nendstream', b, re.S)
    if not m:
        return None
    raw = m.group(1)
    try:
        return zlib.decompress(raw)
    except Exception:
        return raw


if __name__ == '__main__':
    objs = load_objects(data)
    print('objects:', len(objs))
    pages = [n for n, b in objs.items() if re.search(rb'/Type\s*/Page[\s/>]', b)]
    print('pages:', len(pages), pages)
    for p in pages:
        b = objs[p]
        mbox = re.search(rb'/MediaBox\s*\[([^\]]+)\]', b)
        c = re.search(rb'/Contents\s+(\d+) 0 R', b)
        print(f'  page {p}: MediaBox={mbox.group(1).decode() if mbox else None} contents={c.group(1).decode() if c else None}')
    fonts = {}
    for n, b in objs.items():
        if re.search(rb'/Type\s*/Font', b):
            bf = re.search(rb'/BaseFont\s*/([\w+,-]+)', b)
            enc = re.search(rb'/Encoding\s*/(\w+)', b)
            tu = re.search(rb'/ToUnicode\s+(\d+) 0 R', b)
            st = re.search(rb'/Subtype\s*/(\w+)', b)
            fonts[n] = (st.group(1).decode() if st else '?', bf.group(1).decode() if bf else '?', enc.group(1).decode() if enc else '-', tu.group(1).decode() if tu else '-')
    for n, f in sorted(fonts.items()):
        print('  font', n, f)
    print('images:', sum(1 for n, b in objs.items() if re.search(rb'/Subtype\s*/Image', b)))
    for n, b in objs.items():
        if re.search(rb'/Producer', b) or re.search(rb'/Creator', b):
            pr = re.search(rb'/Producer\s*\(([^)]*)\)', b)
            cr = re.search(rb'/Creator\s*\(([^)]*)\)', b)
            print('  info', n, 'Producer=', pr.group(1) if pr else None, 'Creator=', cr.group(1) if cr else None)
