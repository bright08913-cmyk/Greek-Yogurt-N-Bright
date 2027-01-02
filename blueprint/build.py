"""Blueprint sheet of the whole app (A1 landscape).  capture.js → img/ ; this file → poster.html ; render.js → PNG + PDF"""
import json, pathlib
here = pathlib.Path(__file__).parent; M = json.loads((here / 'img/marks.json').read_text())
T = lambda s: f'<span class="tb">{s}</span>'          # a tab / setting in the sheet
F = lambda s: f'<code>{s}</code>'
num = lambda n: f'<b class="n">{n}</b>'

# ---------------------------------------------------------------- 1 · screens
SC = [
 ('s01','หน้าโหลด','Gate.start()',[f'ชื่อร้านจาก {T("Settings")} shop_name','แถบเต็มเมื่อข้อมูลร้านมาถึงจริง ลูกค้าจึงไม่เห็นของเก่า','เกิน 6 วินาทีเปลี่ยนข้อความ เกิน 12 วินาทีให้เข้าไปดูเมนูครั้งก่อนได้'],'ข้อมูล<br>ครบ'),
 ('s02','หน้าแรก','render()',[f'รอบส่ง คิดจากวันที่ติ๊กใน {T("Rounds")}',f'แถบ NEW จาก {T("Settings")} hidden_menu','บัตรสะสมจาก stamp_goal, stamp_reward',f'เมนูที่ติ๊กเปิดขายใน {T("Menu")}','ราคา ลดให้เองเมื่อเปิดโปร'],'แตะ<br>เมนู'),
 ('s03','เลือกผลไม้','openItem()',['ถ้วยเปลี่ยนตามที่เลือก ลากหมุนได้','ราคาตามขนาดและโปร',f'ผลไม้จาก {T("Fruits")} เลือกได้ไม่เกินที่ตั้งต่อเมนู',f'ของเพิ่มจาก {T("AddOns")}','ปุ่มบอกว่ายังขาดอะไร'],'เลื่อน<br>ลง'),
 ('s04','ของเพิ่มและวันรับ','refreshItem()',['ถ้วยย่อเกาะด้านบน เห็นของที่ใส่ตลอด','พิเศษผลไม้ กดได้เมื่อมี Scoop แล้ว',f'วันรับจาก {T("Rounds")} เลือกได้หลายวัน','จำนวนแยกของแต่ละวัน','ยอดรวมก่อนใส่ตะกร้า'],'ใส่<br>ตะกร้า'),
 ('s05','ตะกร้า','renderCart()',['แยกกลุ่มตามวันรับ','รูปถ้วยตรงกับที่เลือกจริง','แก้ไขหรือลบได้ทีละรายการ','รวมทุกวันเป็นยอดโอนเดียว'],'เลื่อน<br>ลง'),
 ('s06','ข้อมูลผู้สั่ง','submit()',['ชื่อ 2 ถึง 30 ตัวอักษร ใส่ลิงก์ไม่ได้','หมายเหตุไม่เกิน 300 ตัวอักษร','จ่ายเลย หรือจ่ายตอนรับผ่านขุนทอง','ส่งเข้าหลังบ้าน ซึ่งคิดราคาใหม่เองเสมอ'],'ยืนยัน<br>สั่ง'),
 ('s07','สั่งสำเร็จ','renderDone(), Chef.mount()',['หมีเชฟทำถ้วยตามออเดอร์ คำพูดเปลี่ยนตามครั้งที่สั่ง','เหรียญที่ได้รอบนี้','เลขออเดอร์ G ตามด้วยเลขวิ่ง','แยกยอดตามวันรับ'],'เลื่อน<br>ลง'),
 ('s08','จ่ายเงิน','ppQR()',['QR PromptPay ใส่ยอดให้แล้ว สร้างในแอป',f'เลขบัญชีจาก {T("Settings")} กดคัดลอกได้','แนบสลิป แอปอ่าน QR บนสลิปก่อนส่ง'],'แนบ<br>สลิป'),
 ('s09','ผลตรวจสลิป','attachSlip()',['PAYMENT OK เมื่อธนาคารยืนยัน หรือ SLIP RECEIVED เมื่อต้องรอร้านตรวจ','เลขอ้างอิงหนึ่งใบใช้ได้ครั้งเดียว'],'ดู<br>สถานะ'),
 ('s10','ออเดอร์ของฉัน','openHistory()',['หลอดสถานะ 4 ขั้น แยกตามวันรับ','สถานะจ่าย','ยกเลิกเองได้ถ้ายังไม่แนบสลิป','สั่งซ้ำรายการเดิม'],'ใกล้<br>วันรับ'),
 ('s11','เตือนวันรับ','pickupBanner()',['การ์ดขึ้นก่อนวันรับ 1 วันและในวันรับ เปิดปิดที่ pickup_banner','สถานะเดียวกับในออเดอร์ของฉัน','ประวัติ 30 ออเดอร์ล่าสุดในเครื่อง'],'แตะ<br>บัตร'),
 ('s12','บัตรสะสม','openStamps()',['1 ถ้วยได้ 1 เหรียญ เหรียญจางคือรอร้านยืนยัน','ครบ 10 เหรียญ ได้ Scoop ฟรี 1 ลูก','กดใช้สิทธิ์แล้วเลือกเมนูที่เพิ่ม Scoop ได้'],None)]
