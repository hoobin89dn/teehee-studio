import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {db,q} from './test-db.mjs'
const browser=await chromium.launch({channel:'chrome'})
const base=process.argv[2]||'http://127.0.0.1:8857/'
const admin=async(p,k='test')=>(await db.query('select teehee_admin($1,$2) as x',[k,JSON.stringify(p)])).rows[0].x
const studio=(cmd,p,k)=>admin({op:'studio',cmd,...p},k)
const username='counter.demo',password='test-only-account'
const login=async()=> (await db.query('select teehee_login($1,$2) as x',[username,password])).rows[0].x.token
const errors=[]
let hireAttempts=0
const saved=p=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('teehee.admin.session.v52')))
async function page(width){
 const p=await browser.newPage({viewport:{width,height:805},reducedMotion:'reduce'})
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',d=>d.accept())
 await p.route('**/rpc/teehee_*',async route=>{
  const op=route.request().url().split('teehee_').pop()
  const body=route.request().postDataJSON()
  try{
   let json
   if(op==='admin'){
    json=await admin(body.p,body.k)
    if(body.p.cmd==='hire'&&++hireAttempts===1)return route.abort('connectionreset')
   }
   else if(op==='login')json={token:await login()}
   else if(op==='menu')json=await q('teehee_menu()')
   else if(op==='busy')json=[]
   else if(op==='logout'){await db.query('select teehee_logout($1)',[body.k]);json={}}
   else throw Error(op)
   await route.fulfill({json})
  }catch(e){errors.push(e.message);await route.fulfill({status:400,json:{message:e.message}})}
 })
 return p
}
try{
 const p=await page(360)
 await p.goto(base+'admin.html?v=52#staff')
 await p.click('#alternate');await p.fill('#key','test');await p.click('#login .primary')
 await p.waitForSelector('[data-do=hire]')
 const owner=await saved(p)
 assert(owner.token!=='test')
 await assert.rejects(admin({op:'read',issue_session:true},owner.token),/denied/)
 await p.reload()
 await p.click('[data-do=hire]')
 assert.deepEqual(await saved(p),owner)
 assert.equal(await p.inputValue('#officeForm [name=role]'),'cashier')
 assert.equal(await p.inputValue('#officeForm [name=kind]'),'desk')
 await p.fill('#officeForm [name=label]','Hà quầy')
 await p.fill('#officeForm [name=username]',username)
 await p.fill('#officeForm [name=password]',password)
 await p.click('#officeForm button.primary')
 await p.waitForSelector('[data-do=access]')
 assert.equal(hireAttempts,2)
 assert.equal(await p.locator('.employee').count(),7)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert.equal((await q('teehee_menu()')).staff.length,6)
 const cash=await page(1280)
 await cash.goto(base+'admin.html?v=52')
 await cash.fill('#username',username);await cash.fill('#key',password);await cash.click('#login button.primary')
 await cash.waitForSelector('[data-pos=walk]')
 const first=await saved(cash)
 await cash.reload()
 await cash.waitForSelector('[data-pos=walk]')
 assert.deepEqual(await saved(cash),first)
 assert.equal(await cash.locator('#tabs button:visible').count(),2)
 assert(await cash.isDisabled('[data-pos=bank]'))
 await cash.click('[data-pos=walk]');await cash.waitForSelector('#sale')
 await cash.click('#dismiss')
 await Promise.all([cash.waitForResponse('**/rpc/teehee_logout'),cash.click('#exit')])
 await cash.reload()
 await cash.waitForSelector('#login')
 assert.equal(await saved(cash),null)
 await assert.rejects(admin({op:'read'},first.token),/denied/)
 const token=await login()
 for(const cmd of ['account','access','hire','bank','disable','wage'])await assert.rejects(studio(cmd,{},token),/restricted/)
 const hire={kind:'nail',label:'Nail 03',lo:540,hi:1200}
 await assert.rejects(studio('hire',{...hire,role:'tech',username,password}),/duplicate_username/)
 assert.equal((await admin({op:'read'})).staff.length,7)
 await p.click('[data-do=access]')
 await p.selectOption('#officeForm [name=role]','manager')
 await p.click('#officeForm button.primary')
 await p.waitForSelector('.staffAccess b:text("Quản lý")')
 await assert.rejects(admin({op:'read'},token),/denied/)
 assert.equal((await admin({op:'read'},await login())).access,'manager')
 await p.click('[data-do=disable]');await p.waitForSelector('[data-do=enable]')
 assert.equal(await login(),undefined)
 await p.click('[data-do=enable]');await p.waitForSelector('[data-do=disable]')
 assert(await login())
 await studio('hire',{...hire,role:'none'})
 await studio('account',{worker:8,username:'nail03',role:'tech',password})
 const client=await page(375)
 await client.goto(base+'?v=52#nails',{waitUntil:'domcontentloaded'})
 await client.click('#careRows [data-id="54"]')
 await client.click('#choose');await client.click('#nextStep')
 await client.click('#staffChoice summary')
 const sel='[data-service="54"]'
 assert.equal(await client.locator(sel+' option').count(),4)
 await client.selectOption(sel,'8')
 await client.click('[data-time="540"]');await client.click('#nextStep')
 assert.match(await client.innerText('#review'),/Nail 03/)
 assert.deepEqual(errors,[])
 console.log('Hire, duplicate rollback, cashier, role changes, lock, new technician booking OK')
}finally{await browser.close();await db.close()}
