import {db,q} from './test-db.mjs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const width of [360,1280]){
  const p=await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce'})
  p.setDefaultTimeout(6000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  // All writes go to the disposable test database.
  await p.route('**/rpc/teehee_*',async route=>{
   const req=route.request(),op=req.url().split('teehee_').pop(),args=req.postDataJSON()
   try{
    let json
    if(op==='menu')json=await q('teehee_menu()')
    else if(op==='busy')json=(await db.query('select * from teehee_busy($1)',[args.d])).rows
    else if(op==='book'){
     const {d,t,ids,staff_ids,client_name,client_phone,promo,manage,expected,minutes}=args
     assert.deepEqual(ids,[53,54,57,52])
     assert.deepEqual(staff_ids,[1,2,1,1])
     assert.equal(minutes,95)
     assert.equal(expected,260)
     json=(await db.query('select teehee_book($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as result',[d,t,ids,staff_ids,client_name,client_phone,promo,manage,expected,minutes])).rows[0].result
    }else if(op==='status')json='pending'
    else throw Error(op)
    await route.fulfill({json})
   }catch(e){errors.push(e.message);await route.fulfill({status:400,json:{}})}
  })
  await p.goto((process.argv[2]||'http://127.0.0.1:8857/')+'?v=43#nails',{waitUntil:'domcontentloaded'})
  const click=s=>p.click(s)
  await click('#careRows [data-id="53"]')
  await click('#choose')
  await click('[data-pick="54"]')
  await click('#bookSections [data-section=foot]')
  await click('[data-pick="57"]')
  await click('[data-pick="58"]')
  await click('[data-pick="58"]')
  await click('#bookSections [data-section=hand]')
  await p.selectOption('#service','52')
  assert.equal(await p.locator('.cartRow').count(),4)
  assert.match(await p.innerText('#amount'),/95 phút/)
  await click('#nextStep')
  await click('#dates button:nth-child(2)')
  await click('#staffChoice summary')
  await p.selectOption('[data-service="54"]','2')
  await click('[data-time="540"]')
  await click('#nextStep')
  assert.match(await p.innerText('#review'),/10:35/)
  await p.fill('#client','Demo')
  await p.fill('#phone','0900000000')
  await click('#confirm')
  await p.waitForFunction(()=>document.querySelector('#title').textContent.includes('Đã đặt')||document.querySelector('#bookingError').textContent.includes('Không xử lý'))
  assert.deepEqual(errors,[])
  const visit=(await q("teehee_admin('test','{\"op\":\"read\"}')")).visits.find(v=>!v.cancelled)
  assert.deepEqual(visit.parts,[20,45,15,15])
  assert.deepEqual(visit.workers,[1,2,1,1])
  const busy=(await db.query('select lo,hi from teehee_busy($1) where worker=1 order by lo',[visit.day])).rows
  assert.deepEqual(busy,[{lo:540,hi:560},{lo:605,hi:635}])
  const secret=await p.evaluate(()=>JSON.parse(localStorage.getItem('teehee-appointments'))[0].manage)
  await db.query('select teehee_cancel($1)',[secret])
  await p.close()
  console.log(width,'multi-service checkout and staff schedule OK')
 }
}finally{await browser.close();await db.close()}
