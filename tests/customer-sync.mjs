import assert from 'node:assert/strict'
import {db,q} from './test-db.mjs'
import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'chrome'})
try{
const errors=[]
async function start(width){
 const page=await browser.newPage({viewport:{width,height:790},reducedMotion:'reduce'})
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('dialog',d=>d.accept())
 await page.route('**/rpc/teehee_admin',async route=>{
  const {k,p}=route.request().postDataJSON()
  try{
   const result=await db.query('select public.teehee_admin($1,$2::jsonb) as data',[k,JSON.stringify(p)])
   await route.fulfill({json:result.rows[0].data})
  }catch(e){errors.push(e.message);await route.fulfill({status:400,json:{message:e.message}})}
 })
 await page.goto((process.argv[2]||'http://localhost:8857/')+'admin.html?v=40')
 await page.click('#alternate');await page.fill('#key','test');await page.click('#login .primary')
 await page.click('#tabs button:nth-child(2)')
 return page
}
const a=await start(360),b=await start(1280)
const profile='[data-profile="0900000037"]'
const sync=async page=>{await page.waitForFunction(()=>!polling&&!main.inert);await page.evaluate(()=>pollAlerts())}
await a.click('#create')
await a.fill('[name=customer]','Đặng Hà');await a.fill('[name=tel]','+84 900 000 037')
await a.fill('[name=note]','Khách thử');await a.click('#newCustomer button')
await a.waitForSelector(profile)
await b.waitForSelector(profile,{timeout:30000})
await b.fill('#find','dang ha');await b.click(profile)
assert.equal(await b.inputValue('#memo textarea'),'Khách thử')
await b.fill('#memo textarea','Ghi chú mới');await b.click('#memo button')
await b.waitForSelector('#notice:text("Đã lưu")')
await b.click('#dismiss');await sync(a);await a.click(profile)
assert.equal(await a.inputValue('#memo textarea'),'Ghi chú mới')
await a.click('#deleteCustomer');await a.waitForSelector('#sheet',{state:'hidden'})
await sync(b);assert.equal(await b.locator(profile).count(),0)
await b.click('[data-filter=trash]');await b.click(profile);await b.click('#restoreCustomer')
await b.waitForSelector('#sheet',{state:'hidden'});await sync(a);await a.waitForSelector(profile)
assert(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
await q("teehee_book(current_date+2,600,array[0],array[1],'Demo','0900000037','',null,180,45)")
await sync(a);assert.equal(await a.locator(profile).count(),1)
assert.match(await a.innerText(profile),/1 lịch/)
await db.exec("reset role; update teehee.visits set day=(now() at time zone 'Asia/Ho_Chi_Minh')::date;set role anon")
await sync(b)
await b.click('#tabs button:first-child')
for(const stage of ['confirmed','active','done'])await b.click('[data-stage='+stage+']')
await b.click('#quoteSale');await b.click('#settleSale');await b.waitForSelector('#printBill');await b.click('#dismiss')
await b.waitForSelector('#list small:text("Hoàn tất")')
await sync(a);await a.click('#tabs button:nth-child(5)');await a.waitForSelector(profile)
assert.match(await a.innerText(profile),/18 điểm/)
await a.click(profile);await a.click('#deleteCustomer')
await a.waitForSelector('#sheet',{state:'hidden'});await sync(b)
await b.click('#tabs button:nth-child(5)');assert.equal(await b.locator(profile).count(),0)
await b.click('#tabs button:nth-child(2)');await b.click('[data-filter=trash]');await b.click(profile);await b.click('#restoreCustomer')
await b.waitForSelector('#sheet',{state:'hidden'});await sync(a)
assert.match(await a.innerText(profile),/18 điểm/)
assert.deepEqual(errors,[])
console.log('2 contexts + PostgreSQL: add, note, archive, restore, booking, completed membership, points OK')
}finally{await browser.close();await db.close()}
