alter table teehee.cards add tier_override text check(tier_override in ('Bạc','Vàng','Kim cương'));
alter table teehee.rewards
 add manual boolean not null default false,
 add kind text not null default 'fixed' check(kind in ('fixed','percent')),
 add value int not null default 50 check(value between 1 and 10000 and (kind<>'percent' or value<=100)),
 add minimum int not null default 100 check(minimum between 0 and 30000),
 add expires date, add revoked boolean not null default false;

-- Complimentary vouchers do not spend loyalty points. A walk-in can be enrolled before a visit.
create or replace view teehee.members with (security_invoker=true) as
 select c.phone,coalesce(sum(v.total/10),0) earned,coalesce(sum(v.total),0) spent,count(v.id) visits,
 coalesce(sum(v.total/10),0)-100*(select count(*) from teehee.rewards r where r.phone=c.phone and not r.manual) balance,
 u.label as customer,c.tier_override
 from teehee.cards c join teehee.customers u using(phone)
 left join teehee.visits v on v.phone=c.phone and v.stage='done' and not v.cancelled
 group by c.phone,u.label,c.tier_override;

alter function public.teehee_admin(text,jsonb) rename to teehee_customer_admin;
alter function public.teehee_customer_admin(text,jsonb) set schema teehee;
revoke all on function teehee.teehee_customer_admin(text,jsonb) from public,anon,authenticated;
create function public.teehee_admin(k text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target text:=p->>'phone'; op text:=p->>'op'; promo text:=upper(trim(p->>'code'));
 expiry date; current_day date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
 if op in ('tier','gift','revoke_gift') then
  if not exists(select from teehee.owners where digest=sha256(convert_to(k,'UTF8'))
   and (expires is null or expires>clock_timestamp())) then raise exception 'denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtext(target));
  update teehee.customers set revision=gen_random_uuid()
   where phone=target and archived is null and revision::text=p->>'revision';
  if not found then raise exception 'changed'; end if;
  if op='tier' then
   if not coalesce(p->>'tier' in ('auto','Bạc','Vàng','Kim cương'),false) then raise exception 'invalid_tier'; end if;
   insert into teehee.cards(phone,tier_override) values(target,nullif(p->>'tier','auto'))
    on conflict(phone) do update set tier_override=excluded.tier_override;
  elsif op='gift' then
   expiry:=nullif(p->>'expires','')::date;
   if not exists(select from teehee.cards where phone=target) or expiry<current_day then raise exception 'invalid_gift'; end if;
   if coalesce(promo,'')='' then promo:='TV-'||upper(encode(extensions.gen_random_bytes(8),'hex')); end if;
   if promo !~ '^TV-[A-Z0-9_-]{4,24}$' then raise exception 'invalid_gift'; end if;
   insert into teehee.rewards(phone,code,manual,kind,value,minimum,expires)
    values(target,promo,true,p->>'kind',(p->>'value')::int,(p->>'minimum')::int,expiry)
    on conflict(code) do nothing;
   if not found then raise exception 'duplicate_code'; end if;
  else
   update teehee.rewards set revoked=true where phone=target and code=promo and manual and not revoked and visit is null;
   if not found then raise exception 'changed'; end if;
  end if;
  p:='{"op":"read"}';
 end if;
 return teehee.teehee_customer_admin(k,p);
end $$;
revoke all on function public.teehee_admin(text,jsonb) from public;
grant execute on function public.teehee_admin(text,jsonb) to anon,authenticated;

create function public.teehee_offer(promo text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('code',code,'kind',kind,'value',value,'minimum',minimum,'expires',expires)
 from teehee.rewards where code=promo and manual and not revoked
$$;
revoke all on function public.teehee_offer(text) from public;
grant execute on function public.teehee_offer(text) to anon,authenticated;

create or replace function public.teehee_card(pass text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('earned',earned,'balance',balance,'visits',visits,'tier_override',m.tier_override,
 'codes',coalesce((select jsonb_agg(code order by issued desc) from teehee.rewards r
 where r.phone=m.phone and r.visit is null and not revoked and (expires is null or expires>=(now() at time zone 'Asia/Ho_Chi_Minh')::date)),'[]'),
 'offers',coalesce((select jsonb_agg(public.teehee_offer(code)) from teehee.rewards r
 where r.phone=m.phone and manual and r.visit is null and not revoked and (expires is null or expires>=(now() at time zone 'Asia/Ho_Chi_Minh')::date)),'[]'))
 from teehee.members m join teehee.cards c using(phone) where c.card=upper(trim(pass))
$$;

create or replace function public.teehee_book(d date,t int,ids int[],staff_ids int[],client_name text,client_phone text,promo text,manage uuid,expected int,minutes int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r jsonb; reward boolean:=promo like 'TH-%' or promo like 'TV-%'; vid uuid; amount int; gift teehee.rewards; discount int;
begin
 lock table teehee.catalog in share mode;
 r:=public.teehee_reserve(d,t,ids,staff_ids,client_name,client_phone,case when reward then '' else promo end,manage);
 vid:=(r->>'code')::uuid;
 amount:=(r->>'total')::int;
 if reward then
  update teehee.rewards set visit=vid where code=promo and phone=client_phone and visit is null
   and amount>=minimum and not revoked and (expires is null or expires>=d) returning * into gift;
  if not found then raise exception 'invalid_reward'; end if;
  discount:=case when gift.kind='percent' then round(amount*gift.value/100.0)::int else gift.value end;
  if discount<=0 then raise exception 'invalid_reward'; end if;
  amount:=greatest(0,amount-discount);
  update teehee.visits set total=amount where id=vid;
  r:=r||jsonb_build_object('total',amount);
 end if;
 if amount is distinct from expected or minutes is distinct from (select duration from teehee.visits where id=vid) then raise exception 'menu_changed'; end if;
 return r;
end $$;
