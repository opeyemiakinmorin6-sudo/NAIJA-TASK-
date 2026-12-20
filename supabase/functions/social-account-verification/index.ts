import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const socialPlatforms=new Set(["website","instagram","tiktok","youtube","facebook","x","telegram","whatsapp","threads","linkedin","spotify","audiomack","boomplay","apple_music","youtube_music","google_play","apple_app_store","snapchat","quora","pinterest","twitch","google","other"]);
const accountTypes:Record<string,string>={website:"website",instagram:"social",tiktok:"social",youtube:"video",facebook:"social",x:"social",telegram:"messaging",whatsapp:"messaging",threads:"social",linkedin:"social",spotify:"music",audiomack:"music",boomplay:"music",apple_music:"music",youtube_music:"music",google_play:"app_store",apple_app_store:"app_store",snapchat:"social",quora:"social",pinterest:"social",twitch:"video",google:"other",other:"other"};
const clean=(v:string)=>v.trim().replace(/^@+/,"").toLowerCase().replace(/\s+/g,"");
async function sha256(v:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return [...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,"0")).join("");}
function profileUrlFor(platform:string,username:string){const u=encodeURIComponent(username);const routes:Record<string,string>={instagram:"https://www.instagram.com/"+u+"/",tiktok:"https://www.tiktok.com/@"+u,x:"https://x.com/"+u,threads:"https://www.threads.net/@"+u,youtube:"https://www.youtube.com/@"+u,facebook:"https://www.facebook.com/"+u,linkedin:"https://www.linkedin.com/in/"+u+"/",snapchat:"https://www.snapchat.com/add/"+u,telegram:"https://t.me/"+u,quora:"https://www.quora.com/profile/"+u,pinterest:"https://www.pinterest.com/"+u+"/",twitch:"https://www.twitch.tv/"+u};return routes[platform]||null;}
function profileIdentityFromUrl(platform:string,value:string){
 try{
  const u=new URL(value),parts=u.pathname.split("/").filter(Boolean).map(x=>{try{return decodeURIComponent(x)}catch{return x}});
  let candidate:string|null=null;
  if(["tiktok","instagram","threads","youtube"].includes(platform))candidate=parts[0]?.replace(/^@+/,"")||null;
  else if(platform==="linkedin"&&(parts[0]==="in"||parts[0]==="company"))candidate=parts[1]||null;
  else if(platform==="snapchat"&&parts[0]==="add")candidate=parts[1]||null;
  else if(platform==="quora"&&parts[0]==="profile")candidate=parts[1]||null;
  else if(platform==="telegram"&&!["s","share","joinchat"].includes((parts[0]||"").toLowerCase()))candidate=parts[0]||null;
  else if(["x","pinterest","twitch","facebook"].includes(platform)&&parts[0]&&!["home","explore","search","i","login","watch","groups","marketplace","pages"].includes(parts[0].toLowerCase()))candidate=parts[0]||null;
  return candidate?candidate.replace(/^@+/,"").toLowerCase():null;
 }catch{return null;}
}
function profileLinkIsValid(platform:string,value:string,identifier:string){
 try{
  const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password)return false;
  const host=u.hostname.toLowerCase().replace(/^www\./,"");
  const domains:Record<string,string[]>={facebook:["facebook.com","fb.com"],linkedin:["linkedin.com"],quora:["quora.com"],spotify:["spotify.com"],audiomack:["audiomack.com"],boomplay:["boomplay.com","boomplaymusic.com"]};
  const allowed=domains[platform]||[];if(!allowed.some(d=>host===d||host.endsWith("."+d)))return false;
  const parts=u.pathname.split("/").filter(Boolean);let candidate=parts.pop()||"";
  if(platform==="facebook"&&candidate.toLowerCase()==="profile.php")candidate=u.searchParams.get("id")||"";
  try{candidate=decodeURIComponent(candidate);}catch{}
  return candidate.replace(/^@+/,"").toLowerCase()===identifier.replace(/^@+/,"").toLowerCase();
 }catch{return false;}
}
function domainOf(v:string){try{const u=new URL(v);if(u.protocol!=="https:"||u.username||u.password)return null;const d=u.hostname.toLowerCase().replace(/^www\./,"");if(!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d))return null;return d;}catch{return null;}}
function publicAvatarFromHtml(rawHtml:string,platform:string){
 const allowed:Record<string,string[]> = {
  instagram:["cdninstagram.com","fbcdn.net"], facebook:["fbcdn.net","facebook.com"],
  tiktok:["tiktokcdn.com","tiktokcdn-us.com"], x:["twimg.com"],
  youtube:["ytimg.com","googleusercontent.com","ggpht.com"], threads:["cdninstagram.com","fbcdn.net"],
  linkedin:["licdn.com"], spotify:["scdn.co","spotifycdn.com"], audiomack:["audiomack.com"],
  boomplay:["boomplaymusic.com","boomplay.com"], apple_music:["mzstatic.com","apple.com"],
  youtube_music:["ytimg.com","googleusercontent.com","ggpht.com"],
  google_play:["googleusercontent.com","ggpht.com","gstatic.com"],
  apple_app_store:["mzstatic.com","apple.com"], snapchat:["sc-cdn.net","snapchat.com"],
  quora:["quoracdn.net"], pinterest:["pinimg.com"], twitch:["ttvnw.net","jtvnw.net"],
  telegram:["telegram.org","t.me","telegram-cdn.org"], whatsapp:["whatsapp.net","whatsapp.com"]
 };
 const hosts=allowed[platform]||[];
 const trusted=(value:string)=>{
  try{
   const cleaned=value.replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replaceAll("\\/","/").trim();
   const u=new URL(cleaned);
   if(u.protocol!=="https:"||u.username||u.password)return null;
   const host=u.hostname.toLowerCase();
   if(!hosts.some(d=>host===d||host.endsWith("."+d)))return null;
   return u.toString();
  }catch{return null;}
 };
 const candidates:string[]=[];
 for(const tag of rawHtml.match(/<meta\b[^>]*>/gi)||[]){
  const attrs:Record<string,string>={};
  for(const match of tag.matchAll(/([a-zA-Z_:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)){
   attrs[String(match[1]).toLowerCase()]=String(match[2]??match[3]??match[4]??"");
  }
  const key=String(attrs.property||attrs.name||"").toLowerCase();
  if(["og:image","og:image:url","twitter:image","twitter:image:src"].includes(key)&&attrs.content)candidates.push(attrs.content);
 }
 const jsonPattern=/"(?:avatar(?:_url|url|larger|medium|thumb)?|profile_pic(?:_url)?|profile_picture|profile_image_url(?:_https)?|profilepicture)"\s*:\s*"([^"]{8,1200})"/gi;
 for(const match of rawHtml.matchAll(jsonPattern))candidates.push(match[1]);
 for(const candidate of candidates){
  const image=trusted(candidate);
  if(image)return image;
 }
 return null;
}

