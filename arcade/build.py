"""Build the bright arcade version.
   python3 arcade/build.py          UAT: docs/uat/arcade/ and docs/uat/arcade/xmas/  (pretend orders, stand-in QR and account)
   python3 arcade/build.py live     the real page, into dist/live/ only.  Nothing is published: see arcade/GO_LIVE.md
   No picture files are needed by the page itself: every sprite and backdrop is drawn in the browser."""
import hashlib, json, pathlib, re, shutil, sys
here = pathlib.Path(__file__).parent; root = here.parent
SITE = 'https://bright08913-cmyk.github.io/Greek-Yogurt-N-Bright/'; SHOP = 'Greek Nong Bright'; DESC = 'กรีกโยเกิร์ตโฮมเมด แตะเมนู เลือกผลไม้ แล้วกดสั่งได้เลย~'
index = (root / 'Index.html').read_text()
qr = re.search(r'<script>/\* QR Code Generator.*?</script>', index, re.S).group(0)
base = (here / 'page.html').read_text()
base = re.sub(r'/\*@([\w.]+\.\w+)\*/', lambda m: (here / m.group(1)).read_text(), base).replace('/*QRLIB*/', qr).replace('/*SHOP*/', SHOP)
BELL = '--bell' in sys.argv          # "remind me when the shop opens": still UAT only
PICS = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'og.png', 'badge-96.png']; uat = root / 'docs' / 'uat' / 'arcade'

def tags(url, title, v):          # icon, install and share tags (v = changes when the pictures change, so phones fetch them again)
    return f'''<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" href="icon-192.png?v={v}">
<link rel="apple-touch-icon" href="apple-touch-icon.png?v={v}">
<meta name="theme-color" content="#4CCBFF">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="{SHOP}">
<meta name="description" content="{DESC}">
<meta property="og:type" content="website">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{DESC}">
<meta property="og:image" content="{url}og.png?v={v}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">'''
def manifest(name, v):
    icon = lambda f, s, **k: dict(src=f'{f}?v={v}', sizes=f'{s}x{s}', type='image/png', **k)
    return json.dumps({'name': name, 'short_name': SHOP, 'start_url': './', 'scope': './', 'display': 'standalone', 'background_color': '#FF72AB', 'theme_color': '#4CCBFF', 'lang': 'th',
        'icons': [icon('icon-192.png', 192), icon('icon-512.png', 512), icon('icon-maskable-512.png', 512, purpose='maskable')]}, ensure_ascii=False, indent=2)
pics = hashlib.sha1(b''.join((uat / p).read_bytes() for p in PICS if (uat / p).exists())).hexdigest()[:8]

def build_uat():
    page = base.replace('/*@PPID*/', '0' * 15).replace('/*@QRIMG*/', '')          # nobody can pay a pretend order for real
    page = page.replace("""'<div class="demo">โหมดตัวอย่าง (ยังไม่ต่อ Google Sheet)</div>'""", """'<div class="demo">UAT Arcade · ลองกดได้ทุกอย่าง ไม่ส่งออเดอร์จริง</div>'""")
    assert 'UAT Arcade' in page and '/*@' not in page
    (uat / 'xmas').mkdir(parents=True, exist_ok=True); shutil.copy(root / 'docs' / 'jsqr.min.js', uat / 'jsqr.min.js'); shutil.copy(here / 'sw.js', uat / 'sw.js')
    head = '<meta name="robots" content="noindex">\n'
    (uat / 'index.html').write_text(page.replace('/*TITLE*/', f'UAT · {SHOP}').replace('/*HEAD*/', head + tags(SITE + 'uat/arcade/', f'{SHOP} (UAT)', pics)))
    (uat / 'xmas' / 'index.html').write_text(page.replace('/*TITLE*/', f'UAT Christmas · {SHOP}').replace('/*HEAD*/', head + '<meta name="theme-color" content="#4CCBFF">\n<script>window.FORCE_THEME = "xmas";</script>').replace("'jsqr.min.js'", "'../jsqr.min.js'"))
    (uat / 'manifest.webmanifest').write_text(manifest(f'{SHOP} (UAT)', pics))
    demo = root / 'docs' / 'uat' / 'live'; demo.mkdir(exist_ok=True); (demo / 'index.html').write_text(live_page('', f'UAT · {SHOP} · Live'))      # pretend customers, no shop behind it
    print('built', *[f'{p.relative_to(root)} {p.stat().st_size//1024}KB' for p in (uat / 'index.html', uat / 'xmas' / 'index.html')])

