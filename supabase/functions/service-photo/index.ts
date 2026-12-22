// The studio uses an opaque admin session, not Supabase Auth JWTs.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-studio-key, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}
const url = Deno.env.get("SUPABASE_URL")!
const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
const bucket = "teehee-menu"
const headers = { apikey: secret, Authorization: "Bearer "+secret }
const reply = (data: object,status=200) => Response.json(data,{status,headers:cors})

Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors})
  if(req.method!=="POST")return reply({},405)
  const k=req.headers.get("x-studio-key")
  if(!k||k.length>128)return reply({},403)
  const auth=await fetch(url+"/rest/v1/rpc/teehee_admin",{
    method:"POST",headers:{apikey:Deno.env.get("SUPABASE_ANON_KEY")!,"Content-Type":"application/json"},
    body:JSON.stringify({k,p:{op:"upload_check"}})
  })
  if(!auth.ok||await auth.json()!==true)return reply({},403)
  if(req.headers.get("content-type")!=="image/jpeg"||Number(req.headers.get("content-length"))>512000)return reply({},413)
  const bytes=new Uint8Array(await req.arrayBuffer())
  if(bytes.length>512000||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return reply({},400)
  const storage=url+"/storage/v1"
  const exists=await fetch(storage+"/bucket/"+bucket,{headers})
  if(!exists.ok){
    const created=await fetch(storage+"/bucket",{method:"POST",headers:{...headers,"Content-Type":"application/json"},
      body:JSON.stringify({id:bucket,name:bucket,public:true,file_size_limit:512000,allowed_mime_types:["image/jpeg"]})})
    if(!created.ok&&created.status!==409)return reply({},502)
  }
  const path=bucket+"/"+crypto.randomUUID()+".jpg"
  const stored=await fetch(storage+"/object/"+path,{method:"POST",headers:{...headers,"Content-Type":"image/jpeg","cache-control":"31536000"},body:bytes})
  if(!stored.ok)return reply({},502)
  return reply({url:storage+"/object/public/"+path})
})