def phone(k, w, marks=True):
    m = ''.join(f'<b class="n" style="left:{x*100:.2f}%;top:{y*100:.2f}%">{n}</b>' for n, x, y in M.get(k, []) if x is not None) if marks else ''
    return f'<div class="ph" style="width:{w}px"><img src="img/{k}.png">{m}</div>'
flow = ''.join(f'''<div class="st"><div class="st-h"><i>{i+1}</i><div><h3>{t}</h3>{F(fn)}</div></div><div class="st-p">{phone(k,327)}{f'<div class="go"><svg viewBox="0 0 64 30"><path d="M2 15H54M42 4l14 11-14 11"/></svg><span>{go}</span></div>' if go else ''}</div>
  <ol>{''.join(f'<li>{num(j+1)}<span>{x}</span></li>' for j,x in enumerate(l))}</ol></div>''' for i,(k,t,fn,l,go) in enumerate(SC))

# ---------------------------------------------------------------- 2 · system
def box(x,y,w,h,title,body,cls=''): return f'<div class="bx {cls}" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px"><h4>{title}</h4>{body}</div>'
ACT = [('config','getConfig()','เมนู ราคา วันรับ โปร ค่าตั้งทั้งหมด'),('order','submitOrder()','ตรวจกติกา คิดราคาใหม่ เขียนแถวลง Orders'),('slip','attachSlip()','เก็บรูปสลิป ตรวจกับธนาคาร เปลี่ยนสถานะจ่าย'),('history','myOrders()','สถานะล่าสุด ต้องมี token ตรงกัน'),('cancel','cancelOrder()','ยกเลิกได้เฉพาะที่ยังไม่แนบสลิป'),('ping','livePing_()','บอกว่าใครเปิดหน้าไหน ทุก 30 วินาที'),('live, livelog','liveList_(), liveLog_()','ข้อมูลหน้า Live ต้องใส่ PIN')]
arch = '<div class="arch">' + ''.join([
 box(0,0,540,800,'มือถือลูกค้า',f'''<p>หน้าเว็บไฟล์เดียว ไม่ใช้ framework เปิดในเบราว์เซอร์หรือ LINE และติดตั้งเป็นแอปได้</p>
   <h5>ทำงานในเครื่อง</h5><ul><li>วาดถ้วย ผลไม้ และหมีเอง ไม่มีไฟล์รูป</li><li>สร้าง QR PromptPay ตามยอด</li><li>อ่าน QR บนสลิปด้วย {F("jsqr.min.js")}</li><li>{F("sw.js")} เก็บหน้าไว้เปิดตอนเน็ตหลุด</li><li>กลับมาเปิดใหม่ เช็คเวอร์ชันและข้อมูลล่าสุดให้เอง</li></ul>
   <h5>จำไว้ในเครื่อง (localStorage)</h5><table class="kv"><tr><td>greek_cart<td>ตะกร้า<tr><td>greek_form<td>ชื่อผู้สั่ง<tr><td>greek_cfg<td>ข้อมูลร้านครั้งล่าสุด<tr><td>greek_history<td>30 ออเดอร์ล่าสุด พร้อม token<tr><td>greek_live<td>สถานะล่าสุดจากร้าน<tr><td>greek_pending<td>ออเดอร์ที่ยังไม่แนบสลิป<tr><td>greek_slip_refs<td>สลิปที่ใช้แล้ว<tr><td>greek_stamp_book<td>เหรียญจากออเดอร์เก่า<tr><td>greek_device<td>รหัสสุ่มประจำเครื่อง</table>'''),
 box(730,0,640,150,'GitHub Pages',f'<p>เก็บหน้าเว็บทั้งหมดจากโฟลเดอร์ {F("docs/")} ใน repo และ {F("version.txt")} ไว้บอกว่ามีเวอร์ชันใหม่</p>'),
 box(730,235,640,565,'Apps Script (Code.gs)',f'''<p>ที่อยู่เดียวลงท้าย {F("/exec")} แยกงานด้วยค่า action</p><table class="act">{''.join(f'<tr><td>{a}<td>{F(b)}<div>{c}</div>' for a,b,c in ACT)}</table>'''),
 box(1560,0,470,190,'Google Sheet: Bright Tracker','<p>ฐานข้อมูลของร้าน และที่ตั้งค่าทุกอย่าง ร้านแก้ในชีท แอปเปลี่ยนตาม</p><p class="hi">Orders, Menu, AddOns, Fruits, Rounds, Settings</p>'),
 box(1560,250,470,102,'Google Drive','<p>โฟลเดอร์ Bright Greek Slips เปิดได้แค่บัญชีร้าน</p>'),
 box(1560,405,470,155,'Script Properties','<p>เลขออเดอร์ล่าสุด, สลิปที่ใช้แล้ว, จำนวนออเดอร์ต่อเครื่องต่อวัน, PIN หน้า Live, กุญแจ EasySlip</p>'),
 box(1560,630,470,170,'Cache และตัวตั้งเวลา',f'<p>ใครอยู่ในแอปตอนนี้ (หายเองใน 2.5 นาที)</p><p>{F("recheckSlipsSoon")} ตรวจสลิปที่ค้างซ้ำ</p>'),
 box(2180,0,280,190,'เจ้าของร้าน','<p>แก้เมนู เปิดปิดวันรับ เปลี่ยนสถานะ ใช้เมนู 🥣 Greek Shop</p>','man'),
 box(2180,235,280,135,'อีเมลแจ้งเตือน','<p>ออเดอร์ใหม่ สลิปเข้า ลูกค้ายกเลิก</p>'),
 box(2180,410,280,165,'EasySlip','<p>ตรวจสลิปกับธนาคาร ผ่านแล้วขึ้น "จ่ายแล้ว" เอง</p>','ext'),
 box(2180,597,280,90,'หน้า Live','<p>ดูคนในแอปและ LOG</p>'),
 box(2180,709,280,91,'LINE ขุนทอง','<p>ร้านสร้างบิลเอง</p>','man')]) + '''
 <svg class="wires" viewBox="0 0 2460 800"><defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="13" markerHeight="13" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#FFD23F"/></marker></defs>
 <g fill="none" stroke="#FFD23F" stroke-width="3"><path d="M728 75H542" marker-end="url(#a)"/><path d="M542 430H728" marker-start="url(#a)" marker-end="url(#a)"/>
 <path d="M1372 280H1465V95H1558" marker-start="url(#a)" marker-end="url(#a)"/><path d="M1372 320H1500V301H1558" marker-end="url(#a)"/><path d="M1372 480H1558" marker-start="url(#a)" marker-end="url(#a)"/><path d="M1372 715H1558" marker-start="url(#a)" marker-end="url(#a)"/>
 <path d="M1372 378H2105V302H2178" marker-end="url(#a)"/><path d="M1372 582H2105V492H2178" marker-start="url(#a)" marker-end="url(#a)"/><path d="M2178 610H1372" marker-start="url(#a)" marker-end="url(#a)"/></g>
 <g fill="none" stroke="#FFD23F" stroke-width="3" stroke-dasharray="10 8"><path d="M2178 95H2032" marker-end="url(#a)"/></g></svg>
 <span class="wl" style="left:552px;top:22px;width:170px">เปิดหน้าเว็บ</span><span class="wl" style="left:552px;top:350px;width:170px">ส่งและรับข้อมูล<br>เป็น JSON</span><span class="wl" style="left:1385px;top:34px;width:165px">อ่านค่าตั้ง<br>เขียนออเดอร์</span><span class="wl" style="left:1380px;top:447px;width:172px">จำค่า</span><span class="wl" style="left:2036px;top:60px;width:140px">แก้ในชีท</span></div>'''

