/* NAIJA TASK shared navigation: one role-aware dashboard arrow on secondary pages. */
(() => {
  const run = () => {
    if(!document.getElementById("nt-navigation-loading-style")){
      const navStyle=document.createElement("style");
      navStyle.id="nt-navigation-loading-style";
      navStyle.textContent="html.nt-page-leaving,html.nt-page-leaving body{background-color:#064d25!important}html.nt-page-leaving body{transition:background-color .12s ease}";
      document.head.appendChild(navStyle);
    }
    const markNavigating=()=>document.documentElement.classList.add("nt-page-leaving");
    const file=(location.pathname.split("/").pop()||"index.html").toLowerCase();
    const isWorkspaceRoot=["dashboard.html","poster-dashboard.html","admin.html"].includes(file);

    document.addEventListener("click",event=>{
      const link=event.target.closest&&event.target.closest("a[href]");
      if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target==="_blank"||link.hasAttribute("download"))return;
      try{const target=new URL(link.href,location.href);if(target.origin===location.origin&&target.href!==location.href)markNavigating();}catch(_){}
    },true);
    window.addEventListener("pagehide",markNavigating,{once:true});
    window.addEventListener("pageshow",()=>document.documentElement.classList.remove("nt-page-leaving"));
    window.addEventListener("popstate",()=>markNavigating());

    /* Keep the three workspace roots clean: each has its own central navigation. */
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

    /* Every secondary page with this shared script gets one arrow to its own role dashboard. */
    if(file==="index.html"||file===""){
      return;
    }
    const adminPage=/^(admin(?:[-_].*)?|moderation|system-settings|security-admin).*\.html$/.test(file);
    const posterPage=/^(poster-|post-|business-|poster-payment|poster-wallet|poster-settings|poster-profile)/.test(file);
    const requestedWorkspace=new URLSearchParams(location.search).get("workspace");
    const dashboardHref=adminPage?"admin.html":posterPage?"poster-dashboard.html":requestedWorkspace==="naijaone"?"main-dashboard.html":"dashboard.html";
    if(document.getElementById("nt-role-dashboard-back"))return;

    const header=document.querySelector("header .header-inner,header .header-row,header");
    const link=document.createElement("a");
    link.id="nt-role-dashboard-back";
    link.href=dashboardHref;
    link.setAttribute("aria-label",adminPage?"Back to Admin Dashboard":posterPage?"Back to Poster Dashboard":dashboardHref==="main-dashboard.html"?"Back to NaijaOne Home":"Back to Tasker Dashboard");
    link.innerHTML='<span aria-hidden="true">←</span><span>'+(dashboardHref==="main-dashboard.html"?"NaijaOne Home":"Dashboard")+"</span>";
    link.style.cssText="display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:36px;padding:8px 12px;margin:0 10px 0 0;border:1px solid currentColor;border-radius:10px;color:inherit;background:rgba(255,255,255,.12);text-decoration:none;font:800 12px Arial,sans-serif;white-space:nowrap;flex:0 0 auto";
    if(header){
      header.insertBefore(link,header.firstChild);
      if(header.classList.contains("header-inner")||header.classList.contains("header-row")){
        header.style.flexWrap="wrap";
      }
    }else{
      link.style.cssText+=";position:relative;margin:12px 12px 0;color:#064d25;background:#fff;border-color:#cfe2d5";
      document.body.insertBefore(link,document.body.firstChild);
    }
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",run,{once:true});
  else run();
})();
