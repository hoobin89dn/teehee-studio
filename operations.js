let moduleName=''
const studio=payload=>request({op:'studio',...payload})
const jobs=kind=>(db.ops||[]).filter(o=>o.kind===kind)
const lead=()=>['owner','manager'].includes(db.access)
const roles={tech:'Kỹ thuật viên',manager:'Quản lý',cashier:'Thu ngân',owner:'Chủ tiệm'}
const field=(title,name,type='text',value='',rules='required')=>`<label>${title}<input name="${name}" type="${type}" value="${esc(value??'')}" ${rules}></label>`
const options5=(values,current)=>values.map(([id,label])=>`<option value="${esc(id)}" ${String(id)===String(current)?'selected':''}>${esc(label)}</option>`).join('')
const pick=(title,name,values,current)=>`<label>${title}<select name="${name}">${options5(values,current)}</select></label>`
const staffById=id=>db.staff.find(s=>s.id===id)
const staffOptions=()=>db.staff.map(s=>[s.id,s.label])
const teamField=()=>lead()?pick('Nhân viên','worker',staffOptions()):''
const serviceOptions=()=>db.catalog.map(c=>[c.id,c.label])
const dayField=()=>field('Ngày','day','date',day.value||today())
const amountField=(label='Số tiền (nghìn đồng)',value='')=>field(label,'amount','number',value,'required min="0"')
const button5=(cmd,title,id='')=>`<button type="button" data-do="${cmd}" data-ref="${esc(id)}">${esc(title)}</button>`
const card5=(title,body)=>`<article class="panel5"><h3>${esc(title)}</h3>${body}</article>`
const stat5=rows=>$('#stats').innerHTML=rows.map(([name,value])=>`<div>${name}<strong>${esc(value)}</strong></div>`).join('')
const mins5=t=>Number(t.split(':')[0])*60+Number(t.split(':')[1])
const sendForm=(title,cmd,body,save=studio)=>{
 openSheet(title,`<form id="officeForm">${body}<button class="primary">Lưu</button></form>`)
 $('#officeForm').onsubmit=async e=>{
  e.preventDefault()
  const form=e.target,data=Object.fromEntries(new FormData(form))
  for(const name of ['lo','hi'])if(data[name])data[name]=mins5(data[name])
  if(data.worker==='')data.worker=null
  try{await save({cmd,...data},form)}catch(err){$('#notice').textContent=err.message}
 }
}
const shadeName=(v,id)=>{
 const c=db.catalog[db.details?.[v.id]?.colors?.[id]]
 return c?' · '+esc(c.label):''
}
function visitExtra(v,actions){
 const e=db.details?.[v.id]||{}
 return (e.memo?'<p>Ghi chú · '+esc(e.memo)+'</p>':'')+(e.stars?'<p>'+'★'.repeat(e.stars)+' '+esc(e.feedback||'')+'</p>':'')+
 (e.paid?'<p>Cọc · '+money(e.paid)+'</p>':'')+(e.has_photo&&lead()?button5('photos','Ảnh mẫu',v.phone):'')+
 (actions&&!v.cancelled&&v.stage!=='done'?`<div class="visitActions">${upcoming(v)&&!e.paid?button5('move','Đổi giờ / thợ',v.id):''}${button5(e.paid?'refund':'deposit',e.paid?'Đã hoàn cọc':'Ghi nhận cọc',v.id)}</div>`:'')
}
const modules={board:'Lịch biểu',team:'Ca & lương',report:'Tài chính',care:'Chăm sóc khách',stock:'Kho',setup:'Thiết lập'}
function office(){
 const tech=db.access==='tech',cash=db.access==='cashier'
 $('#tabs').hidden=tech
 $('#tabs').classList.toggle('cashierOnly',cash)
 if(tech&&!moduleName)moduleName='board'
 tabs.forEach((b,i)=>{b.hidden=tech||cash&&![0,5].includes(i);if(moduleName)b.setAttribute('aria-pressed','false')})
 const names=lead()?Object.keys(modules):['board','team']
 if(!names.includes(moduleName))moduleName=''
 $('#workspace').innerHTML=names.map(n=>`<button data-do="module" data-ref="${n}" aria-pressed="${moduleName===n}">${modules[n]}</button>`).join('')
 $('#alerts').hidden=tech
 if(!moduleName)return false
 for(const id of ['queues','tools','worker'])$('#'+id).hidden=true
 $('#calendar').hidden=['care','stock','setup'].includes(moduleName)
 mode.hidden=moduleName==='board'
 $('#heading').textContent=modules[moduleName]
 $('#stats').hidden=!['report','team','stock'].includes(moduleName)
 const dates=rangeDays(day.value||today(),mode.value)
 $('#list').innerHTML=({board:board5,team:team5,report:report5,care:care5,stock:stock5,setup:setup5})[moduleName](dates)
 return true
}
function board5(){
 const d=day.value||today(),team=db.staff.filter(s=>s.kind!=='desk'&&(db.access!=='tech'||s.id===db.staffId))
 const visits=db.visits.filter(v=>v.day===d&&!v.cancelled&&v.services.length)
 const rows=[]
 for(const v of visits){
  let pos=v.start_at
  v.services.forEach((id,i)=>{
   const t=v.start_at+(db.details[v.id]?.offsets_min[i]??(pos-v.start_at))
   rows.push({t,duration:v.parts[i],w:v.workers[i],text:v.customer+' · '+db.catalog[id].label,id:v.id,i,state:v.stage})
   pos+=v.parts[i]
  })
 }
 for(const o of jobs('block').filter(o=>o.day===d))rows.push({t:o.info.lo,duration:o.info.hi-o.info.lo,w:o.worker,text:o.label||'Nghỉ',id:o.id,state:'block'})
 return '<div class="actions5">'+(db.access==='tech'?'':button5('reserve','＋ Đặt tại quầy'))+(lead()?button5('block','Khóa giờ nghỉ'):'')+'</div>'+
 '<p class="key5">● Chờ xác nhận　🔵 Đã xác nhận　🟢 Đang làm　○ Hoàn tất</p>'+
 `<div class="scroll5"><div class="board5" style="--n:${team.length}"><div><b>Giờ</b>${Array.from({length:22},(_,i)=>'<time>'+clock(540+i*30)+'</time>').join('')}</div>${team.map(s=>{
 const shift=jobs('shift').find(o=>o.worker===s.id&&o.day===d)?.info||s
 return `<div><b>${esc(s.label)}</b>${Array.from({length:22},(_,i)=>{
 const t=540+i*30
 return `<button data-do="slot" data-ref="${s.id}:${t}" aria-label="${esc(s.label)} ${clock(t)}" ${t<shift.lo||t>=shift.hi||db.access==='tech'?'disabled':''}>＋</button>`
 }).join('')}${rows.filter(r=>r.w===s.id).map(r=>`<button class="event5 ${r.state}" draggable="${['confirmed','pending'].includes(r.state)&&db.access!=='tech'}" style="top:${38+2*(r.t-540)}px;height:${r.duration*2}px" data-index="${r.i}" data-do="${r.state==='block'?'unblock':'visit'}" data-ref="${r.id}">${clock(r.t)} · ${esc(r.text)}</button>`).join('')}</div>`
 }).join('')}</div></div>`+visits.map(v=>db.access==='tech'?card5(v.customer,esc(db.details[v.id]?.memo||'')):appointment(v,true)).join('')
}
function reservation5(v,workerId,start,index=0){
 const d=day.value||today(),services=v?v.services:[db.catalog.find(c=>!workerId||c.kind===staffById(workerId).kind).id]
 const offset=v?(db.details[v.id]?.offsets_min[index]??v.parts.slice(0,index).reduce((a,b)=>a+b,0)):0
 const time=start!=null?start-offset:v?.start_at??540
 const line=(id,w)=>`<div class="pair bookingLine">${pick('Dịch vụ','svc',serviceOptions(),id)}${pick('Nhân viên','who',staffOptions().filter(([n])=>staffById(n).kind===db.catalog[id].kind),w)}</div>`
 sendForm(v?'Đổi giờ và nhân viên':'Đặt tại quầy','reserve',(v?'<p>'+esc(v.customer)+' · '+money(v.total)+'</p>':field('Tên khách','customer')+field('Điện thoại','phone','tel','','required pattern="0[0-9]{9}"')+field('Ghi chú','memo','text','','maxlength="500"'))+
 field('Ngày','day','date',v?.day||d)+field('Bắt đầu','lo','time',clock(Math.max(540,time)),'required min="09:00" max="19:30" step="1800"')+
 '<div id="serviceLines">'+services.map((id,i)=>line(id,i===index&&workerId?workerId:v?.workers[i])).join('')+'</div>'+(v?'':button5('addLine','＋ Dịch vụ')+button5('popLine','Bớt dòng cuối'))+'<p id="manualSum"></p>',p=>{
  const {ids,workers,total,duration}=read()
  if(new Set(ids).size!==ids.length)throw Error('Dịch vụ bị trùng.')
  studio({...p,id:v?.id,revision:v&&activity(v).revision,workers,ids,total,duration})
 })
 function read(){
  const ids=[...inside.querySelectorAll('[name=svc]')].map(i=>+i.value)
  const workers=[...inside.querySelectorAll('[name=who]')].map(i=>+i.value)
  const list=ids.map(i=>db.catalog[i]),groups=new Set(list.map(c=>c.kind))
  const rate=Math.max(groups.size===3?15:groups.has('spa')&&groups.has('hair')?10:0,...db.settings.bundles.filter(b=>b.ids.length===ids.length&&b.ids.every(i=>ids.includes(i))).map(b=>b.rate))
  const base=list.reduce((a,c)=>a+c.price,0)
  return {ids,workers,total:base-Math.round(base*rate/100),duration:list.reduce((a,c)=>a+c.minutes,0)}
 }
 function summary(){
  const r=read()
  $('#manualSum').textContent=v?'Giữ nguyên dịch vụ. Nếu giá đã đổi, hãy liên hệ khách.':money(r.total)+' · '+r.duration+' phút'
 }
 const lines=$('#serviceLines')
 if(v)for(const el of lines.querySelectorAll('[name=svc]'))el.disabled=true
 else{
  lines.onchange=e=>{if(e.target.name==='svc')e.target.closest('.pair').outerHTML=line(+e.target.value);summary()}
  $('[data-do=addLine]').onclick=()=>{lines.insertAdjacentHTML('beforeend',line(0));summary()}
  $('[data-do=popLine]').onclick=()=>{if(lines.children.length>1)lines.lastElementChild.remove();summary()}
 }
 summary()
}
main.addEventListener('dragstart',e=>{const b=e.target.closest('.event5');if(b)e.dataTransfer.setData('text/plain',b.dataset.ref+':'+b.dataset.index)})
main.addEventListener('dragover',e=>{if(e.target.dataset.do==='slot')e.preventDefault()})
main.addEventListener('drop',e=>{
 if(e.target.dataset.do!=='slot')return
 e.preventDefault()
 const [id,i]=e.dataTransfer.getData('text/plain').split(':'),[w,t]=e.target.dataset.ref.split(':').map(Number)
 const v=db.visits.find(v=>v.id===id)
 if(v&&v.services[i]!=null&&staffById(w).kind===db.catalog[v.services[i]].kind)reservation5(v,w,t,+i)
 else $('#msg').textContent='Chọn nhân viên cùng chuyên môn.'
})
const sum5=list=>list.reduce((s,o)=>s+o.amount,0)
function payroll5(dates){
 return db.staff.filter(s=>lead()||s.id===db.staffId).map(s=>{
  const ops=db.ops.filter(o=>o.worker===s.id&&dates.includes(o.day))
  const wages=jobs('wage').filter(o=>o.worker===s.id).sort((a,b)=>b.day.localeCompare(a.day))
  let hours=0,pay=0
  for(const o of ops.filter(o=>o.kind==='in')){
   const out=ops.find(r=>r.day===o.day&&r.kind==='out')
   if(!out)continue
   const h=(Date.parse(out.created)-Date.parse(o.created))/36e5
   hours+=h;pay+=h*(wages.find(w=>w.day<=o.day)?.amount||0)
  }
  const tip=sum5(ops.filter(o=>o.kind==='tip')),bonus=sum5(ops.filter(o=>o.kind==='earned'))
  return {...s,hours,pay:Math.round(pay*1000)/1000,tip,bonus,wage:wages.find(w=>w.day<=today())?.amount||0,ops}
 })
}
function team5(dates){
 const rows=payroll5(dates)
 stat5([['Giờ làm',rows.reduce((s,r)=>s+r.hours,0).toFixed(1)],['Lương + hoa hồng',money(rows.reduce((s,r)=>s+r.pay+r.bonus,0))],['Tip',money(rows.reduce((s,r)=>s+r.tip,0))]])
 return '<div class="actions5">'+button5('shift','Đăng ký ca')+button5('in','Vào ca')+button5('out','Tan ca')+(db.actor!=='owner-key'?button5('password','Đổi mật khẩu'):'')+(db.access!=='tech'?button5('tip','＋ Tip'):'')+(db.access==='owner'?button5('wage','Lương giờ')+button5('commission','Hoa hồng'):'')+'</div>'+
 '<p>Mỗi ngày một ca. Tính lương theo giờ vào và ra thực tế. Hoa hồng chia theo giá dịch vụ của lịch đã thu, chưa áp dụng cho khách lẻ.</p>'+
 rows.map(r=>card5(r.label,`<p>${r.hours.toFixed(2)} giờ · Lương ${money(r.pay)} · Hoa hồng ${money(r.bonus)} · Tip ${money(r.tip)}</p><b>${money(r.pay+r.bonus+r.tip)}</b> · ${money(r.wage)}/giờ hiện tại`+
 r.ops.filter(o=>['in','out','shift','block','commission'].includes(o.kind)).map(o=>'<p>'+({in:'Vào ca',out:'Tan ca',shift:'Ca',block:'Nghỉ',commission:'Hoa hồng'})[o.kind]+' · '+(o.info.lo?o.day+' '+clock(o.info.lo)+'–'+clock(o.info.hi)+(lead()?button5('unblock','Gỡ',o.id):''):o.kind==='commission'?esc(db.catalog[o.label].label)+' '+o.amount+'%':stamp(o.created))+'</p>').join(''))).join('')
}
function chart5(title,points,format=String){
 const max=Math.max(1,...points.map(p=>p[1]))
 return card5(title,points.map(([label,value])=>`<div class="metric5"><span>${esc(label)}</span><meter min="0" max="${max}" value="${value}"></meter><b>${format(value)}</b></div>`).join('')||'Chưa có dữ liệu')
}
let exportRows=[]
function report5(dates){
 const bills=db.receipts.filter(r=>dates.includes(localDay(r.paid_at))),costs=jobs('expense').filter(o=>dates.includes(o.day)),team=payroll5(dates)
 const income=bills.reduce((s,r)=>s+r.total,0),salary=team.reduce((s,r)=>s+r.pay+r.bonus,0),cost=sum5(costs)+salary
 const freq=Object.create(null),hours={},phones=new Set()
 for(const r of bills){
  const v=db.visits.find(v=>v.id===r.visit)
  if(r.phone)phones.add(r.phone)
  const hour=v?clock(Math.floor(v.start_at/60)*60):clock(Math.floor((new Date(r.paid_at).getUTCHours()+7)%24)*60)
  hours[hour]=(hours[hour]||0)+1
  for(const id of v?.services||[]){
   const name=db.catalog[id].label
   freq[name]=(freq[name]||0)+1
  }
  for(const line of r.lines.slice(r.walk_in?0:1))freq[line.label]=(freq[line.label]||0)+(line.qty??1)
 }
 const fresh=[...phones].filter(t=>!db.receipts.some(r=>r.phone===t&&localDay(r.paid_at)<dates[0])).length
 stat5([['Doanh thu',money(income)],['Chi phí',money(cost)],['Lãi tạm tính',money(income-cost)]])
 exportRows=[['Ngày','Nội dung','Số tiền VND'],...bills.map(r=>[localDay(r.paid_at),receiptNo(r.id),r.total*1000]),...costs.map(c=>[c.day,c.label,-c.amount*1000]),...team.map(r=>[dates.at(-1),'Lương và hoa hồng '+r.label,-Math.round((r.pay+r.bonus)*1000)]),['','Lãi tạm tính',Math.round((income-cost)*1000)]]
 return '<div class="actions5">'+button5('expense','＋ Chi phí')+button5('export','Xuất Excel')+'</div>'+
 card5('Trong kỳ',bills.length+' phiếu · '+phones.size+' khách có số điện thoại · '+fresh+' khách mới theo phiếu thu<p>Lương và hoa hồng '+money(salary)+' · Chi khác '+money(sum5(costs))+'</p>Doanh thu khi chốt phiếu, gồm cọc. Chưa trừ thuế và các khoản chưa nhập. Tip tính riêng.')+
 chart5('Doanh thu theo ngày',dates.map(d=>[shortDate(d),bills.filter(r=>localDay(r.paid_at)===d).reduce((s,r)=>s+r.total,0)]),money)+
 chart5('Dịch vụ bán chạy',Object.entries(freq).sort((a,b)=>b[1]-a[1]).slice(0,10))+
 chart5('Khung giờ có khách',Object.entries(hours).sort())+
 card5('Sổ chi',costs.map(c=>'<p>'+c.day+' · '+esc(c.label)+' · '+money(c.amount)+'</p>').join('')||'Chưa ghi chi')
}
function stock5(){
 const items=[...new Set([...jobs('stock'),...jobs('minimum')].map(o=>o.label))].map(label=>{
  const moves=jobs('stock').filter(o=>o.label===label)
  return {label,moves,qty:sum5(moves),limit:jobs('minimum').find(o=>o.label===label)?.amount||0}
 })
 stat5([['Vật tư',items.length],['Sắp hết',items.filter(r=>r.qty<=r.limit).length],['Lượt nhập xuất',jobs('stock').length]])
 return '<div class="actions5">'+button5('stock','＋ Nhập vật tư')+'</div><p>Ghi đơn vị vào tên vật tư, ví dụ Gel đỏ (lọ). Nhập chi phí mua hàng ở Tài chính.</p>'+
 items.sort((a,b)=>a.qty-b.qty).map(r=>card5(r.label,`<b>${r.qty} còn lại · ${r.qty<=r.limit?'Cần nhập thêm':'Đủ hàng'}</b><div class="actions5">${button5('stock','Nhập',r.label)+button5('use','Xuất',r.label)+button5('minimum','Ngưỡng '+r.limit,r.label)}</div><details><summary>Lịch sử</summary>${r.moves.map(o=>'<p>'+o.day+' · '+o.amount+'</p>').join('')}</details>`)).join('')
}
function care5(){
 const list=people().filter(g=>!g.archived).map(g=>{
  const pref=db.prefs[g.phone]||{},done=g.history.filter(v=>!v.cancelled&&v.stage==='done').sort((a,b)=>b.day.localeCompare(a.day))
  const last=done[0],nail=done.find(v=>v.services.some(i=>db.catalog[i].kind==='nail'))
  const age=v=>v?(Date.parse(today())-Date.parse(v.day))/86400000:0
  const reason=pref.birthday?.slice(5)===today().slice(5)?'Sinh nhật':age(last)>=45?'45 ngày chưa quay lại':age(nail)>=21?'Đến kỳ làm móng':''
  const eligible=pref.opt_in&&reason&&!g.history.some(upcoming)
  return {g,pref,reason,eligible}
 }).sort((a,b)=>Number(!!b.eligible)-Number(!!a.eligible))
 return '<p>Nhắc làm móng sau 21 ngày, khách vắng 45 ngày và sinh nhật hôm nay. Chỉ soạn Zalo cho khách đã đồng ý.</p>'+
 (db.access==='owner'?button5('campaign','Ưu đãi tự động'):'')+
 '<input id="careFind" type="search" placeholder="Tìm khách hoặc số điện thoại">'+
 list.map(({g,pref,reason,eligible})=>card5(g.name+' · '+g.phone,
 '<p>'+esc(pref.likes||'')+' '+esc(staffById(pref.staff)?.label||'')+'</p>'+
 (eligible?'<b>'+reason+'</b>'+button5('message','Soạn Zalo',g.phone):'')+
 button5('prefs','Sở thích',g.phone)+button5('photos','Album',g.phone)+
 (g.earned!=null?button5('member','Voucher',g.phone):'')+
 g.history.map(v=>db.details[v.id]).filter(e=>e?.stars).map(e=>'<p>'+'★'.repeat(e.stars)+' '+esc(e.feedback)+'</p>').join(''))).join('')
}
function setup5(){
 const owner=db.access==='owner'
 return card5('Menu và ưu đãi',button5('bundle','＋ Combo')+button5('shade','Màu và phụ phí')+
 db.settings.bundles.map(b=>'<p>'+esc(b.label)+' · '+b.rate+'% '+button5('unbundle','Gỡ',b.id)+'</p>').join(''))+
 (owner?card5('Cửa hàng',button5('brand','Logo, banner & liên hệ')+button5('bank','Cọc VietQR')+button5('campaign','Voucher tự động'))+
 card5('Tài khoản nhân viên',button5('employees','Quản lý nhân viên và quyền')+db.accounts.map(l=>'<p>'+esc(l.username)+' · '+roles[l.access_level]+(l.access_level!=='owner'&&l.enabled?button5('disable','Khóa',l.username):l.enabled?'':' · Đã khóa')+'</p>').join('')):'')+
 card5('Phiên làm việc',esc(db.actor)+' · '+roles[db.access]+(db.actor==='owner-key'?'':button5('password','Đổi mật khẩu')))+
 (owner?card5('Nhật ký gần đây',db.history.map(l=>'<p>'+stamp(l.at_time)+' · '+esc(l.actor)+' · '+esc(l.action)+' '+esc(l.ref||'')+'</p>').join('')):'')
}
document.addEventListener('input',e=>{
 if(e.target.id==='careFind')for(const a of document.querySelectorAll('#list article'))a.hidden=!norm(a.textContent).includes(norm(e.target.value))
})
document.addEventListener('click',async e=>{
 const target=e.target.closest('[data-do]')
 if(!target||!db)return
 const {do:cmd,ref:id}=target.dataset
 if(cmd==='employees'){tabs[2].click();return}
 if(['hire','grant','access','enable'].includes(cmd))return employeeDialog(cmd,id)
 const v=db.visits.find(v=>v.id===id),who=db.prefs[id]||{},bank=db.settings.bank,brand=db.settings.brand
 if(cmd==='module'){moduleName=id;draw();window.scrollTo(0,0);return}
 if(cmd==='visit'){
  if(db.access==='tech')return openSheet(v.customer,esc(v.services.map(i=>db.catalog[i].label).join(' · '))+'<p>'+esc(db.details[id]?.memo||'')+'</p>')
  return openSheet('Chi tiết lịch',appointment(v,false)+visitExtra(v,true))
 }
 if(cmd==='move')return reservation5(v)
 if(cmd==='slot')return reservation5(null,...id.split(':').map(Number))
 if(cmd==='reserve')return reservation5()
 if(cmd==='member'){moduleName='';tab=4;filter='all';sort.replaceChildren();draw();return profile(id)}
 if(cmd==='message'){
  const g=people().find(g=>g.phone===id),r=db.rewards.find(r=>r.phone===id&&!r.revoked&&!r.visit&&(!r.expires||r.expires>=today()))
  const intro=who.birthday?.slice(5)===today().slice(5)?'Chúc bạn sinh nhật vui vẻ!':'TeeHee mời bạn ghé chăm sóc và thư giãn.'
  const msg='Chào '+g.name+'! '+intro+(r?' Tặng bạn mã '+r.code+' · '+offerText(r)+'.':'')+' Bạn muốn đặt giờ nào để tiệm giữ chỗ nhé?'
  return openSheet('Kiểm tra tin nhắn','<textarea rows="5" id="careMsg">'+esc(msg)+'</textarea><button id="copyMsg">Sao chép</button> <a rel="noopener noreferrer" target="_blank" href="https://zalo.me/'+id+'">Mở Zalo ↗</a>'),$('#copyMsg').onclick=async()=>{try{await navigator.clipboard.writeText($('#careMsg').value);$('#notice').textContent='Đã sao chép'}catch{$('#careMsg').select()}}
 }
 if(cmd==='photos'){
  openSheet('Album riêng của khách','Đang tải…')
  const current=seq
  try{
   const r=await fetch(api+'admin',{method:'POST',headers:{apikey:publishable,'Content-Type':'application/json'},body:JSON.stringify({k:key,p:{op:'studio',cmd,phone:id}})})
   const pics=await r.json()
   if(!r.ok)throw Error();if(current!==seq||!sheet.open||inside.textContent!=='Đang tải…')return
   sendForm('Album riêng của khách','album','<label>Ảnh đã được khách đồng ý lưu<input required type="file" name="image" accept="image/jpeg,image/png,image/webp"></label><div class="album5">'+pics.map(o=>'<div><img alt="Ảnh mẫu" src="'+esc(o.photo)+'">'+(o.id?button5('remove_photo','Xóa ảnh',o.id):'Ảnh đặt lịch')+'</div>').join('')+'</div>',async p=>studio({cmd:'album',phone:id,photo:await privatePhoto(p.image)}))
  }catch{$('#notice').textContent='Không tải được album.'}
  return
 }
 if(cmd==='export'){
  const xml='<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="TeeHee"><Table>'+exportRows.map(row=>'<Row>'+row.map(x=>'<Cell><Data ss:Type="'+(typeof x==='number'?'Number':'String')+'">'+esc(x)+'</Data></Cell>').join('')+'</Row>').join('')+'</Table></Worksheet></Workbook>'
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([xml],{type:'application/vnd.ms-excel'}));a.download='TeeHee-'+day.value+'.xml';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);return
 }
 if(['unblock','unbundle','disable','remove_photo','refund','in','out'].includes(cmd)){
  if(cmd==='unblock'&&!lead())return
  if(['in','out'].includes(cmd)&&lead())return sendForm(target.textContent,cmd,teamField())
  if(confirm(cmd==='refund'?'Xác nhận đã hoàn '+money(db.details[id].paid)+' cho khách? Hệ thống chỉ ghi sổ.':'Xác nhận '+target.textContent+'?'))studio({cmd,id,username:id,amount:cmd==='refund'?db.details[id].paid:0})
  return
 }
 const times=teamField()+dayField()+field('Từ','lo','time','09:00','required step="300"')+field('Đến','hi','time',cmd==='block'?'10:00':'20:00','required step="300"')
 const pwd=field('Mật khẩu mới','password','password','','required minlength="12" maxlength="72" autocomplete="new-password"')
 const forms={
  shift:times,block:times+field('Lý do','label'),tip:teamField()+dayField()+amountField(),
  wage:teamField()+dayField()+amountField('Nghìn đồng / giờ'),
  commission:teamField()+pick('Dịch vụ','label',serviceOptions())+dayField()+amountField('Hoa hồng (%)'),
  expense:dayField()+field('Khoản chi','label')+amountField(),
  stock:field('Vật tư và đơn vị','label','text',id)+amountField('Số lượng nhập'),
  minimum:amountField('Cảnh báo khi còn'),use:amountField('Số lượng xuất'),
  deposit:'<p>Chỉ ghi nhận sau khi đã kiểm tra tài khoản. Tổng lịch '+money(v?.total||0)+'</p>'+amountField('Cọc đã nhận (nghìn đồng)',Math.min(v?.total||0,bank.amount||0)),
  password:field('Mật khẩu hiện tại','prior','password')+pwd,
  bank:'<p>Thông tin nhận tiền sẽ hiển thị công khai. Đặt mức cọc bằng 0 để tắt.</p>'+pick('Ngân hàng','bin',Object.entries(banks),bank.bin)+field('Tài khoản','account','text',bank.account,'inputmode="numeric"')+field('Chủ tài khoản','label','text',bank.recipient,'')+amountField('Cọc tùy chọn (nghìn đồng)',bank.amount||0),
  brand:['logo','banner','info','promo'].map((k,i)=>field(['Logo · URL HTTPS','Banner · URL HTTPS','Địa chỉ và liên hệ','Thông báo ưu đãi'][i],k,i<2?'url':'text',brand[k],i<2?'pattern="https://.+"':'')).join(''),
  prefs:field('Ngày sinh','birthday','date',who.birthday,'')+field('Màu và sở thích','likes','text',who.likes,'')+pick('Nhân viên yêu thích','worker',[['','Không chọn'],...staffOptions()],who.staff)+'<label><input type="checkbox" name="optin" value="true" '+(who.opt_in?'checked':'')+'> Khách đồng ý nhận ưu đãi</label>',
  bundle:field('Tên combo','label')+amountField('Giảm (%)')+'<p>Chọn ít nhất hai dịch vụ. Áp dụng khi giỏ khớp chính xác, lấy ưu đãi cao nhất.</p><div class="check5">'+db.catalog.map(c=>'<label><input type="checkbox" name="items" value="'+c.id+'">'+esc(c.label)+'</label>').join('')+'</div>',
  shade:pick('Dịch vụ hoặc màu','id',db.catalog.filter(c=>c.kind==='nail').sort((a,b)=>Number(!!b.nail_section)-Number(!!a.nail_section)).map(c=>[c.id,c.label]))+'<div id="shadeRule"></div>',
  campaign:'<p>Mỗi ngày lúc 8h, tự tạo voucher cho thành viên đã đồng ý vào ngày sinh nhật hoặc sau 45 ngày chưa quay lại, tối đa một lần mỗi dịp. Hạn dùng 14 ngày. Nhập 0 để tắt.</p>'+amountField('Giá trị (nghìn đồng)',jobs('campaign')[0]?.amount||0)
 }
 if(!(cmd in forms))return
 sendForm(target.textContent,cmd,forms[cmd],(p,form)=>{
  if(cmd==='bundle')p.ids=new FormData(form).getAll('items').map(Number)
  if(cmd==='prefs')p.phone=id
  if(cmd==='deposit')p.id=id
  if(cmd==='use'||cmd==='minimum')p.label=id
  if(cmd==='use'){p.cmd='stock';p.amount=-p.amount}
  studio(p)
 })
 if(cmd==='shade'){
  const select=$('#officeForm select')
  select.onchange=()=>{
   const c=db.catalog[select.value]
   $('#shadeRule').innerHTML=c.nail_section?'<label><input type="checkbox" name="accepts" value="true" '+(c.accepts_color?'checked':'')+'> Cho chọn màu đi kèm</label>':amountField('Phụ phí đi kèm (nghìn đồng)',c.shade_fee)
  };select.onchange()
 }
})
$('#night').onclick=()=>{
 const night=document.documentElement.classList.toggle('night5')
 try{localStorage.setItem('teehee-night',String(night))}catch{}
}
try{if(localStorage.getItem('teehee-night')==='true')document.documentElement.classList.add('night5')}catch{}

