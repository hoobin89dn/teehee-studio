const $=s=>document.querySelector(s);
const originalItems=[
 ['Cherry Wine','basic',180,45,'Đỏ anh đào bóng sâu, dũa dáng hạnh nhân và dưỡng viền móng.'],
 ['French Kiss','art',250,65,'Nền hồng sữa và đường viền trắng mảnh vẽ tay.'],
 ['Rose Velvet','shine',240,55,'Mắt mèo hồng nhung đổi sắc khi bạn nghiêng tay.'],
 ['Sakura Bloom','art',350,90,'Hoa nổi từng cánh, điểm nhụy ngọc trên nền hồng trong.'],
 ['Cocoa Silk','basic',180,45,'Sơn gel nâu cacao ấm với lớp phủ bóng mượt.'],
 ['Pearl Glaze','shine',260,60,'Tráng gương ánh ngọc trai trên nền sữa mỏng nhẹ.'],
];
const nails=originalItems.concat(extraLooks).map(([name,tag,cost,time,desc,color,effect],id)=>({
 id,name,tag,cost,time,desc,color,effect,keywords:desc,price:cost+'.000 đ',src:'look'+id+'.jpg'
}));
const care=treatmentData.map(([name,tag,cost,time,desc,steps],i)=>({
 id:nails.length+i,name,tag,cost,time,desc,steps,price:cost+'.000 đ',src:(6+i)+'.jpg'
}));
const items=[...nails,...care];

