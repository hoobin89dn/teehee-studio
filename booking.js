// Amounts are in thousands of VND. Services run sequentially in selection order.
const treatmentData = [
 ['Spa chăm sóc da','spa',390,75,'Cho những ngày bạn muốn làm sạch da và nghỉ ngơi nhẹ nhàng.', ['Làm sạch da','Tẩy tế bào chết dịu nhẹ','Đắp mặt nạ','Dưỡng ẩm và chống nắng']],
 ['Gội đầu dưỡng sinh','hair',220,60,'Dành cho bạn muốn thư giãn da đầu và chăm sóc mái tóc.', ['Làm ướt và gội sạch','Massage da đầu','Ủ dưỡng tóc','Sấy tạo kiểu nhẹ']],
 ['Spa cấp ẩm','spa',290,50,'Một khoảng nghỉ cho làn da khô, thiếu ẩm.', ['Làm sạch da','Đắp mặt nạ cấp ẩm','Massage thư giãn','Khóa ẩm bằng kem dưỡng']],
 ['Massage cổ vai gáy','spa',190,40,'Dành cho người ngồi lâu và muốn thả lỏng vùng vai gáy.', ['Làm ấm vùng cổ vai gáy','Massage nhẹ nhàng','Day ấn vùng vai gáy','Thư giãn và lau sạch dầu']],
 ['Gội thảo mộc','hair',140,35,'Cho người yêu hương thảo mộc và cảm giác sạch mát.', ['Làm ướt tóc','Gội bằng nước thảo mộc','Massage da đầu','Xả sạch và sấy khô']],
 ['Gội thư giãn chuyên sâu','hair',320,90,'Dành trọn 90 phút cho mái tóc và một buổi thư giãn dài.', ['Gội làm sạch sâu','Massage đầu, cổ và vai','Ủ dưỡng chuyên sâu','Sấy và tạo kiểu']]
];
const groupOf=item=>['basic','shine','art'].includes(item?.tag)?'nail':
 ['spa','hair'].includes(item?.tag)?item.tag:null;

let offers=[],shadeMap={},parallel=false
function planRows(rows,simultaneous){
 const sideTime=side=>rows.filter(i=>i.section===side).reduce((s,i)=>s+i.time,0)
 const h=sideTime('hand'),f=sideTime('foot'),both=!!(h&&f),together=both&&simultaneous
 const cursors={hand:0,foot:0,other:together?Math.max(h,f):0}
 for(const i of rows){
  const track=together&&i.section?i.section:'other'
  i.offset=cursors[track];cursors[track]+=i.time
 }
 return {both,together,time:cursors.other}
}
function assignTeam(rows,start,busy,prefs,roster){
 const selected=[]
 // Simultaneous hand and foot tracks each need one available nail technician at a time.
 const slots=rows.map(row=>{
  const lo=start+row.offset,hi=lo+row.time
  const workers=roster.filter(s=>s.kind===row.group&&(!prefs[row.id]||s.id===prefs[row.id]))
   .map(s=>s.id).filter(id=>!busy.some(x=>x.worker===id&&lo<x.hi&&hi>x.lo))
  return {lo,hi,workers}
 })
 const order=slots.map((_,i)=>i).sort((i,j)=>slots[i].lo-slots[j].lo||slots[i].workers.length-slots[j].workers.length)
 const failed=new Set()
 function solve(k){
  if(k===order.length)return true
  const i=order[k],slot=slots[i]
  const taken=order.slice(0,k).filter(j=>slots[j].hi>slot.lo).map(j=>selected[j])
  const key=k+':'+taken.join(',')
  if(failed.has(key))return false
  for(const w of slot.workers)if(!taken.includes(w)){
   selected[i]=w
   if(solve(k+1))return true
  }
  failed.add(key);return false
 }
 return solve(0)?selected:null
}
function quoteRows(list,code='',offer,day,custom=false){
 const rows=list.map(i=>({...i,group:groupOf(i)}));
 if(custom)for(const r of rows){
  const shade=shadeMap[r.id]
  if(r.accepts&&shade&&!rows.some(i=>i.id===shade.id)){r.shade=shade;r.cost+=shade.fee||0}
 }
 const groups=new Set(rows.map(i=>i.group));
 const subtotal=rows.reduce((sum,i)=>sum+i.cost,0);
 const {time,both,together}=planRows(rows,custom&&parallel);
 const exact=offers.filter(b=>b.ids.length===rows.length&&rows.every(i=>b.ids.includes(i.id)))
 const combo=Math.max(groups.size===3?15:groups.has('spa')&&groups.has('hair')?10:0,...exact.map(b=>b.rate));
 const normalized=code.trim().toUpperCase();
 const reward=/^TH-[A-F0-9]{16}$/.test(normalized);
 const rate=Math.max(combo,normalized==='TEEHEE'?5:0);
 const percent=Math.round(subtotal*rate/100);
 const gift=offer&&offer.code===normalized&&normalized.startsWith('TV-')?offer:null;
 const amount=subtotal-percent;
 const expired=gift?.expires&&day>gift.expires;
 const giftAmount=gift&&!expired&&amount>=gift.minimum?
  Math.min(amount,Math.max(0,Math.round(gift.kind==='percent'?amount*gift.value/100:gift.value))):0;
 const valid=!normalized||normalized==='TEEHEE'||(reward&&amount>=100)||giftAmount>0;
 const bonus=reward&&valid?50:giftAmount;
 const discount=percent+bonus;
 return {rows,both,together,reward,bonus,gift,expired,subtotal,time,discount,total:subtotal-discount,combo,rate,valid};
}

function createBag(items,onChange){
 const key='teehee-bag-v23', selected=new Set();
 const valid=id=>Number.isInteger(id)&&groupOf(items[id]);
 const put=id=>{if(valid(id))selected.add(id)};
 try{
  const saved=JSON.parse(localStorage.getItem(key)||'[]');
  if(Array.isArray(saved))saved.forEach(put);
 }catch{}
 function changed(){
  const ids=[...selected.values()];
  try{localStorage.setItem(key,JSON.stringify(ids))}catch{}
  onChange?.(ids);
 }
 return {
  add(id){if(valid(id)){put(id);changed()}},
  replace(ids){selected.clear();ids.forEach(put);changed()},
  remove(id){if(selected.delete(id))changed()},
  toggle(id){if(valid(id)){if(!selected.delete(id))put(id);changed()}},
  clear(){selected.clear();changed()},
  quote(code,offer,day){return quoteRows([...selected.values()].map(id=>items[id]),code,offer,day,true)}
 };
}

function suggest(rows,items){
 const groups=new Set(rows.map(groupOf));
 const target=groups.has('spa')&&groups.has('hair')?(groups.has('nail')?null:'nail')
  :groups.has('spa')?'hair':groups.has('hair')?'spa':null;
 if(!target)return null;
 return items.filter(i=>groupOf(i)===target).sort((a,b)=>a.cost-b.cost||a.id-b.id)[0]||null;
}
function availableSlots(day,minutes,now=new Date()){
 const d=new Date(day+'T00:00:00'), slots=[];
 if(!(minutes>0))return slots;
 for(let start=540;start+minutes<=1200;start+=30){
  const slot=new Date(d.getFullYear(),d.getMonth(),d.getDate(),Math.floor(start/60),start%60);
  if(slot>now)slots.push(String(Math.floor(start/60)).padStart(2,'0')+':'+String(start%60).padStart(2,'0'));
 }
 return slots;
}
