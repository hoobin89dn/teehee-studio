import assert from 'node:assert/strict'
import {db,q} from './test-db.mjs'
const sql=async(s,...args)=>(await db.query('select '+s+' as result',args)).rows[0].result
const admin=(p,k='test')=>sql('teehee_admin($1,$2::jsonb)',k,JSON.stringify(p))
const studio=(cmd,p={},k)=>admin({op:'studio',cmd,...p},k)
try{
// PGlite does not enforce the hosted API's safeupdate guard.
const updates=await db.query(`select (regexp_matches(prosrc,'update teehee[.]studio set [^;]+','gi'))[1] as stmt
 from pg_proc where pronamespace='teehee'::regnamespace`)
assert(updates.rows.length>=5)
for(const {stmt} of updates.rows)assert.match(stmt,/where teehee\.studio\.id is true$/i)
const day=await q('(current_date+2)::text'),phone='0900000000',password='long test pass 55'
await studio('account',{username:'nail01',role:'tech',worker:1,password})
const {token}=await sql('teehee_login($1,$2)','nail01',password)
assert(token)
await assert.rejects(studio('bank',{amount:0},token),/restricted/)
await studio('in',{},token)
await studio('out',{},token)
await studio('stock',{label:'Gel',amount:3})
await assert.rejects(studio('stock',{label:'Gel',amount:-4}),/stock/)
await studio('shift',{day,worker:1,lo:570,hi:1170})
const st=await studio('block',{day,worker:1,lo:630,hi:660,label:'Break'})
const block=st.ops.find(o=>o.kind==='block')
assert(block)
await studio('shade',{id:0,amount:20})
await studio('bundle',{ids:[54,59],amount:10,label:'Nails'})
const plan=(t,workers,expected)=>sql("teehee_plan($1,$2,array[54,59],$3,'Demo',$4,'',null,$5,45,$6)",day,t,workers,phone,expected,JSON.stringify({parallel:true,colors:{54:0},memo:'Hello'}))
await assert.rejects(plan(540,[1,2],288),/shift/)
await assert.rejects(plan(600,[1,2],288),{code:'23505'})
await studio('unblock',{id:block.id})
await assert.rejects(plan(600,[1,1],288),{code:'23505'})
await assert.rejects(plan(600,[1,2],289),/menu_changed/)
const r=await plan(600,[1,2],288)
const tech=await admin({op:'read'},token)
assert.equal(tech.visits[0].phone,'')
assert(!tech.customers&&!tech.members&&!tech.rewards)
assert.deepEqual(tech.details[r.code].offsets_min,[0,0])
await studio('disable',{username:'nail01'})
await assert.rejects(admin({op:'read'},token),/denied/)
let state=await admin({op:'read'})
state=await studio('reserve',{id:r.code,day,lo:690,workers:[2,1],revision:state.activity[r.code].revision})
assert.equal(state.visits[0].start_at,690)
await studio('deposit',{id:r.code,amount:50})
await assert.rejects(q("teehee_cancel('"+r.manage+"')"),/deposit_locked/)
await studio('refund',{id:r.code,amount:50})
await studio('reserve',{customer:'Test',phone,day,lo:780,workers:[2],ids:[52],duration:15,total:30})
await studio('commission',{worker:1,label:'59',amount:10})
await db.exec("reset role; alter table teehee.visits disable trigger protect_paid;update teehee.visits set day=(now() at time zone 'Asia/Ho_Chi_Minh')::date where id='"+r.code+"';alter table teehee.visits enable trigger protect_paid;set role anon")
state=await studio('deposit',{id:r.code,amount:50})
for(const stage of ['confirmed','active']){
 const v=state.visits.find(v=>v.id===r.code)
 state=await admin({op:'stage',id:v.id,prior:v.stage,stage,day:v.day,start:v.start_at})
}
const sale={visit:r.code,method:'cash',receipt:'9dc4afe3-6ffd-409e-bbbc-a630d5a6bad0',lines:[],revision:state.activity[r.code].revision}
assert.equal((await admin({...sale,op:'quote'})).deposit,50)
state=await admin({...sale,op:'settle',deposit:50,expected:288})
assert.equal(state.ops.find(o=>o.kind==='earned').amount,13.5)
assert(await sql("teehee_review($1,5,'ok')",r.manage))
await studio('prefs',{phone,birthday:await q("(now() at time zone 'Asia/Ho_Chi_Minh')::date::text"),optin:true})
state=await studio('campaign',{amount:30})
assert.equal(state.rewards.length,1)
assert.equal((await studio('campaign',{amount:30})).rewards.length,1)
const bill=state.receipts[0]
const edit={op:'receipt_edit',receipt:bill.id,revision:bill.revision,lines:bill.lines,customer:'Tên đúng',discount:48,method:'transfer',reason:'Sai tiền'}
await assert.rejects(admin(edit,token),/restricted/)
await assert.rejects(admin({...edit,discount:250}),/sale_invalid/)
state=await admin(edit)
assert.equal(state.receipts[0].total,240)
assert.equal(state.ops.find(o=>o.kind==='earned').amount,11.25)
await assert.rejects(admin(edit),/receipt_changed/)
state=await admin({...edit,revision:state.receipts[0].revision,op:'receipt_delete'})
assert.equal(state.receipts.length,0)
assert.equal(state.visits.find(v=>v.id===bill.visit).stage,'active')
assert.equal(state.visits.find(v=>v.id===bill.visit).total,288)
assert.equal(state.details[bill.visit].paid,50)
assert(!state.ops.some(o=>o.kind==='earned'))
const walk={op:'settle',receipt:crypto.randomUUID(),phone,customer:'Khách mới',lines:[{label:'Gel',price:100}],method:'cash',discount:0,expected:100}
state=await admin(walk)
const walkBill=state.receipts[0]
state=await admin({...edit,receipt:walkBill.id,revision:walkBill.revision,lines:walk.lines,discount:10})
assert.equal(state.visits.find(v=>v.id===walkBill.visit).total,90)
state=await admin({...edit,receipt:walkBill.id,revision:state.receipts[0].revision,op:'receipt_delete'})
assert(!state.visits.some(v=>v.id===walkBill.visit))
await assert.rejects(admin(walk),/receipt_changed/)
for(const role of ['cashier','manager']){
 await studio('hire',{role,kind:'desk',lo:540,hi:1200,username:role,label:role,password})
 const user=await sql('teehee_login($1,$2)',role,password)
 for(const op of ['receipt_edit','receipt_delete'])await assert.rejects(admin({...edit,op},user.token),/restricted/)
}
const promo={...walk,receipt:crypto.randomUUID(),voucher:'TEEHEE',expected:95}
state=await admin(promo)
const voucherBill=state.receipts[0]
const change={...edit,receipt:promo.receipt,revision:voucherBill.revision,lines:promo.lines}
await assert.rejects(admin(change),/receipt_voucher/)
state=await admin({...change,discount:5})
assert.equal(state.receipts[0].total,95)
const stones={label:'Đính đá',qty:4,rate:5,price:20}
const multi={...walk,receipt:crypto.randomUUID(),lines:[stones],expected:20}
for(const qty of [0,-1,2.5,5,null,100000]){
 await assert.rejects(admin({...multi,op:'quote',lines:[{...stones,qty}]}),/sale_invalid/)
}
assert.deepEqual((await admin({...multi,op:'quote'})).lines,[stones])
state=await admin(multi)
const saved=state.receipts.find(b=>b.id===multi.receipt)
assert.deepEqual(saved.lines,[stones])
const fix={...edit,receipt:saved.id,revision:saved.revision,discount:0,lines:[{...stones,qty:6}]}
await assert.rejects(admin(fix),/sale_invalid/)
fix.lines[0].price=30
state=await admin(fix)
assert.deepEqual(state.receipts.find(b=>b.id===saved.id).lines,fix.lines)
console.log('Operations, role gates, shift, parallel, shade, deposit, commission, review, campaign OK')
}finally{await db.close()}
