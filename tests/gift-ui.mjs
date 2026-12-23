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
 await page.goto((process.argv[2]||'http://localhost:8857/')+'admin.html?v=38')
 await page.click('#alternate');await page.fill('#key','test');await page.click('#login .primary')
 await page.click('#tabs button:nth-child(2)')
 return page
}
const a=await start(360)
const profile='[data-profile="0900000037"]'
await a.click('#create')
await a.fill('[name=customer]','Đặng Hà');await a.fill('[name=tel]','+84 900 000 037')
await a.fill('[name=note]','Khách thử');await a.click('#newCustomer button')
await a.waitForSelector(profile)
await a.click(profile)
await a.selectOption('#level','Kim cương')
await a.click('#saveLevel')
await a.waitForSelector('.club-card')
assert.match(await a.innerText('.club-card'),/Kim cương/)
const pass=await a.getAttribute('[data-copy]','data-copy')
await a.click('#give')
await a.fill('[name=code]','CHAOBAN')
await a.selectOption('[name=kind]','percent')
await a.fill('[name=value]','20')
assert(await a.evaluate(()=>document.querySelector('dialog').scrollWidth<=innerWidth))
await a.click('#gift .primary')
await a.waitForSelector('[data-copy="TV-CHAOBAN"]')
const b=await browser.newPage({viewport:{width:360,height:790}})
b.setDefaultTimeout(7000)
b.on('pageerror',e=>errors.push(e.message))
await b.route('**/rpc/teehee_*',async route=>{
 const op=route.request().url().split('teehee_').pop()
 const body=route.request().postDataJSON()
 const args={menu:[],busy:['d'],offer:['promo'],card:['pass'],book:['d','t','ids','staff_ids','client_name','client_phone','promo','manage','expected','minutes']}[op]
 if(!args)return route.abort()
 const sql='select teehee_'+op+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as data'
 if(op==='busy')return route.fulfill({json:[]})
 try{
  const result=await db.query(sql,args.map(k=>body[k]))
  await route.fulfill({json:result.rows[0].data})
 }catch(e){errors.push(e.message);await route.fulfill({status:400,json:{message:e.message}})}
})
await b.goto((process.argv[2]||'http://localhost:8857/')+'?v=38#club')
await b.fill('#cardPass',pass)
await b.click('#lookup')
await b.waitForSelector('#clubResult button')
assert.match(await b.innerText('#clubResult'),/Kim cương/)
await b.click('#clubResult button')
await b.click("#bookSections [data-section=color]")
await b.click('[data-pick="0"]')
await b.click('#nextStep');await b.click('#times button');await b.click('#nextStep')
assert.match(await b.innerText('#total'),/144.000/)
await b.fill('#coupon','');await b.fill('#coupon','tv-chaoban')
await b.waitForSelector('#total strong:text("144.000")')
await b.fill('#client','Demo');await b.fill('#phone','0900000037')
await b.click('#confirm');await b.waitForSelector('#title:text("Đã đặt lịch")')
assert.equal((await q("teehee_admin('test','{\"op\":\"read\"}')")).visits[0].total,144)
assert.deepEqual(errors,[])
console.log('UI: walk-in, rank, voucher, client card, checkout 180k -> 144k OK')
}finally{await browser.close();await db.close()}
