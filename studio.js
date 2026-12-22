const canvas=$('canvas'),ctx=canvas.getContext('2d'),W=1200;
canvas.width=canvas.height=W;
const base=document.createElement('canvas');base.width=base.height=W;
const bg=base.getContext('2d');
const colors=['#8d0c25','#efb4a3','#c56186','#efa5b6','#633125','#e8c6c0'];
const initial=[[73,170,-27,29],[144,45,-7,26],[203,26,3,28],[251,48,6,26],[292,100,12,22]]
 .map(([x,y,r,size])=>({x:x*3,y:y*3,r:r*Math.PI/180,size:size*3}));
let points=[],original=[],shade=0,active=0,detector,sequence=0,drag=false;
function nailPoints(l,w,h){
 return [4,8,12,16,20].map(i=>{
  const a=l[i-1],b=l[i],dx=(b.x-a.x)*w,dy=(b.y-a.y)*h;
  return {x:b.x*w-dx*.17,y:b.y*h-dy*.17,r:Math.atan2(dx,-dy),size:Math.hypot(dx,dy)*(i===4?.65:.7)};
 });
}
async function setupAI(){
 const {FilesetResolver,HandLandmarker}=await import('./ai/vision_bundle.mjs');
 const files={wasmLoaderPath:'./ai/vision_wasm_internal.js',wasmBinaryPath:'./ai/vision_wasm_internal.wasm'};
 return HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'./ai/hand.task'},runningMode:'IMAGE',numHands:1});
}
function draw(full=false){
 ctx.drawImage(base,0,0);
 const shades=mix.get();
 points.forEach(({x,y,r,size,width=1},i)=>{
  const shade=shades[i];
  ctx.save();ctx.translate(x,y);ctx.rotate(r);ctx.scale(size*width*(i===0?.83:.71),size);
  ctx.beginPath();
  if(shape===1){
   ctx.roundRect(-.46,-.58,.92,1.04,[.09,.09,.31,.31]);
  }else if(shape===2){
   ctx.moveTo(0,-.86);
   ctx.bezierCurveTo(.32,-.71,.53,-.17,.46,.28);
   ctx.bezierCurveTo(.4,.58,-.4,.58,-.46,.28);
   ctx.bezierCurveTo(-.53,-.17,-.32,-.71,0,-.86);
  }else{
  ctx.moveTo(0,-.56);
  ctx.bezierCurveTo(.46,-.56,.53,-.2,.46,.28);
  ctx.bezierCurveTo(.4,.58,-.4,.58,-.46,.28);
  ctx.bezierCurveTo(-.53,-.2,-.46,-.56,0,-.56);
  }ctx.clip();
  ctx.globalAlpha=.94;ctx.fillStyle=colors[shade];ctx.fillRect(-1,-1,2,2);
  let g=ctx.createLinearGradient(-.5,0,.5,shade===2?.42:0);
  ['#29000f88','#ffffff05',shade===2?'#fff8d6df':'#ffffff42','#ffffff00','#27000b66'].forEach((c,j)=>g.addColorStop(j/4,c));
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
  function oval(x,y,w,h,r,c){ctx.beginPath();ctx.ellipse(x,y,w,h,r,0,7);ctx.fillStyle=c;ctx.fill()}
  if(shade===1)oval(0,shape===2?-.76:-.56,.76,shape===2?.35:.22,0,'ivory');
  if(shade===3){
   for(let j=0;j<5;j++){let a=j*Math.PI*.4;oval(.17*Math.cos(a),.14*Math.sin(a),.13,.075,a,'#fff6ef')}
   oval(0,0,.065,.05,0,'#c79448');
  }
  if(shade===5)oval(0,-.1,.14,.57,.68,'#effaff95');
  oval(-.29,-.13,.042,.2,.18,'#ffffffa8');oval(-.22,-.35,.05,.03,0,'#ffffffbf');
  ctx.restore();
 });
 const cut=full?0:$('#compare').value*W/100;
 if(cut>0)ctx.drawImage(base,0,0,cut,W,0,0,cut,W);
}
function sync(){
 $('#finger').selectedIndex=active;
 if(!points.length)return;
 $('#breadth').value=(points[active].width||1)*100;
 refreshMix();
 $('#size').value=points[active].size/12;
 $('#angle').value=points[active].r*180/Math.PI;
 draw();
}
function setPoints(p){original=p;points=p.map(x=>({...x}));active=0;sync()}
async function load(file){
 stopCamera();
 $('#hint').textContent='';
 resetCompare();
 const id=++sequence,img=new Image(),url=file?URL.createObjectURL(file):'hand.jpg';
 $('#msg').textContent='Đang mở ảnh…';
 try{
  img.src=url;await img.decode();if(id!==sequence)return;
  const k=W/Math.max(img.width,img.height),w=img.width*k,h=img.height*k;
  bg.fillStyle='#f6e3d9';bg.fillRect(0,0,W,W);bg.drawImage(img,(W-w)/2,(W-h)/2,w,h);
  setPoints(initial);
  if(!file){$('#msg').textContent='Ảnh mẫu · Chọn màu bên dưới để thử.';return}
  $('#msg').textContent='AI đang tìm các đầu ngón tay…';
  try{
   detector??=setupAI();
   const ai=await detector;if(id!==sequence)return;
   const hand=ai.detect(base).landmarks[0];
   if(!hand)throw Error('hand');
   setPoints(nailPoints(hand,W,W));
   $('#msg').textContent='AI đã ước lượng 5 móng. Mở “Chỉnh vị trí” để kéo từng móng.';
  }catch(err){
   if(id!==sequence)return;
   if(err.message!=='hand')detector=null;
   $('#msg').textContent=(err.message==='hand'?'Không nhận ra bàn tay.':'AI chưa tải được.')+' Chọn từng ngón rồi chạm ảnh để đặt móng hoặc thử ảnh khác.';
   $('details').open=true;
  }
 }catch{if(id===sequence)$('#msg').textContent='Không mở được ảnh. Thử tệp JPEG hoặc PNG.'}
 finally{if(file)URL.revokeObjectURL(url)}
}
function createMix(onChange) {
 let colors = [0, 0, 0, 0, 0];
 const valid = v => Number.isInteger(v) && v >= 0 && v <= 5;
 return {
  set(color, finger = null) {
   if (!valid(color) || (finger !== null && (!Number.isInteger(finger) || finger < 0 || finger > 4)))
    throw new RangeError('Invalid color or finger');
   colors = finger === null ? Array(5).fill(color) : colors.map((c, i) => i === finger ? color : c);
   onChange?.([...colors]);
  },
  get: () => [...colors]
 };
}
let single=false,shape=0;
const mix=createMix(()=>{refreshMix();draw()});
function refreshMix(){
 const shades=mix.get();
 shade=shades[active];
 $('#picked').textContent=items[shade].name+' · '+items[shade].price;
 [...$('#swatches').children].forEach((el,j)=>el.setAttribute('aria-pressed',j===shade));
 [...$('#targets').children].forEach((el,j)=>{
  el.setAttribute('aria-pressed',j===active);
  el.style.boxShadow='inset 0 -4px '+colors[shades[j]];
 });
 const mixed=new Set(shades).size>1;
 $('#reserve').textContent=mixed?'Đặt màu đang chọn ↗':'Đặt mẫu này ↗';
}
function pick(i){mix.set(i,single?active:null)}
function mode(one){
 single=one;$('#targets').hidden=!one;
 $('#one').setAttribute('aria-pressed',one);$('#all').setAttribute('aria-pressed',!one);
}
$('#one').onclick=()=>mode(true);$('#all').onclick=()=>mode(false);
[...$('#finger').options].forEach((opt,j)=>{
 const btn=document.createElement('button');btn.textContent=opt.text;
 btn.onclick=()=>{active=j;sync()};$('#targets').append(btn);
});
[...$('#shapes').children].forEach((el,i)=>el.onclick=()=>{
 shape=i;[...$('#shapes').children].forEach((b,j)=>b.setAttribute('aria-pressed',j===i));draw();
});
$('#compare').oninput=e=>{
 $('#divider').hidden=['0','100'].includes(e.target.value);
 $('#divider').style.left=e.target.value+'%';draw();
};
function resetCompare(){$('#compare').value=0;$('#divider').hidden=true}
$('#breadth').oninput=e=>{points[active].width=e.target.value/100;draw()};
colors.forEach((c,i)=>{
 const el=document.createElement('button');el.title=items[i].name;el.setAttribute('aria-label',el.title);
 el.style.background='linear-gradient(125deg,'+c+' 20%,'+['#cd5463','#fff','#ffc9ed','#ffe8eb','#a56648','#fff'][i]+' 45%,'+c+' 80%)';
 el.onclick=()=>pick(i);$('#swatches').append(el);
});
function move(e){
 if(!points.length||stream||(e.pointerType==='touch'&&!$('details').open))return;
 const rect=canvas.getBoundingClientRect();
 const x=(e.clientX-rect.left)*W/rect.width,y=(e.clientY-rect.top)*W/rect.height;
 if(e.type==='pointerdown'){
  canvas.setPointerCapture(e.pointerId);drag=true;
  const ds=points.map(p=>Math.hypot(p.x-x,p.y-y)),d=Math.min(...ds);
  if(d<70)active=ds.indexOf(d);
 }
 if(!drag)return;
 points[active].x=Math.min(W,Math.max(0,x));points[active].y=Math.min(W,Math.max(0,y));sync();
}
canvas.onpointerdown=canvas.onpointermove=move;
canvas.onlostpointercapture=()=>drag=false;
$('#finger').onchange=e=>{active=e.target.selectedIndex;sync()};
$('#size').oninput=e=>{points[active].size=e.target.value*12;draw()};
$('#angle').oninput=e=>{points[active].r=e.target.value*Math.PI/180;draw()};
$('#undo').onclick=()=>setPoints(original);
$('#openFile').onclick=()=>$('#upload').click();
$('#upload').onchange=e=>{if(e.target.files.length)load(e.target.files[0]);e.target.value=''};
$('#reset').onclick=()=>load();
$('#save').onclick=()=>{
 draw(true);const a=document.createElement('a');a.download='TeeHee-'+items[shade].name+'.jpg';a.href=canvas.toDataURL('image/jpeg',.95);a.click();draw();
};
$('#reserve').onclick=()=>{if(stream)freeze();service.value=shade;book()};
$('#tryNow').onclick=()=>{modal.close();mode(false);resetCompare();pick(Number(service.value));$('#studio').scrollIntoView()};

