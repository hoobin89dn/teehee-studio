alter table teehee.receipts add column revision uuid not null default gen_random_uuid();
create table teehee.receipt_history(
 revision uuid primary key, receipt uuid not null, actor text not null,
 action text not null, reason text not null, prior jsonb not null,
 changed_at timestamptz not null default clock_timestamp()
);
alter table teehee.receipt_history enable row level security;
revoke all on teehee.receipt_history from public,anon,authenticated;

-- A delayed checkout retry must never recreate a voided receipt.
create index receipt_history_void on teehee.receipt_history(receipt) where action='receipt_delete';
create function teehee.check_void_receipt() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select from teehee.receipt_history where receipt=new.id and action='receipt_delete') then
  raise exception 'receipt_changed';
 end if;
 return new;
end $$;
create trigger check_void_receipt before insert on teehee.receipts for each row execute function teehee.check_void_receipt();

-- A completed visit can change only during an audited correction of its current receipt.
create or replace function teehee.visit_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if old.stage='done' and not old.cancelled and exists(
   select from teehee.receipts r join teehee.receipt_history h on h.revision=r.revision and h.receipt=r.id
   where r.visit=old.id and ((h.action='receipt_edit' and new.stage='done')
    or (h.action='receipt_delete' and new.stage='active' and not r.walk_in))
  ) then return new; end if;
  if old.stage='done' or old.cancelled or (old.stage='active' and new.stage<>'done') then raise exception 'closed'; end if;
  if new.stage<>old.stage or new.cancelled then return new; end if;
  new.stage:='pending';
 end if;
 new.parts:=array(select minutes from unnest(new.services) with ordinality z(i,n) join teehee.catalog c on c.id=z.i order by n);
 return new;
end $$;

alter function public.teehee_admin(text,jsonb) rename to teehee_admin54;
alter function public.teehee_admin54(text,jsonb) set schema teehee;
revoke all on function teehee.teehee_admin54(text,jsonb) from public,anon,authenticated;
create function public.teehee_admin(k text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 op text:=p->>'op'; actor_name text; r teehee.receipts; v teehee.visits;
 reason0 text:=trim(p->>'reason'); item jsonb; price int; amt int:=0; reduction int;
 items jsonb:='[]'; customer0 text; deposit int;
begin
 if op is null or op not in ('receipt_edit','receipt_delete') then
  return teehee.teehee_admin54(k,p);
 end if;
 select coalesce(o.actor,'owner-key') into actor_name from teehee.owners o
 left join teehee.logins l on l.username=o.actor
 where o.digest=sha256(convert_to(k,'UTF8')) and (o.expires is null or o.expires>clock_timestamp())
 and (o.actor is null or (l.enabled and l.access_level='owner'));
 if not found then raise exception 'restricted'; end if;
 select * into r from teehee.receipts where id=(p->>'receipt')::uuid for update;
 if not found or r.revision::text is distinct from p->>'revision' then raise exception 'receipt_changed'; end if;
 if coalesce(length(reason0),0) not between 2 and 200 then raise exception 'receipt_reason'; end if;
 if r.visit is not null then
  perform pg_advisory_xact_lock(hashtext(r.phone));
  select * into v from teehee.visits where id=r.visit for update;
  if not found or v.stage<>'done' or v.cancelled or v.total<>r.total or (r.walk_in and cardinality(v.services)<>0)
   then raise exception 'receipt_changed'; end if;
  select paid into deposit from teehee.details where visit=r.visit for update;
 end if;
 insert into teehee.receipt_history(revision,receipt,actor,action,reason,prior)
 values(r.revision,r.id,actor_name,op,reason0,to_jsonb(r));
 if op='receipt_delete' then
  -- Release only vouchers used at checkout. Booking vouchers stay with the visit.
  update teehee.rewards set visit=null where visit=r.visit and code=r.voucher;
  delete from teehee.ops where kind='earned' and label=r.visit::text;
  if not r.walk_in then
   update teehee.visits set stage='active',total=(r.lines->0->>'price')::int where id=r.visit;
   update teehee.activity set archived=null where visit=r.visit;
  end if;
  delete from teehee.receipts where id=r.id;
  if r.walk_in and r.visit is not null then
   delete from teehee.visits where id=r.visit and cardinality(services)=0;
   update teehee.customers set revision=gen_random_uuid() where phone=r.phone;
  end if;
 else
  customer0:=trim(p->>'customer');
  reduction:=(p->>'discount')::int;
  if coalesce(length(customer0),0) not between 2 and 80 or coalesce(p->>'method','') not in ('cash','transfer')
   or jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') not between 1 and (case when r.walk_in then 30 else 31 end)
   then raise exception 'sale_invalid'; end if;
  for item in select * from jsonb_array_elements(p->'lines') loop
   price:=(item->>'price')::int;
   if not r.walk_in and items='[]' then
    if item is distinct from r.lines->0 then raise exception 'sale_invalid'; end if;
   elsif price is null or price not between 1 and 10000 or coalesce(length(trim(item->>'label')),0) not between 1 and 80 then
    raise exception 'sale_invalid';
   end if;
   amt:=amt+price;
   items:=items||jsonb_build_object('label',trim(item->>'label'),'price',price);
  end loop;
  if r.voucher is not null and (items<>r.lines or reduction<>r.discount) then raise exception 'receipt_voucher'; end if;
  if reduction is null or reduction<0 or amt-reduction<coalesce(deposit,0) then raise exception 'sale_invalid'; end if;
  amt:=amt-reduction;
  if r.visit is not null then
   update teehee.visits set customer=customer0,total=amt where id=r.visit;
   if amt<>r.total then
    if r.total=0 and exists(select from teehee.ops where kind='earned' and label=r.visit::text and not (info ? 'receipt_ratio'))
     then raise exception 'receipt_rate'; end if;
    update teehee.ops set
     info=info||jsonb_build_object('receipt_ratio',coalesce((info->>'receipt_ratio')::numeric,amount/nullif(r.total,0),0)),
     amount=round(amt*coalesce((info->>'receipt_ratio')::numeric,amount/nullif(r.total,0),0),3)
     where kind='earned' and label=r.visit::text;
   end if;
  end if;
  update teehee.receipts set customer=customer0,method=p->>'method',lines=items,discount=reduction,total=amt,
   revision=gen_random_uuid() where id=r.id;
 end if;
 if r.phone is not null and exists(select from teehee.members where phone=r.phone and balance<0)
  then raise exception 'receipt_points'; end if;
 insert into teehee.accounts_log(actor,action,ref) values(actor_name,op,r.id::text);
 update teehee.studio set rev=gen_random_uuid() where teehee.studio.id is true;
 return teehee.teehee_admin54(k,'{"op":"read"}');
end $$;
revoke all on function public.teehee_admin(text,jsonb) from public;
grant execute on function public.teehee_admin(text,jsonb) to anon,authenticated;
