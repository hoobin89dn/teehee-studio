const money=n=>(n*1000).toLocaleString('vi-VN')+' đ';
const coupon=$('#coupon'),confirmSlot=$('#confirm'),tip=$('#suggestion');
let detailId=0,attachment=null;
const bag=createBag(items,()=>renderBag());
const packages=[
 ['Nghỉ trưa',[care[3],care[4]]],
 ['Dịu êm',[care[2],care[1]]],
 ['Trọn ngày xinh',[nails[0],care[0],care[1]]]
];
function bundles(){
 $('#sets').innerHTML=packages.map(([title,list],index)=>{
  const q=quoteRows(list);
  if(q.total>Number($('#budget').value))return '';
  return `<button type="button" class="bundle" data-set="${index}">
    <span>${title} <small>−${q.combo}%</small></span>
    <span>${list.map(i=>i.name).join(' + ')}</span>
    <span>${q.time} phút · <s>${money(q.subtotal)}</s> <strong>${money(q.total)}</strong> ↗</span>
   </button>`;
 }).join('');
}
$('#budget').onchange=bundles;
bundles();
$('#careFilter').onclick=e=>{
 const kind=e.target.dataset.kind;if(!kind)return;
 for(const el of $('#careFilter').children)el.setAttribute('aria-pressed',el.dataset.kind===kind);
 cards($('#treatments'),care.filter(i=>kind==='all'||i.tag===kind));
};
const clip=$('.ritual video'),watch=$('#watch');
watch.onclick=()=>{
 if(!clip.src)clip.src='retreat.mp4';
 if(clip.paused)clip.play().catch(()=>watch.textContent='Thử phát lại');
 else clip.pause();
};
clip.onplaying=()=>watch.textContent='Ⅱ Tạm dừng';
clip.onpause=()=>watch.textContent='▷ Xem liệu trình';
new IntersectionObserver(([e])=>{if(!e.isIntersecting)clip.pause()}).observe(clip);

