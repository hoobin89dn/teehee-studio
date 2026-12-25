const api='https://ucjommrymhlasapdahyu.supabase.co/rest/v1/rpc/teehee_';
const publishable='sb_publishable_4AfT_GlJqOMSHyoFo1Jhmg_O9zc8Yzw';
const $=s=>document.querySelector(s), main=$('main'),login=$('#login'),day=$('#day'),mode=$('#mode'),worker=$('#worker'),find=$('#find');
const today=()=>new Date(Date.now()+25200000).toISOString().slice(0,10)
day.value=today()
function rangeDays(day,mode){
 const [y,m,d]=day.split('-').map(Number), date=new Date(Date.UTC(y,m-1,d))
 const fmt=x=>x.toISOString().slice(0,10)
 if(mode==='day')return [day]
 if(mode==='week'){
  date.setUTCDate(d-((date.getUTCDay()+6)%7))
  return Array.from({length:7},(_,i)=>fmt(new Date(+date+i*86400000)))
 }
 return Array.from({length:new Date(Date.UTC(y,m,0)).getUTCDate()},(_,i)=>fmt(new Date(Date.UTC(y,m-1,i+1))))
}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const clock=t=>[Math.floor(t/60),t%60].map(x=>String(x).padStart(2,'0')).join(':')
const money=n=>(n*1000).toLocaleString('vi-VN')+' ₫'
const states={pending:'Chờ xác nhận',confirmed:'Đã xác nhận',active:'Đang làm',done:'Hoàn tất',cancel:'Đã hủy'}
let db,key='',tab=0,timer,seq=0
let session=false
const sessionKey='teehee.admin.session.v52'
function forgetSession(){
 clearScanDraft()
 try{sessionStorage.removeItem(sessionKey)}catch{}
}
function startSession(token,until=Date.now()+900000){
 key=token;session=true
 try{sessionStorage.setItem(sessionKey,JSON.stringify({token,until}))}catch{}
 clearTimeout(timer)
 timer=setTimeout(()=>{logout();$('#msg').textContent='Phiên đã hết hạn. Vui lòng đăng nhập lại.'},until-Date.now())
}
function logout(resetForm=true){
 forgetSession()
 moduleName='';$('#workspace').replaceChildren()
 queue='all';alerts=null;displayAlerts([]);alerts=null;$('#offline').textContent='';$('#scope').textContent=''
 if(session&&key)fetch(api+'logout',{method:'POST',headers:{apikey:publishable,'Content-Type':'application/json'},body:JSON.stringify({k:key}),keepalive:true}).catch(()=>{})
 closeSheet();$('#count').textContent='';$('#filters').replaceChildren()
 session=false;if(resetForm)login.reset()
 seq++;clearTimeout(timer);key='';db=null;main.hidden=true;login.hidden=false;$('#exit').hidden=true
 for(const id of ['list','stats','worker','msg'])$('#'+id).replaceChildren()
 find.value='';sheet.inert=main.inert=login.inert=false
}
async function adminData(p,current){
 const body=JSON.stringify({k:key,p})
 const canRetry=p.op==='read'||(p.cmd==='hire'&&p.request_id)
 for(let attempt=0;;attempt++){
  try{
   const r=await fetch(api+'admin',{method:'POST',headers:{apikey:publishable,'Content-Type':'application/json'},body,signal:AbortSignal.timeout(15000)})
   const value=await r.json().catch(()=>null)
   if(!value||r.status>=500||value.code==='57014')throw Object.assign(Error('unavailable'),{code:value?.code||String(r.status)})
   if(!r.ok)throw Object.assign(Error(value.code==='23505'?'stale':value.message),{code:value.code||String(r.status)})
   return value
  }catch(e){
   if(!canRetry||attempt||current!==seq||(e.name==='Error'&&e.message!=='unavailable'))throw e
   await new Promise(done=>setTimeout(done,600))
   if(current!==seq)return
  }
 }
}
async function request(p={op:'read'},background=false){
 const current=++seq
 sheet.inert=main.inert=login.inert=true;$('#msg').textContent='Đang đồng bộ…'
 try{
  const value=await adminData(p,current)
  if(seq!==current)return
  if(p.issue_session&&value.session_token){
   startSession(value.session_token)
   delete value.session_token
  }
  if(p.op==='quote'){$('#msg').textContent='';showQuote(value,p);return}
  db=value;syncPending=false
  if(p.op==='studio'){
   closeSheet()
   if(p.cmd==='hire'||p.cmd==='account'||p.cmd==='access')staffSearch=''
  }
  if(!background&&p.op==='read'&&login.hidden===false){staffSearch='';moduleName=location.hash==='#office'?'board':'';if(db.access==='tech')tab=0;else if(db.access==='cashier'){tab=5;moduleName=''}}
  if(!background&&location.hash.startsWith('#member-')&&db.scan?.[location.hash.slice(8)]){
   tab=1;filter='all';find.value=db.scan[location.hash.slice(8)]
   history.replaceState(null,'',location.pathname)
  }
  displayAlerts(Object.values(db.activity||{}).filter(a=>!a.seen&&!a.archived).map(a=>a.revision))
  if(['reminded','unmark'].includes(p.op))closeSheet()
  login.hidden=true;main.hidden=$('#exit').hidden=false
  if(!session&&!background){clearTimeout(timer);timer=setTimeout(logout,15*60000)}
  const w=worker.value
  worker.innerHTML='<option value="">Tất cả nhân viên</option>'+db.staff.filter(s=>s.kind!=='desk').map(s=>`<option value="${s.id}">${esc(s.label)}</option>`).join('')
  worker.value=w
  if(p.op.startsWith('customer_')){
   closeSheet()
   if(p.op!=='customer_delete'){filter='all';find.value=p.phone}
  }
  if(p.op==='service'){
   filter=p.kind
   subgroup=p.kind==='nail'?p.nail_section||'color':''
   gelStyle='';find.value=''
   if(p.id==null)sort.value='latest'
  }
  draw();$('#msg').textContent=p.op==='read'?'':'Đã lưu'
  if(p.op==='service')closeSheet()
  if(p.op==='receipt_delete'){closeSheet();$('#msg').textContent='Đã xóa phiếu thu'}
  if(p.op==='settle'||p.op==='receipt_edit')showReceipt(db.receipts.find(r=>r.id===p.receipt))
  if(p.op!=='read')setTimeout(()=>{if($('#msg').textContent==='Đã lưu')$('#msg').textContent=''},2500)
  if(['tier','gift','revoke_gift'].includes(p.op)){
   profile(p.phone)
   $('#notice').textContent={tier:'Đã lưu hạng thành viên',gift:'Đã tạo voucher, không trừ điểm',revoke_gift:'Đã thu hồi voucher'}[p.op]
   if(p.op==='gift')$('.ticket')?.scrollIntoView({block:'center'})
  }
  if(p.op==='note'||p.op==='reward'){profile(p.phone);$('#notice').textContent=p.op==='note'?'Đã lưu ghi chú':'Đã đổi điểm. Voucher mới ở đầu danh sách.'}
 }catch(e){
  if(seq!==current)return
  if(e.code==='42501'){
   const wasSession=session
   logout();$('#msg').textContent=wasSession?'Phiên đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.':'Khóa không đúng.'
   return
  }
  const detail=e.name==='TimeoutError'?'Máy chủ phản hồi chậm.':!navigator.onLine?'Đang mất kết nối mạng.':e.code&&/^[A-Z0-9]{3,9}$/.test(e.code)?'Lỗi đồng bộ ('+e.code+').':'Không nhận được phản hồi.'
  $(sheet.open?'#notice':'#msg').textContent=({receipt_rate:'Phiếu 0 ₫ chưa có tỷ lệ hoa hồng. Hãy xóa và thu lại từ lịch hẹn.',receipt_changed:'Phiếu đã thay đổi hoặc bị xóa. Đóng và làm mới để kiểm tra.',receipt_reason:'Nhập lý do từ 2 đến 200 ký tự.',receipt_points:'Điểm của phiếu đã được sử dụng. Không thể trừ quá số dư.',receipt_voucher:'Phiếu dùng voucher tại quầy chỉ sửa được tên và hình thức thu.',duplicate_username:'Tên đăng nhập đã dùng. Chọn tên khác.',linked_account:'Nhân viên đã có tài khoản. Hãy dùng nút Phân quyền.',deposit_locked:'Hãy đối chiếu và hoàn cọc trước khi đổi hoặc hủy.',restricted:'Tài khoản chưa được cấp quyền.',invalid_account:'Kiểm tra tên tài khoản và mật khẩu (12 ký tự trở lên).',stock:'Không đủ tồn kho.',invalid:'Kiểm tra dữ liệu hoặc giờ đã qua.',menu_changed:'Giá hoặc thời lượng đã thay đổi.',already_paid:'Đã ghi nhận phiếu này. Vui lòng kiểm tra sổ thu.',sale_changed:'Số tiền thay đổi. Tính lại trước khi thu.',sale_invalid:'Kiểm tra các khoản thu và giảm giá.',invalid_reward:'Voucher không hợp lệ, đã dùng hoặc chưa đủ điều kiện.',invalid_gift:'Kiểm tra mã voucher và hạn dùng.',duplicate_code:'Mã đã tồn tại. Hãy chọn mã khác.',customer_exists:'Số điện thoại đã có hồ sơ. Hãy tìm theo số này.',customer_archived:'Khách đang ở mục Đã xóa. Hãy khôi phục hồ sơ cũ.',invalid_customer:'Kiểm tra họ tên và số điện thoại.',changed:'Có thay đổi từ nơi khác. Đóng và làm mới trước khi sửa.',service_invalid:'Kiểm tra tên, đường dẫn ảnh HTTPS và thời lượng chia hết cho 5.',points_changed:'Số dư đã thay đổi. Hãy làm mới.',shift:'Ca không hợp lệ hoặc vướng lịch đã đặt.',stale:'Lịch đã thay đổi. Hãy làm mới.',photo:'Kiểm tra tên và URL ảnh HTTPS.'})[e.message]||detail+(p.cmd==='hire'?' Bấm Lưu lại để kiểm tra, hệ thống sẽ tránh thêm trùng.':p.op==='read'?' Hãy tải lại trang.':' Hãy làm mới để kiểm tra.')
 }finally{if(seq===current)sheet.inert=main.inert=login.inert=false}
}
const username=$('#username'),alternate=$('#alternate')
alternate.onclick=()=>{
 const fallback=!username.disabled
 username.disabled=$('#account').hidden=fallback
 $('#credential').textContent=fallback?'Khóa chủ tiệm':'Mật khẩu'
 alternate.textContent=fallback?'Dùng tài khoản':'Dùng khóa chủ tiệm'
 login.reset()
}
login.onsubmit=async e=>{
 e.preventDefault()
 const password=$('#key').value
 $('#key').value=''
 if(session)logout(false)
 if(username.disabled){key=password.trim();return request({op:'read',issue_session:true})}
 const current=++seq
 login.inert=true
 $('#msg').textContent='Đang đăng nhập…'
 try{
  const r=await fetch(api+'login',{method:'POST',headers:{apikey:publishable,'Content-Type':'application/json'},
   body:JSON.stringify({username:username.value.trim(),password}),signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error()
  const result=await r.json()
  if(seq!==current)return
  if(!result.token){
   $('#msg').textContent=result.locked?'Tạm khóa 15 phút sau 5 lần sai.':'Sai tài khoản hoặc mật khẩu.'
   return
  }
  startSession(result.token)
  await request()
 }catch{if(seq===current)$('#msg').textContent='Không thể kết nối. Vui lòng thử lại.'}
 finally{if(seq===current)login.inert=false}
}
$('#exit').onclick=logout
$('#sync').onclick=()=>request()
window.addEventListener('DOMContentLoaded',()=>{
 let saved
 try{saved=JSON.parse(sessionStorage.getItem(sessionKey))}catch{}
 if(!/^[a-f0-9]{64}$/.test(saved?.token)||!Number.isFinite(saved.until)||saved.until<=Date.now())return forgetSession()
 startSession(saved.token,saved.until)
 request().then(restoreScanDraft)
})
window.addEventListener('pageshow',e=>{
 if(!e.persisted)return
 if(!sheet.open||!session)return location.reload()
 let saved
 try{saved=JSON.parse(sessionStorage.getItem(sessionKey))}catch{}
 if(saved?.token!==key||!(saved.until>Date.now()))return location.reload()
 pollAlerts()
})
const tabs=[...$('#tabs').children]
tabs.forEach((b,i)=>b.onclick=()=>{moduleName='';tab=i;queue='all';filter='all';subgroup=gelStyle='';find.value='';sort.replaceChildren();draw();window.scrollTo(0,0);if(tab===1||tab===4)pollAlerts()})
day.onchange=mode.onchange=worker.onchange=find.oninput=draw
function appointment(v,actions){
 let pos=v.start_at
 const lines=v.services.map((id,i)=>{
  const t=clock(v.start_at+(db.details?.[v.id]?.offsets_min[i]??(pos-v.start_at)));pos+=v.parts[i]
  return t+' · '+esc(db.catalog[id].label)+shadeName(v,id)+' / '+esc(staffById(v.workers[i]).label)
 })
 const bill=db.receipts?.find(r=>r.visit===v.id)
 const a=activity(v)
 const next={pending:['confirmed','Xác nhận'],confirmed:['active','Bắt đầu'],active:['done','Thanh toán']}[v.stage]
 const button=(stage,title)=>`<button data-id="${v.id}" data-stage="${stage}">${title}</button>`
 return `<article><small>${a.seen===false?'● Mới · ':''}${shortDate(v.day)} · ${v.cancelled?states.cancel:states[v.stage]}</small><div class="row"><strong>${esc(v.customer)}</strong><a href="tel:${v.phone}">${v.phone}</a></div>${lines.join('<br>')}<p>${money(v.total)} · #${v.id.slice(0,8)}</p>
 ${visitExtra(v,actions)}
 ${a.reminded?'<small>✓ Đã nhắc Zalo · '+stamp(a.reminded)+'</small>':''}
 ${actions&&!a.archived&&next&&!v.cancelled?`<nav>${v.stage==='pending'||v.day<=today()?button(...next):''}${v.stage!=='active'?button('cancel','Hủy lịch'):''}</nav>`:''}${actions&&bill?`<button data-pos="${bill.id}">Xem phiếu thu</button>`:''}${actions?visitTools(v):''}</article>`
}
function draw(){
 if(!db)return
 mode.hidden=false
 if(office())return
 tabs.forEach((b,i)=>b.setAttribute('aria-pressed',tab===i))
 $('#queues').hidden=tab!==0
 const special=tab===0&&queue!=='all'
 worker.hidden=tab!==0||special
 $('#stats').hidden=special
 for(const b of $('#queuesBar').children)b.setAttribute('aria-pressed',b.dataset.queue===queue)
 $('#scope').textContent=({all:'Giờ Việt Nam · Kiểm tra lịch mới mỗi 20 giây',new:'Lịch mới hoặc đổi giờ chưa xem · Mọi ngày',zalo:'Lịch sắp tới chưa nhắc · Mọi ngày',bin:'Khôi phục lịch đã hủy không đặt lại chỗ.'})[queue]
 $('#heading').textContent=['Lịch hẹn','Khách hàng','Đội ngũ','Danh mục dịch vụ','TeeHee Club','Thu ngân'][tab]
 $('#tools').hidden=tab===0||tab===2||tab===5
 $('#calendar').hidden=!$('#tools').hidden||special
 if(!$('#tools').hidden)return directory()
 const dates=rangeDays(day.value||today(),mode.value)
 if(tab===5)return registerView(dates)
 const rows=db.visits.filter(v=>dates.includes(v.day)&&(!worker.value||tab!==0||v.workers.includes(+worker.value)))
 const valid=rows.filter(v=>!v.cancelled), done=valid.filter(v=>v.stage==='done')
 $('#stats').innerHTML=`<div>Lịch chưa hủy<strong>${valid.length}</strong></div><div>Khách<strong>${new Set(valid.map(v=>v.phone)).size}</strong></div><div>Doanh thu hoàn tất<strong>${money(done.reduce((a,v)=>a+v.total,0))}</strong></div>`
 let html=''
 if(tab===0){
  const shown=(special?db.visits:rows).filter(v=>{
   const a=activity(v)
   if(queue==='bin')return a.archived
   if(a.archived)return false
   if(queue==='new')return a.seen===false
   return queue!=='zalo'||(upcoming(v)&&!a.reminded)
  })
  if(queue==='new')shown.sort((a,b)=>activity(b).received.localeCompare(activity(a).received))
  html=shown.map(v=>appointment(v,true)).join('')
  if(!html&&special)html='<article>'+({new:'Đã xem hết lịch mới.',zalo:'Không có lịch sắp tới cần nhắc.',bin:'Thùng rác trống.'})[queue]+'</article>'
 }
 if(tab===2)html=employeeDirectory(done)
 $('#list').innerHTML=html||'<article>Chưa có lịch trong khoảng này.</article>'
}
main.onsubmit=e=>{
 e.preventDefault()
 const p={op:e.target.dataset.op,...Object.fromEntries(new FormData(e.target))}
 if(p.op==='staff')for(const k of ['lo','hi']){const [h,m]=p[k].split(':');p[k]=60*h+Number(m)}
 request(p)
}
$('#list').onclick=e=>{
 const row=e.target.closest('[data-edit],[data-profile]')
 if(row)return row.dataset.edit!==undefined?editService(db.catalog[+row.dataset.edit]):profile(row.dataset.profile)
 if(e.target.closest('[data-pos]'))return posAction(e.target.closest('[data-pos]').dataset.pos)
 const {id,stage,task}=e.target.dataset
 if(task)return runVisitTask(id,task)
 if(!stage)return
 const v=db.visits.find(v=>v.id===id)
 if(stage==='done')return checkout(v)
 if(confirm(e.target.textContent+' · '+v.customer+' · '+clock(v.start_at)+'?'))request({op:'stage',id,stage,prior:v.stage,day:v.day,start:v.start_at})
}
$('#inside').onclick=e=>{
 const {phone,balance,copy}=e.target.dataset
 if(copy){
  navigator.clipboard.writeText(copy).then(()=>$('#notice').textContent='Đã sao chép').catch(()=>prompt('Sao chép mã',copy))
  return
 }
 if(phone){
  if(dirty){$('#notice').textContent='Lưu thay đổi trước khi đổi điểm.';return}
  if(confirm('Đổi 100 điểm của '+phone+' lấy voucher 50.000 ₫?'))request({op:'reward',phone,balance:Number(balance)})
  return
 }
}

const sheet=$('#sheet'),inside=$('#inside'),sort=$('#sort')
const kinds={nail:'Nail',spa:'Spa',hair:'Gội đầu'}
const tags={basic:'Sơn gel',shine:'Hiệu ứng',art:'Nail art'}
const defaults=['basic','art','shine','art','basic','shine',...extraLooks.map(i=>i[1])]
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/\s+/g,'')
const thumb=c=>c.photo||(c.id>=52?'':c.id<46?'look'+c.id+'.jpg':(c.id-40)+'.jpg')
const shortDate=d=>d.split('-').reverse().join('/')
const nailGroups={hand:'Chăm sóc tay',foot:'Chăm sóc chân',color:'Chọn màu gel'}
const groupImage={hand:'nails/hand-0.jpg',foot:'nails/foot-0.jpg',color:'look0.jpg'}
const serviceGroup=c=>c.kind==='nail'?c.nail_section||'color':c.kind
let subgroup='',gelStyle=''
$('#nailGroups').onclick=e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.dataset.group){
  subgroup=b.dataset.group===subgroup?'':b.dataset.group
  gelStyle=''
  filter='nail'
 }else gelStyle=b.dataset.gel
 draw()
}
function renderGroups(records,visible){
 const root=$('#nailGroups')
 root.hidden=!visible
 if(!visible)return
 const colors=records.filter(c=>serviceGroup(c)==='color')
 const choices=Object.entries(nailGroups).map(([key,label])=>{
  const count=records.filter(c=>serviceGroup(c)===key).length
  return `<button type="button" data-group="${key}" aria-pressed="${subgroup===key}"><img alt="" src="${groupImage[key]}"><b>${label}</b><small>${count} ${key==='color'?'mẫu':'dịch vụ'}</small></button>`
 })
 root.innerHTML='<div class="nailChoices">'+choices.join('')+'</div>'
 if(subgroup==='color')root.innerHTML+='<div class="gelStyles">'+Object.entries({'':'Tất cả',...tags}).map(([key,label])=>
  `<button data-gel="${key}" aria-pressed="${gelStyle===key}">${label} · ${colors.filter(c=>!key||(c.tag||defaults[c.id])===key).length}</button>`).join('')+'</div>'
}
function serviceDirectory(rows){
 const groups={...nailGroups,spa:kinds.spa,hair:kinds.hair}
 return Object.entries(groups).map(([key,label])=>{
  const entries=rows.filter(c=>serviceGroup(c)===key)
  return entries.length?`<div class="serviceBlock"><h3>${label} <small>· ${entries.length}</small></h3><div class="directory">${entries.map(serviceRow).join('')}</div></div>`:''
 }).join('')
}
let filter='all'
let syncPending=false
function closeSheet(){
 sheet.close();inside.replaceChildren();$('#notice').textContent='';$('#sheetTitle').textContent=''
 if(syncPending)queueMicrotask(()=>{if(db&&!sheet.open&&!main.inert)pollAlerts()})
}
let dirty=false
inside.addEventListener('input',()=>{dirty=true})
function dismiss(){if(!dirty||confirm('Bỏ những thay đổi chưa lưu?'))closeSheet()}
$('#dismiss').onclick=dismiss
sheet.oncancel=e=>{e.preventDefault();if(!sheet.inert)dismiss()}
function openSheet(title,html){
 dirty=false
 $('#sheetTitle').textContent=title;$('#notice').textContent=''
 inside.innerHTML=html
 if(!sheet.open)sheet.showModal()
 sheet.scrollTop=0
}
sort.onchange=draw
$('#filters').onclick=e=>{
 if(e.target.dataset.filter){filter=e.target.dataset.filter;subgroup=gelStyle='';draw()}
}
function people(){
 const groups=new Map((db.customers||[]).map(c=>[c.phone,{...c,history:[]}]))
 for(const v of db.visits){
  if(!groups.has(v.phone))groups.set(v.phone,{phone:v.phone,history:[]})
  groups.get(v.phone).history.unshift(v)
 }
 for(const m of db.members)Object.assign(groups.get(m.phone),m)
 for(const g of groups.values()){
  g.name=g.label||g.history[0]?.customer||g.phone
  g.rank=g.earned!=null?(g.tier_override||tier(g.earned)[0]):'Chưa có thẻ'
 }
 return [...groups.values()]
}
function directory(){
 const services=tab===3
 const records=services?db.catalog:people().filter(g=>tab!==4||g.earned!=null)
 const all=services?records:records.filter(r=>!r.archived)
 $('#create').hidden=tab===4
 $('#create').textContent=services?'＋ Thêm dịch vụ':'＋ Thêm khách'
 find.placeholder=services?'Tìm tên dịch vụ…':'Tên hoặc số điện thoại…'
 const ordering=services?{default:'Danh mục',latest:'Mới thêm',cheap:'Giá tăng',high:'Giá giảm',minutes:'Thời lượng'}:{default:'Lịch gần nhất',spent:'Chi tiêu',balance:'Điểm cao',ranking:'Hạng cao nhất',name:'Tên A–Z'}
 if(!sort.length)for(const [k,v] of Object.entries(ordering))sort.add(new Option(v,k))
 const options=services?{all:'Tất cả',...kinds}:{all:'Tất cả',ready:'Đủ đổi quà',Bạc:'Bạc',Vàng:'Vàng','Kim cương':'Kim cương',...(tab===1?{guest:'Chưa có thẻ',trash:'Đã xóa'}:{})}
 const match=(r,f)=>f==='trash'?!!r.archived:!r.archived&&(f==='all'||(services?r.kind===f:f==='ready'?r.balance>=100:f==='guest'?r.earned==null:r.rank===f))
 $('#filters').innerHTML=Object.entries(options).map(([k,v])=>`<button data-filter="${k}" aria-pressed="${filter===k}">${v} · ${records.filter(r=>match(r,k)).length}</button>`).join('')
 renderGroups(records,services&&['all','nail'].includes(filter))
 if(services&&subgroup)$('#create').textContent=subgroup==='color'?'＋ Thêm mẫu gel':'＋ Thêm dịch vụ '+(subgroup==='hand'?'tay':'chân')
 const term=norm(!services&&/^\s*(?:\+84|0)/.test(find.value)?normalizePhone(find.value):find.value)
 const rows=records.filter(r=>match(r,filter)&&(services?
  (!subgroup||serviceGroup(r)===subgroup)&&(!gelStyle||(r.tag||defaults[r.id])===gelStyle)&&
  norm(r.label+' '+(nailGroups[serviceGroup(r)]||kinds[r.kind])).includes(term):norm(r.name+r.phone).includes(term)||r.history.some(v=>norm(v.customer+v.phone).includes(term))))
 const rankScore=g=>['Chưa có thẻ','Bạc','Vàng','Kim cương'].indexOf(g.rank)
 const orders={ranking:(a,b)=>rankScore(b)-rankScore(a)||(b.earned||0)-(a.earned||0),latest:(a,b)=>b.id-a.id,cheap:(a,b)=>a.price-b.price,high:(a,b)=>b.price-a.price,minutes:(a,b)=>a.minutes-b.minutes,name:(a,b)=>a.name.localeCompare(b.name,'vi'),default:services?(a,b)=>a.id-b.id:(a,b)=>(b.history[0]?.day||'').localeCompare(a.history[0]?.day||'')}
 rows.sort(orders[sort.value]||((a,b)=>(b[sort.value]||0)-(a[sort.value]||0)))
 const prices=services?rows.map(c=>c.price):[]
 const stats=services?[[rows.length,subgroup==='color'?'Mẫu gel':'Dịch vụ'],
  [prices.length?money(Math.min(...prices)):'—','Giá từ'],
  [prices.length?money(Math.max(...prices)):'—','Cao nhất']]:
 [[all.length,tab===4?'Thành viên':'Khách hàng'],[all.filter(g=>g.balance>=100).length,'Đủ đổi quà'],[all.reduce((n,g)=>n+(g.balance||0),0).toLocaleString('vi-VN'),'Điểm còn lại']]
 $('#stats').innerHTML=stats.map(([v,label])=>`<div>${label}<strong>${v}</strong></div>`).join('')
 $('#count').textContent=rows.length+' '+(services?(subgroup==='color'?'mẫu gel':'dịch vụ'):'hồ sơ')+' · '+(services?'Chọn để chỉnh sửa':'Chọn để xem chi tiết')
 $('#list').innerHTML=(services&&sort.value==='default'?serviceDirectory(rows):
 '<div class="directory">'+rows.map(services?serviceRow:personRow).join('')+'</div>')+
 (rows.length?'':`<article>${filter==='trash'?'Thùng rác khách hàng trống.':!all.length?(tab===1?'Chưa có khách. Chọn Thêm khách để tạo hồ sơ.':'Chọn Khách hàng để cấp thẻ thủ công hoặc hoàn tất lịch đầu tiên để tự cấp thẻ.'):'Không có kết quả. Thử đổi bộ lọc hoặc từ khóa.'}</article>`)
}
function serviceRow(c){
 return `<button class="entry" data-edit="${c.id}"><img loading="lazy" referrerpolicy="no-referrer" alt="" src="${esc(thumb(c))}"><span><b>${esc(c.label)}</b><small>${({hand:'Chăm sóc tay',foot:'Chăm sóc chân'})[c.nail_section]||tags[c.tag||defaults[c.id]]||kinds[c.kind]} · ${c.minutes} phút</small></span><em>${money(c.price)}</em><span aria-hidden="true">›</span></button>`
}
function personRow(g){
 return `<button class="entry" data-profile="${g.phone}"><span class="avatar">${esc(g.name.trim().split(/\s+/).pop().slice(0,1).toUpperCase())}</span><span><b>${esc(g.name)}</b><small>${g.phone}</small><small>${g.history.length} lịch · ${money(g.spent||0)}</small></span><em>${g.archived?'Đã xóa':g.rank}<small>${g.balance==null?'':g.balance+' điểm'}</small></em><span>›</span></button>`
}
$('#create').onclick=()=>tab===1?addCustomer():editService()
function normalizePhone(value){
 return value.trim().replace(/[\s().-]/g,'').replace(/^\+84/,'0')
}
function addCustomer(){
 openSheet('Thêm khách hàng',`<form id="newCustomer">
 <label>Họ tên<input name="customer" required minlength="2" maxlength="80" autocomplete="off" placeholder="Tên khách hàng"></label>
 <label>Số điện thoại<input name="tel" type="tel" required maxlength="22" autocomplete="off" placeholder="09… hoặc +84…"></label>
 <label>Ghi chú nội bộ (tùy chọn)<textarea name="note" rows="3" maxlength="600"></textarea></label>
 <small>Hồ sơ sẽ tự liên kết với lịch đặt cùng số điện thoại. Bạn có thể cấp thẻ ngay trong hồ sơ hoặc chờ buổi đầu hoàn tất.</small>
 <button class="primary">Lưu khách hàng</button></form>`)
 const form=$('#newCustomer'),f=form.elements
 form.oninput=()=>{$('#notice').textContent=''}
 form.onsubmit=e=>{
  e.preventDefault()
  const phone=normalizePhone(f.tel.value),label=f.customer.value.trim()
  if(!/^0[0-9]{9}$/.test(phone)||label.length<2){
   $('#notice').textContent='Nhập tên từ 2 ký tự và số điện thoại Việt Nam hợp lệ.'
   return
  }
  const existing=people().find(g=>g.phone===phone)
  if(existing){
   if(confirm((existing.archived?'Khách đã xóa. Mở để khôi phục':'Số này đã có hồ sơ. Mở hồ sơ cũ')+'?'))profile(phone)
   return
  }
  request({op:'customer_add',phone,label,note:f.note.value.trim()})
 }
}
function changeCustomer(g){
 if(dirty){$('#notice').textContent='Hãy lưu ghi chú trước khi xóa.';return}
 const question=g.archived?'Khôi phục hồ sơ '+g.name+'?':
  'Xóa '+g.name+' · '+g.phone+' khỏi danh sách khách và thành viên? Lịch hẹn vẫn giữ nguyên. Điểm, thẻ, voucher và ghi chú được bảo toàn. Hồ sơ sẽ hiện lại khi có lịch mới hoặc hoàn tất lịch.'
 if(confirm(question))request({op:g.archived?'customer_restore':'customer_delete',phone:g.phone,revision:g.revision})
}
function editService(c){
 const kind=c?.kind||(filter==='all'?'nail':filter)
 const options=(set,key)=>Object.entries(set).map(([k,v])=>`<option value="${k}" ${k===key?'selected':''}>${v}</option>`).join('')
 openSheet(c?'Chỉnh sửa dịch vụ':'Thêm dịch vụ',`<form id="edit">
 <div class="preview"><img alt="" referrerpolicy="no-referrer" ${c?'src="'+esc(thumb(c))+'"':'hidden'}><div><small>${c?'Giá hiện tại · '+money(c.price):'Giá niêm yết'}</small><strong id="newPrice"></strong><small id="difference"></small></div></div>
 <label>Tên dịch vụ<input required name="label" maxlength="45" value="${esc(c?.label||'')}" placeholder="Nhập tên dịch vụ"></label>
 <div class="pair"><label>Danh mục<select name="kind" ${c?'disabled':''}>${options(kinds,kind)}</select></label>
 <label id="groupSelect">Nhóm Nails<select name="nail_section" ${c&&c.id<52?'disabled':''}>${options(nailGroups,c?serviceGroup(c):subgroup||'color')}</select></label></div>
 <div><label id="styleSelect">Kiểu sơn<select name="tag">${options(tags,c?.tag||defaults[c?.id]||gelStyle)}</select></label></div>
 <div class="pair"><label>Giá (₫)<input type="number" name="price" required min="1000" max="10000000" step="1000" inputmode="numeric" value="${(c?.price||180)*1000}"></label>
 <label>Thời lượng (phút)<input type="number" required name="minutes" min="5" max="360" step="5" inputmode="numeric" value="${c?.minutes||45}"></label></div>
 <div class="quick">${[-10000,10000,50000].map(n=>`<button type="button" data-delta="${n}">${n>0?'+':''}${n.toLocaleString('vi-VN')} ₫</button>`).join('')}</div>
 <label class="uploadBox">Tải ảnh từ điện thoại<input id="uploadPhoto" type="file" accept="image/*"></label>
 <small id="photoStatus">Tự cắt vuông và nén ảnh. Ảnh sẽ công khai khi bạn lưu dịch vụ.</small>
 <label>Hoặc nhập URL HTTPS<input type="url" name="photo" maxlength="258" ${!c||c.id>=52?'required':''} value="${esc(c?.photo||'')}" placeholder="${c&&c.id<52?'Để trống để dùng ảnh gốc':'https://…'}"></label>
 <small>Lưu sẽ cập nhật menu công khai. Lịch đã đặt giữ nguyên giá và thời lượng.</small>
 <button class="primary">Lưu dịch vụ</button></form>`)
 const form=$('#edit'),f=form.elements
 function preview(){
  $('#groupSelect').hidden=f.kind.value!=='nail'
  $('#styleSelect').hidden=f.kind.value!=='nail'||f.nail_section.value!=='color'
  const n=Number(f.price.value)/1000,d=n-(c?.price||0)
  $('#newPrice').textContent=money(n)
  $('#difference').textContent=c&&d?(d>0?'Tăng ':'Giảm ')+money(Math.abs(d)):''
 }
 form.oninput=preview;preview()
 f.photo.onchange=()=>{
  const url=f.photo.value.trim(),img=form.querySelector('img')
  img.hidden=!url&&!c
  if(/^https:\/\//.test(url))img.src=url
  else if(c&&c.id<52)img.src=thumb({...c,photo:null});else img.hidden=true
 }
 form.onclick=e=>{
  if(!e.target.dataset.delta)return
  dirty=true
  f.price.value=Math.max(1000,Math.min(10000000,Number(f.price.value)+Number(e.target.dataset.delta)));preview()
 }
 bindPhotoEditor(form,c)
}
function profile(phone){
 const g=people().find(x=>x.phone===phone)
 if(g.archived){
  openSheet(g.name,`<p>${phone} · Đã xóa ${stamp(g.archived)}</p><p>${g.history.length} lịch · ${g.balance||0} điểm</p><button class="primary" id="restoreCustomer">Khôi phục hồ sơ</button>`)
  $('#restoreCustomer').onclick=()=>changeCustomer(g)
  return
 }
 const note=db.notes.find(n=>n.phone===phone)
 const copy=code=>`<button class="club-code" data-copy="${code}">${code} · Sao chép</button>`
 const rewards=db.rewards.filter(r=>r.phone===phone)
 const perks=g.earned==null?'<p>Chưa có thẻ. Chọn hạng và lưu để cấp thẻ ngay, kể cả khi khách chưa đặt lịch.</p>':`
 ${membership(g)}
 <details><summary>Mã thẻ riêng · Xác minh khách trước khi giao</summary>${copy(g.card)}</details>
 <p>${g.balance>=100?`<button class="primary" data-phone="${phone}" data-balance="${g.balance}">Đổi 100 điểm lấy 50.000 ₫</button>`:'Cần thêm '+(100-g.balance)+' điểm để đổi quà'}</p>
 <button class="primary" id="give">＋ Tạo voucher tặng</button>
 <h2>Voucher · ${rewards.length}</h2>
 ${rewards.map(r=>{
  const visit=r.visit&&db.visits.find(v=>v.id===r.visit)
  const state=visit?(visit.stage==='done'?'Đã dùng':'Đang giữ')+' · #'+visit.id.slice(0,8):r.revoked?'Đã thu hồi':r.expires&&r.expires<today()?'Đã hết hạn':''
  return `<div class="ticket"><b>${offerText(r)}</b><small>${r.manual?'Tặng riêng':'Đổi điểm'} · ${stamp(r.issued)}</small>
   ${state?esc(r.code)+' · '+state:copy(r.code)}
   ${!state&&r.manual?`<button data-revoke="${r.code}">Thu hồi</button>`:''}</div>`
 }).join('')}`
 openSheet(g.name,`<div class="row"><a href="tel:${phone}">Gọi ${phone}</a><b>${money(g.spent||0)} đã chi</b></div>
 <div class="rankEdit"><label>Xếp hạng thành viên<select id="level">${['auto','Bạc','Vàng','Kim cương'].map(t=>`<option value="${t}" ${g.tier_override===t?'selected':''}>${t==='auto'?'Tự động theo điểm':t}</option>`).join('')}</select></label>
 <button id="saveLevel">${g.earned==null?'Cấp thẻ':'Lưu hạng'}</button></div>${perks}
 <form id="memo"><label>Ghi chú nội bộ<textarea rows="3" maxlength="600" placeholder="Màu yêu thích, yêu cầu khi đặt lịch…">${esc(note?.note||'')}</textarea></label><button>Lưu ghi chú</button></form>
 <button id="deleteCustomer">Xóa khách hàng</button>
 <h2>Lịch sử · ${g.history.length} lịch</h2>${g.history.map(v=>appointment(v,false)).join('')}`)
 const change=(op,extra={})=>request({op,phone,revision:g.revision,...extra})
 const unsaved=()=>$('#memo textarea').value!==(note?.note||'')
 $('#saveLevel').onclick=()=>{
  if(unsaved())return $('#notice').textContent='Vui lòng lưu ghi chú trước.'
  change('tier',{tier:$('#level').value})
 }
 const pending=()=>unsaved()||$('#level').value!==(g.tier_override||'auto')
 if($('#give'))$('#give').onclick=()=>{
  if(pending())return $('#notice').textContent='Hãy lưu hạng hoặc ghi chú trước.'
  giftEditor(g,change)
 }
 for(const btn of inside.querySelectorAll('[data-revoke]'))btn.onclick=()=>{
  if(pending())return $('#notice').textContent='Hãy lưu hạng hoặc ghi chú trước.'
  if(confirm('Thu hồi voucher '+btn.dataset.revoke+'?'))change('revoke_gift',{code:btn.dataset.revoke})
 }
 $('#deleteCustomer').onclick=()=>changeCustomer(g)
 $('#memo').onsubmit=e=>{
  e.preventDefault()
  if($('#level').value!==(g.tier_override||'auto'))return $('#notice').textContent='Đưa hạng về giá trị ban đầu trước khi lưu ghi chú.'
  request({op:'note',phone,note:$('#memo textarea').value,revision:note?.revision})
 }
}

// Shared stroke icons for the compact mobile navigation.
if(location.hash==='#cashier')tab=5
if(location.hash==='#services')tab=3
if(location.hash==='#staff')tab=2
if(location.hash==='#members')tab=4
const icons=[
 'M4 5H20V21H4Z M4 10H20 M8 3V7 M16 3V7 M8 14H12 M8 17H15',
 'M7 8a5 5 0 1 0 10 0a5 5 0 1 0 -10 0 M3 21Q4 14 12 14T21 21',
 'M3 7H21V21H3Z M8 7V3H16V7 M3 12H21 M12 11V14',
 'M3 3H10V10H3Z M14 3H21V10H14Z M3 14H10V21H3Z M14 14H21V21H14Z',
 'M3 9L8 3H16L21 9L12 21Z M3 9H21 M12 3L9 9L12 21L15 9Z',
 'M3 5H21V19H3Z M3 10H21 M7 15H10'
]
tabs.forEach((b,i)=>{
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[i]}"/></svg>`
 b.style.setProperty('--icon','url("data:image/svg+xml,'+encodeURIComponent(svg)+'")')
})

