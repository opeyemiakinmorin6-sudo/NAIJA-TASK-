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

    /* Only the three main dashboards receive centralized dashboard navigation. Other pages keep their existing page-specific controls and are not given automatic redirects. */
    return;
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",run,{once:true});
  else run();
})();
