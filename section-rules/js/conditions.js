(function(){
  const state = { selectedIndex: null };

  const conditions = CONDITIONS_DATA.slice().sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''))
  );
  const conditionGroups = [
    { type: 'negative', label: 'Negative' },
    { type: 'positive', label: 'Positive' },
    { type: 'death', label: 'Death' }
  ];

  // Start with the first available condition in the sidebar's category order.
  conditions.forEach((condition, index) => {
    condition._idx = index;
  });
  const firstCondition = conditionGroups
    .map(group => conditions.find(condition =>
      String(condition.type || '').toLowerCase() === group.type
    ))
    .find(Boolean);
  state.selectedIndex = firstCondition ? firstCondition._idx : null;

  function renderSidebarToc(){
    const toc = document.getElementById('conditionSidebarToc');
    if (!toc) return;

    // The row count makes grid auto-flow fill column one before column two.
    toc.innerHTML = conditionGroups.map((group) => {
      const groupedConditions = conditions.filter((condition) =>
        String(condition.type || '').toLowerCase() === group.type
      );

      return `
        <section class="condition-sidebar-group">
          <h2 class="categoryheading">${group.label}</h2>
          <ul style="--toc-rows: ${Math.max(1, Math.ceil(groupedConditions.length / 2))}">
            ${groupedConditions.map((condition) => `
              <li>
                <a
                  class="link${state.selectedIndex === condition._idx ? ' selected' : ''}"
                  href="#conditions"
                  data-sidebar-condition-index="${condition._idx}"
                  ${state.selectedIndex === condition._idx ? 'aria-current="location"' : ''}
                >${escapeHtml(condition.name)}</a>
              </li>
            `).join('')}
          </ul>
        </section>`;
    }).join('');

    toc.querySelectorAll('[data-sidebar-condition-index]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        const index = Number(link.dataset.sidebarConditionIndex);
        if (state.selectedIndex !== index) {
          state.selectedIndex = index;
          render();
        }
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      });
    });
  }

  function render(){
    const title = document.getElementById('conditionsTitle');
    if (title) title.textContent = 'Conditions';
    renderSidebarToc();
    renderDetails();
  }

  function renderDetails(){
    const details = document.getElementById('conditionDetails');
    if (!details) return;

    const condition = conditions.find(item => item._idx === state.selectedIndex);
    if (!condition) {
      details.innerHTML = '';
      return;
    }

    const description = condition.description
      ? `<section class="condition-details-section">
          <div class="condition-details-description">${htmlFormatDescription(condition.description)}</div>
        </section>`
      : '';
    const overview = Array.isArray(condition.overview) && condition.overview.length
      ? `<section class="condition-details-section condition-details-overview">
          <div class="entry-section-title">Overview</div>
          <ul class="condition-overview-list">
            ${condition.overview.map(item =>
              `<li>${htmlFormatInline(String(item))}</li>`
            ).join('')}
          </ul>
        </section>`
      : '';

    details.innerHTML = `
      <h2>${escapeHtml(condition.name)}</h2>
      ${description}
      ${overview}
    `;
  }

  window.RULES_PAGES = window.RULES_PAGES || {};
  window.RULES_PAGES.conditions = {
    title: 'Conditions',
    render
  };

  window.RULES_ROUTE_MOUNT = window.RULES_ROUTE_MOUNT || {};
  window.RULES_ROUTE_MOUNT.conditions = function(mount){
    const details = mount.querySelector('#conditionDetails');
    if (!details) return;
    render();
  };

  renderSidebarToc();
})();
