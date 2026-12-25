// Detect the printed blue grid before extracting handwritten cells. All processing stays on device.
function billGrid({data,width:w,height:h}){
 const blue=new Float32Array(w*h),tone=new Float32Array(w*h)
 for(let i=0;i<blue.length;i++){
  const [r,g,b]=[data[4*i],data[4*i+1],data[4*i+2]]
  blue[i]=Math.min(1,Math.max(0,(b-r-13)/40))
  tone[i]=g
 }
 function project(vertical){
  const n=vertical?w:h,m=vertical?h:w
  const scores=new Float32Array(n),angles=new Float32Array(n)
  for(let a=-.26;a<=.261;a+=.003){
   const bins=new Float32Array(n)
   for(let j=0;j<m;j+=2){
    const offset=Math.round(a*(j-m/2))
    for(let i=Math.max(offset,0);i<Math.min(n,n+offset);i++)
     bins[i-offset]+=vertical?blue[j*w+i]:blue[i*w+j]
   }
   for(let i=1;i<n-1;i++){
    const score=(bins[i]+bins[i-1]+bins[i+1])/m
    if(score>scores[i]){scores[i]=score;angles[i]=a}
   }
  }
  const peaks=[]
  for(let i=1;i<n-1;i++)if(scores[i]>.07&&scores[i]>scores[i-1]&&scores[i]>=scores[i+1])peaks.push({i,a:angles[i],s:scores[i]})
  return peaks.sort((a,b)=>b.s-a.s).filter((p,i,list)=>!list.slice(0,i).some(q=>Math.abs(p.i-q.i)<n*.016)).slice(0,28)
 }
 const xs=project(true),ys=project(false)
 // Column boundaries on a 15-line retail invoice.
 const layout=[0,.06,.432,.528,.616,.76,1]
 let best=0,cols,top,bottom
 for(const l of xs)for(const r of xs){
  const width=r.i-l.i
  if(width<w*.38||Math.abs(l.a-r.a)>.12)continue
  const points=layout.map(t=>xs.find(x=>Math.abs(x.i-l.i-width*t)<width*.022&&Math.abs(x.a-l.a)<.09))
  if(points.some(x=>!x))continue
  const score=points.reduce((s,x)=>s+x.s,0)
  if(score>best){best=score;cols=points}
 }
 if(!cols)throw Error('grid')
 const width=cols[6].i-cols[0].i
 best=0
 for(const a of ys)for(const b of ys){
  const step=(b.i-a.i)/16
  if(step<width*.045||step>width*.069||Math.abs(b.a-a.a)>.11)continue
  let score=3*a.s+2*b.s
  for(let j=2;j<16;j++){
   const peak=ys.find(y=>Math.abs(y.i-a.i-step*j)<step*.36&&Math.abs(y.a-a.a)<.1)
   if(peak)score+=peak.s
  }
  if(score>best){best=score;top=a;bottom=b}
 }
 if(!top)throw Error('grid')
 const step=(bottom.i-top.i)/16
 const edges=Array.from({length:16},(_,j)=>{
  const t=(j+1)/16,i=top.i+(bottom.i-top.i)*t
  return (j&&ys.find(y=>Math.abs(y.i-i)<step*.36&&Math.abs(y.a-top.a)<.1))||{i,a:top.a+(bottom.a-top.a)*t}
 })
 function cell(row,col){
  const l=cols[col],r=cols[col+1],u=edges[row],d=edges[row+1]
  const cw=Math.round((r.i-l.i)/step*30),pixels=[]
  for(let y=0;y<30;y++){
   const f=(y+1.5)/32
   const base=u.i*(1-f)+d.i*f,slope=u.a*(1-f)+d.a*f
   for(let x=0;x<cw;x++){
    const t=(x+2)/(cw+3)
    const dx=l.a*(1-t)+r.a*t
    const xx=(l.i*(1-t)+r.i*t+dx*(base-h/2-slope*w/2))/(1-dx*slope)
    const yy=base+(xx-w/2)*slope
    const i=Math.round(yy)*w+Math.round(xx)
    pixels.push([x,y,tone[i],blue[i]])
   }
  }
  const bg=pixels.map(p=>p[2]).sort((a,b)=>a-b)[Math.floor(pixels.length*.7)]
  const ink=pixels.filter(([x,y,g,b])=>bg-g>Math.max(19,bg*.115)+b*24 && y>3&&y<28&&x>2&&x<cw-4)
  if(!ink.length)return null
  const xx=ink.map(p=>p[0]).sort((a,b)=>a-b)
  const lo=xx[Math.floor(xx.length*.03)],hi=xx[Math.floor(xx.length*.97)]
  return {stats:[ink.length,lo,hi,cw],ink:ink.map(p=>p.slice(0,2))}
 }
 return Array.from({length:15},(_,row)=>[1,3,4,5].map(col=>cell(row,col)))
}

