const $=s=>document.querySelector(s);
const items=[
 ['Cherry Wine','basic',180,45,'Đỏ anh đào bóng sâu, dũa dáng hạnh nhân và dưỡng viền móng.'],
 ['French Kiss','art',250,65,'Nền hồng sữa và đường viền trắng mảnh vẽ tay.'],
 ['Rose Velvet','shine',240,55,'Mắt mèo hồng nhung đổi sắc khi bạn nghiêng tay.'],
 ['Sakura Bloom','art',350,90,'Hoa nổi từng cánh, điểm nhụy ngọc trên nền hồng trong.'],
 ['Cocoa Silk','basic',180,45,'Sơn gel nâu cacao ấm với lớp phủ bóng mượt.'],
 ['Pearl Glaze','shine',260,60,'Tráng gương ánh ngọc trai trên nền sữa mỏng nhẹ.'],
 ['Spa chăm sóc da','spa',390,75,'Làm sạch, massage mặt, đắp mặt nạ cấp ẩm và dưỡng da.'],
 ['Gội đầu dưỡng sinh','hair',220,60,'Gội thảo mộc, massage da đầu, thư giãn cổ vai gáy và sấy tóc.']
].map(([name,tag,cost,time,desc],id)=>({id,name,tag,time,desc,price:cost+'.000 đ',src:id+'.jpg'}));
const meta=i=>i.price+'  ·  '+i.time+' phút';
function nailMenu(root, items, render) {
  const buttons = [...root.querySelectorAll('button[data-filter]')];
  const apply = (filter) => {
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === filter)));
    render(filter === 'saved' ? items.filter(i=>saved.has(i.id)) : filter === 'all' ? items : items.filter(item => item.tag === filter));
  };
  buttons.forEach(b => b.addEventListener('click', () => apply(b.dataset.filter)));
  apply('all');
}
let saved=new Set();
try {saved=new Set(JSON.parse(localStorage.getItem('teehee-favs')||'[]'))} catch {}
function cards(root,data){
 if(root.id==='grid'){
  root.innerHTML=data.map(i=>`<article>
   <button class="card" data-id="${i.id}"><span class="pic"><img src="look${i.id}.jpg" alt="${i.desc}"><i>↗</i></span><h3>${i.name}</h3><span class="meta">${meta(i)}</span></button>
   <button class="heart" aria-label="Yêu thích ${i.name}" aria-pressed="${saved.has(i.id)}" data-heart="${i.id}"><svg viewBox="0 0 24 24"><path d="M12 21S2 15 2 8.5C2 3 9 1 12 6C15 1 22 3 22 8.5C22 15 12 21 12 21Z"/></svg></button>
  </article>`).join('')||'<p>Chạm vào trái tim để lưu mẫu bạn thích trên thiết bị này.</p>';
  return;
 }
 root.innerHTML=data.map(i=>`<button class="card" data-id="${i.id}"><span class="pic"><img src="${i.src}" alt="${i.desc}"><i>↗</i></span><h3>${i.name}</h3><span class="meta">${meta(i)}</span></button>`).join('');
}
nailMenu($('#filters'),items.slice(0,6),data=>cards($('#grid'),data));
$('#grid').onclick=e=>{
 const btn=e.target.closest('[data-heart]');if(!btn)return;
 const id=Number(btn.dataset.heart);
 if(saved.has(id))saved.delete(id);else saved.add(id);
 btn.setAttribute('aria-pressed',saved.has(id));
 try{localStorage.setItem('teehee-favs',JSON.stringify([...saved]))}catch{}
 const favorites=$('[data-filter="saved"]');if(favorites.getAttribute('aria-pressed')==='true')favorites.click();
};
cards($('#treatments'),items.slice(6));
$('#list').innerHTML=items.map(i=>`<button class="price" data-id="${i.id}">${i.name}<span>${i.price}</span> ↗</button>`).join('');
const slides=[
 ['hero.jpg','Đẹp từng nét,','dịu từng phút.',$('#copy p').innerHTML,'Khám phá mẫu nail','Nail đỏ rượu'],
 ['6.jpg','Một chút nghỉ,','một làn da êm.',items[6].desc,'Khám phá spa',items[6].name],
 ['7.jpg','Buông nhẹ vai,','thư thái đầu.',items[7].desc,'Xem gội dưỡng sinh',items[7].name]
];
let current=0;
function show(n){
 current=(n+3)%3;
 const [src,a,b,p,link,alt]=slides[current];
 $('.hero').classList.toggle('other',!!current);
 $('#cover').src=src;$('#cover').alt=alt;
 $('h1').innerHTML=a+'<br><em>'+b+'</em>';
 $('#copy p').innerHTML=p;$('#explore').firstChild.textContent=link+' ';
 $('#explore').href=current?'#care':'#nails';
 document.querySelectorAll('#slides button').forEach((el,i)=>el.setAttribute('aria-pressed',i===current));
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('#copy').animate([{opacity:.4},{opacity:1}],320);
}
document.querySelectorAll('#slides button').forEach((el,i)=>el.onclick=()=>show(i));
$('#prev').onclick=()=>show(current-1);
$('.control button:last-child').onclick=()=>show(current+1);
show(0);
const film=$('#film'),pause=$('#pause');
function filmState(){
 pause.textContent=film.paused?'▷':'Ⅱ';
 pause.setAttribute('aria-label',film.paused?'Phát video':'Tạm dừng video');
}
film.onplaying=()=>{film.classList.add('playing');filmState()};
film.onpause=filmState;
pause.onclick=()=>{if(film.paused)film.play().catch(()=>pause.hidden=true);else film.pause()};
if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&!navigator.connection?.saveData){
 film.src='teehee.mp4';pause.hidden=false;pause.onclick();
}
let resumeFilm=false;
function filmVisibility(){
 const visible=!current&&$('.hero').getBoundingClientRect().bottom>0&&!document.hidden;
 if(!visible&&!film.paused){resumeFilm=true;film.pause()}
 if(visible&&resumeFilm){resumeFilm=false;film.play().catch(filmState)}
}
new IntersectionObserver(filmVisibility).observe($('.hero'));
document.addEventListener('visibilitychange',filmVisibility);
$('.hero').addEventListener('click',filmVisibility);
const sections=[...document.querySelectorAll('main section')];
const observe=new IntersectionObserver(entries=>entries.forEach(e=>{
 if(e.isIntersecting){
  e.target.classList.add('seen');
  const hash='#'+(e.target.id||'home');
  document.querySelectorAll('.dock a').forEach(a=>a.classList.toggle('active',a.hash===hash));
 }
}),{rootMargin:'0px 0px -12% 0px'});
sections.forEach(s=>observe.observe(s));
const nav=$('nav'),hamb=$('#hamb');
function menu(open){nav.classList.toggle('open',open);hamb.setAttribute('aria-expanded',open)}
hamb.onclick=()=>menu(!nav.classList.contains('open'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
const mark=()=>document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash===(location.hash||'#home')));
window.addEventListener('hashchange',mark);mark();
const modal=$('dialog'),form=$('form'),service=$('#service'),date=$('#day'),hour=$('#hour');
service.innerHTML=items.map(i=>`<option value="${i.id}">${i.name}</option>`).join('');
function panel(title,desc,detail=false,booking=false){
 $('#title').textContent=title;$('#desc').textContent=desc;
 $('#photo').hidden=$('#choose').hidden=!detail;form.hidden=!booking;
 $("#tryNow").hidden=!detail || Number(service.value)>5;
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function detail(id){
 const i=items[id];service.value=id;$('#photo').src=i.src;$('#photo').alt=i.name;
 panel(i.name,i.desc+'\n'+meta(i),true);
}
function slots(){
 const i=items[service.value];$('#total').textContent=meta(i);
 hour.innerHTML='';
 for(let t=540;t+i.time<=1200;t+=30){
  const s=String(Math.floor(t/60)).padStart(2,'0')+':'+(t%60?'30':'00');
  if(new Date(date.value+'T'+s)>new Date())hour.add(new Option(s,s));
 }
 if(!hour.length)hour.add(new Option('Hết giờ, vui lòng chọn ngày khác',''));
}
function book(){
 const now=new Date();date.min=now.toLocaleDateString('sv-SE');now.setDate(now.getDate()+1);date.value=now.toLocaleDateString('sv-SE');
 slots();panel('Đặt lịch tại TeeHee','',false,true);
}
service.onchange=date.onchange=slots;
$('#choose').onclick=book;$('#close').onclick=()=>modal.close();
document.addEventListener('click',e=>{
 if(!hamb.contains(e.target))menu(false);
 const el=e.target.closest('[data-id],[data-book]');
 if(el)el.hasAttribute('data-book')?book():detail(el.dataset.id);
});
form.onsubmit=e=>{
 e.preventDefault();
 if(new Date(date.value+'T'+hour.value)<=new Date()){slots();return}
 const note=items[service.value].name+' · '+hour.value+' · '+date.value.split('-').reverse().join('/');
 try{localStorage.setItem('teehee-last',note);panel('Đã lưu lịch mẫu',note+'\nLịch chỉ lưu trên máy này, chưa gửi đến tiệm.')}
 catch{panel('Chưa lưu được lịch',note+'\nTrình duyệt đang chặn lưu dữ liệu.')}
};
