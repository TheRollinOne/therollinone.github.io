// Equipment content page (data/equipment.json): gear from Ultimate Equipment,
// one page per Chapter 2 section (Adventuring Gear, Clothing, ...)
// with one section per item. Each item section carries its stats ("price",
// "weight", and where relevant "craft_dc", "passage" or weapon
// fields), or "variants" ([{ name, price, weight, ... }]) for items sold in
// several versions; they are shown above its text. Poisons keep only "price";
// their stat line (**Type** ...; **Save** ...) is their content. Built from the
// template page.
(function(){
  const PAGE_ID = 'equipment';

  // Top-level section headings get id="<anchor_prefix>-<slug>" when the page
  // data sets "anchor_prefix", so in-page links (#prefix-slug) can jump to them.
  function anchorId(prefix, name){
    const slug = String(name).split('(')[0].trim().toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return slug ? `${prefix}-${slug}` : '';
  }

  // Item stat fields, in display order, with their labels.
  const STAT_FIELDS = [
    ['price', 'Price'], ['passage', 'Passage (per mile)'], ['damage', 'Damage'],
    ['critical', 'Critical'], ['range', 'Range'], ['weight', 'Weight'],
    ['type', 'Damage Type'], ['special', 'Special'], ['craft_dc', 'Craft DC']
  ];

  const INLINE_FIELDS = ['price', 'weight', 'craft_dc'];
  const WEAPON_LINES = [['damage', 'critical', 'range', 'type'], ['price', 'weight', 'special']];

  // An item's stats ("price", "weight", "craft_dc", ...) as label lines, or
  // its "variants" ([{ name, price, weight, ... }], e.g. Common / Masterwork)
  // as a small table with one column per field the variants use.
  function itemStatsHtml(rule){
    const value = text => String(text).replace(/\|/g, '/').trim();
    let text = '';
    if (Array.isArray(rule.variants) && rule.variants.length) {
      const fields = STAT_FIELDS.filter(([key]) => rule.variants.some(variant => variant[key] !== undefined));
      text = [
        `>>Type / ${fields.map(([, label]) => label).join(' / ')}`,
        ...rule.variants.map(variant =>
          [variant.name, ...fields.map(([key]) => variant[key] !== undefined ? variant[key] : '—')].map(value).join(' | '))
      ].join('\n');
    } else {
      // Stats share lines, joined by " — ": weapons get "Damage — Critical —
      // Range — Damage Type" then "Price — Weight — Special"; price, weight and
      // craft DC alone share one line; items with other stats (transport)
      // keep one stat per line.
      const label = key => STAT_FIELDS.find(([k]) => k === key)[1];
      const stat = key => `**${label(key)}:** ${value(rule[key])}`;
      const present = STAT_FIELDS.map(([key]) => key).filter(key => rule[key] !== undefined);
      let lines;
      if (rule.damage !== undefined) {
        // Weapon stats with no value ("—") are left out.
        lines = WEAPON_LINES.map(keys => keys.filter(key => rule[key] !== undefined && value(rule[key]) !== '—'));
        const rest = present.filter(key => !WEAPON_LINES.flat().includes(key));
        if (rest.length) lines.push(...rest.map(key => [key]));
      } else if (present.every(key => INLINE_FIELDS.includes(key))) {
        lines = [present];
      } else {
        lines = present.map(key => [key]);
      }
      text = lines.filter(keys => keys.length).map(keys => keys.map(stat).join(' — ')).join('\n');
    }
    return text ? `<div class="content-page-rule-description equipment-item-stats">${htmlFormatDescription(text)}</div>` : '';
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
      ${itemStatsHtml(rule)}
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
      throw new Error('The equipment data must include at least one page.');
    }
    if (data.pages.some(page =>
      !page || typeof page.page_name !== 'string' || !page.page_name.trim()
    )) {
      throw new Error('Each equipment page must include a page_name.');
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

  // "equipment_list": true (Equipment Complete List): every other page as a
  // grid of links, in the sidebar's order.
  function equipmentListHtml(pageId, entries){
    const shell = window.ContentShell;
    return shell.linkGridHtml(pageId, shell.entryGridItems(entries, entry => entry.data.equipment_list === true));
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
        ${pageData.equipment_list === true ? equipmentListHtml(page.id, entries) : ''}
        <div class="content-page-rules">
          ${subSections.map(rule => renderRule(rule, 0, pageData.anchor_prefix)).join('')}
        </div>
      </article>`;
  }

  window.CONTENT_PAGE_HANDLERS = window.CONTENT_PAGE_HANDLERS || {};
  // Bold terms in item text (**Type**, **Save**, ... in poison stat lines)
  // take the theme colour, like Label: labels. Table group rows (text in the
  // first cell only, e.g. "Ranged Weapons | | |") become one merged cell.
  function decorate(mount){
    mount.querySelectorAll('.content-page-rule-description b').forEach(bold => bold.classList.add('format-label'));
    mount.querySelectorAll('.desc-table tbody tr').forEach(row => {
      const cells = Array.from(row.cells);
      if (cells.length < 2 || !cells[0].textContent.trim() || cells.slice(1).some(cell => cell.textContent.trim())) return;
      cells.slice(1).forEach(cell => cell.remove());
      cells[0].colSpan = cells.length;
      cells[0].classList.add('equipment-table-group');
    });
    // Weapon variant tables (Pellet Grenade): narrower Price, Critical, Range
    // and Weight columns.
    mount.querySelectorAll('.equipment-item-stats .desc-table').forEach(table => {
      const headers = Array.from(table.querySelectorAll('thead th')).map(th => th.textContent.trim().toLowerCase());
      if (!headers.includes('critical')) return;
      headers.forEach((header, index) => {
        if (!['price', 'critical', 'range', 'weight'].includes(header)) return;
        table.querySelectorAll(`tr > :nth-child(${index + 1})`).forEach(cell => cell.classList.add('equipment-narrow-column'));
      });
    });
  }

  window.CONTENT_PAGE_HANDLERS[PAGE_ID] = { getEntries, render, decorate };
})();
