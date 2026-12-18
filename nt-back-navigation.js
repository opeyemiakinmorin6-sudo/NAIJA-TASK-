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
    /* Do not inject a universal Back button. A generic fallback sent users to
       dashboard.html even from Poster, Admin and public pages. Keep each page's
       own explicit, role-aware navigation and let browser Back follow real history. */
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true });
  else run();
})();