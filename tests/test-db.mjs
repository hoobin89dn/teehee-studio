import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto'
const db=new PGlite({extensions:{pgcrypto}})
await db.exec('create schema extensions;create extension pgcrypto with schema extensions;')
const migrations=Array.from({length:22},(_,i)=>i+1===17?"":readFileSync('supabase/migrations/'+String(i+1).padStart(3,'0')+'.sql','utf8'))
await db.exec('create role anon;create role authenticated;'+migrations.join('\n')+"insert into teehee.logins(username,hash) values('demo',extensions.crypt('sample',extensions.gen_salt('bf',4)));insert into teehee.owners values(sha256(convert_to('test','UTF8')));set role anon;")
const q=async s=>(await db.query("select "+s+" as x")).rows[0]?.x
export {db,q}
