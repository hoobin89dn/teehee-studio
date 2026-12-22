-- Booking activity is private. A changed day/time creates a new reminder cycle.
create table teehee.activity(
 visit uuid primary key references teehee.visits(id) on delete cascade,
 revision uuid not null default gen_random_uuid(),
 received timestamptz not null default now(),
 seen boolean not null default false, reminded timestamptz, archived timestamptz
);
alter table teehee.activity enable row level security;
revoke all on teehee.activity from public,anon,authenticated;
insert into teehee.activity(visit,received,seen)
 select id,created_at,stage<>'pending' or cancelled from teehee.visits;
create function teehee.track_visit() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into teehee.activity(visit,seen) values(new.id,new.stage<>'pending' or new.cancelled);
 elsif new.stage='pending' and not new.cancelled then
  update teehee.activity set revision=gen_random_uuid(),received=clock_timestamp(),seen=false,reminded=null where visit=new.id;
 else
  update teehee.activity set revision=gen_random_uuid(),seen=true where visit=new.id;
 end if;
 return new;
end $$;
create trigger track_visit after insert or update of day,stage,cancelled on teehee.visits
 for each row execute function teehee.track_visit();
create index activity_unseen on teehee.activity(received) where not seen and archived is null;

alter function public.teehee_admin(text,jsonb) rename to teehee_directory;
alter function public.teehee_directory(text,jsonb) set schema teehee;
revoke all on function teehee.teehee_directory(text,jsonb) from public,anon,authenticated;
create function public.teehee_admin(k text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare op text:=p->>'op'; v teehee.visits; a teehee.activity; result jsonb;
begin
 if not exists(select from teehee.owners where digest=sha256(convert_to(k,'UTF8'))
  and (expires is null or expires>clock_timestamp())) then
  raise exception 'denied' using errcode='42501';
 end if;
 if op='alerts' then
  return coalesce((select jsonb_agg(revision order by received) from teehee.activity
   where not seen and archived is null),'[]');
 end if;
 if op in ('archive','restore','reminded','unmark','seen') then
  select * into v from teehee.visits where id=(p->>'id')::uuid for update;
  select * into a from teehee.activity where visit=v.id and revision=(p->>'revision')::uuid for update;
  if not found or (a.archived is not null)<>(op='restore') then raise exception 'stale'; end if;
  if op='archive' then
   if v.stage='active' then raise exception 'stale'; end if;
   if not v.cancelled and v.stage in ('pending','confirmed') then
    update teehee.visits set cancelled=true,stage='cancel' where id=v.id;
    delete from teehee.occupied where visit=v.id;
   end if;
   update teehee.activity set archived=now(),seen=true,revision=gen_random_uuid() where visit=v.id;
  elsif op='restore' then
   update teehee.activity set archived=null,revision=gen_random_uuid() where visit=v.id;
  elsif op='seen' then
   update teehee.activity set seen=true where visit=v.id;
  else
   if v.cancelled or v.stage not in ('pending','confirmed') or
    v.day+v.start_at*interval '1 minute'<=now() at time zone 'Asia/Ho_Chi_Minh' then raise exception 'stale'; end if;
   update teehee.activity set reminded=case when op='reminded' then now() else null end,
    seen=true,revision=gen_random_uuid() where visit=v.id;
  end if;
  p:='{"op":"read"}';
 end if;
 result:=teehee.teehee_directory(k,p);
 return result||jsonb_build_object('activity',coalesce((select jsonb_object_agg(visit,to_jsonb(x)-'visit') from teehee.activity x),'{}'));
end $$;
revoke all on function public.teehee_admin(text,jsonb) from public;
grant execute on function public.teehee_admin(text,jsonb) to anon,authenticated;
