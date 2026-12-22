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
function logout(){
 if(session&&key)fetch(api+'logout',{method:'POST',headers:{apikey:publishable,'Content-Type':'application/json'},body:JSON.stringify({k:key}),keepalive:true}).catch(()=>{})
 session=false;login.reset()
 seq++;clearTimeout(timer);key='';db=null;main.hidden=true;login.hidden=false;$('#exit').hidden=true
 for(const id of ['list','stats','worker','msg'])$('#'+id).replaceChildren()
 find.value='';main.inert=login.inert=false
}
async function request(p={op:'read'}){
 const current=++seq
 main.inert=login.inert=true;$('#msg').textContent='Đang đồng bộ…'
 try{
  const r=await fetch(api+'admin',{method:'POST',headers:{apikey:publishable,'Content-Type':'application/json'},body:JSON.stringify({k:key,p}),signal:AbortSignal.timeout(15000)})
  const value=await r.json()
  if(seq!==current)return
  if(!r.ok){
   if(value.code==='42501'){logout();$('#msg').textContent='Khóa không đúng.';return}
   throw Error(value.message)
  }
  db=value;login.hidden=true;main.hidden=$('#exit').hidden=false
  if(!session){clearTimeout(timer);timer=setTimeout(logout,15*60000)}
  const w=worker.value
  worker.innerHTML='<option value="">Tất cả nhân viên</option>'+db.staff.map(s=>`<option value="${s.id}">${esc(s.label)}</option>`).join('')
  worker.value=w
  draw();$('#msg').textContent=p.op==='read'?'':'Đã lưu'
 }catch(e){
  if(seq===current)$('#msg').textContent=({points_changed:'Số dư đã thay đổi. Hãy làm mới.',shift:'Ca không hợp lệ hoặc vướng lịch đã đặt.',stale:'Lịch đã thay đổi. Hãy làm mới.',photo:'Kiểm tra tên và URL ảnh HTTPS.'})[e.message]||'Không thể đồng bộ. Hãy làm mới để kiểm tra.'
 }finally{if(seq===current)main.inert=login.inert=false}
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
 if(username.disabled){key=password.trim();return request()}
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
  key=result.token;session=true
  timer=setTimeout(()=>{logout();$('#msg').textContent='Phiên đã hết hạn. Vui lòng đăng nhập lại.'},15*60000)
  await request()
  if(session&&!login.hidden){const message=$('#msg').textContent;logout();$('#msg').textContent=message}
 }catch{if(seq===current)$('#msg').textContent='Không thể kết nối. Vui lòng thử lại.'}
 finally{if(seq===current)login.inert=false}
}
$('#exit').onclick=logout
$('#sync').onclick=()=>request()
window.addEventListener('pagehide',logout)
const tabs=[...$('#tabs').children]
tabs.forEach((b,i)=>b.onclick=()=>{tab=i;draw()})
day.onchange=mode.onchange=worker.onchange=find.oninput=draw
function appointment(v,actions){
 let pos=v.start_at
 const lines=v.services.map((id,i)=>{
  const t=clock(pos);pos+=v.parts[i]
  return t+' · '+esc(db.catalog[id].label)+' / '+esc(db.staff[v.workers[i]-1].label)
 })
 const next={pending:['confirmed','Xác nhận'],confirmed:['active','Bắt đầu'],active:['done','Hoàn tất']}[v.stage]
 const button=(stage,title)=>`<button data-id="${v.id}" data-stage="${stage}">${title}</button>`
 return `<article><small>${v.day} · ${v.cancelled?states.cancel:states[v.stage]}</small><div class="row"><strong>${esc(v.customer)}</strong><a href="tel:${v.phone}">${v.phone}</a></div>${lines.join('<br>')}<p>${money(v.total)} · #${v.id.slice(0,8)}</p>
 ${actions&&next&&!v.cancelled?`<nav>${v.stage==='pending'||v.day<=today()?button(...next):''}${v.stage!=='active'?button('cancel','Hủy lịch'):''}</nav>`:''}</article>`
}
function editor(c){
 return `<form data-op="${c?'price':'add'}"><b>${c?esc(c.label):'Thêm mẫu nail'}</b>
 ${c?`<input hidden name="id" value="${c.id}">`:'<input required name="label" placeholder="Tên mẫu" maxlength="45"><input required type="url" name="photo" maxlength="258" placeholder="https://… ảnh mẫu"><select name="tag"><option value="art">Nail art</option><option value="basic">Gel</option><option value="shine">Hiệu ứng</option></select>'}
 <label>Giá (nghìn ₫)<input required type="number" min="1" max="10000" name="price" value="${c?.price||180}"></label>
 <label>Phút<input required type="number" min="5" max="360" step="5" name="minutes" value="${c?.minutes||45}"></label><button>Lưu</button></form>`
}
function draw(){
 if(!db)return
 tabs.forEach((b,i)=>b.setAttribute('aria-pressed',tab===i))
 worker.hidden=tab!==0;find.hidden=tab!==1&&tab!==4
 const dates=rangeDays(day.value||today(),mode.value)
 const rows=db.visits.filter(v=>dates.includes(v.day)&&(!worker.value||tab!==0||v.workers.includes(+worker.value)))
 const valid=rows.filter(v=>!v.cancelled), done=valid.filter(v=>v.stage==='done')
 $('#stats').innerHTML=`<div>Lịch chưa hủy<strong>${valid.length}</strong></div><div>Khách<strong>${new Set(valid.map(v=>v.phone)).size}</strong></div><div>Doanh thu hoàn tất<strong>${money(done.reduce((a,v)=>a+v.total,0))}</strong></div>`
 let html=''
 if(tab===0)html=rows.map(v=>appointment(v,true)).join('')
 if(tab===1){
  html='<p>Lịch sử tất cả các ngày</p>'
  const groups=new Map()
  for(const v of db.visits){if(!groups.has(v.phone))groups.set(v.phone,[]);groups.get(v.phone).unshift(v)}
  for(const [phone,history] of groups)if(history.some(v=>(v.customer+phone).toLowerCase().includes(find.value.toLowerCase())))
   html+=`<article><details><summary>${esc(history[0].customer)} · ${phone} · ${history.length} lịch</summary>${history.map(v=>appointment(v,false)).join('')}</details></article>`
 }
 if(tab===2)html=db.staff.map(s=>`<form data-op="staff"><b>${s.kind} #${s.id} · ${done.filter(v=>v.workers.includes(s.id)).length} lịch hoàn tất</b><input name="id" hidden value="${s.id}"><label>Tên<input required name="label" maxlength="35" value="${esc(s.label)}"></label>${['lo','hi'].map((k,i)=>`<label>${i?'Kết thúc':'Bắt đầu'}<input type="time" min="09:00" max="20:00" step="300" required name="${k}" value="${clock(s[k])}"></label>`).join('')}<button>Lưu ca hàng ngày</button></form>`).join('')
 if(tab===3)html=editor()+db.catalog.map(editor).join('')
 if(tab===4)html=clubAdmin()
 $('#list').innerHTML=html||'<article>Chưa có lịch trong khoảng này.</article>'
}
main.onsubmit=e=>{
 e.preventDefault()
 const p={op:e.target.dataset.op,...Object.fromEntries(new FormData(e.target))}
 if(p.op==='staff')for(const k of ['lo','hi']){const [h,m]=p[k].split(':');p[k]=60*h+Number(m)}
 request(p)
}
$('#list').onclick=e=>{
 const {phone,balance,copy}=e.target.dataset
 if(copy){
  navigator.clipboard.writeText(copy).then(()=>$('#msg').textContent='Đã sao chép').catch(()=>prompt('Sao chép mã',copy))
  return
 }
 if(phone){
  if(confirm('Đổi 100 điểm của '+phone+' lấy voucher 50.000 ₫?'))request({op:'reward',phone,balance:Number(balance)})
  return
 }
 const {id,stage}=e.target.dataset
 if(!stage)return
 const v=db.visits.find(v=>v.id===id)
 if(confirm(e.target.textContent+' · '+v.customer+' · '+clock(v.start_at)+'?'))request({op:'stage',id,stage,prior:v.stage,day:v.day,start:v.start_at})
}
function clubAdmin(){
 const members=db.members.filter(m=>(m.customer+m.phone).toLowerCase().includes(find.value.trim().toLowerCase()))
 const copy=code=>`<button class="club-code" data-copy="${code}">${code} · Sao chép</button>`
 return `<h2>TeeHee Club · ${members.length}</h2>
 <p>Toàn bộ lịch đã hoàn tất · 1 điểm mỗi 10.000 ₫ mỗi buổi. Đổi 100 điểm lấy 50.000 ₫ cho đơn từ 100.000 ₫ sau giảm combo. Chỉ giao mã thẻ sau khi xác minh khách tại quầy.</p>`+
 (members.map(m=>{
  const rewards=db.rewards.filter(r=>r.phone===m.phone)
  return `<article><div class="row"><strong>${esc(m.customer)}</strong>${m.phone}</div>
  ${membership(m)}<p>Tổng chi tiêu · ${money(m.spent)}</p>
  <details><summary>Mã thẻ riêng</summary>${copy(m.card)}</details>
  <p>${m.balance>=100?`<button class="primary" data-phone="${m.phone}" data-balance="${m.balance}">Đổi 100 điểm lấy voucher</button>`:'Cần thêm '+(100-m.balance)+' điểm để đổi quà'}</p>
  ${rewards.map(r=>{
   const visit=r.visit&&db.visits.find(v=>v.id===r.visit)
   return `<p>${new Date(r.issued).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})} · 50.000 ₫<br>${visit?(visit.stage==='done'?'Đã dùng':'Đang giữ')+' · #'+visit.id.slice(0,8):copy(r.code)}</p>`
  }).join('')}</article>`
 }).join('')||'<article>Chưa có thành viên phù hợp. Thẻ được tạo khi hoàn tất lịch đầu tiên.</article>')
}
