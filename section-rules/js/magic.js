(function(){
  const rules = Array.isArray(MAGIC_DATA.rules) ? MAGIC_DATA.rules : [];
  const sections = Array.isArray(MAGIC_DATA.sections) ? MAGIC_DATA.sections : [];
  const state = { selectedId: 'magic-overview' };

  const navigationItems = [
    { id: 'magic-overview', label: 'How Magic Works' },
    ...[
      ...rules.map((rule, index) => ({
        id: `magic-rule-${index}`,
        label: rule.name
      })),
      ...sections.map((section, index) => ({
        id: `magic-section-${index}`,
        label: section.name
      }))
    ].sort((a, b) =>
      String(a.label || '').localeCompare(String(b.label || ''))
    )
  ];
  window.MAGIC_NAVIGATION_ITEMS = navigationItems;

  function renderTables(tables){
    if (!Array.isArray(tables) || !tables.length) return '';
    return `<div class="magic-tables">
      ${tables.map(table => `
        <section class="magic-table-section">
          ${table.name ? `<h4 class="entry-section-title">${escapeHtml(table.name)}</h4>` : ''}
          ${typeof table.table === 'string'
            ? `<div class="magic-text">${htmlFormatDescription(table.table)}</div>`
            : ''}
          ${Array.isArray(table.notes) && table.notes.length
            ? `<ul class="magic-table-notes">${table.notes.map(note =>
                `<li><em>${htmlFormatInline(String(note))}</em></li>`
              ).join('')}</ul>`
            : ''}
        </section>
      `).join('')}
    </div>`;
  }

  function renderRule(rule, depth, isPageRoot, firstNestedDepth){
    const headingTag = depth === 0 ? 'h3' : depth === 1 ? 'h4' : 'h5';
    const subRules = Array.isArray(rule.sub_rules) ? rule.sub_rules : [];
    const className = isPageRoot
      ? 'magic-rule magic-rule--root'
      : `magic-rule${depth > firstNestedDepth ? ' magic-rule--nested' : ''}`;

    return `<section class="${className}">
      ${rule.name ? `<${headingTag} class="magic-rule-title">${escapeHtml(rule.name)}</${headingTag}>` : ''}
      ${typeof rule.description === 'string'
        ? `<div class="magic-text">${htmlFormatDescription(rule.description)}</div>`
        : ''}
      ${renderTables(rule.tables)}
      ${subRules.map(subRule =>
        renderRule(subRule, depth + 1, false, firstNestedDepth)
      ).join('')}
    </section>`;
  }

  function renderOverview(){
    return `
      <article class="magic-overview" id="magic-overview">
        <h2 class="magic-overview-title">${escapeHtml(MAGIC_DATA.name || 'How Magic Works')}</h2>
        ${typeof MAGIC_DATA.description === 'string'
          ? `<div class="magic-text">${htmlFormatDescription(MAGIC_DATA.description)}</div>`
          : ''}
      </article>`;
  }

  function renderRulePage(index){
    const rule = rules[index];
    if (!rule) throw new Error(`Could not find magic rule ${index}.`);
    return renderRule(rule, 0, true, 1);
  }

  function renderSectionPage(index){
    const section = sections[index];
    if (!section) throw new Error(`Could not find magic section ${index}.`);
    return `
      <section class="magic-section" id="magic-section-${index}">
        <h2 class="magic-section-title">${escapeHtml(section.name || '')}</h2>
        ${typeof section.description === 'string'
          ? `<div class="magic-text">${htmlFormatDescription(section.description)}</div>`
          : ''}
        ${(Array.isArray(section.rules) ? section.rules : [])
          .map(rule => renderRule(rule, 0, false, 0))
          .join('')}
      </section>`;
  }

  function render(){
    const details = document.getElementById('magicDetails');
    if (!details) return;

    if (state.selectedId === 'magic-overview') {
      details.innerHTML = renderOverview();
    } else if (state.selectedId.startsWith('magic-rule-')) {
      details.innerHTML = renderRulePage(
        Number(state.selectedId.slice('magic-rule-'.length))
      );
    } else if (state.selectedId.startsWith('magic-section-')) {
      details.innerHTML = renderSectionPage(
        Number(state.selectedId.slice('magic-section-'.length))
      );
    } else {
      throw new Error(`Unknown magic page ${state.selectedId}.`);
    }
  }

  function selectMagicPage(id){
    if (!navigationItems.some(item => item.id === id)) {
      throw new Error(`Unknown magic page ${id}.`);
    }
    state.selectedId = id;
    render();
    const toc = document.getElementById('magicSidebarToc');
    if (toc) {
      toc.querySelectorAll('[data-magic-section]').forEach(item => {
        item.classList.toggle('selected', item.dataset.magicSection === id);
      });
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  window.selectMagicPage = selectMagicPage;

  function renderSidebarToc(){
    const toc = document.getElementById('magicSidebarToc');
    if (!toc) return;

    toc.innerHTML = `
      <ul>
        ${navigationItems.map(item => `
          <li>
            <a class="link${state.selectedId === item.id ? ' selected' : ''}"
              href="#magic" data-magic-section="${item.id}"
              ${state.selectedId === item.id ? 'aria-current="location"' : ''}>
              ${escapeHtml(item.label || '')}
            </a>
          </li>
        `).join('')}
      </ul>`;

    toc.querySelectorAll('[data-magic-section]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        selectMagicPage(link.dataset.magicSection);
      });
    });
  }

  window.RULES_ROUTE_MOUNT = window.RULES_ROUTE_MOUNT || {};
  window.RULES_ROUTE_MOUNT.magic = function(mount){
    if (!mount.querySelector('#magicDetails')) return;
    state.selectedId = 'magic-overview';
    render();
    renderSidebarToc();
  };
})();
