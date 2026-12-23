alter table teehee.catalog add nail_section text check(nail_section in ('hand','foot'));
insert into teehee.catalog(id,kind,label,price,minutes,photo,tag,nail_section)
select 52+offset_id+n,'nail',title||' '||part,cost,duration,
 'https://hoobin89dn.github.io/teehee-studio/look'||pic||'.jpg','basic',section
from (values (0,'tay','hand'),(5,'chân','foot')) sides(offset_id,part,section)
cross join (values (0,'Cắt móng',30,15,7),(1,'Cắt da',50,20,1),
 (2,'Sơn gel',150,45,0),(3,'Đắp bột',250,75,3),(4,'Phá gel',50,20,7)) services(n,title,cost,duration,pic);
