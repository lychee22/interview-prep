import sys, re, html, json, urllib.request, urllib.parse, ssl, gzip, io

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
HREF_RE = re.compile(r'href="(https?://[^"]+)"')
TITLE_RE = re.compile(r'<h3[^>]*>(.*?)</h3>', re.S)
TAG_RE = re.compile(r'<[^>]+>')

def fetch(url, timeout=30):
    ctx = ssl.create_default_context()
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Accept-Encoding": "gzip",
    })
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
        data = r.read()
        if r.headers.get("Content-Encoding") == "gzip":
            data = gzip.GzipFile(fileobj=io.BytesIO(data)).read()
        return r.status, data.decode("utf-8", "replace")

def strip(s):
    return html.unescape(TAG_RE.sub('', s)).replace('\xa0', ' ').strip()

def text_dump(body, limit=6000):
    body = re.sub(r'<script.*?</script>|<style.*?</style>', '', body, flags=re.S)
    txt = strip(body)
    txt = re.sub(r'\s+', ' ', txt)
    return txt[:limit]

def resolve(url, timeout=30):
    """Follow redirects manually and report the final URL."""
    ctx = ssl.create_default_context()
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "zh-CN,zh;q=0.9"})
    hop = 0
    while hop < 8:
        try:
            with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
                return r.geturl(), r.status, r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 303, 307, 308):
                nxt = e.headers.get("Location")
                if not nxt: return url, e.code, ""
                url = urllib.parse.urljoin(url, nxt)
                req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "zh-CN,zh;q=0.9", "Referer": "https://www.so.com/"})
                hop += 1
                continue
            return url, e.code, ""
    return url, 0, ""

def so_real_url(link):
    """360 /link?m=... pages embed a JS/meta redirect to the real URL."""
    try:
        final, st, body = resolve(link)
    except Exception as e:
        return None
    m = re.search(r'''(?:location\.(?:href|replace)\s*[=(]\s*|URL=|url=|href=)["']?(https?://[^"'\s)>]+)''', body)
    if m: return html.unescape(m.group(1))
    if 'so.com/link' not in final: return final
    return None

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    url = sys.argv[1]
    mode = sys.argv[2] if len(sys.argv) > 2 else "text"
    try:
        st, body = fetch(url)
    except Exception as e:
        print("ERROR", repr(e)); sys.exit(1)
    print("STATUS", st, "LEN", len(body))
    out = []
    if mode == "serp" or mode == "serpurl":
        for m in TITLE_RE.finditer(body):
            seg = body[max(0, m.start()-50): m.start()+900]
            t = strip(m.group(1))
            h = HREF_RE.search(seg)
            if mode == "serpurl" and h and 'so.com/link' in h.group(1):
                real = so_real_url(h.group(1))
                out.append("- " + t[:120]); out.append("    " + (real or h.group(1)))
                continue
            out.append("- " + t[:120])
            if h: out.append("    " + h.group(1)[:200])
            snip = re.search(r'class="[^"]*(?:res-desc|res-rich|summary|content-right|res-comm-con)[^"]*"[^>]*>(.*?)</(?:p|div|span)>', seg, re.S)
            if snip:
                out.append("    > " + re.sub(r'\s+', ' ', strip(snip.group(1)))[:300])
    elif mode == "resolve":
        for link in sys.argv[3:]:
            out.append(so_real_url(link) or ("UNRESOLVED " + link))
    elif mode == "raw":
        out.append(body[: int(sys.argv[3]) if len(sys.argv) > 3 else 20000])
    else:
        out.append(text_dump(body, int(sys.argv[3]) if len(sys.argv) > 3 else 6000))
    text = "\n".join(out)
    print(text)
    try:
        with open(r"C:\D\applogs\个人\其他\work\面试准备\面向项目筹备\tmp\last_fetch.txt", "w", encoding="utf-8") as f:
            f.write(f"URL {url}\nSTATUS {st}\n\n{text}")
    except PermissionError:
        pass
