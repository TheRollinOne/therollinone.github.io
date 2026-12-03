(function(){
  window.RULES_ROUTE_MOUNT = window.RULES_ROUTE_MOUNT || {};
  window.RULES_ROUTE_MOUNT.navigation = function(mount){
    const navigation = mount.querySelector('#navigationPageLinks');
    if (!navigation) return;

    const conditions = CONDITIONS_DATA.slice().sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''))
    );
    conditions.forEach((condition, index) => {
      condition._idx = index;
    });
    const conditionGroups = [
      { type: 'negative', label: 'Negative' },
      { type: 'positive', label: 'Positive' },
      { type: 'death', label: 'Death' }
    ];
    const skills = (Array.isArray(SKILLS_DATA.skills) ? SKILLS_DATA.skills : [])
      .filter(skill => skill.parent_skill === null)
      .slice()
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    const magicItems = Array.isArray(window.MAGIC_NAVIGATION_ITEMS)
      ? window.MAGIC_NAVIGATION_ITEMS
      : [];
    const magicOverview = magicItems.find(item => item.id === 'magic-overview');
    const orderedMagicItems = [
      ...(magicOverview ? [magicOverview] : []),
      ...magicItems
        .filter(item => item.id !== 'magic-overview')
        .slice()
        .sort((a, b) => String(a.label || '').localeCompare(String(b.label || '')))
    ];
    const combatItems = Array.isArray(window.COMBAT_NAVIGATION_ITEMS)
      ? window.COMBAT_NAVIGATION_ITEMS
      : [];
    const classItems = Array.isArray(window.CLASSES_NAVIGATION_ITEMS)
      ? window.CLASSES_NAVIGATION_ITEMS
      : [];
    const classOverview = classItems.find(item => item.id === 'class-overview');
    const classPages = classItems.filter(item => item.id !== 'class-overview');
    const classGroups = new Map();
    classPages.forEach(item => {
      const type = String(item.type || '').trim();
      if (!type) throw new Error(`Class ${item.label || item.id} is missing a type.`);
      if (!classGroups.has(type)) classGroups.set(type, []);
      classGroups.get(type).push(item);
    });
    const renderNavigationList = (items, renderItem) => `
      <ul class="navigation-page-list" style="--toc-rows: ${Math.max(1, Math.ceil(items.length / 2))}">
        ${items.map(renderItem).join('')}
      </ul>`;
    const renderClassGroup = ([type, items]) => {
      const typeLabel = type.split(/[\s_-]+/).map(part =>
        part ? `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}` : ''
      ).join(' ');
      return `
        <section class="navigation-condition-category">
          <h3 class="categoryheading">${escapeHtml(`${typeLabel} Classes`)}</h3>
          ${renderNavigationList(items, item => `
            <li><a class="navigation-page-link" href="#classes"
              data-navigation-class-page="${item.id}">${escapeHtml(item.label || '')}</a></li>
          `)}
        </section>`;
    };
    const renderedClassGroups = Array.from(classGroups.entries())
      .sort(([left], [right]) => left.localeCompare(right))
      .map(renderClassGroup)
      .join('');

    const renderConditionGroup = (group) => {
      const entries = conditions.filter(condition =>
        String(condition.type || '').toLowerCase() === group.type
      );
      return `
        <section class="navigation-condition-category">
          <h3 class="categoryheading">${group.label}</h3>
          ${renderNavigationList(entries, condition => `
              <li><a class="navigation-page-link" href="#conditions"
                data-navigation-condition-index="${condition._idx}">${escapeHtml(condition.name)}</a></li>
            `)}
        </section>`;
    };

    const navigationGroups = [
      {
        label: 'Classes',
        html: `<section class="navigation-page-group">
          <h2 class="pageheading current">Classes</h2>
          ${classOverview
            ? `<a class="navigation-page-link navigation-how-skills-work" href="#classes"
                data-navigation-class-page="${classOverview.id}">${escapeHtml(classOverview.label || '')}</a>`
            : ''}
          <div class="navigation-condition-groups">
            ${renderedClassGroups}
          </div>
        </section>`
      },
      {
        label: 'Combat',
        html: `<section class="navigation-page-group">
          <h2 class="pageheading current">Combat</h2>
          ${renderNavigationList(combatItems, item => `
              <li><a class="navigation-page-link" href="#combat"
                data-navigation-combat-section="${item.id}">${escapeHtml(item.label || '')}</a></li>
            `)}
        </section>`
      },
      {
        label: 'Conditions',
        html: `<section class="navigation-page-group">
          <h2 class="pageheading current">Conditions</h2>
          <div class="navigation-condition-groups">
            ${conditionGroups.map(renderConditionGroup).join('')}
          </div>
        </section>`
      },
      {
        label: 'Magic',
        html: `<section class="navigation-page-group">
          <h2 class="pageheading current">Magic</h2>
          ${renderNavigationList(orderedMagicItems, item => `
              <li><a class="navigation-page-link" href="#magic"
                data-navigation-magic-section="${item.id}">${escapeHtml(item.label || '')}</a></li>
            `)}
        </section>`
      },
      {
        label: 'Skills',
        html: `<section class="navigation-page-group">
          <h2 class="pageheading current">Skills</h2>
          <a class="navigation-page-link navigation-how-skills-work" href="#how-skills-work"
            data-rules-route="how-skills-work">How Skills Work</a>
          ${renderNavigationList(skills, (skill, index) => `
              <li><a class="navigation-page-link" href="#skills"
                data-navigation-skill-index="${index}">${escapeHtml(skill.name)}</a></li>
            `)}
        </section>`
      }
    ];

    navigation.innerHTML = navigationGroups
      .sort((left, right) => left.label.localeCompare(right.label))
      .map(group => group.html)
      .join('');

    navigation.querySelectorAll('[data-navigation-condition-index]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        window.navigateRulesRoute('conditions');
        const index = link.dataset.navigationConditionIndex;
        const sidebarLink = document.querySelector(
          `#conditionSidebarToc [data-sidebar-condition-index="${index}"]`
        );
        if (!sidebarLink) {
          throw new Error(`Could not find condition sidebar entry ${index}.`);
        }
        sidebarLink.click();
      });
    });

    navigation.querySelectorAll('[data-navigation-skill-index]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        window.navigateRulesRoute('skills');
        const index = link.dataset.navigationSkillIndex;
        const sidebarLink = document.querySelector(
          `#skillSidebarToc [data-sidebar-skill-index="${index}"]`
        );
        if (!sidebarLink) {
          throw new Error(`Could not find skill sidebar entry ${index}.`);
        }
        sidebarLink.click();
      });
    });

    navigation.querySelectorAll('[data-navigation-combat-section]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        window.navigateRulesRoute('combat');
        window.selectCombatPage(link.dataset.navigationCombatSection);
      });
    });

    navigation.querySelectorAll('[data-navigation-magic-section]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        window.navigateRulesRoute('magic');
        window.selectMagicPage(link.dataset.navigationMagicSection);
      });
    });

    navigation.querySelectorAll('[data-navigation-class-page]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        window.navigateRulesRoute('classes');
        window.selectClassPage(link.dataset.navigationClassPage);
      });
    });

    navigation.querySelectorAll('[data-rules-route]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        window.navigateRulesRoute(link.dataset.rulesRoute);
      });
    });
  };
})();
