// Shared UI helpers. No credentials or appointment data in the offline cache.
function qrImage(value){
 const qr=qrcode(0,'M')
 qr.addData(value,'Byte');qr.make()
 return qr.createSvgTag({cellSize:5,margin:20,scalable:true})
}
async function privatePhoto(file){
 if(!file)return ''
 if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>12000000)throw Error('Chọn ảnh JPG, PNG hoặc WebP dưới 12 MB.')
 const img=await createImageBitmap(file),c=document.createElement('canvas')
 try{
  for(const edge of [640,480,340,240]){
   const ratio=Math.min(1,edge/Math.max(img.width,img.height))
   c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio))
   c.getContext('2d').drawImage(img,0,0,c.width,c.height)
   const photo=c.toDataURL('image/jpeg',.74)
   if(photo.length<90000)return photo
  }
  throw Error('Ảnh quá lớn.')
 }finally{img.close()}
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
function vietQR(bin,account,amount,reference){
 const field=(id,value)=>id+String(value.length).padStart(2,'0')+value
 const receiver=field('00',bin)+field('01',account)
 const provider=field('00','A000000727')+field('01',receiver)+field('02','QRIBFTTA')
 const data='000201010212'+field('38',provider)+'5303704'+field('54',String(amount))+'5802VN'+field('62',field('08',reference))+'6304'
 let crc=65535
 for(const c of data){
  crc^=c.charCodeAt(0)<<8
  for(let i=0;i<8;i++)crc=((crc<<1)^((crc&32768)?0x1021:0))&65535
 }
 return data+crc.toString(16).padStart(4,'0').toUpperCase()
}
