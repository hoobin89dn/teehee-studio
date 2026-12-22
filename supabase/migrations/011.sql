create or replace function teehee.limit_visits() returns trigger language plpgsql set search_path='' as $$
begin
 if new.cancelled or new.stage='done' then return new; end if;
 perform pg_advisory_xact_lock(hashtext(new.phone));
 if (select count(*) from teehee.visits where phone=new.phone and id<>new.id and not cancelled and stage<>'done' and day+start_at*interval '1 minute'>now() at time zone 'Asia/Ho_Chi_Minh')>=3 then
  raise exception 'too_many_visits';
 end if;
 return new;
end $$;
create table teehee.receipts(
 id uuid primary key, visit uuid unique references teehee.visits(id),
 paid_at timestamptz not null default clock_timestamp(),
 customer text not null, phone text,
 method text not null check(method in ('cash','transfer')),
 lines jsonb not null, discount int not null, voucher text,
 total int not null check(total>=0), walk_in boolean not null
);
alter table teehee.receipts enable row level security;
revoke all on teehee.receipts from public,anon,authenticated;
create index receipts_paid on teehee.receipts(paid_at);
-- Quote and settlement share validation. Prices are in thousands of VND.
create function teehee.sale(p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
 rid uuid:=(p->>'receipt')::uuid; vid uuid:=(p->>'visit')::uuid;
 settle boolean:=p->>'op'='settle'; walk boolean:=vid is null;
 v teehee.visits; gift teehee.rewards; item jsonb; lines jsonb:='[]';
 name text:=coalesce(nullif(trim(p->>'customer'),''),'Khách lẻ');
 tel text:=nullif(p->>'phone',''); method text:=p->>'method';
 promo text:=nullif(upper(trim(p->>'voucher')),''); amount int:=0; price int;
 reduction int:=coalesce((p->>'discount')::int,0); saving int:=0;
 local_time timestamp:=clock_timestamp() at time zone 'Asia/Ho_Chi_Minh';
begin
 if rid is null or method is null or method not in ('cash','transfer') or
    jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines')>30
    then raise exception 'sale_invalid'; end if;
 if exists(select from teehee.receipts where id=rid) then raise exception 'already_paid'; end if;
 if not walk then
  select * into v from teehee.visits where id=vid for update;
  if not found or v.stage<>'active' or v.cancelled or not exists(select from teehee.activity
    where visit=vid and revision::text=p->>'revision') then raise exception 'stale'; end if;
  name:=v.customer; tel:=v.phone; amount:=v.total;
  lines:=jsonb_build_array(jsonb_build_object('label',(select string_agg(c.label,' + ' order by x.n)
    from unnest(v.services) with ordinality x(cid,n) join teehee.catalog c on c.id=x.cid),'price',amount));
 end if;
 if length(name) not between 2 and 80 or (tel is not null and tel !~ '^0[0-9]{9}$') then raise exception 'invalid_customer'; end if;
 if tel is not null then perform pg_advisory_xact_lock(hashtext(tel)); end if;
 for item in select * from jsonb_array_elements(p->'lines') loop
  price:=(item->>'price')::int;
  if price is null or price not between 1 and 10000 or coalesce(length(trim(item->>'label')),0) not between 1 and 80
   then raise exception 'sale_invalid'; end if;
  lines:=lines||jsonb_build_object('label',trim(item->>'label'),'price',price);
  amount:=amount+price;
 end loop;
 if jsonb_array_length(lines)=0 or reduction not between 0 and amount then raise exception 'sale_invalid'; end if;
 amount:=amount-reduction;
 if promo is not null then
  if exists(select from teehee.rewards where visit=vid) then raise exception 'invalid_reward'; end if;
  if promo='TEEHEE' and walk then saving:=round(amount*0.05);
  else
   select * into gift from teehee.rewards where code=promo and phone=tel and visit is null
    and not revoked and minimum<=amount and (expires is null or expires>=local_time::date) for update;
   if not found then raise exception 'invalid_reward'; end if;
   saving:=least(amount,case when gift.kind='percent' then round(amount*gift.value/100.0)::int else gift.value end);
  end if;
  if saving<=0 then raise exception 'invalid_reward'; end if;
 end if;
 amount:=amount-saving;
 if settle then
  if amount is distinct from (p->>'expected')::int then raise exception 'sale_changed'; end if;
  if not walk then
   update teehee.visits set total=amount,stage='done' where id=vid;
  elsif tel is not null then
   insert into teehee.visits(customer,phone,day,start_at,services,workers,total,duration,stage)
    values(name,tel,local_time::date,extract(hour from local_time)::int*60+extract(minute from local_time)::int,
    '{}','{}',amount,0,'done') returning id into vid;
  end if;
  if gift.code is not null then update teehee.rewards set visit=vid where code=gift.code; end if;
  insert into teehee.receipts(id,visit,customer,phone,method,lines,discount,voucher,total,walk_in)
   values(rid,vid,name,tel,method,lines,reduction+saving,promo,amount,walk);
 end if;
 return jsonb_build_object('id',rid,'total',amount,'discount',reduction+saving,'lines',lines);
end $$;
revoke all on function teehee.sale(jsonb) from public,anon,authenticated;
alter function public.teehee_admin(text,jsonb) rename to teehee_club_v38;
alter function public.teehee_club_v38(text,jsonb) set schema teehee;
revoke all on function teehee.teehee_club_v38(text,jsonb) from public,anon,authenticated;
create function public.teehee_admin(k text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare data jsonb; op text:=p->>'op'; sale jsonb;
begin
 if op in ('quote','settle','upload_check') then
  if not exists(select from teehee.owners where digest=sha256(convert_to(k,'UTF8'))
   and (expires is null or expires>clock_timestamp())) then raise exception 'denied' using errcode='42501'; end if;
  if op='upload_check' then return 'true'::jsonb; end if;
  sale:=teehee.sale(p);
  if op='quote' then return sale; end if;
  p:='{"op":"read"}';
 elsif op='stage' and p->>'stage'='done' then raise exception 'checkout_required';
 end if;
 data:=teehee.teehee_club_v38(k,p);
 if op='alerts' then return data; end if;
 data:=data||jsonb_build_object('version',(data->>'version')||':'||(select count(*) from teehee.receipts)::text);
 if op='sync' then return data; end if;
 return data||jsonb_build_object('receipts',coalesce((select jsonb_agg(r order by paid_at desc) from teehee.receipts r),'[]'));
end $$;
revoke all on function public.teehee_admin(text,jsonb) from public;
grant execute on function public.teehee_admin(text,jsonb) to anon,authenticated;
