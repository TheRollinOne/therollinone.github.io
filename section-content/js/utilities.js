// Utilities content page: interactive tools rather than rules text. Each entry
// of data/utilities.json is one tool, listed under "Utilities" in the sidebar
// and on the navigation page. Its "tool" names the function in TOOLS that
// builds it.
(function(){
  const PAGE_ID = 'utilities';

  // Tools keep their JSON order.
  function getEntries(data){
    if (!data || !Array.isArray(data.pages) || !data.pages.length) {
      throw new Error('The utilities data must include at least one page.');
    }
    return data.pages.map(page => {
      if (!page || typeof page.page_name !== 'string' || !page.page_name.trim()) {
        throw new Error('Each utilities page must include a page_name.');
      }
      return { label: page.page_name, depth: 0, data: page };
    });
  }

  // ---- Ability Scores Calculator ----------------------------------------------

  // One set of scores by ability per calculator table; kept while the user
  // browses other pages.
  const abilityScoreSets = [{}, {}];

  const abilityBonus = score => Math.floor((score - 10) / 2);
  const signed = value => value > 0 ? `+${value}` : String(value).replace('-', '−');
  const negative = value => String(value).replace('-', '−');

  // Cost of every score, split in two Score / Cost tables side by side.
  function costTablesHtml(allowed, costs){
    const half = Math.ceil(allowed.length / 2);
    return `
        <div class="desc-table-wrap ability-cost-tables">${[allowed.slice(0, half), allowed.slice(half)].map(scores => `
          <table class="desc-table ability-cost-table" aria-label="Cost of ability scores ${scores[0]} to ${scores[scores.length - 1]}">
            <thead><tr><th scope="col">Score</th><th scope="col">Cost</th></tr></thead>
            <tbody>${scores.map(score => `
              <tr><td>${score}</td><td>${negative(costs[score])}</td></tr>`).join('')}
            </tbody>
          </table>`).join('')}
        </div>`;
  }

  // "point_costs" gives the cost of every allowed score, so its lowest and
  // highest scores are the limits of the - / + buttons.
  function abilityScoreCalculator(body, data){
    const { abilities, point_costs: costs, starting_score: start } = data;
    const allowed = Object.keys(costs).map(Number).sort((a, b) => a - b);

    body.innerHTML = `
      <div class="ability-calculator-layout">
        ${abilityScoreSets.map((scores, index) => `
        <div class="desc-table-wrap">
          <table class="desc-table ability-calculator" aria-label="Ability scores, table ${index + 1}">
            <thead><tr><th scope="col">Cost</th><th scope="col">Ability</th><th scope="col">Score</th><th scope="col">Bonus</th></tr></thead>
            <tbody>${abilities.map(ability => `
              <tr data-ability="${escapeHtml(ability)}">
                <td data-cell="cost"></td>
                <th scope="row">${escapeHtml(ability)}</th>
                <td><span class="ability-calculator-stepper">
                  <button type="button" class="ability-calculator-button" data-step="-1" aria-label="Lower ${escapeHtml(ability)}">−</button>
                  <span class="ability-calculator-score" data-cell="score"></span>
                  <button type="button" class="ability-calculator-button" data-step="1" aria-label="Raise ${escapeHtml(ability)}">+</button>
                </span></td>
                <td data-cell="bonus"></td>
              </tr>`).join('')}
            </tbody>
            <tfoot><tr><td data-total="cost"></td><th scope="row" colspan="2">Total</th><td data-total="bonus"></td></tr></tfoot>
          </table>
        </div>`).join('')}
        ${costTablesHtml(allowed, costs)}
      </div>`;

    body.querySelectorAll('.ability-calculator').forEach((table, index) => {
      const scores = abilityScoreSets[index];
      abilities.forEach(ability => { scores[ability] ??= start; });
      wireAbilityTable(table, scores, costs, allowed[0], allowed[allowed.length - 1]);
    });
  }

  // Fills one calculator table from its scores and runs its - / + buttons.
  function wireAbilityTable(table, scores, costs, lowest, highest){
    function update(){
      let totalCost = 0;
      let totalBonus = 0;
      table.querySelectorAll('[data-ability]').forEach(row => {
        const score = scores[row.dataset.ability];
        const cost = costs[score];
        const bonus = abilityBonus(score);
        totalCost += cost;
        totalBonus += bonus;
        row.querySelector('[data-cell="cost"]').textContent = negative(cost);
        row.querySelector('[data-cell="score"]').textContent = score;
        row.querySelector('[data-cell="bonus"]').textContent = signed(bonus);
        // aria-disabled, not disabled: a button at its limit keeps the focus.
        row.querySelector('[data-step="-1"]').setAttribute('aria-disabled', score <= lowest);
        row.querySelector('[data-step="1"]').setAttribute('aria-disabled', score >= highest);
      });
      table.querySelector('[data-total="cost"]').textContent = negative(totalCost);
      table.querySelector('[data-total="bonus"]').textContent = signed(totalBonus);
    }

    table.addEventListener('click', event => {
      const button = event.target.closest('[data-step]');
      if (!button) return;
      const { ability } = button.closest('[data-ability]').dataset;
      const score = scores[ability] + Number(button.dataset.step);
      if (score < lowest || score > highest) return;
      scores[ability] = score;
      update();
    });
    update();
  }

  // ---- Class Features Combiner --------------------------------

  // Name of the selected class, if any, and its selected archetypes; kept while
  // the user browses other pages.
  let combinerClass = null;
  const combinerArchetypes = new Set();

  // Class names of a page of data/classes.json ("Base Classes"), so that new
  // classes show up here on their own.
  function classNames(pageName){
    const page = window.CONTENT_PAGE_DATA.classes.pages.find(item => item.page_name === pageName);
    if (!page) throw new Error(`The classes data has no "${pageName}" page.`);
    return page.sub_pages.map(item => item.sub_page_name).sort(naturalCompare);
  }

  // Archetype names of a class, from data/class_archetypes.json.
  function archetypeNames(className){
    const classPage = window.CONTENT_PAGE_DATA.class_archetypes.pages
      .flatMap(page => page.sub_pages || [])
      .find(item => item.sub_page_name === className);
    return (classPage?.sub_pages || []).map(item => item.sub_page_name).sort(naturalCompare);
  }

  // Features of a class that at least one of the given archetypes changes, in
  // the class's own order; null if the class has no combiner data yet.
  function modifiedFeatures(className, archetypes){
    const combinerData = window.CLASS_FEATURES_COMBINER[className];
    if (!combinerData) return null;
    const changed = new Set([...archetypes].flatMap(name => combinerData.archetypes[name] || []));
    return combinerData.features.filter((feature, index) => changed.has(index));
  }

  // Whether an archetype changes a feature that a selected archetype already
  // changes, so that the two can't be combined.
  function conflictsWithSelection(className, archetype){
    const changes = window.CLASS_FEATURES_COMBINER[className]?.archetypes || {};
    const own = changes[archetype] || [];
    return [...combinerArchetypes].some(name => name !== archetype && (changes[name] || []).some(index => own.includes(index)));
  }

  const combinerBlockHtml = content => `
        <section class="content-page-rule content-page-rule--nested">
          ${content}
        </section>`;
  // A message in place of the tags, in the same kind of block.
  const combinerStatusHtml = text => combinerBlockHtml(`<p class="content-page-status">${escapeHtml(text)}</p>`);
  // Clickable tags; kind is "class" or "archetype".
  const combinerTagsHtml = (title, names, kind) => `<div class="chip-row" role="group" aria-label="${escapeHtml(title)}">${names.map(name => `
            <button type="button" class="chip" data-${kind}="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join('')}
          </div>`;

  function archetypesHtml(){
    if (!combinerClass) return combinerStatusHtml('Choose a class to see its archetypes.');
    const names = archetypeNames(combinerClass);
    if (!names.length) return combinerStatusHtml(`${combinerClass} has no archetypes.`);
    return combinerBlockHtml(combinerTagsHtml(`${combinerClass} archetypes`, names, 'archetype'));
  }

  function modifiedFeaturesHtml(){
    if (!combinerArchetypes.size) return combinerStatusHtml('Choose one or more archetypes to see the class features they modify.');
    const features = modifiedFeatures(combinerClass, combinerArchetypes);
    if (!features) return combinerStatusHtml(`The ${combinerClass} archetypes have no class feature data yet.`);
    if (!features.length) return combinerStatusHtml('The selected archetypes do not modify any class feature.');
    return combinerBlockHtml(`<ul class="chip-row class-features-combiner-features">${features.map(feature => `<li class="chip">${escapeHtml(feature)}</li>`).join('')}</ul>`);
  }

  function classFeaturesCombiner(body, data){
    const headerHtml = (title, button) => `
        <div class="class-features-combiner-header">
          <h2 class="content-page-rule-title">${title}</h2>
          ${button}
        </div>`;
    body.innerHTML = `
      <div class="class-features-combiner">
        <section class="content-page-rule">
          ${headerHtml('Pick a Class', '<button type="button" class="class-features-combiner-clear" data-clear="all">Clear All</button>')}
          ${data.class_groups.map(group => combinerBlockHtml(combinerTagsHtml(group.title, classNames(group.classes_page), 'class'))).join('')}
        </section>
        <section class="content-page-rule">
          ${headerHtml('Pick Class Archetypes', '<button type="button" class="class-features-combiner-clear" data-clear="archetypes" aria-label="Clear archetypes">Clear</button>')}
          <div class="class-features-combiner-results" data-results="archetypes" aria-live="polite"></div>
        </section>
        <section class="content-page-rule">
          <h2 class="content-page-rule-title">Altered Class Features</h2>
          <div class="class-features-combiner-results" data-results="features" aria-live="polite"></div>
        </section>
      </div>`;

    const results = name => body.querySelector(`[data-results="${name}"]`);
    function select(chip, selected){
      chip.classList.toggle('active', selected);
      chip.setAttribute('aria-pressed', selected);
    }
    function update(){
      body.querySelectorAll('[data-class]').forEach(chip => select(chip, chip.dataset.class === combinerClass));
      body.querySelectorAll('[data-archetype]').forEach(chip => {
        select(chip, combinerArchetypes.has(chip.dataset.archetype));
        chip.disabled = conflictsWithSelection(combinerClass, chip.dataset.archetype);
      });
      // aria-disabled, not disabled: the button keeps the focus once used.
      body.querySelector('[data-clear="all"]').setAttribute('aria-disabled', !combinerClass);
      body.querySelector('[data-clear="archetypes"]').setAttribute('aria-disabled', !combinerArchetypes.size);
      results('features').innerHTML = modifiedFeaturesHtml();
    }
    // Another class (or none) starts with no archetype selected.
    function chooseClass(name){
      combinerClass = name;
      combinerArchetypes.clear();
      results('archetypes').innerHTML = archetypesHtml();
    }

    body.querySelector('.class-features-combiner').addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      const { class: className, archetype, clear } = button.dataset;
      if (className) chooseClass(className === combinerClass ? null : className);
      else if (archetype) {
        if (!combinerArchetypes.delete(archetype)) combinerArchetypes.add(archetype);
      } else if (clear === 'all') chooseClass(null);
      else if (clear === 'archetypes') combinerArchetypes.clear();
      update();
    });
    results('archetypes').innerHTML = archetypesHtml();
    update();
  }

  // "tool" in the data -> function(body, data) that fills .utility-body.
  const TOOLS = {
    ability_score_calculator: abilityScoreCalculator,
    class_features_combiner: classFeaturesCombiner
  };

  function render(mount, { entries, selectedIndex }){
    const target = mount.querySelector('.content-page-details');
    if (!target) throw new Error('The page content container is missing.');

    const { label, data } = entries[selectedIndex];
    target.innerHTML = `
      <article class="content-page-content">
        <h1 class="content-page-title">${escapeHtml(label)}</h1>
        <div class="utility-body"></div>
      </article>`;
    const tool = TOOLS[data.tool];
    if (tool) tool(target.querySelector('.utility-body'), data);
  }

  window.CONTENT_PAGE_HANDLERS = window.CONTENT_PAGE_HANDLERS || {};
  window.CONTENT_PAGE_HANDLERS[PAGE_ID] = { getEntries, render };
})();
