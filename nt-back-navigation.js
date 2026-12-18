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
    /* Do not trap Android/browser Back on workspace roots. Native history should
       return to the actual previous page. Admin content is independently
       revalidated on BFCache restoration in admin.html. */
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