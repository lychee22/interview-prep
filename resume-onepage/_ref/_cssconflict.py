import re, sys
css = open('resume-onepage/_ref-style.css', encoding='utf-8').read()
html = open('resume-onepage/刘丽芝-前端开发工程师-单页简历.html', encoding='utf-8').read()
i = html.find('/* ========== 简历工坊 #/export 版式复刻')
j = html.find('</style>', i)
orig = html[i:j]
mine = set(re.findall(r'\.([a-z][a-z0-9-]*)', css))
sels = set()
# Split on rules: selector text is everything before '{' since the previous '}' or start
pos = 0
for m in re.finditer(r'\{', orig):
    sel = orig[pos:m.start()]
    # strip possible body of previous @media etc.
    sel = sel.rsplit('}', 1)[-1]
    pos = m.end()
    for part in sel.split(','):
        part = part.strip()
        if not part or part.startswith('@') or part.startswith('/*'):
            continue
        cls = re.findall(r'\.([A-Za-z][A-Za-z0-9_-]*)', part)
        if cls and all(c in mine for c in cls):
            sels.add(part)
print('\n'.join(sorted(sels)))
print('--- count:', len(sels))
