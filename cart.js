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
service.innerHTML='<option value="">Chọn dịch vụ…</option>'+Object.entries(categories).map(([k,label])=>
 `<optgroup label="${label}">${items.filter(i=>groupOf(i)===k).map(i=>`<option value="${i.id}">${i.name} · ${i.price}</option>`).join('')}</optgroup>`).join('');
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
function slots(){
 const q=bag.quote(coupon.value),prior=hour.value;
 const times=availableSlots(date.value,q.time);
 hour.replaceChildren(...times.map(t=>new Option(t,t)));
 if(times.includes(prior))hour.value=prior;
 if(!times.length)hour.add(new Option('Chọn ngày khác',''));
 confirmSlot.disabled=!times.length||!q.valid;
}
function totals(){
 const q=bag.quote(coupon.value);
 $('#feedback').textContent=!q.valid?'Mã chưa đúng. Nhập TEEHEE hoặc xóa mã để tiếp tục.':
  q.combo?(coupon.value.trim()?'Đã chọn mức giảm combo cao hơn mã 5%.':'Đã áp dụng ưu đãi combo.') :
  q.rate?'Đã áp dụng mã TEEHEE.':'Ưu đãi không cộng dồn.';
 coupon.setAttribute('aria-invalid',!q.valid);
 $('#total').innerHTML=`<div>Tạm tính <span>${money(q.subtotal)}</span></div>
 ${q.discount?`<div>${q.combo?'Combo':'TEEHEE'} −${q.rate}% <span>−${money(q.discount)}</span></div>`:''}
 <div>Tổng · ${q.time} phút <strong>${money(q.total)}</strong></div>`;
 slots();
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
  <button type="button" data-remove="${i.id}" aria-label="Bỏ ${i.name}">×</button></div>`).join('')||'<p>Chọn dịch vụ lẻ hoặc một combo bên dưới.</p>';
 if(!count)$('#cartRows').insertAdjacentHTML('beforeend','<button type="button" id="browse">Khám phá combo ↗</button>');
 $('#checkout').hidden=!count;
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
 showLastVisit();
 const now=new Date();date.min=now.toLocaleDateString('sv-SE');
 if(!date.value||date.value<date.min){
  now.setDate(now.getDate()+1);date.value=now.toLocaleDateString('sv-SE');
 }
 renderBag();
 panel('Giỏ dịch vụ','','bag');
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
date.onchange=slots;coupon.oninput=totals;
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
form.onsubmit=e=>{
 e.preventDefault();
 const q=bag.quote(coupon.value);
 if(!q.valid||!q.rows.length||!availableSlots(date.value,q.time).includes(hour.value)){slots();return}
 const note=q.rows.map(i=>i.name).join(' + ')+'\n'+hour.value+' · '+date.value.split('-').reverse().join('/')+' · '+q.time+' phút\n'+money(q.total);
 try{
  localStorage.setItem('teehee-last-v23',JSON.stringify({note,image:attachment?.image||null}));
  coupon.value='';bag.clear();
  panel('Đã lưu lịch mẫu',note+'\nChỉ lưu trên thiết bị này, chưa gửi đến tiệm.');
 }catch{panel('Chưa lưu được lịch',note+'\nKiểm tra dung lượng và quyền lưu của trình duyệt.')}
};
renderBag();
function showLastVisit(){
 const box=$('#lastVisit'),image=$('#lastVisit img');
 box.hidden=true;box.open=false;
 try{
  const saved=JSON.parse(localStorage.getItem('teehee-last-v23'));
  if(!saved?.note)return;
  $('#lastVisit p').textContent=saved.note;
  image.hidden=!saved.image?.startsWith('data:image/jpeg;base64,');
  if(!image.hidden)image.src=saved.image;
  box.hidden=false;
 }catch{}
}
$('#forget').onclick=()=>{
 localStorage.removeItem('teehee-last-v23');$('#lastVisit img').removeAttribute('src');showLastVisit();
};
