import re
import sys
import zlib

# List image XObjects (object number, size, color space) and the page-1 resource XObject map.
data = open(sys.argv[1], 'rb').read()
objs = {}
for m in re.finditer(rb'(\d+) 0 obj(.*?)endobj', data, re.S):
    objs[int(m.group(1))] = m.group(2)
for n, b in objs.items():
    if re.search(rb'/Subtype\s*/Image', b):
        w = re.search(rb'/Width\s+(\d+)', b)
        h = re.search(rb'/Height\s+(\d+)', b)
        cs = re.search(rb'/ColorSpace\s*/(\w+)', b)
        print('image obj', n, 'W', w.group(1).decode() if w else '?', 'H', h.group(1).decode() if h else '?',
              'CS', cs.group(1).decode() if cs else '?', 'dictlen', len(b))
b = objs[2]
print(b[:700].decode('latin1'))
