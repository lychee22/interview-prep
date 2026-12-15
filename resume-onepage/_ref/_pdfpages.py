import re
import sys
import zlib

# Render check for an Edge-produced PDF: report page boxes, and whether any content stream
# uses a y offset that would place content off-page (we only need page count + MediaBox).
data = open(sys.argv[1], 'rb').read()
objs = {}
for m in re.finditer(rb'(\d+) 0 obj(.*?)endobj', data, re.S):
    objs[int(m.group(1))] = m.group(2)
pages = []
for n, b in objs.items():
    if re.search(rb'/Type\s*/Page[\s/>]', b):
        mbox = re.search(rb'/MediaBox\s*\[([^\]]+)\]', b)
        pages.append((n, mbox.group(1).decode() if mbox else '?'))
print('pages:', pages)
print('count /Type /Page:', len(re.findall(rb'/Type\s*/Page[\s/>]', data)))
print('Count /Type /Pages:', len(re.findall(rb'/Type\s*/Pages', data)))