# ---------------------------------------------------------------- 3 · special screens
SP = [('x_cook','หมีกำลังทำ','แตะเพื่อข้ามได้'),('x_size','เมนูมีขนาด','คอลัมน์ "ขนาด" ในแท็บ Menu'),('x_promo','เปิดโปร','promo_on และวันรับที่ลด'),('x_closed','ปิดรับ','order_open หรือไม่มีวันรับเหลือ'),('x_hidden','เมนูลับ','hidden_menu ใส่ข้อความ'),('x_toast','เตือนเงื่อนไข','ยังไม่ได้เพิ่ม Scoop'),('x_fail','สลิปไม่ผ่าน','บอกเหตุผล ให้เลือกใหม่'),('x_error','โหลดไม่สำเร็จ','กดลองใหม่'),('x_live','หน้า Live','เจ้าของร้าน ใส่ PIN'),('x_log','LOG','หนึ่งแถวต่อการเข้าแอป')]
special = ''.join(f'<div class="sp">{phone(k,204,False)}<h4>{a}</h4><p>{b}</p></div>' for k,a,b in SP)

# ---------------------------------------------------------------- 4 · states
def s(a,b,c,cls=''): return f'<div class="nd {cls}"><b>{a}</b><em>{b}</em><span>{c}</span></div>'
ar = lambda t='',c='': f'<div class="ar {c}"><span>{t}</span><svg viewBox="0 0 90 20"><path d="M0 10H84M72 2l13 8-13 8"/></svg></div>'
states = f'''<div class="lane"><h4>สถานะออเดอร์<small>แยกตามวันรับ</small></h4>{s("ใหม่","Order in","สั่งเข้ามา")}{ar("ถึงวันรับ")}{s("ใหม่","Cooking","แอปเปลี่ยนเอง","auto")}{ar("ร้านเปลี่ยน")}{s("ทำแล้ว","Ready!","พร้อมรับ")}{ar("ร้านเปลี่ยน")}{s("ส่งแล้ว","Clear!","รับของแล้ว ได้เหรียญ","ok")}<div class="or">หรือ</div>{s("ยกเลิก","ไม่โชว์หลอด","ลูกค้าหรือร้าน","no")}</div>
<div class="lane"><h4>สถานะจ่าย<small>จ่ายเลย ใช้ทั้งออเดอร์</small></h4>{s("ยังไม่จ่าย","แนบเลย","รอสลิป หรือรอจ่ายตอนรับ")}{ar("ตรวจไม่ได้ทันที","w")}{s("ส่งสลิปแล้ว","รอร้านตรวจ","ระบบตรวจซ้ำให้เอง","auto")}{ar("ตรวจซ้ำผ่าน หรือร้านเปลี่ยน","w")}{s("จ่ายแล้ว","จ่ายแล้ว ✓","ได้เหรียญ และไม่ปรับราคาอีก","ok")}<p class="side">ธนาคารยืนยันได้ทันที จะข้ามจาก "ยังไม่จ่าย" ไป "จ่ายแล้ว" เลย</p></div>'''

