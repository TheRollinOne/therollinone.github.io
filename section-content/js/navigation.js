// Navigation landing page: one group per page in data/pages.json, listing the
// entries that page's handler returns from getEntries(). An entry with a
// "nav_label" in its data is shown under that shorter label here only; its
// page title and sidebar link keep the full name.
(function(){
  window.CONTENT_PAGE_HANDLERS = window.CONTENT_PAGE_HANDLERS || {};
  window.CONTENT_PAGE_HANDLERS.navigation = {
    render(mount){
      const navigation = mount.querySelector('#navigationPageLinks');
      if (!navigation) return;
      const shell = window.ContentShell;

      navigation.innerHTML = shell.pages().map((page) => {
        let body;
        try {
          const entries = shell.getEntries(page.id).map(entry => {
            const navLabel = entry.data && typeof entry.data.nav_label === 'string' ? entry.data.nav_label.trim() : '';
            return navLabel ? Object.assign({}, entry, { label: navLabel }) : entry;
          });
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
