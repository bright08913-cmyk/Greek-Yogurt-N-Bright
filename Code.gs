/**
 * Greek Yogurt Order App — Google Apps Script backend
 *
 * Sheets created by setup():
 *   Menu       เมนู + ราคา + จำนวนผลไม้ที่เลือกได้   (แก้ราคาที่นี่ → แอปเปลี่ยนตาม)
 *   AddOns     ท็อปปิ้งเพิ่ม (scoop, hershey)
 *   Fruits     รายการผลไม้ + เปิด/ปิด ของหมด
 *   Settings   รอบรับ, วิธีรับ/ค่าส่ง, PromptPay, เปิด/ปิดรับออเดอร์
 *   Orders     แท็บเดียวดูได้ครบ: 1 แถว = 1 รายการในตะกร้า (เมนู ผลไม้ add-on จำนวน วันรับ จ่ายเงิน สลิป สถานะ)
 *   Orders Archive  ออเดอร์สัปดาห์ก่อนๆ (เมนู 🥣 Greek Shop → เก็บออเดอร์) ลูกค้ายังเห็นในประวัติเหมือนเดิม
 *   Costs      จดต้นทุน + สรุปกำไรรายสัปดาห์
 *   Poll / Poll Votes  โหวตผลไม้: รายชื่อที่ให้ลูกค้าโหวต + คะแนน / ใครโหวตอะไร (1 เครื่อง = 1 แถว)
 *   Summary    สรุปต่อรอบ: จำนวนแต่ละเมนู, ผลไม้ที่ต้องเตรียม, ยอดเงิน จ่ายแล้ว/ค้าง
 */

const SH = {
  ROUND: 'Rounds', MENU: 'Menu', ADDON: 'AddOns', FRUIT: 'Fruits', SET: 'Settings',
  ORD: 'Orders', SUM: 'Summary', ARCH: 'Orders Archive', COST: 'Costs'
};
const PAY_STATUS = ['ยังไม่จ่าย', 'ส่งสลิปแล้ว', 'จ่ายแล้ว'];
const PAY_NOW = 'จ่ายเลย (แนบสลิป)';
const PAY_LATER = 'จ่ายตอนรับ (ขุนทอง)';
const SLIP_FOLDER = 'Bright Greek Slips';
const ORDER_STATUS = ['ใหม่', 'ทำแล้ว', 'ส่งแล้ว', 'ยกเลิก'];

// คอลัมน์เรียงตามลำดับที่ลูกค้ากดในแอป: เมนู → ผลไม้ → add-on → จำนวน → วันรับ → ชื่อ/หมายเหตุ → จ่ายเงิน
const ORD_HEAD = ['OrderID', 'เวลาสั่ง', 'ชื่อ', 'รับวันที่', 'เมนู', 'ผลไม้', 'Scoop เพิ่ม', 'ท็อปปิ้ง',
  'จำนวน', 'ราคา/ถ้วย', 'รวม', 'หมายเหตุ', 'วิธีจ่าย', 'ยอดโอน (ทั้งออเดอร์)', 'สถานะจ่าย', 'สลิป', 'ลิงก์สลิป',
  'สถานะออเดอร์', 'token'];
const COL = { ID: 1, TIME: 2, NAME: 3, DAY: 4, MENU: 5, FRUIT: 6, SCOOP: 7, TOP: 8, QTY: 9, UNIT: 10, TOTAL: 11,
  NOTE: 12, METHOD: 13, SUM: 14, PAY: 15, SLIP: 16, LINK: 17, STATUS: 18, TOKEN: 19 };
const at_ = (r, c) => r[c - 1];          // อ่านค่าจากแถว (array) ตามชื่อคอลัมน์
const base_ = id => String(id).replace(/-\d+$/, '');
const ARCH_HEAD = ORD_HEAD.concat(['Week', 'เก็บเมื่อ']);
const COST_HEAD = ['วันที่ซื้อ', 'Week', 'รายการ', 'หมวด', 'จำนวน', 'หน่วย', 'ราคารวม (บาท)', 'ซื้อที่', 'หมายเหตุ'];
const COST_CATS = ['โยเกิร์ต/นม', 'ผลไม้', 'ท็อปปิ้ง', 'แพ็กเกจจิ้ง', 'ค่าส่ง/เดินทาง', 'อื่นๆ'];
// rows of the live Orders tab, then the archive (so customers still see last week's orders)
function orderSources_() {
  const ss = SpreadsheetApp.getActive();
  return [ss.getSheetByName(SH.ORD), ss.getSheetByName(SH.ARCH)].filter(Boolean).map(sh => ({
    sh, vals: sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, ORD_HEAD.length).getValues() }));
}

/* ---------------- Web app ---------------- */

/* หน้าเว็บ (GitHub Pages) เรียกผ่าน API นี้:
 *   GET  .../exec?action=config            → เมนู/ราคา/รอบ
 *   POST .../exec  {action:'order', order}  → สร้างออเดอร์
 *   POST .../exec  {action:'slip', orderId, token, image}  → แนบสลิป
 * (POST ส่งเป็น text/plain เพื่อไม่ติด CORS) */
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.action === 'order') return json_({ ok: true, data: submitOrder(body.order) });
    if (body.action === 'slip') {
      try { return json_({ ok: true, data: attachSlip(body) }); }
      catch (err) {
        // เจ้าของร้านยังไม่ได้กด Run "authorize" — ลูกค้าไม่ต้องเห็นข้อความเทคนิค
        if (/permission|DriveApp|authoriz/i.test(String(err.message))) {
          console.error(err);
          throw new Error('ร้านยังเปิดรับสลิปไม่ได้ตอนนี้ ออเดอร์เข้าแล้ว ส่งสลิปให้ร้านทาง LINE ได้เลยค่า');
        }
        throw err;
      }
    }
    if (body.action === 'config') return json_({ ok: true, data: Object.assign(getConfig(), { bell: bellPub_(), back: backOpen_() }) });
    if (body.action === 'ping') return json_({ ok: true, data: livePing_(body) });
    if (body.action === 'live') return json_({ ok: true, data: liveList_(body) });
    if (body.action === 'livelog') return json_({ ok: true, data: liveLog_(body) });
    if (body.action === 'liveorders') return json_({ ok: true, data: liveOrders_(body) });
    if (body.action === 'livelock') return json_({ ok: true, data: liveLock_(body) });
    if (body.action === 'history') return json_({ ok: true, data: myOrders(body) });
    if (body.action === 'cancel') return json_({ ok: true, data: cancelOrder(body) });
    if (body.action === 'back') return json_({ ok: true, data: stampBack_(body) });
    if (body.action === 'bell') return json_({ ok: true, data: bellSet_(body) });
    if (body.action === 'moveout') return json_({ ok: true, data: moveOut_(body) });
    if (body.action === 'movein') return json_({ ok: true, data: moveIn_(body) });
    if (body.action === 'vote') return json_({ ok: true, data: pollVote_(body) });
    if (body.action === 'poll') return json_({ ok: true, data: pollState_(body) });
    throw new Error('unknown action');
  } catch (err) {
    const m = String(err && err.message || err);
    // not one of our own (Thai) answers = Google itself stumbled (busy, timeout): the app may try the same thing again
    if (!/[\u0E00-\u0E7F]/.test(m) && m !== 'unknown action') { console.error(err); return json_({ ok: false, again: true, error: 'ระบบร้านช้าอยู่ตอนนี้ รอสักครู่แล้วกดอีกครั้งนะ' }); }
    return json_({ ok: false, error: m });
  }
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'config') {
    try { return json_({ ok: true, data: getConfig() }); }
    catch (err) { return json_({ ok: false, error: String(err.message || err) }); }
  }
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('สั่ง Greek Yogurt')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('🥣 Greek Shop')
    .addItem('🔑 ตั้ง PIN หน้า Live', 'setLivePin')
    .addItem('🧾 เช็คการเชื่อม EasySlip', 'testEasySlip')
    .addItem('🔑 ใส่ / เปลี่ยน EasySlip key', 'setEasySlipKey')
    .addItem('📊 นับออเดอร์ต่อสัปดาห์', 'orderStats')
    .addItem('🎄 ธีมคริสต์มาส: เปิด / ปิด', 'toggleXmas')
    .addItem('❓ แถบ NEW MENU (Coming soon): เปิด / ปิด', 'toggleHidden')
    .addItem('🔁 ตรวจสลิปที่ "รอร้านตรวจ" อีกครั้งตอนนี้', 'recheckSlipsNow')
    .addSeparator()
    .addSubMenu(SpreadsheetApp.getUi().createMenu('📣 แจ้งเตือนลูกค้า')
      .addItem('📣 ส่ง: ร้านเปิดแล้ว', 'bellOpen')
      .addItem('🔔 ลองส่งเฉพาะเครื่องที่ติ๊ก "ทดสอบ"', 'bellTry'))
    .addSubMenu(SpreadsheetApp.getUi().createMenu('🗳️ โหวตผลไม้')
      .addItem('▶️ เปิดโหวตรอบใหม่', 'pollOpen')
      .addItem('🏆 จบโหวตตอนนี้เลย (ใส่แท็บ Fruits + เปิดขาย)', 'pollClose')
      .addItem('🙈 ยกเลิกโหวต / ซ่อนการ์ดผลโหวต', 'pollHide'))
    .addSeparator()
    .addItem('📅 เรียงตามวันรับ', 'sortByPickupDay')
    .addItem('🕒 เรียงตามเวลาสั่ง', 'sortByOrderTime')
    .addSeparator()
    .addItem('📦 เก็บออเดอร์ (ปิดรอบสัปดาห์นี้)', 'archiveOrders')
    .addSeparator()
    .addItem('ตั้งค่าครั้งแรก (สร้างชีตที่ยังไม่มี)', 'setup')
    .addToUi();
}

/* ---------------- เรียงแถว ----------------
 * "9 Nov" เป็นข้อความ ถ้าใช้ sort A→Z ของชีต "10 Nov" จะมาก่อน "9 Nov" — ปุ่มนี้เรียงตามวันจริง
 * แถวของออเดอร์เดียวกันอยู่ติดกันเสมอ · ใช้กับแท็บที่เปิดอยู่ (Orders หรือ Orders Archive) */
function isCellImage_(v) { return !!v && typeof v === 'object' && typeof v.getContentUrl === 'function'; }
function sortByPickupDay() { sortOrders_('day'); }
function sortByOrderTime() { sortOrders_('time'); }
function sortOrders_(mode) {
  const ss = SpreadsheetApp.getActive(), active = ss.getActiveSheet();
  const sh = active && active.getName() === SH.ARCH ? active : ss.getSheetByName(SH.ORD);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let helper = 0, added = false;
  try {
    const n = sh.getLastRow() - 1; if (n < 2) return;
    const width = sh.getLastColumn();
    const vals = sh.getRange(2, 1, n, Math.max(width, ORD_HEAD.length)).getValues();
    const num = id => { const m = String(id).match(/^G(\d+)(?:-(\d+))?/); return m ? [+m[1], +(m[2] || 0)] : [Infinity, 0]; };
    const rows = vals.map((r, i) => {
      const id = String(at_(r, COL.ID)), d = dayDate_(at_(r, COL.DAY)), t = at_(r, COL.TIME);
      return { i, blank: !id, day: d ? d.getTime() : Infinity, time: t instanceof Date ? t.getTime() : Infinity, id: num(id) };
    });
    rows.sort((a, b) => (a.blank - b.blank) ||
      (mode === 'day' ? (a.day - b.day) : 0) || (a.time - b.time) || (a.id[0] - b.id[0]) || (a.id[1] - b.id[1]) || (a.i - b.i));
    // the sheet's own sort moves whole rows (slip pictures, formulas, dropdowns) — we only give it the order
    const rank = new Array(n); rows.forEach((x, k) => rank[x.i] = [k + 1]);
    helper = width + 1;
    if (helper > sh.getMaxColumns()) { sh.insertColumnAfter(sh.getMaxColumns()); added = true; }
    sh.getRange(2, helper, n, 1).setValues(rank);
    sh.getRange(2, 1, n, helper).sort({ column: helper, ascending: true });
    // row heights stay with the row number, so set them again: taller rows where there's a slip
    const slip = sh.getRange(2, COL.SLIP, n, 1), sv = slip.getValues(), sf = slip.getFormulas();
    sv.forEach((v, k) => sh.setRowHeight(k + 2, (sf[k][0] || isCellImage_(v[0]) || (String(v[0]) && String(v[0]) !== '')) ? 80 : 21));
  } finally {
    try { if (helper) { if (added) sh.deleteColumn(helper); else sh.getRange(2, helper, Math.max(1, sh.getLastRow() - 1), 1).clearContent(); } } catch (e) {}
    unlock_(lock);
  }
  ss.toast(mode === 'day' ? 'เรียงตามวันรับแล้ว 📅' : 'เรียงตามเวลาสั่งแล้ว 🕒', sh.getName(), 4);
}

/* ---------------- ปิดรอบ: ย้ายออเดอร์ไป Orders Archive ---------------- */
// "9 Nov" → Date (ปีปัจจุบัน; ธ.ค. → ม.ค. ข้ามปีให้)
function dayDate_(v) {
  if (v instanceof Date) return v;
  const EN = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  const TH = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const m = String(v).trim().match(/(\d{1,2})\s*(\S+)/); if (!m) return null;
  let mi = EN.indexOf(m[2].slice(0, 3).toLowerCase()); if (mi < 0) mi = TH.indexOf(m[2]); if (mi < 0) return null;
  const now = new Date(); let y = now.getFullYear();
  if (mi < now.getMonth() - 6) y++; else if (mi > now.getMonth() + 6) y--;
  return new Date(y, mi, +m[1]);
}
/* ---------------- โปรโมชั่นตามวันรับ ----------------
 * Settings: promo_on (ติ๊ก), promo_percent (เช่น 15), promo_label, promo_days
 * promo_days: "Fri" / "ศุกร์" = ทุกวันศุกร์ที่เปิดรับ · "13 Nov, 14 Nov" = เฉพาะวันนั้น · เว้นว่าง = ทุกวันรับ
 * ลดเฉพาะราคาเมนู ปัดขึ้นเป็นบาทเต็ม · add-on ราคาเดิม */
function promo_(s, rounds) {
  const pct = isOn_(s.promo_on) ? Math.min(90, Math.max(0, Number(s.promo_percent) || 0)) : 0;
  if (!pct) return null;
  const WD = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, 'อาทิตย์': 0, 'จันทร์': 1, 'อังคาร': 2, 'พุธ': 3, 'พฤหัส': 4, 'ศุกร์': 5, 'เสาร์': 6 };
  const toks = String(s.promo_days || '').split(/[,\n]+/).map(t => t.trim()).filter(Boolean);
  let days = [];
  if (toks.length) days = rounds.filter(r => toks.some(t => {
    const k = t.toLowerCase().replace(/^วัน/, '').replace(/บดี$/, ''), wd = WD[k.slice(0, 3)] !== undefined ? WD[k.slice(0, 3)] : WD[k];
    if (wd !== undefined) { const d = dayDate_(r); return d && d.getDay() === wd; }
    const a = dayDate_(t), b = dayDate_(r); return a && b && a.getTime() === b.getTime();
  }));
  if (toks.length && !days.length) return null;          // the sale days aren't open this round
  return { pct, label: String(s.promo_label || '').trim() || ('ลดทุกเมนู ' + pct + '%'), days };
}
const isPromoDay_ = (p, r) => !!p && (!p.days.length || p.days.indexOf(r) >= 0);
const promoPrice_ = (p, price, r) => isPromoDay_(p, r) ? Math.ceil(price * (100 - p.pct) / 100 - 1e-9) : price;

// วันรับที่ผ่านไปแล้วสั่งไม่ได้ (เวลาไทย) · ของวันนี้สั่งได้ถึงเวลา cutoff (Settings: same_day_cutoff, ไม่มีแถว = 09:00, เว้นว่าง = ไม่ตัด)
function cutoffMin_(v) {
  if (v === undefined || v === null) v = '09:00';
  if (v instanceof Date) v = Utilities.formatDate(v, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'HH:mm');   // typed as a time in the sheet
  const m = String(v).trim().match(/^(\d{1,2})(?:[:.](\d{2}))?$/);
  return m ? Math.min(24 * 60, +m[1] * 60 + +(m[2] || 0)) : null;      // blank / unreadable = no same-day cutoff
}
function isPastDay_(r, cutoff) {
  const d = dayDate_(r); if (!d) return false;
  const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  const now = new Date(Date.now()), today = Number(Utilities.formatDate(now, 'Asia/Bangkok', 'yyyyMMdd'));
  if (key < today) return true;
  if (key === today && cutoff !== null && cutoff !== undefined) {
    const hm = Utilities.formatDate(now, 'Asia/Bangkok', 'HH:mm').split(':');
    return +hm[0] * 60 + +hm[1] >= cutoff;
  }
  return false;
}
const hhmm_ = m => ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2);
// ISO week, same as the sheet's ISOWEEKNUM → "Week 46 2026"
function weekLabel_(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return 'Week ' + Math.ceil(((t - y0) / 86400000 + 1) / 7) + ' ' + t.getUTCFullYear();
}
function archiveOrders() {
  const ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive();
  const ord = ss.getSheetByName(SH.ORD);
  const n = ord.getLastRow() - 1;
  if (n < 1) { ui.alert('แท็บ Orders ว่างอยู่แล้ว ไม่มีอะไรต้องเก็บ'); return; }
  const vals = ord.getRange(2, 1, n, ORD_HEAD.length).getValues().filter(r => String(at_(r, COL.ID)));
  const live = vals.filter(r => String(at_(r, COL.STATUS)) !== 'ยกเลิก');
  const ids = {}; live.forEach(r => ids[base_(at_(r, COL.ID))] = 1);
  const unpaid = {}; live.filter(r => String(at_(r, COL.PAY)) !== 'จ่ายแล้ว').forEach(r => unpaid[base_(at_(r, COL.ID))] = String(at_(r, COL.NAME)));
  const days = vals.map(r => dayDate_(at_(r, COL.DAY))).filter(Boolean).sort((a, b) => a - b);
  const week = weekLabel_(days[0] || new Date());
  const sales = live.reduce((t, r) => t + (Number(at_(r, COL.TOTAL)) || 0), 0);
  const warn = Object.keys(unpaid).length ? '\n\n⚠️ ยังไม่ขึ้น "จ่ายแล้ว" ' + Object.keys(unpaid).length + ' ออเดอร์: ' +
    Object.keys(unpaid).slice(0, 8).map(k => k + ' ' + unpaid[k]).join(', ') + (Object.keys(unpaid).length > 8 ? ' …' : '') +
    '\n(เก็บแล้วยังแก้สถานะได้ในแท็บ Orders Archive)' : '';
  const ok = ui.alert('📦 เก็บออเดอร์ ' + week,
    Object.keys(ids).length + ' ออเดอร์ · ' + live.reduce((t, r) => t + (Number(at_(r, COL.QTY)) || 0), 0) + ' ถ้วย · ยอดขาย ฿' + sales.toLocaleString('en-US') +
    '\n\nย้ายทุกแถวไปแท็บ "Orders Archive" แล้วล้างแท็บ Orders ให้ว่างรอสัปดาห์หน้า\nลูกค้ายังเห็นออเดอร์เดิมใน "ออเดอร์ของฉัน" เหมือนเดิม' + warn, ui.ButtonSet.OK_CANCEL);
  if (ok !== ui.Button.OK) return;

  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const arch = archiveSheet_();
    const at = arch.getLastRow() + 1, rows = ord.getLastRow() - 1;
    arch.getRange(at, COL.DAY, rows, 1).setNumberFormat('@');
    ord.getRange(2, 1, rows, ORD_HEAD.length).copyTo(arch.getRange(at, 1));          // keeps slip pictures / links
    const stamp = new Date();
    arch.getRange(at, ORD_HEAD.length + 1, rows, 2).setValues(Array.from({ length: rows }, () => [week, stamp]));
    const slips = ord.getRange(2, COL.SLIP, rows, 1).getFormulas();
    slips.forEach((f, i) => { if (f[0]) arch.setRowHeight(at + i, 80); });
    ord.deleteRows(2, rows);
    // costs bought "this week" before the archive was named
    const cost = ss.getSheetByName(SH.COST);
    if (cost && cost.getLastRow() > 1) {
      const wk = cost.getRange(2, 2, cost.getLastRow() - 1, 1);
      wk.setValues(wk.getValues().map(x => [x[0] === 'รอบนี้' ? week : x[0]]));
    }
  } finally { unlock_(lock); }
  ss.toast('เก็บแล้ว ✅ ' + week + ' — แท็บ Orders พร้อมสำหรับรอบหน้า', 'Greek Shop', 8);
}
function archiveSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SH.ARCH);
  if (sh) return sh;
  sh = sheet_(ss, SH.ARCH, ARCH_HEAD, []);
  sh.getRange(2, COL.TIME, sh.getMaxRows() - 1, 1).setNumberFormat('dd/MM HH:mm');
  sh.getRange(2, ARCH_HEAD.length, sh.getMaxRows() - 1, 1).setNumberFormat('dd/MM/yyyy');
  sh.hideColumns(COL.TOKEN);
  return sh;
}

/* ---------------- ต้นทุน ---------------- */
// พิมพ์รายการแล้ว วันที่ / Week เติมให้เอง (แก้ได้)
function costAutofill_(r) {
  const sh = r.getSheet(), row = r.getRow();
  if (r.getColumn() !== 3 || !String(r.getValue()).trim()) return;
  if (!sh.getRange(row, 1).getValue()) sh.getRange(row, 1).setValue(new Date());
  if (!sh.getRange(row, 2).getValue()) sh.getRange(row, 2).setValue(currentWeek_());
}
// Week ของรอบที่ขายอยู่ = วันรับที่เร็วที่สุดในแท็บ Orders (ไม่มีออเดอร์ = รอบที่เปิดในแท็บ Rounds, ไม่มีอีก = วันนี้)
function currentWeek_() {
  const ss = SpreadsheetApp.getActive(), ord = ss.getSheetByName(SH.ORD);
  let days = ord && ord.getLastRow() > 1 ? ord.getRange(2, COL.DAY, ord.getLastRow() - 1, 1).getValues().map(x => dayDate_(x[0])).filter(Boolean) : [];
  if (!days.length) { try { days = getConfig().rounds.map(dayDate_).filter(Boolean); } catch (e) {} }
  days.sort((a, b) => a - b);
  return weekLabel_(days[0] || new Date());
}

/** ส่งเมนู/ราคา/ตัวเลือกให้หน้าแอป */
function getConfig() {
  const ss = SpreadsheetApp.getActive(); let s = settings_();
  try { if (pollSync_(s)) s = settings_(); } catch (e) { console.error('poll: ' + e); }      // เวลาโหวตหมดแล้ว: สรุปผล เปลี่ยนผลไม้ เปิดร้าน ก่อนส่งข้อมูลให้แอป
  const menu = rows_(ss.getSheetByName(SH.MENU)).filter(r => isOn_(r[6])).map(r => ({
    id: String(r[0]), name: String(r[1]), price: Number(r[2]) || 0, fullPrice: Number(r[2]) || 0,
    fruitPick: Number(r[3]) || 0, desc: String(r[4] || ''), emoji: String(r[5] || '🥣'),
    addons: addonRule_(r[7]),    // คอลัมน์ H "ใส่ Add-on ได้": ติ๊ก/ว่าง = ได้ทุกตัว · ไม่ติ๊ก = ไม่ได้ · "BNA, HER" = ได้เฉพาะตัวที่ระบุ
    sizes: sizes_(r[8])          // คอลัมน์ I "ขนาด": "2 pcs=75, 4 pcs=100" (ว่าง = ขนาดเดียว ราคาตามคอลัมน์ C)
  }));
  const addons = rows_(ss.getSheetByName(SH.ADDON)).filter(r => isOn_(r[5])).map(r => ({
    id: String(r[0]), name: String(r[1]), price: Number(r[2]) || 0,
    type: String(r[3] || 'toggle'), max: Number(r[4]) || 1,
    menus: typeof r[6] === 'boolean' ? [] : String(r[6] || '').split(/[\s,]+/).map(x => x.trim()).filter(x => x && !/^(true|false)$/i.test(x)),   // คอลัมน์ G "ใช้กับเมนู" (ว่าง = ทุกเมนู)
    needScoop: isOn_(r[7])                                                           // คอลัมน์ H "ต้องเพิ่ม Scoop ก่อน"
  }));
  const fruits = rows_(ss.getSheetByName(SH.FRUIT)).filter(r => r[0]).map(r => ({
    name: String(r[0]), emoji: String(r[1] || ''), available: isOn_(r[2]),
    shape: String(r[3] || ''), color: /^#[0-9a-f]{6}$/i.test(String(r[4] || '').trim()) ? String(r[4]).trim() : ''
  }));
  // รอบรับ: อ่านจากแท็บ Rounds (เฉพาะที่ติ๊ก "เปิดรับ"); ถ้าไม่มีแท็บนี้ ใช้ Settings แบบเดิม
  const roundSh = ss.getSheetByName(SH.ROUND);
  const roundRows = roundSh ? rows_(roundSh).filter(r => isOn_(r[1])) : null;
  const tz = ss.getSpreadsheetTimeZone();
  const roundName = v => v instanceof Date ? Utilities.formatDate(v, tz, 'd MMM') : String(v).trim();
  const rounds = roundRows ? roundRows.map(r => roundName(r[0])) : list_(s.pickup_rounds);
  const roundNotes = {};
  if (roundRows) roundRows.forEach(r => { if (r[2]) roundNotes[roundName(r[0])] = String(r[2]); });
  // โหวตผลไม้ (ปิดอยู่ = null) พังก็ไม่ทำให้ร้านเปิดไม่ได้ · ระหว่างโหวตสั่งไม่ได้เสมอ ต่อให้ order_open ติ๊กอยู่
  let poll = null; try { poll = pollCfg_(s); } catch (e) { console.error('poll: ' + e); }
  const voting = !!poll && poll.open, counting = !!poll && poll.counting;
  return {
    shopName: s.shop_name || 'Greek Yogurt',
    promo: promo_(s, rounds),
    open: !voting && isOn_(s.order_open) && (!roundRows || roundRows.length > 0) && (!rounds.length || rounds.some(r => !isPastDay_(r, cutoffMin_(s.same_day_cutoff)))),
    sameDayCutoff: cutoffMin_(s.same_day_cutoff) === null ? '' : hhmm_(cutoffMin_(s.same_day_cutoff)),  // ไม่มีรอบเปิด / ผ่านไปหมดแล้ว = ปิดรับ
    closedMsg: voting ? 'กำลังโหวตผลไม้กันอยู่ ยังสั่งไม่ได้น้า' + (poll.opens ? ' โหวตจบแล้วเปิดให้สั่งเลย' : '') : counting ? 'โหวตจบแล้ว กำลังสรุปผลอยู่ อีกแป๊บเดียวนะ' : s.closed_message || 'ตอนนี้ปิดรับออเดอร์ชั่วคราว',
    rounds, roundNotes,
    delivery: list_(s.delivery_options).map(x => {
      const [name, fee] = x.split(':');
      return { name: name.trim(), fee: Number(fee) || 0 };
    }),
    payMethods: list_(s.pay_methods),
    theme: String(s.theme || '').trim().toLowerCase(),
    hidden: String(s.hidden_menu || '').trim().slice(0, 60),
    pickup: isOn_(s.pickup_banner),                                         // การ์ด "พรุ่งนี้/วันนี้มารับของนะ" ในแอป
    stamp: Number(s.stamp_goal) > 0 ? { goal: Number(s.stamp_goal), reward: String(s.stamp_reward || 'Scoop ฟรี 1 ลูก') } : null,   // บัตรสะสมเหรียญ   // แถบ NEW MENU ในหน้าเมนู · ว่าง = ไม่โชว์     // xmas = ธีมคริสต์มาส · ว่าง = ปกติ
    payNowLabel: PAY_NOW, payLaterLabel: PAY_LATER,
    payLaterNote: String(s.pay_later_note || 'ผ่านขุนทองในกลุ่ม LINE'),
    bankAccount: String(s.bank_account || ''),
    accountName: String(s.account_name || ''),
    bankName: String(s.bank_name || ''),
    salePeriod: String(s.sale_period || '').trim() || period_(rounds),
    maxCups: limit_(s.max_cups_per_order, 10),
    maxPerHour: limit_(s.max_orders_per_hour, 60),
    rid: true,                                                              // บอกแอปว่ากดสั่งซ้ำได้โดยไม่เกิดออเดอร์ซ้ำ
    pickupInfo: String(s.pickup_info || '').trim().slice(0, 120),            // จุดรับ/เวลา โชว์หลังสั่งและในการ์ดวันรับ (ว่าง = ไม่โชว์)
    lineGroupUrl: /^https:\/\/(line\.me|lin\.ee)\//.test(String(s.line_group_url || '').trim()) ? String(s.line_group_url).trim() : '',
    poll,
    menu, addons, fruits
  };
}

