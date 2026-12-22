-- One private customer per canonical booking phone, including walk-ins.
create table teehee.customers(
 phone text primary key check(phone ~ '^0[0-9]{9}$'),
 label text not null check(length(trim(label)) between 2 and 80),
 manual boolean not null default false,
 archived timestamptz,
 revision uuid not null default gen_random_uuid(),
 created_at timestamptz not null default now()
);
alter table teehee.customers enable row level security;
revoke all on teehee.customers from public,anon,authenticated;
insert into teehee.customers(phone,label,created_at)
 select distinct on (phone) phone,customer,min(created_at) over(partition by phone)
 from teehee.visits order by phone,created_at desc,id;
create function teehee.sync_customer() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' or (not new.cancelled and new.stage in ('pending','done')) then
  insert into teehee.customers as c(phone,label) values(new.phone,new.customer)
  on conflict(phone) do update set revision=gen_random_uuid(),archived=null,
   label=case when c.manual or new.stage='done' then c.label else new.customer end;
 else
  update teehee.customers set revision=gen_random_uuid() where phone=new.phone;
 end if;
 if tg_op='UPDATE' and old.phone<>new.phone then
  update teehee.customers set revision=gen_random_uuid() where phone=old.phone;
 end if;
 return new;
end $$;
create trigger sync_customer after insert or update on teehee.visits
 for each row execute function teehee.sync_customer();

-- A lightweight version check avoids transferring the entire directory every poll.
create function teehee.customer_version() returns text language sql stable set search_path='' as $$
 select md5(coalesce(string_agg(revision::text,',' order by phone),''))
 from teehee.customers
$$;
revoke all on function teehee.customer_version() from public,anon,authenticated;
alter function public.teehee_admin(text,jsonb) rename to teehee_schedule_admin;
alter function public.teehee_schedule_admin(text,jsonb) set schema teehee;
revoke all on function teehee.teehee_schedule_admin(text,jsonb) from public,anon,authenticated;
create function public.teehee_admin(k text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare op text:=p->>'op'; target text:=p->>'phone'; title text:=trim(p->>'label');
 data jsonb; c teehee.customers; version_before text;
begin
 if not exists(select from teehee.owners where digest=sha256(convert_to(k,'UTF8'))
  and (expires is null or expires>clock_timestamp())) then
  raise exception 'denied' using errcode='42501';
 end if;
 if op='alerts' then return teehee.teehee_schedule_admin(k,p); end if;
 if op='sync' then return jsonb_build_object('version',teehee.customer_version(),
  'alerts',teehee.teehee_schedule_admin(k,'{"op":"alerts"}')); end if;
 if op in ('customer_add','customer_delete','customer_restore','note','reward') then
  if target is null or target !~ '^0[0-9]{9}$' then raise exception 'invalid_customer'; end if;
  perform pg_advisory_xact_lock(hashtext(target));
  select * into c from teehee.customers where phone=target for update;
  if op='customer_add' then
   if c.archived is not null then raise exception 'customer_archived'; end if;
   if c.phone is not null then raise exception 'customer_exists'; end if;
   if title is null or length(title) not between 2 and 80 or title ~ '[[:cntrl:]]' then raise exception 'invalid_customer'; end if;
   insert into teehee.customers(phone,label,manual) values(target,title,true);
   if nullif(trim(p->>'note'),'') is not null then
    insert into teehee.customer_notes(phone,note) values(target,trim(p->>'note'));
   end if;
  elsif op in ('customer_delete','customer_restore') then
   if c.phone is null or c.revision::text is distinct from (p->>'revision')
    or (c.archived is not null)<>(op='customer_restore') then raise exception 'changed'; end if;
   update teehee.customers set archived=case when op='customer_delete' then now() else null end,
    revision=gen_random_uuid() where phone=target;
  else
   if c.phone is null or c.archived is not null then raise exception 'changed'; end if;
   if op='note' then
    insert into teehee.customer_notes as n(phone,note) values(target,trim(p->>'note'))
     on conflict(phone) do update set note=excluded.note,revision=gen_random_uuid()
     where n.revision::text=p->>'revision';
    if not found then raise exception 'changed'; end if;
   end if;
   update teehee.customers set revision=gen_random_uuid() where phone=target;
  end if;
  if op<>'reward' then p:='{"op":"read"}'; end if;
 end if;
 version_before:=teehee.customer_version();
 data:=teehee.teehee_schedule_admin(k,p);
 return data||jsonb_build_object('version',version_before,
  'customers',coalesce((select jsonb_agg(x order by created_at desc) from teehee.customers x),'[]'));
end $$;
revoke all on function public.teehee_admin(text,jsonb) from public;
grant execute on function public.teehee_admin(text,jsonb) to anon,authenticated;
