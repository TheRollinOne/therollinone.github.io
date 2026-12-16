// Game Master content page: a copy of template.js (see that file for how to add a page).
(function(){
  const PAGE_ID = 'game_master';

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
    // Third-party entries ("third_party": true) get a note after their name;
    // data-name keeps the plain name for section links (content-shell.js).
    const thirdParty = rule.third_party === true;
    const heading = typeof rule.name === 'string' && rule.name.trim()
      ? `<h${headingLevel} class="content-page-rule-title"${anchorPrefix && depth === 0 ? ` id="${anchorId(anchorPrefix, rule.name)}"` : ''}${thirdParty ? ` data-name="${escapeHtml(rule.name)}" data-third-party="true"` : ''}>${escapeHtml(rule.name)}${thirdParty ? '<span class="game-master-3pp-note">— Third Party Publisher</span>' : ''}</h${headingLevel}>`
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

  // Pages whose runs of "- item" lines are shown as bulleted lists.
  const BULLET_PAGES = new Set(['Creature Types', 'Creature Subtypes',
    'Adept', 'Aristocrat', 'Commoner', 'Expert', 'Warrior']);   // NPC classes (Creating a NPC sub-pages)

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
      ? `<ul class="game-master-bullets">${part.map(item => `<li>${item}</li>`).join('')}</ul>`
      : part)
      .join('<br>')
      .replace(/(?:<br>)+(<ul class="game-master-bullets">)/g, '$1')
      .replace(/(<\/ul>)(?:<br>)+/g, '$1');
  }

  // Table links (e.g. Creature Subtypes List) to a third-party section on the
  // page get a small "3pp" tag after the link, outside it.
  function tagThirdPartyLinks(mount){
    const slugOf = text => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const thirdParty = new Set(Array.from(mount.querySelectorAll('.content-page-rule-title[data-third-party]'))
      .map(heading => slugOf(heading.dataset.name)));
    if (!thirdParty.size) return;
    mount.querySelectorAll('.desc-table a.content-link').forEach(link => {
      const step = (link.getAttribute('href') || '').split('/').pop();
      if (!thirdParty.has(step) || link.nextElementSibling?.classList.contains('game-master-3pp-tag')) return;
      link.insertAdjacentHTML('afterend', '<span class="game-master-3pp-tag">3pp</span>');
    });
  }

  // Tables whose column headings are split over two lines at their last space
  // ("Melee Basic" -> "Melee" / "Basic"), keeping many narrow columns readable.
  const TWO_LINE_HEADER_TABLES = new Set(['NPC Ability Scores', 'Adept Spell Slots Progression']);
  function twoLineHeaders(mount){
    mount.querySelectorAll('.desc-table-wrap').forEach(wrap => {
      const title = wrap.previousElementSibling;
      if (!title || !title.matches('.entry-section-title') || !TWO_LINE_HEADER_TABLES.has(title.textContent.trim())) return;
      wrap.querySelectorAll('thead th').forEach(th => {
        const text = th.textContent.trim();
        const at = text.lastIndexOf(' ');
        if (at > 0) th.innerHTML = `${escapeHtml(text.slice(0, at))}<br>${escapeHtml(text.slice(at + 1))}`;
      });
    });
  }

  // Tables whose columns after the first are a little narrower than usual.
  const NARROW_COLUMN_TABLES = new Set(['NPC Ability Scores', 'Racial Ability Adjustments']);
  function narrowColumns(mount){
    mount.querySelectorAll('.desc-table-wrap').forEach(wrap => {
      const title = wrap.previousElementSibling;
      if (title && title.matches('.entry-section-title') && NARROW_COLUMN_TABLES.has(title.textContent.trim())) {
        wrap.classList.add('game-master-narrow-columns');
      }
    });
  }

  // NPC class "<Class> Level Progression" (BAB and saves) and "<Class> Spell
  // Slots Progression" tables: laid out like the Classes page tables, with
  // each changed value theme-coloured.
  function levelProgressionTables(mount){
    mount.querySelectorAll('.desc-table-wrap').forEach(wrap => {
      const title = wrap.previousElementSibling;
      if (!title || !title.matches('.entry-section-title')) return;
      const text = title.textContent.trim();
      const lastColumn = /Level Progression$/i.test(text) ? 4
        : /Spell Slots Progression$/i.test(text) ? undefined : null;
      if (lastColumn === null) return;
      wrap.classList.add('game-master-level-table');
      window.ContentShell.highlightValueChanges(wrap, 1, lastColumn, { numericOnly: true });
    });
  }

  function decorate(mount){
    twoLineHeaders(mount);
    levelProgressionTables(mount);
    narrowColumns(mount);
    const pageTitle = mount.querySelector('.content-page-title');
    if (!pageTitle || !BULLET_PAGES.has(pageTitle.textContent.trim())) return;
    mount.querySelectorAll('.content-page-description, .content-page-rule-description').forEach(bulletRuns);
    tagThirdPartyLinks(mount);
  }

  window.CONTENT_PAGE_HANDLERS = window.CONTENT_PAGE_HANDLERS || {};
  window.CONTENT_PAGE_HANDLERS[PAGE_ID] = { getEntries, render, decorate };
})();
