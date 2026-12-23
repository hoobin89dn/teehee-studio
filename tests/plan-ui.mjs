import {db,q} from './test-db.mjs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'chrome'})
try{
 const studio=async p=>(await db.query("select teehee_admin('test',$1::jsonb) as d",[JSON.stringify({op:'studio',...p})])).rows[0].d
 await studio({cmd:'bundle',label:'Đôi tay chân',amount:10,ids:[54,59]})
 await studio({cmd:'shade',id:0,amount:20})
 await studio({cmd:'bank',label:'DEMO',bin:'970436',account:'0000000000',amount:50})
 const p=await browser.newPage({viewport:{width:375,height:812},reducedMotion:'reduce'})
 const errors=[]
 p.setDefaultTimeout(6000)
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/rpc/teehee_*',async route=>{
  const op=route.request().url().split('teehee_').pop(),args=route.request().postDataJSON()
  try{
   if(op==='menu')return route.fulfill({json:await q('teehee_menu()')})
   if(op==='busy')return route.fulfill({json:[]})
   assert.equal(op,'plan')
   const {d,t,ids,staff_ids,client_name,client_phone,promo,manage,expected,minutes,options}=args
   assert.equal(minutes,45);assert.equal(expected,288)
   assert.deepEqual(staff_ids,[1,2]);assert.deepEqual(options.colors,{54:0})
   assert.match(options.photo,/^data:image\/jpeg;base64,/)
   const json=(await db.query('select teehee_plan($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as result',[d,t,ids,staff_ids,client_name,client_phone,promo,manage,expected,minutes,JSON.stringify(options)])).rows[0].result
   await route.fulfill({json})
  }catch(e){errors.push(e.message);await route.fulfill({status:400,json:{}})}
 })
 await p.goto((process.argv[2]||'http://127.0.0.1:8857/')+'?v=50#nails',{waitUntil:'domcontentloaded'})
 const click=s=>p.click(s)
 await click('#careRows [data-id="54"]')
 await click('#choose')
 await p.selectOption('[data-shade="54"]','0')
 await click('#bookSections [data-section=foot]')
 await click('[data-pick="59"]')
 await p.check('#parallel')
 await p.screenshot({path:'/tmp/tee50-plan.png'})
 assert.match(await p.innerText('#amount'),/45 phút/)
 await click('#nextStep');await click('[data-time="540"]');await click('#nextStep')
 await p.fill('#client','Demo');await p.fill('#phone','0900000000');await p.fill('#memo','Test mẫu')
 await p.setInputFiles('#reference','look0.jpg')
 await click('#confirm')
 await p.waitForFunction(()=>document.querySelector('#title').textContent.includes('Đã đặt')||document.querySelector('#bookingError').textContent.includes('Không xử lý'))
 assert.deepEqual(errors,[])
 await p.waitForSelector('#advance svg')
 const pics=await studio({cmd:'photos',phone:'0900000000'})
 assert.equal(pics.length,1)
 console.log('Client parallel, gel, photo, bundle, deposit QR OK')
}finally{await browser.close();await db.close()}
