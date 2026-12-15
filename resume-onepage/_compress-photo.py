import base64, re, io
from PIL import Image

src = 'resume-output/刘丽芝-前端开发工程师-AIAgent方向-2026.11.05.html'
html = open(src, encoding='utf-8').read()
m = re.search(r'<img class="profile-photo"[^>]*src="data:image/jpeg;base64,([^"]+)"', html)
if not m:
    raise SystemExit('photo not found')
raw = base64.b64decode(m.group(1))
img = Image.open(io.BytesIO(raw))
print('original:', img.size, img.mode)
w = 620
h = round(img.height * w / img.width)
img = img.convert('RGB').resize((w, h), Image.LANCZOS)
buf = io.BytesIO()
img.save(buf, 'JPEG', quality=85, optimize=True)
data = buf.getvalue()
print('compressed:', (w, h), len(data), 'bytes')
open('resume-onepage/_photo.b64', 'w').write(base64.b64encode(data).decode())
