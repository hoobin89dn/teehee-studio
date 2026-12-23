-- Amounts in thousands of VND. Staff rates are internal.
create table teehee.studio(id boolean primary key default true check(id), brand jsonb default '{}',bank jsonb default '{}', rev uuid default gen_random_uuid());
insert into teehee.studio default values;
create table teehee.bundles(id uuid primary key default gen_random_uuid(),label text not null check(length(label) between 1 and 45 and label !~ '[<>&"]'),ids int[] not null,rate int not null check(rate between 1 and 100));
alter table teehee.catalog add shade_fee int default 0 not null check(shade_fee between 0 and 10000), add accepts_color boolean default false not null;
update teehee.catalog set accepts_color=true where id in (54,59);
create table teehee.details(visit uuid primary key references teehee.visits(id), offsets_min int[] not null,colors jsonb default '{}',memo text,photo text,parallel boolean,paid int default 0 check(paid>=0),stars int check(stars between 1 and 5),feedback text,prices int[]);
create table teehee.accounts_log(id bigint generated always as identity primary key,actor text,action text,ref text,at_time timestamptz default clock_timestamp());
create table teehee.ops(id uuid primary key default gen_random_uuid(),kind text not null,day date not null,worker int references teehee.staff(id),label text not null default '',amount numeric not null default 0,info jsonb not null default '{}',created timestamptz default now());
create index ops_kind on teehee.ops(kind,day);
create unique index unique_clock on teehee.ops(worker,day,kind) where kind in ('in','out','shift');
create table teehee.preferences(phone text primary key references teehee.customers(phone),birthday date,likes text,staff int references teehee.staff(id),opt_in boolean default false);
create table teehee.album(id uuid primary key default gen_random_uuid(),phone text references teehee.customers(phone),photo text not null,created timestamptz default now());
alter table teehee.logins add access_level text not null default 'owner' check(access_level in ('owner','manager','cashier','tech')),add staff_id int references teehee.staff(id),add enabled boolean not null default true;
alter table teehee.owners add actor text references teehee.logins(username) on delete cascade;
alter table teehee.occupied add block uuid references teehee.ops(id) on delete cascade;
alter table teehee.studio enable row level security;
alter table teehee.bundles enable row level security;
alter table teehee.details enable row level security;
alter table teehee.accounts_log enable row level security;
alter table teehee.ops enable row level security;
alter table teehee.preferences enable row level security;
alter table teehee.album enable row level security;
revoke all on all tables in schema teehee from public,anon,authenticated;

create or replace function public.teehee_menu() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('staff',(select jsonb_agg(s order by id) from teehee.staff s),
 'catalog',(select jsonb_agg(c order by id) from teehee.catalog c),
 'bundles',coalesce((select jsonb_agg(b order by label) from teehee.bundles b),'[]'),
 'brand',brand,'bank',bank) from teehee.studio
$$;

