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
    /* A workspace root needs its own same-URL history entry, including after refresh.
       This makes the first browser Back action stay inside the signed-in workspace. */
    const armWorkspaceBackGuard=(force=false)=>{
      if(!isWorkspaceRoot)return;
      if(force||!history.state?.ntDashboardStay){
        history.pushState({...(history.state||{}),ntDashboardStay:true},"",location.href);
      }
    };
    if(isWorkspaceRoot){
      /* A reload preserves history.state, so force one new guard for this document. */
      armWorkspaceBackGuard(true);
      if(!window.__ntDashboardStayGuardInstalled){
        window.__ntDashboardStayGuardInstalled=true;
        window.addEventListener("popstate",()=>{
          /* Re-arm after Back consumes the guard entry. */
          armWorkspaceBackGuard(true);
        });
        window.addEventListener("pageshow",()=>{
          document.documentElement.classList.remove("nt-page-leaving");
          armWorkspaceBackGuard(false);
        });
      }
      return;
    }
    document.addEventListener("click",event=>{
      const link=event.target.closest && event.target.closest("a[href]");
      if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target==="_blank"||link.hasAttribute("download"))return;
      try{const target=new URL(link.href,location.href);if(target.origin===location.origin&&target.href!==location.href)markNavigating();}catch(_){}
    },true);
    window.addEventListener("pagehide",markNavigating,{once:true});
    window.addEventListener("popstate",()=>markNavigating());
    const posterFiles = ["poster-job.html", "poster-payment.html", "post-job.html", "post-business.html", "poster-wallet.html"];
    const existing = document.querySelector('a.back, button.back, a.back-button, button.back-button, [data-back]');
    // Pages with their own verified role-aware Back handler keep full control.
    if(existing) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "nt-global-back";
    button.setAttribute("aria-label", "Return to this workspace dashboard");
    button.setAttribute("title", "Return to this workspace dashboard");
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>';
    button.addEventListener("click", () => {
      markNavigating();
      // Use the page's explicit workspace, never browser history or referrers.
      if(posterFiles.includes(file)) { location.assign("poster-dashboard.html"); return; }
      if(file==="admin-payments.html"||file.startsWith("admin-")) { location.assign("admin.html"); return; }
      location.assign("dashboard.html");
    });
    const style = document.createElement("style");
    style.textContent = `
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

    const header = document.querySelector("header, .topbar, .header, .hero, .app > .topbar");
    if (header) {
      const row = header.querySelector(".header-row, .header-inner, .toprow, .brand-row, nav") || header;
      if (getComputedStyle(row).display === "flex" || getComputedStyle(row).display === "inline-flex") {
        row.insertBefore(button, row.firstChild);
      } else {
        button.style.margin = "0 0 12px 0";
        row.insertBefore(button, row.firstChild);
      }
    } else {
      button.style.cssText += ";position:fixed;top:max(12px,env(safe-area-inset-top));left:12px;z-index:10000;background:#087f36";
      document.body.appendChild(button);
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true });
  else run();
})();