// Load the local PDF renderer only when a receipt opens.
let billResources
function loadBillResources(){
 if(!billResources)billResources=Promise.all([
  window.jspdf||new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src='vendor/jspdf.js?v=4.2.1'
   script.onload=resolve
   script.onerror=reject
   document.head.append(script)
  }),
  fetch('vendor/DejaVuSans.ttf',{signal:AbortSignal.timeout(15000)}).then(async response=>{
   if(!response.ok)throw Error('font')
   const bytes=new Uint8Array(await response.arrayBuffer())
   let binary=''
   for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384))
   return btoa(binary)
  })
 ]).catch(error=>{billResources=null;throw error})
 return billResources
}

function receiptPDF(slip,number,font,{draft,qr}){
 const doc=new window.jspdf.jsPDF({unit:'mm',format:'a6',compress:true,putOnlyUsedFonts:true})
 doc.addFileToVFS('DejaVuSans.ttf',font)
 doc.addFont('DejaVuSans.ttf','DejaVu','normal')
 doc.setFont('DejaVu')
 doc.setProperties({title:'TeeHee '+(draft?'Tạm tính ':'')+number})
 const wine='#79243c',ink='#35262c'
 let y=13
 const center=text=>doc.text(text,52.5,y,{align:'center'})
 function nextPage(){
  doc.addPage()
  y=11
  doc.setTextColor(wine).setFontSize(9)
  center((draft?'TẠM TÍNH · Chưa xác nhận thu · ':'TeeHee Studio · ')+number)
  y+=10
 }
 for(const node of slip.children){
  if(node.classList.contains('qrPanel')&&qr){
   const info=[...node.querySelectorAll('b,span,small')].flatMap(el=>doc.setFontSize(8).splitTextToSize(el.textContent,89))
   if(y+40+info.length*4>144)nextPage()
   // Draw the very same VietQR matrix shown at checkout, with a white quiet zone.
   const count=qr.getModuleCount(),unit=34/count
   doc.setFillColor(0)
   for(let i=0;i<count;i++){
    for(let j=0;j<count;j++){
     if(!qr.isDark(i,j))continue
     const start=j
     while(j+1<count&&qr.isDark(i,j+1))j++
     doc.rect(35.5+start*unit,y+unit*i,(j-start+1)*unit+.02,unit+.02,'F')
    }
   }
   y+=40
   doc.setFontSize(8).setTextColor(ink)
   for(const line of info){center(line);y+=4}
   continue
  }
  const row=node.classList.contains('billLine'),total=!!node.querySelector('strong')
  const heading=node.tagName==='H2',banner=node.classList.contains('draftLabel')
  const size=heading?17:banner?11:total?12:row?9:8
  doc.setFontSize(size)
  const price=row?node.lastElementChild.textContent:''
  const label=(row?node.firstElementChild:node).textContent.normalize('NFC')
  const lines=doc.splitTextToSize(label,89-(row?doc.getTextWidth(price)+5:0))
  const gap=draft?2:4
  const height=lines.length*5+gap
  if(y+height>143)nextPage()
  doc.setFontSize(size).setTextColor(heading||total||banner?wine:ink)
  if(row){
   doc.setDrawColor('#e0cbd0').line(8,y-5,97,y-5)
   doc.text(price,97,y,{align:'right'})
  }
  for(const line of lines){
   if(y>140){nextPage();doc.setFontSize(size).setTextColor(ink)}
   if(row)doc.text(line,8,y)
   else center(line)
   y+=5
  }
  y+=gap
 }
 return doc.output('blob')
}

function setupReceipt(number,{draft=false,qr}={}){
 const slip=$('#inside .slip'),status=$('#billStatus'),save=$('#saveBill'),view=$('#viewBill'),share=$('#shareBill')
 const paper=slip.cloneNode(true)
 paper.id='paperBill'
 paper.querySelector('#payQR')?.removeAttribute('id')
 paper.setAttribute('aria-hidden','true')
 document.body.append(paper)
 document.body.classList.add('printingBill')
 let url
 const cleanup=new MutationObserver(()=>{
  if(slip.isConnected)return
  cleanup.disconnect()
  paper.remove()
  if(!document.getElementById('paperBill'))document.body.classList.remove('printingBill')
  if(url)URL.revokeObjectURL(url)
 })
 cleanup.observe(inside,{childList:true,subtree:true})
 $(draft?'#printDraft':'#printBill').onclick=()=>{
  status.textContent='Nếu hộp thoại in không hiện, chọn Mở PDF rồi chọn In trong trình đọc PDF.'
  try{window.print()}catch{status.textContent='Trình duyệt không hỗ trợ in trực tiếp. Hãy tải PDF để in.'}
 }
 async function prepare(){
  save.onclick=null
  save.textContent='Đang tạo PDF…'
  try{
   const [,font]=await loadBillResources()
   if(!save.isConnected)return
   const blob=receiptPDF(slip,number,font,{draft,qr})
   url=URL.createObjectURL(blob)
   save.href=view.href=url
   save.download=(draft?'TeeHee-Tam-tinh-':'TeeHee-')+number+'.pdf'
   save.textContent=draft?'Tải PDF tạm':'Tải PDF'
   save.removeAttribute('aria-disabled')
   view.hidden=false
   save.onclick=()=>{status.textContent='Kiểm tra mục Tệp đã tải xuống. Nếu chưa thấy, chọn Mở PDF để lưu hoặc in.'}
   view.onclick=()=>{status.textContent='Nếu PDF không mở, hãy mở trang quản trị bằng Chrome hoặc Safari.'}
   if(navigator.canShare&&navigator.share){
    const files=[new File([blob],save.download,{type:'application/pdf'})]
    if(!navigator.canShare({files}))return
    share.hidden=false
    share.onclick=async()=>{
     try{await navigator.share({files})}
     catch(e){if(e.name!=='AbortError')status.textContent='Không thể chia sẻ trực tiếp. Hãy chọn Tải PDF.'}
    }
   }
  }catch{
   if(url)return
   status.textContent='Chưa tạo được PDF. Kiểm tra kết nối rồi thử lại hoặc chọn In bill.'
   save.textContent='Thử lại PDF'
   save.href='#'
   save.removeAttribute('aria-disabled')
   save.onclick=e=>{e.preventDefault();save.removeAttribute('href');prepare()}
  }
 }
 prepare()
}
