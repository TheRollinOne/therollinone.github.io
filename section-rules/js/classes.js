(function(){
  const classes = Array.isArray(CLASSES_DATA.classes) ? CLASSES_DATA.classes : [];
  const navigationItems = [
    { id: 'class-overview', label: CLASSES_DATA.name || 'Choosing a Class' },
    ...classes.map((entry, index) => ({
      id: `class-${index}`,
      label: entry.name || '',
      type: entry.type
    }))
  ];
  const state = { selectedId: 'class-overview' };
  window.CLASSES_NAVIGATION_ITEMS = navigationItems;

  function formatClassTable(table){
    if (table.type !== 'level') return table.table;

    return table.table.replace(/^(\s*>>)(.*)$/m, (header, prefix, columns) => {
      const labels = {
        'fort save': 'Fortitude',
        'fortitude save': 'Fortitude',
        'ref save': 'Reflex',
        'reflex save': 'Reflex',
        'will save': 'Will'
      };
      return prefix + columns.split('/').map(column => {
        const label = column.trim();
        return labels[label.toLowerCase()] || label;
      }).join(' / ');
    });
  }

  function renderTables(tables){
    if (!Array.isArray(tables) || !tables.length) return '';
    return `<div class="class-tables">
      ${tables.map(table => {
        const progressionClass = table.type === 'level'
          ? ' class-table--level'
          : table.type === 'spell_slots'
            ? ' class-table--spell-slots'
            : '';
        return `
        <section class="class-table-section${progressionClass}">
          ${table.name ? `<h4 class="entry-section-title">${escapeHtml(table.name)}</h4>` : ''}
          ${typeof table.table === 'string'
            ? `<div class="class-text">${htmlFormatDescription(formatClassTable(table))}</div>`
            : ''}
          ${Array.isArray(table.notes) && table.notes.length
            ? `<ul class="class-table-notes">${table.notes.map(note =>
                `<li><em>${htmlFormatInline(String(note))}</em></li>`
              ).join('')}</ul>`
            : ''}
        </section>
      `;
      }).join('')}
    </div>`;
  }

  function renderRules(rules, depth, spellSlotsPlacement){
    if (!Array.isArray(rules) || !rules.length) return '';
    const headingTag = depth === 0 ? 'h3' : depth === 1 ? 'h4' : 'h5';
    return rules.map(rule => {
      const nestedRules = Array.isArray(rule.sub_rules) ? rule.sub_rules : [];
      const nestedContent = depth === 0 &&
        (rule.name === 'Base Classes' || rule.name === 'Alternate Hybrid Classes')
        ? renderClassList(nestedRules)
        : renderRules(nestedRules, depth + 1, spellSlotsPlacement);
      let spellSlots = '';
      if (spellSlotsPlacement && !spellSlotsPlacement.rendered &&
        String(rule.name || '').toLowerCase() === spellSlotsPlacement.heading.toLowerCase()) {
        spellSlotsPlacement.rendered = true;
        spellSlots = renderTables(spellSlotsPlacement.tables);
      }
      return `<section class="class-rule${depth ? ' class-rule--nested' : ''}">
        ${rule.name ? `<${headingTag} class="class-rule-title">${escapeHtml(rule.name)}</${headingTag}>` : ''}
        ${typeof rule.description === 'string'
          ? `<div class="class-text">${htmlFormatDescription(rule.description)}</div>`
          : ''}
        ${renderTables(rule.tables)}
        ${spellSlots}
        ${nestedContent}
      </section>`;
    }).join('');
  }

  function renderClassList(classEntries){
    if (!classEntries.length) return '';

    return `<section class="class-detail-section">
      <ul class="class-list">
        ${classEntries.map(entry => {
          const index = classes.findIndex(classEntry => classEntry.name === entry.name);
          if (index < 0) throw new Error(`Could not find class details for ${entry.name}.`);
          return `<li>
            <a class="class-list-link" href="#classes" data-class-list-page="class-${index}">
              ${escapeHtml(entry.name || '')}
            </a>
            ${entry.short_description
              ? `<p class="class-list-description">${htmlFormatDescription(entry.short_description)}</p>`
              : ''}
          </li>`;
        }).join('')}
      </ul>
    </section>`;
  }

  function highlightChangedTableValues(details){
    details.querySelectorAll(
      '.class-table--spell-slots .desc-table, .class-table--level .desc-table'
    ).forEach(table => {
      const rows = Array.from(table.tBodies)
        .flatMap(tbody => Array.from(tbody.rows));
      if (!rows.length) return;

      const columnCount = Math.max(
        ...rows.map(row => row.cells.length),
        table.tHead ? table.tHead.rows[0].cells.length : 0
      );

      const isLevelTable = table.closest('.class-table--level');
      const firstContentColumn = isLevelTable ? 1 : 1;
      const lastContentColumn = isLevelTable ? 4 : columnCount - 1;

      for(let columnIndex = firstContentColumn; columnIndex <= lastContentColumn; columnIndex++){
        let previousValue = null;
        for(const row of rows){
          const cell = row.cells[columnIndex];
          if (!cell) continue;
          const value = cell.textContent.trim();
          if (!/[\d]/.test(value) || value === previousValue) continue;
          cell.classList.add('class-table-value-change');
          previousValue = value;
        }
      }
    });
  }

  function renderInlineField(entry, key, label){
    const value = entry[key];
    if (typeof value !== 'string' || !value.trim()) return '';

    return `<p class="skill-detail-line">
      <b class="skill-detail-label">${escapeHtml(label)}:</b>
      <span class="skill-detail-text">${htmlFormatDescription(value)}</span>
    </p>`;
  }

  function renderClassFacts(entry){
    const fields = [
      ['hit_die', 'Hit Dice'],
      ['alignment', 'Alignment'],
      ['starting_wealth', 'Starting Gold']
    ];
    const values = fields.filter(([key]) =>
      typeof entry[key] === 'string' && entry[key].trim()
    );
    if (!values.length) return '';

    return `<div class="class-facts skill-detail-line">
      ${values.map(([key, label]) => `
        <span class="class-fact">
          <b class="skill-detail-label">${escapeHtml(label)}:</b>
          <span class="skill-detail-text">${htmlFormatDescription(entry[key])}</span>
        </span>
      `).join('')}
    </div>`;
  }

  function renderOverview(){
    return `<article class="class-overview">
      <h2 class="class-overview-title">${escapeHtml(CLASSES_DATA.name || 'Choosing a Class')}</h2>
      ${typeof CLASSES_DATA.description === 'string'
        ? `<div class="class-text">${htmlFormatDescription(CLASSES_DATA.description)}</div>`
        : ''}
      ${renderRules(CLASSES_DATA.rules, 0)}
    </article>`;
  }

  function renderClass(entry){
    const classSkills = Array.isArray(entry.class_skills) ? entry.class_skills : [];
    const tables = Array.isArray(entry.tables) ? entry.tables : [];
    const spellSlotsTables = tables.filter(table => table.type === 'spell_slots');
    const spellSlotsPlacement = {
      heading: spellSlotsTables.some(table => /extract/i.test(table.name || ''))
        ? 'Extracts'
        : 'Spellcasting',
      tables: spellSlotsTables,
      rendered: false
    };
    const classFeatures = renderRules(entry.class_features, 0, spellSlotsPlacement);
    if (spellSlotsTables.length && !spellSlotsPlacement.rendered) {
      throw new Error(`Could not find ${spellSlotsPlacement.heading} feature for ${entry.name}.`);
    }

    return `<article class="class-entry">
      <h2 class="class-entry-title">${escapeHtml(entry.name || '')}</h2>
      ${typeof entry.description === 'string'
        ? `<div class="class-text">${htmlFormatDescription(entry.description)}</div>`
        : ''}
      ${renderInlineField(entry, 'role', 'Role')}
      ${renderClassFacts(entry)}
      ${renderInlineField(entry, 'archetypes', 'Archetypes')}
      ${classSkills.length
        ? `<section class="class-detail-section">
            <h3 class="entry-section-title class-skills-heading">
              <span>Class Skills</span>
              <span class="class-skill-ranks">— Skill Ranks per Level: <span class="class-skill-ranks-value">${escapeHtml(entry.skill_ranks_per_level || '')}</span></span>
            </h3>
            <ul class="class-skills">${classSkills.map(skill =>
              `<li>${escapeHtml(String(skill))}</li>`
            ).join('')}</ul>
          </section>`
        : ''}
      ${renderTables(tables.filter(table => table.type !== 'spell_slots'))}
      ${classFeatures}
    </article>`;
  }

  function render(){
    const details = document.getElementById('classDetails');
    if (!details) return;

    if (state.selectedId === 'class-overview') {
      details.innerHTML = renderOverview();
    } else {
      const index = Number(state.selectedId.slice('class-'.length));
      const entry = classes[index];
      if (!entry) throw new Error(`Could not find class page ${state.selectedId}.`);
      details.innerHTML = renderClass(entry);
    }

    highlightChangedTableValues(details);

    details.querySelectorAll('[data-class-list-page]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        selectClassPage(link.dataset.classListPage);
      });
    });
    renderSidebarToc();
  }

  function renderSidebarToc(){
    const toc = document.getElementById('classSidebarToc');
    if (!toc) return;

    const classesByType = new Map();
    classes.forEach((entry, index) => {
      const type = String(entry.type || '').trim();
      if (!type) throw new Error(`Class ${entry.name || index} is missing a type.`);
      if (!classesByType.has(type)) classesByType.set(type, []);
      classesByType.get(type).push({ entry, index });
    });

    toc.innerHTML = Array.from(classesByType.entries())
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([type, entries]) => `
        <section class="class-sidebar-group">
          <h2 class="categoryheading">${escapeHtml(`${type.charAt(0).toUpperCase()}${type.slice(1)} Classes`)}</h2>
          <ul style="--toc-rows: ${Math.max(1, Math.ceil(entries.length / 2))}">
            ${entries.map(({ entry, index }) => {
              const id = `class-${index}`;
              return `<li>
                <a class="link${state.selectedId === id ? ' selected' : ''}"
                  href="#classes" data-sidebar-class-page="${id}"
                  ${state.selectedId === id ? 'aria-current="location"' : ''}>
                  ${escapeHtml(entry.name || '')}
                </a>
              </li>`;
            }).join('')}
          </ul>
        </section>
      `).join('');

    const overviewLink = document.querySelector('.class-overview-link');
    if (overviewLink) {
      const isSelected = state.selectedId === 'class-overview';
      overviewLink.classList.toggle('current', isSelected);
      if (isSelected) {
        overviewLink.setAttribute('aria-current', 'page');
      } else {
        overviewLink.removeAttribute('aria-current');
      }
    }

    toc.querySelectorAll('[data-sidebar-class-page]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        selectClassPage(link.dataset.sidebarClassPage);
      });
    });
  }

  const overviewLink = document.querySelector('.class-overview-link');
  if (overviewLink) {
    overviewLink.addEventListener('click', (event) => {
      event.preventDefault();
      selectClassPage('class-overview');
    });
  }

  function selectClassPage(id){
    if (!navigationItems.some(item => item.id === id)) {
      throw new Error(`Unknown class page ${id}.`);
    }
    state.selectedId = id;
    history.replaceState(null, '', '#classes');
    render();
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  window.selectClassPage = selectClassPage;

  window.RULES_PAGES = window.RULES_PAGES || {};
  window.RULES_PAGES.classes = {
    title: 'Classes',
    render
  };

  window.RULES_ROUTE_MOUNT = window.RULES_ROUTE_MOUNT || {};
  window.RULES_ROUTE_MOUNT.classes = function(mount){
    if (!mount.querySelector('#classDetails')) return;
    state.selectedId = 'class-overview';
    render();
  };
})();
