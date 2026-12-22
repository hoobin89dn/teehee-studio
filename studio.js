const canvas=$('canvas'),ctx=canvas.getContext('2d'),W=1200;
canvas.width=canvas.height=W;
const base=document.createElement('canvas');base.width=base.height=W;
const bg=base.getContext('2d');
const colors=['#8d0c25','#efb4a3','#c56186','#efa5b6','#633125','#e8c6c0',...extraLooks.map(row=>row[5])];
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
  const shade=shades[i],effect=nails[shade].effect;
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
  let g=ctx.createLinearGradient(-.5,0,.5,(shade===2||effect==='cat')?.42:0);
  ['#29000f88','#ffffff05',(shade===2||effect==='cat')?'#fff8d6df':'#ffffff42','#ffffff00','#27000b66'].forEach((c,j)=>g.addColorStop(j/4,c));
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
  function oval(x,y,w,h,r,c){ctx.beginPath();ctx.ellipse(x,y,w,h,r,0,7);ctx.fillStyle=c;ctx.fill()}
  if(shade===1)oval(0,shape===2?-.76:-.56,.76,shape===2?.35:.22,0,'ivory');
  if(shade===3){
   for(let j=0;j<5;j++){let a=j*Math.PI*.4;oval(.17*Math.cos(a),.14*Math.sin(a),.13,.075,a,'#fff6ef')}
   oval(0,0,.065,.05,0,'#c79448');
  }
  if(shade===5)oval(0,-.1,.14,.57,.68,'#effaff95');
  if(effect)paintArt(effect,oval);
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
 const valid = v => Number.isInteger(v) && v >= 0 && v < nails.length;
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
 $('#picked').textContent=items[shade].price+' · '+items[shade].time+' phút';
 $('#lookChoice').value=shade;
 const tray=$('#swatches'),swatch=tray.children[shade];
 if(swatch&&swatch.offsetHeight){
  if(swatch.offsetTop<tray.scrollTop||swatch.offsetTop+swatch.offsetHeight>tray.scrollTop+tray.clientHeight)
   tray.scrollTop=swatch.offsetTop-6;
 }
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
$('#lookChoice').innerHTML=nails.map(i=>`<option value="${i.id}">${i.name}</option>`).join('');
$('#lookChoice').onchange=e=>pick(Number(e.target.value));
nails.forEach(i=>{
 const el=document.createElement('button');el.title=i.name;el.setAttribute('aria-label',i.name);
 el.style.background='center / cover url('+i.src+')';
 el.onclick=()=>pick(i.id);$('#swatches').append(el);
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

// Draw in normalized nail coordinates inside the selected shape's clipping path.
function paintArt(effect,oval){
 const dot=(x,y,r,c)=>oval(x,y,r,r,0,c);
 const line=(path,color,width=.025)=>{
  ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke(new Path2D(path));
 };
 const flower=(x,y,c)=>{
  for(let j=0;j<5;j++){
   const a=j*Math.PI*.4;
   oval(x+.11*Math.cos(a),y+.11*Math.sin(a),.09,.045,a,c);
  }
  dot(x,y,.04,'#edbd60');
 };
 switch(effect){
 case 'black':case 'mint':case 'plum':case 'snow':{
  const y=shape===2?-.78:-.62;
  if(effect==='plum')oval(0,y+.03,.77,.23,0,'#ffda72');
  oval(0,y,.77,.23,0,{black:'#171315',mint:'#bddbc0',plum:'#641332',snow:'#e2d9da'}[effect]);
  if(effect==='snow')for(let j=0;j<28;j++)dot(.42*Math.sin(j),y+.15+.05*Math.cos(j*4),.02,'white');
  break;
 }
 case 'pearl':case 'gems':
  for(const [x,y] of [[-.24,-.28],[.19,-.09],[-.14,.17],[.17,.26]]){
   dot(x,y,.08,effect==='pearl'?'#fff5df':'#b8c2df');dot(x-.02,y-.025,.039,'white');
  }break;
 case 'star':
  ctx.fillStyle='#ffdb89';ctx.fill(new Path2D('M0 -.39L.06 -.06L.32 0L.06 .04L0 .34L-.06 .04L-.32 0L-.06 -.06Z'));
  dot(.23,-.26,.032,'ivory');dot(-.22,.21,.025,'ivory');break;
 case 'lace':
  for(let j=-2;j<=2;j++)flower(j*.21,-.29+Math.abs(j)*.07,'white');
  line('M-.52 .2 Q0 -.12 .52 .2','white');break;
 case 'chrome':
  oval(0,-.1,.13,.85,.39,'#fffaffc9');oval(.21,0,.03,.7,.39,'#44274566');break;
 case 'glitter':
  for(let j=0;j<56;j++)dot(Math.sin(j*42)*.47,Math.cos(j*17)*.49,.016+j%3*.007,j%2?'ivory':'#ffd588');break;
 case 'aura':case 'ombre':{
  const aura=effect==='aura';
  const gradient=aura?ctx.createRadialGradient(0,0,0,0,0,.4):ctx.createLinearGradient(0,-.6,0,.24);
  gradient.addColorStop(0,aura?'#ffe6f9':'#fb5423');gradient.addColorStop(1,'#fff0');
  ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);break;
 }
 case 'cherry':
  line('M-.11 .1L0 -.2L.15 .08','#335533',.035);
  dot(-.11,.1,.105,'#ae0026');dot(.15,.08,.105,'#80001a');break;
 case 'bow':line('M0 0C-.6 -.4 -.3 .25 0 0C.6 -.4 .3 .25 0 0M-.16 .3L0 0L.16 .3','white',.04);break;
 case 'blueflower':case 'daisy':case 'floral':
  for(const [x,y] of [[-.18,-.22],[.16,.13]])flower(x,y,effect==='blueflower'?'#174997':effect==='floral'?'#bd5082':'#fff');break;
 case 'shell':case 'leopard':
  for(let j=0;j<9;j++){
   const x=(j%3-1)*.32+.07*Math.sin(j),y=Math.floor(j/3)*.36-.35+.065*Math.cos(j);
   oval(x,y,effect==='shell'?.15:.1,.124,j,'#32130dce');
   if(effect==='leopard')dot(x+.025,y,.067,'#a46439');
  }break;
 case 'cloud':
  for(const y of [-.26,.13])for(let k=-1;k<=1;k++)dot(k*.15,y+Math.abs(k)*.055,.128,'#fff');break;
 case 'heart':
  ctx.fillStyle='#ffced9';ctx.fill(new Path2D('M0 .22C-.55 -.14 -.14 -.35 0 -.15C.14 -.35 .55 -.14 0 .22'));break;
 case 'check':
  ctx.fillStyle='#19151a';
  for(let j=-4;j<=3;j++)for(let k=-3;k<=2;k++)if((j+k)%2===0)ctx.fillRect(k*.2,j*.2,.201,.201);
  break;
 case 'wave':case 'jade':
  line('M-.6 .05Q-.25 -.27 .05 0T.6 -.1','#fffafa',.062);
  line('M-.6 .11Q-.25 -.21 .05 .09T.6 -.05',effect==='jade'?'#fc6':'#def');break;
 }
}
