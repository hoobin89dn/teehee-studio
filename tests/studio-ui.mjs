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
 await page.goto((process.argv[2]||'http://localhost:8857/')+'admin.html?v=50')
 await page.click('#alternate');await page.fill('#key','test');await page.click('#login .primary')
 await page.click('#tabs button:nth-child(2)')
 return page
}
for(const width of [375,1280]){
 const page=await start(width)
 const click=s=>page.click(s),fill=(s,v)=>page.fill(s,v)
 for(const name of ['board','team','care','setup','report','stock']){
  await click('[data-do=module][data-ref='+name+']')
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name)
  if(name==='board')await page.screenshot({path:'/tmp/board'+width+'.png'})
 }
 await click('[data-do=stock]')
 await fill('#officeForm [name=label]','Gel A')
 await fill('#officeForm [name=amount]','4')
 await click('#officeForm .primary')
 await page.waitForSelector('[data-do=use]')
 await click('[data-ref=setup]')
 await click('[data-do=shade]')
 await page.selectOption('#shadeRule >> xpath=../label/select','0')
 await fill('#shadeRule input','20')
 await click('#officeForm .primary')
 await page.waitForSelector('#sheet',{state:'hidden'})
 await click('[data-ref=board]')
 await click('[data-do=reserve]')
 await fill('#officeForm [name=customer]','Demo')
 await fill('#officeForm [name=phone]','0900000000')
 const day=await q('(current_date+'+(width===375?2:3)+')::text')
 await fill('#officeForm [name=day]',day)
 await click('#officeForm .primary')
 await page.waitForSelector('#sheet',{state:'hidden'})
 await fill('#day',day)
 await page.locator('#day').dispatchEvent('change')
 await click('.event5')
 await click('#inside [data-do=move]')
 await click('#dismiss')
 await page.close()
}
assert.deepEqual(errors,[])
console.log('Admin modules, shade, stock, calendar OK')
}finally{await browser.close();await db.close()}
