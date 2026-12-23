const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const data=new Map();
const {createBag,availableSlots,suggest}=vm.runInNewContext(
 readFileSync(__dirname+'/../booking.js','utf8')+'\n;({createBag,availableSlots,suggest})',
 {localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}});
const items=[['basic',200,45],['spa',390,75],['hair',220,60],['art',300,90]].map(([tag,cost,time],id)=>({id,tag,cost,time}));
const bag=createBag(items);
assert.equal(bag.quote().total,0);
bag.add(1);assert.equal(bag.quote().total,390);
assert.equal(suggest(bag.quote().rows,items).id,2);
bag.add(2);assert.equal(bag.quote('TEEHEE').total,549);
const voucher='TH-0123456789ABCDEF'
assert.equal(bag.quote(voucher).total,499)
assert.equal(bag.quote(voucher.toLowerCase()).valid,true)
assert.equal(bag.quote('TH-1234').valid,false)
const cheap=createBag([{id:0,tag:'basic',cost:99,time:30}])
cheap.add(0);assert.equal(cheap.quote(voucher).valid,false)
bag.add(0);assert.equal(bag.quote().total,688);
assert.equal(bag.quote().time,180);
bag.add(3);bag.add(3);assert.equal(bag.quote().rows.length,4);
assert.equal(bag.quote().total,943);
assert.equal(createBag(items).quote().time,270);
bag.toggle(3);assert.equal(bag.quote().total,688);
bag.toggle(3);bag.remove(0);assert.equal(bag.quote().time,225);
bag.replace([0]);assert.equal(bag.quote(' teehee ').total,190);
assert.equal(bag.quote('SAI').valid,false);
data.set('teehee-bag-v23','[0,3,-1,null,900]');
assert.equal(createBag(items).quote().total,500);
const now=new Date(2030,1,3,9,0);
const slots=availableSlots('2030-02-03',180,now);
assert.equal(slots[0],'09:30');assert.equal(slots.at(-1),'17:00');
assert.equal(availableSlots('2030-02-02',45,now).length,0);
console.log('Booking tests passed');
bag.replace([1,2])
const gift={code:'TV-TEST',kind:'percent',value:15,minimum:500,expires:'2030-04-03'}
assert.equal(bag.quote(gift.code,gift,'2030-04-03').total,467)
assert.equal(bag.quote(gift.code,gift,'2030-04-04').valid,false)
assert.equal(bag.quote(gift.code,{...gift,minimum:550},'2030-04-03').valid,false)
assert.equal(bag.quote(gift.code,{...gift,kind:'fixed',value:800},'2030-04-03').total,0)