# ---------------------------------------------------------------- 5 · data
O = [('A','OrderID','G0041-1','y'),('B','เวลาสั่ง','06/11 10:24','y'),('C','ชื่อ','มะลิ','c'),('D','รับวันที่','9 Nov','c'),('E','เมนู','Original','c'),('F','ผลไม้','บลูเบอร์รี่, องุ่นแดง','c'),('G','Scoop เพิ่ม','2','c'),('H','ท็อปปิ้ง','Hershey syrup','c'),('I','จำนวน','1','c'),('J','ราคา/ถ้วย','110','y'),('K','รวม','110','y'),('L','หมายเหตุ','ขอช้อน 2 อัน','c'),('M','วิธีจ่าย','จ่ายเลย','c'),('N','ยอดโอน','220','y'),('O','สถานะ<br>จ่าย','จ่ายแล้ว','s'),('P','สลิป','รูปย่อ','y'),('Q','ลิงก์สลิป','ธนาคารยืนยัน','y'),('R','สถานะ<br>ออเดอร์','ใหม่','s'),('S','token','ซ่อนไว้','y')]
orders = '<table class="ord"><tr>' + ''.join(f'<th class="{c}"><i>{a}</i>{b}</th>' for a,b,_,c in O) + '</tr><tr>' + ''.join(f'<td>{x}</td>' for *_,x,_ in O) + '</tr></table>'
card = lambda t,d,cols,cls='': f'<div class="cd {cls}"><h4>{t}</h4><p>{d}</p><ul>{"".join(f"<li>{c}</li>" for c in cols)}</ul></div>'
cards = ''.join(f'<div class="cc">{x}</div>' for x in [
 card('Menu','หนึ่งแถวต่อหนึ่งเมนู',['ID','ชื่อเมนู','ราคา','เลือกผลไม้ได้ (อย่าง)','คำอธิบาย, อีโมจิ','เปิดขาย','ใส่ Add-on ได้: ทุกตัว, ไม่ได้ หรือระบุ ID','ขนาด เช่น 2 pcs=75, 4 pcs=100']),
 card('AddOns','ของเพิ่ม ราคาไม่ลดตามโปร',['ID, ชื่อ','ราคา','แบบ count หรือ toggle','สูงสุด','เปิดขาย','ใช้กับเมนู (ว่าง = ทุกเมนู)','ต้องเพิ่ม Scoop ก่อน']),
 card('Fruits','ผลไม้ประจำรอบ',['ผลไม้, อีโมจิ','มีของ','รูปทรง (เว้นได้ แอปดูจากชื่อ)','สี เช่น #FF7A8A'])+card('Rounds','วันที่เปิดให้รับ',['วันที่รับ เช่น 6 Nov','เปิดรับ','หมายเหตุใต้ปุ่มวัน']),
 card('Orders Archive','เมนู 📦 เก็บออเดอร์ ย้ายทั้งรอบมาที่นี่ ลูกค้ายังเห็นประวัติ',['19 คอลัมน์เหมือน Orders','Week, เก็บเมื่อ'])+card('Summary','สูตรล้วน เลือกวันรับที่ช่อง B1',['ถ้วยและยอดต่อเมนู','ผลไม้ที่ต้องเตรียม','จ่ายแล้ว ค้างจ่าย','ยอดรายคนไว้ทำบิลขุนทอง']),
 card('Costs','จดต้นทุน วันที่กับ Week เติมให้เอง',['วันที่ซื้อ, Week, รายการ','หมวด, จำนวน, หน่วย','ราคารวม, ซื้อที่, หมายเหตุ'])+card('Live Log','หนึ่งแถวต่อการเข้าแอปหนึ่งครั้ง',['เข้าแอป, เห็นล่าสุด, อยู่กี่นาที','ชื่อ, เครื่อง','สุดท้ายทำอะไร, ตะกร้า','ไปหน้าไหนบ้าง, OrderID'])])
