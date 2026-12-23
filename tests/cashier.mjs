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
 await page.goto((process.argv[2]||'http://localhost:8857/')+'admin.html?v=42')
 await page.click('#alternate');await page.fill('#key','test');await page.click('#login .primary')
 await page.click('#tabs button:nth-child(2)')
 return page
}
const page=await start(375)
const click=s=>page.click(s),fill=(s,v)=>page.fill(s,v)
await click('#tabs button:last-child')
await click('[data-pos=bank]')
await page.selectOption('[name=bin]','970436')
await fill('[name=account]','00123456789')
await fill('[name=recipient]','TEST ONLY')
await click('#bankForm button.primary')
await click('[data-pos=walk]')
await page.selectOption('#salePick','0')
await click('#extra');await fill('.saleItem:last-child input:first-child','Đính đá')
await fill('.saleItem:last-child input[type=number]','50000')
await fill('[name=discount]','30000')
await page.selectOption('[name=method]','transfer')
await click('#quoteSale')
const {PNG}=await import('pngjs'),{default:jsQR}=await import('jsqr')
const png=PNG.sync.read(await page.locator('#payQR svg').screenshot())
const data=jsQR(new Uint8ClampedArray(png.data),png.width,png.height).data
assert(data.includes('0006970436011100123456789'))
assert(data.includes('5406200000'))
assert.match(data,/QRIBFTTA530370454062000005802VN62180814TH[A-F0-9]{12}6304[A-F0-9]{4}$/)
assert.equal(await page.evaluate(()=>vietQR('970436','00123456789',200000,'TEST').endsWith('42CE')),true)
await click('#settleSale')
await page.waitForSelector('#printBill')
assert.match(await page.innerText('.slip'),/200.000/)
await click('#dismiss')
await click('.saleRow')
await page.waitForSelector('#printBill')
await click('#dismiss')
await click('#tabs button:nth-child(4)')
await click('[data-filter=nail]')
assert.equal(await page.locator('.serviceBlock').count(),3)
for(const [group,n] of [['color',46],['foot',5],['hand',5]]){
 await click('[data-group='+group+'] img')
 assert.equal(await page.locator('[data-edit]').count(),n)
 if(group==='color'){
  await click('[data-gel=shine]')
  assert(await page.locator('[data-edit]').count()>0)
  assert(await page.locator('[data-edit]').count()<46)
 }
}
await click('#create')
assert.equal(await page.inputValue('[name=nail_section]'),'hand')
await fill('#edit [name=label]','Dưỡng tay')
await fill('#edit [name=photo]','https://example.org/care.jpg')
await click('#edit .primary')
await page.waitForSelector('#sheet',{state:'hidden'})
assert.equal((await q('teehee_menu()')).catalog.at(-1).nail_section,'hand')
await click('[data-edit="62"]')
await page.selectOption('[name=nail_section]','foot')
await click('#edit .primary')
await page.waitForSelector('#sheet',{state:'hidden'})
assert.equal((await q('teehee_menu()')).catalog.at(-1).nail_section,'foot')
assert.equal(await page.locator('[data-edit]').count(),6)
await click('[data-group=color]')
await click('[data-edit="0"]')
let bytes
await page.route('**/functions/v1/service-photo',async r=>{
 bytes=r.request().postDataBuffer()
 await r.fulfill({json:{url:'https://example.org/image.jpg'}})
})
await page.setInputFiles('#uploadPhoto','look0.jpg')
await page.waitForSelector('#photoStatus:text("KB")')
await click('#edit .primary')
await page.waitForSelector('#sheet',{state:'hidden'})
assert(bytes?.length<512000&&bytes[0]===255&&bytes[1]===216)
assert.equal((await q("teehee_menu()")).catalog[0].photo,'https://example.org/image.jpg')
assert.deepEqual(errors,[])
console.log('Cashier, QR decoded, invoice and image upload with local DB OK')
}finally{await browser.close();await db.close()}
