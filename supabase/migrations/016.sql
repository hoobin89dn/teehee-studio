-- Membership QR uses a separate opaque lookup ID, never the customer's secret card.
alter table teehee.cards add scan_id uuid unique not null default gen_random_uuid();
create or replace function public.teehee_card(pass text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('scan_id',c.scan_id,'earned',earned,'balance',balance,'visits',visits,'tier_override',m.tier_override,
 'codes',coalesce((select jsonb_agg(code order by issued desc) from teehee.rewards r
 where r.phone=m.phone and r.visit is null and not revoked and (expires is null or expires>=(now() at time zone 'Asia/Ho_Chi_Minh')::date)),'[]'),
 'offers',coalesce((select jsonb_agg(public.teehee_offer(code)) from teehee.rewards r
 where r.phone=m.phone and manual and r.visit is null and not revoked and (expires is null or expires>=(now() at time zone 'Asia/Ho_Chi_Minh')::date)),'[]'))
 from teehee.members m join teehee.cards c using(phone) where c.card=upper(trim(pass))
$$;
create table teehee.campaigns(phone text,occasion text,issued date,primary key(phone,occasion));
alter table teehee.campaigns enable row level security;
revoke all on teehee.campaigns from public,anon,authenticated;
create function teehee.run_campaigns() returns int language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date; val int; n int;
begin
 select amount into val from teehee.ops where kind='campaign' order by created desc limit 1;
 if coalesce(val,0)<=0 then return 0; end if;
 with due as (
  select p.phone,case when to_char(p.birthday,'MMDD')=to_char(d,'MMDD') then 'birthday-'||extract(year from d)
    when max(v.day)<=d-45 and not exists(select from teehee.visits f where f.phone=p.phone and not cancelled and f.stage<>'done' and f.day>=d) then 'return-'||max(v.day) end occasion
  from teehee.preferences p join teehee.cards using(phone) join teehee.customers u using(phone)
  left join teehee.visits v on v.phone=p.phone and not v.cancelled and v.stage='done'
  where p.opt_in and u.archived is null group by p.phone,p.birthday
 ),issued as (
  insert into teehee.campaigns select phone,occasion,d from due where occasion is not null
  and not exists(select from teehee.campaigns h where h.phone=due.phone and h.issued>d-14)
  on conflict do nothing returning phone
 )
 insert into teehee.rewards(phone,code,manual,value,minimum,expires)
 select phone,'TV-'||upper(encode(extensions.gen_random_bytes(8),'hex')),true,val,0,d+13 from issued;
 get diagnostics n=row_count;
 if n>0 then
  update teehee.studio set rev=gen_random_uuid();
  insert into teehee.accounts_log(actor,action,ref) values('TeeHee','auto voucher',n::text);
 end if;
 return n;
end $$;
revoke all on function teehee.run_campaigns() from public,anon,authenticated;

-- One authenticated boundary for the studio. Do not expose legacy handlers.
alter function public.teehee_admin(text,jsonb) rename to teehee_admin43;
alter function public.teehee_admin43(text,jsonb) set schema teehee;
revoke all on function teehee.teehee_admin43(text,jsonb) from public,anon,authenticated;

create function public.teehee_admin(k text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor_name text; lvl text; sid int; op text:=p->>'op'; cmd text:=p->>'cmd'; data jsonb; payload jsonb; result jsonb;
 d date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date; date0 date; who int; val numeric; item text; rec uuid;
 a int; b int; z int; v teehee.visits; x teehee.details; ref text; cfg jsonb; arr int[]; current_rate jsonb; sum_price numeric;
begin
 select coalesce(o.actor,'owner-key'),coalesce(l.access_level,'owner'),l.staff_id into actor_name,lvl,sid
 from teehee.owners o left join teehee.logins l on l.username=o.actor where digest=sha256(convert_to(k,'UTF8'))
 and (expires is null or expires>clock_timestamp()) and coalesce(l.enabled,true);
 if not found or op is null then raise exception 'denied' using errcode='42501'; end if;
 if lvl='tech' and op not in ('sync','read','studio') then raise exception 'restricted'; end if;
 if lvl='cashier' and op not in ('sync','read','studio','quote','settle','stage','seen','reminded','unmark','alerts') then raise exception 'restricted'; end if;
 if op='studio' then
  if cmd is null or (lvl='tech' and cmd not in ('in','out','shift','password')) or
   (lvl='cashier' and cmd not in ('in','out','shift','reserve','deposit','tip','password')) or
   (lvl<>'owner' and cmd in ('account','disable','bank','wage','commission','brand','campaign')) then raise exception 'restricted'; end if;
  date0:=coalesce((p->>'day')::date,d);
  who:=case when lvl in ('cashier','tech') and cmd in ('in','out','shift') then sid else (p->>'worker')::int end;
  val:=coalesce((p->>'amount')::numeric,0);
  item:=left(trim(coalesce(p->>'label','')),100);
  ref:=left(coalesce(p->>'id',p->>'username',who::text,item),80);
  a:=(p->>'lo')::int; b:=(p->>'hi')::int;
  if cmd in ('stock','expense','wage','tip','commission','minimum','campaign') and val::text in ('NaN','Infinity','-Infinity') then raise exception 'invalid'; end if;
  if cmd='account' then
   if not coalesce((p->>'username') ~ '^[a-z0-9_.-]{3,32}$' and p->>'role' in ('tech','manager','cashier') and who is not null and
     length(p->>'password')>=12 and octet_length(p->>'password')<=72,false) then raise exception 'invalid_account'; end if;
   insert into teehee.logins as l(username,hash,access_level,staff_id)
   values(p->>'username',extensions.crypt(p->>'password',extensions.gen_salt('bf',10)),p->>'role',who)
   on conflict(username) do update set hash=excluded.hash,staff_id=excluded.staff_id,access_level=excluded.access_level,enabled=true,failures=0,locked_until=null where l.access_level<>'owner';
   if not found then raise exception 'restricted'; end if;
   delete from teehee.owners where actor=p->>'username';
  elsif cmd='disable' then
   update teehee.logins set enabled=false where username=p->>'username' and access_level<>'owner';
   if not found then raise exception 'restricted'; end if;
   delete from teehee.owners where actor=p->>'username';
  elsif cmd='password' then
   if length(coalesce(p->>'password',''))<12 or octet_length(p->>'password')>72 then raise exception 'invalid_account'; end if;
   update teehee.logins set hash=extensions.crypt(p->>'password',extensions.gen_salt('bf',10))
    where username=actor_name and hash=extensions.crypt(p->>'prior',hash);
   if not found then raise exception 'invalid_account'; end if;
   delete from teehee.owners where actor=actor_name and digest<>sha256(convert_to(k,'UTF8'));
  elsif cmd='bank' then
   if val<>0 and not coalesce(val between 1 and 10000 and val=trunc(val) and p->>'bin' ~ '^[0-9]{6}$' and p->>'account' ~ '^[0-9]{4,19}$' and item<>'',false) then raise exception 'invalid'; end if;
   update teehee.studio set bank=case when val=0 then '{}'::jsonb else jsonb_build_object('bin',p->>'bin','account',p->>'account','recipient',item,'amount',val) end;
  elsif cmd='brand' then
   update teehee.studio set brand=jsonb_build_object('logo',left(p->>'logo',250),'banner',left(p->>'banner',250),'info',left(p->>'info',240),'promo',left(p->>'promo',180));
  elsif cmd='bundle' then
   arr:=array(select distinct value::int from jsonb_array_elements_text(p->'ids'));
   if cardinality(arr)<2 or (select count(*) from teehee.catalog where id=any(arr))<>cardinality(arr) then raise exception 'invalid'; end if;
   insert into teehee.bundles(label,ids,rate) values(item,arr,val);
  elsif cmd='unbundle' then delete from teehee.bundles where id=(p->>'id')::uuid;
  elsif cmd='shade' then
   update teehee.catalog set shade_fee=val,accepts_color=nail_section is not null and coalesce((p->>'accepts')::boolean,false) where id=(p->>'id')::int and kind='nail';
  elsif cmd='reserve' then
   rec:=(p->>'id')::uuid;
   if rec is not null then
    select * into strict v from teehee.visits where id=rec and not cancelled and stage in ('pending','confirmed') for update;
    if not exists(select from teehee.activity where visit=rec and revision::text=p->>'revision') then raise exception 'stale'; end if;
    select * into x from teehee.details where visit=rec;
    arr:=v.services;
   else arr:=array(select value::int from jsonb_array_elements_text(p->'ids')); end if;
   result:=public.teehee_plan(date0,a,arr,array(select value::int from jsonb_array_elements_text(p->'workers')),
     coalesce(v.customer,p->>'customer'),coalesce(v.phone,p->>'phone'),coalesce((select code from teehee.rewards where visit=rec),''),
     v.secret,coalesce(v.total,(p->>'total')::int),coalesce(v.duration,(p->>'duration')::int),
     jsonb_build_object('parallel',x.parallel,'colors',x.colors,'memo',coalesce(x.memo,p->>'memo'),'photo',x.photo));
   ref:=result->>'code';
  elsif cmd in ('deposit','refund') then
   select * into strict v from teehee.visits where id=(p->>'id')::uuid and stage<>'done' and not cancelled for update;
   if val<0 or val>v.total or val<>trunc(val) then raise exception 'invalid'; end if;
   insert into teehee.details(visit,offsets_min) values(v.id,'{}') on conflict do nothing;
   update teehee.details set paid=case when cmd='refund' then 0 else val end where visit=v.id and
   ((cmd='deposit' and paid=0 and val>0) or (cmd='refund' and val=paid and paid>0));
   if not found then raise exception 'stale'; end if;
   insert into teehee.ops(kind,day,label,amount) values(cmd,d,v.id::text,val);
  elsif cmd in ('block','shift') then
   perform 1 from teehee.staff where id=who and a>=lo and b<=hi and a<b and a%5=0 and b%5=0 for update;
   if not found or date0<d then raise exception 'shift'; end if;
   if cmd='shift' then
    if exists(select from teehee.occupied where worker=who and day=date0 and (tick<a or tick>=b)) then raise exception 'shift'; end if;
    delete from teehee.ops where kind='shift' and worker=who and day=date0;
   end if;
   insert into teehee.ops(kind,day,worker,label,info) values(cmd,date0,who,item,jsonb_build_object('lo',a,'hi',b)) returning id into rec;
   if cmd='block' then insert into teehee.occupied(block,worker,day,tick) select rec,who,date0,j from generate_series(a,b-5,5) j; end if;
  elsif cmd='unblock' then delete from teehee.ops where id=(p->>'id')::uuid and kind in ('block','shift');
  elsif cmd in ('in','out','tip','wage','commission','expense','stock','minimum','campaign') then
   if abs(val)>100000000 or (val<0 and cmd<>'stock') or (cmd in ('in','out','tip','wage','commission') and who is null)
    or (cmd in ('expense','stock','minimum') and item='') or (cmd='commission' and (val>100 or not exists(select from teehee.catalog where id=item::int))) then raise exception 'invalid'; end if;
   if cmd='stock' then
    perform pg_advisory_xact_lock(hashtext(item));
    if coalesce((select sum(amount) from teehee.ops where kind='stock' and label=item),0)+val<0 then raise exception 'stock'; end if;
   end if;
   if cmd in ('in','out') then
    date0:=d; val:=0;
    if cmd='out' and not exists(select from teehee.ops where kind='in' and worker=who and day=d) then raise exception 'shift'; end if;
   end if;
   if cmd='campaign' and (val>10000 or val<>trunc(val)) then raise exception 'invalid'; end if;
   insert into teehee.ops(kind,day,worker,label,amount) values(cmd,date0,who,item,val);
  elsif cmd='prefs' then
   insert into teehee.preferences(phone,birthday,likes,staff,opt_in)
   values(p->>'phone',nullif(p->>'birthday','')::date,left(p->>'likes',400),who,coalesce((p->>'optin')::boolean,false))
   on conflict(phone) do update set birthday=excluded.birthday,likes=excluded.likes,staff=excluded.staff,opt_in=excluded.opt_in;
  elsif cmd='album' then
   if not coalesce(teehee.valid_photo(p->>'photo'),false) then raise exception 'photo'; end if;
   insert into teehee.album(phone,photo) values(p->>'phone',p->>'photo');
  elsif cmd='remove_photo' then delete from teehee.album where id=(p->>'id')::uuid;
  elsif cmd='photos' then
   return coalesce((select jsonb_agg(pic) from (
    select id,photo,created from teehee.album where phone=p->>'phone'
    union all select null::uuid,e.photo,vv.created_at from teehee.details e join teehee.visits vv on vv.id=e.visit where vv.phone=p->>'phone' and e.photo is not null
   ) pic),'[]');
  else raise exception 'invalid'; end if;
  payload:='{"op":"read"}';
 else payload:=p; end if;
 if op in ('quote','settle') and p->>'visit' is not null then
  select * into v from teehee.visits where id=(p->>'visit')::uuid for update;
  select * into x from teehee.details where visit=v.id;
  if op='settle' and coalesce(x.paid,0)<>coalesce((p->>'deposit')::int,0) then raise exception 'sale_changed'; end if;
 end if;
 if lvl='owner' and op='studio' and cmd in ('prefs','campaign') then perform teehee.run_campaigns(); end if;
 data:=teehee.teehee_admin43(k,payload);
 if op='quote' then
  if coalesce(x.paid,0)>(data->>'total')::int then raise exception 'sale_invalid'; end if;
  return data||jsonb_build_object('deposit',coalesce(x.paid,0));
 end if;
 if op in ('alerts','upload_check') then return data; end if;
 if op='settle' and v.id is not null then
  if coalesce(x.paid,0)>(p->>'expected')::int then raise exception 'sale_invalid'; end if;
  select sum(price) into sum_price from teehee.catalog where id=any(v.services);
  for z in 1..cardinality(v.services) loop
   select amount into val from teehee.ops o where o.kind='commission' and o.worker=v.workers[z] and o.label=v.services[z]::text and day<=d order by day desc,created desc limit 1;
   if val>0 then
    insert into teehee.ops(kind,day,worker,label,amount) select 'earned',d,v.workers[z],v.id::text,
     round(val*(p->>'expected')::numeric*coalesce(x.prices[z],price)/nullif(coalesce((select sum(j) from unnest(x.prices) j),sum_price),0)/100,3)
     from teehee.catalog where id=v.services[z];
   end if;
  end loop;
 end if;
 if op not in ('read','sync') then
  insert into teehee.accounts_log(actor,action,ref) values(actor_name,case when op='studio' then cmd else op end,coalesce(ref,p->>'id',p->>'visit'));
  update teehee.studio set rev=gen_random_uuid();
 end if;
 data:=data||jsonb_build_object('version',(data->>'version')||':'||(select rev::text from teehee.studio));
 if op='sync' then
  if lvl='tech' then data:=data||'{"alerts":[]}'; end if;
  return data;
 end if;
 if lvl='tech' then
  data:=jsonb_build_object('visits',coalesce((select jsonb_agg(j-'phone'-'total'||'{"phone":"","total":0}') from jsonb_array_elements(data->'visits') j where j->'workers' @> jsonb_build_array(sid)),'[]'),
   'staff',data->'staff','catalog',data->'catalog','version',data->'version','activity','{}'::jsonb,'receipts','[]'::jsonb);
 elsif lvl='cashier' then
  data:=data-'members'-'customers'-'notes'-'rewards';
 end if;
 return data||jsonb_build_object('access',lvl,'staffId',sid,'actor',actor_name,
 'settings',public.teehee_menu()-'catalog'-'staff',
 'details',coalesce((select jsonb_object_agg(e.visit,to_jsonb(e)-'photo'||jsonb_build_object('has_photo',e.photo is not null))
 from teehee.details e join teehee.visits vv on vv.id=e.visit where lvl<>'tech' or sid=any(vv.workers)),'{}'),
 'ops',coalesce((select jsonb_agg(o order by created desc) from teehee.ops o where lvl in ('owner','manager') or (o.worker=sid and kind in ('shift','block','in','out','tip')) or (lvl='cashier' and kind in ('deposit','refund'))),'[]'),
 'scan',case when lvl in ('owner','manager') then coalesce((select jsonb_object_agg(scan_id::text,phone) from teehee.cards),'{}') else '{}' end,
 'prefs',case when lvl in ('owner','manager') then coalesce((select jsonb_object_agg(phone,r) from teehee.preferences r),'{}') else '{}' end,
 'accounts',case when lvl='owner' then coalesce((select jsonb_agg(to_jsonb(l)-'hash') from teehee.logins l),'[]') else '[]' end,
 'history',case when lvl='owner' then coalesce((select jsonb_agg(r) from (select * from teehee.accounts_log order by id desc limit 100) r),'[]') else '[]' end);
end $$;
revoke all on function public.teehee_admin(text,jsonb) from public;
grant execute on function public.teehee_admin(text,jsonb) to anon,authenticated;