// Coarse ink density descriptors, independent of the position of the handwriting.
function billFeature(cell){
 if(!cell||cell.ink.length<48)return null
 const {ink,stats:[,left,right]}=cell
 const ys=ink.map(p=>p[1]).sort((a,b)=>a-b)
 const upper=ys[Math.floor(ys.length*.04)],lower=ys[Math.floor(ys.length*.96)]
 const width=right-left+1,height=lower-upper+1
 if(height<7||width<4)return null
 const bins=Array(16*6).fill(0)
 for(const [x,y] of ink){
  const u=(x-left+.5)*16/width-.5,v=(y-upper+.5)*6/height-.5
  for(let i=Math.floor(u);i<=Math.ceil(u);i++)for(let j=Math.floor(v);j<=Math.ceil(v);j++)
   if(i>=0&&i<16&&j>=0&&j<6)bins[j*16+i]+=(1-Math.abs(u-i))*(1-Math.abs(v-j))
 }
 const norm=Math.hypot(...bins)
 if(!norm)return null
 return [width,btoa(String.fromCharCode(...bins.map(x=>Math.round(255*x/norm))))]
}
function nearestBill(feature,patterns){
 if(!feature)return {}
 const [width,raw]=feature,vector=atob(raw)
 let score=0,value
 for(const [label,w,encoded] of patterns){
  const sample=atob(encoded)
  let dot=0
  for(let i=0;i<vector.length;i++)dot+=vector.charCodeAt(i)*sample.charCodeAt(i)
  const similarity=dot/65025-.22*Math.abs(Math.log(width/w))
  if(similarity>score){score=similarity;value=label}
 }
 return {value,score}
}

function readBill(grid,patterns){
 const rows=[],totals=[],notes=[]
 for(const [i,cells] of grid.entries()){
  const [name,count,unit,amount]=cells.map(billFeature)
  const match=(f,key,min)=>{const hit=nearestBill(f,patterns[key]);return hit.score>=min?hit.value:null}
  const total=match(amount,'totals',.93)
  if(i===14||!name||cells[0].ink.length<100||(total&&cells[0].ink.length<160)){
   if(total)totals.push(total)
   else if(amount&&cells[3].ink.length>180)notes.push(i+1)
   continue
  }
  if(!amount&&!count){notes.push(i+1);continue}
  const label=match(name,'names',.78)
  const qty=match(count,'counts',.83),rate=match(unit,'units',.84)
  const price=match(amount,'amounts',.91)
  rows.push({index:i+1,features:{names:name,amounts:amount},label:label||'',price:price??(qty&&rate?qty*rate:null),qty,rate,
   uncertain:!label||!price||!!(qty&&rate&&qty*rate!==price)||!!(unit&&!rate)||!!(count&&!qty)})
 }
 return {rows,total:totals.at(-1),notes}
}

// Only learn confirmed service corrections on devices where the cashier opts in.
const billMemoryKey='teehee.bill.patterns.v1'
function billMemory(){
 try{
  const data=JSON.parse(localStorage.getItem(billMemoryKey))
  if(Array.isArray(data?.names)&&Array.isArray(data?.amounts))return data
 }catch{}
 return {names:[],amounts:[]}
}
function rememberBill(list,rows,items){
 const memory=billMemory()
 for(const [i,box] of [...list.children].entries()){
  const source=rows.find(row=>row.index===Number(box.dataset.line))
  if(!source)continue
  for(const [field,key] of [['names','label'],['amounts','price']]){
   const feature=source.features[field]
   if(!feature||items[i][key]===source[key])continue
   memory[field].unshift([items[i][key],...feature])
   memory[field].splice(80)
  }
 }
 localStorage.setItem(billMemoryKey,JSON.stringify(memory))
}

