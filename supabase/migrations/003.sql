create table teehee.owners(digest bytea primary key);
alter table teehee.owners enable row level security;
revoke all on teehee.owners from public,anon,authenticated;
alter table teehee.staff add lo int not null default 540, add hi int not null default 1200,
 add check(lo>=540 and hi<=1200 and lo<hi and lo%5=0 and hi%5=0);
alter table teehee.catalog add photo text, add tag text;
alter table teehee.visits add stage text not null default 'pending';
alter table teehee.visits add column parts int[];
update teehee.visits v set parts=array(select minutes from unnest(v.services) with ordinality z(i,n) join teehee.catalog c on c.id=z.i order by n);
create function teehee.visit_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if old.stage='done' or old.cancelled or (old.stage='active' and new.stage<>'done') then raise exception 'closed'; end if;
  if new.stage<>old.stage or new.cancelled then return new; end if;
  new.stage:='pending';
 end if;
 new.parts:=array(select minutes from unnest(new.services) with ordinality z(i,n) join teehee.catalog c on c.id=z.i order by n);
 return new;
end $$;
create trigger visit_guard before insert or update on teehee.visits for each row execute function teehee.visit_guard();
create function teehee.shift_guard() returns trigger language plpgsql set search_path='' as $$
begin
 perform 1 from teehee.staff where id=new.worker and new.tick>=lo and new.tick+5<=hi for share;
 if not found then raise exception 'shift'; end if;
 return new;
end $$;
create trigger shift_guard before insert on teehee.occupied for each row execute function teehee.shift_guard();
create or replace function public.teehee_busy(d date) returns table(worker int,lo int,hi int)
language sql stable security definer set search_path='' as $$
 select worker,min(tick),max(tick)+5 from teehee.occupied where day=d group by worker,visit
 union all select id,540,lo from teehee.staff where lo>540
 union all select id,hi,1200 from teehee.staff where hi<1200
$$;
create function public.teehee_menu() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('staff',(select jsonb_agg(s order by id) from teehee.staff s),
 'catalog',(select jsonb_agg(c order by id) from teehee.catalog c))
$$;
create function public.teehee_admin(k text, p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare op text:=p->>'op'; target int; vid uuid; next_stage text; today date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
 if not exists(select from teehee.owners where digest=sha256(convert_to(k,'UTF8'))) then raise exception 'denied' using errcode='42501'; end if;
 if op='stage' then
  vid:=(p->>'id')::uuid; next_stage:=p->>'stage';
  update teehee.visits set cancelled=next_stage='cancel',stage=next_stage
  where id=vid and not cancelled and stage=p->>'prior' and day=(p->>'day')::date and start_at=(p->>'start')::int
  and ((stage='pending' and next_stage='confirmed') or (stage in ('pending','confirmed') and next_stage='cancel')
  or (day<=today and ((stage='confirmed' and next_stage='active') or (stage='active' and next_stage='done'))));
  if not found then raise exception 'stale'; end if;
  if next_stage='cancel' then delete from teehee.occupied where visit=vid; end if;
 elsif op='staff' then
  target:=(p->>'id')::int;
  update teehee.staff set label=trim(p->>'label'),lo=(p->>'lo')::int,hi=(p->>'hi')::int
  where id=target and trim(p->>'label') ~ '^[^<>&"[:cntrl:]]{1,35}$';
  if not found or exists(select from teehee.occupied o join teehee.staff s on s.id=o.worker where worker=target and day>=today and (tick<lo or tick+5>hi)) then raise exception 'shift'; end if;
 elsif op in ('price','add') then
  lock table teehee.catalog in share row exclusive mode;
  target:=(p->>'id')::int;
  if op='add' then
   select max(id)+1 into target from teehee.catalog;
   insert into teehee.catalog(id,kind,label,photo,tag) select target,'nail',trim(p->>'label'),p->>'photo',p->>'tag'
   where trim(p->>'label') ~ '^[^<>&"[:cntrl:]]{1,45}$' and p->>'tag' in ('basic','shine','art')
   and p->>'photo' ~ '^https://[a-zA-Z0-9./_%?=+&~-]{4,250}$';
   if not found then raise exception 'photo'; end if;
  end if;
  update teehee.catalog set price=(p->>'price')::int,minutes=(p->>'minutes')::int where id=target
  and (p->>'price')::int between 1 and 10000 and (p->>'minutes')::int between 5 and 360 and (p->>'minutes')::int%5=0;
  if not found then raise exception 'invalid'; end if;
 elsif op is distinct from 'read' then raise exception 'invalid';
 end if;
 return public.teehee_menu() || jsonb_build_object('visits',coalesce((select jsonb_agg(v order by day,start_at) from
 (select id,day,start_at,customer,phone,services,workers,parts,total,stage,cancelled from teehee.visits) v),'[]'));
end $$;
revoke all on function public.teehee_admin(text,jsonb),public.teehee_menu() from public;
grant execute on function public.teehee_admin(text,jsonb),public.teehee_menu() to anon,authenticated;
create function public.teehee_book(d date,t int,ids int[],staff_ids int[],client_name text,client_phone text,promo text,manage uuid,expected int,minutes int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 lock table teehee.catalog in share mode;
 r:=public.teehee_reserve(d,t,ids,staff_ids,client_name,client_phone,promo,manage);
 if (r->>'total')::int is distinct from expected or minutes is distinct from (select duration from teehee.visits where id=(r->>'code')::uuid) then raise exception 'menu_changed'; end if;
 return r;
end $$;
revoke all on function public.teehee_book(date,int,int[],int[],text,text,text,uuid,int,int) from public;
grant execute on function public.teehee_book(date,int,int[],int[],text,text,text,uuid,int,int) to anon,authenticated;