# the shop's own Live page (live/): same frames and letters as the app; the fruit pictures need the app's fruit list
def live_page(api, title):
    app = (here / 'app.js').read_text(); part = lambda a, b: app[app.index(a):app.index(b, app.index(a))]
    fruits = part('const MAIN = {', 'const mainOf') + part('const mainOf', '\n') + '\n' + part('const FRUIT_KINDS', 'const xBowl')
    page = (here / 'live' / 'page.html').read_text().replace('/*@FRUITS*/', fruits)
    page = re.sub(r'/\*@([\w./]+\.\w+)\*/', lambda m: (here / m.group(1)).read_text(), page).replace('/*TITLE*/', title)
    page = page.replace('/*@DEMO*/', 'const Demo = null;' if api else (here / 'live' / 'demo.js').read_text())
    pic = '../' if api else '../arcade/'; icons = f'<link rel="icon" type="image/png" href="{pic}icon-192.png">\n<link rel="apple-touch-icon" href="{pic}apple-touch-icon.png">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="Live">\n'
    page = page.replace('/*HEAD*/', icons + f'<script>window.GREEK_API = {json.dumps(api)};</script>' if api else icons)
    assert '/*@' not in page; return page

def build_live():
    api = (root / 'api_url.txt').read_text().strip(); out = root / 'dist' / 'live'
    if not re.match(r'^https://script\.google\.com/macros/s/[\w-]+/exec$', api): sys.exit('STOP: api_url.txt is not an /exec link')
    pp = re.search(r"const PROMPTPAY_ID = '(\d{10,15})'", index); pic = re.search(r"const QR_IMG = '(data:image/[^']+)'", index)
    if not pp or not pic: sys.exit('STOP: PromptPay number or QR picture not found in Index.html')
    page = base.replace('/*@PPID*/', pp.group(1)).replace('/*@QRIMG*/', pic.group(1))
    ver = hashlib.sha1((page + pics).encode()).hexdigest()[:10]
    page = page.replace('/*TITLE*/', SHOP).replace('/*HEAD*/', tags(SITE, SHOP, pics) + f'\n<script>{"" if BELL else "window.NO_BELL = 1; "}window.GREEK_LIVE = 1; window.GREEK_API = {json.dumps(api)}; window.APP_VER = {json.dumps(ver)};</script>')
    top = page.split('</head>')[0].split('<style>')[0]
    for bad in ('noindex', 'UAT', 'FORCE_THEME', '/*'):
        if bad in top: sys.exit(f'STOP: "{bad}" in the head of the real page')
    if '/*@' in page: sys.exit('STOP: a part of the page was not filled in')
    missing = [p for p in PICS if not (uat / p).exists()]
    if missing: sys.exit(f'STOP: missing pictures {missing} (node arcade/icons.js)')
    out.mkdir(parents=True, exist_ok=True)
    (out / 'index.html').write_text(page); (out / 'version.txt').write_text(ver); (out / 'manifest.webmanifest').write_text(manifest(SHOP, pics))
    for p in PICS: shutil.copy(uat / p, out / p)
    shutil.copy(here / 'sw.js', out / 'sw.js'); shutil.copy(root / 'docs' / 'jsqr.min.js', out / 'jsqr.min.js')
    (root / 'dist' / 'livepage').mkdir(exist_ok=True); (root / 'dist' / 'livepage' / 'index.html').write_text(live_page(api, f'{SHOP} · Live'))
    print('built (not published)', out.relative_to(root), ver, f'{len(page)//1024}KB')

if __name__ == '__main__': build_live() if sys.argv[1:2] == ['live'] else build_uat()
