-- Desk employees take shifts and earn wages, but never appear as bookable providers.
create or replace function public.teehee_menu() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('staff',coalesce((select jsonb_agg(s order by id) from teehee.staff s where kind in ('nail','spa','hair')),'[]'),
 'catalog',(select jsonb_agg(c order by id) from teehee.catalog c),
 'bundles',coalesce((select jsonb_agg(b order by label) from teehee.bundles b),'[]'),
 'brand',brand,'bank',bank) from teehee.studio
$$;
create or replace function public.teehee_busy(d date) returns table(worker int,lo int,hi int)
language sql stable security definer set search_path='' as $$
 select b.* from (
  select * from teehee.teehee_busy(d)
  union all select o.worker,540,(info->>'lo')::int from teehee.ops o where day=d and kind='shift' and (info->>'lo')::int>540
  union all select o.worker,(info->>'hi')::int,1200 from teehee.ops o where day=d and kind='shift' and (info->>'hi')::int<1200
 ) b join teehee.staff s on s.id=b.worker where s.kind in ('nail','spa','hair')
$$;

alter function public.teehee_admin(text,jsonb) rename to teehee_admin50;
alter function public.teehee_admin50(text,jsonb) set schema teehee;
revoke all on function teehee.teehee_admin50(text,jsonb) from public,anon,authenticated;
create function public.teehee_admin(k text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 cmd text:=p->>'cmd'; who int; kind0 text; person text:=trim(p->>'label');
 account_name text:=lower(trim(p->>'username')); level0 text:=p->>'role';
 actor_name text; result jsonb; start_min int; end_min int; login_row teehee.logins;
begin
 if p->>'op'='studio' and cmd in ('hire','account','access','enable','disable') then
  select coalesce(o.actor,'owner-key') into actor_name from teehee.owners o
   left join teehee.logins l on o.actor=l.username where o.digest=sha256(convert_to(k,'UTF8'))
   and (o.expires is null or o.expires>clock_timestamp())
   and (o.actor is null or (l.enabled and l.access_level='owner'));
  if not found then raise exception 'restricted'; end if;
  if cmd='hire' then
   kind0:=p->>'kind';start_min:=(p->>'lo')::int;end_min:=(p->>'hi')::int;
   if not coalesce(kind0 in ('desk','nail','spa','hair') and person ~ '^[^<>&"[:cntrl:]]{1,35}$'
     and start_min>=540 and end_min<=1200 and start_min<end_min and start_min%5=0 and end_min%5=0,false) then raise exception 'shift'; end if;
   lock table teehee.staff in share row exclusive mode;
   select coalesce(max(id),0)+1 into who from teehee.staff;
   insert into teehee.staff(id,kind,label,lo,hi) values(who,kind0,person,start_min,end_min);
  elsif cmd='account' then
   who:=(p->>'worker')::int;
   select kind into strict kind0 from teehee.staff where id=who for update;
  else
   select * into login_row from teehee.logins where username=account_name and access_level<>'owner' for update;
   if not found then raise exception 'restricted'; end if;
   who:=login_row.staff_id;
   select kind into strict kind0 from teehee.staff where id=who;
  end if;
  if cmd='hire' and level0='none' then
   account_name:=null;
  elsif cmd in ('enable','disable') then
   update teehee.logins set enabled=(cmd='enable') where username=account_name;
  else
   if not coalesce(level0 in ('tech','cashier','manager') and (level0<>'tech' or kind0<>'desk')
     and account_name ~ '^[a-z0-9_.-]{3,32}$',false) then raise exception 'invalid_account'; end if;
   if cmd<>'access' or coalesce(p->>'password','')<>'' then
    if length(trim(coalesce(p->>'password','')))<12 or octet_length(p->>'password')>72 then raise exception 'invalid_account'; end if;
   end if;
   if cmd='access' then
    update teehee.logins set access_level=level0,
      hash=case when coalesce(p->>'password','')='' then hash else extensions.crypt(p->>'password',extensions.gen_salt('bf',10)) end
     where username=account_name;
   else
    if exists(select from teehee.logins where staff_id=who) then raise exception 'linked_account'; end if;
    insert into teehee.logins(username,hash,access_level,staff_id)
    values(account_name,extensions.crypt(p->>'password',extensions.gen_salt('bf',10)),level0,who)
    on conflict(username) do nothing;
    if not found then raise exception 'duplicate_username'; end if;
   end if;
  end if;
  if account_name is not null then delete from teehee.owners where actor=account_name; end if;
  insert into teehee.accounts_log(actor,action,ref) values(actor_name,cmd,concat_ws(' · ',who::text,account_name,level0));
  update teehee.studio set rev=gen_random_uuid();
  p:='{"op":"read"}';
 end if;
 result:=teehee.teehee_admin50(k,p);
 if result->>'access' in ('owner','manager','cashier','tech') then
  result:=result||jsonb_build_object('staff',(select jsonb_agg(s order by id) from teehee.staff s
   where result->>'access' in ('owner','manager') or s.kind<>'desk' or s.id=(result->>'staffId')::int));
 end if;
 return result;
end $$;
revoke all on function public.teehee_admin(text,jsonb) from public;
grant execute on function public.teehee_admin(text,jsonb) to anon,authenticated;
