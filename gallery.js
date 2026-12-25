// This page never opens a picker from script. Android handles the two file inputs.
const $=s=>document.querySelector(s)
const money=n=>(n*1000).toLocaleString('vi-VN')+' ₫'
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const message=$('#scanMessage'),output=$('#scanResult'),notice=$('#notice')
let attempt=0
function pendingBill(){
 try{
  const draft=JSON.parse(sessionStorage.getItem(scanDraftKey))
  if(draft?.fromGallery&&!draft.imported&&draft.until>Date.now())return draft
 }catch{}
 return null
}
function applyRows(items){
 const draft=pendingBill()
 if(!draft){
  notice.textContent='Để thêm vào phiếu, hãy mở trang này từ Bán tại quầy trong phiên đăng nhập còn hạn.'
  return
 }
 draft.rows.push(...items.map(item=>[item.label,String(item.rate*1000),String(item.qty)]))
 draft.imported=items.length
 try{sessionStorage.setItem(scanDraftKey,JSON.stringify(draft))}
 catch{notice.textContent='Không thể lưu phiếu tạm. Hãy quay lại thu ngân.';return}
 location.replace('admin.html?v=61')
}
async function readPhoto(file){
 const id=++attempt
 output.replaceChildren()
 notice.textContent=''
 if(!file)return
 if(file.size>20*1024*1024){message.textContent='Ảnh lớn hơn 20 MB. Hãy chọn ảnh nhỏ hơn.';return}
 if(file.type&&!/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(file.type)){
  message.textContent='Vui lòng chọn ảnh JPG, PNG hoặc WebP.'
  return
 }
 message.textContent='Đang đọc ảnh…'
 let image,url
 try{
  if(window.createImageBitmap){
   image=await createImageBitmap(file,{resizeWidth:720,resizeQuality:'low',imageOrientation:'from-image'})
  }else{
   image=new Image()
   image.src=url=URL.createObjectURL(file)
   await image.decode()
  }
  if(attempt!==id)return
  const canvas=document.createElement('canvas')
  const height=Math.round(720*image.height/image.width)
  if(height<450||height>1700)throw Error('grid')
  canvas.width=720;canvas.height=height
  canvas.getContext('2d').drawImage(image,0,0,720,height)
  image.close?.()
  image=null
  canvas.onclick=()=>canvas.classList.toggle('expanded')
  output.append(canvas)
  const data=await recognizeBill(canvas)
  if(attempt!==id)return
  if(!data.rows.length)throw Error('grid')
  const draft=pendingBill()
  message.textContent=draft?'Kiểm tra từng dòng trước khi thêm vào phiếu.':'Đang thử đọc ảnh. Mở từ Bán tại quầy để đưa kết quả vào phiếu.'
  reviewBill(output,data,draft?.rows.length||0,applyRows)
  if(!draft)$('#applyScan').hidden=true
 }catch(e){
  if(id===attempt)message.textContent=e.message==='grid'?'Chưa đọc được bảng. Chọn ảnh dọc đủ bốn góc bill.':'Không đọc được ảnh. Kiểm tra kết nối hoặc chọn ảnh khác.'
 }finally{
  image?.close?.()
  if(url)URL.revokeObjectURL(url)
 }
}
for(const field of [$('#galleryImage'),$('#galleryFile')]){
 field.onchange=()=>{
  const file=field.files[0]
  field.value=''
  if(file)readPhoto(file)
 }
 field.oncancel=()=>{message.textContent='Đã hủy chọn ảnh. Có thể chọn lại hoặc quay về thu ngân.'}
}
document.addEventListener('paste',event=>{
 const image=Array.from(event.clipboardData.files).find(file=>file.type.startsWith('image/'))
 if(image)readPhoto(image)
})
const paste=$('#pasteBill')
paste.hidden=!navigator.clipboard?.read
paste.onclick=async()=>{
 try{
  const entries=await navigator.clipboard.read()
  const entry=entries.find(e=>e.types.some(t=>t.startsWith('image/')))
  if(!entry)throw Error('empty')
  readPhoto(await entry.getType(entry.types.find(t=>t.startsWith('image/'))))
 }catch{message.textContent='Hãy sao chép ảnh trước và cho phép Chrome đọc bảng nhớ tạm.'}
}
