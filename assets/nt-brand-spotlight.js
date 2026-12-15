(() => {
"use strict";
if (window.__ntBrandSpotlightLoaded) return;
window.__ntBrandSpotlightLoaded = true;
const slides = [
 {tag:"THE OPPORTUNITY",title:"Complete tasks. Earn Naira.",copy:"Discover genuine opportunities, follow clear instructions and track your approved rewards.",cta:"Explore tasks",href:"task.html",icon:"💼"},
 {tag:"FOR BUSINESSES",title:"Put your brand in front of people.",copy:"Create campaigns and connect with people who can help promote your business.",cta:"Promote your business",href:"post-job.html",icon:"📣"},
 {tag:"CHAT & COMMUNITY",title:"Meet people across NAIJA TASK.",copy:"Join public communities, start private conversations and share useful ideas.",cta:"Join the community",href:"community.html",icon:"💬"},
 {tag:"NAIJA GAMES & ARENA",title:"Play. Challenge yourself. Climb the board.",copy:"Enjoy Brain Battle, explore the games hub and compare your scores on the leaderboard.",cta:"Explore games",href:"naija-games.html",icon:"🎮"},
 {tag:"GROW WITH US",title:"Bring people. Build the community.",copy:"Share your referral link and follow genuine member activity in your Referral Partner Centre.",cta:"Refer & earn",href:"referrals.html",icon:"🤝"},
 {tag:"TASKER ACCESS",title:"Ready to find your next task?",copy:"Create your Tasker account or sign in to continue to your task workspace.",cta:"Tasker sign up",href:"signup.html",icon:"👋"},
 {tag:"POSTER ACCESS",title:"Ready to launch a campaign?",copy:"Join as a Poster or sign in to manage your business campaigns.",cta:"Poster sign up",href:"poster-signup.html",icon:"🚀"}
];
const css = `
#nt-brand-spotlight{position:relative;isolation:isolate;overflow:hidden;width:min(100% - 24px,1040px);margin:14px auto;border-radius:18px;color:#fff;background:linear-gradient(115deg,#063c28,#087f36 62%,#a9272b);box-shadow:0 16px 38px #063d2126}
#nt-brand-spotlight:before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(circle at 85% 10%,#d7ed7a55,transparent 35%),linear-gradient(110deg,transparent 50%,#ffffff0b 50%)}
#nt-brand-spotlight .ntbs-inner{display:flex;align-items:center;gap:14px;min-height:178px;padding:25px 26px 20px}
#nt-brand-spotlight .ntbs-icon{display:grid;place-items:center;flex:0 0 62px;width:62px;height:62px;border-radius:20px;background:#ffffff20;border:1px solid #ffffff45;font-size:31px}
#nt-brand-spotlight .ntbs-copy{min-width:0;flex:1}
#nt-brand-spotlight .ntbs-tag{font-size:9px;font-weight:950;letter-spacing:1.5px;color:#dff5a1}
#nt-brand-spotlight h2{margin:5px 0 4px;color:#fff;font-size:clamp(20px,3.8vw,29px);font-weight:950;line-height:1.16;letter-spacing:-.45px}
#nt-brand-spotlight p{margin:0;color:#edf8ef;font-size:12px;line-height:1.65;max-width:580px}
#nt-brand-spotlight .ntbs-action{display:inline-flex;align-items:center;justify-content:center;margin-top:11px;min-height:40px;padding:0 16px;border-radius:10px;background:linear-gradient(120deg,#d8f26b,#b8e64c);color:#173b26;text-decoration:none;font-size:10px;font-weight:950}
#nt-brand-spotlight .ntbs-controls{display:flex;align-items:center;justify-content:space-between;padding:0 18px 12px 20px}
#nt-brand-spotlight .ntbs-dots{display:flex;gap:6px}
#nt-brand-spotlight .ntbs-dot{width:7px;height:7px;padding:0;border:0;border-radius:9px;background:#ffffff65}
#nt-brand-spotlight .ntbs-dot[aria-current=true]{width:22px;background:#d8f26b}
#nt-brand-spotlight .ntbs-arrows{display:flex;gap:6px}
#nt-brand-spotlight .ntbs-arrows button{width:36px;height:34px;border:1px solid #ffffff50;border-radius:8px;background:#ffffff18;color:#fff;font-weight:900}
@media(max-width:520px){#nt-brand-spotlight{width:calc(100% - 20px);margin:12px auto;border-radius:17px}#nt-brand-spotlight .ntbs-inner{min-height:155px;padding:17px 14px 13px;gap:10px}#nt-brand-spotlight .ntbs-icon{width:48px;height:48px;flex-basis:48px;border-radius:13px;font-size:25px}#nt-brand-spotlight h2{font-size:19px}#nt-brand-spotlight p{font-size:11px}#nt-brand-spotlight .ntbs-controls{padding:0 13px 10px}}
@media(prefers-reduced-motion:no-preference){#nt-brand-spotlight .ntbs-copy{animation:ntbsIn .28s ease}@keyframes ntbsIn{from{opacity:.45;transform:translateY(4px)}to{opacity:1;transform:none}}}
`;
function mount(){
 if(document.getElementById("nt-brand-spotlight"))return;
 const page=(location.pathname.split("/").pop()||"index.html").toLowerCase();
 const candidates={
  "index.html":["#naija-task-main-banner","main"],
  "dashboard.html":[".dashboard-hero","main"],
  "poster-dashboard.html":[".dashboard-hero","main"],
  "community.html":[".hero",".wrap","body"],
  "private-chat.html":[".top-actions",".layout","body"],
  "naija-games.html":["#menu",".game-dashboard-tools","body"],
  "brain-battle.html":[".nt-arena-shortcuts","main","body"],
  "arena.html":["main","body"],
  "task.html":[".hero",".wrap","main","body"],
  "wallet.html":["main","body"],
  "referrals.html":[".hero","main","body"],
  "activation.html":["main","body"],
  "post-job.html":["main","body"],
  "signup.html":["form","main","body"],
  "login.html":["form","main","body"],
  "poster-signup.html":["form","main","body"],
  "poster-login.html":["form","main","body"]
 }[page]||[];
 let anchor=null;
 for(const selector of candidates){anchor=document.querySelector(selector);if(anchor)break;}
 const box=document.createElement("section");box.id="nt-brand-spotlight";box.setAttribute("aria-label","NAIJA TASK highlights");box.setAttribute("tabindex","0");
 box.innerHTML='<div class="ntbs-inner"><div class="ntbs-icon" id="ntbsIcon" aria-hidden="true">💼</div><div class="ntbs-copy" aria-live="polite"><div class="ntbs-tag" id="ntbsTag"></div><h2 id="ntbsTitle"></h2><p id="ntbsCopy"></p><a class="ntbs-action" id="ntbsCta" href="task.html"></a></div></div><div class="ntbs-controls"><div class="ntbs-dots" id="ntbsDots"></div><div class="ntbs-arrows"><button type="button" id="ntbsPrev" aria-label="Previous highlight">‹</button><button type="button" id="ntbsNext" aria-label="Next highlight">›</button></div></div>';
 const style=document.createElement("style");style.textContent=css;document.head.appendChild(style);
 if(anchor&&anchor.parentNode){if(page==="index.html")anchor.parentNode.insertBefore(box,anchor);else if(page==="task.html"||page==="referrals.html")anchor.insertAdjacentElement("afterend",box);else anchor.insertAdjacentElement("afterbegin",box);}else document.body.prepend(box);
 let current=0,timer=null;
 const draw=()=>{const x=slides[current];document.getElementById("ntbsIcon").textContent=x.icon;document.getElementById("ntbsTag").textContent=x.tag;document.getElementById("ntbsTitle").textContent=x.title;document.getElementById("ntbsCopy").textContent=x.copy;const a=document.getElementById("ntbsCta");a.textContent=x.cta+" →";a.href=x.href;document.querySelectorAll("#ntbsDots button").forEach((b,i)=>b.setAttribute("aria-current",String(i===current)));};
 const dots=document.getElementById("ntbsDots");slides.forEach((_,i)=>{const b=document.createElement("button");b.type="button";b.className="ntbs-dot";b.setAttribute("aria-label","Show highlight "+(i+1));b.onclick=()=>{current=i;draw();restart();};dots.appendChild(b);});
 const next=()=>{current=(current+1)%slides.length;draw();};
 const prev=()=>{current=(current-1+slides.length)%slides.length;draw();};
 const restart=()=>{clearInterval(timer);if(!matchMedia("(prefers-reduced-motion: reduce)").matches&&!document.hidden)timer=setInterval(next,6500);};
 box.addEventListener("focusin",()=>clearInterval(timer));
 box.addEventListener("focusout",event=>{if(!box.contains(event.relatedTarget))restart();});
 let touchX=0;
 box.addEventListener("touchstart",event=>{touchX=event.changedTouches[0].clientX;clearInterval(timer);},{passive:true});
 box.addEventListener("touchend",event=>{const delta=event.changedTouches[0].clientX-touchX;if(Math.abs(delta)>40){delta<0?next():prev();}restart();},{passive:true});
 box.addEventListener("keydown",event=>{if(event.key==="ArrowLeft"){prev();restart();}if(event.key==="ArrowRight"){next();restart();}});
 document.getElementById("ntbsNext").onclick=()=>{next();restart();};document.getElementById("ntbsPrev").onclick=()=>{prev();restart();};
 box.addEventListener("mouseenter",()=>clearInterval(timer));box.addEventListener("mouseleave",restart);
 document.addEventListener("visibilitychange",()=>document.hidden?clearInterval(timer):restart());
 draw();restart();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();