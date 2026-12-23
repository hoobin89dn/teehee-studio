-- Deduplicate staff creation even if the reply is lost after commit.
create table teehee.hire_requests(
 digest bytea references teehee.owners(digest) on delete cascade,
 request_id uuid,
 primary key(digest,request_id)
);
alter table teehee.hire_requests enable row level security;
revoke all on teehee.hire_requests from public,anon,authenticated;

alter function public.teehee_admin(text,jsonb) rename to teehee_admin51;
alter function public.teehee_admin51(text,jsonb) set schema teehee;
revoke all on function teehee.teehee_admin51(text,jsonb) from public,anon,authenticated;

create function public.teehee_admin(k text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 fingerprint bytea:=sha256(convert_to(k,'UTF8'));
 token text;
 result jsonb;
begin
 if p->>'op'='read' and p->>'issue_session'='true' then
  -- Only a permanent owner key can start a new session. Never renew a token.
  if not exists(select from teehee.owners where digest=fingerprint and actor is null and expires is null)
   then raise exception 'denied' using errcode='42501'; end if;
  delete from teehee.owners where expires<=clock_timestamp();
  token:=encode(extensions.gen_random_bytes(32),'hex');
  insert into teehee.owners(digest,expires) values(sha256(convert_to(token,'UTF8')),clock_timestamp()+interval '15 minutes');
  result:=teehee.teehee_admin51(token,'{"op":"read"}');
  return result||jsonb_build_object('session_token',token);
 end if;
 if p->>'op'='studio' and p->>'cmd'='hire' and p->>'request_id' is not null then
  if not exists(select from teehee.owners where digest=fingerprint and (expires is null or expires>clock_timestamp()))
   then raise exception 'denied' using errcode='42501'; end if;
  insert into teehee.hire_requests values(fingerprint,(p->>'request_id')::uuid) on conflict do nothing;
  if not found then p:='{"op":"read"}'; end if;
 end if;
 return teehee.teehee_admin51(k,p);
end $$;
revoke all on function public.teehee_admin(text,jsonb) from public;
grant execute on function public.teehee_admin(text,jsonb) to anon,authenticated;
