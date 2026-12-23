-- Replace only the original sample URLs. Preserve uploaded photos.
update teehee.catalog
set photo='https://hoobin89dn.github.io/teehee-studio/nails/'||nail_section||'-'||(1+(id-52)%5)||'.jpg'
where id between 52 and 61 and nail_section is not null
 and photo='https://hoobin89dn.github.io/teehee-studio/look'||(array[7,1,0,3,7])[1+(id-52)%5]||'.jpg';

create or replace function teehee.teehee_directory(k text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare data jsonb; op text:=p->>'op'; target int; category text:=p->>'kind';
 title text:=trim(p->>'label'); image text:=nullif(trim(p->>'photo'),''); filter_tag text:=p->>'tag';
 section_key text:=nullif(p->>'nail_section','color');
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
   if category<>'nail' then filter_tag:=category; section_key:=null; end if;
   if section_key is not null and (section_key not in ('hand','foot') or target<52)
    then raise exception 'service_invalid'; end if;
   if section_key is not null then filter_tag:='basic'; end if;
   lock table teehee.catalog in share row exclusive mode;
   if target is null then
    select max(id)+1 into target from teehee.catalog;
    insert into teehee.catalog(id,kind,label,photo,tag,price,minutes,nail_section)
     values(target,category,title,image,filter_tag,cost,duration_min,section_key);
   else
    update teehee.catalog set nail_section=case when p ? 'nail_section' then section_key else nail_section end,
     label=title,photo=image,tag=filter_tag,price=cost,minutes=duration_min
     where id=target and kind=category and revision::text=p->>'revision';
    if not found then raise exception 'changed'; end if;
   end if;
  end if;
  p:='{"op":"read"}';
 end if;
 data:=teehee.teehee_club_admin(k,p);
 return data||jsonb_build_object('notes',coalesce((select jsonb_agg(n) from teehee.customer_notes n),'[]'));
end $$;
