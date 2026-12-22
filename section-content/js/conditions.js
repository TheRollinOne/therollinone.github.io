// Conditions content page: template.js + a decorate() step that turns the
// "- item" lines of each Overview section into a bulleted list.
(function(){
  const PAGE_ID = 'conditions';

  // Top-level section headings get id="<anchor_prefix>-<slug>" when the page
  // data sets "anchor_prefix", so in-page links (#prefix-slug) can jump to them.
  function anchorId(prefix, name){
    const slug = String(name).split('(')[0].trim().toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return slug ? `${prefix}-${slug}` : '';
  }

  function renderRule(rule, depth, anchorPrefix){
    if (!rule || typeof rule !== 'object') return '';

    const headingLevel = Math.min(depth + 2, 6);
    const heading = typeof rule.name === 'string' && rule.name.trim()
      ? `<h${headingLevel} class="content-page-rule-title"${anchorPrefix && depth === 0 ? ` id="${anchorId(anchorPrefix, rule.name)}"` : ''}>${escapeHtml(rule.name)}</h${headingLevel}>`
      : '';
    const description = typeof rule.content === 'string' && rule.content.trim()
      ? `<div class="content-page-rule-description">${htmlFormatDescription(rule.content)}</div>`
      : '';
    const nestedRules = Array.isArray(rule.sections)
      ? rule.sections.map(subRule => renderRule(subRule, depth + 1, anchorPrefix)).join('')
      : '';

    return `<section class="content-page-rule${depth > 0 ? ' content-page-rule--nested' : ''}">
      ${heading}
      ${description}
      ${window.ContentShell.embedsHtml(rule.embeds)}
      ${nestedRules}
    </section>`;
  }

  // Flattens pages and their sub_pages (sorted by name) into the entry list
  // the shell shows in the sidebar and on the navigation page. Top-level
  // pages with "pinned": true keep their JSON order ahead of the sorted rest.
  function getEntries(data){
    if (!data || !Array.isArray(data.pages) || !data.pages.length) {
      throw new Error('The template data must include at least one page.');
    }
    if (data.pages.some(page =>
      !page || typeof page.page_name !== 'string' || !page.page_name.trim()
    )) {
      throw new Error('Each template page must include a page_name.');
    }

    const entries = [];
    function appendPage(page, depth, nameField){
      entries.push({ label: page[nameField], depth, data: page });

      if (page.sub_pages !== undefined && !Array.isArray(page.sub_pages)) {
        throw new Error(`The sub_pages for ${page[nameField]} must be an array.`);
      }
      const subPages = page.sub_pages || [];
      if (subPages.some(subPage =>
        !subPage ||
        typeof subPage.sub_page_name !== 'string' ||
        !subPage.sub_page_name.trim()
      )) {
        throw new Error('Each sub-page must include a sub_page_name.');
      }
      subPages
        .slice()
        .sort((left, right) => left.sub_page_name.localeCompare(right.sub_page_name))
        .forEach(subPage => appendPage(subPage, depth + 1, 'sub_page_name'));
    }

    const pinned = data.pages.filter(page => page.pinned === true);
    const sorted = data.pages
      .filter(page => page.pinned !== true)
      .sort((left, right) => left.page_name.localeCompare(right.page_name));
    [...pinned, ...sorted].forEach(page => appendPage(page, 0, 'page_name'));
    return entries;
  }

  // "conditions_list": true (Conditions Complete List): each group (Negative,
  // Positive, Death) as a section listing its conditions in a grid of links,
  // in the sidebar's order.
  function conditionsListHtml(pageId, entries){
    const shell = window.ContentShell;
    return entries.map((entry, index) => {
      if (entry.depth || entry.data.conditions_list === true) return '';
      const conditions = shell.getChildEntries(entries, index);
      if (!conditions.length) return '';
      return `<section class="content-page-rule">
        <h2 class="content-page-rule-title">${escapeHtml(entry.label)}</h2>
        ${shell.linkGridHtml(pageId, conditions.filter(child => child.depth === 0).map(child => ({ label: child.label, entry: child.index })))}
      </section>`;
    }).join('');
  }

  function render(mount, { page, entries, selectedIndex }){
    const target = mount.querySelector('.content-page-details');
    if (!target) throw new Error('The page content container is missing.');

    const entry = entries[selectedIndex];
    const pageData = entry.data;
    const description = typeof pageData.content === 'string' && pageData.content.trim()
      ? `<div class="content-page-description">${htmlFormatDescription(pageData.content)}</div>`
      : '';
    // Shared index of this entry's sub-pages (empty when it has none).
    const subPageIndex = window.ContentShell.subPageIndexHtml(page.id, entries, selectedIndex);
    const subSections = Array.isArray(pageData.sections) ? pageData.sections : [];

    target.innerHTML = `
      <article class="content-page-content">
        <h1 class="content-page-title">${escapeHtml(entry.label)}</h1>
        ${description}
        ${window.ContentShell.embedsHtml(pageData.embeds)}
        ${subPageIndex}
        ${pageData.conditions_list === true ? conditionsListHtml(page.id, entries) : ''}
        <div class="content-page-rules">
          ${subSections.map(rule => renderRule(rule, 0, pageData.anchor_prefix)).join('')}
        </div>
      </article>`;
  }

  window.CONTENT_PAGE_HANDLERS = window.CONTENT_PAGE_HANDLERS || {};
  // Group entries (Negative, Positive, Death): the Contents index of their
  // conditions is laid out like the Classes lists (name, then a short
  // description). The description is the condition's Overview section, as a
  // bulleted list without its heading.
  function overviewIndex(mount, entries){
    const index = mount.querySelector('.content-page-subpages');
    if (!index) return;
    index.classList.add('content-index-grid');
    index.querySelectorAll('a[data-content-entry]').forEach(link => {
      const entry = entries[Number(link.dataset.contentEntry)];
      const sections = entry && entry.data && Array.isArray(entry.data.sections) ? entry.data.sections : [];
      const overview = sections.find(section => section && section.name === 'Overview');
      if (!overview || typeof overview.content !== 'string') return;
      const items = overview.content.split('\n').map(line => line.trim())
        .filter(line => line.startsWith('- ')).map(line => line.slice(2).trim());
      if (!items.length) return;
      link.insertAdjacentHTML('afterend', `<ul class="condition-overview-list condition-index-overview">${
        items.map(item => `<li>${htmlFormatInline(item)}</li>`).join('')}</ul>`);
    });
  }

  // "- item" lines of an Overview section become a bulleted list.
  function decorate(mount, { entries } = {}){
    overviewIndex(mount, entries || []);
    mount.querySelectorAll('.content-page-rule').forEach(section => {
      const title = section.querySelector(':scope > .content-page-rule-title');
      const text = section.querySelector(':scope > .content-page-rule-description');
      if (!title || !text || title.textContent.trim() !== 'Overview') return;
      const items = text.innerHTML.split(/<br\s*\/?>/i).map(item => item.trim()).filter(Boolean);
      if (!items.length || items.some(item => !item.startsWith('- '))) return;
      text.innerHTML = `<ul class="condition-overview-list">${items.map(item =>
        `<li>${item.slice(2).trim()}</li>`).join('')}</ul>`;
    });
  }

  window.CONTENT_PAGE_HANDLERS[PAGE_ID] = { getEntries, render, decorate };
})();
