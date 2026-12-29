/* NAIJA TASK seasonal campaign is retired. Keep this shared file as a safe
   compatibility endpoint for pages that still reference the old script URL. */
(function () {
  var root = document.documentElement;
  if (root) {
    root.classList.remove('nt-season-pending');
    root.classList.add('nt-dashboard-layout-ready');
  }
  if (document.body) {
    document.body.classList.remove('nt-season-active');
    document.body.style.visibility = document.body.style.visibility === 'hidden' ? 'visible' : document.body.style.visibility;
  }
  [
    'nt-seasonal-campaign',
    'nt-seasonal-snow',
    'nt-home-snowman',
    'nt-home-santa-flight',
    'nt-seasonal-campaign-style'
  ].forEach(function (id) {
    var node = document.getElementById(id);
    if (node) node.remove();
  });
  document.querySelectorAll('img[src*="naija-task-logo-seasonal"],img[src*="naija-task-tasker-seasonal"]').forEach(function (img) {
    img.src = img.src.indexOf('tasker') !== -1 ? '/assets/naija-task-tasker.svg' : '/assets/naija-task-logo.svg';
    img.alt = 'NAIJA TASK logo';
  });
})();