create or replace function public.teehee_reserve(d date,t int,ids int[],staff_ids int[],client_name text,client_phone text,promo text default '',manage uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v teehee.visits; n int; duration int; amount int; rate int; pos int; i int; part int; prior teehee.visits;
begin
 if d is null or t is null or d>(now() at time zone 'Asia/Ho_Chi_Minh')::date+90
 or d+t*interval '1 minute' <= now() at time zone 'Asia/Ho_Chi_Minh'
 or t<540 or t%30<>0 or ids is null or cardinality(ids)=0 or array_ndims(ids)<>1 or array_lower(ids,1)<>1
 or array_ndims(staff_ids)<>1 or array_lower(staff_ids,1)<>1
 or cardinality(staff_ids) is distinct from cardinality(ids) or promo not in ('','TEEHEE') then raise exception 'invalid'; end if;
 select count(*),sum(minutes),sum(price),
 case when count(distinct kind)=3 then 15 when bool_or(kind='spa') and bool_or(kind='hair') then 10 when promo='TEEHEE' then 5 else 0 end
 into n,duration,amount,rate from teehee.catalog where id=any(ids);
 if n=0 or n<>cardinality(ids) or t+duration>1200 then raise exception 'invalid'; end if;
 amount:=amount-round(amount*rate/100.0);
 if client_phone is null or client_phone !~ '^0[0-9]{9}$' then raise exception 'invalid'; end if;
 if manage is not null then
  select * into prior from teehee.visits where secret=manage and not cancelled for update;
  if not found or prior.day+prior.start_at*interval '1 minute'<=now() at time zone 'Asia/Ho_Chi_Minh' then raise exception 'inactive'; end if;
  delete from teehee.occupied where visit=prior.id;
 end if;
 insert into teehee.visits(id,secret,customer,phone,day,start_at,services,workers,total,duration)
 values(coalesce(prior.id,gen_random_uuid()),coalesce(prior.secret,gen_random_uuid()),client_name,client_phone,d,t,ids,staff_ids,amount,duration)
 on conflict(id) do update set day=d,start_at=t,customer=client_name,phone=client_phone,services=ids,workers=staff_ids,total=excluded.total,duration=excluded.duration
 returning * into v;
 pos:=t;
 for i in 1..n loop
  select c.minutes into strict part from teehee.catalog c join teehee.staff s using(kind) where c.id=ids[i] and s.id=staff_ids[i];
  insert into teehee.occupied select v.id,staff_ids[i],d,j from generate_series(pos,pos+part-5,5) j;
  pos:=pos+part;
 end loop;
 return jsonb_build_object('code',v.id,'manage',v.secret,'total',v.total);
end $$;

-- Separate non-contiguous work by the same technician within a visit.
create or replace function public.teehee_busy(d date) returns table(worker int,lo int,hi int)
language sql stable security definer set search_path='' as $$
 select worker,min(tick),max(tick)+5 from (
  select worker,tick,tick-5*row_number() over(partition by worker order by tick) as block_id
  from teehee.occupied where day=d
 ) ticks group by worker,block_id
 union all select id,540,lo from teehee.staff where lo>540
 union all select id,hi,1200 from teehee.staff where hi<1200
$$;
