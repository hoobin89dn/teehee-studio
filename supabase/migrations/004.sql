create function public.teehee_status(manage uuid) returns text language sql stable security definer set search_path='' as $$
 select case when cancelled then 'cancel' else stage end from teehee.visits where secret=manage
$$;
revoke all on function public.teehee_status(uuid) from public;
grant execute on function public.teehee_status(uuid) to anon,authenticated;
