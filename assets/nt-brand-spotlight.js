/* NAIJA TASK rotating brand spotlight has been retired site-wide. */
(function(){
  function removeLegacySpotlight(){
    var node=document.getElementById("nt-brand-spotlight");
    if(node) node.remove();
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",removeLegacySpotlight,{once:true});
  else removeLegacySpotlight();
})();
