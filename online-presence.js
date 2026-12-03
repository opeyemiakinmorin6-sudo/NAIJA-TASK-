(() => {
"use strict";
/* Dashboard-only shortcut: social verification stays visible in the main header. */
const page=(location.pathname.split("/").pop()||"").toLowerCase();
if(page==="dashboard.html"){
  const actions=document.querySelector("header.topbar .top-actions");
  if(actions&&!actions.querySelector(".nt-header-verify")){
    const verify=document.createElement("a");
    verify.className="nt-header-verify";
    verify.href="social-accounts.html";
    verify.textContent="🛡️ Verify";
    verify.setAttribute("aria-label","Open social account verification");
    verify.title="Register or update the social account used for tasks";
    const menu=actions.querySelector('a[href="more.html"]');
    if(menu)actions.insertBefore(verify,menu);else actions.appendChild(verify);
  }
}
(async()=>{
  if(!window.supabase?.createClient)return;
  const db=window.supabase.createClient("https://jwakveeiynpakunwjzkj.supabase.co","sb_publishable_iT-y7ZOr_7g_SOx6ZPzR2A_ZjjnLZ6D");
  const auth=await db.auth.getUser();
  const user=auth.data?.user;
  if(auth.error||!user)return;
  const pref=await db.from("member_presence_settings").select("show_online").eq("user_id",user.id).maybeSingle();
  const showOnline=!pref.error && pref.data?.show_online!==false;
  const profile=await db.from("profiles").select("full_name").eq("id",user.id).maybeSingle();
  const name=profile.data?.full_name||user.user_metadata?.full_name||"NAIJA TASK member";
  const channel=db.channel("nt-global-online",{config:{presence:{key:user.id+":"+Math.random().toString(36).slice(2,8)}}});
  const track=()=>channel.track({user_id:user.id,name,active_area:document.title||"NAIJA TASK",active_room:null,online_at:new Date().toISOString()});
  channel.subscribe(async status=>{if(status==="SUBSCRIBED"&&showOnline&&document.visibilityState==="visible")await track();});
  document.addEventListener("visibilitychange",async()=>{
    if(document.visibilityState==="visible"){if(showOnline&&channel.state==="joined")await track();}
    else await channel.untrack();
  });
  window.addEventListener("beforeunload",()=>channel.untrack());
  window.addEventListener("pagehide",()=>channel.untrack());
})().catch(error=>console.warn("NAIJA TASK online presence unavailable:",error));
})();