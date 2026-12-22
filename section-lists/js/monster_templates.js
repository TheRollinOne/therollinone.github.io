(function(){
  const UNCHANGED = 'Unchanged';
  const TEMPLATES = MONSTER_TEMPLATES_DATA;

  const state = {
    query: '',
    searchScope: SEARCH_SCOPE_NAMES,
    crs: new Set(),
    acquisition: new Set(),
    baseTypes: new Set(),
    becomes: new Set(),
    family: '',
    sort: 'name',
    open: new Set()
  };

  setBrandSub('Monster Templates', TEMPLATES.length, 'Templates');

  // ---- Derived fields ----
  // CR filter values: the increases a template can give ("+0 or +1" counts as
  // both), or one of these. A petitioner's CR is 1, not +1, so it is "Varies".
  const CR_VARIES = 'varies';
  const CR_NONE = 'none';
  function crKeys(t){
    if(!t.cr) return [CR_NONE];
    if(!/[+\u2013-]/.test(t.cr) || !(t.cr_values || []).length) return [CR_VARIES];
    return t.cr_values.map(String);
  }
  const formatCr = n => (n < 0 ? '\u2013' : '+') + Math.abs(n);

  // Every text of a record, for "All Fields" searches. Fields are joined with
  // " | " so a phrase never matches across two of them.
  const NOT_SEARCHED = new Set(['base_types', 'becomes', 'family', 'applies_label']);
  function texts(value){
    if(typeof value === 'string') return [value.replace(/\*/g, '')];
    if(Array.isArray(value)) return value.flatMap(texts);
    if(value && typeof value === 'object'){
      return Object.entries(value).flatMap(([key, v]) => NOT_SEARCHED.has(key) ? [] : texts(v));
    }
    return [];
  }

  TEMPLATES.forEach((t, i) => {
    t._idx = i;
    t._nameBlob = t.name.toLowerCase();
    t._blob = texts(t).join(' | ').toLowerCase();
    t._crKeys = crKeys(t);
    t._becomes = t.becomes || [];
    const numbers = t._crKeys.filter(k => k !== CR_VARIES && k !== CR_NONE).map(Number);
    t._crSort = numbers.length ? Math.max(...numbers) : null;
  });

  // "Can Be Applied To" chips use the creature type colours of the Monsters
  // page. A card takes the colour of the type its template applies to (the
  // first one if there are two or three); templates for any living creature
  // share one colour, and those for nearly any creature are gray.
  const typeColorOf = buildTypeColorMap(CREATURE_TYPE_NAMES, CREATURE_TYPE_NAMES);
  const LIVING_COLOR = TYPE_COLORS[15];
  TEMPLATES.forEach(t => {
    const types = (t.base_types || []).slice().sort();
    const living = !types.includes('Construct') && !types.includes('Undead');
    t._cardColor = !types.length ? TYPE_GRAY
      : types.length <= 3 ? typeColorOf[types[0]]
      : living ? LIVING_COLOR : TYPE_GRAY;
  });

  initPageChrome();

  // ---- CR ----
  // Templates without a fixed CR change ("Varies", "Not Listed") have no chip:
  // they are always kept, after the matching ones (see filtered()).
  const crNumbers = Array.from(new Set(TEMPLATES.flatMap(t => t._crKeys)))
    .filter(k => k !== CR_VARIES && k !== CR_NONE).sort((a, b) => a - b);
  const resetCrs = buildPlainChips(crNumbers.map(k => ({ value: k, label: formatCr(+k) })),
    state.crs, 'crChips', { dataAttr: 'cr', clearId: 'clearCR', render });

  // ---- Acquired or Inherited ----
  const resetAcquisition = buildPlainChips([
    { value: 'acquired', label: 'Acquired' },
    { value: 'inherited', label: 'Inherited' }
  ], state.acquisition, 'acquisitionChips', { dataAttr: 'acquisition', clearId: 'clearAcquisition', render });

  // ---- Can Be Applied To ----
  const resetBaseTypes = buildColorChips(typeColorOf, state.baseTypes, 'baseTypeChips', {
    dataAttr: 'baseType', clearId: 'clearBaseType', render
  });

  // ---- Creature Becomes ----
  const resetBecomes = buildPlainChips(
    [...CREATURE_TYPE_NAMES.filter(type => TEMPLATES.some(t => t._becomes.includes(type))), UNCHANGED],
    state.becomes, 'becomesChips', { dataAttr: 'becomes', clearId: 'clearBecomes', render });

  // ---- Template Families (single select) ----
  function wireSelect(selectId, key, values, clearId){
    const el = document.getElementById(selectId);
    el.insertAdjacentHTML('beforeend', values.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join(''));
    sortSelectOptions(el);
    el.addEventListener('change', () => { state[key] = el.value; render(); });
    function reset(){ state[key] = ''; el.value = ''; }
    document.getElementById(clearId).addEventListener('click', () => { reset(); render(); });
    return reset;
  }
  const resetFamily = wireSelect('familySelect', 'family',
    Array.from(new Set(TEMPLATES.map(t => t.family).filter(Boolean))), 'clearFamily');

  const search = initSearch({ state, render, example: 'undead +channel resistance -vampire' });

  document.getElementById('clearAll').addEventListener('click', (e) => {
    e.stopPropagation();
    search.reset();
    [resetCrs, resetAcquisition, resetBaseTypes, resetBecomes, resetFamily].forEach(reset => reset());
    render();
  });

  const syncSortButtons = wireSortBar(state, render);
  wireCopyableList('templateList', 'template-name');

  // ---- Card ----
  // Short CR for the card head: "+0/+1", "+1/+2/+3".
  function headCr(t){
    const n = t._crKeys;
    if(n[0] === CR_NONE) return '—';
    if(n[0] === CR_VARIES) return /\d/.test(t.cr) ? t.cr : 'Varies';
    return n.map(Number).sort((a, b) => a - b).map(formatCr).join('/');
  }

  const abilityName = a => a.kind ? `${a.type} (${a.kind})` : a.type;

  function block(cls, html, copyText){
    return `<div class="entry-desc ${cls} copyable" data-copy="${escapeHtml(copyText)}">${html}</div>`;
  }
  // ---- Rules text ----
  // Like htmlFormatDescription, but spells are listed on indented lines, one per
  // number of uses, spell level, Hit Dice, ... In the data such a line is
  // "**3/day**—dream, nightmare". In a spell section (by its label), a
  // two-column table ("1–2 | darkness 3/day") and "Replace x with y." lines are
  // shown the same way.
  const SPELL_LABEL_RX = /spell-like|psychic magic/i;
  const SPELL_LINE_RX = /^\*\*((?:At will|Constant|[^*]*\d)[^*]*)\*\*—(.+)$/i;

  // Splits a text into { text } and { spells: [[label, list], ...] } parts.
  function rulesParts(text, label){
    const inSpells = SPELL_LABEL_RX.test(label);
    const parts = [];
    let column = '';   // first column of the spell table being read
    const addText = line => {
      const last = parts[parts.length - 1];
      if(last && last.lines) last.lines.push(line);
      else parts.push({ lines: [line] });
    };
    const addSpells = row => {
      let last = parts[parts.length - 1];
      // Blank lines between two spell lines don't separate them.
      if(last && last.lines && !last.lines.some(l => l.trim())){ parts.pop(); last = parts[parts.length - 1]; }
      if(last && last.spells) last.spells.push(row);
      else parts.push({ spells: [row] });
    };
    text.split('\n').forEach(line => {
      const head = line.match(/^>>([^/]+)\/ *(Spells?|Spell-Like Abilities|Abilities) *$/);
      if(head && (inSpells || head[2] !== 'Abilities')){ column = head[1].trim().replace('Hit Dice', 'HD'); return; }
      if(column && line.includes('|')){
        const [first, list] = line.split('|').map(cell => cell.trim());
        const row = first.replace(/(\d)-(\d)/, '$1–$2');
        addSpells([column === 'Size' ? row : `${column} ${row}`, list]);
        return;
      }
      column = '';
      const spell = line.match(SPELL_LINE_RX);
      if(spell) addSpells([spell[1], spell[2].trim()]);
      else if(inSpells && /^Replace /.test(line)) addSpells(['', line]);
      else addText(line);
    });
    return parts.map(p => p.spells ? p : { text: p.lines.join('\n').trim().replace(/\n{2,}(?=>>)/g, '\n') })
      .filter(p => p.spells || p.text);
  }

  function rulesBlock(label, text, cls){
    const parts = rulesParts(text, label);
    const html = parts.map((p, i) => p.spells
      ? `<div class="template-spells">${p.spells.map(([uses, list]) =>
          `<div>${uses ? `<b>${escapeHtml(uses)}:</b> ` : ''}${htmlFormatInline(list)}</div>`).join('')}</div>`
      : i ? `<div>${htmlFormatDescription(p.text)}</div>` : htmlFormatDescription(p.text)).join('');
    const copy = parts.map(p => p.spells
      ? p.spells.map(([uses, list]) => (uses ? `**${uses}:** ` : '') + list).join('\n')
      : clipboardFormatText(p.text)).join('\n\n');
    const name = label ? `<b class="format-label">${escapeHtml(label)}:</b> ` : '';
    return block(`template-text ${cls}`, name + html, (label ? `**${label}:** ` : '') + copy);
  }
  const textBlock = text => rulesBlock('', text, '');
  const labelBlock = (label, text = '', cls = '') => rulesBlock(label, text, cls);
  const abilitiesHTML = list => (list || []).map(a => labelBlock(abilityName(a), a.details, 'template-ability')).join('');
  const changesHTML = list => (list || []).map(c => labelBlock(c.stat, c.details) + abilitiesHTML(c.abilities)).join('');

  function sectionHTML(title, inner){
    return inner ? `
      <div class="entry-section">
        ${title ? `<div class="entry-section-title">${escapeHtml(title)}</div>` : ''}
        ${inner}
      </div>` : '';
  }

  function extraSectionHTML(s, depth = 0){
    const inner = (s.details ? textBlock(s.details) : '') + changesHTML(s.changes) + abilitiesHTML(s.special_abilities)
      + (s.sections || []).map(sub => extraSectionHTML(sub, depth + 1)).join('');
    if(!depth) return sectionHTML(s.name, inner);
    return `<div class="template-subsection"><div class="template-subtitle">${escapeHtml(s.name)}</div>${inner}</div>`;
  }

  function bodyHTML(t){
    // "CR: +2 — Applies To: Any humanoid", then the template it is a version of.
    const facts = [
      [['CR', t.cr || 'Not listed'], ['Applies To', t.applies_to || t.applies_label]],
      [['Version Of', t.parent]]
    ].map(line => line.filter(([, value]) => value)).filter(line => line.length);
    const factsHtml = facts.map(line => block('template-text template-fact',
      line.map(([label, value]) => `<b class="format-label">${label}:</b> ${htmlFormatInline(formatCapitalize(value))}`).join(' — '),
      line.map(([label, value]) => `**${label}:** ${formatCapitalize(value)}`).join(' — '))).join('');
    const rulesHtml = [['Quick Rules', t.quick_rules], ['Rebuild Rules', t.rebuild_rules]]
      .map(([label, text]) => sectionHTML(label, text ? textBlock(text) : '')).join('');
    return sectionHTML('', factsHtml)
      + sectionHTML('', (t.description ? textBlock(t.description) : '') + (t.usage ? textBlock(t.usage) : ''))
      + rulesHtml
      + sectionHTML('Changes to the Base Creature', changesHTML(t.changes))
      + sectionHTML('Special Abilities', abilitiesHTML(t.special_abilities))
      + (t.sections || []).map(s => extraSectionHTML(s)).join('');
  }

  // Bodies are built when a card opens: the rules texts are long.
  function hydrate(idx, card){
    const body = card.querySelector('.entry-body');
    if(body.dataset.ready) return;
    body.innerHTML = bodyHTML(TEMPLATES[idx]);
    body.dataset.ready = '1';
  }

  function cardHTML(t){
    const tag = [t.category, ...(t.acquisition || []).map(formatCapitalize)].join(' · ');
    const stats = quickStatsHTML([
      ['CR', headCr(t), ' template-cr'],
      ['Applies To', t.applies_label, ' template-applies'],
      ['Becomes', t._becomes[0] === UNCHANGED ? '—' : t._becomes[0], ' template-becomes']
    ]);
    return `
    <div class="entry-card entry-card--stats template-card${state.open.has(t._idx) ? ' open' : ''}" style="--cardc:${t._cardColor}" data-idx="${t._idx}">
      <div class="entry-head" data-toggle="${t._idx}">
        <div class="entry-title-block">
          <span class="entry-name template-name copyable" data-copy="${escapeHtml(t.name)}">${escapeHtml(t.name)}</span>
          <span class="entry-tag">${escapeHtml(tag)}</span>
        </div>
        <div class="entry-right">
          ${stats}
          <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
        </div>
      </div>
      <div class="entry-body"></div>
    </div>`;
  }

  // ---- Filter + sort ----
  const queryMatch = createQueryMatcher();
  const anyIn = (values, set) => !set.size || (values || []).some(v => set.has(v));

  // With a CR chip on, the list is: matching templates, "Varies", "Not Listed".
  const crGroup = t => t._crKeys[0] === CR_NONE ? 2 : t._crKeys[0] === CR_VARIES ? 1 : 0;

  function filtered(){
    let list = TEMPLATES;
    if(state.query) list = list.filter(t => queryMatch(state.searchScope === SEARCH_SCOPE_ALL ? t._blob : t._nameBlob, state.query));
    list = list.filter(t =>
      (crGroup(t) > 0 || anyIn(t._crKeys, state.crs)) &&
      anyIn(t.acquisition, state.acquisition) &&
      anyIn(t._becomes, state.becomes) &&
      anyIn(t.base_types, state.baseTypes) &&
      (!state.family || t.family === state.family));

    const byName = (a, b) => naturalCompare(a.name, b.name);
    // Templates without a fixed CR change are last in both directions.
    const byCr = dir => (a, b) => (a._crSort === null) - (b._crSort === null) || dir * (a._crSort - b._crSort) || byName(a, b);
    const byBecomes = dir => (a, b) =>
      (a._becomes[0] === UNCHANGED) - (b._becomes[0] === UNCHANGED) ||
      dir * String(a._becomes[0]).localeCompare(String(b._becomes[0])) || byName(a, b);
    const sorts = {
      name: byName,
      name_desc: (a, b) => byName(b, a),
      cr: byCr(1),
      cr_desc: byCr(-1),
      becomes: byBecomes(1),
      becomes_desc: byBecomes(-1)
    };
    const sort = sorts[state.sort];
    return list.sort(state.crs.size ? (a, b) => crGroup(a) - crGroup(b) || sort(a, b) : sort);
  }

  function render(){
    syncSortButtons();
    const results = filtered();
    setListTitle(results.length, 'Template');
    renderList({
      state, results, listId: 'templateList', cardHTML,
      cardClass: 'template-card', nameClass: 'template-name',
      emptyNoun: 'templates', labelPlural: 'Templates', rerender: render, onOpen: hydrate
    });
  }

  render();
})();