let queue='all',alerts=null,polling=false
const activity=v=>db.activity?.[v.id]||{}
const stamp=value=>new Date(value).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'})
const upcoming=v=>!v.cancelled&&['pending','confirmed'].includes(v.stage)&&Date.parse(v.day+'T'+clock(v.start_at)+':00+07:00')>Date.now()
const pageTitle=document.title
function visitTools(v){
 const a=activity(v)
 const action=(task,label)=>`<button data-task="${task}" data-id="${v.id}">${label}</button>`
 if(a.archived)return `<p>Đã xóa · ${stamp(a.archived)}</p>${action('restore','Khôi phục')}`
 return `<div class="visitActions">
 ${upcoming(v)?action('zalo',a.reminded?'Xem nhắc Zalo':'Nhắc qua Zalo'):''}
 ${a.seen===false?action('seen','Đã xem'):''}
 ${db.access!=='cashier'&&v.stage!=='active'?action('archive','Xóa hẹn'):''}</div>`
}
async function runVisitTask(id,op){
 const v=db.visits.find(v=>v.id===id)
 const {revision}=activity(v)
 if(op==='zalo'){
  // Refresh before preparing a message in case the customer changed the appointment.
  const previous=db
  await request()
  if(!db||db===previous)return
  const latest=db.visits.find(row=>row.id===id)
  if(!latest||!upcoming(latest)||activity(latest).revision!==revision){
   $('#msg').textContent='Lịch đã thay đổi. Hãy kiểm tra lại trước khi nhắc.'
   return
  }
  return composeZalo(latest)
 }
 const detail=v.customer+' · '+clock(v.start_at)+' · '+shortDate(v.day)
 if(op==='archive'&&!confirm('Xóa hẹn '+detail+'?\n'+(v.stage==='done'?'Giữ nguyên lịch sử, doanh thu và điểm.':v.cancelled?'Chuyển vào thùng rác.':'Hủy hẹn, trả lại giờ trống và voucher nếu có. Khôi phục sẽ không đặt lại chỗ.')))return
 if(op==='restore'&&!confirm('Khôi phục '+detail+'? '+(v.cancelled?'Lịch vẫn ở trạng thái đã hủy.':'')))return
 request({op,id,revision})
}
function composeZalo(v){
 const a=activity(v)
 const services=v.services.map(i=>db.catalog[i].label).join(', ')
 const message=`Dạ chào ${v.customer}, TeeHee xin nhắc lịch hẹn ${services} lúc ${clock(v.start_at)} ngày ${shortDate(v.day)} ạ. Nếu cần đổi giờ, bạn cứ nhắn lại cho TeeHee nhé!`
 openSheet('Nhắc hẹn qua Zalo',`<b>${esc(v.customer)} · ${v.phone}</b>
 <p>${a.reminded?'Đã đánh dấu nhắc lúc '+stamp(a.reminded):'Kiểm tra đúng người nhận trước khi gửi.'}</p>
 <label>Nội dung có thể chỉnh sửa<textarea rows="6" id="draft"></textarea></label>
 <div class="visitActions"><button id="copyZalo">Sao chép tin</button>
 <a class="zalo" href="https://zalo.me/${v.phone}" target="_blank" rel="noopener noreferrer">Mở Zalo ↗</a></div>
 <p id="copyStatus" role="status"></p>
 <small>Dán tin vào cuộc trò chuyện và tự bấm Gửi. Nếu liên kết không mở được, tìm số ${v.phone} trong Zalo.</small>
 <p><button class="primary" id="markZalo">${a.reminded?'Bỏ đánh dấu đã nhắc':'Tôi đã gửi · Đánh dấu đã nhắc'}</button></p>`)
 const draft=$('#draft'),status=$('#copyStatus')
 draft.value=message
 $('#copyZalo').onclick=async()=>{
  try{await navigator.clipboard.writeText(draft.value);status.textContent='Đã sao chép. Mở Zalo để dán tin.'}
  catch{draft.focus();draft.select();status.textContent='Hãy chọn Sao chép trên thiết bị.'}
 }
 $('#markZalo').onclick=()=>request({op:a.reminded?'unmark':'reminded',id:v.id,revision:a.revision})
}
function selectQueue(name){
 moduleName=''
 queue=name;tab=0;window.scrollTo(0,0);draw();request()
}
$('#queuesBar').onclick=e=>{if(e.target.dataset.queue)selectQueue(e.target.dataset.queue)}
$('#inbox').onclick=()=>selectQueue('new')
const notifyButton=$('#notify')
notifyButton.hidden=!('Notification' in window)||Notification.permission!=='default'
notifyButton.onclick=async()=>{
 try{
  const permission=await Notification.requestPermission()
  notifyButton.hidden=permission!=='default'
  $('#msg').textContent=permission==='granted'?'Đã cho phép thông báo trình duyệt.':'Vẫn nhận thông báo trong quản trị.'
 }catch{$('#msg').textContent='Thiết bị chỉ hỗ trợ thông báo trong quản trị.'}
}
function displayAlerts(ids){
 const fresh=alerts&&ids.some(id=>!alerts.has(id))
 alerts=new Set(ids)
 $('#offline').textContent=''
 $('#inbox').hidden=!ids.length
 $('#inbox').textContent=ids.length+' lịch mới hoặc thay đổi chưa xem · Xem ngay →'
 document.title=(ids.length?'('+ids.length+') ':'')+pageTitle
 if(fresh&&'Notification' in window&&Notification.permission==='granted'){
  try{
   if(navigator.serviceWorker?.controller){
    navigator.serviceWorker.ready.then(r=>r.showNotification('TeeHee · Lịch mới',{body:'Chạm để mở quản trị',tag:'teehee-bookings'})).catch(()=>{})
    return
   }
   const n=new Notification('TeeHee · Có lịch mới hoặc đổi giờ',{body:'Mở quản trị để xem lịch hẹn.',tag:'teehee-bookings'})
   n.onclick=()=>{window.focus();n.close();if(db&&!sheet.open&&!main.inert)selectQueue('new')}
  }catch{$('#offline').textContent='Thông báo chỉ hiển thị trong quản trị.'}
 }
}
async function pollAlerts(){
 if(!db||!key||main.inert||polling)return
 const current=seq
 polling=true
 try{
  const r=await fetch(api+'admin',{method:'POST',headers:{apikey:publishable,'Content-Type':'application/json'},body:JSON.stringify({k:key,p:{op:'sync'}}),signal:AbortSignal.timeout(12000)})
  const data=await r.json()
  if(current!==seq)return
  if(data?.code==='42501'){logout();return}
  if(!r.ok||!Array.isArray(data.alerts))throw Error()
  displayAlerts(data.alerts)
  syncPending=db.version!==data.version
  if(syncPending){
   if(sheet.open){$('#notice').textContent='Dữ liệu vừa thay đổi trên máy khác. Đóng để cập nhật.'}
   else if(tab!==2)await request({op:'read'},true)
   else $('#offline').textContent='Có thay đổi mới. Làm mới sau khi lưu ca.'
  }
 }catch{if(current===seq)$('#offline').textContent='Chưa kiểm tra được lịch mới. Đang thử lại…'}
 finally{polling=false}
}
setInterval(pollAlerts,20000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollAlerts()})