SET = [('ร้าน',[('shop_name','ชื่อร้านในแอป'),('order_open','เปิดหรือปิดรับทั้งร้าน'),('closed_message','ข้อความตอนปิด'),('same_day_cutoff','ของวันนี้สั่งได้ถึงกี่โมง ไม่ใส่ = 09:00'),('theme','xmas = ธีมคริสต์มาส'),('hidden_menu','แถบเมนูใหม่'),('sale_period','ข้อความรอบส่ง เว้นว่างได้')]),
 ('โปร',[('promo_on','เปิดปิดโปร'),('promo_percent','ลดกี่ %'),('promo_label','ชื่อโปร'),('promo_days','Fri หรือ 13 Nov เว้นว่าง = ทุกวันรับ')]),
 ('จ่ายเงิน',[('bank_account','เลขบัญชีร้าน'),('account_name, bank_name','ชื่อบัญชี ธนาคาร'),('pay_later_note','ข้อความใต้จ่ายตอนรับ'),('slip_receiver','ชื่อผู้รับอื่นที่ยอมรับในสลิป')]),
 ('ลูกค้า',[('stamp_goal, stamp_reward','บัตรสะสม'),('pickup_banner','การ์ดเตือนวันรับ'),('max_cups_per_order','ถ้วยสูงสุดต่อออเดอร์'),('max_orders_per_phone_per_day','ออเดอร์ต่อเครื่องต่อวัน'),('order_cooldown_sec','เว้นกี่วินาทีก่อนสั่งใหม่'),('notify_email, notify_events','แจ้งเตือนร้าน')])]
