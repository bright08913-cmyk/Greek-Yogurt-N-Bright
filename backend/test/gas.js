// tiny stand-in for the Apps Script services, enough to run Code.gs locally
const fs=require('fs'),vm=require('vm'),crypto=require('crypto');
module.exports=function make(opt={}){
  const log={mail:[],timers:[],fetch:[],lockWait:0,sheetReads:0,cellsRead:0};
  const clock={off:0}; const now=()=>Date.now()+clock.off;
  class Rng{constructor(s,r,c,n=1,m=1){Object.assign(this,{s,r,c,n,m})}
    getValues(){log.sheetReads++;log.cellsRead+=this.n*this.m;return Array.from({length:this.n},(_,i)=>Array.from({length:this.m},(_,j)=>{const v=(this.s.d[this.r-1+i]||[])[this.c-1+j];return v===undefined?'':v}))}
    getValue(){return this.getValues()[0][0]}
    setValues(v){v.forEach((row,i)=>row.forEach((x,j)=>this.s.put(this.r+i,this.c+j,x)));return this}
    setValue(x){this.s.put(this.r,this.c,x);return this}
    setFormula(f){this.s.f[this.r+','+this.c]=f;this.s.put(this.r,this.c,f,1);return this}
    getFormulas(){return Array.from({length:this.n},(_,i)=>Array.from({length:this.m},(_,j)=>this.s.f[(this.r+i)+','+(this.c+j)]||''))}
    getRow(){return this.r} getColumn(){return this.c} getNumRows(){return this.n} getNumColumns(){return this.m} getSheet(){return this.s}
  }
  Rng.prototype.setNumberFormat=function(f){for(let i=0;i<this.n;i++)for(let j=0;j<this.m;j++)(this.s.fmt=this.s.fmt||{})[(this.r+i)+','+(this.c+j)]=f;return this};
  Rng.prototype.insertCheckboxes=function(){for(let i=0;i<this.n;i++)for(let j=0;j<this.m;j++){while(this.s.d.length<this.r+i)this.s.d.push([]);if((this.s.d[this.r-1+i]||[]).some(v=>v!==''&&v!==undefined)||this.r+i<=this.s.d.length)this.s.d[this.r-1+i][this.c-1+j]=false}return this};
  ['setFontWeight','setBackground','setFontColor','setDataValidation','clearDataValidations','clearContent','sort','copyTo'].forEach(k=>Rng.prototype[k]=function(){return this});
  class Sh{constructor(n,d){this.n=n;this.d=d;this.f={}} put(r,c,x,isF){log.dirty=true;while(this.d.length<r)this.d.push([]);
      // Sheets turns a string that starts with = (setValue/setValues) into a formula; a leading ' is hidden
      if(!isF&&typeof x==='string'&&/^[=+]/.test(x)){this.f[r+','+c]=x} const plain=(this.fmt||{})[r+','+c]==='@';
      // like typing: "2 Jan 20:00" becomes a date of THIS year, digits become a number — unless the cell is plain text (only in the tabs that need it here)
      if(!plain&&typeof x==='string'&&/^(Settings|Poll|Poll Votes)$/.test(this.n)){const m=x.match(/^(\d{1,2}) ([A-Z][a-z]{2})(?: (\d{4}))?(?: (\d{1,2}):(\d{2}))?$/);if(m){const t=new Date(now()+7*3600e3),y=m[3]||t.getUTCFullYear(),k=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(m[2]);if(k>=0)x=new D2(Date.UTC(+y,k,+m[1],+(m[4]||0)-7,+(m[5]||0)))}else if(/^\d+$/.test(x)||/^\d+e\d{1,2}$/i.test(x))x=Number(x)}
      if(typeof x==='string'&&x[0]==="'")x=x.slice(1); this.d[r-1][c-1]=x}
    getName(){return this.n} getLastRow(){return this.d.length} getLastColumn(){return Math.max(...this.d.map(r=>r.length),1)} getMaxRows(){return 1000} getMaxColumns(){return this.maxC||26} insertColumnAfter(){this.maxC=(this.maxC||26)+1} insertColumnsAfter(a,n){this.maxC=(this.maxC||26)+n}
    getRange(r,c,n,m){if(c+(m||1)-1>this.getMaxColumns())throw new Error('The coordinates of the range are outside the dimensions of the sheet.');return new Rng(this,r,c,n,m)} appendRow(r){log.dirty=true;this.d.push(r)} setRowHeight(){} setFrozenRows(){} setColumnWidth(){} hideColumns(){} getSheetId(){return 0}
    deleteRows(a,n){this.d.splice(a-1,n)} deleteRow(a){log.dirty=true;this.d.splice(a-1,1)}}
  const sheets={}; const mk=(n,d)=>sheets[n]=new Sh(n,d);
  const days=[1,2,3].map(k=>{const d=new Date(Date.now()+k*864e5);return d.getDate()+' '+d.toLocaleDateString('en-US',{month:'short'})});
  mk('Rounds',[['d','o','n'],...days.map(d=>[d,true,''])]);
  mk('Menu',[['ID','n','p','f','d','e','on','add','sz'],['ORI','Original',80,4,'fruit 4','',true,true,''],['BIS','Biscoff',90,2,'x','',true,true,''],['ORE','Oreo',90,4,'x','',true,true,''],['BAN','Greek Banoffee',100,0,'x','',true,false,''],['SAN','Greek Sandwich',75,2,'x','',true,'BNA, HER','2 pcs=75, 4 pcs=100'],['NOF','Greek no fruits',40,0,'x','',true,true,'']]);
  mk('AddOns',[['ID','n','p','t','m','on','menus','need'],['SCP','เพิ่ม Scoop',10,'count',5,true,'',false],['HER','Hershey syrup',10,'toggle',1,true,'',false],['XFR','พิเศษผลไม้',20,'toggle',1,true,'ORI,ORE,BIS',true],['BNA','เพิ่มกล้วย',10,'toggle',1,true,'',false]]);
  mk('Fruits',[['f','e','on','s','c'],['บลูเบอร์รี่','',true,'',''],['องุ่นไชน์มัสแคท','',true,'',''],['แอปเปิ้ลแดงฟูจิ','',true,'',''],['องุ่นแดง','',true,'','']]);
  mk('Settings',[['key','value'],['shop_name','Shop'],['order_open',true],['bank_account','111-1-11111-1'],['account_name','นาย ทดสอบ ระบบ'],['bank_name','Test'],['stamp_goal',10],['hidden_menu','SAN'],['pickup_banner',true],...(opt.settings||[])]);
  const HEAD=new Array(19).fill('h'); mk('Orders',[HEAD.slice()]);
  const props={ORDER_SEQ:'100',...(opt.props||{})},cache={};
  const P={getProperty:k=>k in props?props[k]:null,setProperty:(k,v)=>{if(k==='POLL_STATE'&&log.dirty)(log.early=log.early||[]).push(k);props[k]=String(v)},deleteProperty:k=>{delete props[k]},getProperties:()=>({...props})}; Object.keys(P).forEach(k=>{const f=P[k];P[k]=(...a)=>{log.props=(log.props||0)+1;return f(...a)}});      // Google allows 50,000 of these a day
  const CC={get:k=>cache[k]&&cache[k].t>now()?cache[k].v:null,put:(k,v,s=600)=>{cache[k]={v:String(v),t:now()+s*1000}},remove:k=>{delete cache[k]},getAll:ks=>{const o={};ks.forEach(k=>{const v=CC.get(k);if(v!==null)o[k]=v});return o}};
  const lock={held:false};
  const SS={getActive:()=>({getSheetByName:n=>sheets[n]||null,insertSheet:n=>mk(n,[]),getSpreadsheetTimeZone:()=>'Asia/Bangkok',getUrl:()=>'http://sheet',getSheets:()=>Object.values(sheets),setActiveSheet:s=>{log.tab=s.getName()},toast:(m,t)=>{(log.toast=log.toast||[]).push(t+' | '+m)}}),
    flush:()=>{log.dirty=false;if(opt.onFlush)opt.onFlush()},newCellImage:()=>{const o={setSourceUrl:()=>o,setAltTextTitle:()=>o,build:()=>'[img]'};return o},getUi:()=>({alert(...a){log.ui=log.ui||[];log.ui.push(a.join(' | '));return opt.answer?opt.answer(a):'OK'},prompt(...a){log.ui=log.ui||[];log.ui.push(a.join(' | '));const v=log.prompt!==undefined?log.prompt:opt.prompt?opt.prompt(a):'';return{getSelectedButton:()=>v===null?'CANCEL':'OK',getResponseText:()=>v||''}},ButtonSet:{},Button:{YES:'YES',NO:'NO',OK:'OK',CANCEL:'CANCEL'}}),newDataValidation:()=>{const o={requireValueInList:()=>o,build:()=>'rule'};return o}};
  class D2 extends Date{constructor(...a){if(a.length)super(...a);else super(now())} static now(){return now()}}
  const fmt=(d,tz,f)=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(d).map(x=>[x.type,x.value]));
    const mon=d.toLocaleDateString('en-US',{month:'short',timeZone:tz});return f.replace('yyyy',p.year).replace('MMM','\u0001').replace('MM',p.month).replace('dd',p.day).replace('HH',p.hour).replace('mm',p.minute).replace(/\bd\b/,String(+p.day)).replace('\u0001',mon)};
  // Google hands out bytes as -128…127 and takes nothing else
  const signed=b=>[...b].map(x=>x>127?x-256:x),bytes=a=>{if(!Array.isArray(a)&&!(a&&a.length>=0)||Array.from(a).some(x=>!Number.isInteger(x)||x<-128||x>127))throw new Error('Cannot convert to byte[]');return Buffer.from(Array.from(a,x=>x&255))};
  const ctx={BigInt,console:{log(){},error(...a){(log.err=log.err||[]).push(a.join(' '))}},Date:D2,Math,JSON,String,Number,Array,Object,RegExp,Error,isNaN,parseInt,parseFloat,encodeURIComponent,Set,Infinity,
    SpreadsheetApp:SS,PropertiesService:{getScriptProperties:()=>P},CacheService:{getScriptCache:()=>CC},
    LockService:{getScriptLock:()=>({waitLock(ms){if(opt.lockBusy&&opt.lockBusy())throw new Error('Lock timeout: another process was holding the lock for too long.')},tryLock:()=>!(opt.lockBusy&&opt.lockBusy()),releaseLock(){if(log.dirty)(log.early=log.early||[]).push('lock')}})},
    Utilities:{getUuid:()=>crypto.randomUUID(),formatDate:fmt,base64Decode:s=>[...Buffer.from(s,'base64')],newBlob:(b,m,n)=>({b,m,n,getBytes:()=>signed(Buffer.from(typeof b==='string'?b:bytes(b)))}),computeDigest:(a,s)=>signed(crypto.createHash('sha256').update(typeof s==='string'?s:bytes(s)).digest()),
      base64EncodeWebSafe:a=>Buffer.from(typeof a==='string'?a:bytes(a)).toString('base64').replace(/\+/g,'-').replace(/\//g,'_'),base64DecodeWebSafe:s=>{if(s.length%4)throw new Error('Could not decode string.');return signed(Buffer.from(s,'base64url'))},computeHmacSha256Signature:(v,k)=>signed(crypto.createHmac('sha256',bytes(k)).update(bytes(v)).digest()),DigestAlgorithm:{SHA_256:1}},
    MailApp:{sendEmail:m=>{if(opt.noMail&&opt.noMail())throw new Error('no permission');log.mail.push(m.subject)},getRemainingDailyQuota:()=>100},Session:{getEffectiveUser:()=>({getEmail:()=>'x@example.com'})},
    UrlFetchApp:{fetchAll:l=>l.map(q=>{if(opt.pushFail&&opt.pushFail(q))throw new Error('Address unavailable: '+q.url);log.push=(log.push||[]).concat({...q,payload:bytes(q.payload)});const r=opt.push?opt.push(q):201;return{getResponseCode:()=>r,getContentText:()=>'answer '+r}}),fetch:(u,o)=>{if(o&&o.headers&&o.headers.TTL){return ctx.UrlFetchApp.fetchAll([o])[0]}log.fetch.push(u.split('?')[0]);const r=(opt.easyslip||(()=>({status:500,message:'server_error'})))(u,o);if(r instanceof Error)throw r;return{getContentText:()=>JSON.stringify(r),getResponseCode:()=>200}}},
    DriveApp:{getFolderById:()=>folder,getFoldersByName:()=>({hasNext:()=>false}),createFolder:()=>folder,getFileById:()=>({getBlob:()=>({getBytes:()=>[1,2,3],getContentType:()=>'image/jpeg'})}),Access:{},Permission:{}},
    ScriptApp:{getProjectTriggers:()=>{if(opt.noTimer)throw new Error('no permission');return log.timers},newTrigger:f=>({timeBased:()=>({after:()=>({create(){if(opt.noTimer)throw new Error('no permission');log.timers.push({getHandlerFunction:()=>f})}}),everyMinutes:()=>({create(){log.timers.push({getHandlerFunction:()=>f})}})})}),deleteTrigger:t=>{log.timers.splice(log.timers.indexOf(t),1)}},
    ContentService:{createTextOutput:t=>({t,setMimeType(){return this}}),MimeType:{JSON:1}},HtmlService:{}};
  const folder={getId:()=>'F',createFile:()=>({getId:()=>'FILEID_'+'x'.repeat(20),getUrl:()=>'https://drive.google.com/file/d/FILEIDxxxxxxxxxxxxxxxxxxxxxx/view'})};
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(opt.file||[require('path').join(__dirname,'..','Code.next.gs'),require('path').join(__dirname,'..','..','Code.gs')].find(f=>fs.existsSync(f)),'utf8'),ctx);
  (make.all=make.all||[]).push(log); const post=b=>JSON.parse(vm.runInContext('doPost',ctx)({postData:{contents:JSON.stringify(b)}}).t);
  return {ctx,sheets,props,cache,log,clock,post,days,run:c=>vm.runInContext(c,ctx)};
};