async function readProfileProofUsername(admin:any,proofPath:string,mime:string,fileName:string,username:string){
 const apiKey=Deno.env.get("OCR_SPACE_API_KEY");
 if(!apiKey)throw new Error("OCR_SPACE_API_KEY is not configured.");
 const {data:blob,error}=await admin.storage.from("task-proofs").download(proofPath);
 if(error||!blob)throw new Error("The uploaded profile picture could not be read.");
 const form=new FormData();
 form.append("language","eng");
 form.append("isOverlayRequired","false");
 form.append("OCREngine","2");
 form.append("file",new Blob([await blob.arrayBuffer()],{type:mime}),fileName);
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),8000);
 let response:Response;
 try{response=await fetch("https://api.ocr.space/parse/image",{method:"POST",headers:{"apikey":apiKey},body:form,signal:controller.signal});}
 catch(e){if(e instanceof Error&&e.name==="AbortError")throw new Error("The proof reader took too long. Please try again.");throw new Error("The username reader is temporarily unavailable. Please try again.");}
 finally{clearTimeout(timeout);}
 if(!response.ok)throw new Error("The username reader is temporarily unavailable. Please try again.");
 const result:any=await response.json();
 if(result.IsErroredOnProcessing||!Array.isArray(result.ParsedResults)||!result.ParsedResults.length)throw new Error("The username could not be read clearly. Upload a clearer profile picture.");
 const extracted=result.ParsedResults.map((x:any)=>String(x.ParsedText||"")).join("\n");
 const wanted=clean(username);
 const normalizedText=extracted.toLowerCase().replace(/\s+/g,"");
 const tokens=extracted.toLowerCase().match(/@?[a-z0-9][a-z0-9._-]{0,119}/g)||[];
 const matched=wanted.includes("@")?normalizedText.includes(wanted):tokens.some((token:string)=>token.replace(/^@/,"")===wanted);
 return {matched,extracted:extracted.slice(0,2000),provider:"ocr.space",checked_at:new Date().toISOString()};
}

