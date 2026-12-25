// Transfer details stay on the cashier's device. No QR rendering service.
const accountKey='teehee-merchant-v1'
function merchant(){
 try{
  const m=JSON.parse(localStorage.getItem(accountKey))
  return m&&banks[m.bin]&&/^\d{6}$/.test(m.bin)&&/^\d{4,19}$/.test(m.account)?m:null
 }catch{return null}
}
const receiptNo=id=>'TH'+id.replaceAll('-','').slice(0,12).toUpperCase()
const localDay=t=>new Date(Date.parse(t)+25200000).toISOString().slice(0,10)
const paymentName=method=>method==='cash'?'Tiền mặt':'Chuyển khoản'
function registerView(dates){
 const receipts=(db.receipts||[]).filter(r=>dates.includes(localDay(r.paid_at)))
 const advances=(db.ops||[]).filter(o=>dates.includes(o.day)&&['deposit','refund'].includes(o.kind)).reduce((s,o)=>s+(o.kind==='refund'?-o.amount:o.amount),0)
 const total=method=>money(receipts.filter(r=>!method||r.method===method).reduce((a,r)=>a+r.total-(db.details?.[r.visit]?.paid||0),method==='cash'?0:advances))
 $('#stats').innerHTML=[['Đã thu',total()],['Tiền mặt',total('cash')],['Chuyển khoản',total('transfer')]].map(([s,v])=>`<div>${s}<strong>${v}</strong></div>`).join('')
 const waiting=db.visits.filter(v=>v.stage==='active'&&!v.cancelled)
 const m=merchant()
 $('#list').innerHTML=`<div class="counter"><button data-pos="walk" class="primary">＋ Bán tại quầy</button><button data-pos="bank" ${db.access==='owner'?'':'disabled'}>VietQR · ${m?esc(banks[m.bin])+' •'+m.account.slice(-4):'Cài đặt'}</button></div>
 <div class="row"><h2>Chờ thu</h2><small>Tất cả ngày · ${waiting.length} lịch</small></div>
 ${waiting.map(v=>`<button class="saleRow" data-pos="pay-${v.id}"><span>${esc(v.customer)}<small>${shortDate(v.day)} · ${clock(v.start_at)}</small></span><b>${money(v.total)} →</b></button>`).join('')||'<p>Chưa có lịch đang phục vụ.</p>'}
 <div class="row"><h2>Sổ thu</h2><small>${receipts.length} phiếu · Theo ngày thu tiền</small></div>
 ${receipts.map(r=>`<button class="saleRow" data-pos="${r.id}"><span>${esc(r.customer)}<small>${stamp(r.paid_at)} · ${paymentName(r.method)}</small></span><b>${money(r.total)} ›</b></button>`).join('')||'<article>Chưa có phiếu thu trong kỳ này.</article>'}`
}
function posAction(action){
 if(action==='walk')return checkout()
 if(action==='bank')return db.access==='owner'&&setupBank()
 if(action.startsWith('pay-'))return checkout(db.visits.find(v=>v.id===action.slice(4)))
 showReceipt(db.receipts.find(r=>r.id===action))
}
function setupBank(){
 const m=merchant()
 openSheet('Tài khoản nhận tiền',`<form id="bankForm">
 <label>Ngân hàng<select name="bin" required><option value="">Chọn ngân hàng</option>${Object.entries(banks).sort((a,b)=>a[1].localeCompare(b[1])).map(([bin,label])=>`<option value="${bin}" ${bin===m?.bin?'selected':''}>${esc(label)} · ${bin}</option>`).join('')}</select></label>
 <label>Số tài khoản<input name="account" inputmode="numeric" pattern="[0-9]{4,19}" maxlength="19" required value="${m?.account||''}"></label>
 <label>Tên người nhận để đối chiếu<input name="recipient" required maxlength="70" value="${esc(m?.recipient||'')}"></label>
 <small>Lưu riêng trên trình duyệt này. Khi quét lần đầu, đối chiếu ngân hàng, số tài khoản, tên và số tiền trong ứng dụng ngân hàng trước khi chuyển.</small>
 <button class="primary">Lưu thông tin VietQR</button>${m?'<button type="button" id="removeBank">Xóa thông tin trên máy</button>':''}</form>`)
 $('#bankForm').onsubmit=e=>{
  e.preventDefault()
  const info=Object.fromEntries(new FormData(e.target))
  if(!info.recipient.trim())return
  try{localStorage.setItem(accountKey,JSON.stringify(info));closeSheet();draw()}
  catch{$('#notice').textContent='Không thể lưu trên trình duyệt này.'}
 }
 if(m)$('#removeBank').onclick=()=>{if(confirm('Xóa cấu hình VietQR trên thiết bị này?')){localStorage.removeItem(accountKey);closeSheet();draw()}}
}
const saleLines=lines=>lines.map(l=>`<div class="billLine"><span>${esc(l.label)}<small class="billUnits"> ${l.qty??1} × ${money(l.rate??l.price)}</small></span><b>${money(l.price)}</b></div>`).join('')
function checkout(v){
 const held=v&&db.rewards.some(r=>r.visit===v.id)
 const receipt=crypto.randomUUID()
 openSheet(v?'Thanh toán lịch hẹn':'Bán tại quầy',`<form id="sale">
 ${v?`<div class="preview"><div><b>${esc(v.customer)} · ${v.phone}</b><small>${v.services.map(id=>esc(db.catalog[id].label)).join(' + ')}</small><strong>${money(v.total)}</strong><small>Giá đã chốt khi đặt lịch</small></div></div>`:`
 <button type="button" id="scanStart">Quét bill viết tay <span>Chụp / Chọn ảnh ›</span></button>
 <label>Số điện thoại · Tùy chọn<input name="phone" type="tel" maxlength="22" placeholder="Để trống nếu khách lẻ"></label>
 <label>Tên khách<input name="customer" maxlength="80" minlength="2" placeholder="Khách lẻ"></label>`}
 <label>Thêm dịch vụ<select id="salePick"><option value="">Chọn từ menu…</option>${db.catalog.map(c=>`<option value="${c.id}">${esc(c.label)} · ${money(c.price)}</option>`).join('')}</select></label>
 <div id="extraLines"></div>
 <button type="button" id="extra">＋ Thêm khoản phát sinh</button>
 <label>Giảm thêm (₫)<input type="number" name="discount" value="0" min="0" step="1000" required inputmode="numeric"></label>
 ${held?'<small>Lịch đã áp dụng voucher thành viên.</small>':'<label>Mã voucher<input name="voucher" maxlength="30" placeholder="TH-… hoặc TV-…"></label>'}
 <label>Hình thức thu<select name="method"><option value="cash">Tiền mặt</option><option value="transfer">Chuyển khoản</option></select></label>
 <small id="estimate"></small><button class="primary" id="quoteSale">Kiểm tra tổng tiền →</button></form><div id="payment"></div>`)
 const form=$('#sale'),fields=form.elements,lines=$('#extraLines')
 const items=()=>[...lines.children].map(saleValues)
 function estimate(){
  const sum=(v?.total||0)+items().reduce((a,i)=>a+i.price,0)-fields.discount.value/1000
  $('#estimate').textContent='Trước voucher bổ sung · '+money(sum)
 }
 function add(c){
  if(lines.children.length>=30)return
  const row=saleItem(c,estimate)
  lines.append(row);dirty=true;estimate()
 }
 if(!v)enableBillScan(form,lines,add)
 $('#salePick').onchange=e=>{if(e.target.value)add(db.catalog[+e.target.value]);e.target.value=''}
 $('#extra').onclick=()=>add()
 if(!v)fields.phone.onchange=()=>{
  const phone=normalizePhone(fields.phone.value)
  const customer=db.customers.find(c=>c.phone===phone&&!c.archived)
  fields.customer.value=customer?.label||''
 }
 form.oninput=estimate;estimate()
 form.onsubmit=e=>{
  e.preventDefault()
  const p=Object.fromEntries(new FormData(form))
  if(!v&&!lines.children.length)return $('#notice').textContent='Thêm ít nhất một dịch vụ hoặc khoản thu.'
  $('#notice').textContent=''
  request({...p,phone:normalizePhone(p.phone||''),op:'quote',receipt,visit:v?.id,revision:v&&activity(v).revision,discount:+p.discount/1000,lines:items()})
 }
}
function billTools(draft){
 return ` <div class="billTools">
 <button type="button" id="${draft?'printDraft':'printBill'}">${draft?'In bill tạm':'In bill'}</button>
 <a id="saveBill" aria-disabled="true">Đang tạo PDF…</a>
 <button type="button" id="shareBill" hidden>Chia sẻ PDF</button>
 <a id="viewBill" hidden target="_blank" rel="noopener">Mở PDF</a>
 </div>
 <small id="billStatus" role="status"></small>
`
}
function showQuote(q,p){
 $('#sale').hidden=true
 const deposit=q.deposit||0,due=q.total-deposit
 const m=merchant(),transfer=p.method==='transfer'&&due>0
 const ref=receiptNo(p.receipt)
 const customer=db.visits?.find(v=>v.id===p.visit)?.customer||p.customer?.trim()||'Khách lẻ'
 $('#payment').innerHTML=`<div class="slip draftSlip">
 <h2>TeeHee Studio</h2>
 <div class="draftLabel">TẠM TÍNH · Chưa xác nhận thu</div>
 <small>${ref} · ${stamp(Date.now())}</small>
 <p>${esc(customer)} · ${paymentName(p.method)}</p>
 ${saleLines(q.lines)}
 ${q.discount?'<div class="billLine"><span>Giảm giá và voucher</span><b>−'+money(q.discount)+'</b></div>':''}
 ${deposit?'<p>Đã nhận cọc · '+money(deposit)+'</p>':''}
 <div class="billLine"><strong>Cần thu</strong><strong>${money(due)}</strong></div>
 ${transfer&&m?`<div class="qrPanel"><div id="payQR"></div><b>${esc(banks[m.bin])} · ${esc(m.account)}</b><br><span>${esc(m.recipient)}</span><br><small>${ref}</small></div>`:''}
 </div>
 ${transfer&&!m?'<p>Chưa cấu hình VietQR. Có thể nhận chuyển khoản thủ công hoặc cài đặt trong tab Thu ngân.</p>':''}
 <p>${transfer?'Kiểm tra tiền đã vào tài khoản. VietQR không tự xác nhận giao dịch.':'Hình thức · '+paymentName(p.method)}</p>
 ${billTools(true)}
 <div class="counter"><button id="backSale">← Chỉnh sửa</button><button class="primary" id="settleSale">Xác nhận đã thu</button></div>`
 let qr
 if(transfer&&m){
  qr=qrcode(0,'M')
  qr.addData(vietQR(m.bin,m.account,due*1000,ref),'Byte');qr.make()
  $('#payQR').innerHTML=qr.createSvgTag({cellSize:5,margin:20,scalable:true})
 }
 setupReceipt(ref,{draft:true,qr})
 sheet.scrollTop=0
 $('#backSale').onclick=()=>{$('#payment').replaceChildren();$('#sale').hidden=false;$('#notice').textContent=''}
 $('#settleSale').onclick=()=>{
  if(confirm('Xác nhận đã nhận '+money(due)+' · '+paymentName(p.method)+'? Chỉ chủ tiệm có thể chỉnh sửa phiếu đã thu.'))request({...p,op:'settle',expected:q.total,deposit})
 }
}
function saleValues(row){
 const qty=+row.querySelector('.lineQty').value
 const rate=+row.querySelector('.lineRate').value/1000
 return {label:row.firstElementChild.value.trim(),qty,rate,price:qty*rate}
}
function saleItem(c,estimate){
 const row=document.createElement('div')
 row.className='saleItem'
 const qty=c?.qty??1,rate=c?.rate??(c?.price!=null?c.price/qty:null)
 row.innerHTML=`<input aria-label="Nội dung" placeholder="Tên khoản thu" required maxlength="80" value="${esc(c?.label||'')}">
 <label class="rateField">Đơn giá (₫)<input class="lineRate" placeholder="Giá ₫" required type="number" inputmode="numeric" min="1000" step="1000" max="10000000"></label>
 <label class="qtyField">Số lượng<input class="lineQty" required type="number" inputmode="numeric" min="1" step="1" max="10000"></label>
 <div class="lineAmount">Thành tiền <output></output></div>
 <button type="button" aria-label="Bỏ dòng">×</button>`
 row.querySelector('.lineRate').value=rate==null?'':rate*1000
 row.querySelector('.lineQty').value=qty
 row.oninput=()=>{
  const {price}=saleValues(row)
  row.querySelector('output').textContent=price>0?money(price):'—'
  row.querySelector('.lineRate').setCustomValidity(price>10000?'Mỗi khoản tối đa 10.000.000 ₫.':'')
 }
 row.oninput()
 row.lastChild.onclick=()=>{row.remove();estimate()}
 return row
}
function showReceipt(r){
 openSheet('Phiếu thu',`<div class="slip"><h2>TeeHee Studio</h2>
 <small>${receiptNo(r.id)} · ${stamp(r.paid_at)}</small>
 <p>${esc(r.customer)} · ${paymentName(r.method)}</p>${saleLines(r.lines)}
 <div class="billLine"><span>Giảm tại quầy</span><b>−${money(r.discount)}</b></div>
 <div class="billLine"><strong>Đã thu</strong><strong>${money(r.total)}</strong></div>
 ${db.details?.[r.visit]?.paid?'<p>Đã bao gồm cọc chuyển khoản '+money(db.details[r.visit].paid)+'</p>':''}
 <small>${r.phone?'Tích lũy '+Math.floor(r.total/10)+' điểm · ':''}Cảm ơn bạn đã ghé TeeHee!</small></div>
 ${billTools(false)}
 ${db.access==='owner'?'<div class="counter billAdmin"><button id="editBill">Sửa phiếu</button><button class="voidBill" id="deleteBill">Xóa phiếu</button></div>':''}`)
 if(db.access==='owner'){
  $('#editBill').onclick=()=>correctReceipt(r,false)
  $('#deleteBill').onclick=()=>correctReceipt(r,true)
 }
 setupReceipt(receiptNo(r.id))
}