function giftEditor(g,change){
 openSheet('Tặng voucher',`<form id="gift">
 <div class="preview"><div><small>${esc(g.name)} · ${g.phone}</small><b id="example"></b></div></div>
 <label>Mã riêng · Để trống để tạo tự động<input name="code" maxlength="27" placeholder="TV-SINHNHAT01" autocapitalize="characters" autocomplete="off"></label>
 <div class="pair"><label>Kiểu giảm<select name="kind"><option value="fixed">Tiền (₫)</option><option value="percent">Phần trăm</option></select></label>
 <label>Mức giảm<input name="value" type="number" inputmode="numeric" required></label></div>
 <label>Đơn tối thiểu sau combo (₫)<input name="minimum" required type="number" min="0" max="30000000" step="1000" inputmode="numeric" value="100000"></label>
 <label>Ngày hẹn cuối được áp dụng<input type="date" name="expires" min="${today()}" required value="${new Date(Date.now()+30*86400000+25200000).toISOString().slice(0,10)}"></label>
 <small>Dùng một lần, đúng số điện thoại. Mức giảm tính sau combo, làm tròn đến 1.000 ₫ và tối đa bằng giá trị đơn. Không trừ điểm.</small>
 <button class="primary">Tạo voucher</button><button type="button" id="backProfile">Trở về hồ sơ</button></form>`)
 const form=$('#gift'),f=form.elements
 const values=()=>({kind:f.kind.value,value:Number(f.value.value)/(f.kind.value==='fixed'?1000:1),minimum:Number(f.minimum.value)/1000,expires:f.expires.value})
 form.oninput=()=>{$('#example').textContent=offerText(values())}
 f.kind.onchange=()=>{
  const pct=f.kind.value==='percent'
  Object.assign(f.value,{min:pct?1:1000,max:pct?100:10000000,step:pct?1:1000,value:pct?10:50000})
  form.oninput()
 }
 f.kind.onchange()
 $('#backProfile').onclick=()=>{if(!dirty||confirm('Bỏ nội dung chưa lưu?'))profile(g.phone)}
 form.onsubmit=e=>{
  e.preventDefault()
  let code=f.code.value.trim().toUpperCase()
  if(code&&!code.startsWith('TV-'))code='TV-'+code
  if(code&&!/^TV-[A-Z0-9_-]{4,24}$/.test(code))return $('#notice').textContent='Sau TV- cần 4–24 chữ cái không dấu, số, dấu - hoặc _.'
  change('gift',{code,...values()})
 }
}
