// Game Mechanics content page (data/game_mechanics.json): general rules such
// as Traits. Built from the template page; decorate() turns "- item" lines
// into bulleted lists.
(function(){
  const PAGE_ID = 'game_mechanics';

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
      throw new Error('The game mechanics data must include at least one page.');
    }
    if (data.pages.some(page =>
      !page || typeof page.page_name !== 'string' || !page.page_name.trim()
    )) {
      throw new Error('Each game mechanics page must include a page_name.');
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
        <div class="content-page-rules">
          ${subSections.map(rule => renderRule(rule, 0, pageData.anchor_prefix)).join('')}
        </div>
      </article>`;
  }

  // Runs of "- item" lines in a text block become a bulleted list.
  function bulletRuns(text){
    const out = [];
    let items = null;
    for (const line of text.innerHTML.split(/<br\s*\/?>/i)) {
      const trimmed = line.trim();
      if (trimmed.startsWith('- ')) {
        if (!items) { items = []; out.push(items); }
        items.push(trimmed.slice(2).trim());
      } else {
        items = null;
        out.push(line);
      }
    }
    if (!out.some(Array.isArray)) return;
    text.innerHTML = out.map(part => Array.isArray(part)
      ? `<ul class="game-mechanics-bullets">${part.map(item => `<li>${item}</li>`).join('')}</ul>`
      : part)
      .join('<br>')
      .replace(/(?:<br>)+(<ul class="game-mechanics-bullets">)/g, '$1')
      .replace(/(<\/ul>)(?:<br>)+/g, '$1');
  }

  function decorate(mount){
    mount.querySelectorAll('.content-page-description, .content-page-rule-description').forEach(bulletRuns);
  }

  window.CONTENT_PAGE_HANDLERS = window.CONTENT_PAGE_HANDLERS || {};
  window.CONTENT_PAGE_HANDLERS[PAGE_ID] = { getEntries, render, decorate };
})();
