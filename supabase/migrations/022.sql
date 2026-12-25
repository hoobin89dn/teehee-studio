-- price is the extended line total in thousands of VND. Legacy lines imply one unit.
create function teehee.receipt_line(item jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
 line jsonb:=jsonb_build_object('label',trim(item->>'label'),'price',(item->>'price')::int);
 qty int;
 rate int;
begin
 if not (item ? 'qty' or item ? 'rate') then return line; end if;
 if not coalesce(item->>'qty' ~ '^[1-9][0-9]{0,4}$' and item->>'rate' ~ '^[1-9][0-9]{0,4}$',false)
 then raise exception 'sale_invalid'; end if;
 qty:=(item->>'qty')::int;
 rate:=(item->>'rate')::int;
 if qty::bigint*rate is distinct from (item->>'price')::int or qty::bigint*rate>10000
 then raise exception 'sale_invalid'; end if;
 if qty=1 then return line; end if;
 return line||jsonb_build_object('qty',qty,'rate',rate);
end $$;
revoke all on function teehee.receipt_line(jsonb) from public,anon,authenticated;

-- Keep the existing quote, payment and owner correction checks in place.
do $migration$
declare
 fn regprocedure; ddl text;
 old_line text:=$line$jsonb_build_object('label',trim(item->>'label'),'price',price)$line$;
begin
 foreach fn in array array['teehee.sale(jsonb)'::regprocedure,'public.teehee_admin(text,jsonb)'::regprocedure] loop
  ddl:=pg_get_functiondef(fn);
  if position(old_line in ddl)=0 then raise exception 'Unexpected receipt definition %',fn; end if;
  execute replace(ddl,old_line,'teehee.receipt_line(item)');
 end loop;
end $migration$;