/**
 * รับออเดอร์จากแอป — คำนวณราคาใหม่ฝั่ง server เสมอ (ไม่เชื่อราคาจากหน้าเว็บ)
 * order = { name, note, payLater, round?, items:[{menuId, fruits:[], addons:{SCP:2,HER:1}, qty, round}] }
 * แต่ละถ้วยมีวันรับของตัวเอง → ออเดอร์เดียวแยกเป็นแถวตามวันรับ (G0041-1, G0041-2) จ่าย/แนบสลิปครั้งเดียว
 */
function submitOrder(order) {
  // แอปส่งเลขประจำการกดสั่ง (rid) มาด้วย: เน็ตหลุดแล้วกดใหม่ = เลขเดิม → ส่งออเดอร์เดิมกลับ ไม่สร้างซ้ำ (แอปเก่าไม่ส่ง rid ก็ใช้ได้ปกติ)
  const rid = /^[A-Za-z0-9-]{8,64}$/.test(String(order && order.rid || '')) ? String(order.rid) : '';
  if (rid) { const had = ridGet_(rid); if (had) return had; }
  if (order && order.check) {                       // แอปถามว่า "ออเดอร์ที่กดไปเมื่อกี้เข้าไหม" — รอคิวที่กำลังบันทึกอยู่ให้เสร็จก่อนตอบ
    const wait = LockService.getScriptLock(); wait.waitLock(20000);
    try { return (rid && ridGet_(rid)) || { found: false }; } finally { wait.releaseLock(); }
  }
  const cfg = getConfig();
  if (!cfg.open) throw new Error(cfg.closedMsg);
  if (!order || !String(order.name || '').trim()) throw new Error('กรุณาใส่ชื่อ');
  if (!order.items || !order.items.length) throw new Error('ยังไม่มีรายการในตะกร้า');
  checkName_(order.name);
  const cups = order.items.reduce((t, it) => t + Math.max(1, parseInt(it.qty, 10) || 1), 0);
  if (cfg.maxCups && cups > cfg.maxCups) throw new Error('สั่งได้สูงสุด ' + cfg.maxCups + ' ถ้วยต่อออเดอร์ ถ้าอยากสั่งมากกว่านี้ทักร้านได้เลยนะ');

  const menuById = {}; cfg.menu.forEach(m => menuById[m.id] = m);
  const addonById = {}; cfg.addons.forEach(a => addonById[a.id] = a);
  const fruitOk = {}; cfg.fruits.forEach(f => { if (f.available) fruitOk[f.name] = true; });
  const allFruits = cfg.fruits.filter(f => f.available).map(f => f.name);
  // stamp reward ("Scoop ฟรี"): count the customer's coins again from their earlier orders before giving it
  const wantRewards = order.items.filter(it => it.reward).length;
  if (wantRewards) {
    const left = rewardsLeft_(cfg, order.proof);
    if (wantRewards > left) throw new Error('สิทธิ์ Scoop ฟรีไม่พอ (เหลือ ' + left + ' สิทธิ์)|ดวงนับเมื่อร้านยืนยันออเดอร์แล้ว (จ่ายแล้ว/รับของแล้ว) · เอาการใช้สิทธิ์ออกจากตะกร้าแล้วสั่งใหม่ได้');
  }

  const lines = order.items.map(it => {
    const m = menuById[it.menuId];
    if (!m) throw new Error('ไม่พบเมนู ' + it.menuId);
    const round = String(it.round || order.round || '');
    if (cfg.rounds.length && cfg.rounds.indexOf(round) < 0) throw new Error(m.name + ': กรุณาเลือกวันรับ (วันที่เลือกอาจปิดรับไปแล้ว)');
    if (isPastDay_(round, cfg.sameDayCutoff ? cutoffMin_(cfg.sameDayCutoff) : null))
      throw new Error(m.name + ': วันรับ ' + round + ' ปิดรับแล้ว' + (cfg.sameDayCutoff ? ' (ของวันเดียวกันสั่งได้ถึง ' + cfg.sameDayCutoff + ')' : '') + ' เลือกวันใหม่นะ');
    const qty = Math.max(1, Math.min(50, parseInt(it.qty, 10) || 1));
    const fruits = (it.fruits || []).map(String), gone = fruits.filter(f => !fruitOk[f]);
    if (gone.length) throw new Error(m.name + ': ' + 'รอบนี้ไม่มี ' + gone.join(', ').slice(0, 80) + ' แล้ว แตะ "แก้ไข" ที่ถ้วยนั้นเพื่อเลือกใหม่นะ');
    if (fruits.length > m.fruitPick) throw new Error(m.name + ' เลือกผลไม้ได้สูงสุด ' + m.fruitPick + ' อย่าง');
    if (m.fruitPick > 0 && !fruits.length) throw new Error(m.name + ': กรุณาเลือกผลไม้อย่างน้อย 1 อย่าง');
    // "ไม่เอา" only means something for cups that normally get every fruit (e.g. Original 4 of 4)
    const excluded = m.fruitPick >= allFruits.length && fruits.length < allFruits.length
      ? allFruits.filter(f => fruits.indexOf(f) < 0) : [];

    let size = null;
    if (m.sizes.length) {
      size = m.sizes.find(z => z.id === String(it.size));
      if (!size) throw new Error(m.name + ': กรุณาเลือกขนาด (' + m.sizes.map(z => z.name).join(' / ') + ')');
    }
    let addonPrice = 0; const addonCount = {};
    Object.keys(m.addons ? (it.addons || {}) : {}).forEach(id => {
      const a = addonById[id]; if (!a) return;
      if (Array.isArray(m.addons) && m.addons.indexOf(id) < 0) throw new Error('"' + a.name + '" ใส่กับ ' + m.name + ' ไม่ได้');
      if (a.menus.length && a.menus.indexOf(m.id) < 0) throw new Error('"' + a.name + '" ใส่กับ ' + m.name + ' ไม่ได้');
      const n = Math.max(0, Math.min(a.max, parseInt(it.addons[id], 10) || 0));
      if (n) { addonCount[id] = n; addonPrice += n * a.price; }
    });
    // add-ons that need an extra scoop first (e.g. พิเศษผลไม้)
    const scoops = Object.keys(addonCount).filter(id => addonById[id].type === 'count').reduce((t, id) => t + addonCount[id], 0);
    Object.keys(addonCount).forEach(id => { if (addonById[id].needScoop && !scoops)
      throw new Error('"' + addonById[id].name + '" ต้องเพิ่ม Scoop อย่างน้อย 1 ลูก (' + m.name + ')'); });
    let reward = false;
    if (it.reward) {
      const scp = Object.keys(addonCount).find(id => addonById[id].type === 'count');
      if (!scp) throw new Error(m.name + ': ใช้สิทธิ์ Scoop ฟรีได้กับเมนูที่เพิ่ม Scoop ได้เท่านั้น');
      if (qty !== 1) throw new Error(m.name + ': ใช้สิทธิ์ได้ 1 ถ้วยต่อ 1 สิทธิ์');
      addonPrice -= addonById[scp].price; reward = true;
    }
    const unit = promoPrice_(cfg.promo, size ? size.price : m.price, round) + addonPrice;   // sale only on the promotion's pickup days
    const label = m.name + (size ? ' (' + size.name + ')' : '');                          // e.g. "Greek Sandwich (4 pcs)"
    return { m, label, round, qty, fruits, excluded, addonCount, addonPrice, unit, total: unit * qty, reward };
  });

  // group by pickup day, in the order the days are listed in the Rounds tab
  const rounds = [];
  lines.forEach(l => { if (rounds.indexOf(l.round) < 0) rounds.push(l.round); });
  rounds.sort((x, y) => cfg.rounds.indexOf(x) - cfg.rounds.indexOf(y));

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let result, alert, busy = 0;
  try {
    SpreadsheetApp.flush();      // what the one before us wrote, not a copy from before we waited
    if (rid) { const had = ridGet_(rid); if (had) return had; }      // the first try was saved while this one waited
    if (PropertiesService.getScriptProperties().getProperty('POLL_STATE') === 'open') { const p = pollCfg_(settings_()); if (p && p.open) throw new Error('ร้านเพิ่งเปิดโหวตผลไม้ ตอนนี้ยังสั่งไม่ได้น้า|ของในตะกร้ายังอยู่ครบ โหวตจบแล้วค่อยกดสั่งนะ'); }      // the vote began while this order was on its way
    const dev = deviceCheck_(order.device);          // per-phone limits (inside the lock so two taps can't race)
    busy = hourCount_(cfg.maxPerHour);               // the whole shop's limit, against made-up phones
    const ss = SpreadsheetApp.getActive();
    const ordSh = ss.getSheetByName(SH.ORD);
    const base = 'G' + ('000' + nextOrderNo_(ordSh)).slice(-4);
    const now = new Date();
    const name = safeText_(String(order.name).trim().slice(0, 60));
    const saleDays = cfg.promo ? rounds.filter(r => isPromoDay_(cfg.promo, r)) : [];
    const note = safeText_((saleDays.length ? '[โปร -' + cfg.promo.pct + '% รับ ' + saleDays.join(', ') + '] ' : '') + String(order.note || '').replace(/[\u0000-\u0008\u000B-\u001F]/g, '').slice(0, 300));
    const payMethod = order.payLater ? PAY_LATER : PAY_NOW;
    const token = Utilities.getUuid();   // ใช้ยืนยันตอนแนบสลิป/ยกเลิก (กันคนอื่นมาแก้ออเดอร์เรา)
    // ยอดโอนทั้งออเดอร์ (ไม่นับวันที่ยกเลิก) โชว์ที่แถวแรกของออเดอร์ ไว้เทียบกับยอดในสลิป
    const sumF = '=SUMIFS(K:K,A:A,"' + base + '",R:R,"<>ยกเลิก")+SUMIFS(K:K,A:A,"' + base + '-*",R:R,"<>ยกเลิก")';

    const rows = [];
    const parts = rounds.map((round, k) => {
      const ls = lines.filter(l => l.round === round);
      const id = rounds.length > 1 ? base + '-' + (k + 1) : base;
      const total = ls.reduce((s, l) => s + l.total, 0);
      const cups = ls.reduce((s, l) => s + l.qty, 0);
      // "ยอดโอน" column: slip orders → the whole order on its first row (one transfer pays everything)
      //                   pay on pickup → each pickup day on that day's first row (paid at each pickup)
      const daySum = '=SUMIFS(K:K,A:A,"' + id + '",R:R,"<>ยกเลิก")';
      ls.forEach((l, li) => {
        const first = !rows.length, sumCell = order.payLater ? (li === 0 ? daySum : '') : (first ? sumF : '');
        const tops = Object.keys(l.addonCount).filter(a => a !== 'SCP')
          .map(a => addonById[a].name + (l.addonCount[a] > 1 ? ' x' + l.addonCount[a] : '')).concat(l.reward ? [REWARD_MARK] : []).join(', ');
        rows.push([id, now, name, round, l.label, l.fruits.join(', '), l.addonCount.SCP || '', tops,
          l.qty, l.unit, l.total, first ? note : '', payMethod, sumCell, PAY_STATUS[0], '', '',
          ORDER_STATUS[0], token]);
      });
      return { orderId: id, round, cups, total, summary: ls.map(l => l.label + (l.qty > 1 ? ' x' + l.qty : '')).join(', ') };
    });
    const r0 = ordSh.getLastRow() + 1;
    ordSh.getRange(r0, COL.DAY, rows.length, 1).setNumberFormat('@');      // "9 Nov" เก็บเป็นข้อความ ไม่ให้กลายเป็นวันที่
    ordSh.getRange(r0, 1, rows.length, ORD_HEAD.length).setValues(rows);
    SpreadsheetApp.flush();      // really in the sheet before this order's number is noted as saved: if this fails, pressing again makes the order

    result = { orderId: base, token, payLater: !!order.payLater, parts,
      total: parts.reduce((s, p) => s + p.total, 0), cups: parts.reduce((s, p) => s + p.cups, 0),
      bankAccount: cfg.bankAccount, accountName: cfg.accountName, bankName: cfg.bankName };
    alert = { base, name: name.replace(/^'/, ''), note: note.replace(/^'/, ''), payLater: !!order.payLater, rows, total: result.total, cups: result.cups };
    if (rid) ridPut_(rid, result);
    deviceRecord_(dev, base);
  } finally {
    unlock_(lock);
  }
  if (busy <= 30) alertOrder_(alert);              // more than 30 orders in an hour: one summary mail instead of hundreds
  else if (busy === 31) sendAlert_('order', '🛎️ ออเดอร์เข้าเยอะกว่าปกติ (เกิน 30 ในชั่วโมงนี้)', '<h2 style="margin:0 0 6px">ออเดอร์เข้าเยอะกว่าปกติ</h2><p>ชั่วโมงนี้จะไม่ส่งอีเมลทีละออเดอร์แล้ว ดูในแท็บ Orders ได้เลย ถ้าไม่ใช่ลูกค้าจริง ปิดร้านก่อนได้ที่ Settings order_open</p>');
  try { liveOrder_(order.device, result.orderId, result.total, String(order.name).trim()); } catch (e) { console.error('live order: ' + e); }   // Live Log: this visit ended in an order
  return result;
}
/**
 * "ออเดอร์ของฉัน": แอปส่งเลขออเดอร์ + token ที่มือถือเครื่องนั้นจำไว้ → ส่งสถานะล่าสุดกลับ
 * (ต้องมี token ตรง คนอื่นจึงดูออเดอร์ของเราไม่ได้)
 */
function myOrders(req) {
  const asked = (req && req.orders || []).slice(0, 60);
  // __v บอกแอปว่าเป็นคำตอบเวอร์ชันนี้: ออเดอร์ไหนไม่มีในคำตอบ = ไม่อยู่ในชีตแล้ว (ทั้ง Orders และ Orders Archive) แอปจะลบออกจากประวัติในมือถือ
  if (!asked.length) return { __v: 2 };
  const vals = [].concat(...orderSources_().map(x => x.vals));
  if (!vals.length) return { __v: 2 };
  const out = { __v: 2 };
  asked.forEach(a => {
    const base = String(a.orderId || ''), tok = String(a.token || '');
    if (!base || !tok) return;
    const parts = {}, order = [];
    vals.forEach(r => {
      const id = String(at_(r, COL.ID));
      if (base_(id) !== base || String(at_(r, COL.TOKEN)) !== tok) return;
      if (!parts[id]) { parts[id] = { id, round: dayText_(at_(r, COL.DAY)), total: 0, pay: String(at_(r, COL.PAY)), status: '', slip: false, live: [] }; order.push(id); }
      const p = parts[id], st = String(at_(r, COL.STATUS));
      if (st !== 'ยกเลิก') { p.total += Number(at_(r, COL.TOTAL)) || 0; p.live.push(st); }
      if (String(at_(r, COL.SLIP))) p.slip = true;
    });
    if (order.length) out[base] = order.map(id => {
      const p = parts[id];
      p.status = p.live.length ? (p.live.indexOf('ใหม่') >= 0 ? 'ใหม่' : p.live[0]) : 'ยกเลิก';
      delete p.live; return p;
    });
  });
  return out;
}
function dayText_(v) { return v instanceof Date ? Utilities.formatDate(v, 'Asia/Bangkok', 'd MMM') : String(v); }

/**
 * ลูกค้ายกเลิกเอง: ได้เฉพาะแถวที่ยังไม่แนบสลิป / ยังไม่จ่าย / ร้านยังไม่เริ่มทำ (สถานะ "ใหม่")
 * req = { orderId, token, partId? }  (partId = เช่น G0041-2 เพื่อยกเลิกเฉพาะวันนั้น; ไม่ส่ง = ทั้งออเดอร์)
 */
function cancelOrder(req) {
  const base = String(req && req.orderId || ''), tok = String(req && req.token || '');
  if (!base || !tok) throw new Error('ไม่พบออเดอร์');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let cancelled = [];
  try {
    SpreadsheetApp.flush();      // what the one before us wrote, not a copy from before we waited
    const sh = SpreadsheetApp.getActive().getSheetByName(SH.ORD);
    const vals = sh.getRange(2, 1, Math.max(1, sh.getLastRow() - 1), ORD_HEAD.length).getValues();
    const rows = [];
    vals.forEach((r, i) => {
      const id = String(at_(r, COL.ID));
      if (base_(id) === base && String(at_(r, COL.TOKEN)) === tok && (!req.partId || id === String(req.partId))) rows.push({ row: i + 2, r });
    });
    if (!rows.length) {
      const arch = orderSources_().filter(x => x.sh.getName() === SH.ARCH)[0];
      if (arch && arch.vals.some(r => base_(at_(r, COL.ID)) === base && String(at_(r, COL.TOKEN)) === tok)) throw new Error('ออเดอร์นี้ปิดรอบไปแล้ว ยกเลิกเองไม่ได้ ทักร้านได้เลยนะ');
      throw new Error('ไม่พบออเดอร์');
    }
    const blocked = rows.find(x => String(at_(x.r, COL.PAY)) !== 'ยังไม่จ่าย' || String(at_(x.r, COL.SLIP)) || ['', 'ใหม่', 'ยกเลิก'].indexOf(String(at_(x.r, COL.STATUS))) < 0);
    if (blocked) throw new Error('ออเดอร์ ' + at_(blocked.r, COL.ID) + (String(at_(blocked.r, COL.PAY)) !== 'ยังไม่จ่าย' || String(at_(blocked.r, COL.SLIP)) ? ' แนบสลิปหรือจ่ายแล้ว' : ' ร้านทำแล้ว') + ' ยกเลิกเองไม่ได้ ทักร้านได้เลยนะ');
    const stamp = 'ลูกค้ายกเลิกเอง ' + Utilities.formatDate(new Date(), 'Asia/Bangkok', 'dd/MM HH:mm');
    const stamped = {};
    cancelled = rows.filter(x => String(at_(x.r, COL.STATUS)) !== 'ยกเลิก').map(x => x.r);
    rows.forEach(x => {
      if (String(at_(x.r, COL.STATUS)) === 'ยกเลิก') return;
      sh.getRange(x.row, COL.STATUS).setValue('ยกเลิก');
      const id = String(at_(x.r, COL.ID));
      if (!stamped[id]) { stamped[id] = true;      // เขียนหมายเหตุครั้งเดียวต่อวันรับ
        sh.getRange(x.row, COL.NOTE).setValue([String(at_(x.r, COL.NOTE) || ''), stamp].filter(Boolean).join(' · ')); }
    });
  } finally {
    unlock_(lock);
  }
  if (cancelled.length) alertCancel_(base, cancelled);
  if (!req.partId) deviceForget_(req.device, base);
  return myOrders({ orders: [{ orderId: base, token: tok }] });
}

/* ---------------- Live: ใครกำลังเปิดแอปอยู่ (หน้า /live/ ของเจ้าของร้าน) ----------------
 * แอปส่งสัญญาณสั้นๆ ตอนเปลี่ยนหน้า + ทุก 30 วิ → เก็บในหน่วยความจำชั่วคราว (CacheService) ไม่ลงชีต หายเองใน ~2 นาที */
const LIVE_SCREENS = ['home', 'item', 'cart', 'pay', 'done', 'history', 'poll'];
function livePing_(b) {
  const id = String(b.device || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return {};
  const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001F<>]/g, '').trim().slice(0, n);
  const rec = { id: id.slice(-12), n: clean(b.n, 30), s: LIVE_SCREENS.indexOf(b.s) >= 0 ? b.s : 'home', d: clean(b.d, 30),
    c: Math.max(0, Math.min(99, parseInt(b.c, 10) || 0)), t: Math.max(0, Math.min(99999, parseInt(b.t, 10) || 0)), at: Date.now(),
    p: ['iOS', 'Android'].indexOf(b.p) >= 0 ? b.p : '', a: b.a ? 1 : 0 };
  const cache = CacheService.getScriptCache();
  cache.put('LV_' + id, JSON.stringify(rec), 150);
  try { liveSession_(id, rec); liveSweep_(false); } catch (e) { console.error('live log: ' + e); }
  const idx = JSON.parse(cache.get('LV_IDX') || '[]');
  if (idx.indexOf(id) < 0) { idx.push(id); cache.put('LV_IDX', JSON.stringify(idx.slice(-300)), 21600); }
  return {};
}
/* the PIN, or the key a phone got for it (30 days when it asked to be remembered, 12 hours otherwise; changing the PIN or "ล็อก" ends it).
   Wrong PINs lock the phone that typed them; only very many from everywhere lock the door for all — and never for a phone that is already in. → a new key, if asked for.
   The page asks every few seconds and Google counts every look into the properties (customers' orders need them too) → PIN and keys are read once in 5 minutes */