if(typeof document==='undefined'){
 self.onmessage=({data})=>{
  try{self.postMessage(readBill(billGrid(data.pixels),data.patterns))}
  catch{self.postMessage(null)}
 }
}
function scanOffscreen(pixels,patterns){
 if(!window.Worker)return readBill(billGrid(pixels),patterns)
 return new Promise((resolve,reject)=>{
  const worker=new Worker('scan.js?v=61')
  const stop=()=>{worker.terminate();clearTimeout(timer)}
  const timer=setTimeout(()=>{stop();reject(Error('timeout'))},20000)
  worker.onerror=()=>{stop();reject(Error('worker'))}
  worker.onmessage=e=>{stop();e.data?resolve(e.data):reject(Error('grid'))}
  worker.postMessage({pixels,patterns},[pixels.data.buffer])
 })
}

// Android can discard the browser tab while the system gallery is open.
// Keep just the unsubmitted walk-in fields for the current tab and login.
const scanDraftKey='teehee.gallery.draft'
function clearScanDraft(){
 try{sessionStorage.removeItem(scanDraftKey)}catch{}
}
function saveScanDraft(form,lines,fromGallery=false){
 if(!session||!db)return
 try{
  const saved=JSON.parse(sessionStorage.getItem(sessionKey))
  if(saved?.token!==key)return
  const fields=Object.fromEntries(new FormData(form))
  const rows=[...lines.children].map(row=>[row.firstElementChild.value,row.querySelector('.lineRate').value,row.querySelector('.lineQty').value])
  sessionStorage.setItem(scanDraftKey,JSON.stringify({until:saved.until,actor:db.actor,fields,rows,fromGallery}))
  return true
 }catch{}
}
function restoreScanDraft(){
 if(!db||!session||sheet.open)return
 let draft
 try{
  draft=JSON.parse(sessionStorage.getItem(scanDraftKey))
  clearScanDraft()
  const saved=JSON.parse(sessionStorage.getItem(sessionKey))
  if(!draft||draft.until!==saved?.until||draft.until<=Date.now()||draft.actor!==db.actor||
   !['owner','cashier','manager'].includes(db.access)||!Array.isArray(draft.rows)||draft.rows.length>30)return
 }catch{return}
 tab=5;moduleName='';draw();checkout()
 const fields=$('#sale').elements
 for(const name of ['customer','phone','discount','voucher','method'])fields[name].value=draft.fields[name]??''
 for(const [label,rate,qty=1] of draft.rows){
  $('#extra').click()
  const row=$('#extraLines').lastElementChild
  row.children[0].value=label
  row.querySelector('.lineRate').value=rate
  row.querySelector('.lineQty').value=qty
  row.oninput()
 }
 $('#sale').dispatchEvent(new Event('input',{bubbles:true}))
 if(draft.imported){
  $('#notice').textContent='Đã thêm '+draft.imported+' khoản từ ảnh. Kiểm tra trước khi thu.'
  $('#extraLines').scrollIntoView({block:'center'})
  return
 }
 $('#scanStart').click()
 if(draft.fromGallery)return
 $('#scanMessage').textContent='Đã khôi phục phiếu sau khi Chrome tải lại. Vui lòng chọn lại ảnh hoặc dùng Dán ảnh.'
}

