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
function draw(){
 ctx.drawImage(base,0,0);
 points.forEach(({x,y,r,size},i)=>{
  ctx.save();ctx.translate(x,y);ctx.rotate(r);ctx.scale(size*(i===0?.83:.71),size);
  ctx.beginPath();ctx.moveTo(0,-.56);
  ctx.bezierCurveTo(.46,-.56,.53,-.2,.46,.28);
  ctx.bezierCurveTo(.4,.58,-.4,.58,-.46,.28);
  ctx.bezierCurveTo(-.53,-.2,-.46,-.56,0,-.56);ctx.clip();
  ctx.globalAlpha=.94;ctx.fillStyle=colors[shade];ctx.fillRect(-1,-1,2,2);
  let g=ctx.createLinearGradient(-.5,0,.5,shade===2?.42:0);
  ['#29000f88','#ffffff05',shade===2?'#fff8d6df':'#ffffff42','#ffffff00','#27000b66'].forEach((c,j)=>g.addColorStop(j/4,c));
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
  function oval(x,y,w,h,r,c){ctx.beginPath();ctx.ellipse(x,y,w,h,r,0,7);ctx.fillStyle=c;ctx.fill()}
  if(shade===1)oval(0,-.56,.76,.22,0,'ivory');
  if(shade===3){
   for(let j=0;j<5;j++){let a=j*Math.PI*.4;oval(.17*Math.cos(a),.14*Math.sin(a),.13,.075,a,'#fff6ef')}
   oval(0,0,.065,.05,0,'#c79448');
  }
  if(shade===5)oval(0,-.1,.14,.57,.68,'#effaff95');
  oval(-.29,-.13,.042,.2,.18,'#ffffffa8');oval(-.22,-.35,.05,.03,0,'#ffffffbf');
  ctx.restore();
 });
}
function sync(){
 $('#finger').selectedIndex=active;
 $('#size').value=points[active].size/12;
 $('#angle').value=points[active].r*180/Math.PI;
 draw();
}
function setPoints(p){original=p;points=p.map(x=>({...x}));active=0;sync()}
async function load(file){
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
   $('#msg').textContent='AI đã ước lượng 5 móng. Kéo từng móng để căn khớp.';
  }catch(err){
   if(id!==sequence)return;
   if(err.message!=='hand')detector=null;
   $('#msg').textContent=(err.message==='hand'?'Không nhận ra bàn tay.':'AI chưa tải được.')+' Chọn từng ngón rồi chạm ảnh để đặt móng hoặc thử ảnh khác.';
   $('details').open=true;
  }
 }catch{if(id===sequence)$('#msg').textContent='Không mở được ảnh. Thử tệp JPEG hoặc PNG.'}
 finally{if(file)URL.revokeObjectURL(url)}
}
function pick(i){
 shade=i;$('#picked').textContent=items[i].name+' · '+items[i].price;
 [...$('#swatches').children].forEach((el,j)=>el.setAttribute('aria-pressed',j===i));
 draw();
}
colors.forEach((c,i)=>{
 const el=document.createElement('button');el.title=items[i].name;el.setAttribute('aria-label',el.title);
 el.style.background='linear-gradient(125deg,'+c+' 20%,'+['#cd5463','#fff','#ffc9ed','#ffe8eb','#a56648','#fff'][i]+' 45%,'+c+' 80%)';
 el.onclick=()=>pick(i);$('#swatches').append(el);
});
function move(e){
 if(!points.length)return;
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
 const a=document.createElement('a');a.download='TeeHee-'+items[shade].name+'.jpg';a.href=canvas.toDataURL('image/jpeg',.95);a.click();
};
$('#reserve').onclick=()=>{service.value=shade;book()};
$('#tryNow').onclick=()=>{modal.close();pick(Number(service.value));$('#studio').scrollIntoView()};
pick(0);load();
