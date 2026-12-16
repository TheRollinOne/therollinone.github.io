// Races content page (data/races.json): one entry per race, with its
// description, Racial Traits and Favored Class Options. Built from the
// template page.
(function(){
  const PAGE_ID = 'races';

  // Top-level section headings get id="<anchor_prefix>-<slug>" when the page
  // data sets "anchor_prefix", so in-page links (#prefix-slug) can jump to them.
  function anchorId(prefix, name){
    const slug = String(name).split('(')[0].trim().toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return slug ? `${prefix}-${slug}` : '';
  }

  // "ability_modifiers": ["+2 Constitution", "–2 Charisma", ...] on a section
  // (Racial Traits) -> one large tag per modifier, above the section text.
  // A value starting with "-" or "–" is a malus and is styled apart.
  // Bonuses always come first, then maluses, each keeping its data order.
  function abilityModifierTags(modifiers){
    if (!Array.isArray(modifiers) || !modifiers.length) return '';
    const tags = modifiers.map(modifier => {
      const text = String(modifier).trim();
      return { text, malus: /^[-–−]/.test(text) };
    });
    const ordered = [...tags.filter(tag => !tag.malus), ...tags.filter(tag => tag.malus)];
    return `<div class="race-ability-tags">${ordered.map(tag =>
      `<span class="race-ability-tag race-ability-tag--${tag.malus ? 'malus' : 'bonus'}">${escapeHtml(tag.text)}</span>`
    ).join('')}</div>`;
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
      ${abilityModifierTags(rule.ability_modifiers)}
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
      throw new Error('The races data must include at least one page.');
    }
    if (data.pages.some(page =>
      !page || typeof page.page_name !== 'string' || !page.page_name.trim()
    )) {
      throw new Error('Each race page must include a page_name.');
    }

    const entries = [];
    function appendPage(page, depth, nameField){
      // A race's RP cost is shown right-aligned on its line in the sidebar
      // and on the navigation page.
      // race_points may be a number or text (e.g. "11+" for an estimate).
      const points = page.race_points;
      const note = Number.isFinite(points) || (typeof points === 'string' && points.trim())
        ? String(points).trim()
        : undefined;
      entries.push({ label: page[nameField], depth, data: page, note });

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

  // "races_list": true (Complete Races List): every category entry (a pinned
  // entry with sub-pages) as a section listing its races in a grid of links,
  // each with its RP.
  function racesListHtml(pageId, entries){
    const shell = window.ContentShell;
    return entries.map((entry, index) => {
      if (entry.depth || !Array.isArray(entry.data.sub_pages) || !entry.data.sub_pages.length) return '';
      const races = shell.getChildEntries(entries, index);
      // The category's "race_points_range" (e.g. "11-20") follows its heading.
      const range = typeof entry.data.race_points_range === 'string' ? entry.data.race_points_range.trim() : '';
      return `<section class="content-page-rule race-list-group">
        <h2 class="content-page-rule-title">${escapeHtml(entry.label)}${range ? ` <span class="race-list-range">${escapeHtml(range)} RP</span>` : ''}</h2>
        <ul class="race-list">
          ${races.map(race => `<li><a class="race-list-link" href="#${pageId}" data-content-page="${pageId}" data-content-entry="${race.index}">
            <span class="race-list-name">${escapeHtml(race.label)}</span>${race.note ? `<span class="race-list-rp">${escapeHtml(race.note)}</span>` : ''}
          </a></li>`).join('')}
        </ul>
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
        ${pageData.races_list === true ? racesListHtml(page.id, entries) : ''}
        <div class="content-page-rules">
          ${subSections.map(rule => renderRule(rule, 0, pageData.anchor_prefix)).join('')}
        </div>
      </article>`;
  }

  // A table cell's ability modifier as a number: "+2" -> 2, "–2" -> -2,
  // "—" -> 0.
  function modifierValue(text){
    const match = String(text).trim().match(/^([+\-–−])(\d+)$/);
    if (!match) return 0;
    return match[1] === '+' ? Number(match[2]) : -Number(match[2]);
  }

  // Races Ability Scores: bonus cells are theme coloured, and a row with a
  // value in its second cell only (a +2 to any one ability score) gets that
  // cell merged across all ability columns. Each row keeps its values per
  // column so the ability buttons beside the title can sort every table by
  // one ability. A merged "+2 to any one" row counts as a bonus in every
  // column, but sorts below every listed bonus and just above the zeros.
  function abilityScoreTable(mount){
    const title = mount.querySelector('.content-page-title');
    if (!title || title.textContent.trim() !== 'Races Ability Scores') return;
    const tables = Array.from(mount.querySelectorAll('.content-page-description .desc-table'));
    if (!tables.length) return;

    const rowGroups = tables.map(table => {
      table.classList.add('race-ability-table');
      const rows = Array.from(table.tBodies).flatMap(tbody => Array.from(tbody.rows));
      rows.forEach((row, order) => {
        const cells = Array.from(row.cells).slice(1);
        // A bonus (+2, +4, ...) takes the theme colour.
        cells.forEach(cell => {
          if (/^\+\d+$/.test(cell.textContent.trim())) cell.classList.add('race-ability-bonus');
        });
        const merged = cells.length >= 2 && cells[0].textContent.trim()
          && !cells.slice(1).some(cell => cell.textContent.trim());
        row._abilityValues = cells.map(cell => merged ? 0.5 : modifierValue(cell.textContent));
        row._abilityOrder = order;
        if (merged) {
          cells.slice(1).forEach(cell => cell.remove());
          cells[0].colSpan = cells.length;
        }
      });
      return rows;
    });

    // Ability names from the first table's header (Strength ... Charisma).
    const headerRow = tables[0].tHead ? tables[0].tHead.rows[0] : tables[0].rows[0];
    const abilities = Array.from(headerRow.cells).slice(1).map(cell => cell.textContent.trim());
    if (!abilities.length) return;

    const header = document.createElement('div');
    header.className = 'race-ability-header';
    title.replaceWith(header);
    header.appendChild(title);
    const buttons = document.createElement('div');
    buttons.className = 'race-ability-sort';
    buttons.setAttribute('role', 'group');
    buttons.setAttribute('aria-label', 'Sort the tables by ability');
    // Short labels (STR, DEX, ...) with the full name as a tooltip, then Clear
    // (a rubbish bin icon, in the button's text colour).
    buttons.innerHTML = abilities.map((ability, column) =>
      `<button type="button" class="race-ability-sort-button" data-ability-column="${column}" aria-pressed="false" title="${escapeHtml(ability)}">${escapeHtml(ability.slice(0, 3).toUpperCase())}</button>`
    ).join('') + `<button type="button" class="race-ability-sort-button race-ability-sort-clear" data-ability-clear aria-label="Clear" title="Clear">
      <svg viewBox="0 0 24 24" width="1.15em" height="1.15em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>
      </svg></button>`;
    // A small "Sort ability scores by" heading centred above the buttons.
    const sortBlock = document.createElement('div');
    sortBlock.className = 'race-ability-sort-block';
    sortBlock.innerHTML = '<span class="race-ability-sort-label">Sort ability scores by</span>';
    sortBlock.appendChild(buttons);
    header.appendChild(sortBlock);

    // Abilities sort the tables in the order they were selected: every table
    // is ordered by the first one (biggest bonus to biggest malus), rows tied
    // on it by the second, and so on; rows tied on all of them keep their
    // alphabetical order. Selecting a chosen ability again drops it; Clear
    // drops them all and restores the alphabetical order.
    let selected = [];
    function applySort(){
      buttons.querySelectorAll('[data-ability-column]').forEach(button => {
        button.setAttribute('aria-pressed', String(selected.includes(Number(button.dataset.abilityColumn))));
      });
      tables.forEach((table, tableIndex) => {
        const rows = rowGroups[tableIndex].slice().sort((left, right) => {
          for (const column of selected) {
            const difference = right._abilityValues[column] - left._abilityValues[column];
            if (difference) return difference;
          }
          return left._abilityOrder - right._abilityOrder;
        });
        const tbody = table.tBodies[0];
        rows.forEach(row => tbody.appendChild(row));
        Array.from(table.querySelectorAll('th')).forEach((cell, index) => {
          cell.classList.toggle('race-ability-column--sorted', selected.includes(index - 1));
        });
      });
    }

    buttons.addEventListener('click', event => {
      const button = event.target.closest('.race-ability-sort-button');
      if (!button) return;
      if (button.hasAttribute('data-ability-clear')) {
        selected = [];
      } else {
        const column = Number(button.dataset.abilityColumn);
        selected = selected.includes(column)
          ? selected.filter(value => value !== column)
          : [...selected, column];
      }
      applySort();
    });
  }

  function decorate(mount){
    abilityScoreTable(mount);
  }

  window.CONTENT_PAGE_HANDLERS = window.CONTENT_PAGE_HANDLERS || {};
  window.CONTENT_PAGE_HANDLERS[PAGE_ID] = { getEntries, render, decorate };
})();
