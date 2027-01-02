/* ---------- data ---------- */
// QR รับเงิน (PromptPay ของร้าน) — เปลี่ยนบัญชีต้องเปลี่ยนรูปนี้ด้วย
/* PromptPay QR with the order amount filled in (same EMVCo format as promptpay.io / promptpay-qr).
   The shop's PromptPay is an e-Wallet ID (from the K PLUS QR); QR_IMG below is the plain QR, used only if this fails. */
const PROMPTPAY_ID = '/*@PPID*/';
function ppPayload(id, amount){
  const f = (t,v) => t + String(v.length).padStart(2,'0') + v;
  const acc = id.length >= 15 ? f('03', id) : id.length >= 13 ? f('02', id) : f('01', ('0000000000000' + id.replace(/^0/,'66')).slice(-13));
  let p = f('00','01') + f('01', amount ? '12' : '11') + f('29', f('00','A000000677010111') + acc) + f('58','TH') + f('53','764');
  if (amount) p += f('54', Number(amount).toFixed(2));
  p += '6304';
  let c = 0xFFFF;
  for (let i = 0; i < p.length; i++){ c ^= p.charCodeAt(i) << 8; for (let k = 0; k < 8; k++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) : (c << 1); c &= 0xFFFF; }
  return p + c.toString(16).toUpperCase().padStart(4,'0');
}
function ppQR(amount){
  try { if (typeof qrcode !== 'function' || !(amount > 0)) return '';
    const q = qrcode(0, 'M'); q.addData(ppPayload(PROMPTPAY_ID, amount)); q.make(); return q.createDataURL(8, 4);      // 4 = the white edge scanners need, also on a dark page
  } catch(e){ return ''; }
}
const QR_IMG = '/*@QRIMG*/';
const IS_GAS = typeof google !== 'undefined' && google.script && google.script.run;
// ลิงก์ Apps Script (/exec) — ใส่ตอน build หน้าเว็บสำหรับ GitHub Pages; ว่าง = โหมดตัวอย่าง
const API_URL = window.GREEK_API || '';
const DEMO_CONFIG = {
  shopName:'Greek Nong Bright', open:true, closedMsg:'', hidden:'SAN', stamp:{goal:10, reward:'Scoop ฟรี 1 ลูก'}, pickup:true,
  rounds:[1,2,3,4,5].map(k => { const d = new Date(Date.now() + k * 864e5); return d.getDate() + ' ' + d.toLocaleDateString('en-US', { month: 'short' }); }), roundNotes:{}, salePeriod:'5 - 10 Nov 2026', lineGroupUrl:'',
  delivery:[], payMethods:[],
  payNowLabel:'จ่ายเลย (แนบสลิป)', payLaterLabel:'จ่ายตอนรับ (ขุนทอง)', payLaterNote:'ผ่านขุนทองในกลุ่ม LINE',
  bankAccount:'000-0-00000-0', accountName:'บัญชีตัวอย่าง (UAT) ห้ามโอน', bankName:'ธนาคารตัวอย่าง', rid:true, pickupInfo:'(ตัวอย่าง) จุดรับและเวลา ร้านพิมพ์เองได้ในชีท Settings',
  menu:[
    {id:'ORI',name:'Original',price:80,fruitPick:4,desc:'ผลไม้ 4 อย่าง'},
    {id:'BIS',name:'Biscoff',price:90,fruitPick:2,desc:'ครัมบ์ + ผลไม้ 2 อย่าง'},
    {id:'ORE',name:'Oreo',price:90,fruitPick:4,desc:'Oreo + ผลไม้ 4 อย่าง'},
    {id:'BAN',name:'Greek Banoffee',price:100,fruitPick:0,desc:'กล้วย + คาราเมล',addons:false},
    {id:'SAN',name:'Greek Sandwich',price:75,fruitPick:2,desc:'แซนด์วิช Biscoff + ผลไม้ 2 อย่าง',
     sizes:[{id:'2',name:'2 pcs',price:75},{id:'4',name:'4 pcs',price:100}],addons:['BNA','HER']},
    {id:'NOF',name:'Greek no fruits',price:40,fruitPick:0,desc:'กรีกเปล่า'}
  ],
  maxCups:10,
  addons:[{id:'SCP',name:'เพิ่ม Scoop',price:10,type:'count',max:5},{id:'HER',name:'Hershey syrup',price:10,type:'toggle',max:1},
          {id:'XFR',name:'พิเศษผลไม้',price:20,type:'toggle',max:1,menus:['ORI','ORE','BIS'],needScoop:true},{id:'BNA',name:'เพิ่มกล้วย',price:10,type:'toggle',max:1}],
  fruits:[{name:'บลูเบอร์รี่',available:true},{name:'องุ่นไชน์มัสแคท',available:true},{name:'แอปเปิ้ลแดงฟูจิ',available:true},{name:'องุ่นแดง',available:true}]
};

let C = null, cart = [], draft = null, editIndex = -1;
const info = {name:''};                        // the saved name is read below, once load() can work
info.round = ''; info.note = ''; info.payLater = null;   // null = not chosen yet (no default, avoids mis-taps)

// UAT only: the first config load waits a little (?load=2.2 by default, ?load=0, ?load=fail) so the loading screen shows
let demoFirstLoad = true;
function demoLoadDelay(){
  if (!demoFirstLoad) return 0; demoFirstLoad = false;
  const q = new URLSearchParams(location.search).get('load'); if (q === 'fail') return 'fail';
  const s = q === null ? 2.2 : parseFloat(q); return Math.max(0, (isNaN(s) ? 2.2 : s) * 1000);
}
// .lost = we don't know whether the shop got it (no answer, or an answer nobody can read)
const lostErr = m => Object.assign(new Error(m), { lost: true });
/* one way to talk to the backend, whether the page runs inside Apps Script, on GitHub Pages, or as a demo */
function call(fn, arg){
  return new Promise((resolve, reject) => {
    if (IS_GAS) return google.script.run.withSuccessHandler(resolve).withFailureHandler(reject)[fn](arg);
    if (window.GREEK_LIVE && !API_URL) return reject(new Error('หน้านี้ยังไม่ได้ต่อกับร้าน ทักร้านได้เลยนะ'));      // the real page must never fall back to pretend orders
    if (API_URL){
      const action = {getConfig:'config', submitOrder:'order', attachSlip:'slip', myOrders:'history', cancelOrder:'cancel', vote:'vote', pollState:'poll', bell:'bell', moveOut:'moveout', moveIn:'movein', stampBack:'back'}[fn];
      const body = fn === 'submitOrder' ? {action, order: arg} : Object.assign({action}, arg || {});
      fetch(API_URL, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify(body), redirect:'follow'})
        .then(r => r.text().then(t => {
          let j; try { j = JSON.parse(t); } catch(e) {
            console.error('Apps Script reply', r.status, t.slice(0, 500));
            const why = /authoriz|ขออนุญาต|sign in|ลงชื่อเข้าใช้/i.test(t) ? 'ร้านต้องกดอนุญาตสิทธิ์ใน Apps Script ใหม่'
                      : /doPost|not found|ไม่พบ/i.test(t) ? 'Apps Script ยังไม่ได้ Deploy เวอร์ชันล่าสุด'
                      : 'Apps Script ตอบกลับผิดรูปแบบ (' + r.status + ')';
            throw lostErr('ส่งไม่สำเร็จ: ' + why);
          }
          return j;
        }), () => { throw lostErr('เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่'); })
        .then(j => j.ok ? resolve(j.data) : reject(j.again ? lostErr(j.error) : new Error(/unknown action/i.test(j.error || '')
          ? 'ระบบร้านยังไม่ได้อัปเดตเวอร์ชันล่าสุด ลองใหม่ภายหลังนะ' : j.error)))
        .catch(e => reject(e));
      return;
    }
    setTimeout(() => { // demo
      if (fn === 'getConfig'){ const d = demoLoadDelay();
        if (d === 'fail') { setTimeout(() => reject(new Error('เชื่อมต่อไม่ได้ (UAT จำลอง)')), 1500); return; }
        setTimeout(() => { Poll.demoFruits(); resolve(Object.assign(DEMO_CONFIG, { poll: Poll.demoCfg() })); }, d); return; }
      else if (fn === 'moveOut') return resolve({ code: 'UATDEM22' });
      else if (fn === 'moveIn') return reject(new Error('หน้า UAT ย้ายข้อมูลจริงไม่ได้ ลองได้ในแอปจริงนะ'));
      else if (fn === 'vote' || fn === 'pollState') { try { resolve(Poll.demo(fn, arg)); } catch (e) { reject(e); } return; }
      else if (fn === 'submitOrder') { const seen = load('demo_rid') || {}, net = load('uat_net');
        if (arg.check) return resolve(seen[arg.rid] || { found: false });
        let res = arg.rid && seen[arg.rid];
        if (!res) { const oid = 'G' + (1000 + Math.floor(Math.random() * 9000)); res = { orderId: oid, token:'demo', payLater: !!arg.payLater, total: foodTotal(), cups: cupCount(),
          parts: [...new Set(cart.map(it => it.round))].map((rd,k,a) => { const its = cart.filter(it => it.round === rd);
            return { orderId: a.length > 1 ? oid + '-' + (k+1) : oid, round: rd, cups: its.reduce((s,it) => s + it.qty, 0), total: its.reduce((s,it) => s + linePrice(it), 0),
                     summary: its.map(it => menuOf(it.menuId).name + (it.qty > 1 ? ' x' + it.qty : '')).join(', ') }; }),
          bankAccount:C.bankAccount, accountName:C.accountName, bankName:C.bankName }; if (arg.rid) { seen[arg.rid] = res; save('demo_rid', seen); } save('demo_orders', (load('demo_orders') || 0) + 1); }
        if (net === 'order' || net === 'order3') { save('uat_net', net === 'order3' ? 'order2' : ''); return reject(lostErr('เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่')); }
        if (net === 'order2') { save('uat_net', 'order1'); return reject(lostErr('เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่')); }
        if (net === 'order1') { save('uat_net', ''); return reject(lostErr('เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่')); }
        resolve(res); }
      else if (fn === 'myOrders' || fn === 'cancelOrder') {
        const gone = load('demo_cancel') || [];
        if (fn === 'cancelOrder') { history_().filter(h => h.orderId === arg.orderId).forEach(h => (h.parts || []).forEach(p => { if (!arg.partId || p.orderId === arg.partId) gone.push(p.orderId); })); save('demo_cancel', gone); }
        const out = {__v: 2}; history_().forEach(h => out[h.orderId] = (h.parts || []).map(p => ({ id: p.orderId, round: p.round, total: p.total,
          pay: (load('demo_slip') || {})[h.orderId] || (h.slip ? 'ส่งสลิปแล้ว' : 'ยังไม่จ่าย'), status: gone.indexOf(p.orderId) >= 0 ? 'ยกเลิก' : ((load('demo_status') || {})[p.orderId] || ((load('demo_done') || []).indexOf(p.orderId) >= 0 ? 'ส่งแล้ว' : 'ใหม่')), slip: !!h.slip || !!(load('demo_slip') || {})[h.orderId] }))); resolve(out); }
      else if (fn === 'attachSlip') { const s = load('demo_slip') || {}; s[arg.orderId] = 'จ่ายแล้ว'; save('demo_slip', s); if (load('uat_net') === 'slip') { save('uat_net', ''); return reject(lostErr('เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่')); }
        resolve({ orderId: arg.orderId, verified: true, amount: arg.amount }); }
      else resolve({ orderId: arg.orderId });
    }, 700);
  });
}

/* ---------- helpers ---------- */
// ids from the sheet are used inside buttons: only plain letters/digits are allowed (anything else is dropped)
const SAFE_ID = /^[A-Za-z0-9_-]{1,24}$/;
function cleanConfig(c){
  c.menu = (c.menu || []).filter(m => SAFE_ID.test(String(m.id)));
  c.addons = (c.addons || []).filter(a => SAFE_ID.test(String(a.id)));
  c.addons.forEach(a => { a.menus = Array.isArray(a.menus) ? a.menus.map(String) : []; });
  c.menu.forEach(m => { m.sizes = Array.isArray(m.sizes) ? m.sizes.filter(z => z && /^[A-Za-z0-9]{1,8}$/.test(String(z.id)) && Number(z.price) > 0)
    .map(z => ({ id: String(z.id), name: String(z.name || z.id).slice(0, 20), price: Number(z.price) })) : []; });
  c.rounds = (c.rounds || []).map(String);
  c.hidden = c.hidden ? String(c.hidden).slice(0, 60) : '';
  c.poll = Poll.clean(c.poll); if (Poll.voting(c)){ c.open = false; c.closedMsg = Poll.wait(c.poll); }      // no orders while people vote
  c.pickup = !!c.pickup; c.rid = !!c.rid; c.pickupInfo = String(c.pickupInfo || '').slice(0, 120);
  c.stamp = c.stamp && Number(c.stamp.goal) > 0 ? { goal: Math.min(50, Math.round(Number(c.stamp.goal))), reward: String(c.stamp.reward || 'ของรางวัล').slice(0, 40) } : null;
  return c;
}
const $ = id => document.getElementById(id);
// ฿ gets its own span: the pixel font has no ฿, so the fallback glyph came out big and crowded the digits
const baht = n => '<span class="bt">฿</span>' + Number(n).toLocaleString('th-TH');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// a random id for this phone (no personal data) so the shop can limit orders per phone
function deviceId(){ let d = load('greek_device');
  if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12)); save('greek_device', d); }
  return d; }
// UAT / demo pages keep their own copy (key "uat:…") so test orders never mix with the real shop on the same website
const KP = () => window.GREEK_API ? '' : 'uat:';
function load(k){ try{ return JSON.parse(localStorage.getItem(KP() + k)); }catch(e){ return null; } }
function save(k,v){ try{ localStorage.setItem(KP() + k, JSON.stringify(v)); }catch(e){} }
function forget(k){ try{ localStorage.removeItem(KP() + k); }catch(e){} }
info.name = String((load('greek_form') || {}).name || '').slice(0, 30);
/* pickup days that are already over can't be chosen any more (shown grey).  "today" is Bangkok time;
   ?today=2026-11-11 in the link pretends another day — demo/UAT only, the real shop always uses the real date */