async function squarePhoto(file){
 if(file.size>24*1024*1024)throw Error('Ảnh quá lớn. Chọn ảnh dưới 24 MB.')
 const image=await createImageBitmap(file)
 const edge=Math.min(image.width,image.height)
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=Math.min(edge,1080)
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.drawImage(image,(image.width-edge)/2,(image.height-edge)/2,edge,edge,0,0,canvas.width,canvas.height)
 image.close()
 for(const quality of [.85,.74,.6,.45]){
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality))
  if(blob&&blob.size<=512000)return blob
 }
 throw Error('Không thể nén ảnh. Vui lòng chọn ảnh khác.')
}
function bindPhotoEditor(form,c){
 const f=form.elements,file=$('#uploadPhoto'),status=$('#photoStatus'),img=form.querySelector('img'),save=form.querySelector('.primary')
 let photo,version=0
 const original=f.photo.onchange
 f.photo.onchange=()=>{
  version++;photo=null;file.value='';save.disabled=false
  f.photo.required=!c||c.id>=52
  status.textContent='Đang dùng đường dẫn ảnh.';original()
 }
 file.onchange=async()=>{
  if(!file.files[0])return
  const current=++version
  save.disabled=true;status.textContent='Đang nén ảnh…'
  try{
   const result=await squarePhoto(file.files[0])
   if(current!==version||!form.isConnected)return
   photo=result
   f.photo.value='';f.photo.required=false
   img.hidden=false;img.src=URL.createObjectURL(photo)
   img.onload=()=>{if(img.src.startsWith('blob:'))URL.revokeObjectURL(img.src)}
   status.textContent='Ảnh vuông · '+Math.ceil(result.size/1024)+' KB · Kiểm tra ảnh trước khi lưu.'
  }catch(e){status.textContent=e.name==='Error'?e.message:'Không đọc được ảnh. Thử JPG hoặc PNG.';file.value=''}
  finally{if(version===current)save.disabled=false}
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(save.disabled)return
  const data=Object.fromEntries(new FormData(form))
  if(photo){
   const sessionKey=key
   form.inert=true;save.disabled=true;status.textContent='Đang tải ảnh lên…'
   try{
    const resp=await fetch(new URL('/functions/v1/service-photo',api),{method:'POST',headers:{'x-studio-key':sessionKey,'Content-Type':'image/jpeg'},body:photo,signal:AbortSignal.timeout(30000)})
    if(!resp.ok)throw Error()
    const {url}=await resp.json()
    if(!form.isConnected||key!==sessionKey)return
    data.photo=f.photo.value=url;photo=null;status.textContent='Đã tải ảnh lên.'
   }catch{status.textContent='Tải ảnh thất bại. Vui lòng thử lại.';return}
   finally{form.inert=false;save.disabled=false}
  }
  request({op:'service',...data,kind:f.kind.value,price:Number(f.price.value)/1000,id:c?.id,revision:c?.revision})
 }
}

