// node v32/build_scenes.js — renders the island backgrounds (3 layers x 4 times of day) into v32/img/*.webp
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
(async () => {
  const dir = __dirname, out = path.join(dir, 'img'); fs.mkdirSync(out, { recursive: true });
  const srv = http.createServer((q, r) => { const f = path.join(dir, path.basename(q.url.split('?')[0])); r.setHeader('Content-Type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(fs.existsSync(f) ? fs.readFileSync(f) : ''); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => { throw e; });
  await p.goto(`http://localhost:${srv.address().port}/scene.html`);
  for (const t of ['day', 'sunset', 'night', 'xmas']) { const o = await p.evaluate(n => window.png(n), t);
    for (const k in o) fs.writeFileSync(path.join(out, `${t}-${k}.png`), Buffer.from(o[k].split(',')[1], 'base64')); }
  await b.close(); srv.close();
})();
