import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
const H={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const services=[
{c:"electricity",n:"Ikeja Electric (IKEDC)",id:"ikeja-electric"},{c:"electricity",n:"Eko Electric (EKEDC)",id:"eko-electric"},{c:"electricity",n:"Abuja Electric (AEDC)",id:"abuja-electric"},{c:"electricity",n:"Port Harcourt Electric (PHED)",id:"portharcourt-electric"},{c:"electricity",n:"Jos Electric (JED)",id:"jos-electric"},{c:"electricity",n:"Kano Electric (KEDCO)",id:"kano-electric"},{c:"electricity",n:"Ibadan Electric (IBEDC)",id:"ibadan-electric"},{c:"electricity",n:"Enugu Electric (EEDC)",id:"enugu-electric"},{c:"electricity",n:"Kaduna Electric (KAEDCO)",id:"kaduna-electric"},
{c:"tv",n:"DStv",id:"dstv"},{c:"tv",n:"GOtv",id:"gotv"},{c:"tv",n:"StarTimes",id:"startimes"},
{c:"education",n:"WAEC Registration PIN",id:"waec-registration"},{c:"education",n:"WAEC Result Checker PIN",id:"waec"},{c:"education",n:"JAMB UTME / Direct Entry PIN",id:"jamb"}];
const out=(s:number,b:any)=>new Response(JSON.stringify(b),{status:s,headers:H});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:H});if(req.method!=="POST")return out(405,{ok:false,message:"Use POST."});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),api=Deno.env.get("VTPASS_API_KEY")||Deno.env.get("VT_PASS_API_KEY"),pub=Deno.env.get("VTPASS_PUBLIC_KEY")||Deno.env.get("VT_PASS_PUBLIC_KEY"),base=(Deno.env.get("VTPASS_BASE_URL")||Deno.env.get("VT_PASS_BASE_URL")||"").replace(/\/api\/?$/i,"").replace(/\/$/,"");
 if(!url||!anon||!key||!api||!pub||!/^https:\/\/(www\.)?vtpass\.com$/i.test(base))return out(503,{ok:false,message:"Live VTpass catalogue configuration is incomplete."});
 const auth=req.headers.get("Authorization");if(!auth?.startsWith("Bearer "))return out(401,{ok:false,message:"Sign in first."});
 const u=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});const {data:w,error:e}=await u.auth.getUser();if(e||!w.user)return out(401,{ok:false,message:"Session expired."});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 let b:any;try{b=await req.json();}catch{return out(400,{ok:false,message:"Invalid request."});}if(b.action!=="sync")return out(400,{ok:false,message:"Unknown action."});
 const checked:any[]=[],warnings:string[]=[];
 for(const s of services){try{
  const res=await fetch(base+"/api/service-variations?serviceID="+encodeURIComponent(s.id),{headers:{"api-key":api,"public-key":pub,"Accept":"application/json"},signal:AbortSignal.timeout(15000)});
  const d=await res.json();if(!res.ok||String(d?.response_description??d?.code??"")!=="000"){warnings.push(s.n+": not enabled on this VTpass account.");continue;}
  const variations=d?.content?.variations??d?.content?.varations??[];
  let rows:any[]=[];
  if(s.c==="electricity"){rows=["prepaid","postpaid"].map(v=>({category:s.c,provider_name:s.n,service_id:s.id,variation_code:v,product_name:s.n+" · "+v,provider_amount:null,metadata:{meter_type:v},active:true,availability_status:"available",synced_at:new Date().toISOString(),updated_at:new Date().toISOString()}));}
  else {rows=(Array.isArray(variations)?variations:[]).filter((v:any)=>v?.variation_code&&Number(v.variation_amount)>0).map((v:any)=>({category:s.c,provider_name:s.n,service_id:s.id,variation_code:String(v.variation_code),product_name:String(v.name||v.variation_code),provider_amount:Number(v.variation_amount),metadata:{fixed_price:v.fixedPrice??null},active:true,availability_status:"available",synced_at:new Date().toISOString(),updated_at:new Date().toISOString()}));}
  if(!rows.length){warnings.push(s.n+": no purchasable variations returned.");continue;}
  const {error:saveError}=await db.from("naijaone_bill_catalogue").upsert(rows,{onConflict:"category,service_id,variation_code"});if(saveError){warnings.push(s.n+": catalogue save failed.");continue;}
  checked.push({provider:s.n,service_id:s.id,category:s.c,plans:rows.length});
 }catch{warnings.push(s.n+": provider request failed.");}}
 // Keep last-known-good catalogue entries if an individual provider request fails.\n // Temporary VTpass timeouts must not hide services from customers.\n return out(200,{ok:true,checked_at:new Date().toISOString(),providers:checked,warnings,note:"Only provider catalogue availability was checked. Purchase flow uses verified customer details and wallet payment."});
});