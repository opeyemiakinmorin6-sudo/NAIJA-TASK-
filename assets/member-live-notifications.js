/* NAIJA TASK live member notifications for Tasker and Poster dashboards. */
(function(){
"use strict";
if(window.__ntMemberLiveStarted||!window.supabase?.createClient)return;window.__ntMemberLiveStarted=true;
const db=window.supabase.createClient("https://jwakveeiynpakunwjzkj.supabase.co","sb_publishable_iT-y7ZOr_7g_SOx6ZPzR2A_ZjjnLZ6D");
let user=null,channel=null,rows=[],open=false,pushRegistered=false;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const urlFor=t=>{t=String(t||"").toLowerCase();if(t==="available_task"||t==="task_slots_added")return"/dashboard.html#availableTasksSection";if(t.indexOf("poster_")===0)return"/poster-dashboard.html#posterProofList";if(t.indexOf("market")===0)return"/marketplace.html";if(/wallet|withdraw|deposit/.test(t))return"/wallet.html";return"/notifications.html";};
const style=document.createElement("style");style.textContent=`
#ntMemberBell{position:fixed;right:15px;bottom:calc(82px + env(safe-area-inset-bottom));z-index:9998;width:52px;height:52px;border:0;border-radius:50%;background:#087f36;color:white;box-shadow:0 6px 22px #064d2545;font-size:23px;cursor:pointer}
#ntMemberBell b{position:absolute;right:-3px;top:-4px;min-width:19px;height:19px;padding:0 5px;border-radius:12px;background:#d52f3b;color:white;font:800 10px/19px Arial;border:2px solid white;display:none}
#ntMemberPanel{position:fixed;right:12px;bottom:calc(143px + env(safe-area-inset-bottom));z-index:9999;width:min(370px,calc(100vw - 24px));max-height:65vh;overflow:auto;background:#fff;border:1px solid #dce9de;border-radius:15px;box-shadow:0 15px 48px #102f1b30;display:none;color:#173326;font:14px/1.45 Arial}
#ntMemberPanel.open{display:block;animation:ntMemberIn .18s ease-out}
#ntMemberPanel header{position:sticky;top:0;background:#087f36;color:white;padding:13px 15px;display:flex;justify-content:space-between;align-items:center;z-index:1}
#ntMemberPanel header button,#ntMemberPanel .nt-tools button{border:0;border-radius:8px;padding:7px 9px;font-size:11px;font-weight:800}
#ntMemberPanel header button{background:#ffffff20;color:white;border:1px solid #ffffff55}
#ntMemberPanel .nt-tools{padding:9px 12px;border-bottom:1px solid #e7eee8;display:flex;justify-content:space-between;align-items:center;gap:8px}
#ntMemberPanel .nt-tools button{background:#edf6ef;color:#075d2c}
#ntMemberPanel .nt-row{display:block;padding:12px 14px;border-bottom:1px solid #edf1ed;color:inherit;text-decoration:none}
#ntMemberPanel .nt-row.unread{background:#f2faf3}
#ntMemberPanel .nt-row strong{display:block;font-size:13px;margin-bottom:4px}
#ntMemberPanel .nt-row p{margin:0;color:#5d7063;font-size:12px}
#ntMemberPanel .nt-row small{display:block;color:#829087;font-size:10px;margin-top:6px}
#ntMemberPanel .nt-empty{padding:24px 15px;text-align:center;color:#708176;font-size:12px}
#ntMemberToast{position:fixed;top:calc(75px + env(safe-area-inset-top));left:50%;transform:translate(-50%,-12px);z-index:10000;width:min(430px,calc(100vw - 24px));background:#fff;border:1px solid #dce9de;border-left:5px solid #087f36;border-radius:13px;box-shadow:0 12px 35px #102f1b30;padding:12px 14px;display:none;color:#173326;font:14px/1.4 Arial}
#ntMemberToast.show{display:block;animation:ntMemberToastIn .2s ease-out forwards}
#ntMemberToast strong{display:block;font-size:13px;margin-bottom:3px}#ntMemberToast p{margin:0;color:#607166;font-size:12px}
#ntMemberToast button{margin-top:8px;border:0;background:#eaf5ec;color:#075d2c;padding:7px 10px;border-radius:8px;font-size:11px;font-weight:800}
@keyframes ntMemberIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}@keyframes ntMemberToastIn{to{transform:translate(-50%,0)}}
@media(max-width:420px){#ntMemberBell{right:12px;bottom:calc(78px + env(safe-area-inset-bottom));width:49px;height:49px}#ntMemberPanel{bottom:calc(137px + env(safe-area-inset-bottom))}}
@media(prefers-reduced-motion:reduce){#ntMemberPanel.open,#ntMemberToast.show{animation:none}}
#ntMemberPushPrompt{display:flex;align-items:center;gap:11px;margin:0 0 13px;padding:10px 12px;border:1px solid #d2e9d8;border-left:4px solid #087f36;border-radius:12px;background:#f3faf4;color:#173326;font:inherit}
#ntMemberPushPrompt .nt-push-symbol{width:34px;height:34px;flex:0 0 34px;display:grid;place-items:center;border-radius:10px;background:#dff1e3;font-size:18px}
#ntMemberPushPrompt .nt-push-copy{flex:1;min-width:0}
#ntMemberPushPrompt .nt-push-head{margin:0 0 2px;font-size:13px;font-weight:900;color:#075d2c}
#ntMemberPushPrompt p{margin:0;color:#526c5a;font-size:11px;line-height:1.4}
#ntMemberPushPrompt .nt-push-actions{display:flex;align-items:center;gap:7px;flex:0 0 auto}
#ntMemberPushPrompt .nt-push-enable{min-height:36px;padding:8px 12px;border:0;border-radius:9px;background:#087f36;color:#fff;font-size:12px;font-weight:900;white-space:nowrap;cursor:pointer}
#ntMemberPushPrompt .nt-push-dismiss{width:30px;height:30px;padding:0;border:0;border-radius:8px;background:transparent;color:#557060;font-size:21px;line-height:1;cursor:pointer}
#ntMemberPushPrompt .nt-push-foot{display:none}
#ntMemberPushPrompt .nt-push-status{margin-top:3px;color:#41634b;font-size:10px;line-height:1.35}
#ntMemberPushPrompt.nt-push-enabled{background:#edf8ef;border-left-color:#27934b}
#ntMemberPushPrompt.nt-push-enabled .nt-push-copy{flex:1}
#ntMemberPushPrompt.nt-push-enabled .nt-push-head{margin:0;font-size:12px}
@media(max-width:520px){#ntMemberPushPrompt{gap:8px;padding:9px}#ntMemberPushPrompt .nt-push-symbol{width:30px;height:30px;flex-basis:30px}#ntMemberPushPrompt .nt-push-enable{min-height:34px;padding:7px 9px;font-size:11px}#ntMemberPushPrompt .nt-push-dismiss{width:25px;height:28px}}
@media(max-width:360px){#ntMemberPushPrompt{flex-wrap:wrap}#ntMemberPushPrompt .nt-push-copy{min-width:calc(100% - 42px)}#ntMemberPushPrompt .nt-push-actions{margin-left:38px}}
`;document.head.appendChild(style);
const bell=document.createElement("button");bell.id="ntMemberBell";bell.type="button";bell.setAttribute("aria-label","Open notifications");bell.innerHTML='🔔<b id="ntMemberCount"></b>';
const panel=document.createElement("section");panel.id="ntMemberPanel";panel.setAttribute("aria-label","Live notifications");
const toast=document.createElement("div");toast.id="ntMemberToast";toast.setAttribute("role","status");toast.setAttribute("aria-live","polite");document.body.append(bell,panel,toast);
function count(){const n=rows.filter(x=>!x.is_read).length,b=document.getElementById("ntMemberCount");b.textContent=n>99?"99+":String(n);b.style.display=n?"block":"none";bell.setAttribute("aria-label",n?"Notifications, "+n+" unread":"Notifications");}
function render(){const n=rows.filter(x=>!x.is_read).length;panel.innerHTML='<header><strong>NAIJA TASK updates</strong><button id="ntMemberClose">Close</button></header><div class="nt-tools"><span>'+n+' unread · '+rows.length+' recent</span><button id="ntMemberReadAll" '+(!n?"disabled":"")+'>Mark all read</button></div>'+(rows.length?rows.map(x=>'<a class="nt-row '+(!x.is_read?'unread':'')+'" href="'+esc(urlFor(x.type))+'" data-id="'+esc(x.id)+'"><strong>'+esc(x.title)+'</strong><p>'+esc(x.message)+'</p><small>'+esc(new Date(x.created_at).toLocaleString())+'</small></a>').join(""):'<div class="nt-empty">You are all caught up. New tasks and account updates will appear here.</div>')+'<div class="nt-tools"><button id="ntMemberEnable">'+("Notification" in window && Notification.permission==="granted"?"Phone alerts enabled":"Turn on phone notifications")+'</button><small id="ntMemberPermissionStatus">'+("Notification" in window?({granted:"Browser permission is on",denied:"Permission blocked in browser settings",default:"Chrome will ask for permission"}[Notification.permission]||""):"Notifications not supported by this browser")+'</small></div>';
document.getElementById("ntMemberClose").onclick=close;document.getElementById("ntMemberReadAll").onclick=markAll;
document.getElementById("ntMemberEnable").onclick=enable;
panel.querySelectorAll("[data-id]").forEach(a=>a.addEventListener("click",()=>mark(a.dataset.id)));
}
function close(){open=false;panel.classList.remove("open");}
function pop(){open=true;panel.classList.add("open");render();}
bell.onclick=()=>open?close():pop();document.addEventListener("click",e=>{if(open&&!panel.contains(e.target)&&!bell.contains(e.target))close();});
function show(x){toast.innerHTML='<strong>'+esc(x.title||"NAIJA TASK update")+'</strong><p>'+esc(x.message||"You have a new update.")+'</p><button id="ntMemberToastOpen">View update</button>';toast.classList.add("show");document.getElementById("ntMemberToastOpen").onclick=()=>{mark(x.id);location.href=urlFor(x.type);};clearTimeout(window.__ntMemberToastTimer);window.__ntMemberToastTimer=setTimeout(()=>toast.classList.remove("show"),6500);if(navigator.vibrate)navigator.vibrate([100,50,100]);
if(document.hidden&&"Notification"in window&&Notification.permission==="granted"){if(navigator.serviceWorker?.controller)navigator.serviceWorker.ready.then(r=>r.showNotification(x.title||"NAIJA TASK update",{body:x.message||"Open NAIJA TASK to view this update.",icon:"/assets/naija-task-logo.svg",tag:"nt-member-"+x.id,data:{url:urlFor(x.type)}})).catch(()=>{});else try{new Notification(x.title||"NAIJA TASK update",{body:x.message||"Open NAIJA TASK to view this update."});}catch(e){}}
}
async function refresh(){if(!user)return;const q=await db.from("notifications").select("id,title,message,type,is_read,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(30);if(q.error){console.warn("Member notifications:",q.error.message);return;}rows=q.data||[];count();if(open)render();}
async function mark(id){await db.from("notifications").update({is_read:true}).eq("id",id).eq("user_id",user.id);await refresh();}
async function markAll(){await db.from("notifications").update({is_read:true}).eq("user_id",user.id).eq("is_read",false);await refresh();}
function enable(){
  if(!("Notification" in window)){setPermissionMessage("This browser does not support web notifications. Please open NAIJA TASK in Chrome.");return;}
  if(!window.isSecureContext){setPermissionMessage("Notifications require the secure https://naijatask.com.ng address.");return;}
  if(Notification.permission==="denied"){setPermissionMessage("Chrome notifications are blocked for this site. Open Chrome Site settings > Notifications and allow naijatask.com.ng, then return here.");return;}
  if(Notification.permission==="granted"){finishPhoneAlerts();return;}
  // Call requestPermission immediately from the user's tap so Chrome can show its
  // genuine browser-owned permission prompt (not a page-made imitation).
  var permissionRequest=Notification.requestPermission();
  Promise.resolve(permissionRequest).then(function(permission){
    if(permission==="granted")finishPhoneAlerts();
    else if(permission==="denied")setPermissionMessage("You blocked notifications. Change naijatask.com.ng to Allow in Chrome Site settings > Notifications.");
    else setPermissionMessage("Chrome did not grant permission. Tap Turn on phone notifications and choose Allow.");
  }).catch(function(error){console.warn("Notification permission request failed:",error);setPermissionMessage("Chrome could not open its permission prompt. Check this site's notification permission in Chrome settings.");});
}
function setPermissionMessage(message){
  var status=document.getElementById("ntMemberPermissionStatus");
  if(status)status.textContent=message;
  var button=document.getElementById("ntMemberEnable");
  if(button)button.textContent="Try phone notifications again";
  updatePushPrompt(message);
}
function ntBase64UrlToBytes(value){
  var padding="=".repeat((4-value.length%4)%4);
  var base64=(value+padding).replace(/-/g,"+").replace(/_/g,"/");
  var raw=atob(base64), output=new Uint8Array(raw.length);
  for(var i=0;i<raw.length;i++)output[i]=raw.charCodeAt(i);
  return output;
}
async function ntRegisterPush(registration){
  if(!registration.pushManager){
    return {ok:false,message:"This browser allows screen notifications but does not support background push."};
  }
  var subscription=await registration.pushManager.getSubscription();
  if(!subscription){
    subscription=await registration.pushManager.subscribe({
      userVisibleOnly:true,
      applicationServerKey:ntBase64UrlToBytes("BD0zlH2ATRNaNgnXlAxYLHqNJ4kDVBIVbU6Uk9tQwSHCh77j8kmaEOSLGbwEYd9lVqgdQz3Rb6zDacovfV7Raw0")
    });
  }
  var json=subscription.toJSON();
  if(!json.endpoint||!json.keys?.p256dh||!json.keys?.auth){
    throw new Error("The browser returned an incomplete push subscription.");
  }
  var saved=await db.from("nt_push_subscriptions").upsert({
    user_id:user.id,
    endpoint:json.endpoint,
    p256dh:json.keys.p256dh,
    auth:json.keys.auth,
    expiration_time:subscription.expirationTime?new Date(subscription.expirationTime).toISOString():null,
    user_agent:navigator.userAgent
  },{onConflict:"user_id,endpoint"});
  if(saved.error)throw saved.error;
  pushRegistered=true;updatePushPrompt();
  return {ok:true};
}
async function finishPhoneAlerts(){
  var status=document.getElementById("ntMemberPermissionStatus");
  var button=document.getElementById("ntMemberEnable");
  try{
    if(!("serviceWorker" in navigator)){
      if(status)status.textContent="Browser permission is allowed, but this browser does not support service workers for background push.";
      return;
    }
    var registration=await navigator.serviceWorker.register("/service-worker.js");
    await navigator.serviceWorker.ready;
    var pushResult=await ntRegisterPush(registration);
    if(registration.showNotification){
      await registration.showNotification("NAIJA TASK notifications are on",{
        body:pushResult.ok?"Your device is registered for NAIJA TASK alerts, including background push.":"Screen alerts are enabled. "+pushResult.message,
        icon:"/assets/naija-task-logo.svg",
        tag:"nt-member-permission-test",
        renotify:false
      });
    }else if("Notification" in window){
      new Notification("NAIJA TASK notifications are on",{body:"Notifications are enabled for this browser."});
    }
    if(status)status.textContent=pushResult.ok?"Allowed by Chrome. This device is registered for background push alerts.":"Allowed by Chrome. "+pushResult.message;
    if(button)button.textContent=pushResult.ok?"Phone alerts enabled":"Screen alerts enabled";
    updatePushPrompt(pushResult.ok?"Your phone is registered for background alerts.":pushResult.message);
  }catch(error){
    console.warn("Could not register background push:",error);
    if(status)status.textContent="Chrome permission is allowed, but background push setup could not finish: "+(error.message||"Please try again.");
    if(button)button.textContent="Retry phone alerts";
    updatePushPrompt("Permission is allowed, but phone registration needs another try.");
  }
}
async function restorePushRegistration(){if(!("Notification"in window)||Notification.permission!=="granted"||!("serviceWorker"in navigator))return;try{var registration=await navigator.serviceWorker.register("/service-worker.js");await navigator.serviceWorker.ready;var result=await ntRegisterPush(registration);updatePushPrompt(result.ok?"Your phone is registered for background alerts.":result.message);}catch(error){console.warn("Background push registration restore failed:",error);updatePushPrompt("Chrome permission is on, but phone registration needs another try.");}}
function updatePushPrompt(message){
  var card=document.getElementById("ntMemberPushPrompt");if(!card)return;
  var status=card.querySelector(".nt-push-status"),button=card.querySelector(".nt-push-enable");
  if(!("Notification"in window)){if(status)status.textContent="This browser does not support phone notifications. Try Chrome.";return;}
  if(Notification.permission==="granted"&&pushRegistered){
    card.classList.add("nt-push-enabled");
    card.innerHTML='<span class="nt-push-symbol">✓</span><div class="nt-push-copy"><div class="nt-push-head">Phone notifications enabled</div><p class="nt-push-status">This device is registered for background alerts.</p></div><button class="nt-push-dismiss" type="button" aria-label="Dismiss notification status">×</button>';
    bindPushPromptDismiss(card);
    return;
  }
  card.classList.remove("nt-push-enabled");
  if(status)status.textContent=message||(Notification.permission==="denied"?"Notifications are blocked. Allow naijatask.com.ng in Chrome Site settings → Notifications, then return here.":Notification.permission==="granted"?"Chrome permission is already allowed. NAIJA TASK is restoring this phone's background-alert registration; you do not need to approve permission again.":"One-time setup. Chrome will ask you to allow notifications.");
  if(button)button.textContent=Notification.permission==="denied"?"How to allow notifications":Notification.permission==="granted"?"Retry phone setup":"Enable Phone Notifications";
}
function bindPushPromptDismiss(card){
  var close=card&&card.querySelector(".nt-push-dismiss");
  if(!close)return;
  close.addEventListener("click",function(){
    try{if(user&&user.id)localStorage.setItem("ntPushPromptDismissed:"+user.id,"1");}catch(error){}
    card.remove();
  });
}
function mountPushPrompt(role){
  if(document.getElementById("ntMemberPushPrompt"))return;
  try{if(user&&user.id&&localStorage.getItem("ntPushPromptDismissed:"+user.id)==="1")return;}catch(error){}
  var anchor=document.querySelector(".dashboard-hero")||document.querySelector("main .welcome");
  if(!anchor)return;
  var isPoster=role==="task_poster"||role==="poster"||location.pathname.toLowerCase().includes("poster-dashboard");
  var card=document.createElement("section");card.id="ntMemberPushPrompt";
  card.setAttribute("aria-label","Phone notification setup");
  card.innerHTML='<span class="nt-push-symbol">🔔</span><div class="nt-push-copy"><div class="nt-push-head">Turn on phone alerts</div><p>'+(isPoster?"Get alerts for task submissions, task updates and payments.":"Get alerts for new tasks, submission decisions and account updates.")+'</p><p class="nt-push-status" aria-live="polite"></p></div><div class="nt-push-actions"><button class="nt-push-enable" type="button">Enable alerts</button><button class="nt-push-dismiss" type="button" aria-label="Dismiss notification prompt">×</button></div>';
  anchor.insertAdjacentElement("afterend",card);
  bindPushPromptDismiss(card);
  card.querySelector(".nt-push-enable").addEventListener("click",function(){
    if("Notification"in window&&Notification.permission==="denied"){
      updatePushPrompt("Open Chrome → Settings → Site settings → Notifications → naijatask.com.ng → Allow. Then return and tap this button again.");
      return;
    }
    enable();
  });
  updatePushPrompt();
}
async function start(){const a=await db.auth.getUser();user=a.data?.user;if(!user)return;const p=await db.from("profiles").select("role").eq("id",user.id).maybeSingle();const role=String(p.data?.role||"").toLowerCase();if(!["tasker","user","task_poster","poster"].includes(role))return;mountPushPrompt(role);await refresh();if("Notification"in window&&Notification.permission==="granted")restorePushRegistration();channel=db.channel("nt-member-live-"+user.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:"user_id=eq."+user.id},e=>{if(!e.new)return;rows=[e.new].concat(rows.filter(x=>String(x.id)!==String(e.new.id))).slice(0,30);count();if(open)render();show(e.new);}).subscribe();}
start().catch(e=>console.warn("Live notifications did not start:",e));window.addEventListener("beforeunload",()=>{if(channel)db.removeChannel(channel);});
})();