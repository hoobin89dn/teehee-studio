begin;
create schema teehee;
revoke all on schema teehee from public,anon,authenticated;
create table teehee.catalog(id int primary key,kind text,price int,minutes int,label text);
create table teehee.staff(id int primary key,kind text,label text);
insert into teehee.staff values (1,'nail','Nail 01'),(2,'nail','Nail 02'),(3,'spa','Spa 01'),(4,'spa','Spa 02'),(5,'hair','Gội 01'),(6,'hair','Gội 02');
insert into teehee.catalog values (0,'nail',180,45,'Cherry Wine'),
(1,'nail',250,65,'French Kiss'),
(2,'nail',240,55,'Rose Velvet'),
(3,'nail',350,90,'Sakura Bloom'),
(4,'nail',180,45,'Cocoa Silk'),
(5,'nail',260,60,'Pearl Glaze'),
(6,'nail',180,45,'Black Cherry'),
(7,'nail',180,45,'Lychee Milk'),
(8,'nail',180,45,'Pistachio'),
(9,'nail',180,45,'Blue Hour'),
(10,'nail',180,45,'Tangerine'),
(11,'nail',180,45,'Lilac Mist'),
(12,'nail',180,45,'Butter Cream'),
(13,'nail',180,45,'Deep Teal'),
(14,'nail',180,45,'Obsidian'),
(15,'nail',180,45,'Raspberry'),
(16,'nail',240,55,'Blue Velvet'),
(17,'nail',260,65,'Bubbly'),
(18,'nail',250,60,'Amethyst'),
(19,'nail',260,60,'Silver Mirror'),
(20,'nail',260,65,'Pink Aura'),
(21,'nail',240,55,'Pine Forest'),
(22,'nail',240,55,'Copper Dust'),
(23,'nail',270,60,'Opal Sky'),
(24,'nail',260,60,'Galaxy'),
(25,'nail',250,60,'Sunset'),
(26,'nail',310,75,'Cherry Pop'),
(27,'nail',350,90,'Porcelain'),
(28,'nail',290,70,'Ribbon'),
(29,'nail',310,75,'Daisy Field'),
(30,'nail',300,75,'Wild Honey'),
(31,'nail',290,70,'Cloud Nine'),
(32,'nail',290,70,'Love Letter'),
(33,'nail',320,80,'Amber Shell'),
(34,'nail',320,85,'Checkmate'),
(35,'nail',350,90,'Ocean Foam'),
(36,'nail',250,65,'Black Edge'),
(37,'nail',250,65,'Mint Line'),
(38,'nail',290,75,'Plum Gold'),
(39,'nail',320,80,'Pearl Drops'),
(40,'nail',330,80,'Crystal Kiss'),
(41,'nail',300,75,'Starry Night'),
(42,'nail',270,65,'Snow Tip'),
(43,'nail',340,85,'Meadow'),
(44,'nail',360,90,'Bridal Lace'),
(45,'nail',330,80,'Jade Marble'),
(46,'spa',390,75,'Spa chăm sóc da'),
(47,'hair',220,60,'Gội đầu dưỡng sinh'),
(48,'spa',290,50,'Spa cấp ẩm'),
(49,'spa',190,40,'Massage cổ vai gáy'),
(50,'hair',140,35,'Gội thảo mộc'),
(51,'hair',320,90,'Gội thư giãn chuyên sâu');
create table teehee.visits(
 id uuid primary key default gen_random_uuid(), secret uuid unique not null default gen_random_uuid(),
 customer text not null check(length(trim(customer)) between 2 and 80),
 phone text not null check(phone ~ '^0[0-9]{9}$'), day date not null, start_at int not null,
 services int[] not null, workers int[] not null, total int not null, duration int not null,
 cancelled boolean default false, created_at timestamptz default now()
);
create table teehee.occupied(
 visit uuid references teehee.visits on delete cascade, worker int references teehee.staff,
 day date, tick int, primary key(worker,day,tick)
);
create index on teehee.occupied(visit);
alter table teehee.visits enable row level security;
alter table teehee.occupied enable row level security;
alter table teehee.catalog enable row level security;
alter table teehee.staff enable row level security;

create function public.teehee_busy(d date) returns table(worker int,lo int,hi int)
language sql stable security definer set search_path='' as $$
 select worker,min(tick),max(tick)+5 from teehee.occupied where day=d group by worker,visit
$$;
create function public.teehee_reserve(d date,t int,ids int[],staff_ids int[],client_name text,client_phone text,promo text default '',manage uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v teehee.visits; n int; duration int; amount int; rate int; pos int; i int; part int; prior teehee.visits;
begin
 if d is null or t is null or d>(now() at time zone 'Asia/Ho_Chi_Minh')::date+90
 or d+t*interval '1 minute' <= now() at time zone 'Asia/Ho_Chi_Minh'
 or t<540 or t%30<>0 or cardinality(ids) not between 1 and 3
 or cardinality(staff_ids) is distinct from cardinality(ids) or promo not in ('','TEEHEE') then raise exception 'invalid'; end if;
 select count(distinct kind),sum(minutes),sum(price),
 case when count(*)=3 then 15 when bool_or(kind='spa') and bool_or(kind='hair') then 10 when promo='TEEHEE' then 5 else 0 end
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
create function public.teehee_cancel(manage uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare vid uuid;
begin
 update teehee.visits set cancelled=true where secret=manage and not cancelled
 and day+start_at*interval '1 minute'>now() at time zone 'Asia/Ho_Chi_Minh' returning id into vid;
 if not found then return false; end if;
 delete from teehee.occupied where visit=vid;
 return true;
end $$;
revoke all on all tables in schema teehee from public,anon,authenticated;
revoke all on function public.teehee_busy(date), public.teehee_reserve(date,int,int[],int[],text,text,text,uuid),public.teehee_cancel(uuid) from public;
grant execute on function public.teehee_busy(date), public.teehee_reserve(date,int,int[],int[],text,text,text,uuid),public.teehee_cancel(uuid) to anon,authenticated;
commit;
