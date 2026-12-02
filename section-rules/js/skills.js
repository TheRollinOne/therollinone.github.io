(function(){
  const skillEntries = Array.isArray(SKILLS_DATA.skills) ? SKILLS_DATA.skills : [];
  const skills = skillEntries
    .filter(skill => skill.parent_skill === null)
    .slice()
    .sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''))
  );
  const state = { selectedIndex: null, overviewSelected: false };
  const skillFields = [
    ['description', 'Description'],
    ['untrained', 'Untrained'],
    ['requirement', 'Requirement'],
    ['check', 'Check'],
    ['action', 'Action'],
    ['retry', 'Retry'],
    ['success', 'Success'],
    ['failure', 'Failure'],
    ['special', 'Special'],
    ['restriction', 'Restriction']
  ];
  const knowledgeActionFields = skillFields.filter(([key]) =>
    key !== 'description'
  );

  function renderSidebarToc(){
    const toc = document.getElementById('skillSidebarToc');
    if (!toc) return;

    // The row count makes grid auto-flow fill column one before column two.
    toc.innerHTML = `
      <ul style="--toc-rows: ${Math.max(1, Math.ceil(skills.length / 2))}">
        ${skills.map((skill, index) => `
          <li>
            <a
              class="link${!state.overviewSelected && state.selectedIndex === index ? ' selected' : ''}"
              href="#skills"
              data-sidebar-skill-index="${index}"
              ${!state.overviewSelected && state.selectedIndex === index ? 'aria-current="location"' : ''}
            >${escapeHtml(skill.name)}</a>
          </li>
        `).join('')}
      </ul>`;

    toc.querySelectorAll('[data-sidebar-skill-index]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        const index = Number(link.dataset.sidebarSkillIndex);
        state.selectedIndex = index;
        state.overviewSelected = false;
        history.replaceState(null, '', '#skills');
        render();
        document.querySelectorAll('[data-rules-route]').forEach((routeLink) => {
          routeLink.classList.toggle(
            'current',
            routeLink.dataset.rulesRoute === 'skills'
          );
          if (routeLink.dataset.rulesRoute === 'skills') {
            routeLink.setAttribute('aria-current', 'page');
          } else if (routeLink.dataset.rulesRoute === 'how-skills-work') {
            routeLink.classList.remove('current');
            routeLink.removeAttribute('aria-current');
          }
        });
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      });
    });
  }

  function render(){
    const details = document.getElementById('skillDetails');
    if (!details) return;
    const overview = document.getElementById('howSkillsWorkDetails');
    if (overview) overview.hidden = true;
    details.hidden = false;

    const skill = skills[state.selectedIndex];
    details.innerHTML = skill ? renderSkillCard(skill) : '';
    renderSidebarToc();
  }

  function renderSkillCard(skill){
    return `
      <h2 class="skill-details-title">
        <span class="skill-title-name">
          <span>${escapeHtml(skill.name)}</span>
          ${skill.ability_score ? `<span class="skill-key-ability">(${escapeHtml(skill.ability_score)})</span>` : ''}
        </span>
        <span class="skill-property skill-property--center">${skill.trained_only ? 'Trained Only' : ''}</span>
        <span class="skill-property skill-property--right">${skill.armor_check_penalty ? 'Armor Check Penalty' : ''}</span>
      </h2>
      ${renderSummary(skill.short_description)}
      ${renderFields(skill, skillFields)}
      ${renderSpecializations(skill.specializations)}
      ${renderModifiers(skill.modifiers)}
      ${renderTables(skill.tables)}
      ${Array.isArray(skill.uses) && skill.uses.length
        ? `<div class="skill-uses">${skill.uses.map(use => renderUse(use, 0)).join('')}</div>`
        : ''}
      ${renderChildSkills(skill)}
    `;
  }

  function renderChildSkills(parentSkill){
    const childSkills = skillEntries
      .filter(skill => skill.parent_skill === parentSkill.name)
      .slice()
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    if (!childSkills.length) return '';

    return `<section class="skill-children">
      <h3 class="skill-children-title">${escapeHtml(parentSkill.name)} Based Actions</h3>
      ${childSkills.map(child => `
        <article class="skill-use skill-use--depth-1">
          <h4>${escapeHtml(child.name)}</h4>
          ${renderFields(child, knowledgeActionFields)}
          ${renderSpecializations(child.specializations)}
          ${renderModifiers(child.modifiers)}
          ${renderTables(child.tables)}
          ${Array.isArray(child.uses) && child.uses.length
            ? `<div class="skill-subuses">${child.uses.map(use => renderUse(use, 1)).join('')}</div>`
            : ''}
        </article>
      `).join('')}
    </section>`;
  }

  function renderMetadata(entry){
    const metadata = [];
    if (entry.ability_score) metadata.push(['Key ability', entry.ability_score]);
    if (typeof entry.trained_only === 'boolean') {
      metadata.push(['Training', entry.trained_only ? 'Trained only' : 'No training required']);
    }
    if (typeof entry.armor_check_penalty === 'boolean') {
      metadata.push([
        'Armor check penalty',
        entry.armor_check_penalty ? 'Applies' : 'Does not apply'
      ]);
    }
    if (!metadata.length) return '';

    return `<dl class="skill-metadata">
      ${metadata.map(([label, value]) => `
        <div class="skill-metadata-item">
          <dt>${escapeHtml(label)}</dt>
          <dd>${escapeHtml(String(value))}</dd>
        </div>
      `).join('')}
    </dl>`;
  }

  function renderSummary(summary){
    if (typeof summary !== 'string' || !summary.trim()) return '';
    return `<p class="skill-uses-summary">${htmlFormatInline(summary)}</p>`;
  }

  function renderSpecializations(specializations){
    if (!Array.isArray(specializations) || !specializations.length) return '';
    return `<section class="skill-detail-section skill-specializations">
      <h3 class="entry-section-title">Specializations</h3>
      <ul>${specializations.map(item =>
        `<li>${htmlFormatInline(String(item))}</li>`
      ).join('')}</ul>
    </section>`;
  }

  function renderModifiers(modifiers){
    if (!Array.isArray(modifiers) || !modifiers.length) return '';
    return `<section class="skill-detail-section skill-modifiers">
      <h3 class="entry-section-title">Modifiers</h3>
      ${modifiers.map(modifier => `
        <p class="skill-modifier skill-detail-text">
          ${modifier.name ? `<b>${escapeHtml(modifier.name)}:</b> ` : ''}
          ${typeof modifier.description === 'string'
            ? htmlFormatDescription(modifier.description)
            : ''}
        </p>
      `).join('')}
    </section>`;
  }

  function renderTables(tables){
    if (!Array.isArray(tables) || !tables.length) return '';
    return `<div class="skill-tables">
      ${tables.map(table => `
        <section class="skill-detail-section skill-table-section">
          ${table.name ? `<h3 class="entry-section-title">${escapeHtml(table.name)}</h3>` : ''}
          ${typeof table.table === 'string'
            ? `<div class="skill-detail-text">${htmlFormatDescription(table.table)}</div>`
            : ''}
          ${Array.isArray(table.notes) && table.notes.length
            ? `<ul class="skill-table-notes">${table.notes.map(note =>
                `<li><em>${htmlFormatInline(String(note))}</em></li>`
              ).join('')}</ul>`
            : ''}
        </section>
      `).join('')}
    </div>`;
  }

  function renderFields(entry, fields){
    return fields.map(([key, label]) => {
      const value = entry[key];
      if (typeof value !== 'string' || !value.trim()) return '';
      const inlineFields = ['requirement', 'check', 'action', 'retry', 'success', 'failure', 'special'];
      if (inlineFields.includes(key)) {
        return `<p class="skill-detail-line">
          <b class="skill-detail-label">${escapeHtml(label)}:</b>
          <span class="skill-detail-text">${htmlFormatDescription(value)}</span>
        </p>`;
      }
      return `<section class="skill-detail-section">
        ${key === 'description' ? '' : `<h3 class="entry-section-title">${escapeHtml(label)}</h3>`}
        <div class="skill-detail-text">${htmlFormatDescription(value)}</div>
      </section>`;
    }).join('');
  }

  function renderUse(use, depth){
    // Nested uses descend through heading levels while retaining the same renderer.
    const headingTag = depth === 0 ? 'h3' : depth === 1 ? 'h4' : 'h5';
    const nestedUses = Array.isArray(use.sub_uses) ? use.sub_uses : [];
    return `<article class="skill-use skill-use--depth-${depth}">
      ${use.name ? `<${headingTag}>${escapeHtml(use.name)}</${headingTag}>` : ''}
      ${renderMetadata(use)}
      ${renderSummary(use.usesSummary)}
      ${renderFields(use, skillFields)}
      ${renderSpecializations(use.specializations)}
      ${renderModifiers(use.modifiers)}
      ${renderTables(use.tables)}
      ${nestedUses.length
        ? `<div class="skill-subuses">${nestedUses.map(subUse => renderUse(subUse, depth + 1)).join('')}</div>`
        : ''}
    </article>`;
  }

  function renderHowSkillsRules(rules, depth){
    if (!Array.isArray(rules) || !rules.length) return '';
    const headingTag = depth === 0 ? 'h3' : 'h4';
    return rules.map(rule => `
      <section class="skills-overview-rule${depth > 0 ? ' skills-overview-rule--nested' : ''}">
        ${rule.name ? `<${headingTag} class="skills-overview-rule-title">${escapeHtml(rule.name)}</${headingTag}>` : ''}
        ${typeof rule.description === 'string'
          ? `<div class="skill-detail-text">${htmlFormatDescription(rule.description)}</div>`
          : ''}
        ${renderHowSkillsRules(rule.sub_rules || [], depth + 1)}
      </section>
    `).join('');
  }

  function renderHowSkillsWork(){
    const details = document.getElementById('howSkillsWorkDetails');
    const skillDetails = document.getElementById('skillDetails');
    if (!details) return;
    if (skillDetails) skillDetails.hidden = true;
    details.hidden = false;
    state.overviewSelected = true;
    details.innerHTML = `
      <h2 class="skills-overview-title">${escapeHtml(SKILLS_DATA.name || 'How Skills Work')}</h2>
      ${typeof SKILLS_DATA.description === 'string'
        ? `<div class="skill-detail-text skills-overview-description">${htmlFormatDescription(SKILLS_DATA.description)}</div>`
        : ''}
      ${renderHowSkillsRules(SKILLS_DATA.rules || [], 0)}
      <div class="skills-overview-table">${renderTables(SKILLS_DATA.tables || [])}</div>
    `;
    renderSidebarToc();
  }

  window.RULES_PAGES = window.RULES_PAGES || {};
  window.RULES_PAGES.skills = {
    title: 'Skills',
    render
  };

  window.RULES_ROUTE_MOUNT = window.RULES_ROUTE_MOUNT || {};
  window.RULES_ROUTE_MOUNT.skills = function(mount){
    const skillDetails = mount.querySelector('#skillDetails');
    const overviewDetails = mount.querySelector('#howSkillsWorkDetails');
    if (overviewDetails) overviewDetails.hidden = true;
    if (skillDetails) skillDetails.hidden = false;
    if (!skillDetails) return;
    render();
  };

  window.RULES_ROUTE_MOUNT['how-skills-work'] = function(mount){
    if (!mount.querySelector('#howSkillsWorkDetails')) return;
    renderHowSkillsWork();
  };
})();
