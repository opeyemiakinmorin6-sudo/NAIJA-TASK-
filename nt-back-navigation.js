/* NAIJA TASK shared back navigation */
(() => {
  const run = () => {
    /* Keep the current branded surface visible while same-site navigation starts. */
    if(!document.getElementById("nt-navigation-loading-style")){
      const navStyle=document.createElement("style");
      navStyle.id="nt-navigation-loading-style";
      navStyle.textContent="html.nt-page-leaving,html.nt-page-leaving body{background-color:#064d25!important}html.nt-page-leaving body{transition:background-color .12s ease}";
      document.head.appendChild(navStyle);
    }
    const markNavigating=()=>document.documentElement.classList.add("nt-page-leaving");
    const file = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    const isWorkspaceRoot=["dashboard.html","poster-dashboard.html","admin.html"].includes(file);

    document.addEventListener("click",event=>{
      const link=event.target.closest && event.target.closest("a[href]");
      if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target==="_blank"||link.hasAttribute("download"))return;
      try{const target=new URL(link.href,location.href);if(target.origin===location.origin&&target.href!==location.href)markNavigating();}catch(_){}
    },true);
    window.addEventListener("pagehide",markNavigating,{once:true});
    window.addEventListener("pageshow",()=>document.documentElement.classList.remove("nt-page-leaving"));
    window.addEventListener("popstate",()=>markNavigating());

    /* Main workspaces get one consistent navigation point: their own dashboard home and one public NAIJA TASK exit. No cross-role dashboard links are exposed here. */
    if(isWorkspaceRoot){
      const header=document.querySelector("header.topbar,header .header-row,header");
      if(header&&!document.getElementById("nt-workspace-central-nav")){
        const nav=document.createElement("nav");
        nav.id="nt-workspace-central-nav";
        nav.setAttribute("aria-label","Workspace navigation");
        const homeHref=file==="poster-dashboard.html"?"poster-dashboard.html":file==="admin.html"?"admin.html":"dashboard.html";
        nav.innerHTML='<a class="nt-workspace-home" href="'+homeHref+'">Dashboard Home</a><a class="nt-workspace-public" href="index.html">Back to NAIJA TASK</a>';
        const style=document.createElement("style");
        style.textContent='#nt-workspace-central-nav{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-left:auto;padding:6px 0}#nt-workspace-central-nav a{display:inline-flex;align-items:center;justify-content:center;min-height:34px;padding:7px 11px;border-radius:10px;text-decoration:none;font-size:11px;font-weight:850;white-space:nowrap}#nt-workspace-central-nav .nt-workspace-home{background:#087f36;color:#fff;border:1px solid #087f36}#nt-workspace-central-nav .nt-workspace-public{background:transparent;color:inherit;border:1px solid currentColor;opacity:.9}@media(max-width:480px){#nt-workspace-central-nav{gap:5px}#nt-workspace-central-nav a{font-size:10px;padding:6px 8px;min-height:32px}}';
        document.head.appendChild(style);
        header.appendChild(nav);
      }
      return;
    }

    /* Pages with their own page-specific Back controls keep full control. */
    const existing=document.querySelector('a.back,button.back,a.back-button,button.back-button,[data-back]');
    if(existing)return;

    const posterFiles=["poster-job.html","poster-payment.html","post-job.html","post-business.html","poster-wallet.html","ads.html"];
    const publicFiles=["index.html","explore.html","security.html","support.html","support-centre.html","ai-care.html","forgot-password.html","reset-password.html","login.html","signup.html","poster-login.html","poster-signup.html"];
    const button=document.createElement("button");
    button.type="button";
    button.className="nt-global-back";
    button.setAttribute("aria-label","Go back");
    button.setAttribute("title","Go back");
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>';
    button.addEventListener("click",()=>{
      markNavigating();
      /* Return to the real same-site referring page when available. */
      let sameSitePrevious=false;
      try{
        const previous=document.referrer?new URL(document.referrer):null;
        sameSitePrevious=!!previous&&previous.origin===location.origin&&previous.href!==location.href;
      }catch(_){}
      if(sameSitePrevious&&history.length>1){history.back();return;}

      /* Safe fallback only when this page was opened directly. */
      if(file==="admin-payments.html"||file.startsWith("admin-")){location.assign("admin.html");return;}
      if(posterFiles.includes(file)||file.startsWith("poster-")||file==="post-job.html"||file==="post-business.html"){location.assign("poster-dashboard.html");return;}
      if(publicFiles.includes(file)){location.assign("index.html");return;}
      location.assign("dashboard.html");
    });

    const style=document.createElement("style");
    style.textContent=`
      .nt-global-back{width:42px;height:42px;min-width:42px;display:inline-flex;align-items:center;justify-content:center;
        border:1px solid rgba(255,255,255,.34);border-radius:14px;background:rgba(255,255,255,.15);color:#fff;
        box-shadow:0 3px 12px rgba(0,0,0,.13);cursor:pointer;flex:0 0 42px;padding:0;margin:0 10px 0 0;
        -webkit-tap-highlight-color:transparent;transition:transform .15s ease,background .15s ease}
      .nt-global-back:active{transform:scale(.94);background:rgba(255,255,255,.25)}
      .nt-global-back svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2.3;stroke-linecap:round;stroke-linejoin:round}
      .nt-global-back:focus-visible{outline:3px solid #b7ef43;outline-offset:3px}
      @media(prefers-reduced-motion:reduce){.nt-global-back{transition:none}}
    `;
    document.head.appendChild(style);
    const header=document.querySelector("header,.topbar,.header,.hero,.app > .topbar");
    if(header){
      const row=header.querySelector(".header-row,.header-inner,.toprow,.brand-row,nav")||header;
      if(getComputedStyle(row).display==="flex"||getComputedStyle(row).display==="inline-flex")row.insertBefore(button,row.firstChild);
      else{button.style.margin="0 0 12px 0";row.insertBefore(button,row.firstChild);}
    }else{
      button.style.cssText+=";position:fixed;top:max(12px,env(safe-area-inset-top));left:12px;z-index:10000;background:#087f36";
      document.body.appendChild(button);
    }
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",run,{once:true});
  else run();
})();
