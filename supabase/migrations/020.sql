-- The API enforces safeupdate. Target the singleton studio row by its boolean PK.
-- Preserve each deployed function's signature, security settings and grants.
do $migration$
declare
 fn regprocedure;
 ddl text;
begin
 foreach fn in array array[
  'teehee.teehee_admin51(text,jsonb)'::regprocedure,
  'teehee.teehee_admin50(text,jsonb)'::regprocedure,
  'teehee.run_campaigns()'::regprocedure
 ] loop
  ddl:=pg_get_functiondef(fn);
  if ddl not like '%update teehee.studio set rev=gen_random_uuid();%' then
   raise exception 'Unexpected studio update in %',fn;
  end if;
  execute regexp_replace(ddl, '(update teehee[.]studio set (rev|bank|brand)=[^;]+);',
   '\1 where teehee.studio.id is true;', 'g');
 end loop;
end $migration$;