function enableBillScan(form,lines,add){
 const panel=document.createElement('div')
 panel.id='billScanner'
 panel.hidden=true
 form.after(panel)
 panel.innerHTML=`<div class="scanBar"><button type="button" id="scanBack">← Quay lại</button><b>Quét bill viết tay</b></div>
 <small>Thử nghiệm · Hóa đơn xanh 15 dòng. Chụp thẳng, đủ bốn góc bảng, chữ rõ. Ảnh chỉ được xử lý trên thiết bị này.</small>
 <div class="scanBar"><button type="button" class="primary" id="takeBill">Chụp ảnh</button><a id="pickBill" href="bill.html?v=61">Chọn ảnh</a></div>

 <div id="scanMessage" role="status" aria-live="polite"></div>
 <details id="billFallback">
 <summary>Chọn từ Tệp trên điện thoại</summary>
 <input type="file" id="billFiles" aria-label="Chọn tệp ảnh hóa đơn">
 <small>Chọn ảnh trong mục Gần đây, Tải xuống hoặc thư mục DCIM.</small>
 </details>
 <div id="billLive" hidden>
 <video muted playsinline autoplay id="billVideo" aria-label="Camera chụp hóa đơn"></video>
 <div class="scanBar"><button type="button" id="cancelBillCamera">Tắt camera</button><button class="primary" type="button" id="snapBill" disabled>Chụp bill</button></div>
 </div>
 <button type="button" id="pasteBill" hidden>Dán ảnh</button>
 <button type="button" id="forgetBill" hidden>Xóa mẫu đã học trên máy</button>
 <div id="scanResult"></div>`
 const msg=$('#scanMessage'),result=$('#scanResult')
 let seq=0
 function toggle(open){
  clearScanDraft()
  fallback.open=false
  seq++;stopCamera();form.hidden=open;panel.hidden=!open
  result.replaceChildren();msg.textContent='';$('#notice').textContent='';sheet.scrollTop=0
 }
 const forget=$('#forgetBill')
 $('#scanStart').onclick=()=>{
  toggle(true)
  forget.hidden=!Object.values(billMemory()).some(x=>x.length)
 }
 forget.onclick=()=>{
  if(!confirm('Xóa mẫu chữ đã học trên thiết bị này?'))return
  localStorage.removeItem(billMemoryKey)
  forget.hidden=true
  toggle(true)
 }
 $('#scanBack').onclick=()=>toggle(false)
 const camera=$('#billLive'),video=$('#billVideo'),snap=$('#snapBill'),start=$('#takeBill')
 let stream,previewTimer,opening=false
 function stopCamera(){
  opening=false
  clearTimeout(previewTimer)
  stream?.getTracks().forEach(t=>t.stop())
  stream=null
  video.srcObject=null
  result.hidden=false
  camera.hidden=true
  snap.disabled=true
  start.disabled=false
 }
 function suspend(){
  if(!stream&&!opening)return
  seq++
  stopCamera()
  msg.textContent='Camera đã tắt. Bấm Chụp ảnh để mở lại.'
 }
 const cleanup=new AbortController()
 const visibility=()=>{if(document.hidden)suspend()}
 document.addEventListener('visibilitychange',visibility,{signal:cleanup.signal})
 window.addEventListener('pagehide',suspend,{signal:cleanup.signal})
 const observer=new MutationObserver(()=>{
  if(panel.isConnected)return
  seq++
  stopCamera()
  clearScanDraft()
  cleanup.abort()
  observer.disconnect()
 })
 observer.observe(inside,{childList:true})
 $('#cancelBillCamera').onclick=()=>{suspend();msg.textContent=''}
 start.onclick=async()=>{
  if(opening||stream)return
  fallback.open=false
  if(!navigator.mediaDevices?.getUserMedia){
   msg.textContent='Không mở được camera trong trình duyệt này. Hãy dùng Chrome hoặc chọn ảnh có sẵn.'
   return
  }
  const current=++seq
  opening=true
  start.disabled=true
  msg.textContent='Đang mở camera… Chọn Cho phép nếu Chrome hỏi quyền.'
  try{
   const live=await navigator.mediaDevices.getUserMedia({
    audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960},frameRate:{ideal:20}}
   })
   if(current!==seq||!panel.isConnected||document.hidden){
    live.getTracks().forEach(t=>t.stop())
    if(current===seq)stopCamera()
    return
   }
   stream=live
   live.getVideoTracks()[0].onended=()=>{if(stream===live)suspend()}
   video.srcObject=live
   result.hidden=true
   camera.hidden=false
   previewTimer=setTimeout(()=>{
    if(current!==seq)return
    suspend()
    msg.textContent='Camera không hiện hình. Thử mở lại hoặc chọn ảnh có sẵn.'
   },10000)
   await video.play()
   if(current!==seq)return
   clearTimeout(previewTimer)
   opening=false
   snap.disabled=false
   msg.textContent='Giữ máy dọc, lấy đủ bốn góc bảng xanh rồi bấm Chụp bill.'
   camera.scrollIntoView({block:'center'})
  }catch(e){
   if(current!==seq)return
   stopCamera()
   msg.textContent=e.name==='NotAllowedError'
    ?'Chrome chưa được phép dùng camera. Nhấn biểu tượng cạnh địa chỉ trang → Quyền → Máy ảnh → Cho phép, hoặc chọn ảnh có sẵn.'
    :'Không mở được camera. Đóng ứng dụng đang dùng máy ảnh rồi thử lại hoặc chọn ảnh có sẵn.'
  }
 }
 snap.onclick=()=>{
  if(!stream||!video.videoWidth||!video.videoHeight){
   msg.textContent='Chờ hình ảnh hiện rõ rồi chụp lại.'
   return
  }
  if(video.videoWidth>video.videoHeight){
   msg.textContent='Xoay điện thoại theo chiều dọc để chụp trọn bill.'
   return
  }
  scan(video,video.videoWidth,video.videoHeight)
 }
 const files=$('#billFiles'),fallback=$('#billFallback')
 $('#pickBill').onclick=e=>{
  suspend()
  seq++
  if(!saveScanDraft(form,lines,true)){
   e.preventDefault()
   fallback.open=true
   msg.textContent='Không lưu được phiếu tạm. Hãy chọn tệp trực tiếp bên dưới.'
  }
 }
 files.onclick=()=>{
  suspend()
  saveScanDraft(form,lines)
  msg.textContent='Đã yêu cầu mở Tệp. Nếu chưa mở, hãy sao chép ảnh rồi chọn Dán ảnh.'
 }
 files.oncancel=()=>{
  clearScanDraft()
  msg.textContent='Đã hủy chọn ảnh. Phiếu vẫn được giữ.'
 }
 files.onchange=()=>{
  const file=files.files[0]
  files.value=''
  if(!file)return files.oncancel()
  fallback.open=false
  if(file.type&&!/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(file.type)){
   clearScanDraft()
   fallback.open=true
   msg.textContent='Tệp này không phải ảnh bill được hỗ trợ. Hãy chọn ảnh JPG, PNG hoặc WebP.'
   return
  }
  openPhoto(file)
 }
 const paste=$('#pasteBill')
 paste.hidden=!navigator.clipboard?.read
 paste.onclick=async()=>{
  suspend()
  const current=++seq
  try{
   const entries=await navigator.clipboard.read()
   const entry=entries.find(item=>item.types.some(t=>t.startsWith('image/')))
   if(!entry)throw Error('empty')
   const blob=await entry.getType(entry.types.find(t=>t.startsWith('image/')))
   if(current===seq&&panel.isConnected)openPhoto(blob)
  }catch{
   if(current===seq)msg.textContent='Chưa dán được ảnh. Hãy sao chép ảnh bill và cho phép Chrome đọc bảng nhớ tạm.'
  }
 }
 async function openPhoto(file){
  const current=++seq
  fallback.open=false
  saveScanDraft(form,lines)
  result.replaceChildren()
  msg.textContent='Đang mở ảnh…'
  let source,url
  try{
   if(file.size>20*1024*1024)throw Error('large')
   if(window.createImageBitmap){
    source=await createImageBitmap(file,{resizeWidth:720,resizeQuality:'low',imageOrientation:'from-image'})
   }else{
    if(file.size>6*1024*1024)throw Error('large')
    source=new Image()
    url=URL.createObjectURL(file)
    source.src=url
    await source.decode()
   }
   if(current!==seq||!panel.isConnected)return
   const reading=scan(source,source.width,source.height,current)
   source.close?.()
   source=null
   await reading
  }catch(e){
   if(current===seq)msg.textContent=e.message==='large'?'Ảnh quá lớn. Hãy chọn ảnh nhỏ hơn hoặc ảnh chụp màn hình bill.':'Chưa mở được ảnh. Hãy thử ảnh JPG, PNG hoặc WebP.'
  }finally{
   source?.close?.()
   if(url)URL.revokeObjectURL(url)
   if(panel.isConnected&&current===seq)clearScanDraft()
  }
 }
 async function scan(source,width,height,current=++seq){
  result.replaceChildren()
  msg.textContent='Đang đọc các dòng trên bill…'
  try{
   const canvas=document.createElement('canvas')
   const w=720,h=Math.round(w*height/width)
   if(h<450||h>1700)throw Error('grid')
   canvas.width=w;canvas.height=h
   const ctx=canvas.getContext('2d')
   ctx.drawImage(source,0,0,w,h)
   stopCamera()
   canvas.setAttribute('aria-label','Ảnh hóa đơn để đối chiếu')
   canvas.onclick=()=>canvas.classList.toggle('expanded')
   result.append(canvas)
   const data=await recognizeBill(canvas)
   if(current!==seq||!panel.isConnected)return
   if(!data.rows.length)throw Error('grid')
   msg.textContent='Đối chiếu từng dòng trước khi thêm. Tên và thành tiền chỉ là gợi ý.'
   reviewBill(result,data,lines.children.length,verified=>{
    verified.forEach(add)
    toggle(false)
    lines.scrollIntoView({block:'center'})
   })
  }catch(e){
   if(current!==seq)return
   stopCamera()
   msg.textContent=e.message==='grid'?'Chưa nhận ra bảng hoặc chữ viết. Chụp gần hơn, đủ khung xanh hoặc quay lại nhập tay.':'Chưa đọc được ảnh. Thử ảnh JPG hoặc PNG và kiểm tra kết nối.'
  }
 }
}

