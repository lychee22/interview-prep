from pathlib import Path
p=Path('src/index.css')
s=p.read_text(encoding='utf-8')
s=s.replace('min-height: 296.8mm;', 'min-height: 290mm;', 1)
p.write_text(s, encoding='utf-8')
print('updated')