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

  conditions.forEach((condition, index) => {
    condition._idx = index;
  });
  const firstCondition = conditionGroups
    .map(group => conditions.find(condition =>
      String(condition.type || '').toLowerCase() === group.type
    ))
    .find(Boolean);
  state.selectedIndex = firstCondition ? firstCondition._idx : null;

  function render(){
    const title = document.getElementById('conditionsTitle');
    if (title) title.textContent = 'Conditions';
    const list = document.getElementById('conditionList');
    list.innerHTML = conditionGroups.map((group) => {
      const groupedConditions = conditions.filter((condition) =>
        String(condition.type || '').toLowerCase() === group.type
      );

      return `
        <section class="condition-group condition-group--${group.type}">
          <h2 class="condition-group-title">${group.label}</h2>
          <div class="condition-button-grid">
            ${groupedConditions.map((condition) => `
              <button
                type="button"
                class="condition-button${state.selectedIndex === condition._idx ? ' selected' : ''}"
                data-condition-index="${condition._idx}"
                aria-pressed="${state.selectedIndex === condition._idx}"
                ${state.selectedIndex === condition._idx ? 'disabled' : ''}
              >${escapeHtml(condition.name)}</button>
            `).join('') || '<p class="condition-group-empty">No conditions listed.</p>'}
          </div>
        </section>`;
    }).join('');

    list.querySelectorAll('[data-condition-index]').forEach((button) => {
      button.addEventListener('click', () => {
        const index = Number(button.dataset.conditionIndex);
        if (state.selectedIndex === index) return;
        state.selectedIndex = index;
        render();
        if (state.selectedIndex !== null) {
          document.getElementById('conditionDetails')?.scrollIntoView({
            block: 'nearest',
            behavior: 'smooth'
          });
        }
      });
    });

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
          <div class="entry-section-title">Description</div>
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
    const list = mount.querySelector('#conditionList');
    const details = mount.querySelector('#conditionDetails');
    if (!list || !details) return;
    render();
  };
})();
