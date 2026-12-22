import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
await db.exec('create role anon;create role authenticated;'+readFileSync('supabase/migrations/001.sql','utf8')+readFileSync('supabase/migrations/002.sql','utf8')+'set role anon;')
const q=async s=>(await db.query("select "+s+" as x")).rows[0]?.x
const res=(t,w=1,m='null')=>q("teehee_reserve(current_date+2,"+t+",array[0,46,47],array["+w+",3,5],'Demo','0900000000','',"+m+")")
const a=await res(540);assert.equal(a.total,671)
await assert.rejects(res(570),{code:'23505'})
await assert.rejects(res(540,2),{code:'23505'})
await assert.rejects(res(1080))
await assert.rejects(db.query('select * from teehee.visits'))
const moved=await res(750,2,"'"+a.manage+"'");assert.equal(moved.code,a.code)
await res(540)
await assert.rejects(res(540,2,"'"+a.manage+"'"))
assert.equal(await q('(select count(*) from teehee_busy(current_date+2))'),6)
assert(await q("teehee_cancel('"+a.manage+"')"))
assert.equal(await q('(select count(*) from teehee_busy(current_date+2))'),3)
console.log('PostgreSQL tests passed')
await db.close()
