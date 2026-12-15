(() => {
"use strict";
if (window.__ntBrandSpotlightLoaded) return;
window.__ntBrandSpotlightLoaded = true;
const slides = [
 {tag:"THE OPPORTUNITY",title:"Complete tasks. Earn Naira.",copy:"Discover genuine opportunities, follow clear instructions and track your approved rewards.",cta:"Explore tasks",href:"task.html",icon:"💼"},
 {tag:"FOR BUSINESSES",title:"Put your brand in front of people.",copy:"Create campaigns and connect with people who can help promote your business.",cta:"Promote your business",href:"post-job.html",icon:"📣"},
 {tag:"CHAT & COMMUNITY",title:"Meet people across NAIJA TASK.",copy:"Join public communities, start private conversations and share useful ideas.",cta:"Join the community",href:"community.html",icon:"💬"},
 {tag:"NAIJA GAMES & ARENA",title:"Play. Challenge yourself. Climb the board.",copy:"Enjoy Brain Battle, explore the games hub and compare your scores on the leaderboard.",cta:"Explore games",href:"naija-games.html",icon:"🎮"},
 {tag:"GROW WITH US",title:"Bring people. Build the community.",copy:"Share your referral link and follow genuine member activity in your Referral Partner Centre.",cta:"Refer & earn",href:"referrals.html",icon:"🤝"}
];
const css = `
#nt-brand-spotlight{position:relative;isolation:isolate;overflow:hidden;width:min(100% - 24px,1040px);margin:14px auto;border-radius:18px;color:#fff;background:linear-gradient(115deg,#063c28,#087f36 62%,#a9272b);box-shadow:0 10px 28px #063d211c}
#nt-brand-spotlight:before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(circle at 85% 10%,#d7ed7a55,transparent 35%),linear-gradient(110deg,transparent 50%,#ffffff0b 50%)}
#nt-brand-spotlight .ntbs-inner{display:flex;align-items:center;gap:14px;min-height:150px;padding:20px 20px 17px}
#nt-brand-spotlight .ntbs-icon{display:grid;place-items:center;flex:0 0 62px;width:62px;height:62px;border-radius:18px;background:#ffffff20;border:1px solid #ffffff45;font-size:31px}
#nt-brand-spotlight .ntbs-copy{min-width:0;flex:1}
#nt-brand-spotlight .ntbs-tag{font-size:9px;font-weight:950;letter-spacing:1.5px;color:#dff5a1}
#nt-brand-spotlight h2{margin:5px 0 4px;color:#fff;font-size:clamp(17px,3.5vw,25px);font-weight:950;line-height:1.16;letter-spacing:-.45px}
#nt-brand-spotlight p{margin:0;color:#edf8ef;font-size:11px;line-height:1.55;max-width:580px}
#nt-brand-spotlight .ntbs-action{display:inline-flex;align-items:center;justify-content:center;margin-top:11px;min-height:35px;padding:0 13px;border-radius:10px;background:#d8f26b;color:#173b26;text-decoration:none;font-size:10px;font-weight:950}
#nt-brand-spotlight .ntbs-controls{display:flex;align-items:center;justify-content:space-between;padding:0 18px 12px 20px}
#nt-brand-spotlight .ntbs-dots{display:flex;gap:6px}
#nt-brand-spotlight .ntbs-dot{width:7px;height:7px;padding:0;border:0;border-radius:9px;background:#ffffff65}
#nt-brand-spotlight .ntbs-dot[aria-current=true]{width:22px;background:#d8f26b}
#nt-brand-spotlight .ntbs-arrows{display:flex;gap:6px}
#nt-brand-spotlight .ntbs-arrows button{width:29px;height:27px;border:1px solid #ffffff50;border-radius:8px;background:#ffffff18;color:#fff;font-weight:900}
@media(max-width:520px){#nt-brand-spotlight{width:calc(100% - 20px);margin:10px auto;border-radius:15px}#nt-brand-spotlight .ntbs-inner{min-height:142px;padding:15px 13px 12px;gap:10px}#nt-brand-spotlight .ntbs-icon{width:44px;height:44px;flex-basis:44px;border-radius:13px;font-size:23px}#nt-brand-spotlight h2{font-size:17px}#nt-brand-spotlight p{font-size:10px}#nt-brand-spotlight .ntbs-controls{padding:0 13px 10px}}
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
  "arena.html":["main","body"]
 }[page]||[];
 let anchor=null;
 for(const selector of candidates){anchor=document.querySelector(selector);if(anchor)break;}
 const box=document.createElement("section");box.id="nt-brand-spotlight";box.setAttribute("aria-label","NAIJA TASK highlights");
 box.innerHTML='<div class="ntbs-inner"><div class="ntbs-icon" id="ntbsIcon" aria-hidden="true">💼</div><div class="ntbs-copy" aria-live="polite"><div class="ntbs-tag" id="ntbsTag"></div><h2 id="ntbsTitle"></h2><p id="ntbsCopy"></p><a class="ntbs-action" id="ntbsCta" href="task.html"></a></div></div><div class="ntbs-controls"><div class="ntbs-dots" id="ntbsDots"></div><div class="ntbs-arrows"><button type="button" id="ntbsPrev" aria-label="Previous highlight">‹</button><button type="button" id="ntbsNext" aria-label="Next highlight">›</button></div></div>';
 const style=document.createElement("style");style.textContent=css;document.head.appendChild(style);
 if(anchor&&anchor.parentNode){if(page==="index.html")anchor.parentNode.insertBefore(box,anchor);else anchor.insertAdjacentElement("afterend",box);}else document.body.prepend(box);
 let current=0,timer=null;
 const draw=()=>{const x=slides[current];document.getElementById("ntbsIcon").textContent=x.icon;document.getElementById("ntbsTag").textContent=x.tag;document.getElementById("ntbsTitle").textContent=x.title;document.getElementById("ntbsCopy").textContent=x.copy;const a=document.getElementById("ntbsCta");a.textContent=x.cta+" →";a.href=x.href;document.querySelectorAll("#ntbsDots button").forEach((b,i)=>b.setAttribute("aria-current",String(i===current)));};
 const dots=document.getElementById("ntbsDots");slides.forEach((_,i)=>{const b=document.createElement("button");b.type="button";b.className="ntbs-dot";b.setAttribute("aria-label","Show highlight "+(i+1));b.onclick=()=>{current=i;draw();restart();};dots.appendChild(b);});
 const next=()=>{current=(current+1)%slides.length;draw();};
 const prev=()=>{current=(current-1+slides.length)%slides.length;draw();};
 const restart=()=>{clearInterval(timer);if(!matchMedia("(prefers-reduced-motion: reduce)").matches)timer=setInterval(next,6500);};
 document.getElementById("ntbsNext").onclick=()=>{next();restart();};document.getElementById("ntbsPrev").onclick=()=>{prev();restart();};
 box.addEventListener("mouseenter",()=>clearInterval(timer));box.addEventListener("mouseleave",restart);
 document.addEventListener("visibilitychange",()=>document.hidden?clearInterval(timer):restart());
 draw();restart();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();