const MON_EN = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const MON_TH = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
function todayBKK(){
  const o = (IS_GAS || API_URL) ? '' : new URLSearchParams(location.search).get('today');   // test date only in demo/UAT
  const ymd = /^\d{4}-\d{2}-\d{2}$/.test(o || '') ? o : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  return new Date(ymd + 'T00:00:00');
}
function roundDate(r){
  const m = String(r || '').match(/(\d{1,2})\s*([^\s\d]+)/); if (!m) return null;
  let mi = MON_EN.indexOf(m[2].slice(0, 3).toLowerCase()); if (mi < 0) mi = MON_TH.indexOf(m[2]); if (mi < 0) return null;
  const t = todayBKK(); let y = t.getFullYear();
  if (mi < t.getMonth() - 6) y++; else if (mi > t.getMonth() + 6) y--;          // Dec ↔ Jan
  return new Date(y, mi, +m[1]);
}
const isTodayRound = r => { const d = roundDate(r); return !!d && d.getTime() === todayBKK().getTime(); };
/* same-day cutoff: "today" can only be ordered until C.sameDayCutoff (Thai time, default 09:00, '' = no cutoff) */
function cutoffMin(){
  const v = (C && C.sameDayCutoff !== undefined) ? String(C.sameDayCutoff).trim() : '09:00';
  const m = v.match(/^(\d{1,2})(?:[:.](\d{2}))?$/); return m ? +m[1] * 60 + +(m[2] || 0) : null;
}
const cutoffText = () => { const c = cutoffMin(); return c === null ? '' : String(Math.floor(c / 60)).padStart(2, '0') + ':' + String(c % 60).padStart(2, '0'); };
function nowMinBKK(){
  const o = (IS_GAS || API_URL) ? '' : new URLSearchParams(location.search).get('now');      // demo/UAT: ?now=11:00
  const hm = /^\d{1,2}:\d{2}$/.test(o || '') ? o : new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Bangkok', hour12: false });
  const [h, m] = hm.split(':'); return +h * 60 + +m;
}
const isCutToday = r => isTodayRound(r) && cutoffMin() !== null && nowMinBKK() >= cutoffMin();
const isPastRound = r => { const d = roundDate(r); return (!!d && d < todayBKK()) || isCutToday(r); };
const liveRounds = () => C.rounds.filter(r => !isPastRound(r));
// every pickup day over = nothing left to order
function allPastClosed(){ if (C.rounds.length && !liveRounds().length && C.open) { C.open = false; C.closedMsg = 'วันรับรอบนี้ผ่านไปหมดแล้ว รอรอบหน้านะ 🙏'; } }
const okRound = r => C.rounds.indexOf(r) >= 0 && !isPastRound(r);
const WD_TH = ['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];
const dayTxt = r => { const d = roundDate(r), t = String(r).replace(/^รับ(วันที่)?\s*/, ''); return d ? WD_TH[d.getDay()] + ' ' + t : t; };      // "29 Dec" → "อ. 29 Dec"
const roundLabel = r => r ? 'รับ ' + dayTxt(r) : '';
const menuOf = id => C.menu.find(m => m.id === id);
const addonOf = id => C.addons.find(a => a.id === id);
// how an add-on shows on the bowl: scoop / syrup (drizzle) / banana / extra fruit / nothing
function addonKind(a){
  const t = (a.id || '') + ' ' + (a.name || '');
  if (a.type === 'count' || /scoop|สกู๊ป/i.test(t)) return 'scoop';
  if (/hershey|syrup|ไซรัป|ซอส|\bHER\b/i.test(t)) return 'syrup';
  if (/กล้วย|banana|\bBNA\b/i.test(t)) return 'banana';
  if (/ผลไม้|fruit|\bXFR\b/i.test(t)) return 'xfruit';
  return '';
}
const addonPriceTxt = a => a.tbd ? 'ราคา ?' : '+' + baht(a.price);
// add-ons a menu can take: none for menus marked addons=false; an add-on with a menu list only shows on those menus
const addonsFor = m => m.addons === false ? [] : C.addons.filter(a => (!(a.menus && a.menus.length) || a.menus.indexOf(m.id) >= 0)
  && (!Array.isArray(m.addons) || m.addons.indexOf(a.id) >= 0));      // e.g. Greek Sandwich: only banana + Hershey
const needsScoop = a => !!a.needScoop || addonKind(a) === 'xfruit';
const scoopCount = () => { const m = menuOf(draft.menuId); return addonsFor(m).filter(a => addonKind(a) === 'scoop').reduce((t, a) => t + (draft.addons[a.id] || 0), 0); };   // บางเมนู (เช่น Banoffee) ใส่ Add-on ไม่ได้
const availFruits = () => C.fruits.filter(f => f.available);
function unitPrice(it, day){ const m = menuOf(it.menuId); let p = m ? menuPrice(m, day === undefined ? it.round : day, it.size) : 0;
  Object.keys(it.addons||{}).forEach(id => { const a = addonOf(id); if (a) p += a.price * (it.addons[id]||0); });
  if (it.reward && m){ const sc = scoopAddon(m); if (sc) p -= sc.price; }          // stamp reward: one scoop free (reward cups are always 1 cup)
  return Math.max(0, p); }
const scoopAddon = m => addonsFor(m).find(a => addonKind(a) === 'scoop');
const linePrice = it => unitPrice(it) * it.qty;
const foodTotal = () => cart.reduce((s,it) => s + linePrice(it), 0);
const goneTxt = it => `รอบนี้ไม่มี ${soldOut(it).join(', ')} แล้ว`;
const soldOut = it => (it.fruits || []).filter(f => !availFruits().some(x => x.name === f));      // fruit that ran out after it went into the cart
const cupCount = () => cart.reduce((s,it) => s + it.qty, 0);
function describe(it){
  const m = menuOf(it.menuId), parts = [];
  if (it.size !== undefined && sizeOf(m, it.size)) parts.push(sizeOf(m, it.size).name);
  if (it.reward) parts.push('🎁 Scoop ฟรี (ใช้สิทธิ์)');
  if (m.fruitPick > 0){
    const miss = availFruits().map(f => f.name).filter(f => it.fruits.indexOf(f) < 0);
    const has = it.fruits.filter(f => soldOut(it).indexOf(f) < 0); if (has.length || !it.fruits.length) parts.push(has.length ? has.join(' · ') : 'ยังไม่ได้เลือกผลไม้');      // all of them gone: the red line below says so
    if (has.length && miss.length && !soldOut(it).length && m.fruitPick >= availFruits().length) parts.push('ไม่เอา' + miss.join('/'));
  }
  Object.keys(it.addons).forEach(id => { const a = addonOf(id), n = it.addons[id]; if (!a || !n) return;
    parts.push(a.type === 'count' ? '+' + n + ' scoop' : '+' + a.name); });
  return parts.join(' · ');
}
/* pixel icons: one character = one pixel ('#' ink, 'w' white, 'p' pink, 'y' yellow, 'g' green) */
const PXC = {'#':INK, w:'#FFFFFF', p:'#FF6FA8', y:'#FFD23F', g:'#06C755', d:'#C21D66'};
function pxSvg(rows, size, style){
  const h = rows.length, w = rows[0].length; let r = '';
  rows.forEach((row,y) => { let x = 0; while (x < w){ const ch = row[x]; let n = 1; while (x + n < w && row[x+n] === ch) n++;
    if (PXC[ch]) r += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${PXC[ch]}"/>`; x += n; } });
  return `<svg width="${size}" height="${Math.round(size * h / w)}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true" style="flex:none${style ? ';' + style : ''}">${r}</svg>`;
}
const ICON = {
  back: pxSvg(['....#.....','...##.....','..###.....','.#########','##########','.#########','..###.....','...##.....','....#.....'], 18),
  close: pxSvg(['##.....##','###...###','.###.###.','..#####..','...###...','..#####..','.###.###.','###...###','##.....##'], 16),
  cart: pxSvg(['###.........','..#.........','..##########','..#pppppppp#','..#pppppppp#','...#pppppp#.','...########.','...#........','....#######.','....##...##.','....##...##.'], 22),
  qr: pxSvg(['###.#.###','#w#.#.#w#','###...###','.........','#.#.##.#.','.........','###.#.#.#','#w#..#...','###.#.###'], 20),
  receipt: pxSvg(['.########.','.#wwwwww#.','.#w####w#.','.#wwwwww#.','.#w####w#.','.#wwwwww#.','.#w##www#.','.#wwwwww#.','.#w#ww#w#.','.##.##.##.'], 18),
  copy: pxSvg(['######....','#wwww#....','#ww######.','#ww#wwww#.','#ww#wwww#.','####wwww#.','...#wwww#.','...######.'], 18),
  check: pxSvg(['.........ww','........www','w......www.','ww....www..','www..www...','.wwwwww....','..wwww.....','...ww......'], 30),
  pic: pxSvg(['############','#wwwwwwwwww#','#wwwwwwwyyw#','#wwwwwwwyyw#','#wwww#wwwww#','#www###wwww#','#ww#####w#w#','#w##########','#wwwwwwwwww#','############'], 30),
  line: pxSvg(['..########..','.#gggggggg#.','#gggggggggg#','#ggwwwwwwgg#','#gwwwwwwwwg#','#gwwwwwwwwg#','#ggwwwwwwgg#','#gggggwwggg#','.#ggggwgggg#','..#####ggg#.','......#gg#..','.......##...'], 24)
};

/* ---------- colours: every menu is a "character" with its own colour (cup band, card, stage) ---------- */
const MAIN = {ORI:'#FF5C98', BIS:'#FF8A1F', ORE:'#8A5CF0', BAN:'#FFB800', NOF:'#23A8F2', SAN:'#12B886'};
const MORE = ['#F0509E', '#2F9BF0', '#3DBB55', '#FFA51F', '#9A62E8', '#FF7448'];
const PASTEL = [['#FFE3EA','#FF8FB5'],['#E1F0FB','#7CC4F7'],['#E4F6E8','#8FDB8A'],['#FFF0C7','#FFC94F'],['#ECE6F2','#B795EA'],['#FFE8D6','#FFA66B']];
const hashOf = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const mainOf = m => MAIN[m.id] || MORE[hashOf(m.id || m.name) % MORE.length];

/* fruit library — matched by name; anything new falls back to a pastel round fruit.
   Sheet columns "รูปทรง" (ลูกกลม/แว่น/ชิ้นเต๋า/เบอร์รี่) and "สี" (#hex) override the guess. */
const FRUIT_KINDS = [
  [/กล้วย|banana/i,            {shape:'banana', color:'#FFF0A8'}],
  [/ไชน์|มัสคัท|องุ่นเขียว|muscat|green grape/i, {shape:'grape', color:'#A8E04A'}],
  [/บลู|blue/i,                {shape:'blue',  color:'#4C6BEB'}],
  [/องุ่นแดง|red grape/i,      {shape:'grape', color:'#C22A6E'}],
  [/องุ่น|grape/i,             {shape:'grape', color:'#8B4FE0'}],
  [/สตรอ|straw/i,              {shape:'berry', color:'#FF3350'}],
  [/ราสพ์|ราสเบอร์|rasp/i,     {shape:'rasp',  color:'#F03A7A'}],
  [/แบล็คเบอร์|blackberry/i,   {shape:'rasp',  color:'#6A3FA0'}],
  [/กีวี|kiwi/i,               {shape:'slice', color:'#8EDB3A', inner:'#F4F8D9', seeds:'#2E2A24', skin:'#8A6A3A'}],
  [/แก้วมังกร|dragon/i,        {shape:'slice', color:'#FFFFFF', inner:'#FFFFFF', seeds:'#2E2A24', skin:'#F2508F'}],
  [/ส้ม|orange|mandarin|tangerine/i, {shape:'citrus', color:'#FF9A1F'}],
  [/มะม่วง|mango/i,            {shape:'cube',  color:'#FFB81F'}],
  [/สับปะรด|pineapple/i,       {shape:'cube',  color:'#FFE03A'}],
  [/แตงโม|watermelon/i,        {shape:'cube',  color:'#FF5468'}],
  [/เมล่?อน|melon|แคนตาลูป/i,    {shape:'cube',  color:'#B4EC6E'}],
  [/มะละกอ|papaya/i,           {shape:'cube',  color:'#FF9A52'}],
  [/พีช|peach/i,               {shape:'cube',  color:'#FFB894'}],
  [/แอปเปิ้ล|แอปเปิล|apple/i,   {shape:'apple', color:'#F0243F'}],
  [/เชอร์รี่|cherry/i,          {shape:'cherry',color:'#E8142F'}],
  [/ทับทิม|pomegranate/i,      {shape:'seeds', color:'#EA1F48'}],
  [/ลิ้นจี่|lychee/i,           {shape:'round', color:'#FFE9E6'}],
  [/ลำไย|longan/i,             {shape:'round', color:'#E6CF9F'}],
  [/เสาวรส|passion/i,          {shape:'slice', color:'#FFC93C', inner:'#FFB13B', seeds:'#2E2A24', skin:'#7A3E6B'}]
];
const SHAPE_TH = {'ลูกกลม':'round', 'แว่น':'slice', 'ชิ้นเต๋า':'cube', 'เบอร์รี่':'berry'};
function fruitLook(f){
  const hit = FRUIT_KINDS.find(k => k[0].test(f.name));
  const look = Object.assign({shape:'round', color: PASTEL[hashOf(f.name) % PASTEL.length][1]}, hit ? hit[1] : {});
  if (SHAPE_TH[f.shape]) look.shape = SHAPE_TH[f.shape];
  if (f.color) { look.color = f.color; if (look.shape === 'slice') look.inner = '#FFFFFF'; }
  return look;
}
const xBowl = (m, o) => m.id + (o.pcs ? '#' + o.pcs : '');
// a picture of a menu's bowl (menu cards, cart, popups)
function cup(m, o){ o = o || {}; return Art.bowlImg(xBowl(m, o), o.fruits || [], o.size || 132, 'bowl', { syrup: o.syrup }); }
// cart pictures of cups with a scoop / banana / extra fruit: drawn whole, the way the item page shows them, one at a time so the sheet never stutters
const FullCup = (() => { const got = {}; let run = 0;
  const key = it => { const on = Object.keys(it.addons || {}).filter(k => it.addons[k] > 0 && addonKind(C.addons.find(a => a.id === k) || { id: k, name: k }) !== 'syrup').sort(); return on.length ? [it.menuId, it.size || '', (it.fruits || []).join(','), Object.keys(it.addons).filter(k => it.addons[k] > 0).sort().map(k => k + it.addons[k]).join(','), xmas() ? 'x' : ''].join('|') : ''; };
  const put = (im, u) => { im.removeAttribute('data-art'); im.src = u; };
  function fill(box){ const mine = ++run, todo = []; box.querySelectorAll('.thumb[data-i]').forEach(t => { const it = cart[+t.dataset.i], im = t.querySelector('img'), k = it && im ? key(it) : ''; if (!k) return; if (got[k]) put(im, got[k]); else todo.push([k, it, im]); });
    const next = () => { if (mine !== run || !todo.length) return; const [k, it, im] = todo.shift(); try { if (!got[k]){ const c = Stage.still(it, { w: 66, h: 58, k: .84, cx: 33, cy: 31 }); if (c) got[k] = c.toDataURL(); } if (got[k]) put(im, got[k]); } catch (e) {} setTimeout(next, 30); };
    if (todo.length) setTimeout(next, 260); }                                                                                    // after the sheet has slid up
  return { fill }; })();
const chipIcon = f => `<img class="pxi" src="${Art.fruitURL(fruitLook(f))}" width="36" height="36" alt="" aria-hidden="true">`;
// the little bowl used as the logo
const oriFruits = () => { const m = C && menuOf('ORI'); return availFruits().slice(0, m ? m.fruitPick : 4).map(f => f.name); };
const happyCup = (size, cls) => Art.bowlImg('ORI', C ? oriFruits() : [], size, cls || 'logo-bowl');

/* promotion: the shop's backend already sends the sale price; fullPrice is what it was */
/* promotion by PICKUP DAY: only cups picked up on a sale day are discounted (add-ons never).
   C.promo = { pct, label, days:[pickup days on sale] }  (no days listed = every day) */
const promoOn = () => !!(C && C.promo && C.promo.pct > 0);
const promoAll = () => promoOn() && !(C.promo.days && C.promo.days.length);
const isPromoDay = r => promoOn() && !isPastRound(r) && (promoAll() || C.promo.days.indexOf(r) >= 0);
const promoDaysLive = () => promoOn() ? (promoAll() ? liveRounds() : C.promo.days.filter(r => okRound(r))) : [];
// a menu with sizes (Greek Sandwich 2 pcs / 4 pcs) is priced by the size picked
const sizeOf = (m, id) => (m.sizes || []).find(z => z.id === String(id));
const pcsOf = (m, id) => { const z = id !== undefined && sizeOf(m, id); return z ? (parseInt(z.name, 10) || 0) : 0; };   // "4 pcs" → 4
const basePrice = (m, size) => { const z = size !== undefined && sizeOf(m, size); return z ? z.price : (m.fullPrice || m.price); };
const priceRange = (m, f) => { const ps = (m.sizes || []).map(z => f(z.price)); return ps.length > 1 ? baht(Math.min(...ps)) + '–' + Math.max(...ps) : baht(f(basePrice(m))); };
const salePrice = p => Math.ceil(p * (100 - C.promo.pct) / 100 - 1e-9);
const menuPrice = (m, day, size) => isPromoDay(day) ? salePrice(basePrice(m, size)) : basePrice(m, size);
const daysText = ds => ds.map(r => r.replace(/^รับ(วันที่)?\s*/, '')).join(', ');
// on the card: normal price, plus the sale price for the sale day(s)
const cardPriceHTML = m => {
  const id = x => x, ds = promoDaysLive();
  if (m.sizes && m.sizes.length > 1) return promoAll() && ds.length ? `<div class="pr h sm">${priceRange(m, salePrice)}</div>` : `<div class="pr h sm">${priceRange(m, id)}</div>`;
  if (!ds.length) return `<div class="pr h">${baht(basePrice(m))}</div>`;
  if (promoAll()) return `<s class="was">${baht(basePrice(m))}</s><div class="pr h">${baht(salePrice(basePrice(m)))}</div>`;
  return `<div class="pr h">${baht(basePrice(m))}</div>`;
};
const cardSaleLine = m => { const ds = promoDaysLive(); return ds.length && !promoAll()
  ? `<div class="saleline">รับ ${esc(daysText(ds))} เหลือ <b>${m.sizes && m.sizes.length > 1 ? priceRange(m, salePrice) : baht(salePrice(basePrice(m)))}</b></div>` : ''; };
// demo / UAT: the sale is switched from the little test panel (or ?promo=15&days=Fri)
function demoPromo(){
  if (IS_GAS || API_URL) return;
  const q = new URLSearchParams(location.search), st = load('uat_promo');
  let on = st ? st.on : !!q.get('promo'), pct = (st && st.pct) || parseInt(q.get('promo'), 10) || 15;
  let days = st ? st.days : null;
  if (!days) { const want = (q.get('days') || 'Fri').toLowerCase().slice(0, 3);
    days = C.rounds.filter(r => { const d = roundDate(r); return d && ['sun','mon','tue','wed','thu','fri','sat'][d.getDay()] === want; }); }
  C.promo = on ? { pct, label: 'Friday Clearance', days } : null;
}
/* UAT test panel: switch the sale on/off and pick sale days (demo only, never in the real shop) */
function uatPanel(){
  if (IS_GAS || API_URL) return '';
  const st = load('uat_promo') || { on: !!C.promo, pct: 15, days: (C.promo && C.promo.days) || [] };
  return `<div class="uat${st.open ? ' open' : ''}">
    <button class="uat-btn" onclick="uatSet({open: !(load('uat_promo')||{}).open})">เครื่องมือ UAT</button>
    ${st.open ? `<div class="uat-body">
      <button class="mini ${C.promo ? 'pink' : ''}" onclick="uatSet({on: !C.promo})">${C.promo ? 'ปิดโปร' : 'เปิดโปร -15%'}</button>
      <div class="sub" style="font-size:12px;margin:8px 0 4px">วันรับที่ลด (ไม่เลือกเลย = ทุกวัน)</div>
      <div class="uat-days">${C.rounds.map(r => `<button class="mini ${(st.days || []).indexOf(r) >= 0 ? 'pink' : ''}" onclick="uatDay(${C.rounds.indexOf(r)})">${esc(r)}</button>`).join('')}</div>
      <div class="sub" style="font-size:12px;margin:8px 0 4px">ลองเหตุการณ์จริง</div>
      <div class="uat-days"><button class="mini ${C.open ? '' : 'pink'}" onclick="uatShop()">${C.open ? 'ปิดร้าน' : 'เปิดร้าน'}</button><button class="mini ${soldOutNow() ? 'pink' : ''}" onclick="uatFruit()">องุ่นแดง${soldOutNow() ? 'มีแล้ว' : 'หมด'}</button><button class="mini" onclick="uatNet('order')">เน็ตหลุดตอนกดสั่ง</button><button class="mini" onclick="uatNet('order3')">เน็ตหลุดยาวตอนสั่ง</button><button class="mini" onclick="uatNet('slip')">เน็ตหลุดตอนส่งสลิป</button></div>
      ${Poll.uatHTML()}
      <div class="sub" style="font-size:12px;margin:8px 0 4px">โหมดมืด: ${esc(Night.info())}</div>
      <div class="uat-days"><button class="mini" onclick="Night.toggle()">${Night.on() ? 'ใช้ชุดสีปกติ' : 'ลองชุดสีกลางคืน'}</button></div>
      <div class="sub" style="font-size:12px;margin:8px 0 4px">หมีเชฟ · ลูกค้าสั่งครั้งที่</div>
      <div class="uat-days">${[1, 2, 3, 4].map(k => `<button class="mini" onclick="uatChef(${k})">${k}</button>`).join('')}</div>
      <div class="sub" style="font-size:12px;margin:8px 0 4px">หมีเชฟ · จำนวนเมนูในออเดอร์</div>
      <div class="uat-days">${[1, 2, 3, 4, 5].map(k => `<button class="mini" onclick="uatChef(0,${k})">${k}</button>`).join('')}</div>
      <div class="sub" style="font-size:12px;margin:8px 0 4px">ดวงที่มีอยู่ก่อนสั่ง (ไว้ลองหน้าต่างประทับตรา)</div>
      <div class="uat-days">${[0, 3, 6, 9].map(k => `<button class="mini" onclick="save('uat_stamps',${k});uatChef()">${k}</button>`).join('')}</div>
    </div>` : ''}</div>`;
}
const soldOutNow = () => !DEMO_CONFIG.fruits[3].available;
function uatFruit(){ DEMO_CONFIG.fruits[3].available = !DEMO_CONFIG.fruits[3].available; uatSet({}); }
function uatShop(){ DEMO_CONFIG.open = !DEMO_CONFIG.open; DEMO_CONFIG.closedMsg = DEMO_CONFIG.open ? '' : 'รอบนี้ปิดรับแล้วน้า รอบหน้าเปิดสั่งวันศุกร์'; uatSet({}); }
function uatNet(k){ save('uat_net', k); uatSet({ open: false }); pxToast('พร้อมลองแล้ว', k === 'slip' ? 'ครั้งต่อไปที่ส่งสลิป เน็ตจะหลุด' : 'ครั้งต่อไปที่กดยืนยันสั่ง เน็ตจะหลุด'); }
// a stand-in slip, so the whole way can be tried without a real transfer
function uatSlip(good){ const r = load('greek_pending'); if (!r) return; if (!good) return slipErr($('slipBox'), new Error('🚫 ยอดในสลิปไม่ครบ|สลิป ฿50 แต่ออเดอร์นี้ ฿' + r.total + ' โอนเพิ่มแล้วส่งสลิปใบใหม่นะ'), null);
  const c = document.createElement('canvas'); c.width = 240; c.height = 320; const g = c.getContext('2d'); g.fillStyle = '#EAF7EE'; g.fillRect(0, 0, 240, 320); g.fillStyle = '#1FA83E'; g.fillRect(0, 0, 240, 56); g.fillStyle = '#fff'; g.font = '700 20px sans-serif'; g.fillText('สลิปตัวอย่าง UAT', 34, 36); g.fillStyle = '#3A1F4E'; g.font = '700 34px sans-serif'; g.fillText('฿' + r.total, 76, 150);
  sendSlip(r, { kind: 'bank', bankName: 'ตัวอย่าง', ref: 'UAT' + Date.now(), payload: '' }, Promise.resolve(c.toDataURL('image/jpeg', .8)), null); }
// try the mascot without ordering: which order this is for the customer, and how many menus are in it
function uatChef(no, n){ const s = load('uat_chef') || { no: 1, n: 1 }; if (no) s.no = no; if (n) s.n = n; save('uat_chef', s); uatSet({ open: false });
  const fr = availFruits().map(f => f.name), all = [{ id: 'ORI', qty: 1, fruits: fr.slice(0, 4) }, { id: 'ORE', qty: 2, fruits: fr.slice(0, 3) }, { id: 'SAN#4', qty: 1, fruits: fr.slice(0, 2) }, { id: 'BAN', qty: 1, fruits: [] }, { id: 'BIS', qty: 1, fruits: fr.slice(1, 3) }].slice(0, s.n);
  renderDone({ orderId: 'TEST' + Date.now() % 1000, name: 'ลองดูหมีเชฟ', cups: all.reduce((t, x) => t + x.qty, 0), total: 0, payLater: true, menus: all, no: s.no }); }
function uatSet(ch){
  const st = Object.assign({ on: !!C.promo, pct: 15, days: (C.promo && C.promo.days) || [] }, load('uat_promo') || {}, ch);
  save('uat_promo', st); demoPromo(); closeSheets({stay: true}); render();
}
function uatDay(i){ const r = C.rounds[i]; if (r === undefined) return; const st = load('uat_promo') || {}; const d = st.days || []; const k = d.indexOf(r);
  if (k >= 0) d.splice(k, 1); else d.push(r); uatSet({ days: d }); }
/* ---------- main screen ---------- */
function render(){
  liveSoon();
  const inCart = {}; cart.forEach(it => inCart[it.menuId] = (inCart[it.menuId]||0) + it.qty);
  const names = m => availFruits().slice(0, m.fruitPick).map(f => f.name), star = featured();
  document.body.classList.remove('on-done'); document.body.classList.toggle('shut', !C.open && !C.checking);
  $('app').innerHTML = `${uatPanel()}
    <section class="attract">${Scene.html('home')}
      ${xmas() ? `<div class="lights" aria-hidden="true">${'<i></i>'.repeat(12)}</div>` : ''}
      ${Pals.logoHTML()}
      ${C.salePeriod ? `<div class="at-round">รอบรับ ${esc(C.salePeriod)}</div>` : ''}
      ${star.html}
    </section>
    <div class="page">
    <h2 class="hello">${Poll.voting() ? 'มาโหวตผลไม้กันก่อน~' : !C.open && !C.checking ? 'ดูเมนูก่อนได้น้า~' : xmas() ? 'คริสต์มาสนี้ กินถ้วยไหนดี~' : 'วันนี้กินถ้วยไหนดี~'}</h2>
    ${promoDaysLive().length ? `<div class="promo"><span class="promo-pct">-${C.promo.pct}%</span><div><b>${esc(C.promo.label)}</b><small>ทุกเมนูลด ${C.promo.pct}% ${promoAll() ? 'ทุกวันรับ' : 'เฉพาะรับวันที่ ' + esc(daysText(promoDaysLive()))} · add-on ราคาเดิม</small></div></div>` : ''}
    ${IS_GAS || API_URL ? '' : '<div class="demo">โหมดตัวอย่าง (ยังไม่ต่อ Google Sheet)</div>'}
    ${C.open ? '' : `<div class="closed${C.checking ? ' checking' : ''}${Poll.voting() ? ' vote' : ''}">${C.checking ? '<span class="spin"></span>' : ''}${esc(C.closedMsg)}${C.checking ? '' : Bell.view('shut')}</div>`}
    ${(u => !u.length ? '' : u.length > 1 ? `<button class="banner" onclick="openHistory()">${ICON.qr}<span>มี ${u.length} ออเดอร์ยังไม่ได้แนบสลิป</span><b class="go">ดูเลย</b></button>`
      : `<button class="banner" onclick="resumePay('${u[0].orderId}')">${ICON.qr}<span>ออเดอร์ ${esc(u[0].orderId)} เหลือแนบสลิปอีกขั้นเดียว~</span><b class="go">ไปแนบ</b></button>`)(unpaid())}
    ${pickupBanner()}
    ${Poll.card()}
    ${Bell.lost()}${C.open && Bell.view('card') || installCard()}
    ${history_().length ? `<div class="hist-row">${C.open && !cart.length ? `<button class="hist-btn again" onclick="reorder(0)"><span>สั่งแบบเดิม<small>${esc(lastTxt())}</small></span></button>` : ''}<button class="hist-btn" onclick="openHistory()">${ICON.receipt}<span>ออเดอร์ของฉัน</span><em>${history_().length}</em></button></div>` : ''}
    ${stampCard()}
    <div class="grid">
      ${C.menu.map(m => `
        <button class="menu ${inCart[m.id]?'in-cart':''}${rewardArmed && scoopAddon(m) ? ' arm' : ''}" onclick="openItem('${m.id}')">${rewardArmed && scoopAddon(m) ? '<span class="armtag">🎁 ใช้สิทธิ์ได้</span>' : ''}
          ${inCart[m.id] ? `<span class="badge">×${inCart[m.id]}</span>` : ''}
          <div class="art" style="background-image:url(${Scene.burst(mainOf(m))})">${cup(m, {size: 152, fruits: names(m)})}</div>
          <div class="nm h">${esc(m.name)}</div>
          <div class="ds">${esc(m.desc)}</div>
          ${promoDaysLive().length ? `<span class="off">-${C.promo.pct}%</span>` : ''}
          <div class="prow"><div class="prs">${cardPriceHTML(m)}</div><span class="plus${C.open ? '' : ' lockd'}" aria-hidden="true"></span></div>
          ${cardSaleLine(m)}
        </button>`).join('')}
    </div>${Night.offer() ? `<button class="link night-t" onclick="Night.toggle()">${Night.on() ? 'กลับไปใช้สีปกติ' : 'สีเพี้ยนหรืออ่านยาก? แตะเพื่อปรับสี'}</button>` : ''}</div>`;
  Scene.tick(1); try { Pals.logo.mount(document.querySelector('.mk')); } catch (e) {} try { Walk.mount(); } catch (e) {}
  const n = cupCount();
  $('bar').style.display = n ? 'block' : 'none';
  $('barBtn').innerHTML = `<span style="display:flex;align-items:center;gap:10px">${ICON.cart}ตะกร้า · ${n} ถ้วย</span>${C.open ? `<span>${baht(foodTotal())}</span>` : `<span class="bar-st">${C.checking ? 'กำลังเช็คร้าน…' : Poll.voting() ? 'รอโหวตจบ' : 'ร้านปิดรับอยู่'}</span>`}`;
}
// what "the same again" is, in a few words
const lastTxt = () => ((history_()[0] || {}).items || []).map(it => (menuOf(it.menuId) || { name: '' }).name + (it.qty > 1 ? ' ×' + it.qty : '')).filter(Boolean).join(', ');
// pay-now orders of this phone that still have no slip (cancelled days don't count)
function unpaid(){ const live = load('greek_live') || {}; return history_().filter(h => { if (h.payLater || h.slip || Date.now() - h.at > 21 * 864e5) return false; const a = (live[h.orderId] || h.parts || []).filter(p => p.status !== 'ยกเลิก'); return a.length > 0 && !a.every(p => p.slip || p.pay === 'จ่ายแล้ว'); }); }
function resumePay(id){ const p = load('greek_pending'), h = p && p.orderId === id ? p : history_().find(x => x.orderId === id); if (!h) return; save('greek_pending', h); renderDone(h, { resume: true }); }
/* the bowl on the stand: the new menu when Settings "hidden_menu" names one, a "?" box when it's only a teaser, otherwise the first menu */
function featured(){
  const h = String(C.hidden || '').trim(), pm = h && menuOf(h), m = pm || C.menu[0], go = '<i class="pl-go"></i>';
  if (h && !pm) return { html: `<button class="is-bowl is-q" onclick="openHidden()" aria-label="เมนูใหม่ เร็วๆ นี้"><img class="pxi" src="${Art.qURL()}" width="112" height="112" alt=""></button>
    <button class="plate" onclick="openHidden()"><em class="newtag">NEW</em><span class="pl-t"><b>???</b><small>${esc(C.hidden)}</small></span>${go}</button>` };
  if (!m) return { html: '' };
  const price = m.sizes && m.sizes.length ? m.sizes.map(z => `<span class="ppz">${esc(z.name)} <em>${baht(z.price)}</em></span>`).join('') : `<span class="ppz">${esc(m.desc || '')} <em>${baht(basePrice(m))}</em></span>`;
  return { html: `<button class="is-bowl" onclick="openItem('${m.id}')" aria-label="${esc(m.name)}">${Art.bowlImg(xBowl(m, {}), availFruits().slice(0, m.fruitPick).map(f => f.name), 168, 'idle', { big: 1 })}</button>
    <button class="plate" onclick="openItem('${m.id}')" aria-label="${pm ? 'เมนูใหม่ ' : ''}${esc(m.name)} กดสั่งได้เลย">${pm ? '<em class="newtag">NEW</em>' : ''}<span class="pl-t"><b>${esc(m.name)}</b><small>${price}</small></span>${go}</button>` };
}

/* ---------- item sheet: built once, then updated in place so animations run ---------- */
function openItem(menuId, idx){
  const m = menuOf(menuId);
  editIndex = (idx === undefined) ? -1 : idx;
  draft = editIndex >= 0 ? JSON.parse(JSON.stringify(cart[editIndex]))
        : { menuId, qty:1, addons:{}, fruits: [], round: defaultRound() };   // no fruit picked yet — customer chooses
  if (!okRound(draft.round)) draft.round = defaultRound();
  if (editIndex >= 0) draft.fruits = (draft.fruits || []).filter(f => availFruits().some(x => x.name === f));      // sold out since: pick again
  draft.days = draft.round ? [draft.round] : []; draft.dq = {}; draft.auto = editIndex < 0 && !!draft.round && liveRounds().length > 1;
  drawItem(m); $('itemSheet').scrollTop = 0; show('itemSheet'); startItem(m);
  if (rewardArmed && editIndex < 0 && rewardRow(m)) setTimeout(() => { if (sheetOpen !== 'itemSheet') return; if (!draft.reward) toggleReward(); rewardArmed = false; render(); }, 450);
}
// other fruits, days or prices, or the shop opened / closed, while the sheet is open: same cup, new choices
function redrawItem(){ const m = menuOf(draft.menuId), y = $('itemSheet').scrollTop; if (!m){ closeSheets(); return; }
  draft.fruits = (draft.fruits || []).filter(f => availFruits().some(x => x.name === f)); draft.days = (draft.days || []).filter(okRound); if (!okRound(draft.round)) draft.round = draft.days[0] || defaultRound(); if (editIndex < 0 && !draft.days.length && draft.round) draft.days = [draft.round];
  Object.keys(draft.addons).forEach(id => { if (!addonsFor(m).some(x => x.id === id)) delete draft.addons[id]; }); if (draft.reward && !scoopCount()) draft.reward = 0;
  drawItem(m); startItem(m); $('itemSheet').scrollTop = y; $('itemSheet').dispatchEvent(new Event('scroll')); }
function drawItem(m){
  const sizeBox = m.sizes && m.sizes.length ? `
    <div class="box" id="sizeBox">
      <h3><span>เลือกขนาด <span class="req">*</span></span><small>ราคาต่อกล่อง</small></h3>
      <div class="sizes">${m.sizes.map((z, i) => `<button class="sizebtn" id="sz${i}" onclick="pickSize(${i})">
        <span class="szpcs">${'<i></i>'.repeat(Math.min(4, parseInt(z.name, 10) || 1))}</span><b>${esc(z.name)}</b><span class="szpr" id="szp${i}">${baht(z.price)}</span></button>`).join('')}</div>
    </div>` : '';
  const fruitsBox = m.fruitPick > 0 ? `
    <div class="box" id="fruitBox">
      <h3><span>เลือกผลไม้ <span class="req">*</span></span><small id="pickInfo"></small></h3>
      <div class="fchips">
        ${availFruits().map((f,i) => `<button class="fchip" id="fc${i}" onclick="toggleFruit(${i})">${chipIcon(f)}${esc(f.name)}</button>`).join('')}
      </div>
    </div>` : '';
  const addons = addonsFor(m).map(a => a.type === 'count' ? `
      <div class="row"><div class="lbl">${esc(a.name)}<small>+${baht(a.price)} ต่อ scoop</small></div>
        <div class="stepper"><button id="ad-${a.id}-m" aria-label="ลด ${esc(a.name)}" onclick="stepAddon('${a.id}',-1)">−</button>
        <span id="ad-${a.id}">0</span><button id="ad-${a.id}-p" aria-label="เพิ่ม ${esc(a.name)}" onclick="stepAddon('${a.id}',1)">+</button></div></div>` : `
      <div class="row" id="row-${a.id}"><div class="lbl">${esc(a.name)}<small>${addonPriceTxt(a)}${needsScoop(a) ? '<span class="needtag"> · ต้องเพิ่ม Scoop ก่อน</span>' : ''}</small></div>
        <button class="switch" id="ad-${a.id}" aria-label="${esc(a.name)}" onclick="stepAddon('${a.id}',0)"></button></div>`).join('');
  $('itemInner').innerHTML = `
    <div class="hero">${Scene.html('item', mainOf(m))}
      <button class="back-btn" onclick="closeSheets()">${ICON.back}<span>${editIndex >= 0 ? 'กลับ (ไม่บันทึก)' : 'กลับ'}</span></button>
      <canvas id="stage3" aria-hidden="true"></canvas><span class="spin-tip" aria-hidden="true">ลากเพื่อหมุนถ้วย</span>
    </div>
    <div class="title-row"><h2 class="h">${esc(m.name)}</h2><div class="prs" id="titlePrice"></div></div>
    <div id="saleHint"></div>
    ${m.desc ? `<div class="sub">${esc(m.desc)}</div>` : ''}
    ${C.open ? '' : `<div class="closed${Poll.voting() ? ' vote' : ''}" id="itemClosed" style="margin-top:12px">${esc(C.closedMsg)}<div style="font-weight:400;font-size:13px;margin-top:4px">${Poll.voting() ? 'ดูเมนูได้ตามสบาย ผลไม้ให้เลือกจะเปลี่ยนตามผลโหวต' : 'ดูเมนูได้ตามสบาย แต่ยังสั่งไม่ได้จนกว่าร้านจะเปิดรอบใหม่'}</div></div>`}
    ${sizeBox}
    ${fruitsBox}
    ${addonsFor(m).length ? `<div class="box" id="addonBox" style="padding-top:6px;padding-bottom:6px">${rewardRow(m)}${addons}</div>` : ''}
    ${C.rounds.length > 1 ? `<div class="box" id="dayBox"><h3><span>รับวันไหน <span class="req">*</span></span><small>${editIndex >= 0 ? 'ถ้วยนี้' : 'เลือกได้หลายวัน'}</small></h3><div class="rounds">
      ${C.rounds.map((r,i) => `<button class="round${isPastRound(r) ? ' past' : ''}" id="rd${i}" onclick="pickItemRound(${i})" ${isPastRound(r) ? 'disabled aria-disabled="true"' : ''}><b>${esc(roundLabel(r))}</b>${isCutToday(r) ? `<small>ปิดรับแล้ว (สั่งได้ถึง ${cutoffText()})</small>` : isPastRound(r) ? '<small>ผ่านไปแล้ว</small>' : isTodayRound(r) ? `<small class="today">วันนี้${cutoffText() ? ' · สั่งได้ถึง ' + cutoffText() : ''}</small>` : ''}${isPromoDay(r) ? `<span class="saletag">SALE -${C.promo.pct}%</span>` : ''}${(C.roundNotes||{})[r] ? `<small>${esc(C.roundNotes[r])}</small>` : ''}</button>`).join('')}
    </div><div id="dayQty"></div></div>` : ''}
    <div class="box" id="qtyBox" style="padding-top:6px;padding-bottom:6px"><div class="row"><div class="lbl">จำนวน<small id="unitTxt"></small></div>
      <div class="stepper"><button id="qm" aria-label="ลดจำนวน" onclick="setQty(-1)">−</button><span id="qv">1</span><button aria-label="เพิ่มจำนวน" onclick="setQty(1)">+</button></div></div></div>
    <div class="sheet-bar"><button class="btn" id="addBtn" onclick="commitItem()"><span id="addLbl"></span><span id="addPrice"></span></button></div>`;
}
function startItem(m){ Scene.tick(1); Stage.open($('stage3'), m); stageQuiet = true; refreshItem(); stageQuiet = false; try { Peek.open($('stage3').parentElement); } catch (e) {} }
let stageQuiet = false;
function refreshItem(){
  const m = menuOf(draft.menuId);
  if (m.fruitPick > 0){
    const full = draft.fruits.length >= m.fruitPick;
    $('pickInfo').textContent = draft.fruits.length ? `เลือกได้ ${m.fruitPick} · เลือกแล้ว ${draft.fruits.length}` : `แตะเลือกได้สูงสุด ${m.fruitPick} อย่าง`;
    availFruits().forEach((f,i) => { const on = draft.fruits.indexOf(f.name) >= 0, b = $('fc'+i);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.classList.toggle('nope', !on && full); });
  }
  addonsFor(m).forEach(a => { const n = draft.addons[a.id] || 0, el = $('ad-'+a.id);
    if (a.type === 'count'){ el.textContent = n; $('ad-'+a.id+'-m').disabled = n <= 0; $('ad-'+a.id+'-p').disabled = n >= a.max; }
    else { el.classList.toggle('on', !!n); el.setAttribute('aria-pressed', !!n);
      if (needsScoop(a)){ const lock = !scoopCount(); el.classList.toggle('lock', lock); const r = $('row-' + a.id); if (r) r.classList.toggle('locked', lock); } }
  });
  { const rw = $('ad-RWD'); if (rw){ rw.classList.toggle('on', !!draft.reward); rw.setAttribute('aria-pressed', !!draft.reward); } }
  $('qv').textContent = draft.qty; $('qm').disabled = draft.qty <= 1;
  Stage.sync(stageQuiet);
  { // title price for the chosen day (first chosen when several)
    const day = (editIndex < 0 && draft.days && draft.days.length) ? draft.days[0] : draft.round, b = basePrice(m, draft.size);
    const noSize = !!(m.sizes && m.sizes.length > 1) && !sizeOf(m, draft.size);          // sized menu, nothing picked yet → show the range
    const full = noSize ? priceRange(m, x => x) : baht(b), sale = () => noSize ? priceRange(m, salePrice) : baht(salePrice(b));   // sale price only when a sale is on
    $('titlePrice').innerHTML = isPromoDay(day) ? `<s class="was">${full}</s><div class="pr h">${sale()}</div>` : `<div class="pr h">${full}</div>`;
    const ds = promoDaysLive();
    $('saleHint').innerHTML = ds.length && !promoAll() ? `<div class="salehint"><span class="saletag">SALE</span> รับวันที่ ${esc(daysText(ds))} ลด ${C.promo.pct}% เหลือ ${sale()}${isPromoDay(day) ? ' ✓' : ' · เลือกวันนั้นด้านล่างได้เลย'}</div>` : '';
  }
  $('unitTxt').innerHTML = baht(unitPrice(draft)) + ' / ถ้วย';
  const multi = editIndex < 0 && draft.days.length > 1;
  const cupsAll = multi ? draft.days.reduce((t, r) => t + (draft.dq[r] || 1), 0) : draft.qty;
  $('addPrice').innerHTML = baht(multi ? draft.days.reduce((t, r) => t + unitPrice(draft, r) * (draft.dq[r] || 1), 0) : unitPrice(draft) * draft.qty);
  $('qtyBox').style.display = multi ? 'none' : '';
  if ($('dayQty')) $('dayQty').innerHTML = multi ? `<div class="dq-head">เลือก ${draft.days.length} วัน = ${cupsAll} ถ้วย <small>แตะวันซ้ำเพื่อเอาออก</small></div>` + draft.days.map(r => `
      <div class="row"><div class="lbl">${esc(roundLabel(r))}<small>${isPromoDay(r) ? `<s>${baht(unitPrice(draft, r) - menuPrice(menuOf(draft.menuId), r) + basePrice(menuOf(draft.menuId)))}</s> <b class="salec">${baht(unitPrice(draft, r))}</b>` : baht(unitPrice(draft, r))} / ถ้วย</small></div>
        <div class="stepper"><button aria-label="ลด ${esc(r)}" onclick="setDayQty(${C.rounds.indexOf(r)},-1)" ${(draft.dq[r] || 1) <= 1 ? 'disabled' : ''}>−</button>
        <span>${draft.dq[r] || 1}</span><button aria-label="เพิ่ม ${esc(r)}" onclick="setDayQty(${C.rounds.indexOf(r)},1)">+</button></div></div>`).join('') : '';
  C.rounds.forEach((r,i) => { const b = $('rd'+i), on = editIndex >= 0 ? draft.round === r : draft.days.indexOf(r) >= 0;
    if (b){ b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } });
  const needSize = !!(m.sizes && m.sizes.length) && !sizeOf(m, draft.size);
  (m.sizes || []).forEach((z, i) => { const b = $('sz' + i); if (!b) return; const on = String(draft.size) === z.id;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    const day = (editIndex < 0 && draft.days && draft.days.length) ? draft.days[0] : draft.round;
    $('szp' + i).innerHTML = isPromoDay(day) ? `<s>${baht(z.price)}</s> ${baht(salePrice(z.price))}` : baht(z.price); });
  const needFruit = m.fruitPick > 0 && !draft.fruits.length;
  const needDay = C.rounds.length && !okRound(draft.round);
  $('addBtn').classList.toggle('dim', needSize || needFruit || needDay || !C.open);
  if (!C.open){ $('addLbl').textContent = C.checking ? CHECKING_MSG : (Poll.voting() ? 'กำลังโหวตผลไม้ · ยังสั่งไม่ได้' : 'ร้านปิดรับอยู่ · ดูได้อย่างเดียว'); need('fruitBox', false); need('dayBox', false); need('sizeBox', false); return; }
  need('sizeBox', needSize); need('fruitBox', needFruit); need('dayBox', needDay);
  $('addLbl').textContent = needSize ? 'เลือกขนาดก่อนนะ' : needFruit ? 'เลือกผลไม้ก่อนนะ' : needDay ? 'เลือกวันรับก่อนนะ' : editIndex >= 0 ? 'บันทึก' : multi ? `ใส่ตะกร้า · ${draft.days.length} วัน ${cupsAll} ถ้วย` : draft.round ? 'ใส่ตะกร้า · ' + roundLabel(draft.round) : 'ใส่ตะกร้า';
}
// a new cup starts on the day picked last time (or the only open day)
function defaultRound(){
  const live = liveRounds();
  if (live.length === 1) return live[0];
  return okRound(info.lastRound) ? info.lastRound : '';
}
function pickItemRound(i){
  const r = C.rounds[i];
  if (isPastRound(r)) return;
  if (editIndex >= 0) { draft.round = r; refreshItem(); return; }
  if (draft.reward){ draft.days = draft.days[0] === r ? [] : [r]; draft.round = draft.days[0] || ''; refreshItem(); return; }   // a reward cup is one cup on one day
  if (draft.auto && draft.days[0] !== r){ draft.days = []; draft.dq = {}; }      // the first tap replaces the day that was filled in, it doesn't add a second cup
  draft.auto = false; const k = draft.days.indexOf(r);
  if (k >= 0) draft.days.splice(k, 1); else { draft.days.push(r); draft.dq[r] = draft.dq[r] || draft.qty; }
  draft.days.sort((a, b) => C.rounds.indexOf(a) - C.rounds.indexOf(b));
  draft.round = draft.days[0] || '';
  refreshItem(); if (k < 0) bearFeels('ok');
}
function setDayQty(i, d){ const r = C.rounds[i]; if (r === undefined) return; if (d > 0 ? (draft.dq[r] || 1) < (C.maxCups || 50) : (draft.dq[r] || 1) > 1) bearFeels(d > 0 ? 'more' : 'less'); draft.dq[r] = Math.max(1, Math.min(C.maxCups || 50, (draft.dq[r] || 1) + d)); refreshItem(); }
function toggleFruit(i){
  const name = availFruits()[i].name, k = draft.fruits.indexOf(name), m = menuOf(draft.menuId);
  if (k >= 0) draft.fruits.splice(k,1); else if (draft.fruits.length < m.fruitPick) draft.fruits.push(name);
  else { pxToast(`ครบ ${m.fruitPick} อย่างแล้ว`, 'แตะอันที่ไม่เอาออกก่อน แล้วค่อยเลือกใหม่นะ'); bearFeels('no'); return; }
  const b = $('fc'+i); b.classList.remove('pop'); b.getBoundingClientRect(); b.classList.add('pop');
  refreshItem();
  if (k < 0){ const n = draft.fruits.length; Stage.pop(n >= m.fruitPick ? 'PERFECT!' : ['NICE!', 'GREAT!', 'SUPER!'][Math.min(2, n - 1)], true); bearFeels('fruit', { full: n >= m.fruitPick }); }      // combo word for each fruit picked
  else bearFeels(draft.fruits.length ? 'remove' : 'empty');
}
const piecesOf = m => { const z = m && sizeOf(m, draft && draft.size); return z ? (parseInt(z.name, 10) || 2) : 0; };
function pickSize(i){
  const m = menuOf(draft.menuId), z = m.sizes[i]; if (!z) return;
  const was = draft.size; draft.size = z.id;
  const b = $('sz' + i); if (b){ b.classList.remove('pop'); b.getBoundingClientRect(); b.classList.add('pop'); }
  refreshItem(); if (was !== z.id){ Stage.pop(z.name + '!'); bearFeels((parseInt(z.name, 10) || 0) > (parseInt((sizeOf(m, was) || {}).name, 10) || 0) && was ? 'more' : was ? 'less' : 'ok'); }
}
function stepAddon(id, d){ const a = addonOf(id), n = draft.addons[id] || 0;
  const v = d === 0 ? (n ? 0 : 1) : Math.max(0, Math.min(a.max, n + d));
  if (v && !n && needsScoop(a) && !scoopCount()){ needScoopAlert(a); bearFeels('no'); return; }     // extra fruit only on top of an extra scoop
  if (v) draft.addons[id] = v; else delete draft.addons[id];
  if (v > n) Stage.pop({ scoop: '+1 Scoop', banana: '+กล้วย', xfruit: 'ผลไม้ x2!', syrup: 'ราดซอส~' }[addonKind(a)] || '+' + a.name);
  if (v !== n) bearFeels(v < n ? 'remove' : { scoop: 'scoop', syrup: 'syrup' }[addonKind(a)] || 'extra', { n: v });
  if (addonKind(a) === 'scoop' && draft.reward && v < 1){ draft.reward = 0; pxToast('ยกเลิกการใช้สิทธิ์แล้ว', 'สิทธิ์ Scoop ฟรียังอยู่ ใช้ทีหลังได้'); }
  if (addonKind(a) === 'scoop' && !scoopCount()){                                  // last scoop taken off: extra fruit goes too
    const gone = addonsFor(menuOf(draft.menuId)).filter(x => needsScoop(x) && draft.addons[x.id]);
    gone.forEach(x => delete draft.addons[x.id]);
    if (gone.length) pxToast('เอา "' + gone.map(x => x.name).join(', ') + '" ออกแล้ว', 'เพราะไม่มี Scoop เพิ่มแล้ว');
  }
  refreshItem(); }
/* a little game dialog drops in, shakes, and points at the scoop + button */
function needScoopAlert(a){
  pxToast('ต้องเพิ่ม Scoop ก่อนนะ!', '"' + a.name + '" ใส่ได้เมื่อเพิ่ม Scoop อย่างน้อย 1 ลูก', 'NEED SCOOP!');
  bump('row-' + a.id, false);
  const plus = document.querySelector('[id$="-p"][id^="ad-"]'); if (plus){ plus.classList.remove('hint'); plus.getBoundingClientRect(); plus.classList.add('hint'); setTimeout(() => plus.classList.remove('hint'), 2600); }
  if (navigator.vibrate) try { navigator.vibrate([40, 40, 40]); } catch(e){}
}
let toastTimer = null;
function pxToast(title, sub, head){
  let t = $('pxToast'); if (t) t.remove(); clearTimeout(toastTimer);
  t = document.createElement('div'); t.id = 'pxToast'; t.className = 'pxtoast' + (head ? ' warn' : ''); t.setAttribute('role', 'alert');
  t.innerHTML = `${head ? `<div class="pt-head">${esc(head)}</div>` : ''}<div class="pt-row"><span class="pt-bang" aria-hidden="true">!</span><div><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;
  t.onclick = () => t.remove();
  document.body.appendChild(t);
  toastTimer = setTimeout(() => { t.classList.add('bye'); setTimeout(() => t.remove(), 300); }, 2600);
}
function setQty(d){
  if (draft.reward && d > 0){ pxToast('ใช้สิทธิ์ได้ 1 ถ้วยต่อ 1 สิทธิ์', 'อยากได้หลายถ้วย ใส่ถ้วยนี้ก่อน แล้วสั่งถ้วยอื่นเพิ่มนะ'); return; }
  const was = draft.qty; draft.qty = Math.max(1, Math.min(C.maxCups || 50, draft.qty + d)); refreshItem(); if (draft.qty !== was) bearFeels(draft.qty > was ? 'more' : 'less'); }
function commitItem(){
  if (!C.open) { bump('itemClosed'); return; }      // closed: look around freely, but nothing goes in the cart
  const mm = menuOf(draft.menuId), needSize = !!(mm.sizes && mm.sizes.length) && !sizeOf(mm, draft.size);
  const needFruit = mm.fruitPick > 0 && !draft.fruits.length;
  const needDay = C.rounds.length && !okRound(draft.round);
  if (needSize || needFruit || needDay){ bearFeels('no'); if (needDay) bump('dayBox', !needFruit && !needSize); if (needFruit) bump('fruitBox', !needSize); if (needSize) bump('sizeBox', true); return; }
  info.lastRound = draft.round;
  const clean = x => { const c = JSON.parse(JSON.stringify(x)); delete c.days; delete c.dq; delete c.auto; return c; };
  if (editIndex >= 0) cart[editIndex] = clean(draft);
  else if (draft.days.length > 1) draft.days.forEach(r => cart.push(Object.assign(clean(draft), { round: r, qty: draft.dq[r] || 1 })));   // one cart line per day
  else cart.push(clean(draft));
  save('greek_cart', cart); closeSheets({stay: true}); render();
  if (editIndex >= 0) setTimeout(openCart, 260);
}

/* ---------- cart / checkout ---------- */
function openCart(){
  renderCart(); show('cartSheet');
  // re-check the shop (open/closed, days) so a phone left open since earlier can't order into a closed shop
  refreshConfig().catch(() => {});
}
const cfgSig = () => C ? JSON.stringify([C.open, C.closedMsg, !!C.checking, C.fruits, C.rounds, C.menu, C.addons, C.promo, C.maxCups, C.poll && [C.poll.id, C.poll.open, C.poll.counting, C.poll.until, C.poll.options]]) : '';
let ordering = false;      // an order is on its way: hands off the cart
// a menu taken off sale: out of the cart, and said so
function dropGone(){ const n = cart.length; cart = cart.filter(it => menuOf(it.menuId)); if (cart.length === n) return false; save('greek_cart', cart); pxToast('มีเมนูที่รอบนี้ไม่มีแล้ว', 'เอาออกจากตะกร้าให้แล้วนะ'); return true; }
// the sheet that is open, with what the shop says now
function redrawSheet(){
  if (sheetOpen === 'itemSheet') redrawItem(); else if (sheetOpen === 'histSheet') renderHistory();
  else if (sheetOpen === 'cartSheet' && !ordering){ const e = $('err'), said = C.open && e && e.style.display === 'block' ? e.innerHTML : ''; renderCart(); if (said && $('err')){ $('err').innerHTML = said; $('err').style.display = 'block'; } } }
// quiet = by itself, in the background: the first page is only drawn again when something is different
function refreshConfig(quiet){
  return call('getConfig').then(cfg => { if (!IS_GAS) save('greek_cfg', cfg); cfgAt = Date.now(); const was = cfgSig();
    C = cfg; C.addons = C.addons || []; C.rounds = C.rounds || []; C.fruits = C.fruits || []; cleanConfig(C); demoPromo(); allPastClosed(); applyTheme();
    if (!ordering && dropGone() && sheetOpen === 'itemSheet' && editIndex >= 0) closeSheets({ stay: true });
    const changed = cfgSig() !== was; if (!document.querySelector('.done') && (sheetOpen ? changed : !quiet || changed)) render();
    if (sheetOpen === 'pollSheet') Poll.changed(); else if (changed) redrawSheet(); });
}
function renderCart(){
  if (!cart.length){ closeSheets(); render(); return; }
  const at = document.activeElement, keep = at && /^(fName|fNote)$/.test(at.id) ? [at.id, at.selectionStart] : null;      // drawn again while somebody types: stay in the field
  cart.forEach(it => { if (!okRound(it.round)) { const live = liveRounds(); it.round = live.length === 1 ? live[0] : ''; } });   // a day that has passed needs a new day
  const groups = (C.rounds.length ? liveRounds().concat(['']) : ['']).map(r => ({ r, items: cart.map((it,i) => ({it, i})).filter(x => (x.it.round || '') === r) })).filter(g => g.items.length);
  const itemRow = ({it, i}) => { const m = menuOf(it.menuId); return `
        <div class="ci"><div class="thumb" data-i="${i}" style="background-color:${mixHex(mainOf(m), '#FFFFFF', .62)}">${cup(m, {size:76, fruits: it.fruits, syrup: !!(it.addons && it.addons.HER), pcs: pcsOf(m, it.size)})}</div>
          <div class="info"><div class="nm">${esc(m.name)} <span style="white-space:nowrap">×${it.qty}</span></div>
            <div class="opt">${esc(describe(it)) || esc(m.desc || '')}</div>
            ${soldOut(it).length ? `<div class="gone">${esc(goneTxt(it))} · แตะ "แก้ไข" เลือกใหม่นะ</div>` : ''}
            <div class="ci-act"><button class="mini" onclick="editItem(${i})">แก้ไข</button><button class="mini del" onclick="removeItem(${i})" aria-label="ลบ ${esc(m.name)}">ลบ</button></div></div>
          <div class="pr">${baht(linePrice(it))}${isPromoDay(it.round) ? `<span class="saletag" style="display:block;margin-top:4px">-${C.promo.pct}%</span>` : ''}</div></div>`; };
  $('cartInner').innerHTML = `
    <div style="padding-top:16px"><button class="back-btn" onclick="closeSheets()">${ICON.back}<span>กลับไปเลือกเมนู</span></button></div>
    ${C.open ? '' : `<div class="closed${Poll.voting() ? ' vote' : ''}">${esc(C.closedMsg)}<div style="font-weight:400;font-size:13px;margin-top:4px">${Poll.voting() ? 'ของในตะกร้ายังอยู่ครบ แต่ผลไม้จะเปลี่ยนตามผลโหวต เช็คอีกทีก่อนสั่งนะ' : 'ของในตะกร้ายังเก็บไว้ให้ เปิดรอบหน้ากดสั่งต่อได้เลย'}</div></div>`}
    <h2 class="h" style="margin:14px 0 0;font-size:26px">ตะกร้าของคุณ</h2><div class="sub" style="font-size:13px">${cupCount()} ถ้วย · แตะ "แก้ไข" เพื่อเปลี่ยนผลไม้ จำนวน หรือวันรับ</div>
    ${groups.map(g => `<div class="box" style="padding-top:10px">
      <div class="dayhead">${g.r ? `${esc(roundLabel(g.r))}${isPromoDay(g.r) ? ` <span class="saletag">SALE -${C.promo.pct}%</span>` : ''}` : '<span style="color:var(--danger)">รับวันไหนดี?</span>'}
        <span>${g.items.reduce((s,x) => s + x.it.qty, 0)} ถ้วย · ${baht(g.items.reduce((s,x) => s + linePrice(x.it), 0))}</span></div>
      ${!g.r && C.rounds.length ? `<div class="pickday" id="noDay"><small>แตะครั้งเดียว ใช้กับ${g.items.length > 1 ? 'ทุกถ้วยในกล่องนี้' : 'ถ้วยนี้'}</small><div>${liveRounds().map(r => `<button class="round" onclick="setAllDays(${C.rounds.indexOf(r)})"><b>${esc(dayTxt(r))}</b></button>`).join('')}</div></div>` : ''}
      ${g.items.map(itemRow).join('')}
    </div>`).join('')}
    ${C.open ? `<button class="btn soft" style="margin-top:12px" onclick="closeSheets()">+ เพิ่มเมนู / เพิ่มวันรับอื่น</button>` : ''}
    <div class="box${info.name.trim() ? '' : ' need'}" id="nameBox">
      <label class="f" for="fName">ชื่อ <span class="req">*</span></label>
      <input id="fName" maxlength="30" value="${esc(info.name)}" placeholder="เช่น Ice, Nitcha" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" oninput="$('err').style.display='none';info.name=this.value; need('nameBox', !this.value.trim())">
      <div class="sub" style="font-size:12px;margin-top:6px">ใช้ชื่อเดียวกับใน LINE กลุ่ม จะได้เช็คยอดง่าย</div>
    </div>
    <div class="box"><label class="f" for="fNote">หมายเหตุ <span class="sub" style="font-weight:400;font-size:13px">ไม่บังคับ</span></label>
      <textarea id="fNote" rows="2" maxlength="300" placeholder="เช่น ขอช้อน 2 อัน" autocomplete="off" enterkeyhint="done" oninput="info.note=this.value">${esc(info.note)}</textarea></div>
    <div class="box${C.open && info.payLater === null ? ' need' : ''}" id="payBox">
      <h3><span>จ่ายเงิน <span class="req">*</span></span><small id="payHint">${info.payLater === null ? 'แตะเลือก 1 แบบ' : ''}</small></h3>
      <div class="payopts">
        <button class="payopt ${info.payLater === false ? 'on' : ''}" aria-pressed="${info.payLater === false}" onclick="pickPay(false)"><span class="dot"></span>
          <span><b>จ่ายเลย</b><small>สแกน QR / โอนกสิกร แล้วแนบสลิปในแอป</small></span></button>
        <button class="payopt ${info.payLater ? 'on' : ''}" aria-pressed="${info.payLater}" onclick="pickPay(true)"><span class="dot"></span>
          <span><b>จ่ายตอนรับของ</b><small>${esc(C.payLaterNote || 'ผ่านขุนทองในกลุ่ม LINE')}</small></span></button>
      </div>
      <div class="total" style="margin-top:14px"><span style="font-weight:600;font-size:17px">ยอดรวม</span><b>${baht(foodTotal())}</b></div>
    </div>
    <div class="err" id="err" role="alert"></div>
    <div class="sheet-bar"><button class="btn" id="submitBtn" onclick="submit()" ${C.open ? '' : 'disabled'}><span>${C.open ? 'ยืนยันสั่ง' : C.checking ? CHECKING_MSG : (Poll.voting() ? 'กำลังโหวตผลไม้ · ยังสั่งไม่ได้' : 'ร้านปิดรับออเดอร์อยู่')}</span><span>${baht(foodTotal())}</span></button></div>`;
  FullCup.fill($('cartInner'));
  if (keep){ const f = $(keep[0]); f.focus({ preventScroll: true }); try { f.setSelectionRange(keep[1], keep[1]); } catch (e) {} }
}
// required box: dashed pink + a small shake every few seconds until it's filled
function need(id, on){ const b = $(id); if (b) b.classList.toggle('need', !!on); }
function bump(id, scroll = true){ const b = $(id); if (!b) return; b.classList.remove('bump'); b.getBoundingClientRect(); b.classList.add('bump');
  if (scroll) b.scrollIntoView({behavior:'smooth', block:'center'}); setTimeout(() => b.classList.remove('bump'), 500); }
function pickPay(later){ $('err').style.display = 'none'; info.payLater = later; need('payBox', false); $('payHint').textContent = '';
  document.querySelectorAll('.payopt').forEach((b,j) => { const on = (j === 1) === later; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
function editItem(i){ closeSheets({stay: true}); setTimeout(() => openItem(cart[i].menuId, i), 260); }
function setAllDays(i){ const r = C.rounds[i]; if (!okRound(r)) return; cart.forEach(it => { if (!okRound(it.round)) it.round = r; }); info.lastRound = r; save('greek_cart', cart); render(); renderCart(); }
function removeItem(i){ const it = cart.splice(i,1)[0]; save('greek_cart', cart); render(); renderCart();
  if (it) snack('ลบ ' + (menuOf(it.menuId) || {}).name + ' แล้ว', 'เอาคืน', () => { cart.splice(Math.min(i, cart.length), 0, it); save('greek_cart', cart); if (sheetOpen === 'cartSheet'){ render(); renderCart(); } else { render(); openCart(); } }); }
// a small bar at the bottom with one thing you can still do about it
let snackT = 0;
function snack(txt, btn, fn){ const o = $('snack'); if (o) o.remove(); clearTimeout(snackT); const s = document.createElement('div'); s.id = 'snack'; s.className = 'snack'; s.setAttribute('role', 'status');
  s.innerHTML = `<span>${esc(txt)}</span><button>${esc(btn)}</button>`; s.querySelector('button').onclick = () => { s.remove(); fn(); }; document.body.appendChild(s); snackT = setTimeout(() => s.remove(), 6000); }

function submit(){
  const err = $('err'), fail = msg => { err.textContent = msg; err.style.display = 'block'; };
  err.style.display = 'none';
  if (!C.open) { fail(C.closedMsg); return; }
  const noName = !info.name.trim(), noPay = info.payLater === null;
  if (noName || noPay){
    fail(noName && noPay ? 'ใส่ชื่อ และเลือกวิธีจ่ายเงินก่อนนะ' : noName ? 'กรุณาใส่ชื่อ' : 'เลือกวิธีจ่ายเงินก่อนนะ');
    if (noPay) bump('payBox', !noName);
    if (noName){ bump('nameBox'); $('fName').focus({preventScroll: true}); }
    return;
  }
  if (C.maxCups && cupCount() > C.maxCups) { fail('สั่งได้สูงสุด ' + C.maxCups + ' ถ้วยต่อออเดอร์ ลดจำนวนลง หรือทักร้านถ้าอยากสั่งเยอะนะ'); return; }
  if ([...info.name.trim()].length < 2) { fail('ชื่อสั้นไป ใส่อย่างน้อย 2 ตัวอักษรนะ'); bump('nameBox'); return; }
  if (cart.some(it => menuOf(it.menuId).fruitPick > 0 && !(it.fruits || []).length)) { fail('มีถ้วยที่ยังไม่ได้เลือกผลไม้ แตะ "แก้ไข" ที่ถ้วยนั้น'); return; }
  if (C.rounds.length && cart.some(it => !okRound(it.round))) { fail('เลือกวันรับก่อนนะ'); bump('noDay'); return; }
  { const it = cart.find(x => soldOut(x).length); if (it){ fail(goneTxt(it) + ' แตะ "แก้ไข" ที่ถ้วยนั้นเพื่อเลือกใหม่นะ'); return; } }
  const btn = $('submitBtn'); btn.disabled = true; ordering = true; btn.innerHTML = '<span>กำลังส่งออเดอร์…</span><span class="spin"></span>';
  save('greek_form', {name: info.name});
  const payload = { name: info.name.trim(), note: info.note, payLater: !!info.payLater, items: cart, device: deviceId() };
  if (cart.some(it => it.reward)) payload.proof = history_().map(h => ({ orderId: h.orderId, token: h.token })).concat(stampBook().proof);   // the shop re-counts the coins from these
  const say = t => { const s = $('submitBtn'); if (s && s.firstElementChild) s.firstElementChild.textContent = t; };
  const old = load('greek_checkout'), sig = checkoutSig(payload);
  // an earlier try with other contents may have reached the shop: ask before sending anything new
  const before = old && old.lost && old.sig !== sig && C.rid ? askCheckout(old) : Promise.resolve(null);
  before.then(found => {
    if (found){ adoptOrder(found, old, true); pxToast('ออเดอร์ที่กดไปก่อนหน้านี้เข้าร้านแล้ว', 'ของในตะกร้ายังอยู่ ถ้าอยากสั่งเพิ่มค่อยกดอีกครั้งนะ'); return; }
    const co = old && old.sig === sig ? old : { rid: newId(), sig, at: Date.now(), name: info.name, payLater: payload.payLater, items: JSON.parse(JSON.stringify(cart)) };
    payload.rid = co.rid; save('greek_checkout', co);
    // no answer: the order may be in or not. Same number again, so the shop can tell it's the same one
    const send = n => call('submitOrder', payload).catch(e => { if (!e.lost) { forget('greek_checkout'); throw e; }
      co.lost = 1; save('greek_checkout', co); if (!C.rid || n >= 2) throw e;
      say('สัญญาณหลุด กำลังลองให้อีกครั้ง…'); return new Promise(ok => setTimeout(ok, n ? 5000 : 2000)).then(() => send(n + 1)); });
    return send(0).then(res => adoptOrder(res, co));
  }).catch(e => { ordering = false; dropGone(); renderCart(); $('err').innerHTML = e && e.lost && C.rid ? 'ยังไม่ได้รับคำตอบจากร้าน อาจเป็นที่สัญญาณเน็ต<br>กด "ยืนยันสั่ง" อีกครั้งได้เลย ไม่ต้องกลัวสั่งซ้ำ' : esc((e && e.message) || 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง').replace('|', '<br>'); $('err').style.display = 'block'; $('err').scrollIntoView({ block: 'center' });
    if (!(e && e.lost)) refreshConfig().then(() => { if (sheetOpen === 'cartSheet' && !C.open){ renderCart(); $('cartSheet').scrollTop = 0; } }).catch(() => {}); });      // refused because the shop closed (or a vote began) meanwhile: say so on the page too
}
/* One checkout = one number (rid), kept on the phone until the shop has answered. The shop remembers it and gives the same order back,
   so pressing again after a lost connection never makes a second order.  C.rid = the shop's backend knows about these numbers. */
const newId = () => crypto.randomUUID ? crypto.randomUUID() : 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 14);
const checkoutSig = p => JSON.stringify([p.name, p.note || '', p.payLater, p.items]);
const askCheckout = co => call('submitOrder', { rid: co.rid, check: true, device: deviceId() }).then(r => r && r.orderId ? r : null, e => { if (e.lost) throw e; return null; });
function adoptOrder(res, co, keepCart){ ordering = false;
  const items = co.items, done = Object.assign({}, res, { name: co.name, itemsText: items.map(it => (menuOf(it.menuId) || { name: it.menuId }).name + ' x' + it.qty).join(', '), items });
  forget('greek_checkout'); if (!res.payLater) save('greek_pending', done);         // remember until the slip is in
  if (!history_().some(h => h.orderId === res.orderId)){
    const allHist = [Object.assign({}, done, { at: Date.now() })].concat(history_());
    bookStamps(allHist.slice(30));                           // orders falling off the list keep their coins
    save('greek_history', allHist.slice(0, 30)); }
  if (!keepCart){ cart = []; save('greek_cart', []); } info.note = ''; info.payLater = null;
  closeSheets({stay: true}); renderDone(done); autoBack();
  setTimeout(() => { try { history.pushState({page:'done'}, ''); } catch(e){} }, 300);
}
// the app was closed while an order was on its way: find out quietly what became of it
function recoverCheckout(){
  const co = load('greek_checkout'); if (!co || !co.lost || !C || !C.rid || sheetOpen) return;
  if (Date.now() - co.at > 864e5) return forget('greek_checkout');
  askCheckout(co).then(r => { if (!r){ return; } if (sheetOpen || document.querySelector('.done')) return; adoptOrder(r, co, JSON.stringify(cart) !== JSON.stringify(co.items)); pxToast('ออเดอร์เมื่อกี้เข้าร้านแล้วนะ', 'ไม่ต้องกดสั่งใหม่'); }).catch(() => {});
}

/* ---------- "order complete": the bowls land on the stage, confetti (or snow) falls, coins fill the gauge ---------- */
const Results = (() => {
  const NAMES = {ORI:'Original', BIS:'Biscoff', ORE:'Oreo', BAN:'Banoffee', NOF:'Plain', SAN:'Sandwich'};
  // items: [{id, name, qty, fruits}] — one bowl per menu, x2 badge for repeats, 5+ menus show 3 and "+N"
  function mount(stage, items, opts){
    if (!stage || !items || !items.length) return;
    const gift = !!(opts && opts.gift) && !REDUCE, cups = items.reduce((t, x) => t + x.qty, 0);
    if (!xmas()) return Chef.mount(stage, { items: (items.length > 4 ? items.slice(0, 3) : items).map(it => ({ id: it.id, qty: it.qty, fruits: it.fruits || [], label: label(it) })), more: items.length > 4 ? items.length - 3 : 0, cups, no: (opts && opts.no) || 1, seen: !!(opts && opts.seen),
      hud: hud(cups), onDone: quiet => { if (!quiet) confetti(stage); if (opts && opts.onDone) opts.onDone(quiet); } });
    const shown = items.length > 4 ? items.slice(0, 3) : items, more = items.length - shown.length, n = shown.length, room = (stage.clientWidth || 340) - 20;
    const cols = n === 4 ? 2 : n, w = n < 4 && (room - (more ? 46 : 0) - (cols - 1) * 4) / cols >= 132 ? 132 : (room - (more ? 46 : 0) - (cols - 1) * 4) / cols >= 99 ? 99 : 82;      // whole steps of the 66 px picture stay crisp
    stage.classList.toggle('tall', n === 4);
    stage.innerHTML = Scene.html('done') + `<div class="rs-title">${Logo.img('big', 'ORDER COMPLETE!')}</div><div class="rs-items${n === 4 ? ' grid2' : ''}">
      ${shown.map((it, i) => { const nm = label(it);
        return `<div class="rs-item${gift ? ' gx' : ''}" style="--i:${i};width:${w}px"><div class="rs-drop">${Art.bowlImg(it.id, it.fruits || [], w, 'rs-bowl')}</div>
          ${gift ? `<div class="gb"><img class="gb-box" src="${Art.giftURL()}" alt=""><img class="gb-lid" src="${Art.lidURL()}" alt=""></div>` : ''}
          ${n > 1 ? `<span class="rs-name">${esc(nm)}</span>` : ''}${it.qty > 1 ? `<span class="rs-qty">×${it.qty}</span>` : ''}</div>`; }).join('')}
      ${more ? `<div class="rs-more">+${more}</div>` : ''}</div>
      <div class="rs-hud">${hud(cups)}</div>`;
    Scene.tick(1); confetti(stage);
  }
  const label = it => { const k = String(it.id).split('#'); return NAMES[k[0]] ? NAMES[k[0]] + (k[1] ? ' ' + k[1] + 'p' : '') : String(it.name || it.id).slice(0, 12); };
  const hud = cups => stampHud(cups) || `<span>+${cups} ถ้วย</span><div class="g-bar"><i></i></div>`;
  function confetti(stage){ if (REDUCE) return;
    const p = document.createElement('div'); p.className = 'petals';
    p.innerHTML = Array.from({ length: 22 }, (_, k) => `<i style="left:${(k * 61 % 100)}%;--d:${(k * .37 % 2.6).toFixed(2)}s;--t:${(3.4 + k * .53 % 2).toFixed(2)}s;--x:${(k * 37 % 60) - 30}px" class="p${k % 5}"></i>`).join('');
    stage.appendChild(p);
  }
  return { mount };
})();

/* ---------- done ---------- */
// how this order is to be paid; once the slip is in, the QR and the account go away so nobody pays twice
function payCard(r, state, slip, img){
  const digits = String(r.bankAccount || '').replace(/[^0-9]/g, ''), demo = !IS_GAS && !API_URL;
  if (r.payLater) return `<div class="paycard" id="payCard">
        <div class="total"><span style="font-weight:600;font-size:17px">ยอดที่ต้องจ่ายตอนรับ</span><b style="font-size:26px">${baht(r.total)}</b></div>
        <div class="later"><div class="ic">${ICON.line}</div>
          <div><b style="font-size:15px">จ่ายตอนรับของ</b><div class="sub" style="font-size:13px">${esc((C && C.payLaterNote) || 'ผ่านขุนทองในกลุ่ม LINE')} · ร้านจะส่งบิลให้ในกลุ่ม</div></div></div></div>`;
  if (state) return `<div class="paycard paid" id="payCard">
        <div class="paid-h"><i aria-hidden="true">✓</i><div><b>${state === 'paid' ? 'จ่ายแล้ว ' : 'ส่งสลิปแล้ว '}${baht(r.total)}</b><small>${state === 'paid' ? 'ธนาคารยืนยันยอดแล้ว' : 'ร้านจะเช็คยอดแล้วอัปเดตให้'} · ไม่ต้องโอนซ้ำนะ</small></div></div>
        ${img ? `<div class="paid-s"><img src="${img}" alt="สลิปที่ส่งแล้ว"><span>สลิป${esc((slip || {}).bankName || '')}<br>อ้างอิง …${esc(String((slip || {}).ref || '').slice(-6))}</span></div>` : ''}</div>`;
  const qr = ppQR(r.total) || QR_IMG;
  return `<div class="paycard" id="payCard">
        <div class="total"><span style="font-weight:600;font-size:17px">ยอดที่ต้องจ่าย</span><b style="font-size:26px">${baht(r.total)}</b></div>
        <div class="step"><i>1</i><b>โอนเงิน</b></div>
        <div class="qr">
          <span class="tag">${demo ? 'QR ตัวอย่าง (UAT) ห้ามโอน' : 'THAI QR PAYMENT · PromptPay'}</span>
          <img id="qrPic" src="${qr}" alt="QR PromptPay สำหรับโอนเงินเข้าบัญชีร้าน" width="200" height="200">
          <div class="qr-how"><b>กดค้างที่ QR เพื่อบันทึกรูป</b><br>แล้วเปิดแอปธนาคาร เลือกสแกนจากรูป${ppQR(r.total) ? '<br>ยอด ' + baht(r.total) + ' ขึ้นให้เอง' : ' ใส่ยอด ' + baht(r.total)}</div>
          ${canSaveQR() ? `<button class="mini" onclick="saveQR('${esc(r.orderId)}')">บันทึกรูป QR</button>` : ''}
        </div>
        ${r.bankAccount ? `
        <div class="or">หรือโอนเข้าบัญชี</div>
        <div class="acct"><div class="k">K</div><div style="flex:1;min-width:0">
          <div class="sub" style="font-size:12px">${esc(r.bankName || '')}</div>
          <div class="no">${esc(r.bankAccount)}</div>
          <div class="sub" style="font-size:12px">${esc(r.accountName || '')}</div></div></div>
        <button class="btn soft" onclick="copyText('${digits}', this)">${ICON.copy}<span>คัดลอกเลขบัญชี</span></button>` : ''}
        <div class="step" id="slipStep"><i>2</i><b>แนบสลิป</b><small>ขั้นสุดท้ายแล้ว~</small></div>
        <label class="slip" id="slipBox">
          <input type="file" accept="image/*" onchange="pickSlip(this)" aria-label="เลือกรูปสลิป">
          ${ICON.pic}
          <span>แตะเพื่อเลือกรูปสลิป</span>
          <span class="sub" style="font-weight:500;font-size:12px;color:var(--ink)">เลือกจากอัลบั้มรูป ส่งเข้าร้านอัตโนมัติ</span>
        </label>
        ${demo ? '<div class="uat-row"><button class="mini" onclick="uatSlip(1)">UAT: สลิปผ่าน</button><button class="mini" onclick="uatSlip(0)">UAT: สลิปไม่ผ่าน</button></div>' : ''}
      </div>`; }
// saving the QR as a picture: the phone's own share sheet where there is one; LINE's browser can't download, there a long press works
const inLINE = () => /\bLine\//i.test(navigator.userAgent);
const canSaveQR = () => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] })) || !inLINE() && !/iphone|ipad|ipod/i.test(navigator.userAgent); } catch (e) { return false; } };
function sharePic(canvas, name, text){ return new Promise(ok => canvas.toBlob(ok, 'image/png')).then(b => { const f = new File([b], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share(Object.assign({ files: [f] }, text ? { text } : {})).catch(e => { if (e && e.name !== 'AbortError') throw e; });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }); }
function saveQR(id){ const q = $('qrPic'); if (!q) return; const c = document.createElement('canvas'), n = 640; c.width = n; c.height = n + 70; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n + 70); g.imageSmoothingEnabled = false; g.drawImage(q, 40, 30, n - 80, n - 80); g.fillStyle = INK; g.textAlign = 'center'; g.font = '700 30px "Chakra Petch",sans-serif'; g.fillText((C && C.shopName || '') + ' · ' + id, n / 2, n + 26);
  sharePic(c, 'QR-' + id + '.png').catch(() => pxToast('บันทึกไม่ได้', 'กดค้างที่รูป QR แทนได้เลยนะ')); }
function shareBowl(){ const r = lastDone || {}, h = history_().find(x => x.orderId === r.orderId) || r, b = document.querySelector('.my-bowl span'); let items = h.items || [];
  if (!items.length && r.menus) items = r.menus.map(m => ({ menuId: String(m.id).split('#')[0], size: String(m.id).split('#')[1], fruits: m.fruits || [], addons: {} }));
  if (!items.length) return; if (b) b.textContent = 'กำลังวาดรูป…'; const back = () => { if (b) b.textContent = 'ส่งรูปถ้วยของฉัน'; };
  setTimeout(() => { Pals.poster(items, C.shopName).then(c => { back(); picPopup(c); }).catch(() => { back(); pxToast('วาดรูปไม่ได้', 'ลองใหม่อีกครั้งนะ'); }); }, 40); }
// the picture first, then share or a long press (works in every browser, LINE's too)
function picPopup(c){ closeSlipPopup(true); const w = document.createElement('div'); w.className = 'sp-wrap'; w.id = 'slipPop';
  w.innerHTML = `<div class="sp sp-pic" role="dialog" aria-modal="true" aria-label="รูปถ้วยของฉัน"><img src="${c.toDataURL('image/png')}" alt="หมีเชฟกับถ้วยที่คุณสั่ง"><div class="sp-body">
      ${canSaveQR() ? '<button class="btn center" id="picGo">ส่งรูป / บันทึกรูป</button>' : ''}<div class="sub" style="text-align:center">กดค้างที่รูปเพื่อบันทึก แล้วโพสต์ในกลุ่มได้เลย~</div><button class="link" style="align-self:center" onclick="closeSlipPopup()">ปิด</button></div></div>`;
  w.addEventListener('click', e => { if (e.target === w) closeSlipPopup(); }); document.body.appendChild(w); lockPage(); const g = $('picGo'); if (g) g.onclick = () => sharePic(c, 'my-greek-bowl.png').catch(() => pxToast('ส่งไม่ได้', 'กดค้างที่รูปแทนได้เลยนะ')); }
function goPay(){ const p = $('payCard'); if (p) p.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' }); }
function renderDone(r, o){
  liveSoon(); document.body.classList.add('on-done'); o = o || {};
  $('bar').style.display = 'none';
  const payNow = !r.payLater, h0 = history_().find(h => h.orderId === r.orderId) || {}, state = payNow && (h0.pay === 'จ่ายแล้ว' ? 'paid' : h0.slip ? 'sent' : '');
  if (payNow && !state && !load('greek_pending')) save('greek_pending', r);
  $('app').innerHTML = `
    <div class="done${o.resume ? ' resume' : ''}">
      ${o.resume ? '' : '<div class="g-stage" id="gStage" aria-hidden="true"></div>'}
      <h1 class="h" id="doneT">${!payNow ? 'สั่งเรียบร้อย~ ขอบคุณค่า' : state === 'paid' ? 'จ่ายเรียบร้อย~ ขอบคุณค่า' : state ? 'ส่งสลิปแล้ว~ ขอบคุณค่า' : o.resume ? (o.top ? 'เหลือจ่ายเงินอีกนิดเดียว~' : 'เหลือแนบสลิปอีกขั้นเดียว~') : 'รับออเดอร์แล้ว~<br>เหลือจ่ายเงินอีกนิดเดียว'}</h1>
      ${payNow && !state && !o.resume ? `<button class="btn pay-go" id="payGo" onclick="goPay()"><span>ไปจ่ายเงิน</span><span>${baht(r.total)} ↓</span></button>` : ''}
      <div style="display:flex;align-items:center;gap:10px;margin-top:4px"><span class="sub">เลขออเดอร์</span><span class="oid">${esc(r.orderId)}</span></div>
      <div class="sub" style="margin-top:4px">${esc(r.name || '')} · ${r.cups} ถ้วย</div>
      ${(r.parts || []).length ? `<div class="days">${r.parts.map(p => `<div><b>${esc(roundLabel(p.round || ''))}</b><span>${esc(p.summary || '')}</span><em>${baht(p.total)}</em></div>`).join('')}</div>` : ''}
      ${C && C.pickupInfo ? `<div class="pk-info">${esc(C.pickupInfo)}</div>` : ''}
      ${payCard(r, state)}
      ${o.resume ? '' : `<button class="btn soft my-bowl" onclick="shareBowl()"><span>ส่งรูปถ้วยของฉัน</span></button>`}
      ${payNow && !state ? '' : Bell.view('done')}
      <button class="link" style="margin:14px 0 0" onclick="openHistory()">สั่งผิด? ดูหรือยกเลิกได้ที่ "ออเดอร์ของฉัน"</button>
      <div style="height:10px"></div>
      <button class="btn ${payNow ? 'soft' : ''} center" onclick="render();scrollTo(0,0)"><span>${payNow ? 'กลับหน้าเมนู' : 'สั่งเพิ่ม'}</span></button>
    </div>`;
  lastDone = r;
  if (o.resume){ window.scrollTo(0, 0); const s = $('slipStep'); if (s && !o.top) setTimeout(() => s.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' }), 250); return; }
  window.scrollTo(0,0);
  const seen = GIFTED.has(r.orderId), all = history_(), at = all.findIndex(h => h.orderId === r.orderId); GIFTED.add(r.orderId);
  Results.mount($('gStage'), orderMenus(r), { gift: xmas() && !seen, seen, no: r.no || (at < 0 ? all.length + 1 : all.length - at), onDone: quiet => { if (!quiet && !payNow) setTimeout(() => awardFor(r), 2300); } });      // paying first: the stamps come after the slip
  if (xmas() && !payNow && !seen) setTimeout(() => awardFor(r), 3200); Scene.tick(1);
  const hudEl = document.querySelector('#gStage .rs-hud'); if (hudEl && stampRule()) hudEl.addEventListener('click', e => { if ($('gStage').classList.contains('cooking')) return; e.stopPropagation(); awardFor(r, true); });
}
/* the stamp card with one stamp per cup of this order: once per order by itself (not if the customer has already moved on to paying), any time by tapping the bar */
function awardFor(r, asked){
  const st = stampState(), cups = r.cups || 0; if (!st || !cups) return; const done = load('greek_award') || [];
  if (!asked && (done.indexOf(r.orderId) >= 0 || !document.querySelector('.done') || sheetOpen || $('slipPop') || r.payLater && window.scrollY > 240)) return;
  if (done.indexOf(r.orderId) < 0) save('greek_award', done.concat(r.orderId).slice(-40));
  const mine = myParts().filter(p => p.base === r.orderId && p.status !== 'ยกเลิก').reduce((t, p) => t + (p.cups || 0), 0);      // this order's cups are already in the count (not for a try-out)
  try { Pals.award({ before: Math.max(0, st.n + st.pend - mine), sure: st.n, cups: mine || cups, goal: st.g, reward: st.reward, mark: i => coinImg(i), word: coinWord() }); } catch (e) { closeSlipPopup(); }
}
var lastDone = null;
const GIFTED = new Set();   // the cooking show plays once per order; opening the page again goes straight to the last pose
// one entry per menu in the order (qty summed), for the game scene
function orderMenus(r){
  if (r.menus && r.menus.length) return r.menus;
  const by = {}, list = [];
  (r.items || []).forEach(it => { const m = C && menuOf(it.menuId), pc = m ? pcsOf(m, it.size) : 0, key = it.menuId + (pc ? '#' + pc : '');
    if (!by[key]) { by[key] = { id: key, name: (m ? m.name : it.menuId) + (pc ? ' ' + pc + ' pcs' : ''), qty: 0, fruits: it.fruits || [] }; list.push(by[key]); }
    by[key].qty += it.qty || 1; });
  return list.length ? list : [{ id: 'ORI', name: 'Original', qty: r.cups || 1, fruits: [] }];
}
// shrink the photo on the phone (slips are big), then send it to the shop
function shrink(file){
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1400 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', .85));
    };
    img.onerror = () => reject(new Error('อ่านรูปนี้ไม่ได้ ลองเลือกรูปอื่น'));
    img.src = url;
  });
}
/* ---------- is it really a transfer slip? every Thai bank e-slip carries a small verification QR ----------
   (same format promptparse validates: API "000001" + bank code + transaction ref, CRC at the end; TrueMoney has its own) */
// what the app will use: is this QR text a Thai transfer-slip QR?
const BANKS = {'002':'กรุงเทพ','004':'กสิกรไทย','006':'กรุงไทย','011':'ทีทีบี','014':'ไทยพาณิชย์','022':'ซีไอเอ็มบี','024':'ยูโอบี','025':'กรุงศรี','030':'ออมสิน','033':'ธอส.','034':'ธ.ก.ส.','066':'อิสลาม','067':'ทิสโก้','069':'เกียรตินาคินภัทร','071':'ไทยเครดิต','073':'แลนด์ แอนด์ เฮ้าส์'};
function tlv(s){ const out = {}; let i = 0; while (i + 4 <= s.length){ const t = s.slice(i, i+2), n = parseInt(s.slice(i+2, i+4), 10); if (isNaN(n) || i + 4 + n > s.length) return null; out[t] = s.slice(i+4, i+4+n); i += 4 + n; } return i === s.length ? out : null; }
function slipCrc16(s){ let c = 0xFFFF; for (let i = 0; i < s.length; i++){ c ^= s.charCodeAt(i) << 8; for (let k = 0; k < 8; k++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) : (c << 1); c &= 0xFFFF; } return c.toString(16).toUpperCase().padStart(4,'0'); }
function slipInfo(text){
  text = String(text || '').trim();
  if (!/^\d{4}/.test(text) || text.length < 30) return null;
  const top = tlv(text); if (!top || !top['00']) return null;
  if (!/^(91|63)04[0-9A-Fa-f]{4}$/.test(text.slice(-8)) || slipCrc16(text.slice(0, -4)) !== text.slice(-4).toUpperCase()) return null;
  const sub = tlv(top['00']); if (!sub) return null;
  if (sub['00'] === '000001' && /^\d{3}$/.test(sub['01'] || '') && (sub['02'] || '').length >= 10)
    return { kind: 'bank', bank: sub['01'], bankName: BANKS[sub['01']] || ('ธนาคาร ' + sub['01']), ref: sub['02'] };
  if ((sub['00'] === '01' || sub['01'] === '01') && (sub['03'] || '').length >= 10)
    return { kind: 'truemoney', bankName: 'TrueMoney Wallet', ref: sub['03'] };
  return null;
}
let jsQRload = null;
function loadJsQR(){ return jsQRload || (jsQRload = new Promise((ok, no) => {
  if (window.jsQR) return ok(); const sc = document.createElement('script'); sc.src = 'jsqr.min.js'; sc.onload = ok; sc.onerror = () => no(new Error('โหลดตัวตรวจสลิปไม่ได้')); document.head.appendChild(sc); })); }
// read every QR-ish thing in the picture: try a few sizes, a slip QR is small
function readQR(file){
  return loadJsQR().then(() => new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      for (const max of [1400, 900, 2200]){
        const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
        const hit = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
        if (hit && hit.data) return ok(hit.data);
      }
      ok('');
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('อ่านรูปนี้ไม่ได้ ลองเลือกรูปอื่น')); };
    img.src = url;
  }));
}
function checkSlip(file, orderId){
  return readQR(file).then(text => {
    const s = slipInfo(text);
    if (!text) throw new Error('🚫 รูปนี้ไม่ใช่สลิปโอนเงิน|ต้องเป็นสลิปจากแอปธนาคาร ที่มี QR เล็กๆ อยู่บนสลิป');
    if (!s && /^000201/.test(text)) throw new Error('🚫 รูปนี้เป็น QR สำหรับจ่ายเงิน ไม่ใช่สลิป|โอนเสร็จแล้ว แอปธนาคารจะบันทึกสลิปไว้ในอัลบั้ม เลือกรูปนั้นนะ');
    if (!s) throw new Error('🚫 QR ในรูปนี้ไม่ใช่ QR ของสลิปโอนเงิน|ลองเลือกสลิปที่แอปธนาคารบันทึกไว้');
    // same slip twice? quick check on this phone; the shop's backend checks every phone when it's sent
    const used = load('greek_slip_refs') || {};
    if (used[s.ref] && used[s.ref] !== orderId) throw new Error('🚫 สลิปนี้เคยใช้แล้วกับออเดอร์ ' + used[s.ref] + '|ถ้าโอนใหม่แล้ว เลือกสลิปใบใหม่นะ');
    s.payload = text;
    return s;
  });
}
const slipErr = (box, e, file) => { const [a, b] = String((e && e.message) || 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง').split('|');
  box.classList.add('err');
  box.innerHTML = `<input type="file" accept="image/*" onchange="pickSlip(this)" aria-label="เลือกรูปสลิปใหม่"><span>${esc(a)}</span>${b ? `<span style="font-weight:500;font-size:13px">${esc(b)}</span>` : ''}<span style="font-weight:500;font-size:13px">แตะเพื่อเลือกรูปใหม่</span>`;
  slipFailPopup(a, b, file); };
/* ---------- "try again" popup when a slip doesn't pass (same look as the success one, warm yellow instead of pink) ---------- */
function slipFailPopup(title, sub, file){
  closeSlipPopup(true);
  const pic = file ? URL.createObjectURL(file) : '';
  const w = document.createElement('div'); w.className = 'sp-wrap'; w.id = 'slipPop';
  w.innerHTML = `<div class="sp sp-fail" role="alertdialog" aria-modal="true" aria-labelledby="spT" aria-describedby="spD">
      <div class="sp-top"><div class="sp-banner">OOPS! TRY AGAIN</div>
        <div class="sp-hero bear"><canvas class="sp-bear" aria-hidden="true"></canvas></div></div>
      <div class="sp-body">
        <h2 id="spT">${esc(String(title).replace(/^🚫\s*/, ''))}</h2>
        ${sub ? `<div class="sub" id="spD" style="text-align:center">${esc(sub)}</div>` : ''}
        ${pic ? `<div class="sp-receipt sp-bad"><img src="${pic}" alt="รูปที่เลือก"><div class="sp-lines" style="font-size:13px;color:var(--muted)">รูปที่เลือก<br>ยังไม่ได้ส่งให้ร้าน</div><div class="sp-stamp">✕ NO</div></div>` : ''}
        <label class="btn center sp-pick">เลือกรูปสลิปใหม่<input type="file" accept="image/*" aria-label="เลือกรูปสลิปใหม่" onchange="closeSlipPopup();pickSlip(this)"></label>
        <button class="link" style="align-self:center;margin:2px 0 0" onclick="closeSlipPopup()">ปิด</button>
      </div></div>`;
  w.addEventListener('click', e => { if (e.target === w) closeSlipPopup(); });
  w.dataset.pic = pic;
  document.body.appendChild(w); lockPage(); try { Pals.bust(w.querySelector('.sp-bear'), 'oops'); } catch (e) {}
  if (navigator.vibrate) try { navigator.vibrate(60); } catch(e){}
}
/* ---------- "slip received" popup: 16-bit, same family as the order-complete scene ---------- */
function slipPopup(r, slip, img){
  closeSlipPopup(true);
  const w = document.createElement('div'); w.className = 'sp-wrap'; w.id = 'slipPop';
  w.innerHTML = `<div class="sp" role="dialog" aria-modal="true" aria-labelledby="spT">
      <div class="sp-top"><div class="sp-banner">${slip.verified ? 'PAYMENT OK!' : 'SLIP RECEIVED!'}</div>
        <div class="sp-hero bear"><canvas class="sp-bear" aria-hidden="true"></canvas></div></div>
      <div class="sp-body">
        <h2 id="spT">${slip.verified ? 'จ่ายเงินเรียบร้อย~' : 'ส่งสลิปเรียบร้อย~'}</h2>
        <div class="sub" style="text-align:center">${slip.verified ? 'ธนาคารยืนยันยอดโอนแล้ว ออเดอร์นี้ชำระครบ ✓' : 'ร้านได้รับสลิปแล้ว จะเช็คยอดแล้วอัปเดตสถานะให้ใน "ออเดอร์ของฉัน"'}</div>
        <div class="sp-receipt">
          <img src="${img}" alt="สลิปที่ส่ง">
          <div class="sp-lines">
            <div><span>ออเดอร์</span><b>${esc(r.orderId)}</b></div>
            <div><span>ยอด</span><b>${baht(slip.verified && slip.amount ? slip.amount : r.total)}</b></div>
            <div><span>สลิป</span><b class="th">${esc(slip.bankName)}</b></div>
            <div><span>อ้างอิง</span><b>…${esc(slip.ref.slice(-6))}</b></div>
          </div>
          <div class="sp-stamp">${slip.verified ? 'PAID ✓' : 'SENT ✓'}</div>
        </div>
        <button class="btn center" onclick="closeSlipPopup()">เยี่ยม! กลับไปที่ออเดอร์</button>
        <button class="link" style="align-self:center;margin:2px 0 0" onclick="closeSlipPopup();openHistory()">ดูสถานะใน "ออเดอร์ของฉัน"</button>
      </div></div>`;
  w.addEventListener('click', e => { if (e.target === w) closeSlipPopup(); });
  w._after = () => awardFor(r); document.body.appendChild(w); lockPage(); try { Pals.bust(w.querySelector('.sp-bear'), slip.verified ? 'ok' : 'sent'); } catch (e) {}
  // a little coin burst from behind the bowl
  if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    const hero = w.querySelector('.sp-hero');
    [[-120,-60],[-80,-96],[-30,-112],[30,-112],[80,-96],[120,-60]].forEach((d, i) => {
      const c = document.createElement('img'); c.src = Art.coinURL(); c.className = 'sp-coin'; c.alt = '';
      c.style.setProperty('--dx', d[0] + 'px'); c.style.setProperty('--dy', d[1] + 'px'); c.style.animationDelay = (.25 + i * .05) + 's';
      hero.appendChild(c); });
  }
  setTimeout(() => { const b = w.querySelector('.btn'); if (b) b.focus(); }, 50);
}
// swap = another pop-up takes its place; otherwise what should happen after it (w._after) happens now
function closeSlipPopup(swap){ const w = $('slipPop'); if (!w) return; if (w._bye) w._bye(); if (w._after && swap !== true) setTimeout(w._after, 240); if (w.dataset.pic) setTimeout(() => URL.revokeObjectURL(w.dataset.pic), 1000); w.remove(); if (!sheetOpen) unlockPage(); if (w.dataset.step && !swap && history.state && history.state.pop && !ignorePop){ ignorePop = true; history.back(); } }
// a small copy of an image (data URL) — the preview kept inside the sheet
function shrinkTo(dataUrl, maxW, q){
  return new Promise(ok => { const im = new Image(); im.onload = () => {
    const k = Math.min(1, maxW / im.width), c = document.createElement('canvas');
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', q)); };
    im.onerror = () => ok(''); im.src = dataUrl; });
}
function pickSlip(input){
  const f = input.files && input.files[0]; if (!f) return;
  const box = $('slipBox'), r = load('greek_pending');
  if (!r || !box) return;
  box.classList.remove('err','ok');
  box.innerHTML = '<span class="spin"></span><span>กำลังตรวจสลิป…</span>';
  checkSlip(f, r.orderId).then(s => { box.innerHTML = `<span class="spin"></span><span>สลิป${esc(s.bankName)} ✓ กำลังส่ง…</span>`; sendSlip(r, s, shrink(f), f); }, e => slipErr(box, e, f));
}
function sendSlip(r, slip, picture, f){
  const box = $('slipBox'); let img = '';
  picture.then(p => { img = p; box.innerHTML = `<img src="${img}" alt="สลิปที่เลือก"><span>กำลังส่งสลิป…</span>`; return shrinkTo(img, 360, .7); })
    .then(thumb => call('attachSlip', { orderId: r.orderId, token: r.token, image: img, thumb, slipRef: slip.ref, slipBank: slip.bankName, slipKind: slip.kind, slipPayload: slip.payload, amount: r.total }))
    .then(res => { slip.verified = !!(res && res.verified); slip.amount = res && res.amount; slipAccepted(r, slip, img); })
    // no answer, or "this order already has a slip": look in the shop's sheet before telling anybody to send or pay again
    .catch(e => (e && (e.lost || /จ่ายแล้ว|แนบ.{0,12}แล้ว|มีสลิปแล้ว/.test(e.message)) ? slipArrived(r) : Promise.resolve(null)).then(st => { if (st){ slip.verified = st === 'paid'; return slipAccepted(r, slip, img); }
      slipErr(box, e && e.lost ? new Error('ยังไม่ได้รับคำตอบจากร้าน|สัญญาณอาจหลุด เลือกสลิปใบเดิมส่งอีกครั้งได้เลย ไม่ต้องโอนใหม่') : e, f); }));
}
const slipArrived = r => call('myOrders', { orders: [{ orderId: r.orderId, token: r.token }] }).then(m => { if (m && m.__v) save('greek_live', Object.assign(load('greek_live') || {}, m)); const a = ((m || {})[r.orderId] || []).filter(p => p.status !== 'ยกเลิก');
  return a.length && a.every(p => p.slip || p.pay === 'จ่ายแล้ว') ? a.every(p => p.pay === 'จ่ายแล้ว') ? 'paid' : 'sent' : null; }).catch(() => null);
function slipAccepted(r, slip, img){
  const pend = load('greek_pending'); if (pend && pend.orderId === r.orderId) forget('greek_pending');
  save('greek_history', history_().map(h => h.orderId === r.orderId ? Object.assign(h, slip.verified ? {slip: true, pay: 'จ่ายแล้ว'} : {slip: true}) : h));
  const used = load('greek_slip_refs') || {}; used[slip.ref] = r.orderId; save('greek_slip_refs', used);
  if ($('payCard')) $('payCard').outerHTML = payCard(r, slip.verified ? 'paid' : 'sent', slip, img);
  const t = $('doneT'), go = $('payGo'); if (t) t.textContent = slip.verified ? 'จ่ายเรียบร้อย~ ขอบคุณค่า' : 'ส่งสลิปแล้ว~ ขอบคุณค่า'; if (go) go.remove();
  slipPopup(r, slip, img);
}
function copyText(v, b){
  const span = b.querySelector('span') || b, done = () => { span.textContent = 'คัดลอกแล้ว ✓'; };
  const fallback = () => {
    const t = document.createElement('textarea'); t.value = v; t.setAttribute('readonly','');
    t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
    try { if (document.execCommand('copy')) done(); else span.textContent = v; } catch(e){ span.textContent = v; }
    document.body.removeChild(t);
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(v).then(done).catch(fallback); else fallback();
}

/* ---------- "add to home screen" hint (web version only) ---------- */
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (C) render(); });
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function installCard(){
  if (IS_GAS || !API_URL || standalone() || load('greek_noinstall')) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (!installEvt && !ios) return '';
  return `<div class="install"><img class="pxi face" src="${Pals.faceURL()}" alt=""><div style="flex:1"><b>ติดตั้งเป็นแอป</b>${ios ? Bell.ready() ? 'ออเดอร์กับแต้มตามไปด้วย' : 'กดปุ่มแชร์ ⎋ แล้วเลือก "เพิ่มไปยังหน้าจอโฮม"' : 'เปิดสั่งได้จากหน้าจอมือถือเลย'}</div>
    ${installEvt ? '<button onclick="doInstall()">ติดตั้ง</button>' : Bell.ready() ? `<button onclick="Bell.pop('add')">ดูวิธี</button>` : ''}<button class="x" aria-label="ปิด" onclick="save(\'greek_noinstall\',1);render()">×</button></div>`;
}
function doInstall(){ if (installEvt){ installEvt.prompt(); installEvt = null; render(); } }

/* ---------- order history (kept on this phone; live status from the sheet) ---------- */
const history_ = () => load('greek_history') || [];
const PAY_TXT = {'ยังไม่จ่าย':['ยังไม่จ่าย','warn'], 'ส่งสลิปแล้ว':['ส่งสลิปแล้ว รอร้านเช็ค','info'], 'จ่ายแล้ว':['จ่ายแล้ว','ok']};
const ST_TXT = {'ใหม่':['ร้านได้รับออเดอร์แล้ว','info'], 'ทำแล้ว':['ทำเสร็จแล้ว รอรับ','ok'], 'ส่งแล้ว':['รับของแล้ว','done'], 'ยกเลิก':['ยกเลิก','bad']};
let histLive = {};
function openHistory(){
  histLive = null; renderHistory(); show('histSheet');
  refreshConfig().then(() => { if (sheetOpen === 'histSheet') renderHistory(); }).catch(() => {});
  const list = history_().map(h => ({ orderId: h.orderId, token: h.token }));
  call('myOrders', { orders: list }).then(m => { const moved = !!(m && m.__v) && JSON.stringify(load('greek_live')) !== JSON.stringify(m); if (moved) save('greek_live', m); if ((syncHistory(m) || moved) && !document.querySelector('.done')) render(); histLive = m || {}; renderHistory(); })      // the home card must show the same status
    .catch(() => { histLive = {}; renderHistory('อัปเดตสถานะไม่ได้ตอนนี้ — แสดงข้อมูลที่จำไว้'); });
}
// the sheet is the truth: an order that is no longer in the Orders tab is dropped from this phone too.
// Only trusted when the shop's backend says it is the version that reports every order it found (__v).
function syncHistory(m){
  if (!m || !m.__v) return false;
  const hs = history_(), keep = hs.filter(h => m[h.orderId]);
  const p = load('greek_pending'), dropPending = p && !m[p.orderId] && hs.some(h => h.orderId === p.orderId);
  const settled = id => { const a = (m[id] || []).filter(r => r.status !== 'ยกเลิก'); return a.length > 0 && a.every(r => r.slip || r.pay === 'จ่ายแล้ว'); };
  const paid = p && settled(p.orderId); let upd = false; keep.forEach(h => { if (!h.payLater && !h.slip && settled(h.orderId)){ h.slip = true; upd = true; } });
  if (dropPending || paid) { forget('greek_pending'); }
  if (keep.length === hs.length && !upd) return !!(dropPending || paid);
  save('greek_history', keep);
  return true;
}
// quiet check when the app opens / comes back, so the home screen (badge, "แนบสลิป" banner) matches the sheet
let syncAt = 0;
function quietSync(){
  if (!C || !history_().length || Date.now() - syncAt < 60000) return; syncAt = Date.now();      // at most once a minute
  call('myOrders', { orders: history_().map(h => ({ orderId: h.orderId, token: h.token })) }).then(m => {
    const changed = m && m.__v && JSON.stringify(load('greek_live')) !== JSON.stringify(m);
    if (changed) save('greek_live', m);
    if ((syncHistory(m) || changed) && !sheetOpen && !document.querySelector('.done')) render();
    if (sheetOpen === 'histSheet') { histLive = m; renderHistory(); }
  }).catch(() => {});
}
function renderHistory(note){
  const hs = history_(), fmt = t => { const d = new Date(t); return d.getDate() + ' ' + d.toLocaleDateString('en-US', { month: 'short' }) + ' · ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + ' น.'; };
  const chip = (map, v) => { const x = map[v]; return x ? `<span class="chip ${x[1]}">${esc(x[0])}</span>` : ''; };
  $('histInner').innerHTML = `
    <div style="padding-top:16px"><button class="back-btn" onclick="closeSheets()">${ICON.back}<span>กลับ</span></button></div>
    <h2 class="h" style="margin:14px 0 0;font-size:26px">ออเดอร์ของฉัน</h2>
    <div class="sub" style="font-size:13px">${histLive === null ? '<span class="spin"></span> กำลังอัปเดตสถานะ…' : esc(note || 'สถานะล่าสุดจากร้าน')}</div>
    ${C.open ? '' : `<div class="closed${C.checking ? ' checking' : ''}${Poll.voting() ? ' vote' : ''}" style="margin-top:12px">${esc(C.closedMsg)}${C.checking ? '' : ' · สั่งซ้ำได้ตอนร้านเปิด'}</div>`}
    ${hs.map((h, k) => { const live = histLive && histLive[h.orderId];
      const rows = live || (h.parts || []).map(p => ({ id: p.orderId, round: p.round, total: p.total }));
      const alive = live ? live.filter(r => r.status !== 'ยกเลิก') : rows;
      const needSlip = !h.payLater && !h.slip && alive.length && !(live && alive.every(r => r.slip || r.pay === 'จ่ายแล้ว'));
      // before the sheet answers, offer cancel on anything this phone hasn't sent a slip for; the server re-checks on tap
      const canCancel = r => live ? (r.pay === 'ยังไม่จ่าย' && !r.slip && (!r.status || r.status === 'ใหม่')) : !h.slip;
      const cancellable = rows.filter(canCancel);
      return `<div class="box hcard">
        <div class="hhead"><b>${esc(h.orderId)}</b><span>${fmt(h.at)}</span></div>
        ${rows.map(r => { const part = (h.parts || []).find(p => p.orderId === r.id) || {};
          return `<div class="hrow"><div><b>${esc(roundLabel(r.round || ''))}</b><small>${esc(part.summary || '')}</small>
            ${live && r.status !== 'ยกเลิก' ? stageBar(r.status, r.round) : ''}
            <div class="chips">${live ? (r.status === 'ยกเลิก' ? chip(ST_TXT, r.status) : chip(PAY_TXT, r.pay)) : ''}</div>
            ${live && !IS_GAS && !API_URL && r.status !== 'ยกเลิก' ? `<button class="link" style="font-size:12px" onclick="uatNextStatus('${r.id}')">UAT: ร้านเปลี่ยนสถานะ ▶</button>` : ''}
            ${live && r.pay === 'ยังไม่จ่าย' && (r.status === 'ทำแล้ว' || r.status === 'กำลังทำ') ? '<small class="nocan">ร้านทำแล้ว ยกเลิกเองไม่ได้ ทักร้านได้เลยนะ</small>' : ''}
            ${rows.length > 1 && canCancel(r) && SAFE_ID.test(r.id) ? `<button class="link del" onclick="askCancel(this, ${k}, '${r.id}')">ยกเลิกวันนี้</button>` : ''}</div>
            <em style="${r.status === 'ยกเลิก' ? 'text-decoration:line-through;opacity:.5' : ''}">${baht(r.total)}</em></div>`; }).join('')}
        <div class="hfoot"><span>${h.payLater ? 'จ่ายตอนรับของ' : 'จ่ายเลย'} · ${alive.length ? 'รวม ' + baht(live ? alive.reduce((t,r) => t + r.total, 0) : h.total) : 'ยกเลิกทั้งออเดอร์แล้ว'}</span>
          <span style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">${rows.length === 1 && cancellable.length ? `<button class="mini danger" onclick="askCancel(this, ${k}, '')">ยกเลิกออเดอร์</button>` : ''}
          ${rows.length > 1 && cancellable.length > 1 ? `<button class="mini danger" onclick="askCancel(this, ${k}, '')">ยกเลิกทั้งหมด</button>` : ''}
          ${needSlip ? `<button class="mini pink" onclick="slipFromHistory(${k})">จ่าย / แนบสลิป</button>` : ''}
          <button class="mini" onclick="reorder(${k})" ${C.open ? '' : 'disabled title="ร้านปิดรับอยู่"'}>สั่งซ้ำ</button></span></div>
      </div>`; }).join('')}
    ${hs.length ? '' : '<div class="box" style="text-align:center;color:var(--muted)">ยังไม่มีออเดอร์</div>'}
    <div class="sub" style="font-size:12px;text-align:center;margin-top:14px">เก็บไว้ในมือถือเครื่องนี้ · 30 ออเดอร์ล่าสุด<br>${Bell.giveLink()}</div>`;
}
// two taps to cancel, so a stray tap never cancels an order
function askCancel(btn, k, partId){
  if (!btn.dataset.armed){
    btn.dataset.armed = '1'; btn.dataset.label = btn.textContent; btn.textContent = 'แตะอีกครั้งเพื่อยืนยัน'; btn.classList.add('armed');
    setTimeout(() => { if (btn.isConnected && btn.dataset.armed){ delete btn.dataset.armed; btn.textContent = btn.dataset.label; btn.classList.remove('armed'); } }, 4000);
    return;
  }
  const h = history_()[k]; btn.disabled = true; btn.textContent = 'กำลังยกเลิก…';
  call('cancelOrder', { orderId: h.orderId, token: h.token, partId: partId || '', device: deviceId() }).then(m => {
    histLive = Object.assign(histLive || {}, m || {});
    const rows = (m || {})[h.orderId] || [];
    if (rows.length && rows.every(r => r.status === 'ยกเลิก')){ const p = load('greek_pending'); if (p && p.orderId === h.orderId) { forget('greek_pending'); } }
    renderHistory('ยกเลิกเรียบร้อย');
  }).catch(e => renderHistory((e && e.message) || 'ยกเลิกไม่สำเร็จ ลองใหม่อีกครั้ง'));
}
function slipFromHistory(k){
  const h = Object.assign({}, history_()[k]), live = histLive && histLive[h.orderId];
  // a day the customer cancelled shouldn't be in the QR amount
  if (live) { const alive = live.filter(r => r.status !== 'ยกเลิก'); h.total = alive.reduce((t,r) => t + r.total, 0);
    h.parts = (h.parts || []).filter(p => alive.some(r => r.id === p.orderId)); h.cups = alive.length ? h.cups : 0; }
  save('greek_pending', h); closeSheets({stay: true}); renderDone(h, { resume: true, top: true }); }      // straight to the QR, no show
function reorder(k){
  if (!C.open) return;
  const h = history_()[k];
  if (!h) return;
  const free = it => { const c = JSON.parse(JSON.stringify(it)); if (c.reward){ const sc = scoopAddon(menuOf(c.menuId)); delete c.reward; if (sc && c.addons && c.addons[sc.id]){ if (--c.addons[sc.id] < 1) delete c.addons[sc.id]; } }      // the free scoop was for that order
    Object.keys(c.addons || {}).forEach(id => { if (!addonOf(id)) delete c.addons[id]; }); return c; };
  const add = (h.items || []).filter(it => { const m = menuOf(it.menuId); return m && !(m.sizes && m.sizes.length && !sizeOf(m, it.size)); }).map(it => Object.assign(free(it), {
    round: okRound(it.round) ? it.round : (liveRounds().length === 1 ? liveRounds()[0] : ''),
    fruits: (it.fruits || []).slice() }));      // a fruit that is gone stays on the line, so the cart asks for another one instead of quietly making a smaller cup
  if (!add.length) { pxToast('เมนูในออเดอร์นั้นไม่มีในรอบนี้', 'ลองเลือกเมนูอื่นดูนะ'); return; }
  cart = cart.concat(add); save('greek_cart', cart);
  closeSheets({stay: true}); render(); setTimeout(openCart, 260);
}

/* ---------- sheets ---------- */
/* each open sheet is a step in the browser history, so the phone's back button / swipe closes it
   instead of leaving the app; closing a fruit sheet opened from the cart goes back to the cart */
let sheetOpen = null, ignorePop = false;
/* while a sheet is open the page behind must not move (iPhone Safari otherwise scrolls it and the toolbar jumps):
   pin the body where it is, and put it back exactly there when the sheet closes */
let lockY = null;
try { history.scrollRestoration = 'manual'; } catch(e){}   // closing a sheet uses history.back(); keep our own scroll position
function lockPage(){
  if (lockY !== null) return;
  lockY = window.scrollY || 0;
  Object.assign(document.body.style, { position: 'fixed', top: -lockY + 'px', left: '0', right: '0', width: '100%' });
}
function unlockPage(){
  if (lockY === null) return;
  Object.assign(document.body.style, { position: '', top: '', left: '', right: '', width: '' });
  window.scrollTo(0, lockY); lockY = null;
}
function show(id){
  liveSoon();
  lockPage();
  $('overlay').classList.add('show'); $(id).classList.add('show'); $(id).scrollTop = 0;
  const had = !!sheetOpen; sheetOpen = id; document.body.classList.add('sheet-on');
  try { history[had ? 'replaceState' : 'pushState']({sheet: id}, ''); } catch(e){}
}
function hideSheets(){ Stage.stop(); ['itemSheet','cartSheet','histSheet','pollSheet'].forEach(id => $(id).classList.remove('show')); Poll.stop(); $('overlay').classList.remove('show'); document.body.classList.remove('sheet-on'); sheetOpen = null; unlockPage(); liveSoon(); }
function closeSheets(opts){
  const toCart = sheetOpen === 'itemSheet' && editIndex >= 0 && !(opts && opts.stay);
  hideSheets();
  if (history.state && history.state.sheet && !ignorePop){ ignorePop = true; history.back(); }      // one step only: closing twice in a hurry must not leave the app
  if (toCart) setTimeout(openCart, 260);
}
window.addEventListener('popstate', () => {
  if (ignorePop){ ignorePop = false; return; }
  { const w = $('slipPop'); if (w && w.dataset.step){ closeSlipPopup('back'); return; } }
  if (sheetOpen) closeSheets();                                   // phone back button on a sheet
  else if (document.querySelector('.done')) render();             // back from the "ordered" screen
});

/* ---------- boot ---------- */


/* ---------- my orders, part by part, with the shop's latest status (falls back to what this phone remembers) ---------- */
function myParts(){
  const live = load('greek_live') || {}, out = [];
  history_().forEach(h => { const lp = live[h.orderId];
    (h.parts || []).forEach(p => { const l = lp && lp.find(x => x.id === p.orderId);
      out.push({ id: p.orderId, base: h.orderId, round: l ? l.round : p.round, cups: p.cups || 0, total: l ? l.total : p.total, summary: p.summary || '',
        pay: l && l.pay !== 'ยังไม่จ่าย' ? l.pay : h.pay || (h.slip ? 'ส่งสลิปแล้ว' : 'ยังไม่จ่าย'), status: l ? l.status : 'ใหม่', payLater: !!h.payLater }); }); });
  return out;
}
const dayDiff = r => { const d = roundDate(r); return d ? Math.round((d - todayBKK()) / 864e5) : null; };


/* ---------- order progress: a 4-step arcade energy bar (ORDER IN → COOKING → READY! → CLEAR!) ----------
   from the shop's "สถานะออเดอร์": ใหม่ → (pickup day reached = cooking) → ทำแล้ว → ส่งแล้ว */
const STAGES = [['Order in', 'รับออเดอร์แล้ว', 'รับออเดอร์'], ['Cooking', 'กำลังเตรียม', 'กำลังทำ'], ['Ready!', 'พร้อมรับแล้ว', 'พร้อมรับ'], ['Clear!', 'รับของแล้ว', 'รับแล้ว']];
function stageOf(status, round){
  if (status === 'ยกเลิก') return -1;
  if (status === 'ส่งแล้ว') return 3;
  if (status === 'ทำแล้ว') return 2;
  if (status === 'กำลังทำ') return 1;
  const k = dayDiff(round); return k !== null && k <= 0 ? 1 : 0;
}
function stageBar(status, round, compact){
  const s = stageOf(status, round); if (s < 0) return '';
  return `<div class="hp s${s}${compact ? ' sm' : ''}" role="img" aria-label="สถานะออเดอร์: ${STAGES[s][1]} (${s + 1} จาก 4)">
    <div class="hp-top"><span class="hp-lv">${STAGES[s][0]}</span><b>${STAGES[s][1]}</b><span class="hp-n">${s + 1}/4</span></div>
    <div class="hp-bar">${[0, 1, 2, 3].map(i => `<i class="${i < s ? 'full' : i === s ? 'now' : ''}"></i>`).join('')}</div>
    ${compact ? '' : `<div class="hp-steps">${STAGES.map((x, i) => `<span class="${i === s ? 'hp-cur' : i < s ? 'hp-past' : ''}">${x[2]}</span>`).join('')}</div>`}
  </div>`;
}
function uatNextStatus(id){
  const order = ['ใหม่', 'ทำแล้ว', 'ส่งแล้ว'], m = load('demo_status') || {};
  m[id] = order[(order.indexOf(m[id] || 'ใหม่') + 1) % order.length]; save('demo_status', m); openHistory();
}
/* ---------- idea 2: "pick up today / tomorrow" card on the home page ---------- */
function pickupBanner(){
  if (!C || !C.pickup) return '';                        // Settings pickup_banner = TRUE
  const hide = load('greek_pk_hide') || [];
  const due = myParts().filter(p => { const k = dayDiff(p.round); return (k === 0 || k === 1) && p.status !== 'ยกเลิก' && p.status !== 'ส่งแล้ว' && hide.indexOf(p.id + '@' + p.round) < 0; });
  if (!due.length) return '';
  const today = due.some(p => dayDiff(p.round) === 0), list = due.filter(p => dayDiff(p.round) === (today ? 0 : 1));
  const tag = p => p.pay === 'จ่ายแล้ว' ? '<span class="chip ok">จ่ายแล้ว ✓</span>'
    : p.payLater ? `<span class="chip warn">จ่ายตอนรับ ${baht(p.total)}</span>` : p.pay === 'ส่งสลิปแล้ว' ? '<span class="chip info">ส่งสลิปแล้ว</span>' : `<span class="chip warn">ยังไม่จ่าย ${baht(p.total)}</span>`;
  const ready = () => '';
  return `<div class="pickup${today ? ' today' : ''}" role="status">
    <div class="pk-head"><span class="pk-icon" aria-hidden="true"><img class="pxi face" src="${Pals.faceURL()}" alt=""></span>
      <div style="flex:1"><div class="pk-kick">${today ? 'Today' : 'Tomorrow'}</div><b>${today ? 'วันนี้มารับของนะ~' : 'พรุ่งนี้มารับของนะ~'}</b><small>${esc(roundLabel(list[0].round))}</small>${C.pickupInfo ? `<small>${esc(C.pickupInfo)}</small>` : ''}</div>
      <button class="pk-x" aria-label="ซ่อน" onclick="hidePickup()">×</button></div>
    ${list.map(p => `<div class="pk-row"><div><span>${esc(p.summary || 'ออเดอร์ ' + p.id)}</span><small>${esc(p.id)}</small></div><b>${baht(p.total)}</b></div>
      ${stageBar(p.status, p.round, true)}<div class="pk-tags">${tag(p)}${ready(p)}</div>`).join('')}
    <button class="link pk-go" onclick="openHistory()">ดูออเดอร์ของฉัน</button>
  </div>`;
}
function hidePickup(){
  const hide = load('greek_pk_hide') || [];
  myParts().forEach(p => { const k = dayDiff(p.round); if (k === 0 || k === 1) hide.push(p.id + '@' + p.round); });
  save('greek_pk_hide', hide.slice(-60)); render();
}

/* ---------- idea 1: pixel stamp card — every cup = 1 coin, a full card = a reward ---------- */
const stampRule = () => C && C.stamp && C.stamp.goal > 0 ? C.stamp : null;
// a coin counts once the shop has confirmed the cup (paid or picked up); before that it shows as a faded "pending" coin
const coinOk = p => p.pay === 'จ่ายแล้ว' || p.status === 'ส่งแล้ว';
// orders that drop off the 30-order history: their confirmed cups / used rewards are kept here (and their id + token, so the shop can re-count)
const stampBook = () => Object.assign({ cups: 0, used: 0, proof: [] }, load('greek_stamp_book') || {});
function bookStamps(dropped){
  if (!dropped || !dropped.length) return;
  const book = stampBook(), live = load('greek_live') || {}, have = new Set(book.proof.map(x => x.orderId));
  dropped.forEach(h => { if (!h || !h.orderId || have.has(h.orderId)) return;
    const lp = live[h.orderId] || [];
    (h.parts || []).forEach(p => { const l = lp.find(x => x.id === p.orderId); if (!l || l.status === 'ยกเลิก') return;
      if (coinOk(l)) book.cups += p.cups || 0; });
    (h.items || []).forEach(it => { if (!it.reward) return; const l = lp.find(x => x.round === it.round) || lp[0]; if (!l || l.status !== 'ยกเลิก') book.used++; });
    if (h.token) book.proof.push({ orderId: h.orderId, token: h.token }); have.add(h.orderId); });
  book.proof = book.proof.slice(-300); save('greek_stamp_book', book);
}
function rewardsUsed(){
  const parts = myParts(); let used = 0;
  history_().forEach(h => (h.items || []).forEach(it => { if (!it.reward) return;
    const p = parts.find(x => x.base === h.orderId && x.round === it.round) || parts.find(x => x.base === h.orderId);
    if (!p || p.status !== 'ยกเลิก') used++; }));
  return used + stampBook().used;
}
function stampState(){
  const r = stampRule(); if (!r) return null;
  const parts = myParts().filter(p => p.status !== 'ยกเลิก'), cups = list => list.reduce((t, p) => t + (p.cups || 0), 0);
  const demo = !IS_GAS && !API_URL;
  const n = cups(parts.filter(coinOk)) + stampBook().cups + (demo ? (load('uat_stamps') || 0) : 0), pend = cups(parts.filter(p => !coinOk(p)));
  const g = r.goal, earned = Math.floor(n / g), used = rewardsUsed(), avail = Math.max(0, earned - used);
  const k = n % g === 0 && n > 0 && avail > 0 ? g : n % g;      // a full card stays full until its reward is used
  return { n, pend, g, k, earned, used, avail, left: g - k, reward: r.reward };
}
// rewards still free to use in this order (cups already in the cart with a reward count as used)
const rewardsLeft = () => { const st = stampState(); return st ? st.avail - cart.filter((it, i) => it.reward && i !== editIndex).length : 0; };
const rewardMenus = () => C.menu.filter(m => scoopAddon(m));
var rewardArmed = false;
const XBAUBLE = ['#E8434F', '#F7C948', '#3BAF6A', '#5AA7E8'];
const coinImg = (i, cls) => `<img class="pxi${cls ? ' ' + cls : ''}" src="${xmas() ? Art.baubleURL(XBAUBLE[i % 4]) : Pals.pawURL()}" alt="">`;
const coinWord = () => xmas() ? 'ลูกบอล' : 'ดวง';
function stampCard(){
  const st = stampState(); if (!st) return '';
  const left = rewardsLeft(), prize = `<b>${esc(st.reward)}</b>`;
  const inCart = cart.some(it => it.reward) && left <= 0, can = C.open || C.checking;
  return Walk.html(st, left > 0, rewardArmed && C.open ? 'แตะเมนูที่มีกรอบทองด้านล่าง เพื่อใช้สิทธิ์' : inCart ? `ใส่ ${prize} ในตะกร้าแล้ว ${can ? 'กดยืนยันสั่งได้เลย' : 'รอร้านเปิดนะ'}`
    : left > 0 ? `มี <b>${left} สิทธิ์</b> ${prize} ${can ? 'แตะเพื่อใช้' : 'เก็บไว้ใช้ตอนร้านเปิดนะ'}` : st.pend >= st.left ? `ครบแล้ว! รอร้านยืนยัน ${st.pend} ถ้วย` : `อีก <b>${st.left} ถ้วย</b> ได้ ${prize}${st.pend ? ` <i>รอร้านยืนยัน ${st.pend}</i>` : ''}`);
}
function openStamps(){
  const st = stampState(); if (!st) return;
  closeSlipPopup(true);
  const left = rewardsLeft(), demo = !IS_GAS && !API_URL;
  // only coins that are new since the last look get the little pop — no bouncing every time
  const seen = load('greek_stamp_seen'), fresh = seen === null ? 0 : Math.max(0, st.n - seen);
  save('greek_stamp_seen', st.n);
  const faded = Math.min(st.pend, st.g - st.k);
  const slot = i => i < st.k ? `<span class="st-slot on${i >= st.k - fresh ? ' pop' : ''}" style="animation-delay:${Math.max(0, i - (st.k - fresh)) * 120}ms">${coinImg(i)}</span>`
    : i < st.k + faded ? `<span class="st-slot wait">${coinImg(i)}<em>รอ</em></span>` : `<span class="st-slot">${i + 1}</span>`;
  // Christmas with a 10-cup card: the slots make a tree (4-3-2-1 from the bottom up), the star lights up when it's full
  const tree = xmas() && st.g === 10;
  const rows = [[9], [7, 8], [4, 5, 6], [0, 1, 2, 3]];
  const grid = tree ? `<div class="xt"><img class="xt-star pxi" src="${Art.starURL(st.k >= st.g)}" alt="">
      ${rows.map(r => `<div class="xt-row">${r.map(slot).join('')}</div>`).join('')}
      <div class="xt-foot"><span class="xt-trunk"></span>${left > 0 ? `<img class="xt-gift pxi" src="${Art.giftURL()}" alt="">` : ''}</div></div>`
    : `<div class="st-grid">${Array.from({ length: st.g }, (_, i) => slot(i)).join('')}</div>`;
  const names = rewardMenus().map(m => m.name).join(' / ');
  const w = document.createElement('div'); w.className = 'sp-wrap'; w.id = 'slipPop';
  w.innerHTML = `<div class="sp sp-coins" role="dialog" aria-modal="true" aria-labelledby="spT">
      <div class="sp-top"><div class="sp-banner">${left > 0 ? (xmas() ? 'GIFT READY!' : 'REWARD READY!') : (tree ? 'MY XMAS TREE' : 'STAMP CARD')}</div>
        ${grid}</div>
      <div class="sp-body">
        <h2 id="spT" class="h" style="text-align:center;margin:0;font-size:28px">${left > 0 ? `มี ${left} สิทธิ์ ${esc(st.reward)}!` : `${st.k} / ${st.g} ${coinWord()}`}</h2>
        <div class="sub" style="text-align:center">${left > 0 ? `${C.open ? 'กดใช้สิทธิ์ แล้วเลือกเมนู' : 'ร้านเปิดเมื่อไหร่ ใช้ได้กับ'} (${esc(names)})<br>ร้านใส่ Scoop เพิ่มให้ 1 ลูก <b>ไม่คิดเงิน</b>` : `ทุก 1 ถ้วย = 1 ${coinWord()} · ครบ ${st.g} ${coinWord()} รับ <b>${esc(st.reward)}</b><br>${st.pend >= st.left ? 'ครบแล้ว! รอร้านยืนยันก่อนนะ' : `อีก ${st.left} ถ้วยเท่านั้น!`}`}</div>
        ${st.pend ? `<div class="st-note">${coinImg(0, 'wait')} ${coinWord()}จาง = รอร้านยืนยัน ${st.pend} ถ้วย (นับเมื่อจ่ายแล้วหรือรับของแล้ว)</div>` : ''}
        ${st.earned ? `<div class="st-earned">🏆 สะสมครบมาแล้ว ${st.earned} ครั้ง · ใช้ไปแล้ว ${st.used} ครั้ง</div>` : ''}
        ${load('greek_back') ? '' : `<div id="backBox" class="st-back"><button class="link" onclick="askBack()">มีลิงก์คืนแต้มจากร้าน? แตะที่นี่</button></div>`}
        ${left > 0 && C.open ? `<button class="btn center gold" onclick="armReward()">🎁 ใช้สิทธิ์เลย</button>` : ''}
        ${demo ? `<div class="uat-row"><button class="mini" onclick="uatStamp(1)">+1 ถ้วย</button><button class="mini" onclick="uatConfirm()">ร้านยืนยันทุกออเดอร์</button><button class="mini" onclick="uatStamp(0)">ล้าง</button></div><div class="sub" style="text-align:center;font-size:11px">ปุ่มเทสเฉพาะ UAT</div>` : ''}
        <button class="${left > 0 && C.open ? 'link' : 'btn center'}" ${left > 0 && C.open ? 'style="align-self:center"' : ''} onclick="closeSlipPopup()">${left > 0 && C.open ? 'ไว้ใช้ทีหลัง' : 'โอเค!'}</button>
      </div></div>`;
  w.addEventListener('click', e => { if (e.target === w) closeSlipPopup(); });
  w.dataset.step = 1; document.body.appendChild(w); lockPage(); try { if (!(history.state && history.state.pop)) history.pushState({ pop: 1 }, ''); } catch (e) {}
}
/* ---------- one time only: the shop gives stamps back that phones had forgotten (orders of 28 Nov – 4 Dec 2026) ----------
   Every customer gets an own link, ?stamp=…: the numbers, cups and keys of the orders behind the lost stamps. 60% of them come back, rounded down.
   Orders this phone still knows are left out, so nothing counts twice; the shop re-counts from the same keys when a free scoop is used. */
const BACK_SHARE = 60;
// bytes: how many orders · per order: number (2), cups (1), key (16) · the name · checksum (2)
function readBack(text){
  const m = String(text || '').match(/[?&]stamp=([A-Za-z0-9_-]{24,})/) || String(text || '').trim().match(/^([A-Za-z0-9_-]{24,})$/); if (!m) return null;
  try { const b = Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), n = b[0], end = 1 + n * 19, orders = []; let sum = 7; for (let i = 0; i < b.length - 2; i++) sum = (sum * 31 + b[i]) % 65521;
    if (!n || b.length < end + 2 || sum !== b[b.length - 2] * 256 + b[b.length - 1]) return null;
    for (let i = 0; i < n; i++){ const o = 1 + i * 19, k = [...b.slice(o + 3, o + 19)].map(x => ('0' + x.toString(16)).slice(-2)).join(''); orders.push({ orderId: 'G' + ('000' + (b[o] * 256 + b[o + 1])).slice(-4), cups: b[o + 2], token: k.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-') }); }
    return { name: new TextDecoder().decode(b.slice(end, b.length - 2)), orders }; } catch (e) { return null; } }
function giveBack(d, auto){
  const book = stampBook(), before = (stampState() || { n: 0 }).n, have = new Set(history_().map(h => h.orderId).concat(book.proof.map(x => x.orderId))), lost = d.orders.filter(o => !have.has(o.orderId)), got = Math.floor(lost.reduce((t, o) => t + o.cups, 0) * BACK_SHARE / 100);
  save('greek_back', 1); if (auto && !got) return 0; if (lost.length){ book.cups += got; lost.forEach(o => book.proof.push({ orderId: o.orderId, token: o.token })); save('greek_stamp_book', book); } if (got) save('greek_walk', before);      // the bear walks on from where he stood
  if (!info.name.trim() && d.name){ info.name = d.name; save('greek_form', { name: d.name }); }
  if (!document.querySelector('.done')) render(); const s = document.querySelector('.stamp'); if (s && !sheetOpen) setTimeout(() => s.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'center' }), 320);
  pxToast(got ? `ยินดีต้อนรับกลับ ${d.name}~` : 'รับแต้มคืนไปแล้ว~', got ? `ร้านคืนแต้มสะสมให้ ${got} แต้ม` : `ตอนนี้มี ${(stampState() || { n: 0 }).n} แต้ม`); return got; }
// opened from the link
function backFromLink(){ const t = load('greek_back_in'); if (!t || !C || !C.stamp) return; if ($('gate')){ setTimeout(backFromLink, 250); return; } forget('greek_back_in'); const d = readBack(t); if (d) giveBack(d); else pxToast('ลิงก์คืนแต้มไม่ครบ', 'ลองแตะลิงก์จากร้านอีกครั้ง หรือทักร้านนะ'); }
/* by itself: the app asks the shop whether stamps are waiting for this phone, or for the name used to order (when it opens, and when a name was just filled in) */
let backBusy = false; const whenFree = f => $('gate') || $('slipPop') || sheetOpen || document.querySelector('.done') ? setTimeout(() => whenFree(f), 500) : f();
function autoBack(){ const n = info.name.trim(), t = load('greek_back_try') || {}; if (!API_URL || !C || !C.back || !C.stamp || backBusy || load('greek_back') || load('greek_back_in') || t.n === n && Date.now() - t.at < 2 * 864e5) return; backBusy = true;
  call('stampBack', { device: deviceId(), name: n }).then(r => { const d = r && r.stamp ? readBack('?stamp=' + r.stamp) : null; if (d) whenFree(() => { if (!load('greek_back')) giveBack(d, true); }); else save('greek_back_try', { n, at: Date.now() }); }).catch(() => {}).then(() => { backBusy = false; }); }
// the app from the home screen can't be opened with a link: paste the shop's message instead
function askBack(){ const b = $('backBox'); if (!b) return; b.innerHTML = `<label class="f" for="bkIn">วางข้อความหรือลิงก์ที่ร้านส่งให้</label><input id="bkIn" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="แตะค้างแล้วเลือกวาง" oninput="tryBack()"><div class="err" id="bkErr" role="alert"></div>`; const i = $('bkIn'); i.focus({ preventScroll: true }); i.scrollIntoView({ block: 'center' }); }
function tryBack(){ const i = $('bkIn'), d = readBack(i.value), e = $('bkErr'); if (d){ i.blur(); closeSlipPopup(); setTimeout(() => giveBack(d), 60); return; } e.style.display = i.value.trim() ? 'block' : 'none'; e.textContent = 'ยังไม่ใช่ลิงก์คืนแต้ม ก๊อปข้อความจากร้านมาทั้งก้อนเลยนะ'; }
// "use it": highlight the menus that can take a free scoop; opening one switches the reward on
function armReward(){
  closeSlipPopup(); rewardArmed = true; render();
  pxToast('แตะเลือกเมนูที่อยากได้ Scoop ฟรี', 'เมนูที่ใช้สิทธิ์ได้มีกรอบทอง · ' + rewardMenus().map(m => m.name).join(' / '));
  const first = document.querySelector('.menu.arm'); if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function rewardRow(m){
  if (!stampRule() || !scoopAddon(m)) return '';
  const left = rewardsLeft(); if (left <= 0 && !draft.reward) return '';
  return `<div class="row reward" id="row-RWD"><div class="lbl">🎁 ใช้สิทธิ์ Scoop ฟรี<small>${draft.reward ? 'ใช้กับถ้วยนี้แล้ว · ไม่คิดเงิน' : `มี ${left} สิทธิ์ · เพิ่ม Scoop 1 ลูก ไม่คิดเงิน`}</small></div>
    <button class="switch" id="ad-RWD" aria-label="ใช้สิทธิ์ Scoop ฟรี" onclick="toggleReward()"></button></div>`;
}
function toggleReward(){
  const m = menuOf(draft.menuId), sc = scoopAddon(m); if (!sc) return;
  if (!draft.reward){
    if (rewardsLeft() <= 0) return;
    draft.reward = 1; draft.addons[sc.id] = Math.min(sc.max, (draft.addons[sc.id] || 0) + 1);
    if (draft.qty > 1) draft.qty = 1;
    if (editIndex < 0 && draft.days.length > 1){ draft.days = [draft.days[0]]; draft.round = draft.days[0]; }
    refreshItem();
    setTimeout(() => Stage.pop('FREE!', true), 350);
    const r = $('row-RWD'); if (r){ r.querySelector('small').textContent = 'ใช้กับถ้วยนี้แล้ว · ไม่คิดเงิน'; r.classList.remove('flash'); r.getBoundingClientRect(); r.classList.add('flash'); }
  } else {
    draft.reward = 0; const n = (draft.addons[sc.id] || 0) - 1; if (n > 0) draft.addons[sc.id] = n; else delete draft.addons[sc.id];
    refreshItem(); const r = $('row-RWD'); if (r) r.querySelector('small').textContent = `มี ${rewardsLeft()} สิทธิ์ · เพิ่ม Scoop 1 ลูก ไม่คิดเงิน`;
  }
}
function uatStamp(d){ save('uat_stamps', d ? (load('uat_stamps') || 0) + d : 0); if (!d){ save('demo_done', []); save('greek_stamp_seen', 0); save('greek_stamp_book', null); } closeSlipPopup(); render(); openStamps(); }
function uatConfirm(){ save('demo_done', myParts().map(p => p.id)); call('myOrders', { orders: history_().map(h => ({ orderId: h.orderId, token: h.token })) })
  .then(m => { save('greek_live', m); closeSlipPopup(); render(); openStamps(); }); }
// order-complete scene: solid = confirmed coins, the new cups fill in as "pending"
function stampHud(cups){
  const st = stampState(); if (!st) return '';
  const solid = st.k / st.g * 100, to = Math.min(100, (st.k + st.pend) / st.g * 100);
  return `<img class="pxi" src="${Pals.pawURL()}" width="32" height="32" alt=""><div class="g-bar"><b style="width:${solid}%"></b><i class="st" style="--from:${solid}%;--to:${to}%"></i></div><span>+${cups}</span>`;
}
/* ---------- hidden menu teaser (Settings "hidden_menu" = the line under HIDDEN MENU; blank = not shown) ---------- */
function openHidden(){
  closeSlipPopup(true);
  const w = document.createElement('div'); w.className = 'sp-wrap'; w.id = 'slipPop';
  w.innerHTML = `<div class="sp sp-hid" role="dialog" aria-modal="true" aria-labelledby="spT">
      <div class="sp-top"><div class="sp-banner">NEW MENU</div>
        <div class="sp-hero"><img class="bigq pxi" src="${Art.qURL()}" width="112" height="112" alt="เครื่องหมายคำถาม"></div></div>
      <div class="sp-body">
        <h2 id="spT">เมนูใหม่ เร็วๆ นี้</h2>
        <div class="sub" style="text-align:center">${esc(C.hidden)}<br>ยังบอกไม่ได้ว่าคืออะไร… รอลุ้นกันนะ~</div>
        <div class="hid-rows"><div><span>ชื่อเมนู</span><b>???</b></div><div><span>ราคา</span><b>฿ ???</b></div><div><span>ผลไม้</span><b>???</b></div></div>
        <button class="btn center locked" disabled>🔒 ยังสั่งไม่ได้ · เร็วๆ นี้</button>
        <button class="link" style="align-self:center;margin:2px 0 0" onclick="closeSlipPopup()">ปิด</button>
      </div></div>`;
  w.addEventListener('click', e => { if (e.target === w) closeSlipPopup(); });
  document.body.appendChild(w); lockPage();
}
/* ---------- seasonal theme ----------
   Settings "theme" = xmas turns it on for everyone (blank = normal). Demo/UAT: ?theme=xmas or window.FORCE_THEME */
function themeName(){
  if (window.FORCE_THEME) return window.FORCE_THEME;
  if (!API_URL && !IS_GAS){ const q = new URLSearchParams(location.search).get('theme'); if (q !== null) return q; }
  return String((C && C.theme) || '').toLowerCase().trim();
}
const xmas = () => themeName() === 'xmas';
let skinNow = null;
/* Samsung Internet repaints pages dark when the phone is in dark mode, ignores color-scheme, and still reports "light".  What gives it away: a white vector picture
   comes out of a canvas not white any more.  Then the frames switch to a set made for that (Skin NIGHT).  The customer can also switch by hand: greek_night = on / off. */
const Night = (() => {
  const SVG = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="white"/></svg>'), UA = navigator.userAgent, samsung = /Samsung/i.test(UA), maybe = samsung || /Android/i.test(UA);      // other Android browsers have their own night modes
  let seen = !!load('greek_night_auto') && maybe, asked = false;
  const on = () => { const m = load('greek_night'); return m ? m === 'on' : seen; };
  const look = () => new Promise(ok => { if (!maybe) return ok(false); const im = new Image(); im.onerror = () => ok(false); im.onload = () => { let dark = false;
    [undefined, { willReadFrequently: true }].forEach(o => { try { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d', o); g.drawImage(im, 0, 0); const d = g.getImageData(1, 1, 6, 6).data; let same = true; for (let i = 4; i < d.length; i++) if (d[i] !== d[i % 4]) same = false;      // uneven = a privacy browser adding noise, not a repaint
      if (same && d[3] > 200 && Math.min(d[0], d[1], d[2]) < 245) dark = true; } catch (e) {} }); ok(dark); }; im.src = SVG; });
  const redo = () => { try { applyTheme(); } catch (e) {} if (C && !sheetOpen && !document.querySelector('.done')) render(); };
  const check = () => look().then(d => { asked = true; if (d === seen) return; seen = d; if (d) save('greek_night_auto', 1); else forget('greek_night_auto'); redo(); });
  const toggle = () => { save('greek_night', on() ? 'off' : 'on'); redo(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });          // the phone may have changed over at sunset
  return { on, check, toggle, offer: () => samsung || seen || !!load('greek_night'), info: () => ((/SamsungBrowser\/\d+/.exec(UA) || /(EdgA|OPR|Firefox|MiuiBrowser|HeyTapBrowser|VivoBrowser|Line|FBAV|Chrome|Version)\/\d+/.exec(UA) || [''])[0].replace('/', ' ') + ' · ').replace(/^ · /, '') + (!asked ? 'กำลังตรวจ' : seen ? 'ตรวจพบว่าถูกเปลี่ยนเป็นสีมืด' : 'ไม่พบการเปลี่ยนสี') + ' · ชุดสีตอนนี้: ' + (on() ? 'กลางคืน' : 'ปกติ') };
})();
function applyTheme(){
  const on = xmas();
  document.body.classList.toggle('xmas', on);
  const night = Night.on(), skin = themeName() + (night ? '|night' : ''); document.documentElement.classList.toggle('night', night);
  if (skinNow !== skin){ skinNow = skin; Skin.apply(themeName(), night); document.documentElement.style.setProperty('--pearl', 'url(' + Art.pearlURL() + ')'); }
  let sn = document.getElementById('snow');
  if (on && !sn){
    sn = document.createElement('div'); sn.id = 'snow'; sn.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 18; i++){
      const f = document.createElement('i'); if (i % 3) f.className = 's';
      f.style.left = (Math.random() * 100) + '%';
      f.style.animationDuration = (9 + Math.random() * 9).toFixed(1) + 's';
      f.style.animationDelay = (-Math.random() * 18).toFixed(1) + 's';
      f.style.setProperty('--dx', Math.round(Math.random() * 60 - 30) + 'px');
      sn.appendChild(f);
    }
    document.body.prepend(sn);
  } else if (!on && sn) sn.remove();
  const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = on ? '#7FDDF2' : '#4CCBFF';
}
// stale = the copy saved on this phone last visit. If that copy says "closed" (or its pickup days are all past),
// don't show "closed" — show "checking…" until the sheet answers, so a customer never leaves thinking the shop is shut
const CHECKING_MSG = 'กำลังเช็คข้อมูลร้านล่าสุด…';
let cfgAt = 0;                                          // when the shop's settings last came from the sheet
function boot(cfg, stale){
  C = cfg; C.addons = C.addons || []; C.rounds = C.rounds || []; C.fruits = C.fruits || []; cleanConfig(C); demoPromo(); allPastClosed(); applyTheme();
  C.checking = !!stale && !C.open; if (C.checking) C.closedMsg = CHECKING_MSG;
  cart = (load('greek_cart') || []).filter(it => menuOf(it.menuId));
  const sheetOpen = $('itemSheet').classList.contains('show') || $('cartSheet').classList.contains('show');
  if (!sheetOpen && !document.querySelector('.done')) render();
}
/* ---------- loading screen: customers wait for the shop's latest info (never a stale "closed"), then a wave of arcade tiles ---------- */
const Gate = (() => {
  const el = document.getElementById('gate');
  if (!el) return { start(){}, done(){}, fail(){}, close(){} };
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bar = el.querySelector('.gt-bar'), lbl = el.querySelector('.gt-lbl'), sub = el.querySelector('.gt-sub'), act = el.querySelector('.gt-act');
  let crew = null; const mood = m => { try { if (crew) crew.mood(m); } catch (e) {} };
  let t0 = Date.now(), fill = 1, timer = 0, hint = 0, escape = 0, finished = false, closed = false;
  const setFill = n => { fill = n; [...bar.children].forEach((x, i) => x.classList.toggle('on', i < n)); };
  // the bar creeps up while we wait (we can't know real progress), and only fills the last block when the data is in
  const tick = () => { if (finished) return; if (fill < 8) setFill(fill + 1); else if (fill < 9 && Date.now() - t0 > 3500) setFill(9);
    timer = setTimeout(tick, fill < 8 ? 220 : 900); };
  const button = (txt, cls, fn) => { const b = document.createElement('button'); b.className = cls; b.textContent = txt; b.onclick = fn; act.appendChild(b); };
  function waiting(haveCopy){
    finished = false; t0 = Date.now(); setFill(1); act.innerHTML = ''; mood('cook');
    lbl.textContent = 'NOW LOADING'; lbl.classList.remove('ready', 'still'); sub.textContent = 'กำลังโหลดเมนูล่าสุด…';
    clearTimeout(timer); clearTimeout(hint); clearTimeout(escape); timer = setTimeout(tick, 220);
    hint = setTimeout(() => { if (!finished) sub.textContent = 'ร้านกำลังเตรียมเมนู อีกแป๊บเดียวนะ…'; }, 6000);   // Apps Script waking up
    if (haveCopy) escape = setTimeout(() => { if (!finished) button('เข้าไปดูเมนูก่อน', 'link', close); }, 12000);
  }
  const title = t => { el.querySelector('.gt-name').innerHTML = Logo.img('shop', t); };
  function start(cached){
    document.body.classList.add('gating');
    try { applyTheme(); } catch (e) {}                  // Christmas colours + snow on the loading screen too (from the saved settings)
    const names = ((cached && cached.fruits) || []).filter(f => f && f.available !== false).map(f => f.name).slice(0, 4);
    el.querySelector('.gt-back').innerHTML = Scene.html('gate'); Scene.tick(1); title((cached && cached.shopName) || el.querySelector('.gt-name').textContent.trim());
    try { crew = Pals.gate(el.querySelector('.gt-bowl'), (names.length ? names : ['บลูเบอร์รี่', 'องุ่นไชน์มัสแคท', 'แอปเปิ้ลแดงฟูจิ', 'องุ่นแดง']).map(n => fruitLook({ name: n }))); } catch (e) {}      // the bear must never stop the shop from opening
    waiting(!!cached);
  }
  function close(){
    if (closed) return; closed = finished = true; clearTimeout(timer); clearTimeout(hint); clearTimeout(escape);
    const end = () => { if (crew) crew.stop(); el.remove(); document.body.classList.remove('gating'); };
    if (reduce) return end();
    const S = innerWidth > 700 ? 88 : 56, cols = Math.ceil(innerWidth / S), rows = Math.ceil(innerHeight / S), SPREAD = 340, DUR = 300;
    const cx = innerWidth / 2, cy = innerHeight * .42, ds = []; let far = 1;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++){ const d = Math.hypot(c * S + S / 2 - cx, r * S + S / 2 - cy); ds.push([d, (r + c) & 1]); far = Math.max(far, d); }
    const tiles = document.createElement('div'); tiles.className = 'gt-tiles'; tiles.style.setProperty('--s', S + 'px');
    tiles.style.gridTemplateColumns = `repeat(${cols},${S}px)`; tiles.style.gridAutoRows = S + 'px'; tiles.style.width = cols * S + 'px';
    tiles.innerHTML = ds.map(([d, k]) => `<i${k ? ' class="k"' : ''} style="--d:${Math.round(d / far * SPREAD)}ms"></i>`).join('');
    el.appendChild(tiles); el.classList.add('cover');                            // tiles pop up from the bowl outwards until they cover the screen…
    setTimeout(() => { el.classList.remove('cover'); el.classList.add('go');     // …then pop away in the same wave, with the title screen behind them
      const app = $('app'); app.classList.add('appear'); setTimeout(() => app.classList.remove('appear'), 900); }, SPREAD + DUR + 60);
    setTimeout(end, 2 * (SPREAD + DUR) + 120);
  }
  function done(){
    if (closed) return;
    finished = true; clearTimeout(timer); clearTimeout(hint); clearTimeout(escape); act.innerHTML = '';
    setFill(10); lbl.textContent = 'READY!'; lbl.classList.add('ready'); sub.textContent = 'พร้อมสั่งแล้ว!'; mood('ready'); if (C && C.shopName) title(C.shopName); el.classList.add('ready');
    setTimeout(close, Math.max(380, 1100 - (Date.now() - t0)));      // a very quick answer still shows the screen for a moment, no flash
  }
  function fail(msg, retry, haveCopy){
    if (closed) return;
    finished = true; clearTimeout(timer); clearTimeout(hint); clearTimeout(escape); act.innerHTML = '';
    mood('oops'); lbl.textContent = 'OOPS!'; lbl.classList.remove('ready'); lbl.classList.add('still'); sub.textContent = 'โหลดข้อมูลร้านไม่สำเร็จ · ' + msg;
    button('ลองใหม่', 'btn center', () => { waiting(haveCopy); retry(); });
    if (haveCopy) button('ดูเมนูจากครั้งก่อน', 'link', close);
  }
  return { start, done, fail, close };
})();
try { if (/[?&]stamp=/.test(location.search)){ if (API_URL) save('greek_back_in', location.search); history.replaceState(history.state, '', location.pathname + location.hash); } } catch (e) {}
const cached = !IS_GAS && API_URL ? load('greek_cfg') : null;
if (cached) boot(JSON.parse(JSON.stringify(cached)), true);   // ready behind the loading screen (and as a fallback)
Gate.start(cached); Night.check();
function loadFresh(){
  call('getConfig').then(cfg => { if (!IS_GAS) save('greek_cfg', cfg); cfgAt = Date.now(); boot(cfg); quietSync(); recoverCheckout(); Gate.done(); backFromLink(); autoBack(); Bell.start(); })
    .catch(e => { if (cached) boot(cached); Gate.fail(e.message || String(e), loadFresh, !!cached); });
}
loadFresh();
if ('serviceWorker' in navigator && !IS_GAS && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
// a phone keeps the app open in the background for days: when it comes back, look for a newer version
// and reload only while the customer is not in the middle of something (the cart is saved anyway)
function checkUpdate(){
  if (!window.APP_VER || IS_GAS) return;
  fetch('version.txt?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(v => {
    v = v.trim();
    if (!v || v === window.APP_VER) return;
    try { if (sessionStorage.getItem('greek_reload') === v) return; } catch (e) {}
    const busy = document.querySelector('.sheet.show') || document.querySelector('.done');
    if (busy) { window.__updLater = true; return; }
    try { sessionStorage.setItem('greek_reload', v); } catch (e) {}
    location.reload();
  }).catch(() => {});
}
/* Live: tell the shop "this phone has the app open, on this screen" (owner's /live/ page).
   Small, fire-and-forget; on every screen change and every 30 s while the app is on screen. Nothing personal beyond the name typed for orders. */
var liveLast = '', liveSoonT = 0;     // var + function: usable even before this part of the script has run (render runs early)
function liveState(){
  const done = document.querySelector('.done');
  if (sheetOpen === 'itemSheet' && draft) return { s: 'item', d: (menuOf(draft.menuId) || {}).name || '', c: cupCount(), t: foodTotal() };
  if (sheetOpen === 'cartSheet') return { s: 'cart', d: '', c: cupCount(), t: foodTotal() };
  if (sheetOpen === 'histSheet') return { s: 'history', d: '', c: 0, t: 0 };
  if (sheetOpen === 'pollSheet') return { s: 'poll', d: '', c: cupCount(), t: foodTotal() };
  if (done) { const p = load('greek_pending'), h = history_()[0] || {};
    return p ? { s: 'pay', d: p.orderId, c: p.cups || 0, t: p.total || 0 } : { s: 'done', d: h.orderId || '', c: h.cups || 0, t: h.total || 0 }; }
  return { s: 'home', d: '', c: cupCount(), t: foodTotal() };
}
function livePing(force){
  if (IS_GAS || !API_URL || document.visibilityState !== 'visible' || !C) return;
  const st = liveState(), key = JSON.stringify(st);
  if (!force && key === liveLast) return;
  liveLast = key;
  try { fetch(API_URL, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ action: 'ping', device: deviceId(), n: (info.name || '').trim(),
      p: /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'iOS' : /Android/.test(navigator.userAgent) ? 'Android' : '', a: standalone() ? 1 : 0 }, st)) }).catch(() => {}); } catch(e){}
}
function liveSoon(){ clearTimeout(liveSoonT); liveSoonT = setTimeout(() => livePing(false), 400); }
setInterval(() => livePing(true), 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') livePing(true); });
/* no accidental zoom on iPhone: Safari ignores "user-scalable=no", so block the pinch gesture here.
   Double-tap zoom is already off through CSS touch-action:manipulation (fast taps on + still all count). */
(function noZoom(){
  ['gesturestart','gesturechange','gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) e.preventDefault(); }, { passive: false });
})();
/* iPhone (Safari / LINE browser) puts the keyboard OVER the page instead of shrinking it like Android.
   visualViewport tells us how much is still visible: lift the open sheet above the keyboard and keep the field in view. */
(function keyboardFix(){
  const vv = window.visualViewport; if (!vv) return;
  const root = document.documentElement;
  const fit = () => {
    const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    root.style.setProperty('--vvh', vv.height + 'px');
    root.style.setProperty('--kb', kb + 'px');
    document.body.classList.toggle('typing', kb > 80);
  };
  // a keyboard that comes up late still leaves the field in view
  let tall = vv.height; const typing = () => { const el = document.activeElement; return el && el.matches && el.matches('input:not([type=file]),textarea') ? el : null; };
  vv.addEventListener('resize', () => { const h = vv.height, el = h < tall - 80 && typing(); tall = h; fit(); if (el) setTimeout(() => el.scrollIntoView({ block: 'center' }), 60); }); vv.addEventListener('scroll', fit); fit();
  document.addEventListener('focusin', e => {
    const el = e.target; if (!el.matches || !el.matches('input:not([type=file]),textarea')) return;
    setTimeout(() => { fit(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 320);
  });
  document.addEventListener('focusout', () => setTimeout(fit, 120));
  // "done" on the keyboard closes it
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'fName') e.target.blur(); });
})();
function freshen(){
  checkUpdate(); quietSync();
  if (IS_GAS || !API_URL || !C || Date.now() - cfgAt < 60000) return;          // at most once a minute
  if (!C.open && !C.checking){ C.checking = true; C._closedMsg = C.closedMsg; C.closedMsg = CHECKING_MSG;
    if (!sheetOpen && !document.querySelector('.done')) render(); }
  cfgAt = Date.now();
  refreshConfig().catch(() => { if (C && C.checking){ C.checking = false; if (C._closedMsg) C.closedMsg = C._closedMsg; if (!document.querySelector('.done')) render(); redrawSheet(); } });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') freshen(); });
window.addEventListener('pageshow', e => { if (e.persisted) freshen(); });     // iPhone Safari brings the old page back from memory
setTimeout(checkUpdate, 1500);
// while people vote, and until the shop is open after it, the page looks by itself how things stand (once a minute, only when it is on the screen; every 15 s while the votes are counted)
setInterval(() => { if (document.hidden || IS_GAS || !API_URL || !C || !C.poll || !(C.poll.open || C.poll.counting || !C.open) || ordering || Date.now() - cfgAt < (C.poll.counting ? 15000 : 60000)) return; cfgAt = Date.now(); refreshConfig(true).catch(() => {}); }, 5000);
$('itemSheet').addEventListener('scroll', e => { const h = e.target.querySelector('.hero'); if (!h) return; const was = h.classList.contains('slim'), now = innerHeight > 640 && e.target.scrollTop > (was ? 26 : 58); if (was !== now){ h.classList.toggle('slim', now); Scene.plate(h, now); } }, { passive: true });
