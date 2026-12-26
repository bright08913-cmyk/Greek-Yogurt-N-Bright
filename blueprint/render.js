// node render.js [png|pdf|check]
const { chromium } = require('playwright'), path = require('path'), url = 'file://' + path.join(__dirname, 'poster.html');
(async () => { const mode = process.argv[2] || 'check', b = await chromium.launch(), p = await b.newPage({ viewport: { width: 4960, height: 3508 }, deviceScaleFactor: mode === 'png' ? 2 : mode === 'png8k' ? 1.6 : 1 });
  await p.goto(url, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  if (mode === 'check'){ const r = await p.evaluate(() => { const o = [], R = e => e.getBoundingClientRect(), se = [...document.querySelectorAll('section,.tbk,.top')].map(e => [e.className, R(e)]);
      se.forEach(([c, r]) => o.push(c + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(' '))); se.forEach(([a, x], i) => se.slice(i + 1).forEach(([b, y]) => { if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) o.push('OVERLAP ' + a + ' / ' + b); }));
      document.querySelectorAll('.bx,.cd,.nd,.bw,.ord th,.ord td,.lim div,.st-h,.go span').forEach(e => { if (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2) o.push('CLIP ' + e.className + ' "' + e.textContent.trim().slice(0, 28) + '" ' + (e.scrollHeight - e.clientHeight) + 'h ' + (e.scrollWidth - e.clientWidth) + 'w'); }); return o; }); console.log(r.join('\n')); await p.screenshot({ path: '/tmp/claude-0/s/090217162972/scratchpad/shots/bp.png' }); }
  else if (mode === 'png') await p.screenshot({ path: path.join(__dirname, 'greek-nong-bright-blueprint-A1.png') });
  else if (mode === 'png8k') await p.screenshot({ path: path.join(__dirname, 'greek-nong-bright-blueprint-8K.png') });
  else await p.pdf({ path: path.join(__dirname, 'greek-nong-bright-blueprint-A1.pdf'), width: '841mm', height: '595mm', printBackground: true, pageRanges: '1' });
  await b.close(); })();
