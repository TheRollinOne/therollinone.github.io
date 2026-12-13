// Classes content page: template.js + a decorate() step for this page's tables.
(function(){
  const PAGE_ID = 'classes';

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

  // Hit Dice / Alignment / Starting Gold lines -> one line of facts with "·"
  // separators (like the Rules class facts).
  const FACT_LABELS = new Set(['Hit Dice:', 'Alignment:', 'Starting Gold:']);
  function joinClassFacts(mount){
    const first = Array.from(mount.querySelectorAll('.content-page-description b'))
      .find(bold => bold.textContent.trim() === 'Hit Dice:');
    if (!first) return;
    const facts = document.createElement('div');
    facts.className = 'class-facts';
    first.before(facts);
    let node = first;
    while (node && node.nodeName === 'B' && FACT_LABELS.has(node.textContent.trim())) {
      const fact = document.createElement('span');
      fact.className = 'class-fact';
      while (node && node.nodeName !== 'BR') {
        const next = node.nextSibling;
        fact.appendChild(node);
        node = next;
      }
      facts.appendChild(fact);
      if (node) { const next = node.nextSibling; node.remove(); node = next; } // the line's <br>
    }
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

  // ---- Level progression "Special" links ----
  // Every class's progression table links each Special ability to its section.
  // Special items described inside another ability's section, per class:
  // { Class: { "item name": "section name" } }.
  // Keys are item names as matched (lower case, no numbers or notes).
  const PROGRESSION_ALIASES = {
    Alchemist: { 'poison immunity': 'poison resistance' },
    Bloodrager: { 'bloodline spell': 'bloodline', 'bloodline feat': 'bloodline' },
    Cavalier: { 'order ability': 'order' },
    Inquisitor: { 'domain inquisition': 'domains' },
    Investigator: { 'poison immunity': 'poison resistance' },
    Monk: { 'ki strike': 'ki pool' },
    Omdura: { 'divine weapon': 'divine might' },
    Oracle: { 'mystery spell': 'mystery' },
    Samurai: { 'order ability': 'order' },
    Skald: { 'dr': 'damage reduction' },
    Sorcerer: { 'bloodline feat': 'bloodlines' },
    Summoner: { 'gate': 'summon monster' }
  };
  // Names compare without case, punctuation or an ability type: "Bomb (Su)" = "bomb".
  const normalizeName = text => text.replace(/\((?:Ex|Su|Sp)\)/gi, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  // Words that only qualify an ability in a Special column: counts, uses,
  // frequencies ("profane smite once per day", "rage 2/day", "bomb 3d6").
  const MODIFIER_WORDS = new Set(['once', 'twice', 'thrice', 'per', 'day', 'days', 'time', 'times',
    'use', 'uses', 'round', 'rounds', 'minute', 'minutes', 'hour', 'hours', 'level', 'levels',
    'ft', 'feet', 'x', 'and', 'or', 'at', 'will', 'bonus', 'increase', 'increases']);
  // Leading ordinals that only count repeats ("2nd favored enemy", "Second aspect").
  const ORDINAL_WORD = /^(\d+(st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)$/;
  // Candidate names for a Special item, longest first: parenthetical notes are
  // removed, then trailing numbers and modifier words are dropped one by one
  // ("poison resistance +4" -> "poison resistance", "bomb 1d6" -> "bomb").
  const abilityKeys = text => {
    const words = normalizeName(text.replace(/\([^)]*\)/g, ' ').replace(/[+\-–]\s*\d+/g, ' '))
      .split(' ').filter(Boolean);
    while (words.length > 1 && ORDINAL_WORD.test(words[0])) words.shift();
    const keys = [words.join(' ')];
    while (words.length > 1 && (/\d/.test(words[words.length - 1]) || MODIFIER_WORDS.has(words[words.length - 1]))) {
      words.pop();
      keys.push(words.join(' '));
    }
    return keys.filter(Boolean);
  };

  function linkProgressionSpecials(mount, aliases = {}){
    const headings = new Map(); // name -> { id, depth }
    mount.querySelectorAll('.content-page-rule-title').forEach(title => {
      const key = normalizeName(title.textContent);
      if (!key || headings.has(key)) return;
      if (!title.id) title.id = `class-ability-${key.replace(/ /g, '-')}`;
      let depth = 0;
      for (let node = title.parentElement; node && node !== mount; node = node.parentElement) {
        if (node.classList.contains('content-page-rule')) depth++;
      }
      headings.set(key, { id: title.id, depth });
    });
    // Abilities written as bold "Name (Su):" paragraphs (e.g. the Bard's
    // performances) are targets too; a section heading of the same name wins.
    mount.querySelectorAll('.content-page-rule-description b.format-label').forEach(label => {
      const key = normalizeName(label.textContent.replace(/:\s*$/, ''));
      if (!key || headings.has(key)) return;
      if (!label.id) label.id = `class-ability-label-${key.replace(/ /g, '-')}`;
      let depth = 1;
      for (let node = label.parentElement; node && node !== mount; node = node.parentElement) {
        if (node.classList.contains('content-page-rule')) depth++;
      }
      headings.set(key, { id: label.id, depth });
    });
    // The least-nested section named exactly that (singular or plural), else
    // starting with it.
    const findHeading = text => {
      for (const candidate of abilityKeys(text)) {
        const heading = findByKey(aliases[candidate] ? normalizeName(aliases[candidate]) : candidate);
        if (heading) return heading;
      }
      return null;
    };
    const findByKey = key => {
      const sameName = name => name === key || name === `${key}s` || `${name}s` === key;
      const candidates = Array.from(headings.entries())
        .filter(([name]) => sameName(name) || name.startsWith(`${key} `))
        .map(([name, value]) => Object.assign({ exact: sameName(name) }, value));
      if (!candidates.length) return null;
      const top = Math.min(...candidates.map(value => value.depth));
      const best = candidates.filter(value => value.depth === top);
      const exact = best.filter(value => value.exact);
      return exact.length === 1 ? exact[0] : (best.length === 1 ? best[0] : null);
    };
    mount.querySelectorAll('.class-table--level .desc-table').forEach(table => {
      const head = table.tHead && table.tHead.rows[0];
      if (!head) return;
      const column = Array.from(head.cells).findIndex(cell => cell.textContent.trim() === 'Special');
      if (column < 0) return;
      Array.from(table.tBodies).flatMap(tbody => Array.from(tbody.rows)).forEach(row => {
        const cell = row.cells[column];
        if (!cell || cell.querySelector('a')) return;
        // Items are comma-separated; "X or Y" choices link each option.
        const items = cell.textContent.split(',').map(item => item.trim().split(/\s+or\s+/));
        if (!items.some(options => options.some(option => findHeading(option)))) return;
        cell.innerHTML = items.map(options => options.map(option => {
          const heading = findHeading(option);
          const text = escapeHtml(option.trim());
          return heading ? `<a class="content-link" href="#${heading.id}">${text}</a>` : text;
        }).join(' or ')).join(', ');
      });
    });
  }

  function decorate(mount){
    joinClassFacts(mount);
    mount.querySelectorAll('.content-page-content b:not(.format-label)').forEach(bold => {
      if (bold.textContent.trim() !== 'Class Skills') return;
      bold.classList.add('content-list-heading');
      formatClassSkills(bold);
    });
    // Class lists (Base Classes, Hybrid Classes): the Contents index
    // shows each class name with its summary, like the Rules class lists.
    const title = mount.querySelector('.content-page-title');
    const index = mount.querySelector('.content-page-subpages');
    if (title && index && /^(Base Classes|Hybrid Classes)$/.test(title.textContent.trim())) {
      index.classList.add('class-list-index');
    }
    tablesTitled(mount, /Level Progression$/i).forEach(wrap => {
      wrap.classList.add('class-table--level');
      highlightValueChanges(wrap, 1, 4, { numericOnly: true });
    });
    const classTitle = mount.querySelector('.content-page-title');
    if (classTitle) linkProgressionSpecials(mount, PROGRESSION_ALIASES[classTitle.textContent.trim()]);
    tablesTitled(mount, /Slots Progression$/i).forEach(wrap => {
      wrap.classList.add('class-table--spell-slots');
      const title = wrap.previousElementSibling.textContent.trim();
      const head = wrap.querySelector('thead tr');
      if (/spell slots progression$/i.test(title) && head && [5, 7].includes(head.cells.length)) {
        wrap.classList.add('class-table--spell-slots-compact');
      }
      highlightValueChanges(wrap, 1, undefined, { numericOnly: true });
    });
    sectionsTitled(mount, /^Character Level Bonuses$/).forEach(section => {
      section.classList.add('class-rule--character-advancement-level');
    });
    // Shifter "Alternate Natural Attacks": "- Animal: attacks" lines become a grid of cards.
    sectionsTitled(mount, /^Alternate Natural Attacks$/).forEach(section => {
      const text = section.querySelector(':scope > .content-page-rule-description');
      if (!text) return;
      const lines = text.innerText.split('\n').map(line => line.trim()).filter(Boolean);
      const intro = lines.filter(line => !line.startsWith('- '));
      const cards = lines.filter(line => line.startsWith('- ')).map(line => {
        const body = line.slice(2);
        const colon = body.indexOf(':');
        return colon < 0 ? { name: body, attacks: '' }
          : { name: body.slice(0, colon).trim(), attacks: body.slice(colon + 1).trim() };
      });
      if (!cards.length) return;
      text.innerHTML = intro.map(line => `<p>${escapeHtml(line)}</p>`).join('') +
        `<div class="natural-attack-grid">${cards.map(card =>
          `<div class="natural-attack-card"><div class="natural-attack-name">${escapeHtml(card.name)}</div>` +
          `<div class="natural-attack-attacks">${escapeHtml(card.attacks)}</div></div>`).join('')}</div>`;
    });
    // "- Name" lines of the prestige class list become a multi-column list.
    sectionsTitled(mount, /^Prestige class list$/i).forEach(section => {
      const text = section.querySelector(':scope > .content-page-rule-description');
      if (!text) return;
      const names = text.innerText.split('\n').map(line => line.trim()).filter(Boolean);
      if (!names.length || names.some(name => !name.startsWith('- '))) return;
      text.innerHTML = `<ul class="prestige-class-list">${names.map(name =>
        `<li>${escapeHtml(name.slice(2).trim())}</li>`).join('')}</ul>`;
    });
  }

  window.CONTENT_PAGE_HANDLERS[PAGE_ID] = { getEntries, render, decorate };
})();