async function recognizeBill(canvas){
 const {width:w,height:h}=canvas
 const ctx=canvas.getContext('2d')
 const response=await fetch('bill-patterns.json?v=56',{signal:AbortSignal.timeout(12000)})
 const patterns=await response.json()
 const local=billMemory()
 for(const key of ['names','amounts'])patterns[key]=local[key].concat(patterns[key])
 return scanOffscreen(ctx.getImageData(0,0,w,h),patterns)
}

function reviewBill(result,{rows,total,notes},existing,commit){
  const check=document.createElement('form')
  check.id='scanReview'
  result.append(check)
  check.innerHTML=`<small>${notes.length?'Kiểm tra thêm dòng '+notes.join(', ')+'. ':''}Tổng phụ và ghi chú không tự cộng vào phiếu.</small>
  <div id="scanRows"></div>
  <button type="button" id="missingRow">＋ Bổ sung dòng bị thiếu</button>
  <label>Tổng viết trên bill (₫)<input name="written" required type="number" min="0" step="1000" inputmode="numeric" placeholder="Nhập để đối chiếu" value="${total?total*1000:''}"></label>
  <output class="billSummary" id="scanSum"></output>
  <label class="scanAccept"><input name="verified" type="checkbox" required> Tôi đã kiểm tra các dòng và số tiền</label>
  <label class="scanAccept"><input name="learn" type="checkbox"> Nhớ mẫu tên dịch vụ và giá tôi sửa trên máy này</label>
  <button id="applyScan" class="primary">Thêm vào phiếu</button>`
  const list=$('#scanRows'),accepted=$('.scanAccept input'),written=check.elements.written
  const items=()=>[...list.children].map(box=>saleValues(box.querySelector('.saleItem')))
  function update(){
   accepted.checked=false
   const all=items(),sum=all.reduce((a,r)=>a+r.price,0)
   const diff=written.value?sum-written.value/1000:0
   const full=all.length+existing>30
   $('#scanSum').textContent=full?'Phiếu chỉ chứa tối đa 30 dòng.':all.length+' khoản · '+money(sum)+(diff?' · Lệch '+money(Math.abs(diff)):'')
   $('#scanSum').classList.toggle('warn',!!diff||full)
   $('#applyScan').disabled=full||!all.length||!!diff
  }
  function append({index,label,price,qty,rate,uncertain}){
   const box=document.createElement('div')
   if(index)box.dataset.line=index
   const hint=document.createElement('small')
   const units=qty||((rate&&price&&Number.isInteger(price/rate))?price/rate:1)
   const unitPrice=rate||(price&&Number.isInteger(price/units)?price/units:null)
   hint.textContent=(index?'Dòng '+index:'Bổ sung')+(price?' · Trên bill '+money(price):'')+(uncertain?' · Cần kiểm tra':'')
   if(uncertain)box.className='warn'
   const row=saleItem({label,qty:units,rate:unitPrice},update)
   row.lastChild.onclick=()=>{box.remove();update()}
   box.append(hint,row)
   list.append(box)
  }
  rows.forEach(append)
  $('#missingRow').onclick=()=>{if(list.children.length<30){append({});update()}}
  check.oninput=e=>{if(e.target.type!=='checkbox')update()}
  update()
  check.onsubmit=e=>{
   e.preventDefault()
   if(!accepted.checked||$('#applyScan').disabled)return
   const verified=items()
   if(verified.some(row=>!row.label))return $('#notice').textContent='Nhập tên cho từng khoản thu.'
   if(check.elements.learn.checked){
    try{rememberBill(list,rows,verified)}
    catch{$('#notice').textContent='Không lưu được mẫu trên máy. Bỏ chọn ghi nhớ rồi thử lại.';return}
   }
   commit(verified)
  }
}
