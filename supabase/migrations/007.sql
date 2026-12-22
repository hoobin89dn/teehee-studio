create table teehee.customer_notes(
 phone text primary key, note text not null check(length(note)<=600),
 revision uuid not null default gen_random_uuid()
);
alter table teehee.customer_notes enable row level security;
revoke all on teehee.customer_notes from public,anon,authenticated;
alter table teehee.catalog add revision uuid not null default gen_random_uuid();
create function teehee.bump_catalog() returns trigger language plpgsql set search_path='' as $$
begin
 new.revision:=gen_random_uuid();
 return new;
end $$;
create trigger bump_catalog before update on teehee.catalog for each row execute function teehee.bump_catalog();

alter function public.teehee_admin(text,jsonb) rename to teehee_club_admin;
alter function public.teehee_club_admin(text,jsonb) set schema teehee;
revoke all on function teehee.teehee_club_admin(text,jsonb) from public,anon,authenticated;
create function public.teehee_admin(k text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare data jsonb; op text:=p->>'op'; target int; category text:=p->>'kind';
 title text:=trim(p->>'label'); image text:=nullif(trim(p->>'photo'),''); filter_tag text:=p->>'tag';
 cost int; duration_min int;
begin
 if op in ('service','note') then
  if not exists(select from teehee.owners where digest=sha256(convert_to(k,'UTF8'))
    and (expires is null or expires>clock_timestamp())) then
   raise exception 'denied' using errcode='42501';
  end if;
  if op='note' then
   if not exists(select from teehee.visits where phone=p->>'phone') then raise exception 'invalid'; end if;
   insert into teehee.customer_notes as n(phone,note) values(p->>'phone',trim(p->>'note'))
   on conflict(phone) do update set note=excluded.note,revision=gen_random_uuid()
    where n.revision::text=p->>'revision';
   if not found then raise exception 'changed'; end if;
  else
   target:=(p->>'id')::int;
   cost:=(p->>'price')::int;
   duration_min:=(p->>'minutes')::int;
   if not coalesce(category in ('nail','spa','hair') and title ~ '^[^<>&"[:cntrl:]]{1,45}$'
    and (category<>'nail' or filter_tag in ('basic','shine','art'))
    and cost between 1 and 10000 and duration_min between 5 and 360 and duration_min%5=0
    and ((image is null and target between 0 and 51) or image ~ '^https://[a-zA-Z0-9./_%?=+&~-]{4,250}$'),false)
    then raise exception 'service_invalid'; end if;
   if category<>'nail' then filter_tag:=category; end if;
   lock table teehee.catalog in share row exclusive mode;
   if target is null then
    select max(id)+1 into target from teehee.catalog;
    insert into teehee.catalog(id,kind,label,photo,tag,price,minutes)
     values(target,category,title,image,filter_tag,cost,duration_min);
   else
    update teehee.catalog set label=title,photo=image,tag=filter_tag,price=cost,minutes=duration_min
     where id=target and kind=category and revision::text=p->>'revision';
    if not found then raise exception 'changed'; end if;
   end if;
  end if;
  p:='{"op":"read"}';
 end if;
 data:=teehee.teehee_club_admin(k,p);
 return data||jsonb_build_object('notes',coalesce((select jsonb_agg(n) from teehee.customer_notes n),'[]'));
end $$;
revoke all on function public.teehee_admin(text,jsonb) from public;
grant execute on function public.teehee_admin(text,jsonb) to anon,authenticated;
