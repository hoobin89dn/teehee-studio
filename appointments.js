const api='https://ucjommrymhlasapdahyu.supabase.co/rest/v1/rpc/teehee_';
const publishable='sb_publishable_4AfT_GlJqOMSHyoFo1Jhmg_O9zc8Yzw';
const statusBox=$('#availability'), team=$('#team');
let editing=null,requests=0,sending=false,visits=[],choices={},assignments=new Map();
let roster=[],menuReady=false,bankInfo={};
const storage='teehee-appointments';
try{visits=JSON.parse(localStorage.getItem(storage)||'[]');if(!Array.isArray(visits))visits=[];visits=visits.filter(v=>v.day>=new Date(Date.now()+25200000-90*86400000).toISOString().slice(0,10))}catch{}
async function rpc(name,body){
 const res=await fetch(api+name,{method:'POST',headers:{apikey:publishable,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const error=res.ok?'':await res.text();
 if(error.includes('deposit_locked'))throw Error('Lịch đã nhận cọc. Liên hệ tiệm để xử lý cọc trước khi đổi hoặc hủy.')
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
let step=0,kind='nail'
const panes=[...form.querySelectorAll('.pane')],journey=[...$('#journey').children]
let nailSection='hand'
$('#bookSections').innerHTML=$('#nailSections').innerHTML
function showNailCare(){
 $('#polish').hidden=nailSection!=='color'
 $('#careRows').hidden=nailSection==='color'
 if(nailSection==='color'||!menuReady)return
 $('#careRows').innerHTML=items.filter(i=>i.section===nailSection).map(i=>
  `<button type="button" data-id="${i.id}"><img alt="" src="${i.src}"><b>${i.name}<small>${i.time} phút</small></b><span>${i.price}　↗</span></button>`).join('')
}
function selectSection(value){
 nailSection=value
 for(const b of document.querySelectorAll('.nailTabs button'))b.setAttribute('aria-pressed',b.dataset.section===value)
 showNailCare()
 renderPicks()
 $('#picks').scrollLeft=0
}
for(const root of document.querySelectorAll('.nailTabs'))root.onclick=e=>{
 const button=e.target.closest('[data-section]')
 if(button)selectSection(button.dataset.section)
}
function renderPicks(){
 $('#bookSections').hidden=kind!=='nail'
 const list=items.filter(i=>groupOf(i)===kind&&(kind!=='nail'||(i.section||'color')===nailSection))
 const selected=bag.quote().rows.map(i=>i.id)
 service.innerHTML='<option value="">Chọn dịch vụ…</option>'+list.map(i=>`<option value="${i.id}">${selected.includes(i.id)?'✓ Bỏ · ':''}${i.name} · ${i.price}</option>`).join('')
 $('#picks').innerHTML=list.map(i=>
  `<button type="button" data-pick="${i.id}" aria-pressed="${selected.includes(i.id)}"><img loading="lazy" alt="" src="${i.src}"><b>${i.name}</b><small>${money(i.cost)} · ${i.time}′</small></button>`).join('')
}
$('#kinds').onclick=e=>{
 if(!e.target.dataset.kind)return
 kind=e.target.dataset.kind
 for(const b of $('#kinds').children)b.setAttribute('aria-pressed',b.dataset.kind===kind)
 renderPicks();$('#picks').scrollLeft=0
}
$('#picks').onclick=e=>{
 const b=e.target.closest('[data-pick]')
 if(b){bag.toggle(+b.dataset.pick);$('#picks [data-pick="'+b.dataset.pick+'"]').focus({preventScroll:true})}
}
function updateBar(){
 const q=bookingQuote()
 $('#amount').innerHTML=`<small>${q.rows.length?q.rows.length+' dịch vụ · '+q.time+' phút':'Chưa chọn dịch vụ'}</small><b>${money(q.total)}</b>`
 $('#menuNotice').textContent=!menuReady?'Đang tải bảng giá…':q.time>660?'Tổng thời gian vượt 11 giờ mở cửa. Hãy tách thành hai lịch.':''
 $('#nextStep').disabled=!q.rows.length||q.time>660||!menuReady||(step===1&&!hour.value)
 confirmSlot.disabled=!q.valid||!hour.value||!assignments.has(+hour.value)||sending||step!==2
 journey.forEach((b,i)=>{b.disabled=i>step;b.setAttribute('aria-current',i===step?'step':'false')})
}
function goStep(n){
 step=n
 $('#client').disabled=$('#phone').disabled=n!==2
 date.disabled=n!==1
 panes.forEach((p,i)=>p.hidden=n!==i)
 $('#title').textContent=[editing?'Đổi lịch hẹn':'Đặt lịch', 'Chọn ngày giờ','Kiểm tra lịch hẹn'][n]
 $('#prevStep').hidden=!n
 $('#nextStep').hidden=n===2
 $('#nextStep').textContent=n?'Tiếp tục →':'Chọn giờ →'
 confirmSlot.hidden=n!==2
 $('#bookingError').textContent=''
 if(n===1)slots()
 if(n===2){
  const q=bag.quote()
  $('#review').textContent=date.value.split('-').reverse().join('/')+'   ·   '+clock(+hour.value)+' – '+clock(+hour.value+q.time)+'\n'+q.rows.map((r,i)=>clock(+hour.value+r.offset)+' · '+r.name+(r.shade?' / '+r.shade.name:'')+'  ·  '+roster[assignments.get(+hour.value)[i]-1].label).join('\n')
  totals()
 }
 updateBar()
 $('#title').tabIndex=-1;$('#title').focus({preventScroll:true});modal.scrollTop=0
}
journey.forEach((b,i)=>b.onclick=()=>goStep(i))
$('#prevStep').onclick=()=>goStep(step-1)
$('#nextStep').onclick=()=>goStep(step+1)
$('#retry').onclick=()=>slots()
function drawDates(){
 $('#dates').innerHTML=Array.from({length:7},(_,i)=>{
  const d=vnDay(i),weekday=new Date(d).getUTCDay()
  return `<button type="button" data-date="${d}" aria-pressed="${date.value===d}">${['Hôm nay','Mai'][i]||(weekday?'Th '+(weekday+1):'CN')}<b>${d.slice(8)}/${d.slice(5,7)}</b></button>`
 }).join('')
}
$('#dates').onclick=e=>{
 const b=e.target.closest('[data-date]')
 if(b){date.value=b.dataset.date;date.onchange();$('#dates [aria-pressed=true]').focus({preventScroll:true})}
}
$('#times').onclick=e=>{
 if(!e.target.dataset.time)return
 hour.value=e.target.dataset.time
 for(const b of $('#times').children)b.setAttribute('aria-pressed',b.dataset.time===hour.value)
 showTimes();updateBar()
}
async function slots(){
 const version=++requests,q=bookingQuote(),day=date.value,prior=hour.value;
 hour.replaceChildren();assignments.clear();drawDates();$('#times').replaceChildren();$('#retry').hidden=true;updateBar()
 team.innerHTML=q.rows.map(row=>`<label>${row.name}<select data-service="${row.id}"><option value="0">Tự chọn nhân viên còn trống</option>${[0,1].map(j=>`<option value="${firstWorker[row.group]+j}">${roster[firstWorker[row.group]+j-1]?.label||categories[row.group]}</option>`).join('')}</select></label>`).join('');
 for(const select of team.children){
  const el=select.querySelector('select');el.value=choices[el.dataset.service]||0;
  el.onchange=()=>{choices[el.dataset.service]=+el.value;slots()};
 }
 if(!q.rows.length||!day||!date.validity.valid){statusBox.textContent='Chọn ngày trong 90 ngày tới.';return}
 statusBox.textContent='Đang kiểm tra giờ trống…';
 try{
  if(!menuReady){statusBox.textContent='Đang cập nhật menu. Nếu mạng lỗi, hãy tải lại trang.';return}
  const busy=await rpc('busy',{d:day});
  if(version!==requests)return;
  for(const start of freeTimes(day,q.time,[])){
   const ids=assignTeam(q.rows,start,busy,choices,firstWorker)
   if(ids){assignments.set(start,ids);hour.add(new Option(clock(start),start))}
  }
  if(!hour.length){$('#retry').hidden=false;statusBox.textContent='Hết giờ phù hợp. Thử ngày khác hoặc đổi nhân viên.';return}
  hour.value=assignments.has(+prior)?prior:'';
  $('#times').innerHTML=[...hour.options].map(o=>`<button type="button" data-time="${o.value}" aria-pressed="${o.selected}">${o.text}</button>`).join('')
  statusBox.textContent='Chọn giờ bắt đầu · Giờ Việt Nam';
  showTimes();updateBar();
 }catch{if(version===requests){$('#retry').hidden=false;statusBox.textContent='Không tải được lịch.'}}
}
function persist(){
 try{localStorage.setItem(storage,JSON.stringify(visits));return true}catch{return false}
}
function showVisits(){
 $('#pastBookings').hidden=!visits.length
 $('#pastBookings summary').textContent='Lịch của tôi ('+visits.length+')'
 const root=$('#visits');root.replaceChildren();
 for(const visit of visits){
  const line=document.createElement('article'),p=document.createElement('p');
  p.textContent=visit.note;line.append(p);
  const btn=(title,fn)=>{const el=document.createElement('button');el.type='button';el.textContent=title;el.onclick=fn;line.append(el)};
  if(Date.parse(visit.day+'T'+clock(visit.start)+':00+07:00')>Date.now()){
   btn('Đổi lịch',()=>{
    editing=visit;choices={};date.value=visit.day;coupon.value=visit.promo;
    shadeMap=Object.fromEntries(Object.entries(visit.colors||{}).filter(([,id])=>items[id]).map(([k,id])=>[k,items[id]]))
    parallel=!!visit.parallel;$('#memo').value=visit.memo||''
    bag.replace(visit.ids);book();confirmSlot.textContent='Xác nhận đổi lịch';
   });
   btn('Hủy lịch',async()=>{
    if(!confirm('Hủy lịch '+visit.note+'?'))return;
    try{
     if(!await rpc('cancel',{manage:visit.manage}))throw Error();
     visits=visits.filter(v=>v!==visit);persist();resetEdit();showVisits();slots();line.remove();
     panel('Đã hủy lịch',visit.note);
    }catch(err){p.textContent=(err.message.includes('cọc')?err.message:'Không hủy được. Vui lòng thử lại.')+' '+visit.note}
   });
  }
  root.append(line);
  rpc('status',{manage:visit.manage}).then(stage=>{
   const labels={pending:'Chờ xác nhận',confirmed:'Đã xác nhận',cancel:'Đã hủy',active:'Đang làm',done:'Hoàn tất'};
   p.textContent=(labels[stage]||'Chưa xác định')+' · '+visit.note;
   if(!['pending','confirmed'].includes(stage))line.replaceChildren(p);
   if(stage==='done')btn('Đánh giá',async()=>{
    const stars=Number(prompt('Bạn chấm bao nhiêu sao từ 1 đến 5?','5'))
    if(!Number.isInteger(stars)||stars<1||stars>5)return
    const feedback=prompt('Chia sẻ với TeeHee (tùy chọn)','')
    if(feedback===null)return
    try{if(await rpc('review',{manage:visit.manage,stars,feedback}))line.textContent='Cảm ơn bạn · '+'★'.repeat(stars)}catch{alert('Chưa lưu được đánh giá.')}
   })
  }).catch(()=>{p.textContent='Chưa đồng bộ · '+visit.note});
 }
}
function resetEdit(){editing=null;$('#client').value='';$('#phone').value='';confirmSlot.textContent='Xác nhận đặt lịch'}
modal.addEventListener('close',resetEdit);
form.onsubmit=async e=>{
 e.preventDefault();
 const q=bookingQuote(),start=+hour.value,workers=assignments.get(start);
 if(step!==2||sending||!q.valid||!workers||!q.rows.length||confirmSlot.disabled)return;
 const day=date.value,ids=q.rows.map(i=>i.id),promo=coupon.value.trim().toUpperCase();
 const data={d:day,t:start,ids,staff_ids:workers,client_name:$('#client').value.trim(),client_phone:$('#phone').value,promo,manage:editing?.manage||null};
 sending=true;form.inert=true;confirmSlot.textContent='Đang lưu…';confirmSlot.disabled=true;$('#close').disabled=true;$('#bookingError').textContent='Đang lưu lịch…';
 try{
  const colors=Object.fromEntries(q.rows.filter(i=>i.shade).map(i=>[i.id,i.shade.id]))
  const memo=$('#memo').value.trim(),photo=await privatePhoto($('#reference').files[0])
  const advanced=memo||photo||q.together||Object.keys(colors).length||offers.length||editing
  const result=await rpc(advanced?'plan':'book',{...data,expected:q.total,minutes:q.time,...(advanced?{options:{parallel:q.together,memo,photo,colors}}:{})});
  const note=day.split('-').reverse().join('/')+' · '+clock(start)+' – '+clock(start+q.time)+'\n'+q.rows.map((i,j)=>clock(start+i.offset)+' · '+i.name+(i.shade?' / '+i.shade.name:'')+' · '+roster[workers[j]-1].label).join('\n')+'\n'+money(result.total)+' · Mã '+result.code.slice(0,8).toUpperCase();
  visits=[{day,start,ids,promo,note,colors,parallel:q.together,memo,manage:result.manage},...visits.filter(v=>v.manage!==result.manage)];
  const ok=persist(),title=editing?'Đã đổi lịch':'Đã đặt lịch';
  resetEdit();coupon.value='';bag.clear();choices={};$('#client').value='';$('#phone').value='';
  panel(title,note+(ok?'\nMở Đặt lịch để xem, đổi hoặc hủy trên máy này.':'\nKhông lưu được trên máy. Hãy ghi lại mã lịch.'));
  $('#memo').value=$('#reference').value=''
  const deposit=Math.min(bankInfo.amount||0,result.total)
  if(deposit){
   const ref='COC'+result.code.slice(0,8).toUpperCase()
   $('#advance').innerHTML='<strong>Cọc tùy chọn · '+money(deposit)+'</strong>'+qrImage(vietQR(bankInfo.bin,bankInfo.account,deposit*1000,ref))
   const info=document.createElement('p')
   info.textContent=bankInfo.recipient+' · '+bankInfo.account+' · '+ref+' · Chỉ chuyển một lần. Chờ tiệm xác nhận.'
   $('#advance').append(info)
  }
 }catch(err){if(err.message.includes('Khung giờ')){hour.value='';goStep(1)}else{$('#bookingError').textContent=err.message;$('#bookingError').scrollIntoView({block:'center'})}}
 finally{sending=false;form.inert=false;confirmSlot.textContent=editing?'Xác nhận đổi lịch':'Xác nhận đặt lịch';$('#close').disabled=false;updateBar()}
};
modal.addEventListener('cancel',e=>{if(sending)e.preventDefault()});
renderBag();
rpc('menu',{}).then(({staff,catalog,brand={},bank={},bundles:deals=[]})=>{
 bankInfo=bank;offers=deals
 if(offers.length)$('.paths [href="#combos"] small').textContent='Giảm đến '+Math.max(15,...offers.map(b=>b.rate))+'%'
 $('#announcement').textContent=[brand.promo,brand.info].filter(Boolean).join(' · ')
 $('#announcement').hidden=!$('#announcement').textContent
 if(/^https:\/\//.test(brand.banner)){slides[0][0]=brand.banner;$('#cover').src=brand.banner;film.hidden=true;pause.hidden=true}
 if(/^https:\/\//.test(brand.logo)){const logo=new Image();logo.alt='TeeHee';logo.src=brand.logo;logo.height=40;$('header .logo').replaceChildren(logo)}
 roster=staff;
 for(const c of catalog){
  if(!items[c.id]){
   const item={id:c.id,name:c.label,tag:c.tag,src:c.photo,keywords:c.label,desc:'Dịch vụ mới tại TeeHee'};
   items[c.id]=item;
   if(c.nail_section){
    item.section=c.nail_section;
    item.desc=c.nail_section==='hand'?'Chăm sóc tay':'Chăm sóc chân';
   }else if(c.kind==='nail')gallery.unshift(item);else care.push(item);
  }
  Object.assign(items[c.id],{accepts:c.accepts_color,fee:c.shade_fee,name:c.label,tag:c.tag||items[c.id].tag,src:c.photo||items[c.id].src,cost:c.price,time:c.minutes,price:money(c.price)});
 }
 // Restore saved IDs that only exist in the remote menu.
 bag=createBag(items,()=>renderBag());
 for(const deal of offers)packages.unshift([deal.label,deal.ids.map(id=>items[id])])
 menuReady=true;
 $('#filters [aria-pressed="true"]')?.click();
 $('#careFilter [aria-pressed="true"]')?.click();
 showNailCare();renderPrices();bundles();renderBag();
}).catch(()=>{if(!menuReady)$('#careRows').textContent='Không tải được dịch vụ. Hãy tải lại trang.';$('#menuNotice').textContent='Không tải được bảng giá. Hãy tải lại trang.'});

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
  if(member.scan_id){
   const link=new URL('admin.html',location.href);link.hash='member-'+member.scan_id
   clubResult.insertAdjacentHTML('beforeend',qrImage(link.href)+'<small>Đưa mã này cho nhân viên TeeHee quét.</small>')
  }
  const info=document.createElement('p')
  info.textContent=member.codes.length?'Voucher khả dụng':member.balance>=100?'Bạn có thể đổi quà tại quầy.':'Chưa có voucher khả dụng.'
  clubResult.append(info)
  for(const code of member.codes){
   const apply=document.createElement('button')
   const offer=member.offers?.find(r=>r.code===code)
   apply.type='button';apply.textContent=(offer?offerText(offer):'Giảm 50.000 ₫ · Đơn từ 100.000 ₫')+' · Áp dụng '+code
   apply.onclick=()=>{
    currentOffer=offer;coupon.value=code;totals()
    if(!bag.quote().rows.length)service.focus()
    else $('#nextStep').focus()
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

if(location.hash==='#booking')book()
