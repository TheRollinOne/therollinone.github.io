(function(){
  window.RULES_ROUTE_MOUNT = window.RULES_ROUTE_MOUNT || {};
  window.RULES_ROUTE_MOUNT.navigation = function(mount){
    const links = mount.querySelectorAll('[data-rules-route]');
    links.forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        if (window.navigateRulesRoute) window.navigateRulesRoute(link.dataset.rulesRoute);
      });
    });
  };
})();
