// Class Features content page: template.js + a decorate() step for this page's tables.
(function(){
  const PAGE_ID = 'class_features';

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

  // "features_list": true (Class Features Complete List): every other page as a
  // grid of links, in the sidebar's order (pages alphabetically, each followed
  // by its sub-pages, indented).
  function featuresListHtml(pageId, entries){
    const shell = window.ContentShell;
    return shell.linkGridHtml(pageId, shell.entryGridItems(entries, entry => entry.data.features_list === true));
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
        ${pageData.features_list === true ? featuresListHtml(page.id, entries) : ''}
        <div class="content-page-rules">
          ${subSections.map(rule => renderRule(rule, 0, pageData.anchor_prefix)).join('')}
        </div>
      </article>`;
  }

  window.CONTENT_PAGE_HANDLERS = window.CONTENT_PAGE_HANDLERS || {};

  // ---- Page-specific styling (runs after render via the shell's decorate hook) ----

  // Titled tables: format.js puts the title <h4> right before the table wrap.
  function tablesTitled(mount, pattern){
    return Array.from(mount.querySelectorAll('.desc-table-wrap')).filter(wrap => {
      const title = wrap.previousElementSibling;
      return title && title.matches('.entry-section-title') && pattern.test(title.textContent.trim());
    });
  }

  // Sections whose own heading matches (not a nested section's heading).
  function sectionsTitled(mount, pattern){
    return Array.from(mount.querySelectorAll('.content-page-rule')).filter(section => {
      const title = section.querySelector(':scope > .content-page-rule-title');
      return title && pattern.test(title.textContent.trim());
    });
  }

  // Gold-highlight a cell when its value differs from the row above, per column.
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

  // Runs of "- item" lines in a text block become a bulleted list.
  function bulletRuns(text){
    const lines = text.innerHTML.split(/<br\s*\/?>/i);
    const out = [];
    let items = null;
    for (const line of lines) {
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
      ? `<ul class="class-feature-bullets">${part.map(item => `<li>${item}</li>`).join('')}</ul>`
      : part)
      .join('<br>')
      .replace(/<br>(<ul class="class-feature-bullets">)/g, '$1')
      .replace(/(<\/ul>)<br>/g, '$1');
  }

  // Pages whose table cells link to the section of the same name on the page.
  const LINKED_TABLE_PAGES = /^(Animal Companion Archetypes|Animal Companions List|Animal Tricks|Arcane Discoveries|Arcane Schools|Elemental Arcane Schools|Arcanist Exploits|Arcanist Greater Exploits|Bard Masterpieces|Blessings|Bloodrager Bloodlines|Domains|Discoveries|Grand Discoveries|Eidolon Evolutions|Eidolon Templates|Inquisitions|Investigator Talents|Magus Arcana|Ninja Tricks|Ninja Master Tricks|Oracle Curses|Oracle Mysteries|Orders|Samurai Orders|Rage Powers|Blood Rage Powers|Totemic Rage Powers|Rogue Talents|Advanced Rogue Talents|Shaman Spirits|Slayer Talents|Advanced Slayer Talents|Sorcerer Bloodlines|Witch Hexes|Witch Grand Hexes|Witch Major Hexes|Witch Patrons|Skills Unlocked)$/;
  // Names compare without case, punctuation or an ability type: "Link (Ex)" = "link".
  const normalizeName = text => text.replace(/\((?:Ex|Su|Sp)\)/gi, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  // Cells to link by default, per table: every cell of a name-list table
  // (single merged heading), only the first (name) column of a table with
  // column headings.
  function nameCellGroups(mount){
    return Array.from(mount.querySelectorAll('.desc-table-wrap')).map(wrap =>
      Array.from(wrap.querySelectorAll(wrap.classList.contains('desc-table-wrap--single-heading')
        ? 'tbody td'
        : 'tbody td:first-child')));
  }

  // Each table cell whose text names a section on this page becomes an in-page
  // link to that section's heading (the shell scrolls to "#id" links). With
  // splitList, each comma-separated item of a cell is linked on its own.
  // With no cells given, each table is linked only if more than half of its
  // name cells match a section, so other tables on the page (dice ranges,
  // dragon colours, sizes) don't get stray links ("Black" -> "Black Blood").
  // With includeLabels, bold "Name:" labels in the text are targets too (for
  // abilities written as paragraphs, e.g. Eidolons > Special); a section
  // heading of the same name still wins.
  function linkTableCellsToSections(mount, cells = null, { splitList = false, requireMajority = false, includeLabels = false } = {}){
    if (!cells) {
      nameCellGroups(mount).forEach(group => linkTableCellsToSections(mount, group, { requireMajority: true }));
      return;
    }
    if (!cells.length) return;
    const headings = new Map(); // name -> { id, depth }
    mount.querySelectorAll('.content-page-rule-title').forEach(title => {
      const key = normalizeName(title.textContent);
      if (!key || headings.has(key)) return;
      if (!title.id) title.id = `class-feature-${key.replace(/ /g, '-')}`;
      let depth = 0;
      for (let node = title.parentElement; node && node !== mount; node = node.parentElement) {
        if (node.classList.contains('content-page-rule')) depth++;
      }
      headings.set(key, { id: title.id, depth });
    });
    if (includeLabels) {
      mount.querySelectorAll('.content-page-rule-description b.format-label').forEach(label => {
        const key = normalizeName(label.textContent.replace(/:\s*$/, ''));
        if (!key || headings.has(key)) return;
        if (!label.id) label.id = `class-feature-label-${key.replace(/ /g, '-')}`;
        let depth = 1;
        for (let node = label.parentElement; node && node !== mount; node = node.parentElement) {
          if (node.classList.contains('content-page-rule')) depth++;
        }
        headings.set(key, { id: label.id, depth });
      });
    }
    const findHeading = text => {
      const key = normalizeName(text);
      if (!key) return null;
      // The least-nested section named exactly that or starting with it
      // ("Elemental" -> "Elemental Companion", "Liberation" -> "Liberation
      // Domain" rather than its nested "Liberation (Su)"); exact names win ties.
      const candidates = Array.from(headings.entries())
        .filter(([name]) => name === key || name.startsWith(`${key} `))
        .map(([name, value]) => Object.assign({ exact: name === key }, value));
      if (!candidates.length) return null;
      const top = Math.min(...candidates.map(value => value.depth));
      const best = candidates.filter(value => value.depth === top);
      const exact = best.filter(value => value.exact);
      const heading = exact.length === 1 ? exact[0] : (best.length === 1 ? best[0] : null);
      return heading || null;
    };
    if (requireMajority) {
      const named = Array.from(cells).filter(cell => cell.textContent.trim());
      const matched = named.filter(cell => findHeading(cell.textContent)).length;
      if (!named.length || matched * 2 <= named.length) return;
    }
    Array.from(cells).forEach(cell => {
      if (cell.querySelector('a')) return;
      if (splitList) {
        const parts = cell.textContent.split(',');
        if (!parts.some(part => findHeading(part))) return;
        cell.innerHTML = parts.map(part => {
          const heading = findHeading(part);
          const text = escapeHtml(part.trim());
          return heading ? `<a class="content-link" href="#${heading.id}">${text}</a>` : text;
        }).join(', ');
        return;
      }
      const heading = findHeading(cell.textContent);
      if (heading) cell.innerHTML = `<a class="content-link" href="#${heading.id}">${cell.innerHTML}</a>`;
    });
  }

  // Domains: a subdomain is described under each of its domains, so each
  // subdomain in a row's comma-separated Subdomains cell links to the copy
  // under that row's domain. Domain cells are left to linkTableCellsToSections
  // ("Air" -> "Air Domain").
  function linkDomainTables(mount){
    const domainRules = new Map(); // "air" -> the "Air Domain" section
    mount.querySelectorAll('.content-page-rule-title').forEach(title => {
      const match = title.textContent.trim().match(/^(.+) Domain$/);
      if (match) domainRules.set(normalizeName(match[1]), title.closest('.content-page-rule'));
    });
    const linkPart = (part, rule) => {
      const text = escapeHtml(part.trim());
      const key = normalizeName(part);
      const title = rule && key && Array.from(rule.querySelectorAll('.content-page-rule-title'))
        .find(node => normalizeName(node.textContent) === key);
      if (!title) return text;
      if (!title.id) title.id = `class-feature-${normalizeName(rule.querySelector('.content-page-rule-title').textContent).replace(/ /g, '-')}-${key.replace(/ /g, '-')}`;
      return `<a class="content-link" href="#${title.id}">${text}</a>`;
    };
    mount.querySelectorAll('.desc-table').forEach(table => {
      const head = table.tHead && table.tHead.rows[0];
      if (!head || head.cells[0].textContent.trim() !== 'Domains' || !table.tBodies[0]) return;
      Array.from(table.tBodies[0].rows).forEach(row => {
        const cell = row.cells[1];
        if (!cell || !cell.textContent.trim() || cell.querySelector('a')) return;
        const rule = domainRules.get(normalizeName(row.cells[0].textContent));
        cell.innerHTML = cell.textContent.split(',').map(part => linkPart(part, rule)).join(', ');
      });
    });
  }

  function decorate(mount){
    const pageTitle = mount.querySelector('.content-page-title');
    if (pageTitle && pageTitle.textContent.trim() === 'Domains') linkDomainTables(mount);
    if (pageTitle && LINKED_TABLE_PAGES.test(pageTitle.textContent.trim())) linkTableCellsToSections(mount);
    // Animal Companions: the abilities in the base table's Special column link
    // to their descriptions under Special.
    linkTableCellsToSections(mount,
      mount.querySelectorAll('.desc-table-wrap--animal-companion-base-statistics tbody td:last-child'),
      { splitList: true });
    // Inquisitions: each inquisition in the "Suggested Inquisitions" column of
    // the deity table links to its description.
    if (pageTitle && pageTitle.textContent.trim() === 'Inquisitions') {
      linkTableCellsToSections(mount,
        Array.from(mount.querySelectorAll('.desc-table')).filter(table =>
          table.tHead && /Suggested Inquisitions/i.test(table.tHead.textContent))
          .flatMap(table => Array.from(table.querySelectorAll('tbody td:nth-child(2)'))),
        { splitList: true });
    }
    // Familiars: the Special column of the familiar ability table links to
    // the "Name:" paragraphs under Familiar Ability Descriptions.
    if (pageTitle && pageTitle.textContent.trim() === 'Familiars') {
      linkTableCellsToSections(mount,
        Array.from(mount.querySelectorAll('.desc-table')).filter(table => {
          const head = table.tHead && table.tHead.rows[0];
          return head && head.cells.length > 1 && head.cells[head.cells.length - 1].textContent.trim() === 'Special';
        }).flatMap(table => Array.from(table.querySelectorAll('tbody td:last-child'))),
        { splitList: true, includeLabels: true });
    }
    // Eidolons: the Special column links to the abilities, written as
    // "Name (Ex): …" paragraphs under Base Statistic Descriptions > Special.
    linkTableCellsToSections(mount,
      mount.querySelectorAll('.desc-table-wrap--eidolon-base-statistics tbody td:last-child'),
      { splitList: true, includeLabels: true });
    mount.querySelectorAll('.desc-table-wrap--animal-companion-base-statistics').forEach(wrap => {
      const head = wrap.querySelector('thead tr');
      highlightValueChanges(wrap, 1, head ? head.cells.length - 2 : undefined);
    });
    // Eidolon table: like the class tables, the first value of each stat column
    // and every value that changes from the row above are theme-coloured.
    mount.querySelectorAll('.desc-table-wrap--eidolon-base-statistics').forEach(wrap => {
      const head = wrap.querySelector('thead tr');
      highlightValueChanges(wrap, 1, head ? head.cells.length - 2 : undefined);
    });
    // Eidolon base forms: the stat names ("Size Medium; Speed 30 ft.; …") get
    // the theme-coloured bold label style.
    sectionsTitled(mount, /^Eidolon Base Forms$/).forEach(section => {
      section.querySelectorAll(':scope > .content-page-rule > .content-page-rule-description').forEach(text => {
        text.innerHTML = text.innerHTML.replace(
          /(^|;\s*|<br>)(Size|Speed|AC|Saves|Attacks?|Ability Scores)(?= )/g,
          '$1<b class="format-label">$2</b>');
      });
    });
    sectionsTitled(mount, /^Eidolon Base Forms$/).forEach(section => {
      const text = section.querySelector(':scope > .content-page-rule-description');
      if (text) bulletRuns(text);
    });
    // Witch patrons: the spell levels ("2nd jump, 4th aid, …") get the
    // theme-coloured bold label style.
    sectionsTitled(mount, /^Witch Patron Descriptions$/).forEach(section => {
      section.querySelectorAll(':scope > .content-page-rule > .content-page-rule-description').forEach(text => {
        text.innerHTML = text.innerHTML.replace(/(^|, |<\/b> )(\d+(?:st|nd|rd|th))(?= )/g, '$1<b class="format-label">$2</b>');
      });
    });
    sectionsTitled(mount, /^[1-4]-Point Evolutions$/).forEach(section => {
      section.classList.add('class-rule--point-evolutions');
    });
  }

  window.CONTENT_PAGE_HANDLERS[PAGE_ID] = { getEntries, render, decorate };
})();
