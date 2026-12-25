"""Build the 32-bit version (UAT only for now) into docs/uat/32/ and docs/uat/32/xmas/.
   python3 v32/build.py        — backgrounds come from v32/img (made by v32/build_scenes.js)"""
import pathlib, re, shutil
here = pathlib.Path(__file__).parent; root = here.parent
page = (here / 'page.html').read_text()
qr = re.search(r'<script>/\* QR Code Generator.*?</script>', (root / 'Index.html').read_text(), re.S).group(0)
page = re.sub(r'/\*@([\w.]+)\*/', lambda m: (here / m.group(1)).read_text(), page).replace('/*QRLIB*/', qr).replace('/*SHOP*/', 'Greek Nong Bright')
page = page.replace("""'<div class="demo">โหมดตัวอย่าง (ยังไม่ต่อ Google Sheet)</div>'""", """'<div class="demo">UAT 32-bit · ลองกดได้ทุกอย่าง ไม่ส่งออเดอร์จริง</div>'""")
assert 'UAT 32-bit' in page and '/*@' not in page
out = root / 'docs' / 'uat' / '32'; (out / 'xmas').mkdir(parents=True, exist_ok=True)
shutil.copytree(here / 'img', out / 'img', dirs_exist_ok=True); shutil.copy(root / 'docs' / 'jsqr.min.js', out / 'jsqr.min.js')
def head(extra=''): return '<meta name="robots" content="noindex">\n<meta name="theme-color" content="#2E7FDB">' + extra
(out / 'index.html').write_text(page.replace('/*TITLE*/', 'UAT 32-bit · Greek Nong Bright').replace('/*HEAD*/', head()))
(out / 'xmas' / 'index.html').write_text(page.replace('/*TITLE*/', 'UAT 32-bit Christmas · Greek Nong Bright').replace('/*HEAD*/', head('\n<script>window.FORCE_THEME = "xmas"; window.IMG_BASE = "../img/";</script>')).replace("'jsqr.min.js'", "'../jsqr.min.js'"))
print('built', *[f'{p.relative_to(root)} {p.stat().st_size//1024}KB' for p in (out / 'index.html', out / 'xmas' / 'index.html')])
