-- Use completed receipts as the immutable source of earned points.
create table teehee.rewards(
 code text primary key default ('TH-'||upper(encode(extensions.gen_random_bytes(8),'hex'))),
 phone text not null, issued timestamptz not null default now(),
 visit uuid unique references teehee.visits(id) on delete set null
);
create index rewards_phone on teehee.rewards(phone);
alter table teehee.rewards enable row level security;
revoke all on teehee.rewards from public,anon,authenticated;

create table teehee.cards(
 phone text primary key, card text unique not null default upper(encode(extensions.gen_random_bytes(12),'hex'))
);
alter table teehee.cards enable row level security;
revoke all on teehee.cards from public,anon,authenticated;
insert into teehee.cards(phone) select distinct phone from teehee.visits where stage='done' and not cancelled;
create function teehee.issue_card() returns trigger language plpgsql set search_path='' as $$
begin
 insert into teehee.cards(phone) values(new.phone) on conflict do nothing;
 return new;
end $$;
create trigger issue_card after insert or update of stage on teehee.visits
 for each row when(new.stage='done') execute function teehee.issue_card();

create view teehee.members with (security_invoker=true) as
 select phone,sum(total/10) earned,sum(total) spent,count(*) visits,
 sum(total/10)-100*(select count(*) from teehee.rewards r where r.phone=v.phone) balance,
 (array_agg(customer order by day desc,start_at desc))[1] customer
 from teehee.visits v where stage='done' and not cancelled group by phone;
revoke all on teehee.members from public,anon,authenticated;

-- Keep the original owner/session gate on every read and write.
alter function public.teehee_admin(text,jsonb) rename to teehee_authorized;
alter function public.teehee_authorized(text,jsonb) set schema teehee;
revoke all on function teehee.teehee_authorized(text,jsonb) from public,anon,authenticated;
create function public.teehee_admin(k text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare data jsonb; target text:=p->>'phone'; available bigint;
begin
 if p->>'op'='reward' then
  data:=teehee.teehee_authorized(k,'{"op":"read"}');
  perform pg_advisory_xact_lock(hashtext(target));
  select balance into available from teehee.members where phone=target;
  if available is null or available<100 or available is distinct from (p->>'balance')::bigint then
   raise exception 'points_changed';
  end if;
  insert into teehee.rewards(phone) values(target);
 else
  data:=teehee.teehee_authorized(k,p);
 end if;
 return data||jsonb_build_object(
 'members',coalesce((select jsonb_agg(to_jsonb(m)||jsonb_build_object('card',c.card) order by earned desc) from teehee.members m join teehee.cards c using(phone)),'[]'),
 'rewards',coalesce((select jsonb_agg(r order by issued desc) from teehee.rewards r),'[]'));
end $$;
revoke all on function public.teehee_admin(text,jsonb) from public;
grant execute on function public.teehee_admin(text,jsonb) to anon,authenticated;

-- Releasing and reapplying on a move is atomic, including older clients.
create function teehee.release_reward() returns trigger language plpgsql set search_path='' as $$
begin
 update teehee.rewards set visit=null where visit=old.id;
 return new;
end $$;
create trigger release_reward after update of day,cancelled on teehee.visits
 for each row when(new.cancelled or new.stage='pending') execute function teehee.release_reward();

create or replace function public.teehee_book(d date,t int,ids int[],staff_ids int[],client_name text,client_phone text,promo text,manage uuid,expected int,minutes int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r jsonb; reward boolean:=promo like 'TH-%'; vid uuid; amount int;
begin
 lock table teehee.catalog in share mode;
 r:=public.teehee_reserve(d,t,ids,staff_ids,client_name,client_phone,case when reward then '' else promo end,manage);
 vid:=(r->>'code')::uuid;
 amount:=(r->>'total')::int;
 if reward then
  update teehee.rewards set visit=vid where code=promo and phone=client_phone and visit is null and amount>=100;
  if not found then raise exception 'invalid_reward'; end if;
  amount:=amount-50;
  update teehee.visits set total=amount where id=vid;
  r:=r||jsonb_build_object('total',amount);
 end if;
 if amount is distinct from expected or minutes is distinct from (select duration from teehee.visits where id=vid) then raise exception 'menu_changed'; end if;
 return r;
end $$;

create function public.teehee_card(pass text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('earned',earned,'balance',balance,'visits',visits,
 'codes',coalesce((select jsonb_agg(code order by issued desc) from teehee.rewards r
 where r.phone=m.phone and r.visit is null),'[]'))
 from teehee.members m join teehee.cards c using(phone) where c.card=upper(trim(pass))
$$;
revoke all on function public.teehee_card(text) from public;
grant execute on function public.teehee_card(text) to anon,authenticated;
