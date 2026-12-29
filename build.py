"""Build the real pages into docs/ (GitHub Pages).
   python3 build.py
   order page   arcade/ (page.html, style.css, app.js, …)  through  arcade/build.py live
   Live page    Live.html  ->  docs/live/  (PIN protected, same backend)
   Index.html is the page from before the arcade version: arcade/build.py still takes the QR code library, the PromptPay number and the QR picture from it,
   and Apps Script keeps a copy as a spare.  To go back: git revert the go-live commit (tag before-arcade is the last state of the old page)."""
import json, pathlib, shutil, subprocess, sys
root = pathlib.Path(__file__).parent
api = (root / 'api_url.txt').read_text().strip()
subprocess.run([sys.executable, str(root / 'arcade' / 'build.py'), 'live'], check=True)
for f in sorted((root / 'dist' / 'live').iterdir()): shutil.copy(f, root / 'docs' / f.name)      # index.html and version.txt always go together
(root / 'docs' / '.nojekyll').write_text('')
live = (root / 'Live.html').read_text().replace('</title>', '</title>\n<script>window.GREEK_API = ' + json.dumps(api) + ';</script>', 1)
(root / 'docs' / 'live').mkdir(exist_ok=True); (root / 'docs' / 'live' / 'index.html').write_text(live)
print('docs/ is ready to push, version', (root / 'docs' / 'version.txt').read_text())
