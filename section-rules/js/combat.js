(function(){
  const rules = Array.isArray(COMBAT_DATA.rules) ? COMBAT_DATA.rules : [];
  const sections = Array.isArray(COMBAT_DATA.sections) ? COMBAT_DATA.sections : [];
  const actions = Array.isArray(COMBAT_DATA.actions) ? COMBAT_DATA.actions : [];
  const maneuvers = Array.isArray(COMBAT_DATA.combat_maneuvers)
    ? COMBAT_DATA.combat_maneuvers
    : [];
  const tables = Array.isArray(COMBAT_DATA.tables) ? COMBAT_DATA.tables : [];
  const state = { selectedId: 'combat-overview' };
  function normalizeEntryName(name){
    return String(name || '')
      .replace(/\s*\[\d+\]\s*$/, '')
      .replace(/\s*\/\s*/g, ' / ')
      .trim()
      .toLowerCase();
  }

  const maneuverIndexes = new Map(maneuvers.map((maneuver, index) => [
    normalizeEntryName(maneuver.name),
    index
  ]));
  const actionIndexes = new Map(actions.map((action, index) => [
    normalizeEntryName(action.name),
    index
  ]));

  const navigationItems = [
    { id: 'combat-overview', label: 'How Combat Works' },
    ...sections.map((section, index) => ({
      id: `combat-section-${index}`,
      label: section.name
    })),
    { id: 'combat-actions', label: 'Combat Actions' },
    { id: 'combat-maneuvers', label: 'Combat Maneuvers' }
  ];
  navigationItems.splice(
    1,
    navigationItems.length - 1,
    ...navigationItems.slice(1).sort((a, b) =>
      String(a.label || '').localeCompare(String(b.label || ''))
    )
  );
  window.COMBAT_NAVIGATION_ITEMS = navigationItems;

  function renderTables(items){
    if (!Array.isArray(items) || !items.length) return '';
    return `<div class="combat-tables">
      ${items.map(table => `
        <section class="combat-table-section">
          ${table.name ? `<h3 class="entry-section-title">${escapeHtml(table.name)}</h3>` : ''}
          ${typeof table.table === 'string'
            ? `<div class="combat-text">${table.name === 'Combat Maneuvers'
              ? renderLinkedEntryTable(table.table, maneuverIndexes, 'maneuver')
              : table.name === 'Combat Actions'
                ? renderLinkedEntryTable(table.table, actionIndexes, 'action')
              : htmlFormatDescription(table.table)}</div>`
            : ''}
          ${Array.isArray(table.notes) && table.notes.length
            ? `<ul class="combat-table-notes">${table.notes.map(note =>
                `<li><em>${htmlFormatInline(String(note))}</em></li>`
              ).join('')}</ul>`
            : ''}
        </section>
      `).join('')}
    </div>`;
  }

  function renderLinkedEntryTable(tableText, entryIndexes, entryType){
    const lines = String(tableText).split(/\r?\n/);
    const heading = (lines.shift() || '').match(/^\s*>>\s*(.*)$/);
    if (!heading) return htmlFormatDescription(tableText);

    const headers = heading[1].split('/').map(cell => cell.trim());
    const rows = lines
      .filter(line => line.includes('|'))
      .map(line => line.split('|').map(cell => cell.trim()));
    const columnCount = Math.max(headers.length, ...rows.map(row => row.length));
    const pad = row => Array.from({ length: columnCount }, (_, index) => row[index] || '');
    const renderCell = (value, tag) => `<${tag}>${htmlFormatInline(value)}</${tag}>`;
    const headerHtml = pad(headers).map(cell => renderCell(cell, 'th')).join('');
    const bodyHtml = rows.map(row => `<tr>${pad(row).map((cell, index) => {
      const entryIndex = index === 0
        ? entryIndexes.get(normalizeEntryName(cell))
        : undefined;
      if (entryType === 'action' && index === 0 &&
          normalizeEntryName(cell) === 'combat maneuver') {
        return `<td><a class="combat-action-link" href="#combat-maneuvers"
          data-combat-page="combat-maneuvers">${htmlFormatInline(cell)}</a></td>`;
      }
      return entryIndex === undefined
        ? renderCell(cell, 'td')
        : `<td><a class="combat-${entryType}-link" href="#combat-${entryType === 'action' ? 'actions' : 'maneuvers'}"
            data-combat-${entryType}-index="${entryIndex}">${htmlFormatInline(
              entryType === 'action' ? actions[entryIndex].name : maneuvers[entryIndex].name
            )}</a>${htmlFormatInline((cell.match(/\s*(\[\d+\])\s*$/) || [])[1] || '')}</td>`;
    }).join('')}</tr>`).join('');

    return `<div class="desc-table-wrap"><table class="desc-table">
      <thead><tr>${headerHtml}</tr></thead>
      <tbody>${bodyHtml}</tbody>
    </table></div>`;
  }

  function renderRule(rule, depth, id){
    const headingTag = depth === 0 ? 'h3' : depth === 1 ? 'h4' : 'h5';
    const subRules = Array.isArray(rule.sub_rules) ? rule.sub_rules : [];
    return `<section class="combat-rule${depth ? ' combat-rule--nested' : ''}"${id ? ` id="${id}"` : ''}>
      ${rule.name ? `<${headingTag} class="combat-rule-title">${escapeHtml(rule.name)}</${headingTag}>` : ''}
      ${typeof rule.description === 'string'
        ? `<div class="combat-text">${htmlFormatDescription(rule.description)}</div>`
        : ''}
      ${renderTables(rule.tables)}
      ${subRules.map(subRule => renderRule(subRule, depth + 1)).join('')}
    </section>`;
  }

  function renderEntryFields(entry, fields){
    return fields.map(([key, label]) => {
      const value = entry[key];
      if (typeof value !== 'string' || !value.trim()) return '';
      if (key === 'cost' || key === 'skill') {
        return `<p class="combat-entry-meta">
          <b>${escapeHtml(label)}:</b> ${htmlFormatInline(value)}
        </p>`;
      }
      return `<section class="combat-entry-field">
        ${key === 'description' ? '' : `<h4 class="entry-section-title">${escapeHtml(label)}</h4>`}
        <div class="combat-text">${htmlFormatDescription(value)}</div>
      </section>`;
    }).join('');
  }

  function renderAction(entry, index){
    const subRules = Array.isArray(entry.sub_rules) ? entry.sub_rules : [];
    return `<article class="combat-entry" id="combat-action-${index}">
      <h3 class="combat-entry-title">${escapeHtml(entry.name || '')}</h3>
      ${entry.short_description
        ? `<p class="combat-entry-summary">${htmlFormatInline(entry.short_description)}</p>`
        : ''}
      ${renderEntryFields(entry, [
        ['cost', 'Cost'],
        ['trigger', 'Trigger'],
        ['requirements', 'Requirements'],
        ['description', 'Description'],
        ['success', 'Success'],
        ['failure', 'Failure'],
        ['special', 'Special']
      ])}
      ${subRules.map(rule => renderRule(rule, 0)).join('')}
    </article>`;
  }

  function renderManeuver(entry, index){
    const subRules = Array.isArray(entry.sub_rules) ? entry.sub_rules : [];
    return `<article class="combat-entry" id="combat-maneuver-${index}">
      <h3 class="combat-entry-title">${escapeHtml(entry.name || '')}</h3>
      ${entry.short_description
        ? `<p class="combat-entry-summary">${htmlFormatInline(entry.short_description)}</p>`
        : ''}
      ${renderEntryFields(entry, [
        ['skill', 'Skill'],
        ['description', 'Description'],
        ['success', 'Success'],
        ['failure', 'Failure'],
        ['special', 'Special']
      ])}
      ${subRules.map(rule => renderRule(rule, 0)).join('')}
    </article>`;
  }

  function renderOverview(){
    return `
      <article class="combat-overview" id="combat-overview">
        <h2 class="combat-overview-title">${escapeHtml(COMBAT_DATA.name || 'How Combat Works')}</h2>
        ${typeof COMBAT_DATA.description === 'string'
          ? `<div class="combat-text combat-introduction">${htmlFormatDescription(COMBAT_DATA.description)}</div>`
          : ''}
        ${rules.map((rule, index) => renderRule(rule, 0, `combat-rule-${index}`)).join('')}
      </article>
    `;
  }

  function renderSection(index){
    const section = sections[index];
    if (!section) throw new Error(`Could not find combat section ${index}.`);
    return `
      <section class="combat-section" id="combat-section-${index}">
        <h2 class="combat-section-title">${escapeHtml(section.name || '')}</h2>
        ${typeof section.description === 'string'
          ? `<div class="combat-text">${htmlFormatDescription(section.description)}</div>`
          : ''}
        ${(Array.isArray(section.rules) ? section.rules : [])
          .map(rule => renderRule(rule, 0))
          .join('')}
      </section>`;
  }

  function renderActions(){
    return `
      <section class="combat-section" id="combat-actions">
        <h2 class="combat-section-title">Combat Actions</h2>
        ${renderTables(tables.filter(table => table.name === 'Combat Actions'))}
        ${actions.map(renderAction).join('')}
      </section>`;
  }

  function renderManeuvers(){
    return `
      <section class="combat-section" id="combat-maneuvers">
        <h2 class="combat-section-title">Combat Maneuvers</h2>
        ${renderTables(tables.filter(table => table.name === 'Combat Maneuvers'))}
        ${maneuvers.map(renderManeuver).join('')}
      </section>`;
  }

  function render(){
    const details = document.getElementById('combatDetails');
    if (!details) return;

    if (state.selectedId === 'combat-overview') {
      details.innerHTML = renderOverview();
    } else if (state.selectedId.startsWith('combat-section-')) {
      const sectionIndex = Number(state.selectedId.slice('combat-section-'.length));
      details.innerHTML = renderSection(sectionIndex);
    } else if (state.selectedId === 'combat-actions') {
      details.innerHTML = renderActions();
    } else if (state.selectedId === 'combat-maneuvers') {
      details.innerHTML = renderManeuvers();
    } else {
      throw new Error(`Unknown combat page ${state.selectedId}.`);
    }

    wireEntryLinks(details, 'action', 'combat-actions');
    wireEntryLinks(details, 'maneuver', 'combat-maneuvers');
    details.querySelectorAll('[data-combat-page]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        selectCombatPage(link.dataset.combatPage);
      });
    });
  }

  function wireEntryLinks(details, entryType, pageId){
    details.querySelectorAll(`[data-combat-${entryType}-index]`).forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        const index = Number(link.dataset[`combat${entryType[0].toUpperCase()}${entryType.slice(1)}Index`]);
        selectCombatPage(pageId);
        const target = document.getElementById(`combat-${entryType}-${index}`);
        if (!target) {
          throw new Error(`Could not find combat ${entryType} ${index}.`);
        }
        target.scrollIntoView({ top: 0, behavior: 'instant' });
      });
    });
  }

  function selectCombatPage(id){
    if (!navigationItems.some(item => item.id === id)) {
      throw new Error(`Unknown combat page ${id}.`);
    }
    state.selectedId = id;
    render();
    const toc = document.getElementById('combatSidebarToc');
    if (toc) {
      toc.querySelectorAll('[data-combat-section]').forEach(item => {
        item.classList.toggle('selected', item.dataset.combatSection === id);
      });
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  window.selectCombatPage = selectCombatPage;

  function renderSidebarToc(){
    const toc = document.getElementById('combatSidebarToc');
    if (!toc) return;

    toc.innerHTML = `
      <ul>
        ${navigationItems.map(item => `
          <li>
            <a class="link${state.selectedId === item.id ? ' selected' : ''}"
              href="#combat" data-combat-section="${item.id}"
              ${state.selectedId === item.id ? 'aria-current="location"' : ''}>
              ${escapeHtml(item.label || '')}
            </a>
          </li>
        `).join('')}
      </ul>`;

    toc.querySelectorAll('[data-combat-section]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        selectCombatPage(link.dataset.combatSection);
      });
    });
  }

  window.RULES_ROUTE_MOUNT = window.RULES_ROUTE_MOUNT || {};
  window.RULES_ROUTE_MOUNT.combat = function(mount){
    if (!mount.querySelector('#combatDetails')) return;
    state.selectedId = 'combat-overview';
    render();
    renderSidebarToc();
  };
})();