const LIVE_KEEP = 30 * 864e5, LIVE_SHIFT = 12 * 36e5;
function liveAuth_(a) {
  const cache = CacheService.getScriptCache(), had = a ? null : cache.get('LV_AUTH'); if (had) return JSON.parse(had);
  if (!a) { const p = PropertiesService.getScriptProperties().getProperties(); a = { pin: p.LIVE_PIN || '', salt: p.LIVE_SALT || '', keys: JSON.parse(p.LIVE_KEYS || '{}') }; }
  if (a.pin) cache.put('LV_AUTH', JSON.stringify(a), 300); return a;
}
// change the list of keys (always from the stored one, never from the memory)
function liveKeysSet_(a, change) {
  const props = PropertiesService.getScriptProperties(), all = JSON.parse(props.getProperty('LIVE_KEYS') || '{}'), now = Date.now(), keys = {};
  Object.keys(all).filter(h => all[h] > now).sort((x, y) => all[y] - all[x]).slice(0, 19).forEach(h => { keys[h] = all[h]; }); change(keys);
  props.setProperty('LIVE_KEYS', JSON.stringify(keys)); liveAuth_({ pin: a.pin, salt: a.salt, keys });
}
function livePinCheck_(b) {
  const cache = CacheService.getScriptCache(), a = liveAuth_();
  if (!a.pin) throw new Error('PIN: ยังไม่ได้ตั้ง PIN — เปิดชีต เมนู 🥣 Greek Shop → 🔑 ตั้ง PIN หน้า Live');
  const key = String(b.key || ''); if (key && a.keys[pinHash_(key, a.salt)] > Date.now()) return null;
  if (key && !b.pin) throw new Error('PIN: ครบเวลาที่จำเครื่องไว้แล้ว ใส่ PIN อีกครั้งนะ');
  const all = 'LV_BAD_' + a.salt.slice(0, 8), mine = all + '_' + String(b.dev || '').replace(/[^A-Za-z0-9-]/g, '').slice(-24), bad = k => Number(cache.get(k)) || 0;      // a new PIN starts a new count
  if (bad(mine) >= 8 || bad(all) >= 20) throw new Error('PIN: ใส่ PIN ผิดหลายครั้ง ล็อกไว้ 10 นาที');
  if (pinHash_(String(b.pin || ''), a.salt) !== a.pin) { [mine, all].forEach(k => cache.put(k, String(bad(k) + 1), 600)); throw new Error('PIN: PIN ไม่ถูกต้อง'); }
  if (b.keep === undefined) return null;                                                          // the page from before
  const fresh = Utilities.getUuid() + Utilities.getUuid(); liveKeysSet_(a, keys => { keys[pinHash_(fresh, a.salt)] = Date.now() + (b.keep ? LIVE_KEEP : LIVE_SHIFT); }); return fresh;
}
function liveLock_(b) { const a = liveAuth_(), h = pinHash_(String(b.key || ''), a.salt); if (b.key && a.keys[h]) liveKeysSet_(a, keys => { delete keys[h]; }); return {}; }
function liveList_(b) {
  const key = livePinCheck_(b), cache = CacheService.getScriptCache();
  const idx = JSON.parse(cache.get('LV_IDX') || '[]'), got = idx.length ? cache.getAll(idx.map(i => 'LV_' + i)) : {}, trip = idx.length ? cache.getAll(idx.map(i => 'LS_' + i)) : {};
  const now = Date.now(), list = [], keep = [];
  idx.forEach(i => { const v = got['LV_' + i]; if (!v) return; const r = JSON.parse(v);
    if (now - r.at > 150000) return; keep.push(i);
    // the visit it belongs to: since when here, since when on this screen, what was ordered
    const s = JSON.parse(trip['LS_' + i] || 'null') || {}, step = (s.steps || []).slice(-1)[0];
    list.push({ id: r.id, name: r.n || s.n || '', screen: r.s, detail: r.d, cups: r.c, total: r.t, t: r.at, p: r.p, a: r.a || 0, start: s.start || r.at, since: step ? step[0] : r.at, orders: s.orders || [] }); });
  if (keep.length !== idx.length) cache.put('LV_IDX', JSON.stringify(keep), 21600);
  return key ? { now, list, key } : { now, list };
}
// the orders of this round (tab Orders), added up for the shop: today, per pick-up day what to prepare and who comes, slips to look at
function liveOrders_(b) {
  livePinCheck_(b);
  const sh = SpreadsheetApp.getActive().getSheetByName(SH.ORD), n = sh ? sh.getLastRow() - 1 : 0, vals = n > 0 ? sh.getRange(2, 1, n, ORD_HEAD.length).getValues() : [], days = {}, seen = {}, slips = [], sum = () => ({ orders: 0, cups: 0, money: 0 });
  const today = Utilities.formatDate(new Date(Date.now()), 'Asia/Bangkok', 'yyyyMMdd'), all = sum(), now = sum(); let last = null;
  const plus = (o, k, q) => { k = String(k || '').trim(); if (k) o[k] = (o[k] || 0) + q; }, list = o => Object.keys(o).map(k => [k, o[k]]).sort((x, y) => y[1] - x[1]);
  // the sheet keeps a customer's note on the order's first row only: it belongs to every pick-up day, also when that first day was cancelled
  const notes = {}; vals.forEach(r => { const b0 = base_(at_(r, COL.ID)), t = String(at_(r, COL.NOTE) || '').split(' · ').filter(x => !/^ลูกค้ายกเลิกเอง /.test(x)).join(' · ').replace(/^\[โปร [^\]]*\] ?/, '').trim(); if (b0 && t && (notes[b0] || []).indexOf(t) < 0) (notes[b0] = notes[b0] || []).push(t); });
  vals.forEach(r => {
    const id = String(at_(r, COL.ID)), base = base_(id); if (!base || String(at_(r, COL.STATUS)) === 'ยกเลิก') return;
    const at = at_(r, COL.TIME) instanceof Date ? at_(r, COL.TIME).getTime() : 0, q = Number(at_(r, COL.QTY)) || 1, money = Number(at_(r, COL.TOTAL)) || 0, name = String(at_(r, COL.NAME)), day = dayText_(at_(r, COL.DAY)), isToday = at && Utilities.formatDate(new Date(at), 'Asia/Bangkok', 'yyyyMMdd') === today;
    const d = days[day] = days[day] || Object.assign(sum(), { day, key: (dayDate_(day) || new Date(0)).getTime(), menus: {}, fruits: {}, extras: {}, people: {} }), p = d.people[id] = d.people[id] || { id, name, cups: 0, money: 0, pay: String(at_(r, COL.PAY)), later: at_(r, COL.METHOD) === PAY_LATER, status: String(at_(r, COL.STATUS)), note: (notes[base] || []).join(' · '), items: [] };
    [all, d].concat(isToday ? [now] : []).forEach(o => { o.cups += q; o.money += money; }); p.cups += q; p.money += money;
    if (!seen[base]) { seen[base] = 1; all.orders++; if (isToday) now.orders++; } if (p.cups === q) d.orders++;
    if (!last || at > last.at || last.id === base) last = last && last.id === base ? Object.assign(last, { cups: last.cups + q, money: last.money + money }) : { id: base, name, at, cups: q, money };
    const fruits = String(at_(r, COL.FRUIT) || ''), scoop = Number(at_(r, COL.SCOOP)) || 0, tops = String(at_(r, COL.TOP) || '');
    plus(d.menus, at_(r, COL.MENU), q); fruits.split(',').forEach(f => plus(d.fruits, f, q)); if (scoop) plus(d.extras, 'Scoop เพิ่ม', scoop * q);
    tops.split(',').forEach(t => { const m = t.trim().match(/^(.*?)(?: x(\d+))?$/); if (m && m[1] && m[1] !== REWARD_MARK) plus(d.extras, m[1], (Number(m[2]) || 1) * q); });
    p.items.push(at_(r, COL.MENU) + (q > 1 ? ' ×' + q : '') + (fruits ? ' · ' + fruits : '') + (scoop ? ' · +' + scoop + ' scoop' + (tops.indexOf(REWARD_MARK) >= 0 ? ' (ฟรี)' : '') : '') + tops.split(', ').filter(t => t && t !== REWARD_MARK).map(t => ' · ' + t).join(''));
    if (/^(ทำแล้ว|ส่งแล้ว)$/.test(p.status)) d.made = (d.made || 0) + q;
    const link = String(at_(r, COL.LINK) || ''); if ((p.pay === 'ส่งสลิปแล้ว' || (/^(⏳|👀|❌)/.test(link) && p.pay !== 'จ่ายแล้ว')) && !slips.some(x => x.id === base)) slips.push({ id: base, name, why: link.slice(0, 60) });
  });
  const s = settings_(); return { now: Date.now(), today: now, all, last, slips, bells: bellRows_(bellSheet_()).length, shop: PropertiesService.getScriptProperties().getProperty('POLL_STATE') === 'open' ? 'vote' : isOn_(s.order_open) ? 'open' : 'closed', days: Object.keys(days).map(k => days[k]).sort((x, y) => x.key - y.key).map(d => Object.assign(d, { menus: list(d.menus), fruits: list(d.fruits), extras: list(d.extras), people: Object.keys(d.people).map(k => d.people[k]) })) };
}
function pinHash_(pin, salt) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin).map(x => ((x + 256) % 256).toString(16).padStart(2, '0')).join('');
}
/** เมนู 🔑 ตั้ง PIN หน้า Live (6–10 หลัก แนะนำ 8 ขึ้นไป) */
function setLivePin() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('🔑 ตั้ง PIN หน้า Live', 'ใส่ตัวเลข 6–10 หลัก แนะนำ 8 หลักขึ้นไป (ใช้เปิดหน้า …/Greek-Yogurt-N-Bright/live/)', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const pin = r.getResponseText().trim();
  if (!/^\d{6,10}$/.test(pin)) { ui.alert('PIN ต้องเป็นตัวเลข 6–10 หลัก'); return; }
  const props = PropertiesService.getScriptProperties(), salt = Utilities.getUuid();
  props.setProperty('LIVE_SALT', salt);
  props.setProperty('LIVE_PIN', pinHash_(pin, salt));
  props.deleteProperty('LIVE_KEYS'); liveAuth_({ pin: pinHash_(pin, salt), salt, keys: {} });
  ui.alert('ตั้ง PIN แล้ว ✅ เปิดหน้า Live แล้วใส่ PIN นี้ได้เลย');
}

/* ---------------- กันสแปม / กันกดซ้ำ ----------------
 * Settings: max_cups_per_order (10), max_orders_per_phone_per_day (3), order_cooldown_sec (30) · 0 = ไม่จำกัด
 * "มือถือ" = รหัสสุ่มที่แอปสร้างเก็บไว้ในเครื่อง (ล้างข้อมูลเบราว์เซอร์/เปลี่ยนเครื่อง = เครื่องใหม่) */
