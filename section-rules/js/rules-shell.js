(function(){
  initThemeToggle();

  const routes = {
    conditions: { template: 'conditions', title: 'Conditions' },
    skills: { template: 'skills', title: 'Skills' },
    'how-skills-work': { template: 'skills', title: 'How Skills Work' },
    combat: { template: 'combat', title: 'Combat' },
    magic: { template: 'magic', title: 'Magic' },
    navigation: { template: 'navigation', title: 'Navigation' }
  };

  function getRoute(){
    const route = String(location.hash || '').replace(/^#/, '').trim();
    return routes[route] ? route : 'navigation';
  }

  function updateRouteNavigation(route, pageTitle){
    const title = document.getElementById('conditionsTitle');
    if (title) title.textContent = pageTitle;

    document.querySelectorAll('[data-rules-route]').forEach((link) => {
      const isSkillsRoute = route === 'skills' || route === 'how-skills-work';
      const isCurrent = link.dataset.rulesRoute === route ||
        (link.dataset.rulesRoute === 'skills' && isSkillsRoute);
      link.classList.toggle('current', isCurrent);
      if (isCurrent) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
    document.querySelectorAll('[data-rules-toc]').forEach((toc) => {
      const visibleRoute = route === 'how-skills-work' ? 'skills' : route;
      toc.hidden = toc.dataset.rulesToc !== visibleRoute;
    });
    const overviewLink = document.querySelector('[data-rules-route="how-skills-work"]');
    if (overviewLink) overviewLink.hidden = route !== 'skills' && route !== 'how-skills-work';
  }

  function renderRouteContent(route, config, mount){
    const templates = window.RULES_PAGE_TEMPLATES || {};
    mount.innerHTML = templates[config.template] || '';

    // Route templates are injected dynamically, so initialize their behavior after insertion.
    const mountHandler = window.RULES_ROUTE_MOUNT && window.RULES_ROUTE_MOUNT[route];
    if (mountHandler) mountHandler(mount);
  }

  function navigate(route, updateHash = true){
    const config = routes[route];
    if (!config) return;
    const mount = document.getElementById('rulesRouteContent');
    if (!mount) return;

    updateRouteNavigation(route, config.title);
    renderRouteContent(route, config, mount);

    if (updateHash) {
      history.replaceState(null, '', `#${route}`);
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }

  document.querySelectorAll('[data-rules-route]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const currentRoute = getRoute();
      const isSelectedParent = (
        link.dataset.rulesRoute === 'conditions' && currentRoute === 'conditions'
      ) || (
        link.dataset.rulesRoute === 'skills' &&
        (currentRoute === 'skills' || currentRoute === 'how-skills-work')
      ) || (
        link.dataset.rulesRoute === 'combat' && currentRoute === 'combat'
      ) || (
        link.dataset.rulesRoute === 'magic' && currentRoute === 'magic'
      );
      const route = isSelectedParent
        ? 'navigation'
        : link.dataset.rulesRoute === 'skills'
          ? 'how-skills-work'
          : link.dataset.rulesRoute;
      navigate(route);
    });
  });

  window.navigateRulesRoute = navigate;
  window.addEventListener('hashchange', () => navigate(getRoute(), false));
  navigate(getRoute(), false);
})();
