"""Build the bright arcade version (UAT only for now) into docs/uat/arcade/ and docs/uat/arcade/xmas/.
   python3 arcade/build.py        — no picture files: every sprite and backdrop is drawn by the page itself"""
import pathlib, re, shutil
here = pathlib.Path(__file__).parent; root = here.parent
page = (here / 'page.html').read_text()
qr = re.search(r'<script>/\* QR Code Generator.*?</script>', (root / 'Index.html').read_text(), re.S).group(0)
page = re.sub(r'/\*@([\w.]+)\*/', lambda m: (here / m.group(1)).read_text(), page).replace('/*QRLIB*/', qr).replace('/*SHOP*/', 'Greek Nong Bright')
page = page.replace("""'<div class="demo">โหมดตัวอย่าง (ยังไม่ต่อ Google Sheet)</div>'""", """'<div class="demo">UAT Arcade · ลองกดได้ทุกอย่าง ไม่ส่งออเดอร์จริง</div>'""")
assert 'UAT Arcade' in page and '/*@' not in page
out = root / 'docs' / 'uat' / 'arcade'; (out / 'xmas').mkdir(parents=True, exist_ok=True)
shutil.copy(root / 'docs' / 'jsqr.min.js', out / 'jsqr.min.js')
def head(extra=''): return '<meta name="robots" content="noindex">\n<meta name="theme-color" content="#4CCBFF">' + extra
(out / 'index.html').write_text(page.replace('/*TITLE*/', 'UAT Arcade · Greek Nong Bright').replace('/*HEAD*/', head()))
(out / 'xmas' / 'index.html').write_text(page.replace('/*TITLE*/', 'UAT Arcade Christmas · Greek Nong Bright').replace('/*HEAD*/', head('\n<script>window.FORCE_THEME = "xmas";</script>')).replace("'jsqr.min.js'", "'../jsqr.min.js'"))
print('built', *[f'{p.relative_to(root)} {p.stat().st_size//1024}KB' for p in (out / 'index.html', out / 'xmas' / 'index.html')])