function correctReceipt(r,remove){
 if(db.access!=='owner')return
 const deposit=db.details?.[r.visit]?.paid||0
 const fixed=r.voucher?r.lines:r.walk_in?[]:r.lines.slice(0,1)
 const warning=r.walk_in?'Phiếu sẽ được gỡ khỏi sổ thu và doanh thu.':'Lịch hẹn sẽ trở lại Chờ thu. Tiền cọc được giữ nguyên.'
 openSheet(remove?'Xóa phiếu thu?':'Sửa phiếu thu',`<form id="correctBill">
 <div class="billSummary"><small>${receiptNo(r.id)} · ${stamp(r.paid_at)}</small>
 <b>${esc(r.customer)} · ${money(r.total)}</b>${deposit?'<small>Đã cọc '+money(deposit)+'</small>':''}</div>
 ${remove?`<div>${warning} Thao tác này không chuyển tiền hoàn cho khách.
 ${r.voucher?'Voucher tại quầy sẽ được gỡ khỏi phiếu.':''}</div>`:`
 <label>Tên trên phiếu<input name="customer" required minlength="2" maxlength="80" value="${esc(r.customer)}"></label>
 <label>Hình thức thu<select name="method"><option value="cash">Tiền mặt</option><option value="transfer">Chuyển khoản</option></select></label>
 ${fixed.length?'<div><small>'+(r.voucher?'Giữ nguyên các khoản đã áp dụng voucher':'Giá đã chốt khi đặt lịch')+'</small>'+saleLines(fixed)+'</div>':''}
 <div id="billRows"></div>
 ${r.voucher?'':'<button id="addFee" type="button">＋ Thêm khoản thu</button>'}
 <label>Tổng giảm tại quầy (₫)<input type="number" name="discount" required inputmode="numeric" min="0" step="1000" value="${r.discount*1000}" ${r.voucher?'readonly':''}></label>
 <output id="billTotal" class="billSummary"></output>`}
 <label>Lý do ${remove?'xóa':'sửa'} phiếu<input name="reason" required minlength="2" maxlength="200" placeholder="Ví dụ, nhập nhầm khi thu tiền"></label>
 <div class="counter"><button type="button" id="backBill">Quay lại</button><button class="${remove?'voidBill':'primary'}" id="applyBill">${remove?'Xác nhận xóa':'Lưu thay đổi'}</button></div>
 </form>`)
 const form=$('#correctBill'),fields=form.elements,rows=$('#billRows')
 $('#backBill').onclick=()=>showReceipt(r)
 function values(){
  const lines=fixed.concat([...rows.children].map(saleValues))
  return {customer:fields.customer.value.trim(),method:fields.method.value,discount:+fields.discount.value/1000,lines}
 }
 function refresh(){
  const {lines,discount}=values()
  const total=lines.reduce((sum,item)=>sum+item.price,0)-discount
  const error=!lines.length?'Cần ít nhất một khoản thu.':total<deposit?(deposit?'Tổng phải từ '+money(deposit)+' (tiền cọc).':'Giảm giá vượt quá tiền thu.'):''
  $('#applyBill').disabled=!!error
  $('#billTotal').textContent=error||'Tổng mới · '+money(total)+(total===r.total?'':(total>r.total?'  (+':'  (−')+money(Math.abs(total-r.total))+')')
 }
 if(!remove){
  fields.method.value=r.method
  for(const line of r.lines.slice(fixed.length))rows.append(saleItem(line,refresh))
  if(!r.voucher)$('#addFee').onclick=()=>{
   if(rows.children.length>=30)return
   rows.append(saleItem(null,refresh));rows.lastChild.firstChild.focus();refresh()
  }
  form.oninput=refresh
  refresh()
 }
 form.onsubmit=e=>{
  e.preventDefault()
  request({op:remove?'receipt_delete':'receipt_edit',receipt:r.id,revision:r.revision,reason:fields.reason.value.trim(),...remove?{}:values()})
 }
}