create function public.teehee_review(manage uuid,stars int,feedback text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 insert into teehee.details(visit,offsets_min,stars,feedback)
 select id,'{}',$2,left($3,500) from teehee.visits where secret=$1 and stage='done' and not cancelled and $2 between 1 and 5
 on conflict(visit) do update set stars=excluded.stars,feedback=excluded.feedback;
 return found;
end $$;
create function teehee.valid_photo(pic text) returns boolean language sql immutable set search_path='' as $$
 select length(pic) between 100 and 90000 and left(pic,27)='data:image/jpeg;base64,/9j/' and substring(pic from 24) !~ '[^a-zA-Z0-9/+=]'
$$;

-- Time off and daily shift constraints apply to all booking endpoints.
create or replace function teehee.shift_guard() returns trigger language plpgsql set search_path='' as $$
begin
 perform 1 from teehee.staff where id=new.worker and new.tick>=lo and new.tick+5<=hi for share;
 if not found or exists(select from teehee.ops where kind='shift' and worker=new.worker and day=new.day and
 (new.tick<(info->>'lo')::int or new.tick+5>(info->>'hi')::int)) then raise exception 'shift'; end if;
 return new;
end $$;
alter function public.teehee_busy(date) set schema teehee;
revoke all on function teehee.teehee_busy(date) from public,anon,authenticated;
create function public.teehee_busy(d date) returns table(worker int,lo int,hi int)
language sql stable security definer set search_path='' as $$
 select * from teehee.teehee_busy(d)
 union all select o.worker,540,(info->>'lo')::int from teehee.ops o where day=d and kind='shift' and (info->>'lo')::int>540
 union all select o.worker,(info->>'hi')::int,1200 from teehee.ops o where day=d and kind='shift' and (info->>'hi')::int<1200
$$;
create or replace function public.teehee_login(username text, password text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare account teehee.logins; token text;
begin
 select * into account from teehee.logins l where l.username=$1 for update;
 if not found or not account.enabled then return '{}'::jsonb; end if;
 if account.locked_until>clock_timestamp() then return '{"locked":true}'::jsonb; end if;
 if octet_length(password) between 1 and 72 and extensions.crypt(password,account.hash)=account.hash then
  update teehee.logins l set failures=0,locked_until=null where l.username=$1;
  delete from teehee.owners where expires<=clock_timestamp();
  token:=encode(extensions.gen_random_bytes(32),'hex');
  insert into teehee.owners values(sha256(convert_to(token,'UTF8')),clock_timestamp()+interval '15 minutes',account.username);
  insert into teehee.accounts_log(actor,action) values(account.username,'login');
  return jsonb_build_object('token',token);
 end if;
 -- Return normally so the failed attempt commits.
 update teehee.logins l set failures=(failures+1)%5,
 locked_until=case when failures=4 then clock_timestamp()+interval '15 minutes' end
 where l.username=$1;
 return jsonb_build_object('locked',account.failures=4);
end $$;

create function public.teehee_plan(d date,t int,ids int[],staff_ids int[],client_name text,client_phone text,promo text,manage uuid,expected int,minutes int,options jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 v teehee.visits; prior teehee.visits; gift teehee.rewards; c teehee.catalog;
 duration int; amount int; rate int; n int; pos int:=0; i int; h int:=0; f int:=0;
 par boolean:=coalesce((options->>'parallel')::boolean,false);
 colors jsonb:='{}'; shade int; pic text:=nullif(options->>'photo',''); fee int;
 offsets_min int[]:='{}'; prices int[]:='{}'; reward boolean:=promo like 'TH-%' or promo like 'TV-%';
begin
 lock table teehee.catalog in share mode;
 if d is null or t is null or d>(now() at time zone 'Asia/Ho_Chi_Minh')::date+90
 or d+t*interval '1 minute'<=now() at time zone 'Asia/Ho_Chi_Minh'
 or t<540 or t>=1200 or t%30<>0 or ids is null or cardinality(ids)=0 or array_ndims(ids)<>1 or array_lower(ids,1)<>1
 or array_ndims(staff_ids)<>1 or array_lower(staff_ids,1)<>1 or cardinality(staff_ids) is distinct from cardinality(ids)
 or promo is null or (not reward and promo not in ('','TEEHEE')) or (pic is not null and not teehee.valid_photo(pic)) then raise exception 'invalid'; end if;
 select count(*),sum(ca.minutes),sum(price),
 case when count(distinct kind)=3 then 15 when bool_or(kind='spa') and bool_or(kind='hair') then 10 when promo='TEEHEE' then 5 else 0 end
 into n,duration,amount,rate from teehee.catalog ca where id=any(ids);
 if n<>cardinality(ids) then raise exception 'invalid'; end if;
 rate:=greatest(rate,(select max(b.rate) from teehee.bundles b where b.ids @> teehee_plan.ids and teehee_plan.ids @> b.ids));
 if par then
  select greatest(sum(ca.minutes) filter(where nail_section='hand'),sum(ca.minutes) filter(where nail_section='foot')) into pos from teehee.catalog ca where id=any(ids);
 end if;
 for i in 1..n loop
  select ca.* into strict c from teehee.catalog ca join teehee.staff s using(kind) where ca.id=ids[i] and s.id=staff_ids[i];
  shade:=(options->'colors'->>(c.id::text))::int; fee:=0;
  if shade is not null then
   if not c.accepts_color or c.nail_section is null or shade=any(ids) then raise exception 'invalid_color'; end if;
   select shade_fee into strict fee from teehee.catalog where id=shade and kind='nail' and nail_section is null;
   colors:=colors||jsonb_build_object(c.id::text,shade);
   amount:=amount+fee;
  end if;
  prices:=array_append(prices,c.price+fee);
  if par and c.nail_section='hand' then offsets_min:=array_append(offsets_min,h); h:=h+c.minutes;
  elsif par and c.nail_section='foot' then offsets_min:=array_append(offsets_min,f); f:=f+c.minutes;
  else offsets_min:=array_append(offsets_min,pos); pos:=pos+c.minutes; end if;
 end loop;
 if par and least(h,f)=0 then raise exception 'invalid'; end if;
 duration:=pos;
 if t+duration>1200 then raise exception 'invalid'; end if;
 amount:=amount-round(amount*rate/100.0);
 if manage is not null then
  select * into prior from teehee.visits where secret=manage and not cancelled for update;
  if not found or prior.day+prior.start_at*interval '1 minute'<=now() at time zone 'Asia/Ho_Chi_Minh' then raise exception 'inactive'; end if;
  if exists(select from teehee.details where visit=prior.id and paid>0) then raise exception 'deposit_locked'; end if;
  delete from teehee.occupied where visit=prior.id;
 end if;
 insert into teehee.visits(id,secret,customer,phone,day,start_at,services,workers,total,duration)
 values(coalesce(prior.id,gen_random_uuid()),coalesce(prior.secret,gen_random_uuid()),client_name,client_phone,d,t,ids,staff_ids,amount,duration)
 on conflict(id) do update set day=d,start_at=t,customer=client_name,phone=client_phone,services=ids,workers=staff_ids,total=excluded.total,duration=excluded.duration
 returning * into v;
 for i in 1..n loop
  pos:=t+offsets_min[i];
  insert into teehee.occupied(visit,worker,day,tick) select v.id,staff_ids[i],d,j from generate_series(pos,pos+v.parts[i]-5,5) j;
 end loop;
 if reward then
  update teehee.rewards set visit=v.id where code=promo and phone=client_phone and visit is null and amount>=minimum and not revoked and (expires is null or expires>=d) returning * into gift;
  if not found then raise exception 'invalid_reward'; end if;
  amount:=greatest(0,amount-case when gift.kind='percent' then round(amount*gift.value/100.0)::int else gift.value end);
  update teehee.visits set total=amount where id=v.id;
 end if;
 if amount is distinct from expected or duration is distinct from minutes then raise exception 'menu_changed'; end if;
 insert into teehee.details as a(visit,offsets_min,colors,memo,photo,parallel,prices)
 values(v.id,offsets_min,colors,left(options->>'memo',500),pic,par,prices)
 on conflict(visit) do update set offsets_min=excluded.offsets_min,colors=excluded.colors,memo=excluded.memo,photo=coalesce(excluded.photo,a.photo),parallel=excluded.parallel,prices=excluded.prices;
 return jsonb_build_object('code',v.id,'manage',v.secret,'total',amount);
end $$;
revoke all on function public.teehee_plan(date,int,int[],int[],text,text,text,uuid,int,int,jsonb),public.teehee_review(uuid,int,text),public.teehee_busy(date) from public;
grant execute on function public.teehee_plan(date,int,int[],int[],text,text,text,uuid,int,int,jsonb),public.teehee_review(uuid,int,text),public.teehee_busy(date) to anon,authenticated;

-- Clear obsolete timing on a legacy reschedule. Deposits require staff assistance.
create function teehee.lock_paid() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select from teehee.details where visit=old.id and paid>0) then raise exception 'deposit_locked'; end if;
 if not new.cancelled then update teehee.details set offsets_min='{}',colors='{}',parallel=false,prices=null where visit=old.id; end if;
 return new;
end $$;
create trigger protect_paid before update of day on teehee.visits for each row execute function teehee.lock_paid();
create trigger protect_cancel before update of cancelled on teehee.visits for each row when(new.cancelled) execute function teehee.lock_paid();
