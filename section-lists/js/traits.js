(function(){
  const state = {
    query: '',
    searchScope: SEARCH_SCOPE_NAMES,
    categories: new Set(),
    sort: 'name',
    open: new Set()
  };

  setBrandSub('Trait Archive', TRAITS_DATA.length, 'Traits');
  TRAITS_DATA.forEach((t, i) => {
    t._idx = i;
    t._category = t.category || 'Other';
    t._nameBlob = (t.name || '').toLowerCase();
    t._blob = [
      t.name, t._category, t.subcategory, t.requirements, t.description
    ].filter(Boolean).join(' ').toLowerCase();
  });

  // One colour per category, alphabetical; the card takes its category's
  // colour. Drawbacks don't take a palette slot: they are always gray, like
  // the Universal school on the Spells page.
  const DRAWBACKS = 'Drawbacks';
  const isDrawback = t => t._category === DRAWBACKS;
  const categoryColorOf = buildTypeColorMap(
    TRAITS_DATA.filter(t => !isDrawback(t)).map(t => t._category));
  categoryColorOf[DRAWBACKS] = TYPE_GRAY;
  TRAITS_DATA.forEach(t => { t._cardColor = categoryColorOf[t._category]; });

  initPageChrome();

  // Category chips, Drawbacks last and full width. Drawbacks and the other
  // categories exclude each other: choosing one side unselects the other.
  const categoryChips = document.getElementById('categoryChips');
  appendChips(categoryChips, Object.keys(categoryColorOf).map(category => ({
    value: category, label: category, color: categoryColorOf[category]
  })), 'category');
  categoryChips.querySelector(`[data-category="${DRAWBACKS}"]`).classList.add('chip--full');
  function syncCategoryChips(){
    categoryChips.querySelectorAll('.chip').forEach(chip =>
      chip.classList.toggle('active', state.categories.has(chip.dataset.category)));
  }
  categoryChips.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const category = chip.dataset.category;
      if (state.categories.has(category)) {
        state.categories.delete(category);
      } else {
        if (category === DRAWBACKS) state.categories.clear();
        else state.categories.delete(DRAWBACKS);
        state.categories.add(category);
      }
      syncCategoryChips();
      render();
    });
  });
  function resetCategories(){
    state.categories.clear();
    syncCategoryChips();
  }
  document.getElementById('clearCategories').addEventListener('click', () => { resetCategories(); render(); });

  const chipResets = [resetCategories];

  // "Names Only | All Fields" toggle under the search box (default: names).
  const search = initSearch({ state, render, example: 'bonus +initiative -damage' });

  document.getElementById('clearAll').addEventListener('click', (e) => {
    e.stopPropagation();
    search.reset();
    chipResets.forEach(reset => reset());
    render();
  });

  const syncSortButtons = wireSortBar(state, render);

  wireCopyableList('traitList', 'trait-name');

  const queryMatch = createQueryMatcher();
  function matchesQuery(trait, query) {
    const blob = state.searchScope === SEARCH_SCOPE_ALL ? trait._blob : trait._nameBlob;
    return queryMatch(blob, query);
  }

  // "Category · Subcategory" tag, the subcategory only when it says something.
  function tagText(t){
    const sub = t.subcategory && t.subcategory !== 'Any' ? t.subcategory : '';
    return sub ? `${t._category} · ${sub}` : t._category;
  }

  function cardHTML(t){
    const isOpen = state.open.has(t._idx);
    const cardStyle = t._cardColor ? ` style="--cardc:${t._cardColor}"` : '';

    const reqHtml = t.requirements ? `
      <div class="entry-section copyable" data-copy="${escapeHtml(t.requirements)}">
        <div class="entry-section-title">Requirements</div>
        <div class="entry-desc"><div>${htmlFormatText(t.requirements)}</div></div>
      </div>` : '';

    const descHtml = t.description ? `
      <div class="entry-section copyable" data-copy="${escapeHtml(clipboardFormatText(t.description))}">
        <div class="entry-section-title">Description</div>
        <div class="entry-desc"><div>${htmlFormatDescription(t.description)}</div></div>
      </div>` : '';

    return `
    <div class="entry-card trait-card${isOpen ? ' open' : ''}"${cardStyle} data-idx="${t._idx}">
      <div class="entry-head" data-toggle="${t._idx}">
        <div class="entry-title-block">
          <span class="entry-name trait-name copyable" data-copy="${escapeHtml(t.name)}">${escapeHtml(t.name)}</span>
          <span class="entry-tag">${escapeHtml(tagText(t))}</span>
        </div>
        <div class="entry-right">
          <span class="entry-badge entry-badge--responsive" title="${escapeHtml(t.requirements || '')}">${escapeHtml(t.requirements || '')}</span>
          <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
        </div>
      </div>
      <div class="entry-body">
        ${reqHtml}${descHtml}
      </div>
    </div>`;
  }

  function filtered(){
    let list = TRAITS_DATA;
    if (state.query) {
      list = list.filter(t => matchesQuery(t, state.query));
    }
    // Drawbacks are listed only when their chip is selected (and then alone);
    // with no chip selected every other trait is listed.
    if (state.categories.size) {
      list = list.filter(t => state.categories.has(t._category));
    } else {
      list = list.filter(t => !isDrawback(t));
    }
    const byName = (a, b) => naturalCompare(a.name, b.name);
    const sorted = list.slice();
    if (state.sort === 'name_desc') {
      sorted.sort((a, b) => byName(b, a));
    } else if (state.sort === 'category') {
      sorted.sort((a, b) => a._category.localeCompare(b._category) || byName(a, b));
    } else if (state.sort === 'category_desc') {
      sorted.sort((a, b) => b._category.localeCompare(a._category) || byName(a, b));
    } else {
      sorted.sort(byName);
    }
    return sorted;
  }

  function render(){
    syncSortButtons();
    const results = filtered();
    if (state.categories.has(DRAWBACKS)) {
      // "66 Drawbacks Selected" while the Drawbacks chip is on.
      const n = results.length;
      document.getElementById('listTitle').textContent = `${n} ${n !== 1 ? 'Drawbacks' : 'Drawback'} Listed`;
    } else {
      setListTitle(results.length, 'Trait');
    }
    renderList({
      state, results, listId: 'traitList', cardHTML,
      cardClass: 'trait-card', nameClass: 'trait-name',
      emptyNoun: 'traits', labelPlural: 'Traits', rerender: render
    });
  }

  render();
})();