const categories={spa:'Spa',hair:'Gội đầu',nail:'Nail'};
function renderOptions(){
service.innerHTML='<option value="">Chọn dịch vụ…</option>'+Object.entries(categories).map(([k,label])=>
 `<optgroup label="${label}">${items.filter(i=>groupOf(i)===k).map(i=>`<option value="${i.id}">${i.name} · ${i.price}</option>`).join('')}</optgroup>`).join('');
}
renderOptions();
function panel(title,desc,view){
 $('#title').textContent=title;$('#desc').textContent=desc;
 const detail=view==='detail';
 $('#photo').hidden=$('#choose').hidden=!detail;
 $('#steps').hidden=!detail||!items[detailId].steps;
 $('#tryNow').hidden=!detail||detailId>=nails.length;
 form.hidden=view!=='bag';
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
function detail(id){
 detailId=id;
 const i=items[id];
 $('#photo').src=i.src;$('#photo').alt=i.name;
 $('#steps').innerHTML=(i.steps||[]).map(step=>`<li>${step}</li>`).join('');
 const existing=bag.quote().rows.find(row=>row.group===groupOf(i));
 $('#choose').textContent=existing?(existing.id===id?'Xem trong giỏ':'Thay '+existing.name):'Thêm vào giỏ ↗';
 panel(i.name,meta(i)+'\n'+i.desc,'detail');
}
let currentOffer,offerTimer,offerVersion=0
function bookingQuote(){return bag.quote(coupon.value,currentOffer,date.value)}
function totals(){
 const version=++offerVersion
 clearTimeout(offerTimer)
 const promo=coupon.value.trim().toUpperCase()
 if(currentOffer?.code!==promo)currentOffer=null
 const checking=/^TV-[A-Z0-9_-]{4,24}$/.test(promo)&&!currentOffer
 if(checking)offerTimer=setTimeout(async()=>{
  try{
   const offer=await rpc('offer',{promo})
   if(version!==offerVersion)return
   if(!offer){$('#feedback').textContent='Không tìm thấy voucher hoặc mã đã bị thu hồi.';return}
   currentOffer=offer;totals()
  }catch{if(version===offerVersion)$('#feedback').textContent='Chưa xác minh được mã. Kiểm tra lại mã hoặc kết nối.'}
 },300)
 const q=bookingQuote();
 $('#feedback').textContent=checking?'Đang kiểm tra voucher…':
  q.gift?(q.expired?'Ngày hẹn sau hạn dùng voucher.':q.valid?'Tạm giảm '+money(q.bonus)+' · Kiểm tra số điện thoại khi đặt.':'Không đủ điều kiện. '+offerText(q.gift)):
  q.reward?(q.valid?'Tạm tính giảm 50.000 ₫. Mã và số điện thoại sẽ được kiểm tra khi đặt.':'Voucher cần đơn từ 100.000 ₫ sau giảm combo.'):
  !q.valid?'Kiểm tra mã ưu đãi hoặc xóa mã để tiếp tục.':
  q.combo?(coupon.value.trim()?'Đã chọn mức giảm combo cao hơn mã 5%.':'Đã áp dụng ưu đãi combo.') :
  q.rate?'Đã áp dụng mã TEEHEE.':'Ưu đãi không cộng dồn.';
 coupon.setAttribute('aria-invalid',!q.valid);
 $('#total').innerHTML=`<div>Tạm tính <span>${money(q.subtotal)}</span></div>
 ${q.rate?`<div>${q.combo?'Combo':'TEEHEE'} −${q.rate}% <span>−${money(q.discount-q.bonus)}</span></div>`:''}
 ${q.bonus?'<div>TeeHee Club <span>−'+money(q.bonus)+'</span></div>':''}
 <div>Tổng · ${q.time} phút <strong>${money(q.total)}</strong></div><small>Hoàn tất buổi này · +${Math.floor(q.total/10)} điểm</small>`;
 updateBar();
}
function renderBag(){
 const q=bag.quote();
 const count=q.rows.length;
 for(const badge of document.querySelectorAll('.qty')){
  badge.hidden=!count;badge.textContent=count;
 }
 if(!q.rows.some(i=>i.id===attachment?.id))attachment=null;
 $('#cartRows').innerHTML=q.rows.map(i=>`<div class="cartRow">
  <img alt="" src="${i.id===attachment?.id?attachment.image:i.src}">
  <div>${i.name}<small>${meta(i)}</small>
  ${i.id===attachment?.id?'<button type="button" id="detach">Gỡ ảnh thử</button>':''}</div>
  <button type="button" data-remove="${i.id}" aria-label="Bỏ ${i.name}">×</button></div>`).join('')||'';
 if(!count)$('#cartRows').insertAdjacentHTML('beforeend','<button type="button" id="browse">Khám phá combo ↗</button>');
 renderPicks();
 $("#privacy").hidden=!attachment;
 const next=suggest(q.rows,items);
 tip.hidden=!next;
 if(next){
  const offer=quoteRows([...q.rows,next]);
  tip.textContent='＋ '+next.name+' · Combo giảm '+offer.combo+'%, tổng mới '+money(offer.total);
  tip.onclick=()=>bag.add(next.id);
 }
 service.value='';totals();
}
function book(){
 initSchedule();
 renderBag();
 panel('Đặt lịch','','bag');
 goStep(0);
}
function addLook(id){
 const preview=document.createElement('canvas');preview.width=preview.height=400;
 draw(true);preview.getContext('2d').drawImage(canvas,0,0,400,400);draw();
 attachment={id,image:preview.toDataURL('image/jpeg',.83)};
 bag.add(id);book();
}
$('#close').onclick=()=>modal.close();
$('#choose').onclick=()=>{bag.add(detailId);book()};
service.onchange=()=>{if(service.value!=='')bag.add(Number(service.value))};
date.onchange=()=>{hour.value='';slots()};coupon.oninput=totals;
$('#continue').onclick=()=>modal.close();
document.addEventListener('click',e=>{
 if(!hamb.contains(e.target))menu(false);
 const btn=e.target.closest('button');
 if(!btn)return;
 const data=btn.dataset;
 if('id' in data)detail(Number(data.id));
 else if('book' in data)book();
 else if('remove' in data)bag.remove(Number(data.remove));
 else if(btn.id==='detach'){attachment=null;renderBag()}
 else if(btn.id==='browse'){modal.close();$('#combos').scrollIntoView()}
 else if('set' in data){
  const list=packages[data.set][1];
  if(bag.quote().rows.some(i=>!list.some(row=>row.id===i.id))&&
     !window.confirm('Thay các dịch vụ đang chọn bằng combo này?'))return;
  bag.replace(list.map(i=>i.id));book();
 }
});
