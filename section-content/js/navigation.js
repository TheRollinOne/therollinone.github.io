// Navigation landing page: one group per page in data/pages.json, listing the
// entries that page's handler returns from getEntries(). An entry with a
// "nav_label" in its data is shown under that shorter label here only
// (ContentShell.menuEntries); its page title and sidebar link keep the full name.
(function(){
  window.CONTENT_PAGE_HANDLERS = window.CONTENT_PAGE_HANDLERS || {};
  window.CONTENT_PAGE_HANDLERS.navigation = {
    render(mount){
      const navigation = mount.querySelector('#navigationPageLinks');
      if (!navigation) return;
      const shell = window.ContentShell;

      // Pages with "in_navigation": false in pages.json are left out.
      navigation.innerHTML = shell.pages().filter(page => page.inNavigation !== false).map((page) => {
        let body;
        try {
          const entries = shell.menuEntries(shell.getEntries(page.id));
          body = entries.length
            ? shell.entryIndexHtml(page.id, entries, -1, 'navigation-page-link', 'navigation-page-list', { columns: page.columns, linkEmptyHeadings: false })
            : '';
        } catch (error) {
          body = `<p class="content-error">${escapeHtml(error.message || 'Could not load entries.')}</p>`;
        }
        return `<section class="navigation-page-group">
          <a class="pageheading current" href="#${page.id}" data-rules-route="${page.id}">${escapeHtml(page.title)}</a>
          ${body}
        </section>`;
      }).join('');
    }
  };
})();
