// Class Archetypes content page (data/class_archetypes.json), grouped like
// Classes: pinned "Base Classes" / "Hybrid Classes" entries hold the classes,
// each class holds its archetypes (sub-pages, abilities as sections), and an
// archetype may hold its own options (e.g. oaths). The sidebar and navigation
// list only groups and classes; a class's page ("<Class> Archetypes") lists its
// archetypes. Built from the template page; decorate() turns "- item" lines
// into bulleted lists.
(function(){
  const PAGE_ID = 'class_archetypes';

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
      throw new Error('The class archetypes data must include at least one page.');
    }
    if (data.pages.some(page =>
      !page || typeof page.page_name !== 'string' || !page.page_name.trim()
    )) {
      throw new Error('Each class archetypes page must include a page_name.');
    }

    // Depth 0: class group ("Base Classes") or Class Archetypes Complete List, 1: class, 2: archetype, 3: an
    // archetype's own options (e.g. Oathbound Paladin's oaths). The sidebar and
    // navigation list only the groups and classes; archetypes are reached from
    // their class's list (and options from their archetype's list).
    const entries = [];
    function appendPage(page, depth, nameField){
      // A class shows its number of archetypes on the right in the menus.
      const archetypeCount = depth === 1 && Array.isArray(page.sub_pages) ? page.sub_pages.length : 0;
      entries.push({
        label: page[nameField], depth, data: page, hideInMenu: depth >= 2,
        ...(archetypeCount ? { note: archetypeCount } : {})
      });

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

  // Lists an entry's direct sub-pages as links: a group's classes, a class's
  // archetypes, or an archetype's options. An archetype's list gets the heading
  // in its "sub_pages_title" (e.g. "Oaths"); the other lists need none, as the
  // page title already names them.
  function subPageListHtml(pageId, entries, selectedIndex){
    const entry = entries[selectedIndex];
    if (!entry) return '';
    const children = window.ContentShell.getChildEntries(entries, selectedIndex)
      .filter(child => child.depth === 0);
    if (!children.length) return '';
    const title = typeof entry.data.sub_pages_title === 'string' ? entry.data.sub_pages_title.trim() : '';
    return `
      <section class="content-page-rule class-archetypes-index">
        ${title ? `<h2 class="content-page-rule-title">${escapeHtml(title)}</h2>` : ''}
        ${window.ContentShell.linkGridHtml(pageId, children.map(child => ({ label: child.label, entry: child.index })))}
      </section>`;
  }

  // "archetypes_list": true (Class Archetypes Complete List): each class group
  // (a pinned entry with sub-pages) as a section listing its classes in a grid
  // of links, each with its number of archetypes (the entry's note).
  function archetypesListHtml(pageId, entries){
    const shell = window.ContentShell;
    return entries.map((entry, index) => {
      if (entry.depth || !Array.isArray(entry.data.sub_pages) || !entry.data.sub_pages.length) return '';
      const classes = shell.getChildEntries(entries, index).filter(child => child.depth === 0);
      return `<section class="content-page-rule">
        <h2 class="content-page-rule-title">${escapeHtml(entry.label)}</h2>
        ${shell.linkGridHtml(pageId, classes.map(cls => ({ label: cls.label, entry: cls.index, note: cls.note })))}
      </section>`;
    }).join('');
  }

  // Breadcrumb above an archetype's (or option's) title: Class Archetypes ›
  // <Class> › [<Archetype> ›] <current>. "Class Archetypes" opens the complete
  // list; the class groups (depth 0) are skipped.
  function breadcrumbHtml(pageId, entries, selectedIndex){
    const entry = entries[selectedIndex];
    if (!entry || entry.depth < 2) return '';
    const steps = [];
    let depth = entry.depth;
    for (let index = selectedIndex - 1; index >= 0 && depth > 1; index--) {
      if (entries[index].depth < depth) {
        depth = entries[index].depth;
        steps.unshift({ label: entries[index].label, page: pageId, entry: index });
      }
    }
    const listIndex = entries.findIndex(candidate => candidate.data.archetypes_list === true);
    const pageInfo = window.ContentShell.pages().find(candidate => candidate.id === pageId);
    steps.unshift({ label: pageInfo ? pageInfo.title : 'Class Archetypes', page: pageId, entry: listIndex >= 0 ? listIndex : undefined });
    steps.push({ label: entry.label });
    return window.ContentShell.breadcrumbHtml(steps);
  }

  // A class is listed under its own name but its page is "<Class> Archetypes".
  function pageTitle(entry){
    return entry.depth === 1 ? `${entry.label} Archetypes` : entry.label;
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
        ${breadcrumbHtml(page.id, entries, selectedIndex)}
        <h1 class="content-page-title">${escapeHtml(pageTitle(entry))}</h1>
        ${description}
        ${window.ContentShell.embedsHtml(pageData.embeds)}
        ${subPageIndex}
        ${entry.depth < 2 ? subPageListHtml(page.id, entries, selectedIndex) : ''}
        ${pageData.archetypes_list === true ? archetypesListHtml(page.id, entries) : ''}
        <div class="content-page-rules">
          ${subSections.map(rule => renderRule(rule, 0, pageData.anchor_prefix)).join('')}
        </div>
        ${entry.depth >= 2 ? subPageListHtml(page.id, entries, selectedIndex) : ''}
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
      ? `<ul class="class-archetypes-bullets">${part.map(item => `<li>${item}</li>`).join('')}</ul>`
      : part)
      .join('<br>')
      .replace(/(?:<br>)+(<ul class="class-archetypes-bullets">)/g, '$1')
      .replace(/(<\/ul>)(?:<br>)+/g, '$1');
  }

  function decorate(mount){
    mount.querySelectorAll('.content-page-description, .content-page-rule-description').forEach(bulletRuns);
  }

  window.CONTENT_PAGE_HANDLERS = window.CONTENT_PAGE_HANDLERS || {};
  window.CONTENT_PAGE_HANDLERS[PAGE_ID] = { getEntries, render, decorate };
})();
