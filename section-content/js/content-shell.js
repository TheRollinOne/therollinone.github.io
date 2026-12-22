// Content section shell: persistent sidebar + SPA-style main content.
//
// Everything is driven by the page list in data/pages.json, injected by the
// build as window.CONTENT_PAGE_LIST = [{ id, title }]. For each listed page
// the build also injects its HTML template (CONTENT_PAGE_TEMPLATES[id]) and
// JSON data (CONTENT_PAGE_DATA[id]), and loads js/<id>.js, which registers:
//
//   window.CONTENT_PAGE_HANDLERS[id] = {
//     getEntries(data) -> [{ label, depth?, note? }]   // optional: sub-pages shown
//                                     // in the sidebar and navigation; a note
//                                     // (e.g. a race's RP) is right-aligned
//                                     // on the entry's line
//     render(mount, { page, data, entries, selectedIndex })  // optional
//     decorate(mount, { page, entries, selectedIndex })     // optional: runs after render
//   }
//
// The shell renders the sidebar headings, each page's entry list, and the
// navigation page from that information, so adding a page needs no shell edits.
(function(){
  initThemeToggle();

  const NAVIGATION_ROUTE = 'navigation';
  // Pages show in data/pages.json order in the sidebar and on the navigation page.
  const pageList = Array.isArray(window.CONTENT_PAGE_LIST) ? window.CONTENT_PAGE_LIST : [];
  // Landing page: the navigation page, unless a page has "landing": true in
  // pages.json; #navigation addresses and links then open that page.
  const LANDING_ROUTE = (pageList.find(page => page.landing) || {}).id || NAVIGATION_ROUTE;
  const resolveRoute = route => (route === NAVIGATION_ROUTE ? LANDING_ROUTE : route);
  const templates = window.CONTENT_PAGE_TEMPLATES || {};
  const pageData = window.CONTENT_PAGE_DATA || {};
  const handlers = window.CONTENT_PAGE_HANDLERS || {};

  // The pages of every section, for the sidebar: [{ id, title, url? }]. url is
  // set for a page that only another section has: the address of that section.
  const allPages = Array.isArray(window.CONTENT_ALL_PAGES) ? window.CONTENT_ALL_PAGES : pageList;
  const pagesElsewhere = Object.fromEntries(allPages.filter(page => page.url).map(page => [page.id, page.url]));

  const pagesById = new Map(pageList.map(page => [page.id, page]));
  const entryCache = new Map();
  const selectedEntry = new Map();

  function getPage(id){
    if (id === NAVIGATION_ROUTE) return { id: NAVIGATION_ROUTE, title: 'Navigation' };
    return pagesById.get(id) || null;
  }

  // Entries are computed once per page. A failing page throws here, and the
  // caller shows the error instead of breaking the whole shell.
  function getEntries(id){
    if (entryCache.has(id)) return entryCache.get(id);
    const handler = handlers[id];
    const entries = handler && typeof handler.getEntries === 'function'
      ? handler.getEntries(pageData[id])
      : [];
    if (!Array.isArray(entries)) throw new Error(`Page "${id}" getEntries() must return an array.`);
    entryCache.set(id, entries);
    return entries;
  }

  function tocRows(count){
    return Math.max(1, Math.ceil(count / 2));
  }

  // Entries may carry their own `index` (e.g. a subset from getChildEntries);
  // otherwise their position in the array is used. With showSummary, an
  // entry's data.summary is shown under its link.
  function entryListHtml(id, entries, selectedIndex, linkClass, listClass = '', { showSummary = false, columns = 1 } = {}){
    const nested = entries.some(entry => entry.depth);
    const classes = [listClass, nested ? 'content-entry-list--nested' : '', columns === 2 ? 'content-entry-list--two-columns' : ''];
    return `
      <ul class="${classes.filter(Boolean).join(' ')}" style="--toc-rows: ${tocRows(entries.length)}">
        ${entries.map((entry, position) => {
          const index = Number.isInteger(entry.index) ? entry.index : position;
          return `
          <li><a
            class="${linkClass}${entry.depth ? ' content-entry-link--nested' : ''}${entry.note ? ' content-entry-link--noted' : ''}${index === selectedIndex ? ' selected' : ''}"
            href="#${id}"
            data-content-page="${id}"
            data-content-entry="${index}"
            ${entry.depth ? `style="margin-left: ${entry.depth * 12}px"` : ''}
            ${index === selectedIndex ? 'aria-current="location"' : ''}
          >${entry.note
            ? `<span class="content-entry-label">${escapeHtml(entry.label || '')}</span><span class="content-entry-note">${escapeHtml(String(entry.note))}</span>`
            : escapeHtml(entry.label || '')}</a>${showSummary && entry.data && typeof entry.data.summary === 'string' && entry.data.summary.trim()
            ? `<span class="content-entry-summary">${htmlFormatInline(entry.data.summary)}</span>`
            : ''}</li>`;
        }).join('')}
      </ul>`;
  }

  // Page index (sidebar and navigation page): entries split into groups.
  // - Pinned top-level entries without sub-pages form a group, in the page's
  //   column layout, with a stylised line under it.
  // - A pinned top-level entry with sub-pages is a sub-heading (with its own
  //   line) that breaks the list; its sub-pages follow in their own list.
  // - Other entries keep the page's column layout.
  function hasOwnContent(data){
    return Boolean(data && (
      (typeof data.content === 'string' && data.content.trim()) ||
      (Array.isArray(data.sections) && data.sections.length) ||
      (Array.isArray(data.embeds) && data.embeds.length)
    ));
  }

  // Entry shown when a page is opened without a chosen entry: the first one
  // with its own content, so a group heading such as Conditions' "Negative"
  // opens its first condition ("Bleeding") instead of an empty page.
  function selectedIndexFor(id, entries){
    if (selectedEntry.has(id)) return selectedEntry.get(id) || 0;
    const index = entries.findIndex(entry => hasOwnContent(entry.data));
    return index < 0 ? 0 : index;
  }

  // Every content page: an explicit bold label at the start of a line
  // (e.g. "**Hit Dice:** d8") gets the same theme-coloured style as the labels
  // format.js bolds automatically (.format-label).
  function mergeSingleHeadings(root){
    // Every content page: a table whose header has text only in its first cell
    // (e.g. ">>Elemental Arcane Schools List" over name rows) gets one merged,
    // centred title cell, and its columns share the width equally.
    root.querySelectorAll('.desc-table').forEach(table => {
      const head = table.tHead && table.tHead.rows[0];
      if (!head || head.cells.length < 2 || !head.cells[0].textContent.trim()) return;
      if (Array.from(head.cells).slice(1).some(cell => cell.textContent.trim())) return;
      const columns = head.cells.length;
      while (head.cells.length > 1) head.deleteCell(-1);
      head.cells[0].colSpan = columns;
      const wrap = table.closest('.desc-table-wrap');
      if (wrap) wrap.classList.add('desc-table-wrap--single-heading');
    });
  }

  // Nodes of the line that starts at `node` (up to, not including, its <br>).
  function lineNodes(node){
    const nodes = [];
    while (node && node.nodeName !== 'BR') { nodes.push(node); node = node.nextSibling; }
    return { nodes, br: node };
  }

  // "Class Skills" block: "Skill Ranks per Level: ..." moves onto the heading
  // line, and the "- Skill (Abl)" lines become an even-column list.
  function formatClassSkills(heading){
    let br = heading.nextSibling;
    if (!br || br.nodeName !== 'BR') return;
    const ranks = lineNodes(br.nextSibling);
    if (!ranks.nodes.length || !/^Skill Ranks per Level:/.test(ranks.nodes[0].textContent.trim())) return;
    br.replaceWith(document.createTextNode(' '));
    const line = document.createElement('span');
    line.className = 'class-skill-ranks';
    ranks.nodes[0].before(line);
    ranks.nodes.forEach(node => line.appendChild(node));

    const list = document.createElement('ul');
    list.className = 'class-skill-list';
    let cursor = ranks.br;
    while (cursor && cursor.nodeName === 'BR') {
      const item = lineNodes(cursor.nextSibling);
      const first = item.nodes[0];
      if (!first || first.nodeType !== Node.TEXT_NODE || !/^\s*-\s/.test(first.textContent)) break;
      first.textContent = first.textContent.replace(/^\s*-\s+/, '');
      const li = document.createElement('li');
      item.nodes.forEach(node => li.appendChild(node));
      list.appendChild(li);
      const next = item.br;
      cursor.remove();
      cursor = next;
    }
    if (!list.children.length) return;
    // Alphabetical; the CSS columns then read top to bottom, left to right.
    Array.from(list.children)
      .sort((left, right) => left.textContent.trim().localeCompare(right.textContent.trim()))
      .forEach(li => list.appendChild(li));
    line.parentNode.insertBefore(list, cursor);
    // The list is a block, so the <br> that ended the last skill line goes.
    if (cursor && cursor.nodeName === 'BR') cursor.remove();
  }

  // Every content page (Classes, the NPC classes): a ">>Class Skills" heading
  // gets the list-heading style and its skills block is reformatted.
  function formatClassSkillBlocks(root){
    root.querySelectorAll('.content-page-content b:not(.format-label)').forEach(bold => {
      if (bold.textContent.trim() !== 'Class Skills') return;
      bold.classList.add('content-list-heading');
      formatClassSkills(bold);
    });
  }

  // Theme-highlight a table cell when its value differs from the row above,
  // per column (Classes and NPC class progression tables).
  function highlightValueChanges(wrap, firstColumn, lastColumn, { numericOnly = false } = {}){
    const table = wrap.querySelector('.desc-table');
    if (!table) return;
    const rows = Array.from(table.tBodies).flatMap(tbody => Array.from(tbody.rows));
    if (!rows.length) return;
    const columnCount = Math.max(...rows.map(row => row.cells.length));
    const last = Math.min(lastColumn === undefined ? columnCount - 1 : lastColumn, columnCount - 1);
    for (let column = firstColumn; column <= last; column++) {
      let previous = null;
      for (const row of rows) {
        const cell = row.cells[column];
        if (!cell) continue;
        const value = cell.textContent.trim();
        if (!value || (numericOnly && !/\d/.test(value))) continue;
        if (value !== previous) cell.classList.add('class-table-value-change');
        previous = value;
      }
    }
  }

  function markBoldLabels(root){
    root.querySelectorAll('b:not(.format-label), strong:not(.format-label)').forEach(bold => {
      if (!/:\s*$/.test(bold.textContent)) return;
      let previous = bold.previousSibling;
      while (previous && previous.nodeType === Node.TEXT_NODE && /^\s*(?:-\s*)?$/.test(previous.textContent)) {
        previous = previous.previousSibling;
      }
      if (!previous || previous.nodeName === 'BR') bold.classList.add('format-label');
    });
  }

  // An entry kept out of the sidebar and navigation lists, with its sub-pages:
  // "hide_in_menu": true in its data (e.g. the race categories, listed on
  // Races > Complete Races List), or hideInMenu: true set by the page's
  // getEntries (e.g. Class Archetypes hides each class's archetypes). Hidden
  // entries stay reachable through links.
  function isHiddenInMenu(entry){
    return Boolean(entry && (entry.hideInMenu === true || (entry.data && entry.data.hide_in_menu === true)));
  }

  // The navigation page shows an entry's shorter "nav_label" when its data has
  // one; the sidebar and the entry's page title keep the full name.
  function menuEntries(entries){
    return entries.map(entry => {
      const navLabel = entry.data && typeof entry.data.nav_label === 'string' ? entry.data.nav_label.trim() : '';
      return navLabel ? Object.assign({}, entry, { label: navLabel }) : entry;
    });
  }

  function entryIndexHtml(id, allEntries, selectedIndex, linkClass, listClass = '', { columns = 1, pinnedColumns = columns, linkEmptyHeadings = true } = {}){
    const groups = [];
    let current = null;
    function push(type, entry){
      if (!current || current.type !== type) {
        current = { type, entries: [] };
        groups.push(current);
      }
      current.entries.push(entry);
    }

    // Visible entries only; each keeps its index in the full list.
    const entries = [];
    for (let index = 0; index < allEntries.length; index++) {
      if (isHiddenInMenu(allEntries[index])) {
        index += getChildEntries(allEntries, index).length;
        continue;
      }
      entries.push(Object.assign({}, allEntries[index], { index }));
    }
    // When the open entry is hidden, its nearest visible parent is marked instead.
    if (selectedIndex >= 0 && !entries.some(entry => entry.index === selectedIndex)) {
      let depth = (allEntries[selectedIndex] && allEntries[selectedIndex].depth) || 0;
      for (let index = selectedIndex - 1; index >= 0; index--) {
        const candidateDepth = allEntries[index].depth || 0;
        if (candidateDepth >= depth) continue;
        depth = candidateDepth;
        if (entries.some(entry => entry.index === index)) { selectedIndex = index; break; }
      }
    }

    for (let position = 0; position < entries.length; position++) {
      const entry = entries[position];
      const depth = entry.depth || 0;
      const isPinned = depth === 0 && entry.data && entry.data.pinned === true;
      const children = depth === 0 ? getChildEntries(entries, position) : [];

      if (isPinned && children.length) {
        groups.push({ type: 'heading', heading: entry, entries: children });
        current = null;
        position += children.length;
      } else if (isPinned) {
        push('pinned', entry);
      } else {
        push('plain', entry);
      }
    }

    return `<div class="content-entry-groups">${groups.map((group, position) => {
      if (group.type === 'heading') {
        const { heading } = group;
        const selected = heading.index === selectedIndex;
        // With linkEmptyHeadings: false, a sub-heading whose page has no text of
        // its own (only sub-pages) is a plain label, unless it shows a Contents
        // index of its sub-pages ("show_index": true, e.g. Conditions > Negative).
        if (!linkEmptyHeadings && !hasOwnContent(heading.data) && !(heading.data && heading.data.show_index === true)) {
          return `
          <span class="${linkClass} content-entry-heading content-entry-heading--static">${escapeHtml(heading.label || '')}</span>
          ${entryListHtml(id, group.entries, selectedIndex, linkClass, listClass, { columns })}`;
        }
        return `
          <a class="${linkClass} content-entry-heading${selected ? ' selected' : ''}"
            href="#${id}"
            data-content-page="${id}"
            data-content-entry="${heading.index}"
            ${selected ? 'aria-current="location"' : ''}
          >${escapeHtml(heading.label || '')}</a>
          ${entryListHtml(id, group.entries, selectedIndex, linkClass, listClass, { columns })}`;
      }
      if (group.type === 'pinned') {
        const lined = position < groups.length - 1 && groups[position + 1].type !== 'heading';
        return `<div class="content-entry-pinned${lined ? ' content-entry-pinned--lined' : ''}">
          ${entryListHtml(id, group.entries, selectedIndex, linkClass, listClass, {
            // A single pinned entry takes the full width.
            columns: group.entries.length > 1 ? pinnedColumns : 1
          })}
        </div>`;
      }
      return entryListHtml(id, group.entries, selectedIndex, linkClass, listClass, { columns });
    }).join('')}</div>`;
  }

  // All entries nested under entries[parentIndex] (they follow it with a
  // greater depth), with depth made relative to the parent's children. An entry
  // that already carries an `index` (from a filtered list) keeps it.
  function getChildEntries(entries, parentIndex){
    const parentDepth = entries[parentIndex].depth || 0;
    const children = [];
    for (let index = parentIndex + 1; index < entries.length; index++) {
      const depth = entries[index].depth || 0;
      if (depth <= parentDepth) break;
      const ownIndex = Number.isInteger(entries[index].index) ? entries[index].index : index;
      children.push(Object.assign({}, entries[index], { index: ownIndex, depth: depth - parentDepth - 1 }));
    }
    return children;
  }

  // Shared "Contents" index of an entry's sub-pages, for any page to place
  // after its own content. Hidden by default: shown only when the entry's data
  // sets "show_index": true (e.g. Conditions > Negative).
  function subPageIndexHtml(pageId, entries, selectedIndex){
    const entry = entries[selectedIndex];
    if (!entry || !entry.data || entry.data.show_index !== true) return '';
    const children = getChildEntries(entries, selectedIndex);
    if (!children.length) return '';
    return `
      <nav class="content-page-subpages" aria-label="${escapeHtml(entry.label || '')} pages">
        <h2 class="categoryheading">Contents</h2>
        ${entryListHtml(pageId, children, -1, 'navigation-page-link', 'navigation-page-list', { showSummary: true })}
      </nav>`;
  }

  // ---- Embeds ("content bubbles") ----------------------------------------------
  // An entry or section with "embeds": [{ page, path, id?, expanded? }] shows
  // each referenced section of another page in a bubble, read live from that
  // page's data. Every bubble is collapsible: its header ("From ..." + title)
  // stays visible and clicking it toggles the body.
  //   expanded: true  the body starts open; otherwise it starts collapsed.
  //   id: "x"         a content link to it written like any page link
  //                   ([Counterspell Action](#counterspell-action)) toggles it too.
  // Pages render a list with embedsHtml(embeds), or one bubble with
  // embedHtml(ref), both on window.ContentShell.

  function embedSectionHtml(node, depth){
    const headingLevel = Math.min(depth + 4, 6);
    return `<section class="content-embed-section">
      ${node.name ? `<h${headingLevel} class="content-embed-subtitle">${escapeHtml(node.name)}</h${headingLevel}>` : ''}
      ${typeof node.content === 'string' && node.content.trim()
        ? `<div class="content-embed-text">${htmlFormatDescription(node.content)}</div>`
        : ''}
      ${(node.sections || []).map(child => embedSectionHtml(child, depth + 1)).join('')}
    </section>`;
  }

  // Grid of entry links (the shared .content-link-grid styles in css/base.css),
  // e.g. Races > Complete Races List. items: [{ label, entry, note?, children? }]:
  // entry is the entry's index on page pageId; note (e.g. a count) shows on the
  // right; children (same shape) are indented under their item and kept in the
  // same column.
  function linkGridHtml(pageId, items){
    const itemHtml = item => `<li><a class="content-link-grid-link" href="#${pageId}" data-content-page="${pageId}" data-content-entry="${item.entry}">
        <span class="content-link-grid-name">${escapeHtml(String(item.label || ''))}</span>${item.note !== undefined && item.note !== null && item.note !== '' ? `<span class="content-link-grid-note">${escapeHtml(String(item.note))}</span>` : ''}
      </a>${Array.isArray(item.children) && item.children.length
        ? `<ul class="content-link-grid-children">${item.children.map(itemHtml).join('')}</ul>`
        : ''}</li>`;
    return `<ul class="content-link-grid">${(items || []).map(itemHtml).join('')}</ul>`;
  }

  // linkGridHtml items for a page's whole entry list, in its order: top-level
  // entries, each with its sub-entries as children. Entries for which
  // skip(entry) is true (e.g. the "Complete List" page itself) are left out.
  function entryGridItems(entries, skip = () => false){
    function itemsAt(list){
      const items = [];
      for (let position = 0; position < list.length; position++) {
        const entry = list[position];
        if (entry.depth || skip(entry)) continue;
        items.push({
          label: entry.label,
          entry: Number.isInteger(entry.index) ? entry.index : position,
          children: itemsAt(getChildEntries(list, position))
        });
      }
      return items;
    }
    return itemsAt(entries);
  }

  // Breadcrumb trail for any page, placed above its <h1>. steps: [{ label,
  // page?, entry? }] from the top down. A step with a page id is a link to that
  // page (and to its entry at that index, if given); the last step is the
  // current page, shown as plain text.
  function breadcrumbHtml(steps){
    const items = (steps || []).filter(step => step && step.label);
    if (!items.length) return '';
    const html = items.map((step, position) => {
      const label = escapeHtml(String(step.label));
      if (position === items.length - 1) return `<span aria-current="page">${label}</span>`;
      if (!step.page) return label;
      const entry = Number.isInteger(step.entry) ? ` data-content-entry="${step.entry}"` : '';
      const route = Number.isInteger(step.entry) ? `data-content-page="${step.page}"` : `data-rules-route="${step.page}"`;
      return `<a href="#${step.page}" ${route}${entry}>${label}</a>`;
    });
    return `<nav class="content-breadcrumb" aria-label="Breadcrumb">${html.join('<span class="content-breadcrumb-separator" aria-hidden="true">›</span>')}</nav>`;
  }

  let embedBodyCount = 0; // unique body ids for bubbles without an "id"

  function embedHtml(ref){
    const embedId = typeof ref.id === 'string' && ref.id ? ref.id : '';
    const expanded = ref.expanded === true;
    try {
      const { node, pageNode } = window.ContentEmbeds.resolveEmbed(pageData, ref);
      const entries = getEntries(ref.page);
      const entryIndex = entries.findIndex(entry => entry.data === pageNode);
      const page = getPage(ref.page);
      const sourceLabel = `${page ? page.title : ref.page}${entryIndex >= 0 ? ` › ${entries[entryIndex].label}` : ''}`;
      const source = entryIndex >= 0
        ? `<a href="#${ref.page}" data-content-page="${ref.page}" data-content-entry="${entryIndex}">${escapeHtml(sourceLabel)}</a>`
        : escapeHtml(sourceLabel);
      const title = node.name || node.sub_page_name || node.page_name || '';
      const header = `
        <div class="content-embed-source">From ${source}</div>
        ${title ? `<h3 class="content-embed-title">${escapeHtml(title)}</h3>` : ''}`;
      const body = `
        ${typeof node.content === 'string' && node.content.trim()
          ? `<div class="content-embed-text">${htmlFormatDescription(node.content)}</div>`
          : ''}
        ${(node.sections || []).map(child => embedSectionHtml(child, 0)).join('')}`;

      const bodyId = `content-embed-body-${embedId ? escapeHtml(embedId) : `auto-${++embedBodyCount}`}`;
      return `<aside class="content-embed content-embed--collapsible${expanded ? ' content-embed--open' : ''}"${embedId ? ` data-embed-id="${escapeHtml(embedId)}"` : ''}>
        <div class="content-embed-header" role="button" tabindex="0" aria-expanded="${expanded}"
          aria-controls="${bodyId}">${header}</div>
        <div class="content-embed-body" id="${bodyId}"${expanded ? '' : ' hidden'}>${body}</div>
      </aside>`;
    } catch (error) {
      console.error(error);
      return `<aside class="content-embed content-embed--error"${embedId ? ` data-embed-id="${escapeHtml(embedId)}"` : ''}><p class="content-error">${escapeHtml(error.message)}</p></aside>`;
    }
  }

  // Expands/collapses a collapsible bubble and syncs every control for it.
  function toggleEmbed(bubble){
    const body = bubble.querySelector('.content-embed-body');
    if (!body) return;
    body.hidden = !body.hidden;
    const expanded = String(!body.hidden);
    bubble.classList.toggle('content-embed--open', !body.hidden);
    const header = bubble.querySelector('.content-embed-header');
    if (header) header.setAttribute('aria-expanded', expanded);
    syncEmbedLinks(bubble);
  }

  // Content links to a bubble with an id ([label](#id)) mirror its open state.
  function syncEmbedLinks(bubble){
    const embedId = bubble.dataset.embedId;
    const main = document.getElementById('contentRouteContent');
    if (!embedId || !main) return;
    const body = bubble.querySelector('.content-embed-body');
    main.querySelectorAll(`a[href="#${CSS.escape(embedId)}"]`).forEach(link => {
      link.setAttribute('aria-expanded', String(!!body && !body.hidden));
    });
  }

  // Bubbles for an entry/section's "embeds" list (empty string when none).
  function embedsHtml(embeds){
    return Array.isArray(embeds) && embeds.length ? embeds.map(embedHtml).join('') : '';
  }

  // ---- Sidebar -------------------------------------------------------------

  function renderSidebar(){
    const nav = document.getElementById('contentSidebarNav');
    if (!nav) throw new Error('The content sidebar is missing.');
    // Pages with "in_sidebar": false in pages.json get no button.
    nav.innerHTML = allPages.filter(page => page.inSidebar !== false).map(page => page.url ? `
      <a class="pageheading" href="${page.url}#${page.id}">${escapeHtml(page.title)}</a>
    ` : `
      <a class="pageheading" href="#${page.id}" data-rules-route="${page.id}">${escapeHtml(page.title)}</a>
      <nav class="rules-sidebar-toc" data-rules-toc="${page.id}" aria-label="${escapeHtml(page.title)} sections" hidden></nav>
    `).join('');
  }

  function updateSidebar(route){
    // Only sidebar headings track the open page; other route links (top menu,
    // content links) keep their own styling.
    document.querySelectorAll('#contentSidebarNav [data-rules-route]').forEach((link) => {
      const isCurrent = link.dataset.rulesRoute === route;
      link.classList.toggle('current', isCurrent);
      if (isCurrent) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    document.querySelectorAll('#contentSidebarNav [data-rules-toc]').forEach((toc) => {
      const id = toc.dataset.rulesToc;
      if (id !== route) {
        toc.hidden = true;
        toc.innerHTML = '';
        return;
      }
      let entries = [];
      try { entries = getEntries(id); } catch (error) { /* shown in main */ }
      toc.hidden = entries.length === 0;
      toc.innerHTML = entries.length
        ? entryIndexHtml(id, entries, selectedIndexFor(id, entries), 'link', '', {
            columns: getPage(id).sidebarColumns || getPage(id).columns,
            pinnedColumns: getPage(id).sidebarPinnedColumns || getPage(id).sidebarColumns || getPage(id).columns
          })
        : '';
    });
  }

  // ---- Main content ----------------------------------------------------------

  // Address of a "#<page>" or "#<page>/…" link whose page is in another section
  // (e.g. #magic in Classes), or '' when the link stays in this one.
  function elsewhereUrl(hash){
    const id = String(hash || '').replace(/^#/, '').split('/')[0];
    return Object.hasOwn(pagesElsewhere, id) ? `${pagesElsewhere[id]}#${String(hash).replace(/^#/, '')}` : '';
  }

  function pointLinksElsewhere(root){
    root.querySelectorAll('a[href^="#"]').forEach(link => {
      const url = elsewhereUrl(link.getAttribute('href'));
      if (!url) return;
      link.setAttribute('href', url);
      link.removeAttribute('data-rules-route');
    });
  }

  function renderMain(route){
    const mount = document.getElementById('contentRouteContent');
    if (!mount) return;
    const page = getPage(route);
    mount.innerHTML = templates[route] || '';

    const handler = handlers[route];
    if (!handler || typeof handler.render !== 'function') return;
    try {
      const entries = getEntries(route);
      const selectedIndex = Math.max(0, Math.min(selectedIndexFor(route, entries), entries.length - 1));
      handler.render(mount, { page, data: pageData[route], entries, selectedIndex });
      markBoldLabels(mount);
      mergeSingleHeadings(mount);
      formatClassSkillBlocks(mount);
      mount.querySelectorAll('.content-embed--collapsible[data-embed-id]').forEach(syncEmbedLinks);
      // Optional page-specific touch-ups after rendering (e.g. table styling).
      if (typeof handler.decorate === 'function') handler.decorate(mount, { page, entries, selectedIndex });
      pointLinksElsewhere(mount);
    } catch (error) {
      mount.innerHTML = `<p class="content-error">${escapeHtml(error.message || `Could not load ${page.title}.`)}</p>`;
      console.error(`Unable to render content page "${route}":`, error);
    }
  }

  // ---- Routing ---------------------------------------------------------------

  function getRoute(){
    const route = resolveRoute(String(location.hash || '').replace(/^#/, '').trim());
    return getPage(route) ? route : LANDING_ROUTE;
  }

  function navigate(route, { entry, updateHash = true } = {}){
    route = resolveRoute(route);
    const page = getPage(route);
    if (!page) return;
    if (entry !== undefined) selectedEntry.set(route, Number(entry) || 0);

    const title = document.getElementById('contentTitle');
    if (title) title.textContent = page.title;
    updateSidebar(route);
    renderMain(route);

    if (updateHash) history.replaceState(null, '', `#${route}`);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }

  // Section link "#<page>/<entry>/<section>/…" (each step a slug of its name,
  // e.g. #combat/combat-actions/counterspell): opens the entry on that page and
  // scrolls to the section, following nested section names in order.
  const slugOf = text => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function followSectionLink(href){
    const steps = decodeURIComponent(href.replace(/^#/, '')).split('/').map(step => step.trim()).filter(Boolean);
    if (steps.length < 2 || !getPage(steps[0]) || steps[0] === NAVIGATION_ROUTE || steps[0] === LANDING_ROUTE) return false;
    let entries = [];
    try { entries = getEntries(steps[0]); } catch (error) { return false; }
    // When several entries share the name, the highest-level one wins (e.g. the
    // Brawler class over the fighter's Brawler archetype).
    let entryIndex = -1;
    entries.forEach((entry, index) => {
      if (slugOf(entry.label) !== steps[1]) return;
      if (entryIndex < 0 || (entry.depth || 0) < (entries[entryIndex].depth || 0)) entryIndex = index;
    });
    if (entryIndex < 0) return false;
    navigate(steps[0], { entry: entryIndex });

    const main = document.getElementById('contentRouteContent');
    let target = null;
    let scope = main;
    for (const step of steps.slice(2)) {
      const title = scope && Array.from(scope.querySelectorAll('.content-page-rule-title'))
        // data-name: the plain section name when the heading also shows a note.
        .find(heading => (heading.dataset.name && slugOf(heading.dataset.name) === step)
          || slugOf(heading.textContent.split('(')[0]) === step || slugOf(heading.textContent) === step);
      if (!title) break;
      target = title;
      scope = title.closest('.content-page-rule');
    }
    if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
    return true;
  }

  document.addEventListener('click', (event) => {
    const sectionLink = event.target.closest('a[href^="#"]:not([data-rules-route])');
    if (sectionLink && sectionLink.getAttribute('href').includes('/') && followSectionLink(sectionLink.getAttribute('href'))) {
      event.preventDefault();
      return;
    }

    const entryLink = event.target.closest('[data-content-entry]');
    if (entryLink) {
      event.preventDefault();
      navigate(entryLink.dataset.contentPage, { entry: entryLink.dataset.contentEntry });
      return;
    }

    // Link to a collapsible embed on this page (href="#<embed id>"): toggle it.
    const main = document.getElementById('contentRouteContent');
    const hashLink = event.target.closest('a[href^="#"]');
    if (hashLink && main) {
      const embedId = decodeURIComponent(hashLink.getAttribute('href').slice(1));
      const bubble = embedId
        ? main.querySelector(`.content-embed--collapsible[data-embed-id="${CSS.escape(embedId)}"]`)
        : null;
      if (bubble) {
        event.preventDefault();
        toggleEmbed(bubble);
        return;
      }
    }

    // Click on a collapsible bubble's header (but not on its "From" link): toggle it.
    const embedHeader = !hashLink && event.target.closest('.content-embed-header');
    if (embedHeader) {
      toggleEmbed(embedHeader.closest('.content-embed'));
      return;
    }

    // In-page anchor (e.g. a table cell linking to #universal-monster-rule-x):
    // scroll to it without replacing the route in the URL.
    const anchor = event.target.closest('a[href^="#"]:not([data-rules-route])');
    if (anchor) {
      const targetId = decodeURIComponent(anchor.getAttribute('href').slice(1));
      const main = document.getElementById('contentRouteContent');
      const target = targetId && document.getElementById(targetId);
      if (target && main && main.contains(target)) {
        event.preventDefault();
        target.scrollIntoView({ block: 'start', behavior: 'instant' });
        return;
      }
    }

    const routeLink = event.target.closest('[data-rules-route]');
    if (!routeLink) return;
    event.preventDefault();
    const route = routeLink.dataset.rulesRoute;
    // Clicking the heading of the page already open returns to navigation.
    const isOpenHeading = routeLink.classList.contains('pageheading') &&
      routeLink.closest('#contentSidebarNav') && route === getRoute();
    navigate(isOpenHeading ? LANDING_ROUTE : route);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const header = event.target.closest && event.target.closest('.content-embed-header');
    if (!header || event.target !== header) return;
    event.preventDefault();
    toggleEmbed(header.closest('.content-embed'));
  });

  window.addEventListener('hashchange', () => {
    const route = resolveRoute(String(location.hash || '').replace(/^#/, '').trim());
    if (getPage(route)) navigate(route, { updateHash: false });
    else if (elsewhereUrl(route)) location.replace(elsewhereUrl(route));
  });

  // Read-only API for the navigation page (and any page that needs it).
  window.ContentShell = {
    pages: () => pageList.slice(),
    getEntries,
    getChildEntries,
    menuEntries,
    breadcrumbHtml,
    linkGridHtml,
    entryGridItems,
    subPageIndexHtml,
    embedHtml,
    embedsHtml,
    entryListHtml,
    entryIndexHtml,
    highlightValueChanges,
    navigate
  };

  renderSidebar();
  // A section link in the address (e.g. from a list page:
  // content.html#game_master/creature-types/…/dragon) opens that section.
  // One for a page that only another section has goes there.
  const startHash = String(location.hash || '');
  if (elsewhereUrl(startHash)) location.replace(elsewhereUrl(startHash));
  else if (!(startHash.includes('/') && followSectionLink(startHash))) navigate(getRoute(), { updateHash: false });
})();
