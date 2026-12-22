-- Provision the bcrypt hash separately. No credentials in migrations.
create table teehee.logins (
 username text primary key, hash text not null, failures int not null default 0,
 locked_until timestamptz
);
alter table teehee.logins enable row level security;
revoke all on teehee.logins from public,anon,authenticated;
alter table teehee.owners add expires timestamptz;

create function public.teehee_login(username text, password text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare account teehee.logins; token text;
begin
 select * into account from teehee.logins l where l.username=$1 for update;
 if not found then return '{}'::jsonb; end if;
 if account.locked_until>clock_timestamp() then return '{"locked":true}'::jsonb; end if;
 if octet_length(password) between 1 and 72 and extensions.crypt(password,account.hash)=account.hash then
  update teehee.logins l set failures=0,locked_until=null where l.username=$1;
  delete from teehee.owners where expires<=clock_timestamp();
  token:=encode(extensions.gen_random_bytes(32),'hex');
  insert into teehee.owners values(sha256(convert_to(token,'UTF8')),clock_timestamp()+interval '15 minutes');
  return jsonb_build_object('token',token);
 end if;
 -- Return normally so the failed attempt commits.
 update teehee.logins l set failures=(failures+1)%5,
 locked_until=case when failures=4 then clock_timestamp()+interval '15 minutes' end
 where l.username=$1;
 return jsonb_build_object('locked',account.failures=4);
end $$;

create function public.teehee_logout(k text) returns void
language sql security definer set search_path='' as $$
 delete from teehee.owners where digest=sha256(convert_to(k,'UTF8')) and expires is not null
$$;

alter function public.teehee_admin(text,jsonb) set schema teehee;
revoke all on function teehee.teehee_admin(text,jsonb) from public,anon,authenticated;
create function public.teehee_admin(k text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from teehee.owners where digest=sha256(convert_to(k,'UTF8'))
   and (expires is null or expires>clock_timestamp())) then
  raise exception 'denied' using errcode='42501';
 end if;
 return teehee.teehee_admin(k,p);
end $$;
revoke all on function public.teehee_admin(text,jsonb),public.teehee_login(text,text),public.teehee_logout(text) from public;
grant execute on function public.teehee_admin(text,jsonb),public.teehee_login(text,text),public.teehee_logout(text) to anon,authenticated;