let staffSearch=''
const departments={desk:'Tại quầy · không nhận lịch',nail:'Nail',spa:'Spa',hair:'Gội đầu'}
const roleHelp={
 none:'Chỉ tạo hồ sơ để quản lý ca và lương. Bạn có thể cấp tài khoản sau.',
 tech:'Xem lịch được phân, đăng ký ca và chấm công cá nhân.',
 cashier:'Xem và tạo lịch, nhận cọc, thu tiền, in phiếu và chấm công. Không quản lý tài khoản, lương hoặc báo cáo tài chính.',
 manager:'Quản lý lịch, khách, dịch vụ, kho, ca và báo cáo tài chính. Không cấp quyền hoặc thay đổi cấu hình nhận cọc.'
}
function employeeDirectory(done){
 const owner=db.access==='owner'
 const accounts=db.accounts.filter(l=>l.access_level!=='owner')
 stat5([['Nhân viên',db.staff.length],['Nhận lịch',db.staff.filter(s=>s.kind!=='desk').length],owner?['Đang cấp quyền',accounts.filter(l=>l.enabled).length]:['Tại quầy',db.staff.filter(s=>s.kind==='desk').length]])
 const cards=db.staff.slice().reverse().map(s=>{
  const linked=accounts.filter(l=>l.staff_id===s.id)
  const flags=linked.map(l=>`<div class="staffAccess"><div><b>${roles[l.access_level]}</b> · ${esc(l.username)}<small>${l.enabled?'Đang hoạt động':'Đã khóa'}</small></div>
   <div>${button5('access','Phân quyền',l.username)}${button5(l.enabled?'disable':'enable',l.enabled?'Khóa':'Mở khóa',l.username)}</div></div>`).join('')
  const team=departments[s.kind]
  const searchable=norm([s.label,team,...linked.flatMap(l=>[roles[l.access_level],l.username])].join(' '))
  return `<article class="panel5 employee" data-person="${esc(searchable)}" ${searchable.includes(norm(staffSearch))?'':'hidden'}>
   <div class="staffHead"><span>${esc(s.label.slice(0,1).toUpperCase())}</span><div><b>${esc(s.label)}</b><small>${team}${s.kind==='desk'?'':' · '+done.filter(v=>v.workers.includes(s.id)).length+' lịch hoàn tất'}</small></div></div>
   ${owner?flags||`<div class="staffAccess">Chưa có tài khoản ${button5('grant','Cấp tài khoản',s.id)}</div>`:''}
   <details><summary>Ca ${clock(s.lo)} – ${clock(s.hi)} · Sửa tên và giờ</summary>
   <form data-op="staff"><input type="hidden" name="id" value="${s.id}">${field('Tên hiển thị','label','text',s.label,'required maxlength="35"')}${employeeHours(s)}<button>Lưu thay đổi</button></form></details></article>`
 }).join('')
 return `<div class="staffBar"><input type="search" id="staffFind" aria-label="Tìm nhân viên" placeholder="Tên, bộ phận, quyền…" value="${esc(staffSearch)}">${owner?button5('hire','＋ Thêm nhân viên'):'<small>Chủ tiệm cấp tài khoản và quyền.</small>'}</div><div class="directory staffGrid">${cards}</div>`
}
function employeeHours(s){
 return '<div class="pair">'+['lo','hi'].map((name,i)=>field(i?'Kết thúc':'Bắt đầu',name,'time',clock(s[name]),'required step="300" min="09:00" max="20:00"')).join('')+'</div>'
}
document.addEventListener('input',e=>{
 if(e.target.id!=='staffFind')return
 staffSearch=e.target.value
 for(const card of document.querySelectorAll('[data-person]'))card.hidden=!card.dataset.person.includes(norm(staffSearch))
})
function employeeDialog(cmd,id){
 if(db.access!=='owner')return
 if(cmd==='enable'){
  if(confirm('Mở lại quyền đăng nhập cho '+id+'?'))studio({cmd,username:id})
  return
 }
 const hire=cmd==='hire',edit=cmd==='access'
 const account=edit?db.accounts.find(l=>l.username===id):null
 const s=hire?null:staffById(account?.staff_id??Number(id))
 const role=account?.access_level||(hire||s.kind==='desk'?'cashier':'tech')
 const available=Object.entries(roles).filter(([r])=>r!=='owner'&&(r!=='tech'||s?.kind!=='desk'))
 if(hire)available.push(['none','Chưa cấp tài khoản'])
 const pwd=field(edit?'Mật khẩu mới · bỏ trống để giữ nguyên':'Mật khẩu (từ 12 ký tự)','password','password','',(edit?'':'required ')+'minlength="12" maxlength="72" autocomplete="new-password"')
 sendForm(hire?'Thêm nhân viên':edit?'Phân quyền':'Cấp tài khoản',hire?'hire':edit?'access':'account',
 (hire?field('Họ tên','label','text','','required maxlength="35"'):'<strong>'+esc(s.label)+' · '+departments[s.kind]+'</strong>')+
 pick('Quyền đăng nhập','role',available,role)+'<small id="roleHelp"></small>'+
 (hire?pick('Bộ phận nhận lịch','kind',Object.entries(departments),'desk')+employeeHours({lo:540,hi:1200}):'')+
 '<div id="credentials">'+(edit?'<b>'+esc(id)+'</b>':field('Tên đăng nhập','username','text','','required minlength="3" maxlength="32" autocapitalize="none" autocomplete="off" placeholder="Ví dụ: thungan01"'))+pwd+'</div>'+
 (edit?'<small>Lưu sẽ kết thúc các phiên đăng nhập của nhân viên. Trạng thái khóa không thay đổi.</small>':''),p=>{
  if(edit)p.username=id
  if(!hire)p.worker=s.id
  if(p.role==='none'){delete p.password;delete p.username}
  if(p.password&&new TextEncoder().encode(p.password).length>72)throw Error('Mật khẩu quá dài. Hãy giảm số ký tự.')
  if(hire&&p.lo>=p.hi)throw Error('Giờ kết thúc phải sau giờ bắt đầu.')
  if(hire)p.request_id=hireId
  return studio(p)
 })
 let hireId=hire?crypto.randomUUID():null
 if(hire)$('#officeForm').addEventListener('input',()=>{hireId=crypto.randomUUID()})
 const f=$('#officeForm').elements
 function change(){
  const r=f.role.value
  $('#roleHelp').textContent=roleHelp[r]
  $('#credentials').hidden=r==='none'
  if(f.username)f.username.disabled=r==='none'
  f.password.disabled=r==='none'
  if(hire){
   f.kind.querySelector('[value=desk]').disabled=r==='tech'
   if(r==='tech'&&f.kind.value==='desk')f.kind.value='nail'
   if(r==='cashier'||r==='manager')f.kind.value='desk'
  }
 }
 f.role.onchange=change;change()
}