function searchLooks(items,query){
 const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').trim();
 const words=norm(query).split(/\s+/).filter(Boolean);
 if(!words.length)return [...items];
 return items.filter(item=>{
  const text=norm(item.name+' '+item.keywords);
  return words.every(word=>text.includes(word));
 });
}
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
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
function revealCards(root){
 root._revealObserver ??= new IntersectionObserver(entries=>{
  for(const {isIntersecting,target:el} of entries){
   if(!isIntersecting)continue;
   root._revealObserver.unobserve(el);
   if(!reduceMotion.matches&&el.isConnected)el.animate([
    {opacity:.15,transform:'translateY(16px)'},{opacity:1,transform:'none'}
   ],{duration:450,delay:(+el.dataset.revealIndex%3)*60,easing:'ease-out',fill:'backwards'});
  }
 },{threshold:.05});
 root._revealObserver.disconnect();
 root.querySelectorAll('.card').forEach((el,i)=>{
  el.dataset.revealIndex=i;
  if(!reduceMotion.matches)root._revealObserver.observe(el);
 });
}
function cards(root,data){
 renderCards(root,data);revealCards(root);
}
function renderCards(root,data){
 if(root.id==='grid'){
  root.innerHTML=data.map(i=>`<article>
   <button class="card" data-id="${i.id}"><span class="pic"><img loading="lazy" decoding="async" src="${i.src}" alt="${i.desc}"><i>↗</i></span><h3>${i.name}</h3><span class="meta">${meta(i)}</span></button>
   <button class="heart" aria-label="Yêu thích ${i.name}" aria-pressed="${saved.has(i.id)}" data-heart="${i.id}"><svg viewBox="0 0 24 24"><path d="M12 21S2 15 2 8.5C2 3 9 1 12 6C15 1 22 3 22 8.5C22 15 12 21 12 21Z"/></svg></button>
  </article>`).join('');
  return;
 }
 root.innerHTML=data.map(i=>`<button class="card" data-id="${i.id}"><span class="pic"><img loading="lazy" src="${i.src}" alt="${i.desc}"><i>↗</i></span><h3>${i.name}</h3><span class="meta">${meta(i)}</span></button>`).join('');
}
let selectedLooks=nails,limit=12;
function refreshGallery(reset=true){
 if(reset)limit=12;
 const results=searchLooks(selectedLooks,$('#search').value);
 const shown=results.slice(0,limit);
 cards($('#grid'),shown);
 $('#count').textContent=shown.length+' / '+results.length+' mẫu';
 $('#more').hidden=limit>=results.length;
 $('#more').textContent='Xem thêm '+Math.min(12,results.length-limit)+' mẫu ↓';
 if(!results.length)$('#grid').innerHTML=$('#search').value.trim()
  ?'<p>Không tìm thấy mẫu phù hợp. Thử đổi từ khóa hoặc bộ lọc.</p>'
  :'<p>Chạm vào trái tim để lưu mẫu bạn thích trên thiết bị này.</p>';
}
const featured=[0,26,16,3,45,37,1,21,5,8,41,2];
const gallery=[...featured.map(id=>nails[id]),...nails.filter(i=>!featured.includes(i.id))];
nailMenu($('#filters'),gallery,data=>{selectedLooks=data;refreshGallery()});
$('#search').oninput=()=>refreshGallery();
$('#more').onclick=()=>{
 const first=limit;limit+=12;refreshGallery(false);
 $('#grid').children[first]?.querySelector('.card').focus({preventScroll:true});
};
$('#grid').onclick=e=>{
 const btn=e.target.closest('[data-heart]');if(!btn)return;
 const id=Number(btn.dataset.heart);
 if(saved.has(id))saved.delete(id);else saved.add(id);
 btn.setAttribute('aria-pressed',saved.has(id));
 try{localStorage.setItem('teehee-favs',JSON.stringify([...saved]))}catch{}
 const favorites=$('[data-filter="saved"]');if(favorites.getAttribute('aria-pressed')==='true')favorites.click();
};
cards($('#treatments'),care);
const priceRows=items=>items.map(i=>`<button class="price" data-id="${i.id}">${i.name}<span>${i.price}</span> ↗</button>`).join('');
function renderPrices(){
$('#list').innerHTML=['hand','foot'].map(side=>{
 const list=items.filter(i=>i.section===side);
 return list.length?`<details class="group"><summary>Chăm sóc ${side==='hand'?'tay':'chân'}</summary>${priceRows(list)}</details>`:'';
}).join('')+[['basic','Sơn gel'],['shine','Hiệu ứng'],['art','Nail art']].map(([tag,label])=>{
 const group=items.filter(i=>!i.section&&i.tag===tag);
 return `<details class="group"><summary>${label} · ${group.length} mẫu</summary>${priceRows(group)}</details>`;
}).join('')+priceRows(care);
}
renderPrices();
const slides=[
 ['hero.jpg','Đẹp từng nét,','dịu từng phút.',$('#copy p').innerHTML,'Khám phá Nails','Nail đỏ rượu'],
 ['6.jpg','Một chút nghỉ,','một làn da êm.',care[0].desc,'Khám phá spa',care[0].name],
 ['7.jpg','Buông nhẹ vai,','thư thái đầu.',care[1].desc,'Xem gội dưỡng sinh',care[1].name]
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
 if(!reduceMotion.matches){
  $('#cover').animate([{opacity:.55},{opacity:1}],450);
  [...$('#copy').children].forEach((el,i)=>el.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:470,delay:i*65,easing:'ease-out',fill:'backwards'}));
 }
 $('#explore').dataset.kindLink=['','spa','hair'][current];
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
 const visible=!reduceMotion.matches&&!current&&$('.hero').getBoundingClientRect().bottom>0&&!document.hidden;
 if(!visible&&!film.paused){resumeFilm=true;film.pause()}
 if(visible&&resumeFilm){resumeFilm=false;film.play().catch(filmState)}
}
new IntersectionObserver(filmVisibility).observe($('.hero'));
document.addEventListener('visibilitychange',filmVisibility);
$('.hero').addEventListener('click',filmVisibility);
reduceMotion.addEventListener('change',()=>{
 if(reduceMotion.matches){
  film.pause();resumeFilm=false;
  document.getAnimations().forEach(a=>a.cancel());
 }
});
const sections=[...document.querySelectorAll('main>section')];
let lastActive;
function scrollState(){
 const y=scrollY;
 $('#progress').style.transform='scaleX('+Math.min(1,y/Math.max(1,document.documentElement.scrollHeight-innerHeight))+')';
 const section=sections.filter(s=>s.getBoundingClientRect().top<=innerHeight*.32).pop();
 const hash='#'+(section?.id||'home');
 if(hash!==lastActive){
  lastActive=hash;
  document.querySelectorAll('nav a,.dock a').forEach(a=>{
   a.classList.toggle('active',a.hash===hash);
   if(a.hash===hash)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
  });
 }
}
const observe=new IntersectionObserver(entries=>entries.forEach(e=>{
 if(e.isIntersecting){e.target.classList.add('seen');observe.unobserve(e.target)}
}));
sections.forEach(s=>observe.observe(s));
window.addEventListener('scroll',scrollState,{passive:true});scrollState();
document.addEventListener('click',e=>{
 const link=e.target.closest('a[href="#care"]');
 if(link)document.querySelector('[data-kind="'+(link.dataset.kindLink||'all')+'"]').click();
 const heart=e.target.closest('.heart');
 if(heart&&!reduceMotion.matches)heart.animate([{scale:1},{scale:1.23},{scale:1}],300);
});
let startX,startY;
$('.hero').addEventListener('touchstart',e=>{
 startX=e.touches[0].clientX;startY=e.touches[0].clientY;
},{passive:true});
$('.hero').addEventListener('touchend',e=>{
 const dx=e.changedTouches[0].clientX-startX;
 if(Math.abs(dx)>60&&Math.abs(dx)>2*Math.abs(e.changedTouches[0].clientY-startY)){
  show(current+(dx<0?1:-1));filmVisibility();
 }
},{passive:true});
const nav=$('nav'),hamb=$('#hamb');
function menu(open){nav.classList.toggle('open',open);hamb.setAttribute('aria-expanded',open)}
hamb.onclick=()=>menu(!nav.classList.contains('open'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
const modal=$('dialog'),form=$('form'),service=$('#service'),date=$('#day'),hour=$('#hour');
