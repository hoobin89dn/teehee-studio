// Amounts are in thousands of VND. One appointment has one slot per category.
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

function quoteRows(list,code='',offer,day){
 const rows=list.map(i=>({...i,group:groupOf(i)}));
 const groups=new Set(rows.map(i=>i.group));
 const subtotal=rows.reduce((sum,i)=>sum+i.cost,0);
 const time=rows.reduce((sum,i)=>sum+i.time,0);
 const combo=groups.size===3?15:groups.has('spa')&&groups.has('hair')?10:0;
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
 return {rows,reward,bonus,gift,expired,subtotal,time,discount,total:subtotal-discount,combo,rate,valid};
}

function createBag(items,onChange){
 const key='teehee-bag-v23', selected=new Map();
 const valid=id=>Number.isInteger(id)&&groupOf(items[id]);
 const put=id=>{if(valid(id))selected.set(groupOf(items[id]),id)};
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
  remove(id){
   const key=groupOf(items[id]);
   if(selected.get(key)===id){selected.delete(key);changed()}
  },
  clear(){selected.clear();changed()},
  quote(code,offer,day){return quoteRows([...selected.values()].map(id=>items[id]),code,offer,day)}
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
