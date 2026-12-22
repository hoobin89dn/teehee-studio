const api='https://ucjommrymhlasapdahyu.supabase.co/rest/v1/rpc/teehee_';
const publishable='sb_publishable_4AfT_GlJqOMSHyoFo1Jhmg_O9zc8Yzw';
const statusBox=$('#availability'), team=$('#team');
let editing=null,requests=0,sending=false,visits=[],choices={},assignments=new Map();
let roster=[],menuReady=false;
const storage='teehee-appointments';
try{visits=JSON.parse(localStorage.getItem(storage)||'[]');if(!Array.isArray(visits))visits=[];visits=visits.filter(v=>v.day>=new Date(Date.now()+25200000).toISOString().slice(0,10))}catch{}
async function rpc(name,body){
 const res=await fetch(api+name,{method:'POST',headers:{apikey:publishable,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const error=res.ok?'':await res.text();
 if(error.includes('invalid_reward'))throw Error('Voucher không hợp lệ, đang được giữ hoặc không khớp số điện thoại.');
 if(error.includes('menu_changed'))throw Error('Giá hoặc thời lượng vừa đổi. Hãy tải lại trang.');
 if(error.includes('too_many_visits'))throw new Error('Mỗi số điện thoại được giữ tối đa 3 lịch sắp tới.');
 if(!res.ok)throw new Error(res.status===409?'Khung giờ vừa có khách đặt. Vui lòng chọn lại.':'Không xử lý được lịch. Kiểm tra kết nối và thông tin.');
 return res.json();
}
const vnDay=(offset=0)=>new Date(Date.now()+25200000+offset*86400000).toISOString().slice(0,10);
const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const firstWorker={nail:1,spa:3,hair:5};
function freeTimes(day,duration,busy,now=Date.now()){
 const midnightVN=Date.parse(day+'T00:00:00+07:00');
 const result=[];
 for(let start=540;start+duration<=1200;start+=30){
  if(midnightVN+start*60000<=now)continue;
  if(busy.some(([from,to])=>start<to&&start+duration>from))continue;
  result.push(start);
 }
 return result;
}
function initSchedule(){
 date.min=vnDay();date.max=vnDay(90);
 if(!date.value||date.value<date.min)date.value=vnDay(1);
 showVisits();
}
function showTimes(){
 const start=Number(hour.value);
 if(hour.value)statusBox.textContent='Dự kiến kết thúc '+clock(start+bag.quote().time)+' · Giờ Việt Nam';
}
hour.onchange=showTimes;
async function slots(){
 const version=++requests,q=bag.quote(coupon.value),day=date.value,prior=hour.value;
 confirmSlot.disabled=true;hour.replaceChildren();assignments.clear();
 team.innerHTML=q.rows.map(row=>`<label>${row.name}<select data-group="${row.group}"><option value="0">Tự chọn nhân viên còn trống</option>${[0,1].map(j=>`<option value="${firstWorker[row.group]+j}">${roster[firstWorker[row.group]+j-1]?.label||categories[row.group]}</option>`).join('')}</select></label>`).join('');
 for(const select of team.children){
  const el=select.querySelector('select');el.value=choices[el.dataset.group]||0;
  el.onchange=()=>{choices[el.dataset.group]=+el.value;slots()};
 }
 if(!q.rows.length||!day||!date.validity.valid){statusBox.textContent='Chọn ngày trong 90 ngày tới.';return}
 statusBox.textContent='Đang kiểm tra giờ trống…';
 try{
  if(!menuReady){statusBox.textContent='Đang cập nhật menu. Nếu mạng lỗi, hãy tải lại trang.';return}
  const busy=await rpc('busy',{d:day});
  if(version!==requests)return;
  for(const start of freeTimes(day,q.time,[])){
   let pos=start;const ids=[];
   for(const row of q.rows){
    const first=firstWorker[row.group],want=choices[row.group];
    const worker=(want?[want]:[first,first+1]).find(w=>!busy.some(x=>x.worker===w&&pos<x.hi&&pos+row.time>x.lo));
    if(!worker)break;
    ids.push(worker);pos+=row.time;
   }
   if(ids.length===q.rows.length){assignments.set(start,ids);hour.add(new Option(clock(start),start))}
  }
  if(!hour.length){statusBox.textContent='Hết giờ phù hợp. Thử ngày khác hoặc đổi nhân viên.';return}
  if(assignments.has(+prior))hour.value=prior;
  showTimes();confirmSlot.disabled=!q.valid||sending;
 }catch{if(version===requests)statusBox.textContent='Không tải được lịch. Chọn lại ngày để thử lại.'}
}
function persist(){
 try{localStorage.setItem(storage,JSON.stringify(visits));return true}catch{return false}
}
function showVisits(){
 const root=$('#visits');root.replaceChildren();
 for(const visit of visits){
  const line=document.createElement('article'),p=document.createElement('p');
  p.textContent=visit.note;line.append(p);
  const btn=(title,fn)=>{const el=document.createElement('button');el.type='button';el.textContent=title;el.onclick=fn;line.append(el)};
  if(Date.parse(visit.day+'T'+clock(visit.start)+':00+07:00')>Date.now()){
   btn('Đổi lịch',()=>{
    editing=visit;choices={};date.value=visit.day;coupon.value=visit.promo;
    bag.replace(visit.ids);book();confirmSlot.textContent='Xác nhận đổi lịch';
   });
   btn('Hủy lịch',async()=>{
    if(!confirm('Hủy lịch '+visit.note+'?'))return;
    try{
     if(!await rpc('cancel',{manage:visit.manage}))throw Error();
     visits=visits.filter(v=>v!==visit);persist();resetEdit();showVisits();slots();line.remove();
     panel('Đã hủy lịch',visit.note);
    }catch{p.textContent='Không hủy được. Vui lòng thử lại. '+visit.note}
   });
  }
  root.append(line);
  rpc('status',{manage:visit.manage}).then(stage=>{
   const labels={pending:'Chờ xác nhận',confirmed:'Đã xác nhận',cancel:'Đã hủy',active:'Đang làm',done:'Hoàn tất'};
   p.textContent=(labels[stage]||'Chưa xác định')+' · '+visit.note;
   if(!['pending','confirmed'].includes(stage))line.replaceChildren(p);
  }).catch(()=>{p.textContent='Chưa đồng bộ · '+visit.note});
 }
}
function resetEdit(){editing=null;$('#client').value='';$('#phone').value='';confirmSlot.textContent='Xác nhận đặt lịch'}
modal.addEventListener('close',resetEdit);
form.onsubmit=async e=>{
 e.preventDefault();
 const q=bag.quote(coupon.value),start=+hour.value,workers=assignments.get(start);
 if(sending||!q.valid||!workers||!q.rows.length||confirmSlot.disabled)return;
 const day=date.value,ids=q.rows.map(i=>i.id),promo=coupon.value.trim().toUpperCase();
 const data={d:day,t:start,ids,staff_ids:workers,client_name:$('#client').value.trim(),client_phone:$('#phone').value,promo,manage:editing?.manage||null};
 sending=true;form.inert=true;confirmSlot.disabled=true;$('#close').disabled=true;statusBox.textContent='Đang lưu lịch…';
 try{
  const result=await rpc('book',{...data,expected:q.total,minutes:q.time});
  const note=day.split('-').reverse().join('/')+' · '+clock(start)+' – '+clock(start+q.time)+'\n'+q.rows.map((i,j)=>i.name+' · '+roster[workers[j]-1].label).join('\n')+'\n'+money(result.total)+' · Mã '+result.code.slice(0,8).toUpperCase();
  visits=[{day,start,ids,promo,note,manage:result.manage},...visits.filter(v=>v.manage!==result.manage)];
  const ok=persist(),title=editing?'Đã đổi lịch':'Đã đặt lịch';
  resetEdit();coupon.value='';bag.clear();choices={};$('#client').value='';$('#phone').value='';
  panel(title,note+(ok?'\nMở Đặt lịch để xem, đổi hoặc hủy trên máy này.':'\nKhông lưu được trên máy. Hãy ghi lại mã lịch.'));
 }catch(err){await slots();statusBox.textContent=err.message+' Vui lòng kiểm tra trước khi đặt lại.';statusBox.scrollIntoView({block:'center'})}
 finally{sending=false;form.inert=false;$('#close').disabled=false}
};
modal.addEventListener('cancel',e=>{if(sending)e.preventDefault()});
renderBag();
rpc('menu',{}).then(({staff,catalog})=>{
 roster=staff;
 for(const c of catalog){
  if(!items[c.id]){
   const item={id:c.id,name:c.label,tag:c.tag,src:c.photo,keywords:c.label,desc:'Mẫu mới tại TeeHee'};
   items[c.id]=item;gallery.unshift(item);
  }
  Object.assign(items[c.id],{cost:c.price,time:c.minutes,price:money(c.price)});
 }
 menuReady=true;
 $('#filters [aria-pressed="true"]')?.click();
 $('#careFilter [aria-pressed="true"]')?.click();
 renderPrices();renderOptions();bundles();renderBag();
}).catch(()=>{statusBox.textContent='Không tải được menu mới. Hãy tải lại trang.'});

const cardPass=$('#cardPass'),clubResult=$('#clubResult')
let cardRequest=0
function clearCard(){
 cardRequest++;cardPass.value='';clubResult.replaceChildren();$('#club').open=false
}
modal.addEventListener('close',clearCard)
window.addEventListener('pagehide',clearCard)
cardPass.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#lookup').click()}}
$('#lookup').onclick=async()=>{
 const version=++cardRequest,pass=cardPass.value.trim()
 clubResult.textContent='Đang tra thẻ…'
 if(!/^[0-9A-F]{24}$/i.test(pass)){clubResult.textContent='Mã thẻ cần đủ 24 ký tự.';return}
 try{
  const member=await rpc('card',{pass})
  if(version!==cardRequest)return
  cardPass.value=''
  if(!member){clubResult.textContent='Không tìm thấy thẻ. Vui lòng kiểm tra mã.';return}
  clubResult.innerHTML=membership(member)
  const info=document.createElement('p')
  info.textContent=member.codes.length?'Voucher 50.000 ₫ còn dùng được':member.balance>=100?'Bạn có thể đổi quà tại quầy.':'Chưa có voucher khả dụng.'
  clubResult.append(info)
  for(const code of member.codes){
   const apply=document.createElement('button')
   apply.type='button';apply.textContent='Áp dụng · '+code
   apply.onclick=()=>{
    coupon.value=code;totals()
    if(!bag.quote().rows.length)service.focus()
    else coupon.focus()
   }
   clubResult.append(apply)
  }
 }catch{if(version===cardRequest)clubResult.textContent='Chưa thể tra thẻ. Hãy thử lại.'}
}
function openClub(){
 book()
 $('#club').open=true
 cardPass.focus()
}
$('#openClub').onclick=openClub
if(location.hash==='#club')openClub()
