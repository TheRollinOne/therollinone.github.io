// Navigation 2: a test layout of the navigation page, reached only from its
// sidebar button ("in_navigation": false in pages.json). It renders exactly
// like the navigation page (navigation.js). In the Rules section (body
// data-section="content") it is the wide layout: every two-column entry list
// becomes three columns. Classes keeps the navigation page's widths and
// columns. Its own styles are in css/navigation2.css.
// To remove the test: delete includes/navigation2.html, js/navigation2.js,
// css/navigation2.css and its line in data/pages.json.
(function(){
  const COLUMNS = 3;
  window.CONTENT_PAGE_HANDLERS = window.CONTENT_PAGE_HANDLERS || {};
  window.CONTENT_PAGE_HANDLERS.navigation2 = {
    render(mount, ctx){
      window.CONTENT_PAGE_HANDLERS.navigation.render(mount, ctx);
      if (document.body.dataset.section !== 'content') return;
      const nav = mount.querySelector('#navigationPageLinks');
      if (nav) nav.classList.add('navigation2-links--wide');
      // The lists fill top to bottom, so each needs ceil(items / 3) rows.
      mount.querySelectorAll('.navigation-page-list.content-entry-list--two-columns').forEach(list => {
        list.classList.add('navigation2-list--three-columns');
        list.style.setProperty('--toc-rows', Math.max(1, Math.ceil(list.children.length / COLUMNS)));
      });
    }
  };
})();
