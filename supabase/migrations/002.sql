create function teehee.limit_visits() returns trigger language plpgsql set search_path='' as $$
begin
 if new.cancelled then return new; end if;
 perform pg_advisory_xact_lock(hashtext(new.phone));
 if (select count(*) from teehee.visits where phone=new.phone and id<>new.id and not cancelled and day+start_at*interval '1 minute'>now() at time zone 'Asia/Ho_Chi_Minh')>=3 then
  raise exception 'too_many_visits';
 end if;
 return new;
end $$;
create trigger limit_visits before insert or update on teehee.visits for each row execute function teehee.limit_visits();
create index appointments_phone_day on teehee.visits(phone,day) where not cancelled;
create view teehee.schedule with (security_invoker=true) as
 select v.day, to_char(time '00:00'+v.start_at*interval '1 minute','HH24:MI') as starts,
 upper(left(v.id::text,8)) as booking_code,v.customer,v.phone,
 (select string_agg(c.label||' ('||s.label||')',' → ' order by z.seq) from unnest(v.services,v.workers) with ordinality z(cid,sid,seq)
 join teehee.catalog c on c.id=z.cid join teehee.staff s on s.id=z.sid) as itinerary,
 v.duration,v.total*1000 as vnd,v.cancelled from teehee.visits v;
revoke all on teehee.schedule from public,anon,authenticated;