// a name/note starting with = + - @ would be read by Sheets as a formula (could send sheet data to an outside site)
// → store it as plain text instead (a leading ' is hidden by Sheets)
function safeText_(v) { v = String(v == null ? '' : v); return /^[=+\-@\t\r]/.test(v) ? "'" + v : v; }
function limit_(v, dflt) { const n = parseInt(v, 10); return isNaN(n) ? dflt : Math.max(0, n); }
function checkName_(raw) {
  const name = String(raw).trim();
  if ([...name].length < 2) throw new Error('ชื่อสั้นไป ใส่อย่างน้อย 2 ตัวอักษรนะ');
  if ([...name].length > 30) throw new Error('ชื่อยาวไป ใส่ไม่เกิน 30 ตัวอักษรนะ');
  if (/https?:|www\.|\.(com|net|org|io|co|th|ly|me)\b|line\.me|@\w{3,}/i.test(name)) throw new Error('ชื่อห้ามใส่ลิงก์นะ');
  if (/[<>{}\[\]\\|=;`$^~*]/.test(name) || /[\u0000-\u001F]/.test(name)) throw new Error('ชื่อมีสัญลักษณ์แปลกๆ ใช้แค่ตัวอักษร/ตัวเลขนะ');
}
function deviceKey_(id) {
  id = String(id || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) throw new Error('แอปเวอร์ชันเก่า ปิดแล้วเปิดใหม่ (หรือรีเฟรช) แล้วกดสั่งอีกครั้งนะ');
  return 'DEV_' + id;
}
const today_ = () => Utilities.formatDate(new Date(Date.now()), 'Asia/Bangkok', 'yyyyMMdd');
function deviceState_(key) {
  const raw = PropertiesService.getScriptProperties().getProperty(key);
  const [day, last, list] = String(raw || '').split('|');
  return day === today_() ? { last: Number(last) || 0, orders: list ? list.split(',') : [] } : { last: day ? Number(last) || 0 : 0, orders: [] };
}
function deviceCheck_(id) {
  const key = deviceKey_(id), s = settings_(), st = deviceState_(key);
  const wait = limit_(s.order_cooldown_sec, 30), max = limit_(s.max_orders_per_phone_per_day, 3);
  const left = Math.ceil((st.last + wait * 1000 - Date.now()) / 1000);
  if (wait && left > 0) throw new Error('เพิ่งสั่งไปเมื่อกี้ รออีก ' + left + ' วินาทีแล้วค่อยกดใหม่นะ');
  if (max && st.orders.length >= max) throw new Error('วันนี้มือถือเครื่องนี้สั่งครบ ' + max + ' ออเดอร์แล้ว ถ้าอยากสั่งเพิ่มทักร้านได้เลยนะ');
  return key;
}
/* เลขประจำการกดสั่ง → ออเดอร์ที่ได้ (เก็บ ~1 วันครึ่ง) · ไม่เก็บเลขบัญชีซ้ำ เติมจาก Settings ตอนส่งกลับ */
function ridPut_(rid, result) {
  try {
    const keep = Object.assign({}, result); ['bankAccount', 'accountName', 'bankName'].forEach(k => delete keep[k]);
    let s = JSON.stringify(keep); if (s.length > 8000) { keep.parts = keep.parts.map(p => Object.assign({}, p, { summary: String(p.summary).slice(0, 60) })); s = JSON.stringify(keep); }
    PropertiesService.getScriptProperties().setProperty('RID_' + rid, Date.now() + '|' + s);
  } catch (e) { console.error('ridPut_: ' + e); }
}
function ridGet_(rid) {
  const raw = String(PropertiesService.getScriptProperties().getProperty('RID_' + rid) || ''), i = raw.indexOf('|');
  if (i < 0) return null;
  try { const s = settings_(); return Object.assign(JSON.parse(raw.slice(i + 1)), { bankAccount: String(s.bank_account || ''), accountName: String(s.account_name || ''), bankName: String(s.bank_name || ''), again: true }); } catch (e) { return null; }
}
/* ทั้งร้านรับได้กี่ออเดอร์ต่อชั่วโมง (Settings max_orders_per_hour, ไม่มี = 60, 0 = ไม่จำกัด) — กันคนปลอมเป็นหลายเครื่อง */
function hourCount_(max) {
  const props = PropertiesService.getScriptProperties(), h = Utilities.formatDate(new Date(Date.now()), 'Asia/Bangkok', 'yyyyMMddHH');
  const [k, n0] = String(props.getProperty('HOUR_COUNT') || '').split('|'), n = (k === h ? Number(n0) || 0 : 0) + 1;
  if (max && n > max) {
    const c = CacheService.getScriptCache(); if (!c.get('HOUR_FULL')) { c.put('HOUR_FULL', '1', 3600); sendAlert_('order', '⚠️ ออเดอร์เต็มเพดานต่อชั่วโมง (' + max + ')', '<p>มีออเดอร์เข้าเกิน ' + max + ' ในชั่วโมงเดียว ระบบหยุดรับชั่วคราวจนขึ้นชั่วโมงใหม่ · ปรับเพดานได้ที่ Settings max_orders_per_hour</p>'); }
    throw new Error('ตอนนี้มีออเดอร์เข้ามาเยอะมาก รอสักครู่แล้วกดใหม่นะ ถ้ารีบทักร้านในไลน์ได้เลย');
  }
  props.setProperty('HOUR_COUNT', h + '|' + n); return n;
}
// runs after the order is saved: it must never turn a saved order into an error for the customer
// per-phone counters (DEV_) only matter today → drop older ones. Used-slip records (SLIP_) stay: they stop a slip being reused.
function cleanProps_() {
  const props = PropertiesService.getScriptProperties(), all = props.getProperties(), d = today_();
  const old = Object.keys(all).filter(k => k.indexOf('DEV_') === 0 && String(all[k]).split('|')[0] !== d);
  Object.keys(all).forEach(k => { if (k.indexOf('RID_') === 0 && Date.now() - Number(String(all[k]).split('|')[0]) > 36 * 3600e3) old.push(k); });
  old.forEach(k => props.deleteProperty(k));
  return old.length;
}
function deviceRecord_(key, base) {
  try {
    const props = PropertiesService.getScriptProperties(), st = deviceState_(key);
    st.orders.push(base);
    props.setProperty(key, [today_(), Date.now(), st.orders.join(',')].join('|'));
    const c = CacheService.getScriptCache(), ck = 'PS_' + today_();
    if (!c.get(ck)) { c.put(ck, '1', 21600); cleanProps_(); }    // tidy up phones from earlier days, a few times a day at most
  } catch (e) { console.error('deviceRecord_: ' + e); }
}
function deviceForget_(id, base) {
  try {
    const key = deviceKey_(id), st = deviceState_(key);
    const i = st.orders.indexOf(base); if (i < 0) return;
    st.orders.splice(i, 1);
    PropertiesService.getScriptProperties().setProperty(key, [today_(), st.last, st.orders.join(',')].join('|'));
  } catch (e) {}
}

/** เลขออเดอร์วิ่งต่อจากเลขสูงสุดในแท็บ Orders */
function nextOrderNo_(ordSh) {
  const props = PropertiesService.getScriptProperties();
  let n = Number(props.getProperty('ORDER_SEQ')) || 0;
  if (!n && ordSh.getLastRow() > 1) {
    ordSh.getRange(2, 1, ordSh.getLastRow() - 1, 1).getValues().forEach(r => {
      const m = String(r[0]).match(/^G(\d+)/); if (m) n = Math.max(n, Number(m[1]));
    });
  }
  n += 1;
  props.setProperty('ORDER_SEQ', String(n));
  return n;
}

/**
 * แนบสลิป: เก็บรูปในโฟลเดอร์ Drive "Bright Greek Slips" แล้วโชว์รูปย่อในแท็บ Orders
 * req = { orderId, token, image: 'data:image/jpeg;base64,...' }
 */
function attachSlip(req) {
  const m = String(req && req.image || '').match(/^data:(image\/(jpeg|png|webp));base64,(.+)$/);
  if (!m) throw new Error('ไฟล์ต้องเป็นรูปภาพ');
  const bytes = Utilities.base64Decode(m[3]);
  if (bytes.length > 4 * 1024 * 1024) throw new Error('รูปใหญ่เกินไป');
  const base = String(req.orderId);
  const props = PropertiesService.getScriptProperties();
  // the app reads the verification QR on the slip; one slip = one order (any phone)
  const ref = /^[A-Za-z0-9]{8,40}$/.test(String(req.slipRef || '')) ? String(req.slipRef) : '';
  const usedCheck = r => { const by = r && props.getProperty('SLIP_' + r);
    if (by && by !== base) throw new Error('สลิปนี้เคยใช้แล้วกับออเดอร์ ' + by + '|ถ้าโอนใหม่แล้ว เลือกสลิปใบใหม่นะ'); };

  // 1) find the order and check the link, before spending a bank check
  let found = findOrder_(base);
  if (!found) throw new Error('ไม่พบออเดอร์ ' + base);
  if (!req.token || found.rows.some(x => String(at_(x.vals, COL.TOKEN)) !== String(req.token))) throw new Error('ลิงก์แนบสลิปไม่ถูกต้อง');
  usedCheck(ref);
  const live = found.rows.filter(x => String(at_(x.vals, COL.STATUS)) !== 'ยกเลิก');
  if (!live.length) throw new Error('ออเดอร์นี้ถูกยกเลิกแล้ว');
  if (live.every(x => at_(x.vals, COL.PAY) === 'จ่ายแล้ว')) throw new Error('ออเดอร์นี้จ่ายแล้ว ✓|ไม่ต้องส่งสลิปซ้ำนะ');
  const total = live.reduce((t, x) => t + (Number(at_(x.vals, COL.TOTAL)) || 0), 0);

  // 2) ask the bank (EasySlip) — throws when the slip is wrong; 'pending' when it can't tell right now
  const v = verifySlip_(req, bytes, m[1], base, total, at_(found.rows[0].vals, COL.TIME));
  usedCheck(v.transRef);

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let slipInfo = null;
  try {
    SpreadsheetApp.flush();      // what the one before us wrote, not a copy from before we waited
    found = findOrder_(base);                      // re-read inside the lock
    const sh = found.sh, rows = found.rows;
    usedCheck(ref); usedCheck(v.transRef);
    slipInfo = { base, name: at_(rows[0].vals, COL.NAME), rows: rows.map(x => x.vals), v, total };
    const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
    const file = slipFolder_().createFile(
      Utilities.newBlob(bytes, m[1], base + '_' + at_(rows[0].vals, COL.NAME) + '_' + Utilities.formatDate(new Date(), 'Asia/Bangkok', 'MMdd-HHmm') + '.' + ext));
    const id = file.getId();          // the file stays private (only the shop's account can open it)
    const thumb = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(String(req.thumb || '')) && String(req.thumb).length < 300000 ? String(req.thumb) : '';
    slipInfo.thumb = thumb;
    let preview = null;
    if (thumb) try { preview = SpreadsheetApp.newCellImage().setSourceUrl(thumb).setAltTextTitle('สลิป ' + base).build(); } catch (e) { preview = null; }
    slipInfo.url = file.getUrl(); slipInfo.fileId = id;
    [ref, v.transRef].forEach(r => { if (r) props.setProperty('SLIP_' + r, base); });
    const tail = (v.transRef || ref).slice(-6);
    const label = v.state === 'ok' ? '✅ ธนาคารยืนยัน ' + baht_(v.amount) + ' · …' + tail
      : (v.state === 'pending' ? '⏳ รอร้านตรวจ · ' : v.state === 'doubt' ? '👀 เช็คผู้รับ · ' : 'เปิดสลิป · ') + String(req.slipBank || '').replace(/["\\]/g, '').slice(0, 20) + (tail ? ' …' + tail : '');
    rows.forEach(x => {
      if (String(at_(x.vals, COL.STATUS)) === 'ยกเลิก') return;
      const cell = sh.getRange(x.row, COL.SLIP);
      try { if (preview) cell.setValue(preview); else cell.setValue('📎 มีสลิป'); } catch (e) { cell.setValue('📎 มีสลิป'); }
      sh.getRange(x.row, COL.LINK).setFormula('=HYPERLINK("' + file.getUrl() + '","' + label.replace(/"/g, '') + '")');
      if (v.state === 'ok') sh.getRange(x.row, COL.PAY).setValue('จ่ายแล้ว');
      else if (at_(x.vals, COL.PAY) !== 'จ่ายแล้ว') sh.getRange(x.row, COL.PAY).setValue('ส่งสลิปแล้ว');
      sh.setRowHeight(x.row, 80);
    });
  } finally {
    unlock_(lock);
  }
  if (v.state === 'pending') slipInfo.auto = scheduleRecheck_(6);   // e.g. Bangkok Bank slips can't be checked for ~5 minutes after the transfer
  alertSlip_(slipInfo);
  return { orderId: req.orderId, verified: v.state === 'ok', amount: v.amount || 0 };
}
function findOrder_(base) {
  for (const src of orderSources_()) {
    const rows = [];
    src.vals.forEach((r, i) => { if (base_(at_(r, COL.ID)) === base) rows.push({ row: i + 2, vals: r }); });
    if (rows.length) return { sh: src.sh, rows };
  }
  return null;
}

/* ---------------- ตรวจสลิปกับธนาคาร (EasySlip) ----------------
 * ใส่ API key ผ่านเมนู 🥣 Greek Shop → 🔑 ใส่ / เปลี่ยน EasySlip key (เก็บใน Script Properties ชื่อ EASYSLIP_KEY)
 * ไม่มี key = ทำงานแบบเดิม (ร้านเช็คเอง) · EasySlip ล่ม/โควต้าหมด = รับสลิปไว้ "รอร้านตรวจ" ไม่บล็อกลูกค้า
 * ผ่าน = เงินเข้าบัญชีร้าน + ยอด ≥ ยอดออเดอร์ + โอนหลังกดสั่ง → "จ่ายแล้ว" อัตโนมัติ */
const EASYSLIP_ = 'https://api.easyslip.com/v1';
const SHOP_PROMPTPAY_ = '004999246525967';      // e-wallet ID เดียวกับที่แอปใช้ทำ QR
const KEY_NAME_ = /^easy\s*slip[\s_-]*(api)?[\s_-]*(key)?$/i;
function easySlipKey_() {
  // ยอมรับชื่อที่พิมพ์ต่างนิดหน่อย เช่น easyslip_key, "EASYSLIP KEY ", EasySlip API
  const all = PropertiesService.getScriptProperties().getProperties();
  const name = Object.keys(all).find(k => KEY_NAME_.test(k.trim()));
  return String(name ? all[name] : '').replace(/^\s*bearer\s+/i, '').trim();
}
function propNames_() {
  return Object.keys(PropertiesService.getScriptProperties().getProperties())
    .filter(k => !/^(SLIP_|DEV_|RID_|RC_|POLL_|HOUR_COUNT|ORDER_SEQ|LIVE_|SLIP_FOLDER_ID)/.test(k));
}
function verifySlip_(req, bytes, mime, base, total, orderTime, recheck) {
  const key = easySlipKey_();
  if (!key) return { state: 'off' };
  // a customer can only make the shop spend a few checks per order (the shop's own re-check doesn't count)
  if (!recheck) {
    const cache = CacheService.getScriptCache(), ck = 'VF_' + base, tries = Number(cache.get(ck) || 0);
    if (tries >= 6) throw new Error('ลองส่งสลิปหลายครั้งเกินไป|รอสัก 1 ชั่วโมง หรือทักร้านในไลน์นะ');
    cache.put(ck, String(tries + 1), 3600);
  }

  const payload = /^[0-9A-Za-z]{20,255}$/.test(String(req.slipPayload || '')) ? String(req.slipPayload) : '';
  const wallet = req.slipKind === 'truemoney';
  const opt = { headers: { Authorization: 'Bearer ' + key }, muteHttpExceptions: true };
  const file = () => Object.assign({ method: 'post', payload: { file: Utilities.newBlob(bytes, mime, 'slip.' + mime.split('/')[1]) } }, opt);
  let j;
  try {
    const res = wallet ? UrlFetchApp.fetch(EASYSLIP_ + '/verify/truewallet', file())
      : payload ? UrlFetchApp.fetch(EASYSLIP_ + '/verify?payload=' + encodeURIComponent(payload), opt)
      : UrlFetchApp.fetch(EASYSLIP_ + '/verify', file());
    j = JSON.parse(res.getContentText());
  } catch (e) {
    return { state: 'pending', why: 'ติดต่อ EasySlip ไม่ได้ (' + String(e.message || e).slice(0, 80) + ')' };
  }
  if (!j || j.status !== 200 || !j.data) {
    const msg = String(j && j.message || 'unknown');
    if (/^(slip_not_found|invalid_payload|qrcode_not_found|invalid_image)$/.test(msg))
      throw new Error('🚫 ธนาคารไม่พบรายการโอนนี้|สลิปต้องเป็นของจริงจากแอปธนาคาร ถ้าเพิ่งโอน ลองใหม่อีกครั้งใน 1-2 นาที');
    if (msg === 'slip_pending') return { state: 'pending', why: 'สลิปกรุงเทพที่เพิ่งโอน ธนาคารยังไม่อัปเดต' };
    return { state: 'pending', why: 'EasySlip: ' + msg };     // unauthorized / quota_exceeded / application_expired / server_error
  }
  const d = j.data;
  const v = wallet
    ? { amount: Number(d.amount) || 0, transRef: String(d.transactionId || ''), date: d.date,
        names: [d.receiver && d.receiver.name], accts: [d.receiver && d.receiver.phone], bank: 'TrueMoney',
        sender: d.sender && d.sender.name }
    : { amount: Number(d.amount && d.amount.amount) || 0, transRef: String(d.transRef || ''), date: d.date,
        names: [d.receiver && d.receiver.account && d.receiver.account.name && d.receiver.account.name.th,
                d.receiver && d.receiver.account && d.receiver.account.name && d.receiver.account.name.en],
        accts: [d.receiver && d.receiver.account && d.receiver.account.bank && d.receiver.account.bank.account,
                d.receiver && d.receiver.account && d.receiver.account.proxy && d.receiver.account.proxy.account],
        bank: d.sender && d.sender.bank && (d.sender.bank.short || d.sender.bank.name) || '',
        sender: d.sender && d.sender.account && d.sender.account.name && (d.sender.account.name.th || d.sender.account.name.en) };
  v.transRef = /^[A-Za-z0-9]{8,40}$/.test(v.transRef) ? v.transRef : '';
  v.receiver = v.names.filter(Boolean).join(' / ') || '-';

  // money went to the shop?
  const who = receiverIsShop_(v);
  if (!who) throw new Error('🚫 สลิปนี้ไม่ได้โอนเข้าบัญชีร้าน|ผู้รับในสลิปคือ "' + v.receiver + '" ต้องโอนเข้า ' + shopAccountText_());
  // enough money?
  if (v.amount + 0.001 < total) throw new Error('🚫 ยอดในสลิปไม่ครบ|สลิป ' + baht_(v.amount) + ' แต่ออเดอร์นี้ ' + baht_(total) + ' โอนเพิ่มแล้วส่งสลิปใบใหม่ หรือทักร้านนะ');
  // made after the order (an old slip can't pay a new order)
  const ot = orderTime instanceof Date ? orderTime.getTime() : Date.parse(orderTime);
  const st = Date.parse(v.date);
  if (ot && st && st < ot - 15 * 60 * 1000) throw new Error('🚫 สลิปนี้โอนก่อนสั่งออเดอร์|ต้องเป็นสลิปที่โอนหลังกดสั่ง ' + base);
  // the first name fits but the account number or the surname doesn't: the shop looks at it, nobody is told "paid"
  v.state = who === 'doubt' ? 'doubt' : 'ok'; if (who === 'doubt') v.why = 'ชื่อผู้รับคล้ายร้าน แต่เลขบัญชีหรือนามสกุลไม่ตรง (' + v.receiver + ')';
  return v;
}
// receiver = shop: account / PromptPay digits fit the masked number, or the Thai first name is there.  'doubt' = the first name fits but something else speaks against it
function receiverIsShop_(v) {
  const s = settings_();
  const targets = [String(s.bank_account || ''), SHOP_PROMPTPAY_].map(t => t.replace(/\D/g, '')).filter(t => t.length >= 6);
  const fits = (masked, t) => {
    const mm = String(masked || '').toLowerCase().replace(/[^0-9x]/g, '');
    if (mm.length !== t.length || (mm.match(/\d/g) || []).length < 3) return false;
    for (let i = 0; i < t.length; i++) if (mm[i] !== 'x' && mm[i] !== t[i]) return false;
    return true;
  };
  if (v.accts.some(a => targets.some(t => fits(a, t)))) return true;
  const first = String(s.account_name || '').replace(/^(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.)\s*/, '').trim().split(/\s+/)[0] || '';
  const extra = String(s.slip_receiver || '').split(',').map(x => x.trim()).filter(Boolean);
  const flat = x => String(x).toLowerCase().replace(/\s+/g, ''), names = v.names.filter(Boolean).map(String);
  if (extra.some(k => names.some(n => flat(n).indexOf(flat(k)) >= 0))) return true;             // ชื่อที่ร้านใส่เองใน slip_receiver
  const PRE = /^(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.)\s*/;
  if (first.length < 2 || !names.some(n => flat(n).indexOf(flat(first)) >= 0)) return false;
  // same first name: is there anything on the slip that says it's somebody else?
  const digits = a => String(a || '').toLowerCase().replace(/[^0-9x]/g, '');
  const otherAcct = v.accts.some(a => { const m = digits(a); return (m.match(/\d/g) || []).length >= 3 && targets.some(t => t.length === m.length); });
  const last = String(s.account_name || '').replace(PRE, '').trim().split(/\s+/)[1] || '', th = /^[ก-ฮเแโใไ]/;
  const otherLast = !!last && names.some(n => { const w = n.replace(PRE, '').trim().split(/\s+/); return w[0] === first && !!w[1] && th.test(w[1]) && th.test(last) && w[1][0] !== last[0]; });
  return otherAcct || otherLast ? 'doubt' : true;
}
function shopAccountText_() {
  const s = settings_();
  return [s.bank_name, s.bank_account, s.account_name].filter(Boolean).join(' ') || 'บัญชีร้าน';
}
/** เมนู: ใส่ / เปลี่ยน EasySlip key — ใช้แทนหน้า Script Properties (หน้านั้นแก้ไม่ได้เมื่อมีเกิน 50 รายการ) */
function setEasySlipKey() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('🔑 ใส่ EasySlip API key', 'คัดลอก key จากเว็บ EasySlip มาวางช่องนี้\n(เก็บไว้ในสคริปต์ของชีตนี้เท่านั้น)', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const key = String(r.getResponseText() || '').replace(/^\s*bearer\s+/i, '').trim();
  if (!/^\S{10,500}$/.test(key)) return ui.alert('key ดูไม่ถูกต้อง (ว่าง หรือมีเว้นวรรคอยู่ตรงกลาง) ลองคัดลอกมาใหม่\nยังใช้ key เดิมอยู่');
  const res = UrlFetchApp.fetch(EASYSLIP_ + '/me', { headers: { Authorization: 'Bearer ' + key }, muteHttpExceptions: true });
  let j = {}; try { j = JSON.parse(res.getContentText()); } catch (e) {}
  if (j.status !== 200) return ui.alert('❌ EasySlip ไม่รับ key นี้: ' + (j.message || ('HTTP ' + res.getResponseCode())) + '\nยังใช้ key เดิมอยู่ ไม่ได้เปลี่ยนอะไร');
  const props = PropertiesService.getScriptProperties();
  Object.keys(props.getProperties()).filter(k => KEY_NAME_.test(k.trim())).forEach(k => props.deleteProperty(k));
  props.setProperty('EASYSLIP_KEY', key);
  cleanProps_();
  testEasySlip();
}
/** เมนู: เช็คว่าใส่ EASYSLIP_KEY ถูก และดูโควต้า / วันหมดอายุ */
function testEasySlip() {
  const key = easySlipKey_(), ui = SpreadsheetApp.getUi();
  if (!key) { const n = propNames_();
    return ui.alert('ยังหา key ไม่เจอ\n\nชื่อ property ที่ระบบเห็นตอนนี้: ' + (n.length ? n.join(', ') : '(ไม่มีเลย)') +
      '\n\nใส่ key ผ่านเมนู 🥣 Greek Shop → 🔑 ใส่ / เปลี่ยน EasySlip key ได้เลย'); }
  const res = UrlFetchApp.fetch(EASYSLIP_ + '/me', { headers: { Authorization: 'Bearer ' + key }, muteHttpExceptions: true });
  let j = {}; try { j = JSON.parse(res.getContentText()); } catch (e) {}
  if (j.status !== 200) return ui.alert('❌ EasySlip ตอบว่า: ' + (j.message || ('HTTP ' + res.getResponseCode())) + '\n(เช็คว่า copy key มาครบ ไม่มีเว้นวรรค)');
  const d = j.data || {};
  const exp = Date.parse(d.expiredAt || ''), expired = exp && exp < Date.now(), empty = d.remainingQuota != null && Number(d.remainingQuota) <= 0;
  const expTxt = exp ? Utilities.formatDate(new Date(exp), 'Asia/Bangkok', 'd MMM yyyy HH:mm') : '-';
  const head = expired ? '⚠️ แพ็กเกจ EasySlip หมดอายุแล้ว — ตอนนี้ตรวจสลิปอัตโนมัติไม่ได้\n(สลิปใหม่จะขึ้น ⏳ รอร้านตรวจ) ต่ออายุ/เปลี่ยนแพ็กเกจในเว็บ EasySlip'
    : empty ? '⚠️ โควตา EasySlip หมดแล้ว — ตอนนี้ตรวจสลิปอัตโนมัติไม่ได้\n(สลิปใหม่จะขึ้น ⏳ รอร้านตรวจ) ซื้อเพิ่มในเว็บ EasySlip'
    : '✅ เชื่อม EasySlip สำเร็จ ตรวจสลิปได้ปกติ';
  let auto = '';
  try { ScriptApp.getProjectTriggers(); auto = '\n🔁 ตรวจสลิปซ้ำอัตโนมัติ (เช่น สลิปกรุงเทพ): พร้อม'; }
  catch (e) { auto = '\n🔁 ตรวจสลิปซ้ำอัตโนมัติ: ยังไม่ได้อนุญาต — ' + String(e.message || e).slice(0, 80); }
  ui.alert(head + '\n\nแอป: ' + (d.application || '-') + '\nใช้ไปแล้ว: ' + (d.usedQuota != null ? d.usedQuota : '-') +
    ' / ' + (d.maxQuota != null ? d.maxQuota : '-') + '\nเหลือ: ' + (d.remainingQuota != null ? d.remainingQuota : '-') + '\nหมดอายุ: ' + expTxt + (expired ? ' (หมดแล้ว)' : '') + auto);
}
/** กด Run ฟังก์ชันนี้ 1 ครั้งใน Apps Script เพื่ออนุญาตทุกสิทธิ์ที่ระบบใช้: เก็บสลิปใน Drive, ส่งอีเมล, ตั้งเวลาทำงานเอง
 * บรรทัดแรกทำให้ Google ถามสิทธิ์ที่ยังขาดซ้ำ (ถ้าครั้งก่อนติ๊กไม่ครบ) */
function authorize() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  const f = slipFolder_();
  Logger.log('โฟลเดอร์สลิปพร้อมแล้ว: ' + f.getUrl());
  Logger.log('อีเมลแจ้งเตือนเหลือส่งได้วันนี้: ' + MailApp.getRemainingDailyQuota() + ' ฉบับ · ส่งไปที่ ' + alertTo_());
}
/** กด Run เพื่อลองส่งอีเมลแจ้งเตือน 1 ฉบับ */
function testAlert() {
  sendAlert_('order', '🧪 ทดสอบแจ้งเตือน Bright Greek', '<p>ถ้าเห็นอีเมลนี้ แปลว่าแจ้งเตือนออเดอร์ใช้งานได้แล้ว ✅</p>');
}

/* ---------------- แจ้งเตือนเจ้าของร้านทางอีเมล ----------------
 * Settings: notify_email (เว้นว่าง = อีเมลเจ้าของสคริปต์), notify_events (order, slip, cancel — เว้นว่าง = ทั้งหมด, off = ปิด) */
function alertTo_() {
  const s = settings_(), to = String(s.notify_email || '').trim();
  return to || Session.getEffectiveUser().getEmail();
}
function sendAlert_(event, subject, html, inlineImages) {
  try {
    const s = settings_(), ev = String(s.notify_events || '').toLowerCase().trim();
    if (ev === 'off' || (event !== 'poll' && ev && ev.split(/[\s,]+/).indexOf(event) < 0)) return;
    const to = alertTo_(); if (!to) return;
    const ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(event === 'poll' ? SH.FRUIT : SH.ORD);
    const link = ss.getUrl() + '#gid=' + sh.getSheetId();
    MailApp.sendEmail({ to, subject, name: 'Bright Greek', inlineImages: inlineImages || {}, htmlBody:
      '<div style="font-family:sans-serif;font-size:15px;color:#3B2A40;max-width:520px">' + html +
      '<p style="margin-top:18px"><a href="' + link + '" style="background:#FF8FAB;color:#3B2A40;padding:10px 16px;text-decoration:none;font-weight:bold;border:2px solid #3B2A40">เปิดแท็บ ' + (event === 'poll' ? 'Fruits' : 'Orders') + '</a></p></div>' });
  } catch (err) {
    console.error('alert failed: ' + err);      // แจ้งเตือนพลาดไม่ทำให้ออเดอร์พัง
  }
}
const h_ = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const baht_ = n => '฿' + Number(n || 0).toLocaleString('en-US');
function itemLines_(rows) {
  const days = {};
  rows.forEach(r => { const d = dayText_(at_(r, COL.DAY)); (days[d] = days[d] || []).push(r); });
  return Object.keys(days).map(d => '<p style="margin:12px 0 4px"><b>📅 รับวันที่ ' + h_(d) + '</b></p><ul style="margin:0;padding-left:20px">' +
    days[d].map(r => '<li><b>' + h_(at_(r, COL.MENU)) + ' × ' + at_(r, COL.QTY) + '</b> — ' + baht_(at_(r, COL.TOTAL)) +
      [at_(r, COL.FRUIT) ? '<br><span style="color:#7A6A7E">ผลไม้: ' + h_(at_(r, COL.FRUIT)) + '</span>' : '',
       at_(r, COL.SCOOP) ? '<br><span style="color:#7A6A7E">+' + at_(r, COL.SCOOP) + ' scoop</span>' : '',
       at_(r, COL.TOP) ? '<br><span style="color:#7A6A7E">' + h_(at_(r, COL.TOP)) + '</span>' : ''].join('') + '</li>').join('') + '</ul>').join('');
}
function alertOrder_(a) {
  if (!a) return;
  sendAlert_('order', '🛎️ ออเดอร์ใหม่ ' + a.base + ' · ' + a.name + ' · ' + a.cups + ' ถ้วย · ' + baht_(a.total),
    '<h2 style="margin:0 0 6px">🛎️ ออเดอร์ใหม่ ' + h_(a.base) + '</h2>' +
    '<p style="margin:0">👤 <b>' + h_(a.name) + '</b> · ' + a.cups + ' ถ้วย · <b>' + baht_(a.total) + '</b></p>' +
    '<p style="margin:4px 0">💳 ' + (a.payLater ? 'จ่ายตอนรับ (ขุนทอง)' : 'จ่ายเลย — รอสลิป') + '</p>' +
    (a.note ? '<p style="margin:4px 0">📝 ' + h_(a.note) + '</p>' : '') + itemLines_(a.rows));
}
function alertSlip_(x) {
  if (!x) return;
  const total = x.total, v = x.v || {};
  const head = v.state === 'ok' ? '✅ จ่ายแล้ว (ธนาคารยืนยัน)' : v.state === 'pending' ? '⏳ สลิปเข้า · รอร้านตรวจ' : v.state === 'doubt' ? '👀 สลิปเข้า · ช่วยเช็คผู้รับ' : '📎 สลิปเข้า';
  const check = v.state === 'ok'
    ? '<p style="margin:6px 0;padding:8px;background:#E6F7EC;border:2px solid #2E8B57">✅ <b>EasySlip ตรวจกับธนาคารแล้ว</b><br>ยอดโอน <b>' + baht_(v.amount) + '</b> · ' + h_(v.bank) + (v.sender ? ' · จาก ' + h_(v.sender) : '') +
      '<br>ผู้รับ: ' + h_(v.receiver) + '<br>ระบบเปลี่ยนเป็น "จ่ายแล้ว" ให้แล้ว ไม่ต้องเช็คเอง' + (v.amount > total + 0.001 ? '<br>⚠️ โอนเกินมา ' + baht_(v.amount - total) : '') + '</p>'
    : v.state === 'pending'
    ? '<p style="margin:6px 0;padding:8px;background:#FFF6D6;border:2px solid #C9A227">⏳ ตรวจอัตโนมัติไม่ได้ตอนนี้: ' + h_(v.why) +
      (x.auto ? '<br>🔁 ระบบจะตรวจซ้ำให้เองในอีกประมาณ 6 นาที ผ่านแล้วจะเปลี่ยนเป็น "จ่ายแล้ว" และส่งอีเมลบอก ไม่ต้องทำอะไร'
              : '<br>เช็คยอดในแอปธนาคารเอง แล้วเปลี่ยน "สถานะจ่าย" เป็น "จ่ายแล้ว" (หรือกดเมนู 🔁 ตรวจสลิปที่ "รอร้านตรวจ")') + '</p>'
    : v.state === 'doubt'
    ? '<p style="margin:6px 0;padding:8px;background:#FFE3DC;border:2px solid #D1495B">👀 <b>' + h_(v.why) + '</b><br>ดูในแอปธนาคารว่าเงินเข้าจริงไหม ถ้าเข้าแล้วเปลี่ยน "สถานะจ่าย" เป็น "จ่ายแล้ว"</p>'
    : '<p style="color:#7A6A7E">เช็คยอดในแอปธนาคารก่อน แล้วเปลี่ยน "สถานะจ่าย" เป็น "จ่ายแล้ว" ในแท็บ Orders</p>';
  sendAlert_('slip', head + ' ' + x.base + ' · ' + x.name + ' · ' + baht_(total),
    '<h2 style="margin:0 0 6px">' + head + ' ' + h_(x.base) + '</h2>' +
    '<p style="margin:0">👤 <b>' + h_(x.name) + '</b> · ยอดออเดอร์ <b>' + baht_(total) + '</b></p>' + check +
    (x.thumb ? '<p><a href="' + x.url + '"><img src="cid:slip" alt="สลิป" style="max-width:240px;border:2px solid #3B2A40"></a></p>' : '<p><a href="' + x.url + '">เปิดสลิป</a></p>'),
    x.thumb ? { slip: Utilities.newBlob(Utilities.base64Decode(x.thumb.split(',')[1]), 'image/jpeg', 'slip.jpg') } : null);
}
function alertCancel_(base, rows) {
  const name = at_(rows[0], COL.NAME);
  sendAlert_('cancel', '❌ ยกเลิก ' + base + ' · ' + name,
    '<h2 style="margin:0 0 6px">❌ ลูกค้ายกเลิกเอง ' + h_(base) + '</h2><p style="margin:0">👤 <b>' + h_(name) + '</b></p>' + itemLines_(rows) +
    '<p style="color:#7A6A7E">ไม่ต้องเตรียมรายการนี้แล้ว</p>');
}
/** กด Run ครั้งเดียว: ปิดลิงก์สาธารณะของสลิปเก่าทุกใบในโฟลเดอร์ "Bright Greek Slips" (ให้เปิดได้แค่บัญชีร้าน) */
function lockSlips() {
  const folder = slipFolder_(), it = folder.getFiles(); let n = 0;
  try { folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {}
  while (it.hasNext()) { const f = it.next();
    if (f.getSharingAccess() !== DriveApp.Access.PRIVATE) { f.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); n++; } }
  Logger.log('ปิดลิงก์สาธารณะแล้ว ' + n + ' ไฟล์ · โฟลเดอร์สลิป: ' + folder.getUrl());
}
function slipFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SLIP_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const it = DriveApp.getFoldersByName(SLIP_FOLDER);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(SLIP_FOLDER);
  props.setProperty('SLIP_FOLDER_ID', folder.getId());
  return folder;
}

/**
 * เจ้าของร้านแก้ในแท็บ Orders ช่องเดียว แล้วแถวอื่นของออเดอร์เดียวกันเปลี่ยนตาม
 *   สถานะจ่าย   → ทุกแถวของออเดอร์ (จ่ายทีเดียวทั้งออเดอร์)
 *   สถานะออเดอร์ → ทุกแถวของวันรับนั้น (เช่น G0041-2)
 */
function onEdit(e) {
  const r = e && e.range;
  if (!r || r.getRow() < 2 || r.getNumRows() !== 1 || r.getNumColumns() !== 1) return;
  const name = r.getSheet().getName();
  if (name === SH.SET) {      // โหวตผลไม้: เปลี่ยน dropdown แล้วทำงานทันที · เวลาจบ / order_open ระหว่างโหวต = บอกว่าจะเกิดอะไร
    const key = r.getColumn() === 2 ? String(r.getSheet().getRange(r.getRow(), 1).getValue()).trim() : '', todo = { poll: pollEdited_, poll_until: pollUntilEdited_, order_open: pollShopEdited_ }[key];
    if (todo) try { todo(); } catch (err) { console.error(key + ': ' + err); } return;
  }
  if (name === SH.COST) return costAutofill_(r);
  if (name !== SH.ORD && name !== SH.ARCH) return;
  const col = r.getColumn();
  if (col !== COL.PAY && col !== COL.STATUS) return;
  const sh = r.getSheet(), v = r.getValue();
  const id = String(sh.getRange(r.getRow(), COL.ID).getValue());
  if (!id) return;
  // which rows get the same value:
  //  · สถานะออเดอร์ → rows of the same pickup day (same OrderID, e.g. G0062-1)
  //  · สถานะจ่าย, จ่ายตอนรับ (ขุนทอง) → same pickup day only — the customer pays at each pickup
  //  · สถานะจ่าย, จ่ายเลย (แนบสลิป) → every day of the order — one transfer paid for all of it
  const method = String(sh.getRange(r.getRow(), COL.METHOD).getValue());
  const wholeOrder = col === COL.PAY && method !== PAY_LATER;
  const ids = sh.getRange(2, COL.ID, sh.getLastRow() - 1, 1).getValues();
  ids.forEach((x, i) => {
    const row = i + 2, other = String(x[0]);
    if (row === r.getRow()) return;
    if (wholeOrder ? base_(other) === base_(id) : other === id) sh.getRange(row, col).setValue(v);
  });
}

/* ---------------- Setup ---------------- */

function setup() {
  const ss = SpreadsheetApp.getActive();

  sheet_(ss, SH.ROUND, ['วันที่รับ (เช่น 6 Nov)', 'เปิดรับ', 'หมายเหตุ (ไม่บังคับ โชว์ใต้ปุ่ม)'], [
    ['6 Nov', true, '']
  ]);
  sheet_(ss, SH.MENU, ['ID', 'ชื่อเมนู', 'ราคา', 'เลือกผลไม้ได้ (อย่าง)', 'คำอธิบาย', 'อีโมจิ', 'เปิดขาย', 'ใส่ Add-on ได้', 'ขนาด (เช่น 2 pcs=75, 4 pcs=100)'], [
    ['ORI', 'Original', 80, 4, 'กรีกโยเกิร์ต + ผลไม้ 4 อย่าง', '🍓', true, true],
    ['BIS', 'Biscoff', 90, 2, 'ครัมบ์ Biscoff + ผลไม้ 2 อย่าง', '🍪', true, true],
    ['ORE', 'Oreo', 90, 4, 'Oreo + ผลไม้ 4 อย่าง', '🖤', true, true],
    ['BAN', 'Greek Banoffee', 100, 0, 'กล้วย + คาราเมล', '🍌', true, false],
    ['NOF', 'Greek no fruits', 40, 0, 'กรีกเปล่า ไม่ใส่ผลไม้', '🥛', true, true]
  ]);
  sheet_(ss, SH.ADDON, ['ID', 'ชื่อ', 'ราคา', 'แบบ (count/toggle)', 'สูงสุด', 'เปิดขาย', 'ใช้กับเมนู (ID คั่นด้วย , · ว่าง = ทุกเมนู)', 'ต้องเพิ่ม Scoop ก่อน'], [
    ['SCP', 'เพิ่ม Scoop', 10, 'count', 5, true],
    ['HER', 'Hershey syrup', 10, 'toggle', 1, true]
  ]);
  sheet_(ss, SH.FRUIT, ['ผลไม้', 'อีโมจิ', 'มีของ', 'รูปทรง (ไม่บังคับ)', 'สี เช่น #FF7A8A (ไม่บังคับ)'], [
    ['กล้วยหอม', '🍌', true],
    ['องุ่น', '🍇', true],
    ['บลูเบอร์รี่', '🫐', true],
    ['ไชน์มัสคัท', '🍏', true]
  ]);
  sheet_(ss, SH.SET, ['key', 'value', 'คำอธิบาย'], [
    ['shop_name', 'Bright Greek', 'ชื่อร้านที่โชว์บนแอป'],
    ['order_open', true, 'TRUE = เปิดรับออเดอร์, FALSE = ปิด'],
    ['closed_message', 'รอบนี้ปิดรับแล้วน้า รอรอบหน้า 🙏', 'ข้อความตอนปิดรับ'],
    ['pickup_rounds', '', 'ย้ายไปแท็บ Rounds แล้ว'],
    ['delivery_options', '', 'เว้นว่าง = ไม่ถามวิธีรับ'],
    ['pay_methods', '', 'เว้นว่าง = จ่าย QR / โอนกสิกรอย่างเดียว'],
    ['bank_account', '235-3-39428-5', 'เลขบัญชี (ลูกค้ากดคัดลอกได้)'],
    ['account_name', 'นาย สหรัฐ กาญจนางกูรพันธุ์', 'ชื่อบัญชี'],
    ['bank_name', 'ธนาคารกสิกรไทย', 'ชื่อธนาคาร'],
    ['sale_period', '', 'เว้นว่าง = คำนวณจากแท็บ Rounds อัตโนมัติ (พิมพ์เองได้ถ้าอยากใช้ข้อความอื่น)'],
    ['pay_later_note', 'ผ่านขุนทองในกลุ่ม LINE', 'ข้อความใต้ตัวเลือก "จ่ายตอนรับ"'],
    ['line_group_url', '', 'ลิงก์เชิญกลุ่ม LINE (https://line.me/...) เว้นว่าง = ให้ลูกค้าเลือกแชทเอง'],
    ['notify_email', '', 'อีเมลรับแจ้งเตือน (เว้นว่าง = อีเมลเจ้าของสคริปต์)'],
    ['same_day_cutoff', '09:00', 'สั่งของ "วันนี้" ได้ถึงกี่โมง (เวลาไทย) · เว้นว่าง = ไม่ตัด'],
    ['promo_on', false, 'ติ๊ก = เปิดโปรโมชั่น (ทุกเมนูลดราคา, add-on ราคาเดิม)'],
    ['promo_percent', 15, 'ลดกี่ % (ปัดขึ้นเป็นบาทเต็ม เช่น 90 ลด 15% = 77)'],
    ['promo_label', 'Friday Clearance', 'ชื่อโปรที่โชว์ในแอป'],
    ['promo_days', 'Fri', 'ลดเฉพาะวันรับไหน: Fri / ศุกร์ = ทุกศุกร์ · 13 Nov = วันนั้น · คั่นด้วย , ได้ · เว้นว่าง = ทุกวัน'],
    ['max_cups_per_order', 10, 'สั่งได้สูงสุดกี่ถ้วยต่อออเดอร์ (0 = ไม่จำกัด)'],
    ['max_orders_per_phone_per_day', 3, 'มือถือเครื่องเดียวสั่งได้กี่ออเดอร์ต่อวัน (ยกเลิกเองไม่นับ · 0 = ไม่จำกัด)'],
    ['pickup_info', '', 'จุดรับและเวลา เช่น "รับที่หน้าคอนโด A 17:00-19:00" (เว้นว่าง = ไม่โชว์)'],
    ['max_orders_per_hour', 60, 'ทั้งร้านรับได้กี่ออเดอร์ต่อชั่วโมง กันออเดอร์ปลอม (0 = ไม่จำกัด)'],
    ['order_cooldown_sec', 30, 'ต้องรอกี่วินาทีก่อนสั่งออเดอร์ถัดไปจากเครื่องเดิม (0 = ไม่ต้องรอ)'],
    ['notify_events', 'order, slip, cancel', 'แจ้งเตือนเมื่อ: order = ออเดอร์ใหม่, slip = แนบสลิป, cancel = ลูกค้ายกเลิก · off = ปิดทั้งหมด']
  ]);
  ['Rounds', 'Menu', 'AddOns', 'Fruits'].forEach(n => {
    const sh = ss.getSheetByName(n);
    const col = n === 'Rounds' ? 2 : n === 'Menu' ? 7 : n === 'AddOns' ? 6 : 3;
    boxes_(sh.getRange(2, col, sh.getMaxRows() - 1, 1));
  });

  const ord = sheet_(ss, SH.ORD, ORD_HEAD, []);
  formatOrders_(ord);

  // หน้า Summary ใช้สูตรอัตโนมัติอยู่แล้ว สร้างใหม่เฉพาะตอนที่ยังไม่มีแท็บนี้
  if (!ss.getSheetByName(SH.SUM)) buildSummary();
  SpreadsheetApp.getActive().toast('ตั้งค่าเสร็จแล้ว ✅ ต่อไป Deploy เป็น Web app', 'Greek Shop', 6);
}

/** หน้าตาแท็บ Orders: dropdown สถานะ, สีตามสถานะ, ซ่อน token */
function formatOrders_(ord) {
  const n = ord.getMaxRows() - 1;
  ord.getRange(2, COL.PAY, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(PAY_STATUS).build());
  ord.getRange(2, COL.STATUS, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ORDER_STATUS).build());
  ord.getRange(2, COL.TIME, n, 1).setNumberFormat('dd/MM HH:mm');
  ord.getRange(2, COL.DAY, n, 1).setNumberFormat('@');
  ord.getRange(2, COL.UNIT, n, 2).setNumberFormat('#,##0');
  ord.getRange(2, COL.SUM, n, 1).setNumberFormat('#,##0');
  const all = ord.getRange(2, 1, n, COL.STATUS);
  ord.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$R2="ยกเลิก"')
      .setBackground('#e0e0e0').setFontColor('#888888').setStrikethrough(true).setRanges([all]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$O2="จ่ายแล้ว"')
      .setBackground('#b7f5b0').setRanges([all]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$O2="ส่งสลิปแล้ว"')
      .setBackground('#d6ecff').setRanges([all]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($A2<>"",$O2="ยังไม่จ่าย")')
      .setBackground('#fff3cd').setRanges([all]).build()
  ]);
  ord.hideColumns(COL.TOKEN);
}

/** สูตรหน้า Summary (อ่านจากแท็บ Orders แท็บเดียว) — เลือกวันรับที่ช่อง B1 */
function summaryFormulas_() {
  const R = '((($B$1="ทุกรอบ")+(TO_TEXT(Orders!$D$2:$D)=TO_TEXT($B$1)))>0)';   // วันรับที่เลือก
  const NC = '(Orders!$R$2:$R<>"ยกเลิก")*(Orders!$A$2:$A<>"")';                // ไม่นับที่ยกเลิก
  const sp = x => '=SUMPRODUCT(' + R + '*' + NC + '*' + x + ')';
  const day = '"&IF($B$1="ทุกรอบ",""," and D = \'"&$B$1&"\'")&"';
  return {
    menuCups: a => '=IF(' + a + '="","",SUMPRODUCT((Orders!$E$2:$E=' + a + ')*' + R + '*' + NC + '*Orders!$I$2:$I))',
    menuMoney: a => '=IF(' + a + '="","",SUMPRODUCT((Orders!$E$2:$E=' + a + ')*' + R + '*' + NC + '*Orders!$K$2:$K))',
    fruit: a => '=IF(' + a + '="","",SUMPRODUCT(ISNUMBER(SEARCH(' + a + ',Orders!$F$2:$F))*' + R + '*' + NC + '*Orders!$I$2:$I))',
    scoop: sp('Orders!$G$2:$G*Orders!$I$2:$I'),
    hershey: sp('ISNUMBER(SEARCH("Hershey",Orders!$H$2:$H))*Orders!$I$2:$I'),
    orders: '=IFERROR(ROWS(UNIQUE(FILTER(ARRAYFORMULA(REGEXEXTRACT(Orders!$A$2:$A&"","^G\\d+")),' + R + ',' + NC + '))),0)',
    sales: sp('Orders!$K$2:$K'),
    cups: sp('Orders!$I$2:$I'),
    paid: sp('(Orders!$O$2:$O="จ่ายแล้ว")*Orders!$K$2:$K'),
    unpaid: sp('(Orders!$O$2:$O="ยังไม่จ่าย")*Orders!$K$2:$K'),
    slip: sp('(Orders!$O$2:$O="ส่งสลิปแล้ว")*Orders!$K$2:$K'),
    unpaidList: '=IFERROR(QUERY(Orders!A2:R,"select C, sum(K), A where A is not null and O = \'ยังไม่จ่าย\' and R <> \'ยกเลิก\'' + day + ' group by C, A label sum(K) \'\'",0),"— ไม่มี —")',
    khunThong: '=IFERROR(LET(q,QUERY(Orders!A2:R,"select C, sum(K) where A is not null and R <> \'ยกเลิก\' and O <> \'จ่ายแล้ว\' and M = \'' + PAY_LATER + '\'' + day + ' group by C label sum(K) \'\'",0),TEXTJOIN(CHAR(10),TRUE,ARRAYFORMULA(INDEX(q,,1)&" ฿"&INDEX(q,,2)))),"— ไม่มีคนจ่ายตอนรับ —")'
  };
}

/** สร้างหน้า Summary ใหม่ทั้งหน้า */
function buildSummary() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SH.SUM);
  if (!sh) sh = ss.insertSheet(SH.SUM);
  sh.clear(); sh.clearConditionalFormatRules();
  const f = summaryFormulas_();
  const put = (a1, v) => { const c = sh.getRange(a1); String(v).charAt(0) === '=' ? c.setFormula(v) : c.setValue(v); return c; };

  put('A1', 'เลือกรอบ ▶').setFontWeight('bold');
  put('F1', 'ทุกรอบ'); put('F2', '=FILTER(Rounds!A2:A,Rounds!A2:A<>"")');
  put('B1', 'ทุกรอบ').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(sh.getRange('F1:F60')).build())
    .setBackground('#fff59d').setFontWeight('bold');
  const head = (row, t, b, c) => { sh.getRange(row, 1, 1, 3).setValues([[t, b || '', c || '']]).setFontWeight('bold').setBackground('#c9daf8'); };

  head(3, '🥣 จำนวนแต่ละเมนู', 'ถ้วย', 'ยอดเงิน');
  for (let i = 0; i < 10; i++) {
    const r = 4 + i;
    put('A' + r, '=IF(Menu!B' + (2 + i) + '="","",Menu!B' + (2 + i) + ')');
    put('B' + r, f.menuCups('A' + r)); put('C' + r, f.menuMoney('A' + r));
  }
  sh.getRange('A14:C14').setValues([['รวม', '=SUM(B4:B13)', '=SUM(C4:C13)']]).setFontWeight('bold');

  head(16, '🍇 ผลไม้ที่ต้องเตรียม', 'ถ้วย');
  for (let i = 0; i < 10; i++) {
    const r = 17 + i;
    put('A' + r, '=IF(Fruits!A' + (2 + i) + '="","",Fruits!A' + (2 + i) + ')'); put('B' + r, f.fruit('A' + r));
  }
  head(28, '➕ Add-on');
  put('A29', 'Scoop เพิ่ม (scoop)'); put('B29', f.scoop);
  put('A30', 'Hershey (ถ้วย)'); put('B30', f.hershey);

  head(32, '💰 ยอดเงิน (บาท)');
  [['จำนวนออเดอร์', f.orders], ['ยอดขายรวม', f.sales], ['จำนวนถ้วยรวม', f.cups], ['✅ จ่ายแล้ว', f.paid],
   ['⏳ ยังไม่จ่าย', f.unpaid], ['📎 ส่งสลิปแล้ว (รอเช็ค)', f.slip]].forEach((x, i) => { put('A' + (33 + i), x[0]); put('B' + (33 + i), x[1]); });
  head(39, '⏳ ค้างจ่าย: ชื่อ', 'ยอด', 'OrderID');
  put('A40', f.unpaidList);
  put('A42', '📋 ยอดรายคนที่ "จ่ายตอนรับ" (copy ไปสร้างบิลในขุนทอง)').setFontWeight('bold');
  put('A43', f.khunThong);

  sh.setColumnWidth(1, 220); sh.setColumnWidth(2, 120); sh.setColumnWidth(3, 120);
  sh.getRange('B33:B38').setNumberFormat('#,##0'); sh.getRange('C4:C14').setNumberFormat('#,##0');
}

/* ---------------- helpers ---------------- */

function sheet_(ss, name, header, defaults) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, header.length).setValues([header])
      .setFontWeight('bold').setBackground('#f9a825').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    if (defaults.length) sh.getRange(2, 1, defaults.length, defaults[0].length).setValues(defaults);
  }
  return sh;
}
function rows_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues().filter(r => r[0] !== '');
}
// "ใส่ Add-on ได้": checkbox / blank → true/false, or a list of add-on IDs → that list only
function addonRule_(v) {
  if (v === '' || v === undefined || v === null) return true;
  if (typeof v === 'boolean') return v;
  const t = String(v).trim();
  if (/^(true|false|yes|no)$/i.test(t)) return isOn_(v);
  const ids = t.split(/[\s,]+/).map(x => x.trim()).filter(Boolean);
  return ids.length ? ids : true;
}
// "2 pcs=75, 4 pcs=100" → [{id:'2', name:'2 pcs', price:75}, {id:'4', name:'4 pcs', price:100}]
function sizes_(v) {
  if (v === '' || v === undefined || v === null || typeof v === 'boolean') return [];
  return String(v).split(/[,\n]+/).map((part, k) => {
    const m = part.trim().match(/^(.+?)\s*[=:]\s*(\d+(?:\.\d+)?)$/); if (!m) return null;
    const name = m[1].trim().slice(0, 20), num = name.match(/\d+/);
    return { id: num ? num[0] : String(k + 1), name, price: Number(m[2]) };
  }).filter(z => z && z.price > 0);
}
function settings_() {
  const o = {};
  rows_(SpreadsheetApp.getActive().getSheetByName(SH.SET)).forEach(r => o[String(r[0]).trim()] = r[1]);
  return o;
}
/** วันที่ที่เปิดรับ → ป้าย "รอบส่ง": ["6 Nov","7 Nov","11 Nov","12 Nov"] → "6-7, 11-12 Nov 2026" (วันที่ไม่ติดกันจะแยกช่วงให้) */
function period_(rounds) {
  const EN = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  const TH = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const now = new Date(), y0 = now.getFullYear();
  const days = [];
  for (const r of rounds) {
    const m = String(r).trim().match(/^(\d{1,2})\s*(\S+)/);
    if (!m) return '';
    let mi = EN.indexOf(m[2].slice(0, 3).toLowerCase());
    if (mi < 0) mi = TH.indexOf(m[2]);
    if (mi < 0) return '';
    const y = mi < now.getMonth() - 6 ? y0 + 1 : y0;     // ธ.ค. → ม.ค. ข้ามปี
    days.push({ d: +m[1], mi, label: m[2], t: new Date(y, mi, +m[1]).getTime(), y });
  }
  if (!days.length) return '';
  days.sort((a, b) => a.t - b.t);
  const segs = [];
  days.forEach(x => {
    const last = segs[segs.length - 1];
    if (last && x.t - last.end.t <= 86400000 * 1.5) last.end = x; else segs.push({ start: x, end: x });
  });
  const out = segs.map((g, i) => {
    const a = g.start, b = g.end, next = segs[i + 1];
    let txt = a.mi === b.mi ? (a.d === b.d ? '' + a.d : a.d + '-' + b.d) : a.d + ' ' + a.label + ' - ' + b.d;
    if (!next || next.start.mi !== b.mi) txt += ' ' + b.label;
    return txt;
  });
  return out.join(', ') + ' ' + days[days.length - 1].y;
}
function list_(v) { return String(v || '').split(',').map(s => s.trim()).filter(Boolean); }
// everything written so far goes into the sheet before the next one gets its turn (otherwise two orders could land on the same row)
function unlock_(lock) { try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } }
// tick boxes that keep what was ticked (making the boxes sets them all to FALSE)
function boxes_(range) { const v = range.getValues(); range.insertCheckboxes(); range.setValues(v.map(r => r.map(x => isOn_(x)))); }
function isOn_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }

/* ---------------- นับออเดอร์ต่อสัปดาห์ (ไว้เลือกแพ็กเกจ EasySlip) ----------------
 * อ่านทุกแท็บที่ชื่อขึ้นต้นด้วย "Orders" (รวม Archive และแท็บเก่าที่ซ่อนไว้) · นับ 1 ออเดอร์ = 1 OrderID */
function orderStats() {
  const ss = SpreadsheetApp.getActive(), seen = {}, weeks = {};
  ss.getSheets().filter(sh => /^Orders/i.test(sh.getName()) && sh.getLastRow() > 1).forEach(sh => {
    const vals = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
    const head = vals[0].map(h => String(h).trim());
    const col = re => head.findIndex(h => re.test(h));
    const cId = col(/^order\s*id$/i), cTime = col(/เวลาสั่ง|timestamp|^เวลา|^time/i),
          cPay = col(/วิธีจ่าย|payment|method/i), cSt = col(/สถานะออเดอร์|^status$/i);
    if (cId < 0 || cTime < 0) return;
    vals.slice(1).forEach(r => {
      const id = base_(r[cId]); if (!id || seen[id]) return;
      if (cSt >= 0 && String(r[cSt]) === 'ยกเลิก') return;
      const t = r[cTime] instanceof Date ? r[cTime] : new Date(r[cTime]); if (isNaN(t)) return;
      seen[id] = 1;
      const wk = weekLabel_(t), w = weeks[wk] || (weeks[wk] = { orders: 0, slip: 0, from: t, to: t });
      w.orders++; if (!(cPay >= 0 && /ขุนทอง|ตอนรับ/.test(String(r[cPay])))) w.slip++;
      if (t < w.from) w.from = t; if (t > w.to) w.to = t;
    });
  });
  const list = Object.keys(weeks).map(k => Object.assign({ wk: k }, weeks[k])).sort((a, b) => a.from - b.from);
  const ui = SpreadsheetApp.getUi();
  if (!list.length) return ui.alert('ยังไม่พบออเดอร์ในแท็บ Orders / Orders Archive');
  const f = d => Utilities.formatDate(d, 'Asia/Bangkok', 'd MMM');
  const sum = list.reduce((a, w) => ({ o: a.o + w.orders, s: a.s + w.slip }), { o: 0, s: 0 });
  const maxS = Math.max.apply(null, list.map(w => w.slip)), avgS = sum.s / list.length;
  const perMonth = Math.ceil(avgS * 4.35), peakMonth = Math.ceil(maxS * 4.35);
  ui.alert('📊 ออเดอร์ต่อสัปดาห์',
    list.map(w => w.wk + ' (' + f(w.from) + '–' + f(w.to) + '): ' + w.orders + ' ออเดอร์ · จ่ายโอน ' + w.slip).join('\n') +
    '\n\nรวม ' + sum.o + ' ออเดอร์ใน ' + list.length + ' สัปดาห์ · จ่ายโอน (ต้องตรวจสลิป) ' + sum.s +
    '\nเฉลี่ยตรวจสลิป ~' + avgS.toFixed(1) + ' ครั้ง/สัปดาห์ · สูงสุด ' + maxS +
    '\n\nประมาณต่อเดือน: ~' + perMonth + ' สลิป (ถ้าขายดีเท่าสัปดาห์ที่สูงสุด ~' + peakMonth + ')' +
    '\nเผื่อสลิปที่ส่งผิดแล้วส่งใหม่ ~30% → ควรมีโควต้าอย่างน้อย ~' + Math.ceil(peakMonth * 1.3) + ' ครั้ง/เดือน',
    ui.ButtonSet.OK);
}


/* ---------------- ธีมตามเทศกาล ----------------
 * แถว "theme" ในแท็บ Settings: xmas = คริสต์มาส · ว่าง = ปกติ (กดเมนูเพื่อสลับ ไม่ต้องพิมพ์เอง) */
function setSetting_(key, value, note) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SH.SET);
  const keys = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]).trim()) : [];
  const i = keys.indexOf(key);
  if (i >= 0) sh.getRange(i + 2, 2).setValue(value);
  else sh.appendRow([key, value, note || '']);
}
function toggleXmas() {
  const on = String(settings_().theme || '').trim().toLowerCase() === 'xmas';
  setSetting_('theme', on ? '' : 'xmas', 'ธีมแอป: xmas = คริสต์มาส · เว้นว่าง = ปกติ (สลับได้จากเมนู 🥣 Greek Shop)');
  SpreadsheetApp.getUi().alert(on
    ? '✅ ปิดธีมคริสต์มาสแล้ว\nแอปกลับเป็นธีมปกติ (ลูกค้าเห็นเมื่อเปิดแอปใหม่ / ดึงหน้าจอรีเฟรช)'
    : '🎄 เปิดธีมคริสต์มาสแล้ว\nลูกค้าจะเห็นธีมใหม่เมื่อเปิดแอปใหม่ / ดึงหน้าจอรีเฟรช\nกดเมนูเดิมอีกครั้งเพื่อปิด');
}
function toggleHidden() {
  const on = String(settings_().hidden_menu || '').trim() !== '';
  setSetting_('hidden_menu', on ? '' : 'COMING SOON · THIS WEEK', 'แถบ NEW MENU สีดำในหน้าเมนู (กดดูได้ สั่งไม่ได้) · แก้ข้อความได้ · เว้นว่าง = ไม่โชว์');
  SpreadsheetApp.getUi().alert(on
    ? '✅ ซ่อนแถบ NEW MENU แล้ว'
    : '❓ โชว์แถบ NEW MENU แล้ว\nข้อความ: COMING SOON · THIS WEEK (แก้ได้ที่แถว hidden_menu ในแท็บ Settings)\nลูกค้าเห็นเมื่อเปิดแอปใหม่ / รีเฟรช');
}


/* ---------------- ตรวจสลิปที่ "⏳ รอร้านตรวจ" ซ้ำ (เช่น สลิปกรุงเทพที่เพิ่งโอน / EasySlip ล่มชั่วคราว) ----------------
 * อ่านรูปสลิปจาก Drive แล้วถาม EasySlip ใหม่ · ผ่าน = "จ่ายแล้ว" อัตโนมัติ · ไม่ผ่าน = ป้าย ❌ + อีเมลบอกร้าน
 * ข้ามออเดอร์ที่ร้านเปลี่ยนเป็น "จ่ายแล้ว" เองแล้ว · ลองได้สูงสุด 12 ครั้งต่อออเดอร์
 * ให้ทำงานเองทุก 10 นาที: Apps Script → Triggers (รูปนาฬิกา) → Add Trigger → recheckSlips → Time-driven → Minutes timer → Every 10 minutes */
function recheckSlips() { try { liveSweep_(true); } catch (e) {} return recheckSlips_().summary; }
// a slip that couldn't be checked yet (Bangkok Bank: up to ~5 min after the transfer) gets checked again by itself:
// one timer at a time, in a few minutes; still waiting then → once more in 10 minutes (up to 12 tries per order)
const SOON_FN = 'recheckSlipsSoon';
function scheduleRecheck_(minutes) {
  try {
    const props = PropertiesService.getScriptProperties(), now = Date.now(), at = Number(props.getProperty('RC_SOON_AT') || 0);
    const mine = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === SOON_FN);
    if (mine.length && at > now) return true;                                  // one is already on its way
    mine.forEach(t => ScriptApp.deleteTrigger(t));
    ScriptApp.newTrigger(SOON_FN).timeBased().after(minutes * 60 * 1000).create();
    props.setProperty('RC_SOON_AT', String(now + minutes * 60 * 1000));
    return true;
  } catch (e) { console.error('scheduleRecheck_: ' + e); return false; }    // no trigger permission yet → the shop re-checks from the menu
}
function recheckSlipsSoon() {
  try { ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === SOON_FN).forEach(t => ScriptApp.deleteTrigger(t)); } catch (e) {}
  PropertiesService.getScriptProperties().deleteProperty('RC_SOON_AT');
  const r = recheckSlips_();
  if (r.waiting) scheduleRecheck_(10);
  return r.summary;
}
function recheckSlipsNow() {
  const r = recheckSlips_();
  SpreadsheetApp.getUi().alert('🔁 ตรวจสลิปที่รอ', r.summary || 'ไม่มีสลิปที่ "รอร้านตรวจ" ค้างอยู่', SpreadsheetApp.getUi().ButtonSet.OK);
}
function recheckSlips_() {
  if (!easySlipKey_()) return { summary: 'ยังไม่ได้ใส่ EASYSLIP_KEY' };
  const props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache();
  const sh = SpreadsheetApp.getActive().getSheetByName(SH.ORD);
  if (!sh || sh.getLastRow() < 2) return { summary: '' };
  if (cache.get('RC_BUSY')) return { summary: 'กำลังตรวจอยู่แล้ว ลองใหม่อีกสักครู่' };
  cache.put('RC_BUSY', '1', 300);
  const out = []; let stillWaiting = 0;
  // the rows of one order as they are now, or null when nothing is waiting any more
  const look = base => {
    const n = sh.getLastRow() - 1, vals = sh.getRange(2, 1, n, ORD_HEAD.length).getValues(), links = sh.getRange(2, COL.LINK, n, 1).getFormulas(), groups = {}, order = [];
    vals.forEach((r, i) => { const b = base_(at_(r, COL.ID)); if (!b || (base && b !== base)) return; if (!groups[b]) { groups[b] = []; order.push(b); } groups[b].push({ row: i + 2, vals: r, link: String(links[i][0] || '') }); });
    return order.map(b => { const live = groups[b].filter(x => String(at_(x.vals, COL.STATUS)) !== 'ยกเลิก'), w = live.find(x => x.link.indexOf('⏳') >= 0);
      if (!w || live.every(x => at_(x.vals, COL.PAY) === 'จ่ายแล้ว')) return null;
      const id = (w.link.match(/\/d\/([A-Za-z0-9_-]{20,})/) || [])[1], url = (w.link.match(/HYPERLINK\("([^"]+)"/) || [])[1];
      return id && url ? { base: b, live, id, url, wallet: /TrueMoney/i.test(w.link) } : null; }).filter(Boolean);
  };
  try {
    let asked = 0;
    look('').forEach(o => {
      const tk = 'RC_' + o.base, tries = Number(props.getProperty(tk) || 0);
      if (asked >= 10 || tries >= 12) return;                               // a few per run, keeps each run short
      props.setProperty(tk, String(tries + 1)); asked++;
      const total = o.live.reduce((t, x) => t + (Number(at_(x.vals, COL.TOTAL)) || 0), 0), name = at_(o.live[0].vals, COL.NAME);
      let v = null, why = '';
      try {
        const blob = DriveApp.getFileById(o.id).getBlob();
        v = verifySlip_({ slipKind: o.wallet ? 'truemoney' : '' }, blob.getBytes(), blob.getContentType() || 'image/jpeg', o.base, total, at_(o.live[0].vals, COL.TIME), true);
        if (v.state === 'ok' && v.transRef) { const by = props.getProperty('SLIP_' + v.transRef);
          if (by && by !== o.base) throw new Error('🚫 สลิปนี้เคยใช้แล้วกับออเดอร์ ' + by); }
      } catch (err) { v = null; why = String(err.message || err).replace(/^🚫\s*/, '').replace('|', ' — '); }
      // the answer is here: lock only for writing, and look again — the shop may have settled it meanwhile
      const lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) { props.setProperty(tk, String(tries)); stillWaiting++; return; }
      let now = null;
      try {
        now = look(o.base)[0]; if (!now) return;
        const setLink = label => now.live.forEach(x => sh.getRange(x.row, COL.LINK).setFormula('=HYPERLINK("' + now.url + '","' + label.replace(/"/g, '') + '")'));
        if (!v) { setLink('❌ ตรวจซ้ำไม่ผ่าน · ' + why.slice(0, 40)); props.setProperty(tk, '99'); }
        else if (v.state === 'ok') { if (v.transRef) props.setProperty('SLIP_' + v.transRef, o.base); now.live.forEach(x => sh.getRange(x.row, COL.PAY).setValue('จ่ายแล้ว'));
          setLink('✅ ธนาคารยืนยัน ' + baht_(v.amount) + ' · ตรวจซ้ำ · …' + String(v.transRef || '').slice(-6)); props.deleteProperty(tk); }
        else if (v.state === 'doubt') { setLink('👀 เช็คผู้รับ · ' + String(v.receiver).slice(0, 30)); props.setProperty(tk, '99'); }
        else if (tries + 1 >= 12) setLink('⏳ รอร้านตรวจ · ตรวจอัตโนมัติไม่ได้ (' + String(v.why || '').slice(0, 30) + ')');
      } finally { unlock_(lock); }
      if (!now) return;
      if (!v) {
        sendAlert_('slip', '❌ สลิปไม่ผ่าน (ตรวจซ้ำ) ' + o.base + ' · ' + name,
          '<h2 style="margin:0 0 6px">❌ ตรวจสลิปซ้ำแล้วไม่ผ่าน ' + h_(o.base) + '</h2><p>👤 <b>' + h_(name) + '</b> · ยอดออเดอร์ ' + baht_(total) + '</p><p>' + h_(why) +
          '</p><p><a href="' + now.url + '">เปิดสลิป</a> · ทักลูกค้าเพื่อเช็คอีกครั้ง</p>');
        out.push('❌ ' + o.base + ' ' + name + ': ' + why);
      } else if (v.state === 'ok') {
        sendAlert_('slip', '✅ จ่ายแล้ว (ตรวจซ้ำผ่าน) ' + o.base + ' · ' + name + ' · ' + baht_(v.amount),
          '<h2 style="margin:0 0 6px">✅ ตรวจสลิปซ้ำผ่านแล้ว ' + h_(o.base) + '</h2><p>👤 <b>' + h_(name) + '</b> · ยอดโอน <b>' + baht_(v.amount) + '</b> · ' + h_(v.bank) +
          '</p><p>เปลี่ยนเป็น "จ่ายแล้ว" ให้แล้ว</p>');
        out.push('✅ ' + o.base + ' ' + name + ': จ่ายแล้ว ' + baht_(v.amount));
      } else if (v.state === 'doubt') {
        sendAlert_('slip', '👀 ช่วยเช็คผู้รับในสลิป ' + o.base + ' · ' + name, '<p>👀 <b>' + h_(v.why) + '</b></p><p>👤 ' + h_(name) + ' · ยอดออเดอร์ ' + baht_(total) + ' · <a href="' + now.url + '">เปิดสลิป</a></p>');
        out.push('👀 ' + o.base + ' ' + name + ': ' + v.why);
      } else if (tries + 1 >= 12) out.push('⏳ ' + o.base + ' ' + name + ': ตรวจอัตโนมัติไม่ได้ ' + (v.why || ''));
      else { stillWaiting++; out.push('⏳ ' + o.base + ' ' + name + ': ยังตรวจไม่ได้ (' + (v.why || '') + ') จะลองใหม่รอบหน้า'); }
    });
  } finally { cache.remove('RC_BUSY'); }
  return { summary: out.join('\n'), waiting: stillWaiting };
}


/* ---------------- บัตรสะสมเหรียญ (Settings stamp_goal / stamp_reward) ----------------
 * 1 ถ้วย = 1 เหรียญ · นับเฉพาะออเดอร์ที่ร้านยืนยันแล้ว (จ่ายแล้ว หรือ ส่งแล้ว) และไม่ยกเลิก
 * ใช้สิทธิ์แล้วจะมีคำว่า "🎁 Scoop ฟรี (แต้มสะสม)" ในช่องท็อปปิ้ง — ใช้นับว่าใช้ไปกี่ครั้ง
 * แอปส่งรายการออเดอร์เก่าของลูกค้า (OrderID + token) มาให้ ระบบนับเหรียญเองจากชีท ปลอมไม่ได้ */
const REWARD_MARK = '🎁 Scoop ฟรี (แต้มสะสม)';
function rewardsLeft_(cfg, proof) {
  if (!cfg.stamp || !(cfg.stamp.goal > 0)) return 0;
  const want = {};
  // proof = recent history + the coins kept from older orders (up to 400 order ids)
  (Array.isArray(proof) ? proof : []).slice(0, 400).forEach(p => { const b = String(p && p.orderId || ''), t = String(p && p.token || '');
    if (/^G\d+$/.test(b) && t) want[b] = t; });
  if (!Object.keys(want).length) return 0;
  let cups = 0, used = 0;
  orderSources_().forEach(src => src.vals.forEach(r => {
    const base = base_(at_(r, COL.ID));
    if (!want[base] || String(at_(r, COL.TOKEN)) !== want[base] || String(at_(r, COL.STATUS)) === 'ยกเลิก') return;
    if (String(at_(r, COL.TOP)).indexOf(REWARD_MARK) >= 0) used++;
    if (at_(r, COL.PAY) === 'จ่ายแล้ว' || at_(r, COL.STATUS) === 'ส่งแล้ว') cups += Number(at_(r, COL.QTY)) || 0;
  }));
  return Math.max(0, Math.floor(cups / cfg.stamp.goal) - used);
}


/* ---------------- โหวตผลไม้ ----------------
 * แท็บ Poll = ผลไม้ที่ให้โหวต (ติ๊ก "ให้โหวต") + คะแนน · แท็บ Poll Votes = 1 เครื่อง 1 แถวต่อรอบ เปลี่ยนใจได้จนกว่าจะปิด
 * Settings: poll = สวิตช์ (dropdown): open = เปิดโหวต หยุดรับออเดอร์ · result = จบโหวต ใช้อันดับต้นๆ แล้วเปิดขาย · off = ยกเลิก ไม่ใช้ผล / ซ่อนการ์ดหลังจบ · poll_title, poll_pick, poll_top, poll_until, poll_open_shop
 * เปิดจากเมนู 🥣 Greek Shop → 🗳️ โหวตผลไม้ · พอถึงเวลา poll_until (หรือกดจบเอง) ระบบทำต่อให้เลย:
 *   อันดับต้นๆ → แท็บ Fruits (ขึ้นบนสุด ติ๊ก "มีของ") → เปิดรับออเดอร์ (ถ้าแท็บ Rounds มีวันรับที่ยังไม่ผ่าน) → อีเมลบอกร้าน */
const POLL_SH = 'Poll', VOTE_SH = 'Poll Votes', VOTE_SEP = ' / ', POLL_MAX_VOTERS = 1000, POLL_MAX_HOUR = 200;
const POLL_HEAD = ['ผลไม้', 'อีโมจิ', 'ให้โหวต', 'คะแนน (นับเอง)', 'รูปทรง (ไม่บังคับ)', 'สี เช่น #FF7A8A (ไม่บังคับ)'];
const VOTE_HEAD = ['โหวตเมื่อ', 'เครื่อง', 'เลือก', 'รอบโหวต', 'ชื่อ'];      // ชื่อ = ชื่อที่ใช้สั่งในแอป (ใส่ครั้งแรกตอนโหวตก็ได้)
const POLL_START = [['บลูเบอร์รี่', '🫐'], ['องุ่นไชน์มัสแคท', '🍏'], ['องุ่นแดง', '🍇'], ['แอปเปิ้ลแดงฟูจิ', '🍎'], ['สตรอว์เบอร์รี่', '🍓'], ['กีวี่', '🥝'], ['มะม่วง', '🥭'], ['เมล่อน', '🍈'], ['ส้ม', '🍊'], ['กล้วยหอม', '🍌']];
const pollKey_ = v => String(v == null ? '' : v).replace(/\s+/g, ' ').replace(/\//g, '-').trim().slice(0, 40);
const pollMode_ = s => { const v = String(s.poll || '').trim().toLowerCase(); return v === 'open' || v === 'result' ? v : ''; };
const FRUIT_SHAPES = ['อัตโนมัติ', 'ลูกกลม', 'แว่น', 'ชิ้นเต๋า', 'เบอร์รี่'];
// every ticked fruit, in the order of the sheet
function pollOptions_() {
  const seen = {};
  return rows_(SpreadsheetApp.getActive().getSheetByName(POLL_SH)).filter(r => isOn_(r[2])).map(r => ({
    name: pollKey_(r[0]), emoji: String(r[1] || ''), votes: Number(r[3]) || 0,
    shape: FRUIT_SHAPES.indexOf(String(r[4])) > 0 ? String(r[4]) : '', color: /^#[0-9a-f]{6}$/i.test(String(r[5] || '').trim()) ? String(r[5]).trim() : '' }))
    .filter(o => o.name && !seen[o.name] && (seen[o.name] = 1)).slice(0, 24);
}
// "2 Jan 20:00" (or a real date in the cell) → { key: 202701022000, text } · anything that can't be read for sure ("8pm", only "20:00") = null
function pollEnd_(v) {
  if (v === '' || v === undefined || v === null) return null; const two = n => ('0' + n).slice(-2), MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  if (v instanceof Date) { const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone(); if (Date.now() - v.getTime() > 183 * 864e5) { v = new Date(v.getTime()); v.setFullYear(v.getFullYear() + 1); }      // "2 Jan" typed in December: Sheets takes it as last January
    const hm = Utilities.formatDate(v, tz, 'HH:mm'); return { key: Number(Utilities.formatDate(v, tz, 'yyyyMMdd') + (hm === '00:00' ? '2359' : hm.replace(':', ''))), text: Utilities.formatDate(v, tz, 'd MMM') + (hm === '00:00' ? '' : ' ' + hm) }; }
  const m = String(v).trim().match(/^(\d{1,2})\s*([^\s\d]+)(?:\s+\d{4})?(?:\s*,?\s+(\d{1,2})[:.](\d{2})(?:\s*น\.?)?)?$/); if (!m) return null;
  const full = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'].indexOf(m[2]), d = dayDate_(m[1] + ' ' + (full < 0 ? m[2] : MON[full])); if (!d || d.getDate() !== +m[1]) return null;
  let hm = ''; if (m[3] !== undefined) { if (+m[4] > 59 || +m[3] > 24 || (+m[3] === 24 && +m[4])) return null; hm = +m[3] === 24 ? '23:59' : two(+m[3]) + ':' + m[4]; }
  return { key: Number(d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + (hm ? hm.replace(':', '') : '2359')), text: d.getDate() + ' ' + MON[d.getMonth()] + (hm ? ' ' + hm : '') };
}
const pollOver_ = s => { const end = pollEnd_(s.poll_until); return !!end && pollNow_() >= end.key; };
const pollNow_ = () => { const d = new Date(Date.now()); return Number(Utilities.formatDate(d, 'Asia/Bangkok', 'yyyyMMdd') + Utilities.formatDate(d, 'Asia/Bangkok', 'HH:mm').replace(':', '')); };
// what the app needs; null = no poll to show
function pollCfg_(s) {
  const mode = pollMode_(s); if (!mode) return null;
  const options = pollOptions_(); if (options.length < 2) return null;
  const props = PropertiesService.getScriptProperties(); let id = props.getProperty('POLL_ID');
  if (!id) { id = 'P' + pollNow_(); props.setProperty('POLL_ID', id); }              // somebody typed "open" in the sheet instead of using the menu
  const end = pollEnd_(s.poll_until), open = mode === 'open' && !pollOver_(s), n = (v, d) => Math.min(options.length, Math.max(1, limit_(v, d)));
  return { id, open, counting: mode === 'open' && !open, title: String(s.poll_title || '').trim().slice(0, 40) || 'โหวตผลไม้รอบหน้า', pick: n(s.poll_pick, 4), top: n(s.poll_top, 4), until: open && end ? end.text : '', voters: Number(props.getProperty('POLL_N')) || 0,
    opens: open && pollWillOpen_(s),                       // บอกลูกค้าได้ว่า "โหวตจบแล้วเปิดให้สั่งเลย"
    options: options.map(o => ({ name: o.name, emoji: o.emoji, shape: o.shape, color: o.color })), results: open ? null : options.map(o => ({ name: o.name, votes: o.votes })) };
}
const pollDev_ = id => { id = String(id || ''); if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) throw new Error('แอปเวอร์ชันเก่า ปิดแล้วเปิดใหม่ (หรือรีเฟรช) แล้วโหวตอีกครั้งนะ'); return '#' + id.slice(-12); };      // the # keeps Sheets from reading an id as a number
const pollRows_ = id => (sh => sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues() : [])(SpreadsheetApp.getActive().getSheetByName(VOTE_SH)).map((r, i) => ({ row: i + 2, dev: String(r[1]), picks: String(r[2]).split(VOTE_SEP), id: String(r[3]) })).filter(x => x.id === id);
// one phone = one vote per poll; sending again replaces it, so a lost reply can never count twice
function pollVote_(b) {
  const dev = pollDev_(b.device), name = String(b.name == null ? '' : b.name).trim(); if (name) checkName_(name);
  const picks = (Array.isArray(b.picks) ? b.picks : []).slice(0, 30).map(x => String(x).slice(0, 60)).filter((x, i, a) => a.indexOf(x) === i);
  const lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) throw new Error('ตอนนี้มีคนส่งพร้อมกันเยอะมาก|กด "ส่งโหวต" อีกครั้งได้เลย ไม่นับซ้ำ');
  let flood = false;
  try {
    SpreadsheetApp.flush();      // what the one before us wrote, not a copy from before we waited
    const p = pollCfg_(settings_()); if (!p) throw new Error('โหวตรอบนี้ปิดแล้ว|ร้านยกเลิกโหวตรอบนี้นะ'); if (!p.open) throw new Error('โหวตรอบนี้ปิดแล้ว|รอดูผลในแอปได้เลยนะ');
    if (String(b.poll || '') !== p.id) throw new Error('ร้านเปิดโหวตรอบใหม่แล้ว|ปิดแอปแล้วเปิดใหม่ แล้วโหวตอีกครั้งนะ');
    const names = p.options.map(o => o.name), gone = picks.filter(x => names.indexOf(x) < 0);
    if (gone.length) throw new Error('ผลไม้บางอย่างไม่อยู่ในโหวตแล้ว|ปิดแอปแล้วเปิดใหม่ แล้วเลือกอีกครั้งนะ');
    if (!picks.length) throw new Error('เลือกผลไม้อย่างน้อย 1 อย่างก่อนนะ'); if (picks.length > p.pick) throw new Error('เลือกได้ไม่เกิน ' + p.pick + ' อย่างนะ');
    const sh = SpreadsheetApp.getActive().getSheetByName(VOTE_SH), all = pollRows_(p.id), mine = all.filter(x => x.dev === dev)[0], line = [new Date(), dev, picks.join(VOTE_SEP), p.id].concat(name ? [safeText_(name)] : []);      // no name (an app from before): the one already there stays
    if (sh.getMaxColumns() < 5) { sh.insertColumnAfter(sh.getMaxColumns()); sh.getRange(1, 5).setValue(VOTE_HEAD[4]); }
    if (mine) { sh.getRange(mine.row, 1, 1, line.length).setValues([line]); mine.picks = picks; }
    else {
      const c = CacheService.getScriptCache(), k = 'PV_' + String(pollNow_()).slice(0, 10), n = Number(c.get(k)) || 0;      // made-up phones: no more than so many new ones an hour
      if (all.length >= POLL_MAX_VOTERS || n >= POLL_MAX_HOUR) { if (!c.get('PV_FULL')) { c.put('PV_FULL', '1', 3600); flood = true; } throw new Error('ตอนนี้มีคนโหวตเยอะมาก ลองใหม่อีกสักครู่นะ'); }
      c.put(k, String(n + 1), 3600); sh.getRange(sh.getLastRow() + 1, 1, 1, line.length).setValues([line]); all.push({ dev, picks });
    }
    const votes = pollCount_(all);
    return { id: p.id, open: true, voters: all.length, mine: picks, results: names.map(name => ({ name, votes: votes[name] || 0 })) };
  } finally { unlock_(lock); if (flood) sendAlert_('poll', '⚠️ โหวตเข้าเยอะผิดปกติ (เกิน ' + POLL_MAX_HOUR + ' เครื่องใน 1 ชั่วโมง)', '<p>ระบบหยุดรับคนโหวตใหม่ชั่วคราว คนที่โหวตแล้วยังเปลี่ยนใจได้</p><p>เช็คแท็บ Poll Votes ถ้าเห็นแถวปลอม ลบทั้งแถวได้เลย ระบบนับคะแนนใหม่ให้ตอนจบโหวต</p>'); }
}
// counts again from the votes themselves and writes them next to the fruits
function pollCount_(all) {
  const votes = {}; all.forEach(x => x.picks.forEach(n => votes[n] = (votes[n] || 0) + 1));
  const sh = SpreadsheetApp.getActive().getSheetByName(POLL_SH), n = sh ? sh.getLastRow() - 1 : 0;
  if (n > 0) sh.getRange(2, 4, n, 1).setValues(sh.getRange(2, 1, n, 1).getValues().map(r => { const k = pollKey_(r[0]); return [k ? votes[k] || 0 : '']; }));
  PropertiesService.getScriptProperties().setProperty('POLL_N', String(all.length)); return votes;
}
// the score so far: only for phones that have voted, or once the poll is over
function pollState_(b) {
  const p = pollCfg_(settings_()); if (!p) return { id: '', open: false, voters: 0, mine: null, results: null };
  const dev = pollDev_(b.device), mine = pollRows_(p.id).filter(x => x.dev === dev)[0];
  return { id: p.id, open: p.open, voters: p.voters, mine: mine ? mine.picks : null, results: mine || !p.open ? pollOptions_().map(o => ({ name: o.name, votes: o.votes })) : null };
}
// most votes first (same votes: the order of the sheet); tied = the ones that missed the cut with as many votes as the last one in
function pollWinners_() {
  const top = Math.max(1, limit_(settings_().poll_top, 4)), list = pollOptions_().map((o, i) => Object.assign(o, { i })).filter(o => o.votes > 0).sort((a, b) => b.votes - a.votes || a.i - b.i);
  const win = list.slice(0, top), last = win.length ? win[win.length - 1].votes : 0; return { win, tied: list.slice(top).filter(o => o.votes === last), list };
}
function pollSheets_() {
  const ss = SpreadsheetApp.getActive(), fresh = !ss.getSheetByName(POLL_SH), have = {}, fruits = rows_(ss.getSheetByName(SH.FRUIT)).filter(r => pollKey_(r[0]) && !have[pollKey_(r[0])] && (have[pollKey_(r[0])] = 1)).map(r => [pollKey_(r[0]), String(r[1] || ''), true, 0, FRUIT_SHAPES.indexOf(String(r[3])) > 0 ? r[3] : '', /^#[0-9a-f]{6}$/i.test(String(r[4]).trim()) ? r[4] : '']);
  // the first time: the fruits of the shop, then some ideas · later: fruits added to the Fruits tab since then come along
  const sh = sheet_(ss, POLL_SH, POLL_HEAD, fruits.concat(POLL_START.filter(x => !have[x[0]]).map(x => [x[0], x[1], true, 0, '', ''])).slice(0, 14));
  if (!fresh) { const now = rows_(sh).map(r => pollKey_(r[0])), more = fruits.filter(r => now.indexOf(r[0]) < 0); if (more.length) { const n = sh.getRange(1, 1, sh.getMaxRows(), 1).getValues().reduce((k, r, i) => pollKey_(r[0]) ? i + 1 : k, 1); if (sh.getMaxRows() < n + more.length) sh.insertRowsAfter(sh.getMaxRows(), n + more.length - sh.getMaxRows()); sh.getRange(n + 1, 1, more.length, 6).setValues(more); } }
  if (fresh) { boxes_(sh.getRange(2, 3, 23, 1)); [170, 70, 80, 120, 150, 200].forEach((w, i) => sh.setColumnWidth(i + 1, w)); }
  const v = sheet_(ss, VOTE_SH, VOTE_HEAD, []); v.getRange(2, 1, v.getMaxRows() - 1, 1).setNumberFormat('dd/MM HH:mm'); if (v.getMaxColumns() >= 5) v.getRange(2, 5, v.getMaxRows() - 1, 1).setNumberFormat('@'); return fresh;
}
function pollStart_(until) {
  const props = PropertiesService.getScriptProperties(), s = settings_();
  let id = 'P' + pollNow_(); if (id === props.getProperty('POLL_ID')) id += 'b'; props.setProperty('POLL_ID', id); pollCount_([]);
  [['poll_title', 'โหวตผลไม้รอบหน้า', 'หัวข้อโหวตที่โชว์ในแอป'], ['poll_pick', 4, 'ลูกค้า 1 คนเลือกได้กี่อย่าง'], ['poll_top', 4, 'กี่อันดับแรกที่ได้มาอยู่ในแอป'], ['poll_open_shop', true, 'โหวตจบแล้วเปิดรับออเดอร์ให้เองเลย · TRUE = เปิดให้, FALSE = ร้านเปิดเอง']].forEach(x => { if (!(x[0] in s)) setSetting_(x[0], x[1], x[2]); });
  setSetting_('poll_until', '', 'โหวตจบเองเมื่อไหร่ เช่น 2 Jan 20:00 (เว้นว่าง = จบจากเมนู 🗳️)');
  const st = SpreadsheetApp.getActive().getSheetByName(SH.SET), at = st.getRange(1, 1, st.getLastRow(), 1).getValues().map(r => String(r[0]).trim()).indexOf('poll_until') + 1;
  st.getRange(at, 2).setNumberFormat('@').setValue(until || '');                       // plain text, or Sheets makes a date of this year out of it
  pollHold_(props, s);
  setSetting_('poll', 'open', 'open = เปิดโหวต (หยุดรับออเดอร์) · result = จบโหวต ใช้ผล แล้วเปิดขาย · off = ยกเลิกโหวต ไม่ใช้ผล (หรือซ่อนการ์ดหลังจบ)'); pollOpened_(props); return id;
}
// no orders while people vote (getConfig makes sure of it too) · remembers whether the shop was open, for "off"
function pollHold_(props, s) { if (isOn_(s.order_open)) props.setProperty('POLL_WAS_OPEN', '1'); else if (props.getProperty('POLL_WAS_OPEN') === null) props.setProperty('POLL_WAS_OPEN', ''); setSetting_('order_open', false); }
// the sheet first, then the note that it is done: a customer in between must never see the note without the sheet
function pollOpened_(props) { SpreadsheetApp.flush(); props.setProperty('POLL_STATE', 'open'); props.deleteProperty('POLL_HIDDEN_AT'); pollTimer_(true); }
/* the drop-down "poll" is a switch: changed by hand, from the menu or by the clock, the same things happen.
   POLL_STATE (script property) = what was done last: open · done · hidden. Runs when the cell is edited, and again whenever an app asks for the settings.  → true = something changed */
const pollState0_ = props => props.getProperty('POLL_STATE') || '', POLL_BUSY = 'ชีทกำลังบันทึกอย่างอื่นอยู่', pollFresh_ = props => Date.now() - (Number(props.getProperty('POLL_HIDDEN_AT')) || 0) < 864e5;      // called off less than a day ago: can still be taken up again
// hand = the owner changed it just now (waits longer, and hears about it when it doesn't work)
function pollSync_(s, hand) {
  const props = PropertiesService.getScriptProperties(), mode = pollMode_(s), was = pollState0_(props);
  if (mode === 'open' && was === 'open') { const c = CacheService.getScriptCache(); if (!hand && !props.getProperty('POLL_TIMER') && !c.get('POLL_TM')) { c.put('POLL_TM', '1', 60); pollTimer_(true); props.setProperty('POLL_TIMER', '1'); } return pollOver_(s) && pollTry_(hand); }      // the drop-down itself may not make a timer: the first customer does
  if (mode === 'result' && (was === 'open' || (was === 'hidden' && pollFresh_(props)))) return pollTry_(hand);
  if (mode === 'open' ? !SpreadsheetApp.getActive().getSheetByName(POLL_SH) || pollOptions_().length < 2 : was !== 'open') return false;
  const lock = LockService.getScriptLock(); if (!lock.tryLock(hand ? 10000 : 8000)) { if (hand) throw new Error(POLL_BUSY); return true; }
  try {
    SpreadsheetApp.flush();      // what the one before us wrote, not a copy from before we waited
    s = settings_(); if (pollState0_(props) !== was || pollMode_(s) !== mode) return true;      // somebody else was faster, or it was changed again meanwhile
    if (mode !== 'open') pollCancel_(props);
    else if (was === 'hidden' && pollFresh_(props) && !pollOver_(s)) { pollHold_(props, s); pollOpened_(props); }      // "off" by mistake: within a day the same poll goes on, no vote is lost
    else { const end = pollEnd_(s.poll_until); pollStart_(end && !pollOver_(s) ? end.text : ''); }
    return true;
  } finally { unlock_(lock); }
}
// called off: the shop goes back to how it was before the vote; the votes are kept
function pollCancel_(props) { if (props.getProperty('POLL_WAS_OPEN')) setSetting_('order_open', true); SpreadsheetApp.flush(); props.setProperty('POLL_STATE', 'hidden'); props.setProperty('POLL_HIDDEN_AT', String(Date.now())); props.deleteProperty('POLL_WAS_OPEN'); pollTimer_(false); }
const pollShopWhy_ = s => !pollDays_(s).length ? '⚠️ ร้านยังไม่เปิด: แท็บ Rounds ไม่มีวันรับที่ยังไม่ผ่าน ใส่วันรับ' + (isOn_(s.order_open) ? 'แล้วเปิดเองเลย' : 'แล้วติ๊ก order_open') : isOn_(s.order_open) ? '🟢 ร้านเปิดรับออเดอร์อยู่' : 'ร้านยังไม่เปิด ติ๊ก order_open เมื่อพร้อม';
// the owner has just changed the drop-down in the sheet
function pollEdited_() {
  const ss = SpreadsheetApp.getActive(), props = PropertiesService.getScriptProperties(), before = props.getProperty('POLL_ID'), was = pollState0_(props), s0 = settings_(); let done = false;
  CacheService.getScriptCache().remove('POLL_FAIL');
  try { done = pollSync_(s0, true); } catch (e) { console.error('pollEdited_: ' + e); ss.toast((String(e).indexOf(POLL_BUSY) >= 0 ? POLL_BUSY : 'เปลี่ยนให้ไม่สำเร็จ') + ' · รอสักครู่ ถ้ายังไม่เปลี่ยน ลองเลือกอีกครั้ง', '⚠️ ยังไม่เสร็จ', 15); return; }
  const s = settings_(), mode = pollMode_(s), raw = String(s0.poll_until || '').trim(), end = pollEnd_(s.poll_until);
  if (mode === 'open') {
    if (!done) { ss.toast(was === 'open' ? 'โหวตเปิดอยู่แล้ว ไม่มีอะไรเปลี่ยน' : 'ต้องมีผลไม้ที่ติ๊ก "ให้โหวต" ในแท็บ Poll อย่างน้อย 2 อย่าง', was === 'open' ? '🗳️ โหวตผลไม้' : '⚠️ ยังเปิดโหวตไม่ได้', 10); return; }
    ss.toast((props.getProperty('POLL_ID') === before ? 'โหวตต่อจากเดิม มีคนโหวตแล้ว ' + (Number(props.getProperty('POLL_N')) || 0) + ' คน (อยากเริ่มจาก 0 ใช้เมนู 🗳️ → เปิดโหวตรอบใหม่)' : 'รอบใหม่ เริ่มนับจาก 0') + ' · หยุดรับออเดอร์จนกว่าโหวตจบ' +
      (end ? ' · จบเอง ' + end.text : ' · ⚠️ ' + (raw ? 'เวลาจบ "' + raw.slice(0, 24) + '" อ่านไม่ออกหรือผ่านไปแล้ว' : 'ยังไม่มีเวลาจบ') + ' ใส่ poll_until แบบ 2 Jan 20:00 หรือเลือก result เมื่อพร้อม') +
      (pollDays_(s).length ? '' : ' · ⚠️ แท็บ Rounds ยังไม่มีวันรับ ใส่ก่อนโหวตจบ ไม่งั้นร้านไม่เปิดเอง'), '🗳️ เปิดโหวตแล้ว', 20);
  } else if (mode === 'result') {
    if (!done) { ss.toast('ไม่มีโหวตที่เปิดค้างอยู่ · ในแอปโชว์ผลรอบล่าสุด ผลไม้และร้านเหมือนเดิม', '🗳️ โหวตผลไม้', 10); return; }
    const w = pollWinners_(); ss.toast(w.win.length ? 'แท็บ Fruits: ' + w.win.map(o => o.name).join(', ') + (w.tied.length ? ' · คะแนนเท่ากันแต่ไม่ได้ไปต่อ: ' + w.tied.map(o => o.name).join(', ') : '') + ' · ' + pollShopWhy_(s) + ' · อันไหนหาซื้อไม่ได้ เอาติ๊กออกในแท็บ Fruits' : 'ไม่มีใครโหวต ผลไม้เหมือนเดิม · ' + pollShopWhy_(s), '🏆 โหวตจบแล้ว', 20);
  } else if (was === 'open') ss.toast('ไม่ได้ใช้ผลโหวต ผลไม้ยังเป็นชุดเดิม · ถ้าตั้งใจจะจบโหวต เลือก result ได้เลย · ' + pollShopWhy_(s), '🗳️ ยกเลิกโหวตแล้ว', 20);
  else ss.toast('การ์ดโหวตไม่โชว์ในแอปแล้ว · ผลไม้และร้านเหมือนเดิม', '🗳️ ซ่อนแล้ว', 8);
}
// the owner has just typed a closing time / ticked order_open: say what will happen
function pollUntilEdited_() {
  const ss = SpreadsheetApp.getActive(), s = settings_(), raw = String(s.poll_until || '').trim(), end = pollEnd_(s.poll_until), on = pollMode_(s) === 'open';
  if (!raw) { if (on) ss.toast('โหวตจะจบเมื่อเลือก poll = result', '⏰ ไม่มีเวลาจบ', 8); }
  else if (!end) ss.toast('พิมพ์แบบ 2 Jan 20:00 (วัน เดือน เวลา 24 ชม.) ตอนนี้ยังไม่มีเวลาจบ', '⚠️ อ่านเวลาไม่ออก', 12);
  else if (pollOver_(s)) ss.toast(on ? 'โหวตจะจบทันทีที่มีคนเปิดแอป ถ้าไม่ได้ตั้งใจ รีบแก้เวลานะ' : 'ใส่เวลาใหม่ก่อนเปิดโหวต', '⚠️ เวลา ' + end.text + ' ผ่านไปแล้ว', 12);
  else ss.toast(end.text + (end.text.indexOf(':') < 0 ? ' (สิ้นวัน)' : '') + (on ? '' : ' · เมื่อเปิดโหวต'), '⏰ โหวตจบเอง', 8);
}
function pollShopEdited_() {
  const s = settings_(), p = isOn_(s.order_open) && pollMode_(s) === 'open' ? pollCfg_(s) : null;
  if (p && p.open) SpreadsheetApp.getActive().toast('ระหว่างโหวตลูกค้ายังสั่งไม่ได้ · จะขายเลย เลือก poll = result (ใช้ผลโหวต) หรือ off (ไม่ใช้)', '🗳️ กำลังโหวตอยู่', 12);
}
/* the end of a poll, by itself. Two ways to notice the time: a timer every 10 minutes, and the first customer who opens the app after it
   (so it also works without the timer's permission). A failed try is not repeated for every customer: 15 minutes' pause, one mail to the shop.
   A busy sheet is no failure: somebody else is probably just doing it. → true = read the settings again */
function pollTry_(hand) {
  const c = CacheService.getScriptCache(); if (!hand && c.get('POLL_FAIL')) return false;
  try { pollFinish_(false, hand); return true; } catch (e) {
    if (hand) throw e; if (String(e).indexOf(POLL_BUSY) >= 0) return true;
    c.put('POLL_FAIL', '1', 900); console.error('pollFinish_: ' + e); sendAlert_('poll', '⚠️ โหวตจบแล้ว แต่เปลี่ยนผลไม้ให้ไม่สำเร็จ', '<p>เปิดชีต เมนู 🥣 Greek Shop → 🗳️ โหวตผลไม้ → จบโหวตตอนนี้เลย เพื่อลองอีกครั้ง</p><p>' + h_(e) + '</p>'); return false; }
}
function pollTick() { try { pollSync_(settings_()); } catch (e) { console.error('pollTick: ' + e); } if (pollState0_(PropertiesService.getScriptProperties()) !== 'open') pollTimer_(false); }
function pollTimer_(on) {
  const props = PropertiesService.getScriptProperties(); props.deleteProperty('POLL_TIMER');
  try { ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'pollTick').forEach(t => ScriptApp.deleteTrigger(t)); if (on) { ScriptApp.newTrigger('pollTick').timeBased().everyMinutes(10).create(); props.setProperty('POLL_TIMER', '1'); } } catch (e) { console.error('pollTimer_: ' + e); }
}
const pollDays_ = s => { const sh = SpreadsheetApp.getActive().getSheetByName(SH.ROUND); return (sh ? rows_(sh).filter(r => isOn_(r[1])).map(r => r[0] instanceof Date ? dayText_(r[0]) : String(r[0]).trim()) : list_(s.pickup_rounds)).filter(r => !isPastDay_(r, cutoffMin_(s.same_day_cutoff))); };
const pollWillOpen_ = s => !('poll_open_shop' in s && s.poll_open_shop !== '' && !isOn_(s.poll_open_shop)) && pollDays_(s).length > 0;
// again = the shop pressed the button (also works on a poll that is already over) · null = somebody else was faster
function pollFinish_(again, hand) {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(again ? 15000 : hand ? 10000 : 8000)) throw new Error(POLL_BUSY); let r;
  try {
    SpreadsheetApp.flush();      // what the one before us wrote, not a copy from before we waited
    const s = settings_(), props = PropertiesService.getScriptProperties(), st = pollState0_(props), mode = pollMode_(s);
    if (!again && !(mode === 'result' ? st === 'open' || st === 'hidden' : mode === 'open' && st === 'open' && pollOver_(s))) return null;
    pollCount_(pollRows_(props.getProperty('POLL_ID')));                      // the votes themselves decide: rows the shop has deleted no longer count
    const w = pollWinners_(), top = Math.max(1, limit_(s.poll_top, 4)); r = { win: w.win, tied: w.tied, list: w.list, fill: [], shop: '', days: pollDays_(s) };
    if (w.win.length) {
      // fewer fruits with votes than places: the fruits on sale now keep the empty places
      const has = {}; w.win.forEach(o => has[o.name] = 1);
      r.fill = rows_(SpreadsheetApp.getActive().getSheetByName(SH.FRUIT)).filter(f => isOn_(f[2]) && pollKey_(f[0]) && !has[pollKey_(f[0])] && (has[pollKey_(f[0])] = 1)).slice(0, Math.max(0, top - w.win.length)).map(f => ({ name: pollKey_(f[0]) }));
      pollUse_(w.win.concat(r.fill));
      if (isOn_(s.order_open)) r.shop = 'already'; else if (pollWillOpen_(s)) { setSetting_('order_open', true); r.shop = 'opened'; } else r.shop = r.days.length ? 'off' : 'nodays';
    }
    setSetting_('poll', 'result'); SpreadsheetApp.flush(); props.setProperty('POLL_STATE', 'done'); props.deleteProperty('POLL_WAS_OPEN'); props.deleteProperty('POLL_TIMER');
  } finally { unlock_(lock); }
  const t = pollText_(r); sendAlert_('poll', (r.win.length ? '🏆 โหวตผลไม้จบแล้ว: ' + r.win.map(o => o.name).join(', ') : '🗳️ โหวตผลไม้จบแล้ว แต่ไม่มีใครโหวต') + (r.shop === 'opened' ? ' · เปิดขายแล้ว' : r.shop === 'nodays' ? ' · ยังไม่ได้เปิดขาย' : ''), '<h2 style="margin:0 0 6px">🏆 ผลโหวตผลไม้</h2><p>' + h_(t).replace(/\n/g, '<br>') + '</p>');
  return r;
}
const pollRank_ = r => r.list.map((o, i) => (i < r.win.length ? '✅ ' : '     ') + (i + 1) + '. ' + o.name + ' · ' + o.votes + ' คะแนน').join('\n');
function pollText_(r) {
  if (!r.win.length) return 'ไม่มีใครโหวต ผลไม้ในแอปเหมือนเดิม · ' + pollShopWhy_(settings_());
  return pollRank_(r) + '\n\n🍓 แท็บ Fruits: เปลี่ยนเป็น ' + r.win.concat(r.fill).map(o => o.name).join(', ') + ' แล้ว' + (r.fill.length ? ' (มีคนโหวตแค่ ' + r.win.length + ' อย่าง เลยเติมด้วยผลไม้เดิม)' : '') +
    (r.tied.length ? '\n⚠️ คะแนนเท่ากับอันดับสุดท้ายแต่ไม่ได้ไปต่อ: ' + r.tied.map(o => o.name).join(', ') + ' (ใช้ลำดับในแท็บ Poll ตัดสิน แก้ติ๊กในแท็บ Fruits ได้)' : '') + '\n🛒 อันไหนหาซื้อไม่ได้ เอาติ๊ก "มีของ" ออกในแท็บ Fruits ได้เลย\n🙈 ไม่อยากโชว์การ์ดผลโหวตแล้ว เลือก poll = off' +
    '\n' + ({ opened: '🟢 เปิดรับออเดอร์แล้ว · วันรับ ' + r.days.join(', '), already: r.days.length ? '🟢 ร้านเปิดรับอยู่แล้ว · วันรับ ' + r.days.join(', ') : '⚠️ ร้านยังไม่เปิด เพราะแท็บ Rounds ไม่มีวันรับที่ยังไม่ผ่าน ใส่วันรับแล้วเปิดเองเลย', off: '⚪ ยังไม่ได้เปิดร้าน เพราะตั้ง poll_open_shop = FALSE', nodays: '⚠️ ยังไม่ได้เปิดร้าน เพราะแท็บ Rounds ไม่มีวันรับที่ยังไม่ผ่าน ใส่วันแล้วติ๊ก order_open ได้เลย' }[r.shop] || '');
}
/* the winners become the fruits of the app: they move to the top of the Fruits tab with "มีของ" ticked, everything else stays below, unticked */
function pollUse_(win) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SH.FRUIT), w = Math.max(5, sh.getLastColumn()), n = Math.max(0, sh.getLastRow() - 1), key = pollKey_;
  const old = (n ? sh.getRange(2, 1, n, w).getValues() : []).filter(r => key(r[0])), won = {}; win.forEach(o => won[o.name] = 1);
  const tidy = (r, on) => { r = r.slice(); r[2] = on; if (FRUIT_SHAPES.indexOf(String(r[3])) < 0) r[3] = ''; if (!/^#[0-9a-f]{6}$/i.test(String(r[4]).trim())) r[4] = ''; return r; };
  const rows = win.map(o => tidy(old.filter(r => key(r[0]) === o.name)[0] || [o.name, o.emoji, true, o.shape, o.color].concat(new Array(w - 5).fill('')), true)).concat(old.filter(r => !won[key(r[0])]).map(r => tidy(r, false)));
  const total = Math.max(rows.length, n); while (rows.length < total) rows.push(['', '', false, '', ''].concat(new Array(w - 5).fill('')));
  if (sh.getMaxRows() < total + 1) sh.insertRowsAfter(sh.getMaxRows(), total + 1 - sh.getMaxRows());
  sh.getRange(2, 4, total, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(FRUIT_SHAPES).build()); sh.getRange(2, 5, total, 1).clearDataValidations();      // some of these cells had a stray tick box
  sh.getRange(2, 3, total, 1).insertCheckboxes(); sh.getRange(2, 1, total, w).setValues(rows); return win.map(o => o.name);
}
function pollOpen() {
  const ui = SpreadsheetApp.getUi(), fresh = pollSheets_(), s = settings_(), now = pollCfg_(s), o = pollOptions_();
  if (o.length < 2) { ui.alert('🗳️ โหวตผลไม้', 'ต้องมีผลไม้ที่ติ๊ก "ให้โหวต" ในแท็บ Poll อย่างน้อย 2 อย่าง', ui.ButtonSet.OK); return; }
  const a = ui.prompt('🗳️ เปิดโหวตรอบใหม่', (fresh ? 'สร้างแท็บ Poll ให้แล้ว แก้รายชื่อผลไม้ได้ตลอด\n\n' : '') + (now && now.open ? '⚠️ ตอนนี้เปิดโหวตอยู่ มีคนโหวตแล้ว ' + now.voters + ' คน กดตกลง = เริ่มนับใหม่จาก 0\n\n' : '') +
    'ผลไม้ที่ให้โหวต (' + o.length + '): ' + o.map(x => x.name).join(', ') + '\n\nพอโหวตจบ อันดับต้นๆ จะไปอยู่ในแท็บ Fruits แล้วเปิดขายให้เลย (ติ๊ก "ให้โหวต" ในแท็บ Poll เฉพาะผลไม้ที่ซื้อได้จริงนะ)' +
    '\nระหว่างโหวต ลูกค้าดูเมนูได้แต่สั่งไม่ได้' + (isOn_(s.order_open) ? '\n⚠️ ตอนนี้ร้านเปิดรับอยู่ กดตกลง = หยุดรับออเดอร์ทันทีจนกว่าโหวตจบ' : '') + (!pollDays_(s).length ? '\n⚠️ แท็บ Rounds ยังไม่มีวันรับรอบใหม่ ใส่ก่อนโหวตจบ ไม่งั้นร้านจะยังไม่เปิดให้' : '\nวันรับที่จะเปิด: ' + pollDays_(s).join(', ')) +
    '\n\nให้โหวตจบเมื่อไหร่? พิมพ์แบบ 2 Jan 20:00 (เว้นว่าง = กดจบเองจากเมนู)', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const t = String(a.getResponseText() || '').trim(), end = pollEnd_(t);
  if (t && !end) { ui.alert('🗳️ โหวตผลไม้', 'อ่านเวลา "' + t + '" ไม่ออก ยังไม่ได้เปิดโหวต ลองใหม่แบบ 2 Jan 20:00', ui.ButtonSet.OK); return; }
  if (end && pollNow_() >= end.key) { ui.alert('🗳️ โหวตผลไม้', 'เวลา "' + t + '" ผ่านไปแล้ว ยังไม่ได้เปิดโหวต', ui.ButtonSet.OK); return; }
  const lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) { ui.alert('🗳️ โหวตผลไม้', POLL_BUSY + ' ยังไม่ได้เปิดโหวต ลองใหม่อีกครั้งนะ', ui.ButtonSet.OK); return; }
  try { pollStart_(end ? end.text : ''); } finally { unlock_(lock); }
  SpreadsheetApp.getActive().toast('ลูกค้าเห็นการ์ดโหวตที่หน้าแรกของแอปแล้ว' + (end ? ' · จบเอง ' + end.text : ''), '✅ เปิดโหวตแล้ว', 8);
}
function pollClose() {
  const ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive(), s = settings_(); if (!ss.getSheetByName(POLL_SH) || !pollMode_(s)) { ui.alert('🗳️ โหวตผลไม้', 'ยังไม่ได้เปิดโหวต', ui.ButtonSet.OK); return; }
  pollCount_(pollRows_(PropertiesService.getScriptProperties().getProperty('POLL_ID'))); const w = pollWinners_();
  if (!w.win.length) { ui.alert('🗳️ โหวตผลไม้', 'ยังไม่มีใครโหวตเลย' + (pollMode_(s) === 'open' ? ' โหวตยังเปิดอยู่ (ถ้าจะเลิก เลือก poll = off ในแท็บ Settings)' : ''), ui.ButtonSet.OK); return; }
  if (ui.alert('🏆 จบโหวตเลยไหม', pollRank_(w) + '\n\nกดตกลง = ใส่ ' + w.win.length + ' อันดับแรกในแท็บ Fruits แล้วเปิดขายเลย' + (isOn_(s.order_open) ? '\n⚠️ ตอนนี้ร้านเปิดรับอยู่ ผลไม้ที่ลูกค้ากำลังเลือกจะเปลี่ยนทันที' : ''), ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;
  let r; try { r = pollFinish_(true); } catch (e) { ui.alert('⚠️ ยังไม่เสร็จ', String(e.message || e) + '\nลองกดอีกครั้งในอีกสักครู่นะ', ui.ButtonSet.OK); return; } pollTimer_(false); ss.setActiveSheet(ss.getSheetByName(SH.FRUIT)); ui.alert('🏆 โหวตจบแล้ว', pollText_(r), ui.ButtonSet.OK);
}
function pollHide() {
  const ui = SpreadsheetApp.getUi(), p = pollCfg_(settings_());
  if (p && p.open && ui.alert('🙈 ยกเลิกโหวตเลยไหม', 'ตอนนี้กำลังโหวตอยู่ (' + p.voters + ' คน) ยกเลิก = ไม่ใช้ผลโหวต ผลไม้เหมือนเดิม\nถ้าจะใช้ผลโหวต ให้กดยกเลิก แล้วเลือกเมนู 🏆 จบโหวตตอนนี้เลย', ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;
  setSetting_('poll', 'off'); SpreadsheetApp.flush(); pollEdited_();
}


/* ---------------- 🐾 คืนแต้มให้เอง (แท็บ "คืนแต้ม") ----------------
 * แอปถามร้านว่ามีแต้มรอเครื่องนี้ไหม → ตรงกับ "เครื่องที่เคยใช้สั่ง" (#4 ตัวท้าย) หรือ "ชื่อ" ที่ใช้สั่ง = แต้มเข้าแอปเลย แล้วติ๊ก "ส่งแล้ว" ให้ · 1 แถวได้ 1 เครื่อง
 * ใครเปลี่ยนชื่อไปแล้ว: แก้ช่อง "ชื่อ" ให้ตรงกับชื่อที่ใช้ตอนนี้ หรือส่งข้อความในช่อง E ให้เหมือนเดิม */
const BACK_SH = 'คืนแต้ม', sameName_ = v => String(v || '').normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const backRows_ = () => { const sh = SpreadsheetApp.getActive().getSheetByName(BACK_SH), n = sh ? sh.getLastRow() - 1 : 0; return n > 0 ? sh.getRange(2, 1, n, Math.min(8, sh.getMaxColumns())).getValues().map((r, i) => ({ sh, row: i + 2, name: sameName_(r[0]), cups: Number(r[2]) || 0, sent: isOn_(r[3]), code: (String(r[4]).match(/[?&]stamp=([A-Za-z0-9_-]{24,})/) || [])[1], got: String(r[6] || ''), was: String(r[7] || '').match(/#[A-Za-z0-9]{4}/g) || [] })).filter(r => r.cups > 0 && r.code) : []; };
function backOpen_() { try { const c = CacheService.getScriptCache(), had = c.get('BACK_OPEN'); if (had !== null) return Number(had); const n = backRows_().some(r => !r.sent) ? 1 : 0; c.put('BACK_OPEN', String(n), 600); return n; } catch (e) { console.error('back: ' + e); return 0; } }
function stampBack_(b) {
  const dev = String(b.device || ''), name = sameName_(b.name), tag = '#' + dev.slice(-4); if (!/^[A-Za-z0-9-]{8,64}$/.test(dev)) return {};
  const lock = LockService.getScriptLock(); lock.waitLock(8000);
  try {
    const rows = backRows_(), mine = rows.find(r => r.sent && r.got.indexOf(tag) === 0); if (mine) return { stamp: mine.code };      // the answer got lost on the way: the same phone may ask again
    const r = rows.find(x => !x.sent && x.was.indexOf(tag) >= 0) || (name ? rows.find(x => !x.sent && x.name === name) : null); if (!r) return {};
    const w = r.sh.getMaxColumns(); if (w < 7) r.sh.insertColumnsAfter(w, 7 - w); r.sh.getRange(r.row, 4).setValue(true); r.sh.getRange(r.row, 6, 1, 2).setValues([[new Date(), tag + (r.was.indexOf(tag) >= 0 ? ' (เครื่องเดิม)' : ' (ชื่อตรง)')]]); SpreadsheetApp.flush(); CacheService.getScriptCache().remove('BACK_OPEN'); return { stamp: r.code };
  } finally { unlock_(lock); }
}

/* ---------------- 🔔 แจ้งเตือนลูกค้าว่าร้านเปิด (push) ----------------
 * ลูกค้ากด "เตือนฉัน" ในแอป → 1 เครื่อง 1 แถวในแท็บ "แจ้งเตือน" · ร้านกดส่งเองจากเมนู 🥣 Greek Shop → 📣 แจ้งเตือนลูกค้า
 * ส่งตรงถึง Google / Apple / Mozilla ตามมาตรฐาน Web Push (เข้ารหัสทั้งหมดในไฟล์นี้) ไม่ต้องสมัครบริการอื่น ไม่มีค่าใช้จ่าย
 * iPhone รับได้เฉพาะแอปที่เพิ่มลงหน้าจอโฮมแล้ว (iOS 16.4 ขึ้นไป) */
const BELL_SH = 'แจ้งเตือน', BELL_HEAD = ['เปิดเมื่อ', 'ชื่อ', 'เครื่อง', 'ระบบ', 'ทดสอบ', 'ส่งล่าสุด', 'ที่อยู่ส่ง (ห้ามแก้)', 'กุญแจ (ห้ามแก้)'], BELL_MAX = 2000;
const BELL_HOSTS = /^https:\/\/(fcm\.googleapis\.com|[a-z0-9-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)\/[\x21-\x7e]{10,900}$/;
const SITE_URL = 'https://bright08913-cmyk.github.io/Greek-Yogurt-N-Bright/';
// bytes: 0–255 in here, −128…127 for Google's services
const u8_ = a => Array.from(a, x => x & 255), s8_ = a => Array.from(a, x => x > 127 ? x - 256 : x);
const b64u_ = a => Utilities.base64EncodeWebSafe(s8_(a)).replace(/=+$/, ''), unb64u_ = s => { s = String(s).replace(/=+$/, ''); return u8_(Utilities.base64DecodeWebSafe(s + '==='.slice(0, (4 - s.length % 4) % 4))); };
const utf8_ = s => u8_(Utilities.newBlob(String(s)).getBytes()), sha_ = a => u8_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s8_(a))), hmac_ = (key, a) => u8_(Utilities.computeHmacSha256Signature(s8_(a), s8_(key)));
const rand_ = () => sha_(utf8_([1, 2, 3, 4].map(() => Utilities.getUuid()).join()));      // 32 bytes
const hexOf_ = a => a.map(x => ('0' + x.toString(16)).slice(-2)).join('');
// the curve P-256, for the shop's signature and for the secret shared with each phone
function p256_() {
  const B = BigInt, h = x => B('0x' + x), O = B(0), I = B(1), p = h('ffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), n = h('ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'), b = h('5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b');
  const G = [h('6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), h('4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')], m = (x, q) => { const r = x % q; return r < O ? r + q : r; };
  const inv = (x, q) => { let a = m(x, q), c = q, u = I, v = O; while (a > I) { const k = c / a; [a, c] = [c - k * a, a]; [u, v] = [v - k * u, u]; } return m(u, q); };
  const dbl = P => { const [X, Y, Z] = P; if (Z === O) return P; const d = m(Z * Z, p), g = m(Y * Y, p), e = m(X * g, p), a = m(B(3) * (X - d) * (X + d), p), X3 = m(a * a - B(8) * e, p); return [X3, m(a * (B(4) * e - X3) - B(8) * g * g, p), m((Y + Z) * (Y + Z) - g - d, p)]; };
  const add = (P, Q) => { if (P[2] === O) return Q; if (Q[2] === O) return P; const z1 = m(P[2] * P[2], p), z2 = m(Q[2] * Q[2], p), u1 = m(P[0] * z2, p), s1 = m(P[1] * z2 * Q[2], p), H = m(Q[0] * z1 - u1, p), R = m(Q[1] * z1 * P[2] - s1, p);
    if (H === O) return R === O ? dbl(P) : [I, I, O]; const H2 = m(H * H, p), H3 = m(H * H2, p), v = m(u1 * H2, p), X = m(R * R - H3 - B(2) * v, p); return [X, m(R * (v - X) - s1 * H3, p), m(H * P[2] * Q[2], p)]; };
  const mul = (k, Q) => { let R = [I, I, O]; const P = [Q[0], Q[1], I]; for (const bit of k.toString(2)) { R = dbl(R); if (bit === '1') R = add(R, P); } const z = inv(R[2], p), zz = m(z * z, p); return [m(R[0] * zz, p), m(R[1] * zz * z, p)]; };
  const num = a => h(hexOf_(a)), bytes = x => { const s = x.toString(16).padStart(64, '0'), o = []; for (let i = 0; i < 64; i += 2) o.push(parseInt(s.slice(i, i + 2), 16)); return o; };
  const secret = () => { let k; do k = num(rand_()); while (k === O || k >= n); return k; }, pub = d => { const Q = mul(d, G); return [4].concat(bytes(Q[0]), bytes(Q[1])); };
  const point = a => { if (a.length !== 65 || a[0] !== 4) throw new Error('bad key'); const x = num(a.slice(1, 33)), y = num(a.slice(33)); if (x >= p || y >= p || m(y * y - x * x * x + B(3) * x - b, p) !== O) throw new Error('bad key'); return [x, y]; };
  const sign = (d, msg) => { const z = num(sha_(msg)); for (;;) { const k = secret(), r = m(mul(k, G)[0], n), s = m(inv(k, n) * (z + r * d), n); if (r !== O && s !== O) return bytes(r).concat(bytes(s)); } };
  return { num, bytes, secret, pub, sign, shared: (d, a) => bytes(mul(d, point(a))[0]), check: a => { point(a); return true; } };
}
// AES-128-GCM → the sealed bytes with their 16-byte tag
function aesGcm_(key, iv, data) {
  const S = [1], X = x => (x << 1) ^ (x & 128 ? 283 : 0); { const L = [], A = []; let x = 1; for (let i = 0; i < 255; i++) { A[i] = x; L[x] = i; x ^= X(x); } for (let i = 0; i < 256; i++) { const q = i ? A[(255 - L[i]) % 255] : 0; let r = q; for (let j = 1; j < 5; j++) r ^= (q << j | q >> 8 - j) & 255; S[i] = r ^ 99; } }
  const W = []; for (let i = 0; i < 4; i++) W.push(key.slice(i * 4, i * 4 + 4)); for (let i = 4, c = 1; i < 44; i++) { let t = W[i - 1].slice(); if (i % 4 === 0) { t = [S[t[1]] ^ c, S[t[2]], S[t[3]], S[t[0]]]; c = X(c); } W.push(t.map((v, j) => v ^ W[i - 4][j])); }
  const K = []; for (let i = 0; i < 11; i++) K.push([].concat(W[i * 4], W[i * 4 + 1], W[i * 4 + 2], W[i * 4 + 3]));
  const block = a => { let s = a.map((v, i) => v ^ K[0][i]); for (let r = 1; r < 11; r++) { s = s.map((v, i) => S[s[(i + 4 * (i % 4)) % 16]]); if (r < 10) { const o = []; for (let c = 0; c < 16; c += 4) { const q = s.slice(c, c + 4), t = q[0] ^ q[1] ^ q[2] ^ q[3]; for (let i = 0; i < 4; i++) o.push(q[i] ^ t ^ X(q[i] ^ q[(i + 1) % 4])); } s = o; } s = s.map((v, i) => v ^ K[r][i]); } return s; };
  const B = BigInt, n = a => B('0x' + hexOf_(a)), H = n(block(new Array(16).fill(0))), R = B('0xe1000000000000000000000000000000'), times = y => { let z = B(0), v = H; for (const bit of y.toString(2).padStart(128, '0')) { if (bit === '1') z ^= v; v = v & B(1) ? (v >> B(1)) ^ R : v >> B(1); } return z; };
  const ctr = i => iv.concat([i >> 24 & 255, i >> 16 & 255, i >> 8 & 255, i & 255]), out = []; for (let i = 0; i < data.length; i += 16) { const k = block(ctr(2 + i / 16)); data.slice(i, i + 16).forEach((v, j) => out.push(v ^ k[j])); }
  let y = B(0); for (let i = 0; i < out.length; i += 16) { const c = out.slice(i, i + 16); while (c.length < 16) c.push(0); y = times(y ^ n(c)); } y = times(y ^ B(out.length * 8)) ^ n(block(ctr(1)));
  const s = y.toString(16).padStart(32, '0'); for (let i = 0; i < 32; i += 2) out.push(parseInt(s.slice(i, i + 2), 16)); return out;
}
// one message for one phone (RFC 8291); "me" is a fresh pair of keys, the same for the whole round of sending
function bellSeal_(E, me, phone, auth, text, salt) {
  salt = salt || rand_().slice(0, 16); const ikm = hmac_(hmac_(auth, E.shared(me.d, phone)), utf8_('WebPush: info').concat([0], phone, me.pub, [1])), prk = hmac_(salt, ikm), part = (name, k) => hmac_(prk, utf8_('Content-Encoding: ' + name).concat([0, 1])).slice(0, k);
  return salt.concat([0, 0, 16, 0, 65], me.pub, aesGcm_(part('aes128gcm', 16), part('nonce', 12), utf8_(text).concat([2])));
}
// the shop's own pair of keys: made once, by itself; only the public half ever leaves
function bellKey_() {
  const props = PropertiesService.getScriptProperties(), had = props.getProperty('BELL_KEY'); if (had) return JSON.parse(had);
  const lock = LockService.getScriptLock(); lock.waitLock(8000);
  try { const again = props.getProperty('BELL_KEY'); if (again) return JSON.parse(again); const E = p256_(), d = E.secret(), k = { d: hexOf_(E.bytes(d)), pub: b64u_(E.pub(d)) }; props.setProperty('BELL_KEY', JSON.stringify(k)); return k; } finally { unlock_(lock); }
}
function bellPub_() { try { const c = CacheService.getScriptCache(), had = c.get('BELL_PUB'); if (had) return had; const k = bellKey_().pub; c.put('BELL_PUB', k, 21600); return k; } catch (e) { console.error('bell: ' + e); return ''; } }
function bellSheet_(make) {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName(BELL_SH); if (sh || !make) return sh;
  sh = ss.insertSheet(BELL_SH); sh.getRange(1, 1, 1, BELL_HEAD.length).setValues([BELL_HEAD]).setFontWeight('bold'); sh.setFrozenRows(1); return sh;
}
const bellRows_ = sh => { const n = sh ? sh.getLastRow() - 1 : 0; return n > 0 ? sh.getRange(2, 1, n, BELL_HEAD.length).getValues().map((r, i) => ({ row: i + 2, name: String(r[1]), dev: String(r[2]), test: r[4] === true, url: String(r[6]), keys: String(r[7]) })).filter(r => r.url) : []; };
// from the app: "remind me" (on) / "stop" (off)
function bellSet_(b) {
  const dev = String(b.device || ''), sub = b.sub || {}, url = String(sub.endpoint || ''), k = sub.keys || {}; if (!/^[A-Za-z0-9-]{8,64}$/.test(dev) || !url) throw new Error('เปิดแจ้งเตือนไม่ได้ ลองใหม่อีกครั้งนะ');
  if (b.on) { let ok = false; try { ok = BELL_HOSTS.test(url) && p256_().check(unb64u_(k.p256dh)) && unb64u_(k.auth).length === 16; } catch (e) {} if (!ok) throw new Error('มือถือเครื่องนี้ยังรับแจ้งเตือนไม่ได้'); }
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const sh = bellSheet_(!!b.on); if (!sh) return { on: false }; const rows = bellRows_(sh), mine = rows.filter(r => b.on ? r.dev === dev || r.url === url : r.url === url), name = safeText_(String(b.name || '').replace(/[\u0000-\u001F<>]/g, '').trim().slice(0, 30));
    if (b.on) { if (!mine.length && rows.length >= BELL_MAX) throw new Error('ตอนนี้รับแจ้งเตือนเพิ่มไม่ได้ ทักร้านได้เลยนะ');
      const at = mine.length ? mine[0].row : sh.getLastRow() + 1, sys = (['iOS', 'Android'].indexOf(b.p) >= 0 ? b.p : 'อื่นๆ') + (b.a ? ' · แอป' : ''), keys = k.p256dh + ' ' + k.auth;
      sh.getRange(at, 1, 1, 4).setValues([[new Date(), name || (mine.length ? mine[0].name : ''), dev, sys]]); sh.getRange(at, 7, 1, 2).setValues([[url, keys]]); if (!mine.length) sh.getRange(at, 5).insertCheckboxes(); mine.slice(1).reverse().forEach(r => sh.deleteRow(r.row)); }
    else mine.reverse().forEach(r => sh.deleteRow(r.row));
    SpreadsheetApp.flush(); return { on: !!b.on };
  } finally { unlock_(lock); }
}
// send to these phones → { ok, gone, bad }; phones that said stop (or lost the app) are taken off the list
function bellSend_(rows, msg) {
  const key = bellKey_(), E = p256_(), d = E.num(u8_(key.d.match(/../g).map(x => parseInt(x, 16)))), e = E.secret(), me = { d: e, pub: E.pub(e) }, text = JSON.stringify(msg), pass = {}, out = { ok: [], gone: [], bad: [], why: '' };
  const ticket = url => { const aud = url.split('/').slice(0, 3).join('/'); if (!pass[aud]) { const j = [{ typ: 'JWT', alg: 'ES256' }, { aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE_URL }].map(x => b64u_(utf8_(JSON.stringify(x)))).join('.'); pass[aud] = 'vapid t=' + j + '.' + b64u_(E.sign(d, utf8_(j))) + ', k=' + key.pub; } return pass[aud]; };
  const jobs = []; rows.forEach(r => { try { if (!BELL_HOSTS.test(r.url)) throw new Error('bad address'); const [p, a] = r.keys.split(' '); jobs.push([r, { url: r.url, method: 'post', muteHttpExceptions: true, contentType: 'application/octet-stream', payload: s8_(bellSeal_(E, me, unb64u_(p), unb64u_(a), text)), headers: { Authorization: ticket(r.url), 'Content-Encoding': 'aes128gcm', TTL: '43200', Urgency: 'high', Topic: 'shop-open' } }]); } catch (err) { out.bad.push(r); out.why = out.why || String(err.message || err).replace(/https:\S+/g, u => u.split("/")[2]); } });
  for (let i = 0; i < jobs.length; i += 50) { const part = jobs.slice(i, i + 50), one = (j, res) => { const c = res.getResponseCode(); if (c >= 200 && c < 300) out.ok.push(j[0]); else if (c === 404 || c === 410) out.gone.push(j[0]); else { out.bad.push(j[0]); out.why = out.why || c + ' ' + String(res.getContentText()).slice(0, 120); } };
    let all = null; try { all = UrlFetchApp.fetchAll(part.map(j => j[1])); } catch (err) { console.error('bell: ' + err); }
    if (all) all.forEach((res, k) => one(part[k], res)); else part.forEach(j => { try { one(j, UrlFetchApp.fetch(j[1].url, j[1])); } catch (err) { out.bad.push(j[0]); out.why = out.why || String(err.message || err).replace(/https:\S+/g, u => u.split("/")[2]); } }); }      // one bad address makes the whole round fail: then one by one
  if (out.ok.length || out.gone.length) { const lock = LockService.getScriptLock(); lock.waitLock(15000); try { const sh = bellSheet_(), now = new Date(), ok = {}, gone = {}; out.ok.forEach(r => { ok[r.url] = 1; }); out.gone.forEach(r => { gone[r.url] = 1; }); bellRows_(sh).reverse().forEach(r => { if (gone[r.url]) sh.deleteRow(r.row); else if (ok[r.url]) sh.getRange(r.row, 6).setValue(now); }); SpreadsheetApp.flush(); } finally { unlock_(lock); } }
  return out;
}
// what it says: which days, which fruits
function bellText_(cfg) {
  const cut = cfg.sameDayCutoff ? cutoffMin_(cfg.sameDayCutoff) : null, D = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'], days = cfg.rounds.filter(r => !isPastDay_(r, cut)), nice = r => { const d = dayDate_(r); return d ? D[d.getDay()] + ' ' + r : r; }, fruits = cfg.fruits.filter(f => f.available).map(f => f.name);
  return [days.length ? 'รับ ' + (days.length > 2 ? nice(days[0]) + ' – ' + nice(days[days.length - 1]) : days.map(nice).join(', ')) : '', fruits.slice(0, 5).join(' ')].filter(Boolean).join(' · ') + (days.length || fruits.length ? ' ' : '') + 'กดสั่งได้เลย';
}
function bellOpen() { bellAsk_(false); }
function bellTry() { bellAsk_(true); }
function bellAsk_(test) {
  const ui = SpreadsheetApp.getUi(), T = '📣 แจ้งเตือนลูกค้า', props = PropertiesService.getScriptProperties(), cfg = getConfig(), all = bellRows_(bellSheet_()), rows = test ? all.filter(r => r.test) : all;
  if (!all.length) return ui.alert(T, 'ยังไม่มีใครเปิดแจ้งเตือนในแอปเลย', ui.ButtonSet.OK);
  if (test && !rows.length) return ui.alert(T, 'ไปที่แท็บ "' + BELL_SH + '" ติ๊กช่อง "ทดสอบ" ที่แถวเครื่องของร้านก่อน แล้วกดเมนูนี้อีกครั้ง', ui.ButtonSet.OK);
  if (!test && !cfg.open) return ui.alert(T, 'ตอนนี้ร้านยังปิดรับอยู่ เปิดร้านก่อน (ติ๊ก order_open ในแท็บ Settings และเช็ควันรับในแท็บ Rounds) แล้วค่อยส่งนะ', ui.ButtonSet.OK);
  const last = Number(props.getProperty('BELL_LAST')) || 0, soon = !test && Date.now() - last < 12 * 36e5 ? '⚠️ เพิ่งส่งไปเมื่อ ' + Utilities.formatDate(new Date(last), 'Asia/Bangkok', 'HH:mm') + ' น. ถ้าส่งอีก ลูกค้าจะได้รับซ้ำ\n\n' : '', def = bellText_(cfg);
  const r = ui.prompt(T, soon + 'จะส่งถึง ' + rows.length + ' เครื่อง' + (test ? ' (เฉพาะที่ติ๊กทดสอบ)' : '') + '\n\n' + cfg.shopName + ' เปิดแล้ว!\n' + def + '\n\nกด OK เพื่อส่งแบบนี้ หรือพิมพ์บรรทัดที่สองใหม่ในช่องข้างล่าง', ui.ButtonSet.OK_CANCEL); if (r.getSelectedButton() !== ui.Button.OK) return;
  const body = String(r.getResponseText() || '').trim().slice(0, 160) || def, out = bellSend_(rows, { title: cfg.shopName + ' เปิดแล้ว!', body }); if (!test && out.ok.length) props.setProperty('BELL_LAST', String(Date.now()));
  ui.alert(T, 'ส่งแล้ว ' + out.ok.length + ' เครื่อง' + (out.gone.length ? '\nเลิกรับหรือลบแอปไปแล้ว ' + out.gone.length + ' เครื่อง (เอาออกจากรายชื่อให้แล้ว)' : '') + (out.bad.length ? '\nส่งไม่สำเร็จ ' + out.bad.length + ' เครื่อง (' + out.why + ')' : ''), ui.ButtonSet.OK);
}
/* ย้ายออเดอร์ + แต้มไปอีกที่ในมือถือ: แอปบนหน้าจอโฮมของ iPhone, Safari และ LINE เก็บข้อมูลแยกกันหมด
 * เครื่องเดิมฝากไว้ที่ร้านแล้วได้รหัส 8 ตัว (ใช้ได้ครั้งเดียว ใน 6 ชม.) ไม่ลงชีต */
function moveOut_(b) {
  const t = JSON.stringify(b.data || null), cache = CacheService.getScriptCache(), n = Number(cache.get('MV_N')) || 0; if (!b.data || typeof b.data !== 'object' || Utilities.newBlob(t).getBytes().length > 95000) throw new Error('ย้ายข้อมูลไม่ได้ ทักร้านได้เลยนะ'); if (n >= 120) throw new Error('ตอนนี้มีคนย้ายเยอะ ลองใหม่อีกสักพักนะ');
  cache.put('MV_N', String(n + 1), 1800); const A = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', code = rand_().slice(0, 8).map(x => A[x & 31]).join(''); cache.put('MV_' + code, t, 21600); return { code };
}
function moveIn_(b) {
  const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), cache = CacheService.getScriptCache(), v = code.length === 8 ? cache.get('MV_' + code) : null; if (!v) throw new Error('รหัสนี้ใช้ไม่ได้แล้ว เปิดแอปที่เดิมแล้วขอรหัสใหม่นะ'); cache.remove('MV_' + code); return { data: JSON.parse(v) };
}

/* ---------------- Live Log: one row per visit in the "Live Log" tab ----------------
 * a visit = the app open with no gap longer than 3 minutes · when it ends, the row says what the person did last
 * (ordered / left with a cart / looked at a menu …) and the path they took, with times */
const LOG_SH = 'Live Log';
const LOG_HEAD = ['เข้าแอป', 'เห็นล่าสุด', 'อยู่ (นาที)', 'ชื่อ', 'เครื่อง', 'สุดท้ายทำอะไร', 'ตะกร้า', 'ไปหน้าไหนบ้าง', 'OrderID'];
const LOG_GAP = 3 * 60 * 1000;
const liveIndex_ = (cache, dev) => { const idx = JSON.parse(cache.get('LS_IDX') || '[]'); if (idx.indexOf(dev) < 0) { idx.push(dev); cache.put('LS_IDX', JSON.stringify(idx.slice(-300)), 21600); } };
function liveSession_(dev, rec) {
  const cache = CacheService.getScriptCache(), key = 'LS_' + dev, now = rec.at;
  let ss = JSON.parse(cache.get(key) || 'null');
  if (ss && now - ss.last > LOG_GAP) { liveWrite_([ss]); ss = null; }          // came back after a break: the old visit is done
  if (!ss) {
    ss = { dev, id: rec.id, n: '', p: rec.p, start: now, last: now, steps: [], s: '', d: '', c: 0, t: 0, orders: [] }; liveLater_();
  }
  // straight from the cart to an order's page = it was just ordered (also when the note from submitOrder got lost)
  if ((rec.s === 'pay' || rec.s === 'done') && ss.s === 'cart' && /^G\d+$/.test(rec.d) && ss.orders.indexOf(rec.d) < 0) { ss.orders = ss.orders.concat(rec.d).slice(-10); ss.ot = (ss.ot || 0) + rec.t; }
  if (rec.s !== ss.s || rec.d !== ss.d) { ss.steps.push([now, rec.s, rec.d]); ss.steps = ss.steps.slice(-25); liveIndex_(cache, dev); }      // on every page again: two phones arriving in the same moment can push each other off the list
  const onOrderScreen = rec.s === 'done' || rec.s === 'pay';            // those screens report the order's cups, not a cart
  ss.last = now; ss.s = rec.s; ss.d = rec.d; ss.c = onOrderScreen ? 0 : rec.c; ss.t = onOrderScreen ? 0 : rec.t; if (rec.n) ss.n = rec.n; if (rec.p) ss.p = rec.p; if (rec.a) ss.a = 1;
  cache.put(key, JSON.stringify(ss), 21600);
}
// called from submitOrder: the order is the most important thing a visit can end with
function liveOrder_(device, orderId, total, name) {
  const dev = String(device || ''); if (!/^[A-Za-z0-9-]{8,64}$/.test(dev)) return;
  const cache = CacheService.getScriptCache(), key = 'LS_' + dev, now = Date.now();
  let ss = JSON.parse(cache.get(key) || 'null');
  if (!ss) { ss = { dev, id: dev.slice(-12), n: '', p: '', start: now, last: now, steps: [], s: 'done', d: orderId, c: 0, t: 0, orders: [] }; }
  liveIndex_(cache, dev); if (ss.orders.indexOf(orderId) < 0) ss.orders = ss.orders.concat(orderId).slice(-10);
  ss.ot = (ss.ot || 0) + (Number(total) || 0); ss.last = now; if (name) ss.n = String(name).replace(/^'/, '').slice(0, 30);
  cache.put(key, JSON.stringify(ss), 21600);
}
// visits live in a memory that forgets after 6 hours: one timer, half an hour after somebody came, writes down who has left (again and again until all have)
function liveLater_() { const c = CacheService.getScriptCache(); if (c.get('LS_TIMER')) return; c.put('LS_TIMER', '1', 2400); try { if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'liveSweepSoon')) ScriptApp.newTrigger('liveSweepSoon').timeBased().after(30 * 60 * 1000).create(); } catch (e) { console.error('liveLater_: ' + e); } }
function liveSweepSoon() {
  try { ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'liveSweepSoon').forEach(t => ScriptApp.deleteTrigger(t)); } catch (e) {}
  const c = CacheService.getScriptCache(); c.remove('LS_TIMER'); liveSweep_(true); if (JSON.parse(c.get('LS_IDX') || '[]').length) liveLater_();
}
// close visits that went quiet (throttled to once a minute unless forced)
function liveSweep_(force) {
  const cache = CacheService.getScriptCache();
  if (!force && cache.get('LS_SWEEP')) return; cache.put('LS_SWEEP', '1', 60);
  const lock = LockService.getScriptLock(); if (!lock.tryLock(3000)) return;
  try {
    const idx = JSON.parse(cache.get('LS_IDX') || '[]'); if (!idx.length) return;
    const got = cache.getAll(idx.map(d => 'LS_' + d)), now = Date.now(), done = [], keep = [];
    idx.forEach(d => { const v = got['LS_' + d]; if (!v) return; const ss = JSON.parse(v);
      if (now - ss.last > LOG_GAP) { done.push(ss); cache.remove('LS_' + d); } else keep.push(d); });
    cache.put('LS_IDX', JSON.stringify(keep), 21600);
    if (done.length) liveWrite_(done);
  } finally { unlock_(lock); }
}
const LOG_STEP = { home: 'เมนู', item: '', cart: 'ตะกร้า', pay: 'หน้าจ่ายเงิน', done: 'หน้าสั่งเสร็จ', history: 'ออเดอร์ของฉัน', poll: 'โหวตผลไม้' };
function liveFinal_(ss) {
  if (ss.orders.length) return '✅ สั่งแล้ว ' + ss.orders.join(', ') + (ss.ot ? ' · ' + baht_(ss.ot) : '') + (ss.s === 'pay' ? ' · ยังไม่แนบสลิป' : '');
  if (ss.c > 0 && ss.s === 'cart') return '🛒 ออกจากหน้าตะกร้า ยังไม่กดสั่ง';
  if (ss.c > 0) return '🛒 มีของในตะกร้า แต่ไม่ได้สั่ง';
  if (ss.s === 'item') return '🍓 ดู ' + (ss.d || 'เมนู') + ' แล้วออก';
  if (ss.s === 'history') return '📜 ดูออเดอร์ของฉันแล้วออก';
  if (ss.s === 'poll') return '🗳️ เข้าหน้าโหวตผลไม้แล้วออก';
  if (ss.s === 'done') return '📄 เปิดดูหน้าสั่งเสร็จ ' + (ss.d || '') + ' (ออเดอร์เดิม)';       // app reopened on an older order's screen
  if (ss.s === 'pay') return '💳 เปิดหน้าจ่ายเงิน ' + (ss.d || '') + ' (ออเดอร์เดิม)';
  return '👀 ดูหน้าเมนูแล้วออก';
}
// what a person still in the app is doing right now
function liveNow_(ss) {
  if (ss.orders.length) return '✅ สั่งแล้ว ' + ss.orders.join(', ') + (ss.s === 'pay' ? ' · รอแนบสลิป' : '');
  if (ss.s === 'cart') return '🛒 อยู่ในตะกร้า' + (ss.c ? ' ' + ss.c + ' ถ้วย · ' + baht_(ss.t) : '');
  if (ss.s === 'item') return '🍓 กำลังดู ' + (ss.d || 'เมนู') + (ss.c ? ' · ตะกร้า ' + ss.c + ' ถ้วย' : '');
  if (ss.s === 'history') return '📜 ดูออเดอร์ของฉัน';
  if (ss.s === 'poll') return '🗳️ กำลังโหวตผลไม้';
  if (ss.s === 'done') return '📄 ดูหน้าสั่งเสร็จ ' + (ss.d || '') + ' (ออเดอร์เดิม)';
  if (ss.s === 'pay') return '💳 อยู่หน้าจ่ายเงิน ' + (ss.d || '') + ' (ออเดอร์เดิม)';
  return '👀 กำลังดูหน้าเมนู' + (ss.c ? ' · ตะกร้า ' + ss.c + ' ถ้วย' : '');
}
const liveCart_ = ss => ss.c > 0 && !ss.orders.length ? ss.c + ' ถ้วย · ' + baht_(ss.t) : '';
function livePath_(ss) { const path = []; ss.steps.forEach(st => { const label = st[1] === 'item' ? (st[2] || 'เลือกเมนู') : LOG_STEP[st[1]] + (st[2] ? ' ' + st[2] : ''); if (!path.length || path[path.length - 1][1] !== label) path.push([st[0], label]); }); return path.map(x => Utilities.formatDate(new Date(x[0]), 'Asia/Bangkok', 'HH:mm') + ' ' + x[1]).join(' → '); }
function liveWrite_(list) {
  const ss0 = SpreadsheetApp.getActive();
  let sh = ss0.getSheetByName(LOG_SH);
  if (!sh) {
    sh = ss0.insertSheet(LOG_SH);
    sh.getRange(1, 1, 1, LOG_HEAD.length).setValues([LOG_HEAD]).setFontWeight('bold').setBackground('#3B2A40').setFontColor('#FFFFFF');
    sh.setFrozenRows(1); [110, 110, 70, 120, 110, 260, 110, 420, 90].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  }
  const rows = list.sort((a, b) => a.start - b.start).map(ss => {
    return [new Date(ss.start), new Date(ss.last), Math.max(1, Math.round((ss.last - ss.start) / 60000)), safeText_(ss.n || '(ไม่ได้ใส่ชื่อ)'),
      '#' + String(ss.id).slice(-4) + (ss.p ? ' · ' + ss.p : '') + (ss.a ? ' · แอป' : ''), liveFinal_(ss), liveCart_(ss), safeText_(livePath_(ss)), safeText_(ss.orders.join(', '))];
  });
  const r0 = sh.getLastRow() + 1;
  sh.getRange(r0, 1, rows.length, LOG_HEAD.length).setValues(rows);
  sh.getRange(r0, 1, rows.length, 2).setNumberFormat('dd/MM HH:mm');
}
// Live page "LOG" tab: the latest visits, newest first (+ visits still going on)
function liveLog_(b) {
  livePinCheck_(b);
  liveSweep_(true);
  const sh = SpreadsheetApp.getActive().getSheetByName(LOG_SH), out = [];
  if (sh && sh.getLastRow() > 1) {
    const all = sh.getLastRow() - 1, n = Math.min(600, all), day = v => Utilities.formatDate(new Date(v), 'Asia/Bangkok', 'yyyyMMdd'); let vals = sh.getRange(sh.getLastRow() - n + 1, 1, n, LOG_HEAD.length).getValues().filter(r => r[0] instanceof Date);
    if (all > n && vals.length) { const half = day(vals[0][0]); vals = vals.filter(r => day(r[0]) !== half); }      // only whole days: half a day would look like a quiet one
    vals.reverse().forEach(r => out.push({ start: +new Date(r[0]), last: +new Date(r[1]), mins: r[2], name: String(r[3]), dev: String(r[4]),
      final: String(r[5]), cart: String(r[6]), path: String(r[7]), orders: String(r[8]) }));
  }
  const cache = CacheService.getScriptCache(), idx = JSON.parse(cache.get('LS_IDX') || '[]');
  const got = idx.length ? cache.getAll(idx.map(d => 'LS_' + d)) : {}, open = [];
  idx.forEach(d => { const v = got['LS_' + d]; if (!v) return; const ss = JSON.parse(v);
    open.push({ start: ss.start, last: ss.last, name: ss.n || '(ไม่ได้ใส่ชื่อ)', dev: '#' + String(ss.id).slice(-4) + (ss.p ? ' · ' + ss.p : '') + (ss.a ? ' · แอป' : ''), final: liveNow_(ss), live: true, mins: Math.max(1, Math.round((ss.last - ss.start) / 60000)), cart: liveCart_(ss), path: livePath_(ss), orders: ss.orders.join(', ') }); });
  return { now: Date.now(), open, list: out };
}