settings = '<div class="cd set"><div><h4>Settings</h4><p>หนึ่งแถวต่อหนึ่งค่า แก้แล้วแอปเปลี่ยนตาม</p></div>' + ''.join(f'<div><h6>{g}</h6><table>{"".join(f"<tr><td>{a}<td>{b}" for a,b in l)}</table></div>' for g,l in SET) + '</div>'

# ---------------------------------------------------------------- 6 · rules
SLIP = [('ในมือถือ','รูปมี QR ของสลิปธนาคารไทย และรหัสตรวจถูกต้อง'),('ในมือถือ','สลิปใบนี้ยังไม่เคยใช้ในเครื่องนี้'),('หลังบ้าน','เลขออเดอร์กับ token ตรงกัน ยังไม่ยกเลิก ยังไม่จ่าย'),('หลังบ้าน','เลขอ้างอิงไม่เคยใช้กับออเดอร์อื่น'),('EasySlip','ธนาคารพบรายการโอนนี้จริง'),('EasySlip','เงินเข้าบัญชีร้าน'),('EasySlip','ยอดโอนไม่น้อยกว่ายอดออเดอร์'),('EasySlip','โอนหลังสั่ง (เผื่อเวลาคลาดกัน 15 นาที)')]
slip = '<ol class="chk">' + ''.join(f'<li><i>{i+1}</i><em>{a}</em><span>{b}</span></li>' for i,(a,b) in enumerate(SLIP)) + '</ol>'
LIM = [('10 ถ้วย','สูงสุดต่อออเดอร์'),('5 ออเดอร์','ต่อเครื่องต่อวัน'),('30 วินาที','เว้นก่อนสั่งใหม่'),('6 ครั้ง','ส่งสลิปต่อออเดอร์ต่อชั่วโมง'),('09:00','สั่งของวันเดียวกันได้ถึง'),('4 MB','ขนาดรูปสลิป')]

# ---------------------------------------------------------------- 7 · design
B = [('ORI','Original','#FF5C98','80','ผลไม้ 4 อย่าง','เพิ่มได้ทุกอย่าง'),('BIS','Biscoff','#FF8A1F','90','ผลไม้ 2 อย่าง','เพิ่มได้ทุกอย่าง'),('ORE','Oreo','#8A5CF0','90','ผลไม้ 4 อย่าง','เพิ่มได้ทุกอย่าง'),('BAN','Greek Banoffee','#FFB800','100','ไม่เลือกผลไม้','เพิ่มไม่ได้'),('SAN','Greek Sandwich','#12B886','75 / 100','ผลไม้ 2 อย่าง (2 หรือ 4 ชิ้น)','เพิ่มกล้วย, Hershey ได้'),('NOF','Greek no fruits','#23A8F2','40','ไม่มีผลไม้','เพิ่มได้ ยกเว้นพิเศษผลไม้')]
bowls = ''.join(f'<div class="bw"><div class="pic" style="--c:{c}"><img src="img/sp_bowl_{i}.png"></div><h4>{n}</h4><b><small>฿</small>{p}</b><p>{f}<br>{a}</p><code>{i} {c}</code></div>' for i,n,c,p,f,a in B)
PAL = [('#3A1F4E','เส้นขอบ ตัวหนังสือ'),('#F5357F','ปุ่มหลัก'),('#CC1C68','ราคา'),('#FFD23F','ป้าย เลือกแล้ว'),('#6A3FD0','แถบเด่น'),('#3BD89C','เปิดอยู่ สำเร็จ'),('#C9142F','ยกเลิก ผิดพลาด'),('#FFF1F7','พื้นหน้า')]
pal = ''.join(f'<div><i style="background:{c}"></i><code>{c}</code><span>{t}</span></div>' for c,t in PAL)
BE = [('a_ready','ยืนรอ'),('b_scoop','ตักโยเกิร์ต'),('c_tada','ครั้งที่ 1'),('d_wave','ครั้งที่ 2'),('e_love','ครั้งที่ 3'),('f_hat','ครั้งที่ 4 ขึ้นไป')]
bears = ''.join(f'<div><img src="img/sp_bear_{k}.png"><span>{t}</span></div>' for k,t in BE)
FR = ['บลูเบอร์รี่','องุ่นไชน์มัสแคท','แอปเปิ้ลแดงฟูจิ','องุ่นแดง']
fruits = ''.join(f'<div><img src="img/sp_fruit_{i}.png"><span>{n}</span></div>' for i,n in enumerate(FR))
ADD = [('SCP','เพิ่ม Scoop','฿10 สูงสุด 5 ลูก'),('HER','Hershey syrup','฿10'),('XFR','พิเศษผลไม้','฿10 เฉพาะ ORI, BIS, ORE<br>ต้องมี Scoop ก่อน'),('BNA','เพิ่มกล้วย','฿10')]
adds = '<table class="kv">' + ''.join(f'<tr><td>{a}<td>{b}<td>{c}' for a,b,c in ADD) + '</table>'