async function inspectPublicProfile(platform:string,username:string,profileUrl:string|null){
 if(!profileUrl)return {status:"not_supported",checked_at:new Date().toISOString(),reason:"No public profile URL is available for this platform."};
 const checked_at=new Date().toISOString();
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),4000);
 try{
  const response=await fetch(profileUrl,{method:"GET",redirect:"follow",signal:controller.signal,headers:{"User-Agent":"Mozilla/5.0 (compatible; NAIJATASKAccountCheck/1.0)","Accept":"text/html,application/xhtml+xml"}});
  const status=response.status;
  if(status===404||status===410)return {status:"unavailable",checked_at,http_status:status,reason:"The public profile returned a not-found response."};
  if(status===401||status===403||status===429||status>=500)return {status:"unknown",checked_at,http_status:status,reason:"The platform did not allow an automated public check."};
  const wanted=String(username||"").replace(/^@+/,"").toLowerCase();
  const redirectedIdentity=profileIdentityFromUrl(platform,response.url);
  if(redirectedIdentity&&wanted&&redirectedIdentity!==wanted)return {status:"changed",checked_at,http_status:status,detected_username:redirectedIdentity,final_url:response.url,reason:"The platform redirected the old profile URL to a different username."};
  const rawHtml=(await response.text()).slice(0,1200000);
  const avatarUrl=publicAvatarFromHtml(rawHtml,platform);
  const html=rawHtml.toLowerCase();
  if(platform==="tiktok"){
   const unavailableSignals=["couldn't find this account","could not find this account","account not found","user not found","this account doesn't exist","this account does not exist","profile isn't available","profile is unavailable","page not found"];
   if(unavailableSignals.some(x=>html.includes(x)))return {status:"unavailable",checked_at,http_status:status,reason:"TikTok explicitly reported that this account/profile could not be found."};
   const lockedSignals=["your account has been locked","your account is locked","this account has been locked","this account is locked","account has been temporarily locked","account is temporarily locked","account access has been locked"];
   if(lockedSignals.some(x=>html.includes(x)))return {status:"locked",checked_at,http_status:status,reason:"TikTok explicitly reports that this account is locked."};
   const suspendedSignals=["account has been suspended","account was suspended","account is suspended","account has been disabled","account was disabled","account is deactivated","account has been deactivated"];
   if(suspendedSignals.some(x=>html.includes(x)))return {status:"suspended",checked_at,http_status:status,reason:"TikTok explicitly indicates that this account is suspended or disabled."};
   const scriptBodies:string[]=[];
   for(const id of ["__UNIVERSAL_DATA_FOR_REHYDRATION__","SIGI_STATE"]){
    const marker='id="'+id+'"';
    let pos=rawHtml.toLowerCase().indexOf(marker.toLowerCase());
    if(pos<0){const singleMarker="id='"+id+"'";pos=rawHtml.toLowerCase().indexOf(singleMarker.toLowerCase());}
    if(pos>=0){
     const openEnd=rawHtml.indexOf(">",pos);
     const close=rawHtml.toLowerCase().indexOf("</script>",openEnd);
     if(openEnd>=0&&close>openEnd)scriptBodies.push(rawHtml.slice(openEnd+1,close));
    }
   }
   for(const body of scriptBodies){
    try{
     const root=JSON.parse(body);
     const stack:any[]=[root];
     let visited=0;
     while(stack.length&&visited<30000){
      const node=stack.pop();visited++;
      if(!node||typeof node!=="object")continue;
      if(Array.isArray(node)){for(const value of node)if(value&&typeof value==="object")stack.push(value);continue;}
      const unique=String(node.uniqueId||node.unique_id||"").replace(/^@+/,"").toLowerCase();
      if(unique===wanted&&typeof node.privateAccount==="boolean"){
       return {status:node.privateAccount?"private":"public",checked_at,http_status:status,reason:node.privateAccount?"TikTok's embedded profile data marks this exact username as private.":"TikTok's embedded profile data confirms this exact username and marks it public.",...(avatarUrl?{avatar_url:avatarUrl}:{})};
      }
      for(const value of Object.values(node))if(value&&typeof value==="object")stack.push(value);
     }
    }catch{/* Ignore malformed or non-JSON embedded state. */}
   }
   return {status:"unknown",checked_at,http_status:status,reason:"TikTok did not expose machine-readable privacy data for this profile. No status change was made.",...(avatarUrl?{avatar_url:avatarUrl}:{})};
  }
  const privateSignals=["this account is private","account is private","private account","this profile is private","this user is private"];
  if(privateSignals.some(x=>html.includes(x)))return {status:"private",checked_at,http_status:status,reason:"The platform page explicitly identifies this account as private."};
  const lockedSignals=["your account has been locked","your account is locked","this account has been locked","this account is locked","account has been temporarily locked","account is temporarily locked","account access has been locked"];
  if(lockedSignals.some(x=>html.includes(x)))return {status:"locked",checked_at,http_status:status,reason:"The platform explicitly reports that this account is locked."};
  const suspendedSignals=["account has been suspended","account was suspended","user has been suspended","account is suspended","this account was suspended","account has been disabled","account was disabled","account is deactivated","account has been deactivated","account is temporarily unavailable"];
  if(suspendedSignals.some(x=>html.includes(x)))return {status:"suspended",checked_at,http_status:status,reason:"The platform page explicitly indicates that this account is suspended, disabled or deactivated."};
  const unavailableSignals=["couldn't find this account","could not find this account","account not found","user not found","this page isn't available","page isn't available","profile is unavailable","this profile may have been removed","page not found"];
  if(unavailableSignals.some(x=>html.includes(x)))return {status:"unavailable",checked_at,http_status:status,reason:"The platform page explicitly indicates that this profile is unavailable."};
  const identityFields:string[]=[];
  for(const tag of rawHtml.match(/<meta\b[^>]*>/gi)||[]){
   const attrs:Record<string,string>={};
   for(const match of tag.matchAll(/([a-zA-Z_:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[String(match[1]).toLowerCase()]=String(match[2]??match[3]??match[4]??"");
   const key=String(attrs.property||attrs.name||"").toLowerCase();
   if(["og:title","twitter:title"].includes(key)&&attrs.content)identityFields.push(attrs.content);
  }
  const title=rawHtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"";
  if(title)identityFields.push(title.replace(/<[^>]+>/g," "));
  const identityText=identityFields.join(" ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').toLowerCase();
  const escapedWanted=wanted.replaceAll(".","\\.");
  const hasIdentity=!!wanted&&new RegExp("(^|[^a-z0-9._-])@?"+escapedWanted+"([^a-z0-9._-]|$)","i").test(identityText);
  if(response.ok&&hasIdentity)return {status:"public",checked_at,http_status:status,reason:"The public profile metadata or page title contains the exact submitted username.",...(avatarUrl?{avatar_url:avatarUrl}:{})};
  return {status:"unknown",checked_at,http_status:status,reason:"The page loaded but did not expose an exact profile-identity match in trusted title metadata. No status change was inferred.",...(avatarUrl?{avatar_url:avatarUrl}:{})};
 }catch(e){
  return {status:"unknown",checked_at,reason:e instanceof Error&&e.name==="AbortError"?"The public profile check timed out.":"The platform could not be reached for an automated check."};
 }finally{clearTimeout(timeout);}
}

function assessAccountHealth(check:any,details:any){
 const previous=details.public_profile_check||null;
 let unavailableCount=0,firstSeen:string|null=null,lastSeen:string|null=null;
 if(check.status==="unavailable"){
  const priorCount=Math.max(1,Number(details.unavailable_check_count||0));
  const priorAt=Date.parse(String(details.unavailable_last_seen_at||""));
  if(previous?.status==="unavailable"){
   unavailableCount=Number.isFinite(priorAt)&&Date.now()-priorAt>=14*60*1000?priorCount+1:priorCount;
   firstSeen=String(details.unavailable_first_seen_at||previous.checked_at||check.checked_at);
  }else{unavailableCount=1;firstSeen=String(check.checked_at||new Date().toISOString());}
  lastSeen=String(check.checked_at||new Date().toISOString());
 }
 const unavailableConfirmed=check.status==="unavailable"&&unavailableCount>=2;
 const revoke=["private","suspended","locked","changed"].includes(check.status)||unavailableConfirmed;
 return {revoke,unavailableCount,unavailableFirstSeenAt:firstSeen,unavailableLastSeenAt:lastSeen,unavailableConfirmed};
}
async function notifyAccountHealth(admin:any,account:any,status:string,eventKey:string){
 const labels:Record<string,string>={private:"private",suspended:"suspended or disabled",locked:"locked",changed:"renamed",unavailable:"unavailable on two separate checks"};
 const label=labels[status]||status;
 const title="Social account needs re-verification";
 const message="@"+String(account.username||"")+"'s "+String(account.platform||"social")+" account was confirmed "+label+". Please verify the account again before using it for new tasks. Existing submissions and wallet balances were not changed.";
 const {error:userError}=await admin.from("notifications").insert({user_id:account.user_id,title,message,type:"social_account_health"});
 if(userError)throw userError;
 const {data:admins,error:adminError}=await admin.from("admin_users").select("user_id").eq("active",true);
 if(adminError)throw adminError;
 const {data:existing,error:existingError}=await admin.from("admin_notifications").select("user_id").eq("event_key",eventKey);
 if(existingError)throw existingError;
 const seen=new Set((existing||[]).map((row:any)=>String(row.user_id)));
 const rows=(admins||[]).filter((row:any)=>!seen.has(String(row.user_id))).map((row:any)=>({user_id:row.user_id,type:"social_account_health",title,message,severity:"important",action_url:"/admin.html#users",event_key:eventKey}));
 if(rows.length){const {error}=await admin.from("admin_notifications").insert(rows);if(error)throw error;}
}
async function sendWebsiteOtp(to:string,code:string){const apiKey=Deno.env.get("RESEND_API_KEY"),from=Deno.env.get("NAIJATASK_FROM_EMAIL");if(!apiKey||!from)return false;const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"},body:JSON.stringify({from,to:[to],subject:"Your NAIJA TASK Gmail verification code",text:"Your NAIJA TASK verification code is "+code+". It expires in 15 minutes.",html:"<div style=\"font-family:Arial,sans-serif;padding:24px\"><h2>NAIJA TASK</h2><p>Your Gmail verification code:</p><p style=\"font-size:30px;font-weight:bold;letter-spacing:8px\">"+code+"</p><p>This code expires in 15 minutes.</p></div>"})});return r.ok;}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const url=Deno.env.get("SUPABASE_URL")!,key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||Deno.env.get("SUPABASE_SECRET_KEY");
  if(!url||!key)return json({error:"Verification service is not configured."},500);
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const b=await req.json(),action=String(b.action||"");
  if(action==="monitor_public_accounts"){
   const supplied=req.headers.get("x-naijatask-monitor-token")||"";
   if(!supplied||supplied.length<40)return json({error:"Unauthorized monitor request."},401);
   const {data:tokenRow,error:tokenError}=await admin.from("social_monitor_tokens").select("token_hash,active").eq("id",1).maybeSingle();
   if(tokenError||!tokenRow?.active||await sha256(supplied)!==tokenRow.token_hash)return json({error:"Unauthorized monitor request."},401);
   const cutoff=new Date(Date.now()-15*60*1000).toISOString();
   const {data:accounts,error:accountsError}=await admin.from("social_accounts").select("id,user_id,platform,username,profile_url,normalized_identifier,verification_details").neq("platform","website").in("verification_status",["pending","verified"]).eq("reverify_required",false).or("last_checked_at.is.null,last_checked_at.lt."+cutoff).order("last_checked_at",{ascending:true,nullsFirst:true}).limit(20);
   if(accountsError)throw accountsError;
   const results:any[]=[];
   for(let i=0;i<(accounts||[]).length;i+=5){
    const batch=accounts!.slice(i,i+5);
    const checked=await Promise.all(batch.map(async(account:any)=>{
     const details=account.verification_details||{},previous=details.public_profile_check||null;
     const check=await inspectPublicProfile(account.platform,account.username,account.profile_url||profileUrlFor(account.platform,account.username));
     const now=check.checked_at||new Date().toISOString(),health=assessAccountHealth(check,details);
     const alertKey=health.revoke?[account.id,"social-health",check.status,health.unavailableFirstSeenAt||now].join(":"):null;
     const shouldAlert=!!alertKey&&details.health_alerted_for!==alertKey;
     const nextDetails={...details,public_profile_check:check,public_profile_checked_at:now,background_monitor_checked_at:now,unavailable_check_count:health.unavailableCount,unavailable_first_seen_at:health.unavailableFirstSeenAt,unavailable_last_seen_at:health.unavailableLastSeenAt,...(health.revoke?{profile_proof_verified:false,profile_picture_auto_approved:false,verification_status_reason:"The platform explicitly reported an invalid profile state: "+check.status,...(shouldAlert?{health_alerted_for:alertKey}:{})}:{}),...(check.status==="public"?{unavailable_check_count:0,unavailable_first_seen_at:null,unavailable_last_seen_at:null,health_alerted_for:null}:{}),...(check.avatar_url?{profile_avatar_url:check.avatar_url}:{})};
     const patch={verification_details:nextDetails,last_checked_at:now,updated_at:now,...(health.revoke?{verification_status:"revoked",reverify_required:true,verified_at:null}:{})};
     const {error:updateError}=await admin.from("social_accounts").update(patch).eq("id",account.id).eq("user_id",account.user_id);if(updateError)throw updateError;
     if(health.revoke&&shouldAlert)await notifyAccountHealth(admin,account,check.status,alertKey!);
     if(health.revoke||previous?.status!==check.status){
      const eventType=check.status==="private"?"account_became_private":check.status==="locked"?"account_locked_detected":check.status==="unavailable"?(health.unavailableConfirmed?"account_unavailable_confirmed":"account_unavailable_detected"):check.status==="suspended"?"account_suspended_or_deactivated":check.status==="changed"?"account_username_changed":check.status==="public"?"account_public_status_confirmed":"account_status_unknown";
      const {error:eventError}=await admin.from("social_account_events").insert({user_id:account.user_id,social_account_id:account.id,platform:account.platform,event_type:eventType,old_identifier:account.normalized_identifier||account.username,new_identifier:(check as any).detected_username||account.normalized_identifier||account.username,details:{source:"scheduled_background_public_profile_check",previous_status:previous?.status||null,unavailable_confirmation_count:health.unavailableCount,check}});if(eventError)throw eventError;
     }
     return {account_id:account.id,platform:account.platform,status:check.status,revoked:health.revoke,unavailable_confirmation_count:health.unavailableCount,proof_verified:details.profile_proof_verified===true,checked_at:now};
    }));results.push(...checked);
   }
   return json({ok:true,checked:results.length,results,checked_at:new Date().toISOString()});
  }
  const auth=req.headers.get("Authorization")||"";if(!auth.startsWith("Bearer "))return json({error:"Sign in is required."},401);
  const userClient=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")||key,{global:{headers:{Authorization:auth}}});
  const {data:ud,error:ue}=await userClient.auth.getUser();if(ue||!ud.user)return json({error:"Your session has expired. Sign in again."},401);
  const uid=ud.user.id;
  if(action==="preview_profile"){
   const platform=String(b.platform||"").toLowerCase();
   if(!socialPlatforms.has(platform)||platform==="website")return json({error:"Choose a supported social platform."},400);
   const identifier=String(b.identifier||"").trim().replace(/^@+/,"");
   const supplied=String(b.profile_url||"").trim();
   const requiresLink=new Set(["audiomack","boomplay","facebook","linkedin","quora","spotify"]).has(platform);
   let profileUrl:string|null=null;
   if(requiresLink){
    if(!supplied)return json({error:"Enter the profile link first."},400);
    let candidate=identifier;
    if(!candidate){try{const u=new URL(supplied);const parts=u.pathname.split("/").filter(Boolean);let v=parts.pop()||"";if(platform==="facebook"&&v.toLowerCase()==="profile.php")v=u.searchParams.get("id")||"";candidate=decodeURIComponent(v).replace(/^@+/,"");}catch{}}
    if(!profileLinkIsValid(platform,supplied,candidate))return json({error:"Enter a valid profile link for this platform."},400);
    profileUrl=supplied;
   }else{
    if(identifier.length<2||identifier.length>120||/\\s/.test(identifier))return json({error:"Enter a valid username."},400);
    profileUrl=profileUrlFor(platform,identifier);
   }
   if(!profileUrl)return json({profile_url:null,avatar_url:null,preview_available:false,message:"This platform does not provide a public profile URL preview."});
   const check=await inspectPublicProfile(platform,identifier,profileUrl);
   return json({profile_url:profileUrl,avatar_url:check.avatar_url||null,preview_available:true,profile_status:check.status,checked_at:check.checked_at});
  }
  if(action==="register_username"){
   const platform=String(b.platform||"").toLowerCase();
   if(!socialPlatforms.has(platform))return json({error:"Choose a supported social or app platform."},400);
   const entered=String(b.identifier||"").trim().replace(/^@+/,"");
   const proofType=String(b.proof_type||"username");
   const websiteUrl=String(b.profile_url||"").trim();
   const gmail=String(b.website_email||(proofType==="gmail"?entered:"")).trim().toLowerCase();
   const isGmailProof=proofType==="gmail"||proofType==="website"||platform==="website";
   if(isGmailProof&&!/^[a-z0-9._%+-]+@gmail\.com$/i.test(gmail))return json({error:"Enter a valid Gmail address ending in @gmail.com."},400);
   if(!isGmailProof&&(entered.length<2||entered.length>120||/\s/.test(entered)))return json({error:"Enter a valid username or account handle without spaces."},400);
   const domain=platform==="website"?domainOf(websiteUrl):null;
   if(platform==="website"&&!domain)return json({error:"Enter a valid secure HTTPS website URL."},400);
   const requiresProfileLink=new Set(["audiomack","boomplay","facebook","linkedin","quora","spotify"]).has(platform);
   if(requiresProfileLink&&!profileLinkIsValid(platform,websiteUrl,entered))return json({error:"A valid "+platform+" profile link matching the submitted account name is required."},400);
   if(proofType==="profile_link"&&!requiresProfileLink)return json({error:"This platform uses username verification, not profile-link verification."},400);
   if(platform==="website"){try{const u=new URL(websiteUrl);if(u.protocol!=="https:"||u.username||u.password)throw new Error();}catch{return json({error:"Enter a valid secure HTTPS website link."},400);}}
   const normalized=platform==="website"?"website:"+domain:entered.toLowerCase();
   const username=platform==="website"?domain:entered;
   const publicProfileUrl=platform==="website"?websiteUrl:(websiteUrl||profileUrlFor(platform,entered));
   const initialProfileCheck=isGmailProof?{status:"not_applicable",checked_at:new Date().toISOString(),reason:"Gmail proof is checked by its separate Gmail verification flow."}:await inspectPublicProfile(platform,entered,publicProfileUrl);
   // A failed/blocked public-profile fetch is not proof of fraud. Continue to screenshot OCR;
   // if the exact username is visible, retain the evidence for admin review instead of rejecting it.
   const {data:rows,error:rowsError}=await admin.from("social_accounts").select("id,user_id,platform,username,normalized_identifier,verification_status,reverify_required,verification_details").eq("platform",platform);
   if(rowsError)throw rowsError;
   const existing=(rows||[]).find((r:any)=>String(r.normalized_identifier||r.username||"").replace(/^@+/,"").toLowerCase()===normalized);
   if(existing&&existing.user_id!==uid)return json({error:"This username is already linked to another NAIJA TASK account. It cannot be registered twice.",code:"ACCOUNT_CLAIM_REVIEW_REQUIRED"},409);
   if(existing&&existing.user_id===uid&&existing.verification_status==="verified"&&!existing.reverify_required){
    const unusedPath=String(b.proof_path||"").trim(),ownPrefix=uid+"/social-account-verification/"+platform+"/";
    if(unusedPath.startsWith(ownPrefix)&&!unusedPath.includes(".."))await admin.storage.from("task-proofs").remove([unusedPath]);
    return json({already_saved:true,verified:true,message:"This username is already verified. No new picture or repeat verification is needed unless the username changes."});
   }
   const proofPath=String(b.proof_path||"").trim(),prefix=uid+"/social-account-verification/"+platform+"/";
   if(!proofPath)return json({error:"Upload one clear profile picture showing this username to verify a new or changed account.",code:"PROFILE_PROOF_REQUIRED"},400);
   if(!proofPath.startsWith(prefix)||proofPath.length>500||proofPath.includes(".."))return json({error:"The profile picture proof path is invalid. Upload the picture again."},400);
   const parts=proofPath.split("/"),fileName=parts.pop()||"",folder=parts.join("/");
   const {data:files,error:storageError}=await admin.storage.from("task-proofs").list(folder,{search:fileName,limit:10});
   if(storageError)throw storageError;
   const proof=(files||[]).find((f:any)=>f.name===fileName),mime=String(proof?.metadata?.mimetype||"").toLowerCase(),size=Number(proof?.metadata?.size||0);
   if(!proof||!mime.startsWith("image/")||size<=0||size>5*1024*1024)return json({error:"The uploaded profile picture could not be confirmed. Upload a JPG, PNG or WebP picture under 5 MB again."},400);
   let ocrResult:any={matched:false,extracted:"",provider:"ocr.space",checked_at:new Date().toISOString()};
   try{ocrResult=await readProfileProofUsername(admin,proofPath,mime,fileName,entered);}
   catch(e){console.error("social proof OCR",e);return json({error:e instanceof Error?e.message:"The username could not be read. Upload a clearer profile picture."},422);}
   if(!ocrResult.matched)return json({error:"The username reader could not find the exact submitted username in this picture. Upload a clear profile screenshot where the username is visible.",code:"USERNAME_IMAGE_MISMATCH",ocr_checked:true},422);
   const blockedProfileStatus=["private","suspended","changed"].includes(String(initialProfileCheck.status||"unknown").toLowerCase());
   if(platform!=="website"&&blockedProfileStatus)return json({error:"This profile is "+String(initialProfileCheck.status)+". Make the profile eligible and submit a current screenshot before verification.",code:"PROFILE_NOT_ELIGIBLE",profile_status:initialProfileCheck.status},422);
   // OCR confirms only that the screenshot contains the claimed username.
   // A social account is auto-approved only when the public profile endpoint
   // independently confirms the exact username and public profile state.
   // Unknown, blocked, or unsupported profile checks remain pending review.
   const manualReview=platform==="website" || initialProfileCheck.status!=="public";
   if(existing&&existing.user_id===uid){
    const now=new Date().toISOString();
    const details={...(existing.verification_details||{}),user_removed:false,user_removed_at:null,proof_deleted_at:null,proof_deleted_by_owner:false,task_proof_registration:false,social_ownership_proof:true,proof_type:proofType,proof_bucket:"task-proofs",proof_path:proofPath,proof_uploaded_at:now,submitted_gmail:isGmailProof?gmail:null,website_url:platform==="website"?websiteUrl:null,submitted_profile_url:websiteUrl||null,ownership_confirmed:false,profile_proof_verified:!manualReview,...(!manualReview?{profile_proof_verified_at:now}:{}),profile_identity_match_confirmed:initialProfileCheck.status==="public",verification_hold_reason:manualReview?(platform==="website"?"Website ownership requires Gmail confirmation.":"Public profile access and exact identity could not be independently confirmed.") : null,review_method:manualReview?(platform==="website"?"website_gmail_ownership_pending":"profile_access_manual_review"):"profile_picture_public_identity_auto",profile_picture_auto_approved:!manualReview,profile_picture_approved_at:manualReview?null:now,ocr_username_match:ocrResult.matched,ocr_checked_at:ocrResult.checked_at,ocr_provider:ocrResult.provider,public_profile_check:initialProfileCheck,profile_avatar_url:initialProfileCheck.avatar_url||null,public_profile_checked_at:initialProfileCheck.checked_at};
    const {error}=await admin.from("social_accounts").update({username,profile_url:publicProfileUrl||null,website_domain:domain,verification_status:manualReview?"pending":"verified",verification_method:"manual",verified_at:manualReview?null:now,ownership_verified_at:manualReview?null:null,last_checked_at:now,reverify_required:false,verification_details:details,updated_at:now}).eq("id",existing.id).eq("user_id",uid);
    if(error)throw error;
    await admin.from("social_account_events").insert({user_id:uid,social_account_id:existing.id,platform,event_type:"profile_picture_username_verified",old_identifier:normalized,new_identifier:normalized,details:{proof_path:proofPath,ocr_username_match:true,proof_verified_at:now,proof_type:proofType,live_profile_status:initialProfileCheck.status}});
    return json(manualReview?{submitted:true,verified:false,approved:false,pending:true,profile_status:initialProfileCheck.status,message:platform==="website"?"Your website screenshot was received. Complete the separate Gmail verification to finish website verification.":"Your username screenshot matched, but public profile access or identity could not be confirmed. Your account remains pending review; it is not approved for task verification yet."}:{submitted:true,verified:true,approved:true,pending:false,profile_status:initialProfileCheck.status,message:"Your username screenshot matched and the public profile identity was confirmed. Your social profile is approved."});
   }
   // Keep existing verified usernames intact. A member may own multiple
   // distinct accounts on the same platform; the unique platform/account key
   // prevents another member from registering the same social identity.
   const now=new Date().toISOString();
   const profileUrl=publicProfileUrl;
   const details={task_proof_registration:false,social_ownership_proof:true,proof_type:proofType,proof_bucket:"task-proofs",proof_path:proofPath,proof_uploaded_at:now,submitted_gmail:isGmailProof?gmail:null,website_url:platform==="website"?websiteUrl:null,submitted_profile_url:websiteUrl||null,ownership_confirmed:false,profile_proof_verified:!manualReview,...(!manualReview?{profile_proof_verified_at:now}:{}),profile_identity_match_confirmed:initialProfileCheck.status==="public",verification_hold_reason:manualReview?(platform==="website"?"Website ownership requires Gmail confirmation.":"Public profile access and exact identity could not be independently confirmed.") : null,review_method:manualReview?(platform==="website"?"website_gmail_ownership_pending":"profile_access_manual_review"):"profile_picture_public_identity_auto",profile_picture_auto_approved:!manualReview,profile_picture_approved_at:manualReview?null:now,ocr_username_match:ocrResult.matched,ocr_checked_at:ocrResult.checked_at,ocr_provider:ocrResult.provider,public_profile_check:initialProfileCheck,profile_avatar_url:initialProfileCheck.avatar_url||null,public_profile_checked_at:initialProfileCheck.checked_at};
   const {data:account,error:createError}=await admin.from("social_accounts").insert({user_id:uid,platform,platform_user_id:normalized,username,normalized_identifier:normalized,profile_url:profileUrl||null,website_domain:domain,account_type:accountTypes[platform]||"other",verification_method:"manual",verification_status:manualReview?"pending":"verified",verified_at:manualReview?null:now,ownership_verified_at:null,last_checked_at:now,reverify_required:false,verification_details:details}).select("id,platform,username,profile_url,verification_status,verification_method,reverify_required,created_at,updated_at,normalized_identifier,verification_details").single();
   if(createError)throw createError;
   await admin.from("social_account_events").insert({user_id:uid,social_account_id:account.id,platform,event_type:"profile_picture_username_verified",new_identifier:normalized,details:{proof_path:proofPath,ocr_username_match:true,proof_verified_at:now,live_profile_status:initialProfileCheck.status}});
   return json({account,submitted:true,verified:!manualReview,approved:!manualReview,pending:manualReview,profile_status:initialProfileCheck.status,message:manualReview?(platform==="website"?"Your website screenshot was received. Complete the separate Gmail verification to finish website verification.":"Your username screenshot matched, but public profile access or identity could not be confirmed. Your account remains pending review; it is not approved for task verification yet."):"Your username screenshot matched and the public profile identity was confirmed. Your social profile is approved."});
  }
  if(action==="recheck_profile_proof"){
   const accountId=String(b.account_id||"");
   const {data:a,error:aError}=await admin.from("social_accounts").select("id,user_id,platform,username,verification_status,reverify_required,verification_details").eq("id",accountId).eq("user_id",uid).maybeSingle();
   if(aError)throw aError;
   if(!a)return json({error:"Social account not found."},404);
   if(a.platform==="website"||a.verification_status!=="pending"||a.reverify_required)return json({error:"Only a pending social account can have its saved picture rechecked."},409);
   const details=a.verification_details||{};
   const proofPath=String(details.proof_path||"");
   const prefix=uid+"/social-account-verification/"+a.platform+"/";
   if(!proofPath||!proofPath.startsWith(prefix)||proofPath.includes(".."))return json({error:"The saved profile picture is missing or invalid. Please contact support."},422);
   const parts=proofPath.split("/"),fileName=parts.pop()||"",folder=parts.join("/");
   const {data:files,error:fileError}=await admin.storage.from("task-proofs").list(folder,{search:fileName,limit:10});
   if(fileError)throw fileError;
   const file=(files||[]).find((f:any)=>f.name===fileName),mime=String(file?.metadata?.mimetype||"").toLowerCase(),size=Number(file?.metadata?.size||0);
   if(!file||!mime.startsWith("image/")||size<=0||size>5*1024*1024)return json({error:"The saved picture cannot be read. Please upload a new clear JPG, PNG or WebP picture."},422);
   const ocr=await readProfileProofUsername(admin,proofPath,mime,fileName,String(a.username||""));
   const now=new Date().toISOString();
   const next={...details,ocr_username_match:ocr.matched,ocr_checked_at:now,ocr_provider:ocr.provider,review_method:"profile_picture_admin_review"};
   const {error:updateError}=await admin.from("social_accounts").update({verification_details:next,last_checked_at:now,updated_at:now}).eq("id",a.id).eq("user_id",uid);
   if(updateError)throw updateError;
   await admin.from("social_account_events").insert({user_id:uid,social_account_id:a.id,platform:a.platform,event_type:"profile_picture_ocr_rechecked",details:{ocr_username_match:ocr.matched,ocr_provider:ocr.provider,checked_at:now}});
   return json({checked:true,username_match:ocr.matched,provider:ocr.provider,checked_at:now,message:ocr.matched?"The saved picture clearly contains the submitted username. The account remains pending its ownership review.":"The saved picture did not show a readable exact match for the submitted username. Upload a clearer picture."});
  }
  if(action==="refresh_profile_avatars"){
   const {data:accounts,error:accountsError}=await admin.from("social_accounts").select("id,user_id,platform,username,profile_url,verification_details,normalized_identifier").eq("user_id",uid).neq("platform","website").not("verification_status","in","(rejected,revoked,failed)");
   if(accountsError)throw accountsError;
   const results:any[]=[];
   for(let i=0;i<(accounts||[]).length;i+=6){
    const batch=accounts!.slice(i,i+6);
    const checked=await Promise.all(batch.map(async(account:any)=>{
     const details=account.verification_details||{},previous=details.public_profile_check||null;
     const check=await inspectPublicProfile(account.platform,account.username,account.profile_url||profileUrlFor(account.platform,account.username));
     const now=check.checked_at||new Date().toISOString(),health=assessAccountHealth(check,details);
     const alertKey=health.revoke?[account.id,"social-health",check.status,health.unavailableFirstSeenAt||now].join(":"):null;
     const shouldAlert=!!alertKey&&details.health_alerted_for!==alertKey;
     const nextDetails={...details,public_profile_check:check,public_profile_checked_at:now,unavailable_check_count:health.unavailableCount,unavailable_first_seen_at:health.unavailableFirstSeenAt,unavailable_last_seen_at:health.unavailableLastSeenAt,...(health.revoke?{profile_proof_verified:false,profile_picture_auto_approved:false,verification_status_reason:"The platform explicitly reported an invalid profile state: "+check.status,...(shouldAlert?{health_alerted_for:alertKey}:{})}:{}),...(check.status==="public"?{unavailable_check_count:0,unavailable_first_seen_at:null,unavailable_last_seen_at:null,health_alerted_for:null}:{}),...(check.avatar_url?{profile_avatar_url:check.avatar_url}:{})};
     const patch={verification_details:nextDetails,last_checked_at:now,updated_at:now,...(health.revoke?{verification_status:"revoked",reverify_required:true,verified_at:null}:{})};
     const {error:updateError}=await admin.from("social_accounts").update(patch).eq("id",account.id).eq("user_id",uid);if(updateError)throw updateError;
     if(health.revoke&&shouldAlert)await notifyAccountHealth(admin,account,check.status,alertKey!);
     if(health.revoke||previous?.status!==check.status){
      const eventType=check.status==="private"?"account_became_private":check.status==="locked"?"account_locked_detected":check.status==="unavailable"?(health.unavailableConfirmed?"account_unavailable_confirmed":"account_unavailable_detected"):check.status==="suspended"?"account_suspended_or_deactivated":check.status==="changed"?"account_username_changed":check.status==="public"?"account_public_status_confirmed":"account_status_unknown";
      const {error:eventError}=await admin.from("social_account_events").insert({user_id:uid,social_account_id:account.id,platform:account.platform,event_type:eventType,old_identifier:account.normalized_identifier||account.username,new_identifier:(check as any).detected_username||account.username,details:{source:"user_requested_profile_refresh",previous_status:previous?.status||null,unavailable_confirmation_count:health.unavailableCount,check}});if(eventError)throw eventError;
     }
     return {account_id:account.id,platform:account.platform,avatar_found:!!check.avatar_url,status:check.status,needs_reverification:health.revoke,unavailable_confirmation_count:health.unavailableCount};
    }));results.push(...checked);
   }
   return json({ok:true,checked:results.length,avatars_found:results.filter(x=>x.avatar_found).length,results,checked_at:new Date().toISOString()});
  }
  if(action==="remove_username"){
   const accountId=String(b.account_id||"").trim();
   if(!/^[0-9a-f-]{36}$/i.test(accountId))return json({error:"Choose a valid saved username to remove."},400);
   const {data:account,error:accountError}=await admin.from("social_accounts").select("id,user_id,platform,username,verification_details").eq("id",accountId).eq("user_id",uid).maybeSingle();
   if(accountError)throw accountError;
   if(!account)return json({error:"That saved username was not found. Refresh your accounts and try again."},404);
   const now=new Date().toISOString();
   const oldDetails=account.verification_details||{};
   const proofPath=String(oldDetails.proof_path||"");
   // Only remove this user's own profile-proof object from the dedicated proof bucket.
   const proofPrefix=uid+"/social-account-verification/"+String(account.platform||"")+"/";
   if(proofPath){
    if(!proofPath.startsWith(proofPrefix)||proofPath.includes(".."))return json({error:"The saved screenshot reference is invalid. Contact support before removing this account."},409);
    const {error:storageError}=await admin.storage.from("task-proofs").remove([proofPath]);
    if(storageError)throw storageError;
   }
   const details={...oldDetails,user_removed:true,user_removed_at:now,profile_proof_verified:false,profile_picture_auto_approved:false,proof_path:null,proof_bucket:null,proof_deleted_at:proofPath?now:null,proof_deleted_by_owner:true,proof_uploaded_at:null,profile_proof_verified_at:null,profile_picture_approved_at:null,ocr_username_match:false,removal_reason:"Removed by account owner"};
   const {error:updateError}=await admin.from("social_accounts").update({verification_status:"revoked",reverify_required:true,verified_at:null,ownership_verified_at:null,verification_details:details,updated_at:now}).eq("id",account.id).eq("user_id",uid);
   if(updateError)throw updateError;
   await admin.from("social_account_events").insert({user_id:uid,social_account_id:account.id,platform:account.platform,event_type:"username_and_profile_proof_removed",old_identifier:account.username,details:{removed_at:now,proof_file_deleted:!!proofPath}});
   return json({ok:true,removed:true,proof_deleted:!!proofPath,account_id:account.id,message:"The username and its saved screenshot proof have been deleted. Historical task submissions and payment records remain unchanged."});
  }
  if(action==="list"){
   const {data:accounts,error}=await admin.from("social_accounts").select("id,platform,username,profile_url,account_type,verification_method,verification_status,verified_at,ownership_verified_at,reverify_required,website_domain,verification_details,created_at,updated_at,normalized_identifier").eq("user_id",uid).order("created_at",{ascending:false});
   if(error)throw error;
   const {data:challenges,error:challengeError}=await admin.from("social_verification_challenges").select("id,platform,expected_username,challenge_token,verification_method,expires_at,consumed_at").eq("user_id",uid).is("consumed_at",null).order("created_at",{ascending:false});
   if(challengeError)throw challengeError;
   // Account listing must never wait for external social-network requests.
// The scheduled monitor handles public-profile checks independently.
   // Clean up screenshots left by the earlier soft-delete implementation.
   // Only remove proofs on already-removed rows and within this user's own platform folder.
   for(const a of (accounts||[])){
    const details=a.verification_details||{};
    const stalePath=String(details.proof_path||"");
    if(details.user_removed===true&&stalePath){
     const prefix=uid+"/social-account-verification/"+String(a.platform||"")+"/";
     if(stalePath.startsWith(prefix)&&!stalePath.includes("..")){
      const {error:removeError}=await admin.storage.from("task-proofs").remove([stalePath]);
      if(!removeError){
       const cleaned={...details,proof_path:null,proof_bucket:null,proof_deleted_at:details.proof_deleted_at||new Date().toISOString(),proof_deleted_by_owner:true,profile_proof_verified:false,profile_picture_auto_approved:false,proof_uploaded_at:null};
       const {error:cleanError}=await admin.from("social_accounts").update({verification_details:cleaned,updated_at:new Date().toISOString()}).eq("id",a.id).eq("user_id",uid);
       if(!cleanError)a.verification_details=cleaned;
      }
     }
    }
   }
   const mapped=(accounts||[]).map((a:any)=>{const c=(challenges||[]).find((x:any)=>x.platform===a.platform&&x.expected_username===a.normalized_identifier);return {...a,challenge_token:c?.challenge_token||null,challenge_id:c?.id||null,challenge_expires_at:c?.expires_at||null};});
   return json({accounts:mapped,claims:[],monitoring:{checked:0,check_interval_minutes:15,monitor_cycle_minutes:2,per_run_limit:20,max_parallel:5}});
  }
  if(action==="create"){
   const platform=String(b.platform||"").toLowerCase();
   if(platform!=="website")return json({error:"Social verification uses username and profile picture proof. Use the social account form."},410);
   const profileUrl=String(b.profile_url||b.identifier||"").trim(),websiteEmail=String(b.website_email||"").trim().toLowerCase();
   const domain=domainOf(profileUrl);
   if(!domain)return json({error:"Enter a valid secure HTTPS website URL."},400);
   if(!/^[a-z0-9._%+-]+@gmail\.com$/i.test(websiteEmail))return json({error:"Enter a valid Gmail address ending in @gmail.com."},400);
   const apiKey=Deno.env.get("RESEND_API_KEY"),from=Deno.env.get("NAIJATASK_FROM_EMAIL");if(!apiKey||!from)return json({error:"Gmail verification email is not configured yet. Contact support."},503);
   const identity=domain+new URL(profileUrl).pathname.toLowerCase().replace(/\/+$/,""),normalized="website:"+identity;
   const {data:matches,error:matchError}=await admin.from("social_accounts").select("id,user_id,verification_status,ownership_verified_at,verification_details").eq("platform","website").eq("normalized_identifier",normalized).limit(1);
   if(matchError)throw matchError;
   const existing=(matches||[])[0]||null;
   if(existing&&existing.user_id!==uid)return json({error:"This website is already linked to another NAIJA TASK account. Contact support if you believe this is a mistake.",code:"ACCOUNT_CLAIM_REVIEW_REQUIRED"},409);
   if(existing&&existing.verification_status==="verified"&&existing.ownership_verified_at&&!existing.reverify_required)return json({already_saved:true,verified:true,message:"This website is already verified on your account. No new request is needed."});
   const code=String(100000+(crypto.getRandomValues(new Uint32Array(1))[0]%900000)),hash=await sha256(code+uid+key),now=new Date().toISOString();
   await admin.from("social_verification_challenges").update({consumed_at:now}).eq("user_id",uid).eq("platform","website").eq("expected_username",normalized).is("consumed_at",null);
   const accountPayload={user_id:uid,platform:"website",platform_user_id:normalized,username:domain,normalized_identifier:normalized,profile_url:new URL(profileUrl).toString(),website_domain:domain,account_type:"website",verification_method:"email_otp",verification_status:"pending",verified_at:null,ownership_verified_at:null,last_checked_at:null,reverify_required:false,verification_details:{website_url:new URL(profileUrl).toString(),website_email:websiteEmail,gmail_verified:false,gmail_verified_at:null}};
   let account:any;
   if(existing){
    const {data:updated,error:updateError}=await admin.from("social_accounts").update(accountPayload).eq("id",existing.id).eq("user_id",uid).select("id,platform,username,profile_url,verification_method,verification_status,verification_details").single();
    if(updateError)throw updateError;account=updated;
   }else{
    const {data:created,error:createError}=await admin.from("social_accounts").insert(accountPayload).select("id,platform,username,profile_url,verification_method,verification_status,verification_details").single();
    if(createError)throw createError;account=created;
   }
   const {data:challenge,error:challengeError}=await admin.from("social_verification_challenges").insert({user_id:uid,platform:"website",expected_username:normalized,challenge_hash:hash,expires_at:new Date(Date.now()+15*60*1000).toISOString(),attempts:0,verification_method:"email_otp",expected_domain:domain,target_url:new URL(profileUrl).toString()}).select("id").single();
   if(challengeError)throw challengeError;
   const sent=await sendWebsiteOtp(websiteEmail,code);if(!sent)return json({error:"We could not send the Gmail verification email. You can safely submit the same website again to request a fresh code."},502);
   return json({account,challenge_id:challenge.id,method:"email_otp",gmail_already_verified:false,challenge_token:null,message:"Website verification code sent. Confirm the code, then the website will enter Admin review."});
  }
  if(action==="verify_email"){
   const accountId=String(b.account_id||""),otp=String(b.otp||"").trim();
   if(!/^\d{6}$/.test(otp))return json({error:"Enter the 6-digit Gmail verification code."},400);
   const {data:account,error:accountError}=await admin.from("social_accounts").select("id,platform,normalized_identifier,verification_details,verification_status").eq("id",accountId).eq("user_id",uid).eq("platform","website").maybeSingle();
   if(accountError)throw accountError;if(!account)return json({error:"Website verification request not found."},404);
   const {data:challenges,error:challengeError}=await admin.from("social_verification_challenges").select("id,challenge_hash,expires_at,attempts").eq("user_id",uid).eq("platform","website").eq("expected_username",account.normalized_identifier).eq("verification_method","email_otp").is("consumed_at",null).order("created_at",{ascending:false}).limit(1);
   if(challengeError)throw challengeError;const ch=challenges?.[0];
   if(!ch||new Date(ch.expires_at).getTime()<Date.now())return json({error:"The Gmail code has expired. Start the same website verification request again to receive a fresh code."},400);
   if((ch.attempts||0)>=5)return json({error:"Too many incorrect code attempts. Start the same website verification request again to receive a fresh code."},429);
   if(await sha256(otp+uid+key)!==ch.challenge_hash){
    const attempts=(ch.attempts||0)+1;
    await admin.from("social_verification_challenges").update({attempts,...(attempts>=5?{consumed_at:new Date().toISOString()}:{})}).eq("id",ch.id);
    return json({error:attempts>=5?"Too many incorrect attempts. Start the same website verification request again to receive a fresh code.":"The Gmail verification code is incorrect. "+(5-attempts)+" attempt(s) remaining."},attempts>=5?429:400);
   }
   const now=new Date().toISOString();await admin.from("social_verification_challenges").update({verified_at:now,consumed_at:now}).eq("id",ch.id);
   const details={...(account.verification_details||{}),gmail_verified:true,gmail_verified_at:now};
   await admin.from("social_accounts").update({verification_details:details,last_checked_at:now,updated_at:now}).eq("id",account.id).eq("user_id",uid);
   await admin.from("social_account_events").insert({user_id:uid,social_account_id:account.id,platform:"website",event_type:"gmail_verified",details:{verified_at:now}});
   return json({verified:true,message:"Gmail address confirmed. Website ownership remains subject to the separate review."});
  }
  if(action==="request_review"){
   const accountId=String(b.account_id||"");
   const {data:a,error}=await admin.from("social_accounts").select("id,platform,username,verification_status,reverify_required,verification_details").eq("id",accountId).eq("user_id",uid).maybeSingle();
   if(error)throw error;if(!a)return json({error:"Account not found."},404);
   if(a.verification_status!=="pending"||a.reverify_required)return json({error:"This account is not awaiting review."},409);
   await admin.from("social_account_events").insert({user_id:uid,social_account_id:a.id,platform:a.platform,event_type:"manual_review_requested",new_identifier:a.username,details:{requested_by:uid}});
   return json({submitted:true,message:"Your website ownership review request has been submitted."});
  }
  if(action==="verify_bio"||action==="verify_dns")return json({error:"This verification method has been retired. Social accounts use username and one profile picture proof; website verification uses Gmail confirmation."},410);
  return json({error:"Unsupported action."},400);
 }catch(e){console.error("social-account-verification",e);return json({error:"We could not complete that request. Please try again or contact support."},500);}
});