$('#suggest').onclick=()=>{
 if(points.length!==5){$('#hint').textContent='Đưa đủ năm ngón tay vào khung hình.';return}
 // Sample a patch of skin below the middle nail, before applying polish.
 const {x,y,r,size}=points[2],d=Math.round(size*.4);
 const pixels=bg.getImageData(x-Math.sin(r)*size*1.6-d/2,y+Math.cos(r)*size*1.6-d/2,d,d).data;
 let light=0,warm=0;
 for(let i=0;i<pixels.length;i+=4){
  light+=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
  warm+=pixels[i]-pixels[i+2];
 }
 light/=pixels.length/4;warm/=pixels.length/4;
 const id=light<105?5:light>192?0:warm>50?4:2;
 pick(id);
 $('#hint').textContent='Gợi ý '+items[id].name+' theo độ sáng và sắc ấm gần ngón giữa. Ánh sáng có thể làm thay đổi kết quả.';
};

let stream=null,raf=0,last=0;
const cam=$('#cam'),camera=$('#camera'),msg=$('#msg');
function stopCamera(){
 ++sequence;cancelAnimationFrame(raf);
 stream?.getTracks().forEach(t=>t.stop());stream=null;cam.srcObject=null;
 $('#studio').classList.remove('live');
 camera.textContent='Bật camera';camera.disabled=false;$('#stop').hidden=true;
 $('details').hidden=false;
}
function freeze(){
 stopCamera();
 if(points.length===5){
  original=points.map(p=>({...p}));sync();
  msg.textContent='Đã chụp trên thiết bị. Mở “Chỉnh vị trí” để kéo từng móng.';
 }else{
  setPoints(initial);$('details').open=true;msg.textContent='Chưa thấy bàn tay. Kéo từng móng vào vị trí hoặc thử lại.';
 }
}
function cancelLive(){stopCamera();load()}
$('#stop').onclick=cancelLive;
function track(ai,stamp){
 if(!stream)return;
 if(stamp-last>85 && cam.readyState>=2){
  last=stamp;
  const side=Math.min(cam.videoWidth,cam.videoHeight);
  bg.drawImage(cam,(cam.videoWidth-side)/2,(cam.videoHeight-side)/2,side,side,0,0,W,W);
  let hand;
  try{hand=ai.detect(base).landmarks[0]}catch{
   freeze();msg.textContent='Không xử lý được camera. Thử chọn ảnh tĩnh.';return;
  }
  const next=hand?nailPoints(hand,W,W):[];
  // Keep small landmark changes steady without trailing fast movements.
  points=next.map((p,i)=>{
   const old=points[i];
   if(!old||Math.hypot(p.x-old.x,p.y-old.y)>p.size*.35)return p;
   for(const key of ['x','y','size'])p[key]=old[key]*.55+p[key]*.45;
   if(Math.abs(p.r-old.r)<.4)p.r=old.r*.65+p.r*.35;
   return p;
  });
  msg.textContent=hand?'Đã thấy tay · Giữ yên rồi chụp để chỉnh chi tiết.':'Đặt trọn mu bàn tay vào giữa khung hình.';
  draw();
 }
 raf=requestAnimationFrame(t=>track(ai,t));
}
camera.onclick=async()=>{
 if(stream){freeze();return}
 const id=++sequence;
 camera.disabled=true;$('#stop').hidden=false;
 msg.textContent='Đang mở camera trên thiết bị…';
 try{
  const incoming=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
  if(id!==sequence){incoming.getTracks().forEach(t=>t.stop());return}
  stream=incoming;cam.srcObject=stream;
  await cam.play();if(id!==sequence)return;
  msg.textContent='Đang nạp AI. Lần đầu cần tải khoảng 17 MB.';
  detector??=setupAI();
  const ai=await detector;if(id!==sequence)return;
  resetCompare();$('#hint').textContent='';$('details').hidden=true;
  $('#studio').classList.add('live');camera.textContent='Chụp ảnh';camera.disabled=false;
  $('#studio').scrollIntoView({block:'start'});
  track(ai,performance.now());
 }catch(err){
  if(id!==sequence)return;
  stopCamera();detector=null;
  msg.textContent=err.name==='NotAllowedError'?'Chưa có quyền camera. Hãy cấp quyền hoặc chọn ảnh.':'Camera hoặc AI chưa sẵn sàng. Bạn có thể chọn ảnh để thử.';
 }
};
function pauseLive(){if(!$('#stop').hidden){if(stream&&camera.textContent==='Chụp ảnh')freeze();else stopCamera()}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseLive()});
window.addEventListener('pagehide',pauseLive);
new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)pauseLive()}).observe($('#studio'));
document.addEventListener('click',e=>{if(e.target.closest('[data-book]'))pauseLive()},true);
pick(0);load();