# ---------------------------------------------------------------- 8 · files
FILES = [('Index.html','หน้าแอปที่ใช้จริงตอนนี้ (16-bit)'),('arcade/','ธีม Arcade ในแผ่นนี้: app.js หน้าจอ, art.js ภาพ, chef.js หมี, engine.js ตัววาด, menus.js ถ้วย, style.css'),('Code.gs','หลังบ้านทั้งหมด'),('arcade/live/','หน้า Live ของเจ้าของร้าน'),('docs/','ไฟล์ที่ขึ้นเว็บ: index, live, code, uat'),('build.py, arcade/build.py','รวมไฟล์เป็นหน้าเว็บ')]
files = '<table class="kv">' + ''.join(f'<tr><td>{a}<td>{b}' for a,b in FILES) + '</table>'

zones = ''.join(f'<i style="left:{40+305*k+152}px;top:46px">{k+1}</i><i style="left:{40+305*k+152}px;bottom:46px">{k+1}</i>' for k in range(16)) + ''.join(f'<i style="top:{40+428.5*k+200}px;left:50px">{c}</i><i style="top:{40+428.5*k+200}px;right:50px">{c}</i>' for k,c in enumerate('ABCDEFGH'))
H = lambda n,t,d='': f'<header><i>{n}</i><h2>{t}</h2><p>{d}</p></header>'
html = f'''<!doctype html><html lang="th"><meta charset="utf-8"><title>พิมพ์เขียวแอป Greek Nong Bright</title>
<link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@400;500;600;700&family=Jersey+10&family=JetBrains+Mono:wght@500&display=swap" rel="stylesheet"><link rel="stylesheet" href="poster.css">
<main><div class="frame"></div><div class="zones">{zones}</div>
<div class="top"><img src="img/sp_wordmark.png"><div><h1>พิมพ์เขียวแอปสั่ง Greek Yogurt</h1><p>ทุกหน้าจอ เส้นทางการสั่ง ระบบหลังบ้าน ข้อมูลในชีท กติกา และชุดดีไซน์ ในแผ่นเดียว</p></div>
 <dl><dt>{num(1)}</dt><dd>จุดบนหน้าจอ อ่านคู่กับรายการใต้ภาพ</dd><dt>{T("Settings")}</dt><dd>แท็บในชีทที่คุมส่วนนั้น</dd><dt>{F("render()")}</dt><dd>ชื่อฟังก์ชันในโค้ด</dd><dt><svg viewBox="0 0 70 14"><path d="M0 7H70"/></svg></dt><dd>ระบบทำเอง</dd><dt><svg viewBox="0 0 70 14"><path d="M0 7H70" stroke-dasharray="10 8"/></svg></dt><dd>คนทำเอง</dd></dl></div>
<section class="s1">{H(1,"เส้นทางลูกค้า","ตั้งแต่เปิดแอปจนรับของและกลับมาสั่งอีก")}<div class="flow">{flow}</div></section>
<section class="s2">{H(2,"ระบบหลังบ้าน","ข้อมูลวิ่งจากมือถือไปไหนบ้าง")}{arch}</section>
<section class="s3">{H(3,"หน้าจอกรณีพิเศษ","และเงื่อนไขที่ทำให้ขึ้น")}<div class="spw">{special}</div></section>
<section class="s4">{H(4,"สถานะ","ตัวหนาคือค่าในชีท ตัวเหลืองคือที่ลูกค้าเห็น")}{states}</section>
<section class="s5">{H(5,"ข้อมูลในชีท","หนึ่งแถวใน Orders คือหนึ่งรายการในตะกร้า")}<div class="who"><span class="c">มาจากลูกค้า</span><span class="y">ระบบเขียน</span><span class="s">ร้านเปลี่ยนได้</span></div>{orders}<div class="cards">{cards}</div>{settings}</section>
<section class="s6">{H(6,"กติกา")}<h3>ตรวจสลิป ต้องผ่านครบ 8 ข้อ</h3>{slip}<p class="note">ธนาคารตอบไม่ได้ตอนนั้น จะรับสลิปไว้ก่อน ตรวจซ้ำใน 6 นาที แล้วทุก 10 นาที รวมไม่เกิน 12 ครั้ง</p>
 <h3>ราคาต่อถ้วย</h3><div class="fx"><b>ราคาเมนู × (100 − โปร%) ÷ 100</b><span>ปัดขึ้นเป็นบาทเต็ม เฉพาะวันรับที่มีโปร</span><b>+ ของเพิ่ม − Scoop ฟรี</b><span>ของเพิ่มราคาเดิม ใช้สิทธิ์ได้ 1 ถ้วยต่อครั้ง</span></div>
 <h3>เพดานกันพลาด</h3><div class="lim">{''.join(f'<div><b>{a}</b><span>{b}</span></div>' for a,b in LIM)}</div>
 <h3>เหรียญสะสม</h3><p class="note">นับเมื่อจ่ายแล้วหรือรับของแล้ว ออเดอร์ยกเลิกไม่นับ หลังบ้านนับใหม่จากชีททุกครั้งก่อนให้ของรางวัล</p></section>
<section class="s7">{H(7,"เมนูและชุดดีไซน์","พิกเซลเรียบ ขอบเข้ม เงาแข็ง สีสด")}<div class="bws">{bowls}</div>
 <div class="d2"><div><h3>สีหลัก</h3><div class="pal">{pal}</div></div><div><h3>ผลไม้รอบนี้</h3><div class="frs">{fruits}</div></div><div><h3>ของเพิ่ม</h3>{adds}</div></div>
 <div class="d3"><div class="kit"><h3>ชิ้นส่วนหน้าจอ</h3><img src="img/kit.png"></div><div><h3>ตัวหนังสือ</h3><div class="ty"><p style="font:400 50px/1 'Jersey 10'">Greek <small>฿</small>150</p><span>Jersey 10 ชื่อเมนู 25 px ราคา 34 px</span><p style="font:700 29px/1.25 'Chakra Petch'">วันนี้กินถ้วยไหนดี~</p><span>Chakra Petch เนื้อความ 12 ถึง 16 px</span><span>Press Start 2P ใช้วาดโลโก้และป้าย</span></div></div>
 <div><h3>หมีเชฟ มาสคอต</h3><div class="bears">{bears}</div></div></div></section>
<section class="s8">{H(8,"ไฟล์และ<br>การขึ้นระบบ")}<div class="f2"><div>{files}</div><div class="pipe"><h4>แก้หน้าแอป</h4><p>แก้โค้ด <u></u> รัน build.py <u></u> push ขึ้น GitHub <u></u> เว็บอัปเดตใน 1 ถึง 2 นาที</p><h4>แก้หลังบ้าน</h4><p>วาง Code.gs ใน Apps Script <u></u> Deploy <u></u> Manage deployments <u></u> New version</p><h4>แก้เมนู ราคา วันรับ</h4><p>แก้ในชีทได้เลย ไม่ต้องแตะโค้ด</p></div></div></section>
<div class="tbk"><img src="img/badge.png"><div><h2>Greek Nong Bright</h2><p>ผังแอปทั้งระบบ แผ่นที่ 1 จาก 1</p></div><table><tr><td>วันที่<td>26 ธ.ค. 2026<tr><td>หน้าจอ<td>ธีม Arcade บน UAT<tr><td>แอปจริง<td>ยังเป็นธีม 16-bit ขั้นตอนเดียวกัน<tr><td>ค่าที่ใช้<td>จากชีท Bright Tracker วันเดียวกัน<tr><td>ขนาด<td>A1 แนวนอน 841 × 594 มม.</table></div>
</main>'''
(here / 'poster.html').write_text(html); print('poster.html', len(html)//1024, 'KB')
