(function(){
  const routes = {
    conditions: { template: 'conditions', title: 'Conditions' },
    navigation: { template: 'navigation', title: 'Navigation' }
  };

  function getRoute(){
    const route = String(location.hash || '').replace(/^#/, '').trim();
    return routes[route] ? route : 'conditions';
  }

  function navigate(route, updateHash = true){
    const config = routes[route];
    if (!config) return;
    const mount = document.getElementById('rulesRouteContent');
    if (!mount) return;

    const title = document.getElementById('conditionsTitle');
    if (title) title.textContent = config.title;

    document.querySelectorAll('[data-rules-route]').forEach((link) => {
      const isCurrent = link.dataset.rulesRoute === route;
      link.classList.toggle('current', isCurrent);
      if (isCurrent) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });

    const templates = window.RULES_PAGE_TEMPLATES || {};
    mount.innerHTML = templates[config.template] || '';
    const mountHandler = window.RULES_ROUTE_MOUNT && window.RULES_ROUTE_MOUNT[route];
    if (mountHandler) mountHandler(mount);
    if (updateHash) {
      history.replaceState(null, '', `#${route}`);
    }
  }

  document.querySelectorAll('[data-rules-route]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      navigate(link.dataset.rulesRoute);
    });
  });

  window.navigateRulesRoute = navigate;
  window.addEventListener('hashchange', () => navigate(getRoute(), false));
  navigate(getRoute(), false);
})();
