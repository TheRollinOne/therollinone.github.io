// Shared helpers + wiring reused across all pages.

// Debounce: returns a wrapped version of fn that only actually runs after
// `delay` ms have passed with no further calls (e.g. typing in a search box
// or a CR/HD number input). Used so filtering/rendering doesn't run on
// every single keystroke, only once typing pauses.
const DEFAULT_DEBOUNCE_MS = 250;
function debounce(fn, delay = DEFAULT_DEBOUNCE_MS){
  let timer = null;
  return function(...args){
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

// Shared 16-color palette (base.css's --type-1 .. --type-16), used by any
// page that color-codes cards/chips by a category-like field (Slot on
// Magic Items, Category on Feats and Armors, etc).
const TYPE_COLORS = Array.from({length: 16}, (_, i) => `var(--type-${i + 1})`);
// Neutral fallback color (base.css's --type-gray) for a catch-all/"other"
// value that shouldn't consume a slot in the main palette (e.g. the
// Universal school on the Spells page).
const TYPE_GRAY = 'var(--type-gray)';

// Builds a {label: color} map from TYPE_COLORS, cycling back to the start
// once all 16 are used.
// - labels: the raw list of labels needing a color (duplicates/any order OK).
// - preferredOrder: optional array giving a canonical order for some labels
//   (e.g. ['Light Armor','Shield','Medium Armor','Extra','Heavy Armor']).
//   Labels found in it come first, in that order; any other labels present
//   in the data are appended afterward, alphabetically. Omit it (or pass
//   nothing) to just sort every label alphabetically.
function buildTypeColorMap(labels, preferredOrder){
  const unique = Array.from(new Set(labels));
  let ordered;
  if(preferredOrder && preferredOrder.length){
    const known = preferredOrder.filter(l => unique.includes(l));
    const extras = unique.filter(l => !preferredOrder.includes(l)).sort();
    ordered = known.concat(extras);
  } else {
    ordered = unique.slice().sort();
  }
  const map = {};
  ordered.forEach((label, i) => { map[label] = TYPE_COLORS[i % TYPE_COLORS.length]; });
  return map;
}

function escapeHtml(str){
  return String(str ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function escapeRegExp(str){
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Roman-numeral-aware comparison. Standalone uppercase tokens made of
// I/V/X (I..XXXIX) are swapped for their numeric value in the sort key only,
// so "A I, A II, A V, A IX" sorts in numeric order. Everything else
// keeps the usual locale-aware, case-insensitive, numeric-aware behavior.
const ROMAN_TOKEN_RX = /\b(?=[IVX])X{0,3}(?:IX|IV|V?I{0,3})\b/g;
function romanToInt(s){
  const val = {I:1, V:5, X:10};
  let total = 0;
  for(let i = 0; i < s.length; i++){
    const cur = val[s[i]], next = val[s[i+1]] || 0;
    total += cur < next ? -cur : cur;
  }
  return total;
}
function naturalCompare(a, b){
  const key = s => String(s).trim().replace(ROMAN_TOKEN_RX, m => m ? romanToInt(m) : m);
  return key(a).localeCompare(key(b), undefined, { sensitivity: 'base', numeric: true });
}

// Sorts a <select>'s options alphabetically by their visible label.
// - The "Any" option (empty value) always stays first.
// - The current selection is preserved.
// - Comparison is locale-aware, case-insensitive and numeric-aware
//   ("Level 2" before "Level 10").
// Call it right after (re)building a select's options, e.g.
//   sel.innerHTML = '<option value="">Any</option>' + ...;
//   sortSelectOptions(sel);
function sortSelectOptions(selectEl){
  if(!selectEl) return;
  const selected = selectEl.value;
  const opts = Array.from(selectEl.options);
  const first = opts.filter(o => o.value === '');
  const rest = opts.filter(o => o.value !== '');
  rest.sort((a, b) => naturalCompare(a.textContent, b.textContent));
  [...first, ...rest].forEach(o => selectEl.appendChild(o));
  selectEl.value = selected;
}

// Advanced search: whole-word/phrase terms with "+" (must contain) and "-"
// (must NOT contain). An operator only counts at the very start of the input
// or right after whitespace, and only when a non-space character follows it,
// so hyphens inside words ("spell-like") stay plain text. Text before the
// first operator is a required term ("cat +fly" == "+cat +fly"). A term runs
// until the next operator, so "bronze dragon" stays one phrase.
// Returns compiled regexes so callers can parse once, then test many blobs.
//
// Matching is "live": each term must START at a word boundary but may end
// mid-word, so results appear while the user is still typing ("cha" matches
// chain/chainmail, "chain sh" matches "chain shirt"). Any term (plain, + or -)
// under 2 characters is ignored until the user types more, so the list stays
// unfiltered at 1 letter.
// `query` must already be trimmed and lower-cased (wireSearchInput does this).
function parseSearchQuery(query){
  const q = String(query || '');
  const must = [], not = [];
  if(!q) return {must, not};
  const isOp = ch => ch === '+' || ch === '-' || ch === '\u2013' || ch === '\u2212';
  const ops = [];
  for(let i = 0; i < q.length; i++){
    if(!isOp(q[i])) continue;
    const startOk = i === 0 || /\s/.test(q[i-1]);
    const next = q[i+1];
    if(startOk && next && !/\s/.test(next)) ops.push(i);
  }
  function add(negative, text){
    // drop a dangling operator left at the end while typing ("poison -")
    const t = text.replace(/(^|\s)[+\-\u2013\u2212]$/, '').trim();
    if(!t) return;
    // ignore terms shorter than 2 characters (a single letter matches
    // almost everything and just makes the list flicker)
    if(t.length < 2) return;
    const rx = new RegExp('\\b' + escapeRegExp(t));
    (negative ? not : must).push(rx);
  }
  add(false, q.slice(0, ops.length ? ops[0] : q.length));
  ops.forEach((pos, k) => {
    const end = k + 1 < ops.length ? ops[k+1] : q.length;
    add(q[pos] !== '+', q.slice(pos + 1, end));
  });
  return {must, not};
}

function matchesParsedQuery(blob, parsed){
  return parsed.must.every(rx => rx.test(blob)) && !parsed.not.some(rx => rx.test(blob));
}

// Wraps parseSearchQuery/matchesParsedQuery with a one-slot cache so the
// query string is parsed once per change, not once per item (matchesQuery
// is normally called from inside a list's .filter() callback).
function createQueryMatcher(){
  let parsedFor = null, parsedQuery = null;
  return function matches(blob, query){
    if(query !== parsedFor){ parsedFor = query; parsedQuery = parseSearchQuery(query); }
    return matchesParsedQuery(blob, parsedQuery);
  };
}

// ---- Numeric range filters (shared by Runes, Magic Items, Monsters, NPCs) ----
// An operator <select> plus up to two number inputs. "Any" hides both
// inputs; lt/eq/gt show just the first; "between" shows both plus the
// "and" label.

// Internal helper of wireRangeFilter: returns a function that parses an
// input's raw string into a number clamped to [min, max], or null when empty / not a number.
function makeClamp(min, max){
  return function(val){
    if(val === '') return null;
    const n = parseFloat(val);
    if(Number.isNaN(n)) return null;
    return Math.min(max, Math.max(min, n));
  };
}

// True if `value` satisfies the {operator, v1, v2} range state. Values that
// aren't numbers never match an active filter; a "between" with a missing
// bound is treated as not yet filtering.
function matchesRange(value, rangeState){
  if(!rangeState.operator) return true;
  if(typeof value !== 'number') return false;
  if(rangeState.operator === 'lt') return rangeState.v1 !== null && value < rangeState.v1;
  if(rangeState.operator === 'eq') return rangeState.v1 !== null && value === rangeState.v1;
  if(rangeState.operator === 'gt') return rangeState.v1 !== null && value > rangeState.v1;
  if(rangeState.operator === 'between'){
    if(rangeState.v1 === null || rangeState.v2 === null) return true;
    const lo = Math.min(rangeState.v1, rangeState.v2);
    const hi = Math.max(rangeState.v1, rangeState.v2);
    return value >= lo && value <= hi;
  }
  return true;
}

// Wires one range filter's DOM controls to its state object.
// - rangeState: the {operator, v1, v2} object living in the page's state.
// - operatorId / input1Id / andId / input2Id / clearId: element ids.
// - render: the page's render function (typed numbers are debounced;
//   the operator select and clear button render immediately).
// - min / max: numeric bounds typed values are clamped to (default 0..99).
//   With applyBounds:true they are also written to the inputs' min/max
//   attributes and placeholders (used when the bounds come from the real
//   data range).
// Returns { operatorSelect, input1, input2, syncVisibility, reset }.
// reset() puts the state and controls back to "Any" WITHOUT rendering, so a
// page's "clear all" can call it and render once at the end.
function wireRangeFilter({ rangeState, operatorId, input1Id, andId, input2Id, clearId, render, min = 0, max = 99, applyBounds = false }){
  const operatorSelect = document.getElementById(operatorId);
  const input1 = document.getElementById(input1Id);
  const andSpan = document.getElementById(andId);
  const input2 = document.getElementById(input2Id);
  const parse = makeClamp(min, max);

  if(applyBounds){
    [input1, input2].forEach(inp => { inp.min = min; inp.max = max; });
    input1.placeholder = String(min);
    input2.placeholder = String(max);
  }

  function syncVisibility(){
    const op = operatorSelect.value;
    input1.hidden = (op === '');
    andSpan.hidden = (op !== 'between');
    input2.hidden = (op !== 'between');
  }

  const debouncedRender = debounce(render);

  operatorSelect.addEventListener('change', () => {
    rangeState.operator = operatorSelect.value;
    syncVisibility();
    render();
  });
  input1.addEventListener('input', () => {
    rangeState.v1 = parse(input1.value);
    debouncedRender();
  });
  input2.addEventListener('input', () => {
    rangeState.v2 = parse(input2.value);
    debouncedRender();
  });
  function reset(){
    rangeState.operator = '';
    rangeState.v1 = null;
    rangeState.v2 = null;
    operatorSelect.value = '';
    input1.value = '';
    input2.value = '';
    syncVisibility();
  }
  document.getElementById(clearId).addEventListener('click', () => {
    reset();
    render();
  });
  syncVisibility();

  return { operatorSelect, input1, input2, syncVisibility, reset };
}

// Search scope toggle: a "Names Only | All Fields" button pair placed right
// under the search box. Names Only is the default. If the page's HTML
// doesn't already contain #searchScope, it is created and inserted after
// searchWrapEl, so a page only needs this one call. Styling lives in
// base.css (.search-scope, reusing .sort-btn).
// onChange(scope) receives 'names' or 'all'.
// A page keeps the value in its state (e.g. state.searchScope) and picks
// which search blob to match against (name only vs. everything).
const SEARCH_SCOPE_NAMES = 'names';
const SEARCH_SCOPE_ALL = 'all';
function initSearchScope(searchWrapEl, onChange){
  let el = document.getElementById('searchScope');
  if(!el){
    el = document.createElement('div');
    el.id = 'searchScope';
    el.className = 'search-scope';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', 'Search scope');
    el.innerHTML =
      `<button type="button" class="sort-btn active" data-scope="${SEARCH_SCOPE_NAMES}" aria-pressed="true">Names Only</button>` +
      `<button type="button" class="sort-btn" data-scope="${SEARCH_SCOPE_ALL}" aria-pressed="false">All Fields</button>`;
    searchWrapEl.insertAdjacentElement('afterend', el);
  }
  const btns = el.querySelectorAll('[data-scope]');
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      btns.forEach(b => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if(onChange) onChange(btn.dataset.scope);
    });
  });
}

// Search help tooltip (hover; hidden while the box has focus) — shared by
// every catalogue page, only the "Example: ..." text differs per page.
// Uses the site's .hover-tooltip look (label lines + .hover-tooltip-value
// line); positioned like wireHoverCopyTooltip: fixed, centered above the
// search box, clamped to the viewport (flips below if there's no room
// above). Relies on the .hover-tooltip.search-tip CSS rules.
function wireSearchTooltip(searchInputEl, searchWrapEl, exampleText){
  let tip = null;
  function remove(){ if(tip){ tip.remove(); tip = null; } }
  function show(){
    if(tip || document.activeElement === searchInputEl) return;
    tip = document.createElement('div');
    tip.className = 'hover-tooltip search-tip';
    tip.innerHTML =
      '<div>Results update as you type; terms match the start of a word.</div>' +
      '<div>Use + to require more terms and - to exclude terms.</div>' +
      `<div class="hover-tooltip-value">Example: ${escapeHtml(exampleText)}</div>`;
    document.body.appendChild(tip);
    const r = searchWrapEl.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    const margin = 8, half = t.width / 2;
    const left = Math.min(Math.max(r.left + r.width / 2, half + margin), window.innerWidth - half - margin);
    tip.style.left = left + 'px';
    if(t.height + margin * 2 > r.top){
      tip.classList.add('below');
      tip.style.top = (r.bottom + margin) + 'px';
    } else {
      tip.style.top = (r.top - margin) + 'px';
    }
    requestAnimationFrame(() => { if(tip) tip.classList.add('show'); });
  }
  searchWrapEl.addEventListener('mouseenter', show);
  searchWrapEl.addEventListener('mouseleave', remove);
  searchInputEl.addEventListener('focus', remove);
  window.addEventListener('scroll', remove, true);
}

// ---- Pagination ("Load more") ----
// Caps how many results actually get rendered/put in the DOM at once,
// since on the big lists (spells, monsters, magic items...) that's what's
// slow — not the .filter() itself. Show 100 at a time; a "Load More..."
// button reveals the next 100, or "Show All" reveals the rest in one go.
const PAGE_SIZE = 100;

// Detects whether any *filter/sort* state changed since the last render,
// so paginate() can jump back to page 1 automatically whenever the result
// set changes — without every individual chip/select/search handler having
// to remember to reset the page itself. `open` (which cards are expanded)
// and `visibleCount` (the pagination cursor) are excluded on purpose: those
// changing shouldn't reset pagination, only an actual filter/sort/search
// change should. Any state key npcs/monsters/etc. add later is covered
// automatically as long as it doesn't start with `_` and isn't `open` or
// `visibleCount`.
function filtersChanged(state){
  const snapshot = {};
  Object.keys(state).forEach(key => {
    if(key === 'open' || key === 'visibleCount' || key.startsWith('_')) return;
    const val = state[key];
    snapshot[key] = (val instanceof Set) ? Array.from(val).sort() : val;
  });
  const sig = JSON.stringify(snapshot);
  const changed = sig !== state._filterSig;
  state._filterSig = sig;
  return changed;
}

// Returns the slice of `results` that should actually be rendered this
// pass, resetting to the first page if the filters changed since last time.
function paginate(state, results){
  if(filtersChanged(state) || !state.visibleCount) state.visibleCount = PAGE_SIZE;
  return results.slice(0, state.visibleCount);
}

// Builds the "Show All" + "Load More..." button row, or '' once everything
// is already shown. Styled like the top-menu-nav links (.top-menu-link) in
// base.css. itemLabelPlural is the plural noun to show, e.g. "Spells".
function showMoreButtonHTML(results, state, itemLabelPlural){
  const shownCount = Math.min(state.visibleCount, results.length);
  const remaining = results.length - shownCount;
  if(remaining <= 0) return '';
  const nextBatch = Math.min(PAGE_SIZE, remaining);
  return `<div class="show-more-row">
    <button type="button" class="show-more-btn show-all-btn" data-show-all>Show All ${escapeHtml(itemLabelPlural)}</button>
    <button type="button" class="show-more-btn" data-show-more>Load ${nextBatch} More <span class="show-more-remaining">(${remaining} left)</span></button>
  </div>`;
}

// Delegated click handling for the "Load More..." / "Show All" buttons —
// safe to call every render() (like wireCardToggle: the listener is only
// attached once per list element, since the buttons themselves get
// replaced by innerHTML on every render). Pass { onLoadMore, onShowAll }.
// Each call refreshes the callbacks the listener reads (like wireCardToggle),
// so closures that capture the current render's `results` are never stale.
function wireShowMore(listEl, { onLoadMore, onShowAll }){
  listEl._showMoreCfg = { onLoadMore, onShowAll };
  if(listEl._showMoreWired) return;
  listEl._showMoreWired = true;
  listEl.addEventListener('click', e => {
    const { onLoadMore, onShowAll } = listEl._showMoreCfg;
    if(e.target.closest('[data-show-more]')) onLoadMore();
    else if(e.target.closest('[data-show-all]')) onShowAll();
  });
}

// Floating "Copied to Clipboard" tooltip at a click position.
function showCopiedTooltip(x,y){
  let tip = document.createElement('div');
  tip.className = 'copy-tooltip';
  tip.textContent = 'Copied to Clipboard';
  document.body.appendChild(tip);
  tip.style.left = (x) + 'px';
  tip.style.top = (y) + 'px';
  requestAnimationFrame(()=> tip.classList.add('show'));
  setTimeout(()=>{
    tip.classList.remove('show');
    setTimeout(()=>tip.remove(), 250);
  }, 900);
}

// Delegated hover tooltip: shows a two-line "Click to copy / <text>" bubble
// above any matching element inside a container, using position:fixed so it
// escapes ancestors with overflow:hidden (e.g. .entry-card). Horizontally
// clamped to stay inside the viewport. Text comes from the element's
// data-copy attribute unless a different attr name is given.
function wireHoverCopyTooltip(containerId, selector, dataAttr){
  const container = document.getElementById(containerId);
  if(!container) return;
  const attr = dataAttr || 'copy';
  let tip = null, forEl = null;

  function positionTip(el){
    const rect = el.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const margin = 8;
    const half = tipRect.width/2;
    let left = rect.left + rect.width/2;
    left = Math.min(Math.max(left, half+margin), window.innerWidth - half - margin);
    tip.style.left = left + 'px';
    tip.style.top = (rect.top - margin) + 'px';
  }

  function showTip(el){
    const text = el.dataset[attr];
    if(!text) return;
    const label = el.dataset.tipLabel || 'Click to copy';
    tip = document.createElement('div');
    tip.className = 'hover-tooltip';
    tip.innerHTML = `<div>${escapeHtml(label)}</div><div class="hover-tooltip-value">${escapeHtml(text)}</div>`;
    document.body.appendChild(tip);
    forEl = el;
    positionTip(el);
    requestAnimationFrame(()=>{ if(tip) tip.classList.add('show'); });
  }
  function removeTip(){
    if(tip){ tip.remove(); tip = null; forEl = null; }
  }

  container.addEventListener('mouseover', e=>{
    const el = e.target.closest(selector);
    if(!el || el===forEl) return;
    removeTip();
    showTip(el);
  });
  container.addEventListener('mouseout', e=>{
    const el = e.target.closest(selector);
    if(!el || el!==forEl) return;
    if(e.relatedTarget && el.contains(e.relatedTarget)) return;
    removeTip();
  });
  container.addEventListener('click', removeTip);
  container.addEventListener('scroll', removeTip, true);
}

// Delegated click handler: copies any .copyable element's data-copy text,
// except the name element (which has its own open/closed-dependent behavior,
// wired separately by wireCardToggle).
function wireCopyableList(listId, nameClass){
  document.getElementById(listId).addEventListener('click', e=>{
    const el = e.target.closest('.copyable');
    if(!el) return;
    if(el.classList.contains(nameClass)) return;
    if(e.target.closest('a[href]')) return;   // a link inside copyable text opens; it doesn't copy
    const text = el.dataset.copy;
    if(!text) return;
    navigator.clipboard.writeText(text).then(()=>{
      el.classList.add('copied');
      showCopiedTooltip(e.clientX, e.clientY);
      setTimeout(()=>el.classList.remove('copied'), 500);
    }).catch(()=>{});
  });
}

// Card open/close + "click name while open to copy" toggle — shared shape
// between feat cards, spell cards, monster cards and rune cards (only the
// class names differ).
//
// Uses ONE delegated click listener on listEl instead of one per card, so it
// stays cheap with thousands of cards. Safe to call after every render: the
// listener is attached once per list element, and each call just refreshes
// the config it reads (state, class names, onOpen).
// Optional onOpen(idx, cardEl) runs right after a card is opened (used for
// lazily building card bodies).
function wireCardToggle(listEl, state, cardClass, nameClass, onOpen){
  listEl._cardToggleCfg = { state, cardClass, nameClass, onOpen };
  if(listEl._cardToggleWired) return;
  listEl._cardToggleWired = true;

  listEl.addEventListener('click', (e)=>{
    const el = e.target.closest('[data-toggle]');
    if(!el || !listEl.contains(el)) return;
    const { state, cardClass, nameClass, onOpen } = listEl._cardToggleCfg;

    const idx = parseInt(el.dataset.toggle,10);
    const isOpen = state.open.has(idx);
    const nameEl = e.target.closest('.'+nameClass);
    if(nameEl && isOpen){
      const text = nameEl.dataset.copy;
      if(text){
        navigator.clipboard.writeText(text).then(()=>{
          nameEl.classList.add('copied');
          try{ showCopiedTooltip(e.clientX, e.clientY); }catch(err){}
          setTimeout(()=>nameEl.classList.remove('copied'), 500);
        }).catch(()=>{});
      }
      return;
    }
    const otherCopyEl = e.target.closest('.copyable');
    if(otherCopyEl && otherCopyEl !== nameEl){
      // Let the click bubble to the delegated copyable handler instead
      // of toggling the card open/closed (e.g. the head's Roll20 button).
      return;
    }
    if(isOpen) state.open.delete(idx); else state.open.add(idx);
    const card = el.closest('.'+cardClass)
      || listEl.querySelector(`.${cardClass}[data-idx="${idx}"]`);
    card.classList.toggle('open');
    if(!isOpen && onOpen) onOpen(idx, card);
  });
}

// =========================================================================
// Shared page scaffolding (used by every catalogue page)
// =========================================================================

// ---- Lazy-loaded full records (chunked data files) ----
// Builds the loader used by pages whose list holds only slim records and
// whose full records live in chunk files (data/<name>-<N>.js, each defining
// window[globalPrefix + N] = [...full records...]; the file URL is
// META['c' + N]).
// - META: the page's *_DATA_META object ({ chunkSize, c0, c1, ... }).
// - globalPrefix: e.g. 'MONSTER_CHUNK_'.
// - opts.list: the slim record array (indexes line up with the chunks; may
//   keep growing, e.g. monsters' lazily appended third-party entries).
// - opts.bodyHTML(fullRecord): builds the card body HTML.
// - opts.merge(full, slim): combines a full record with its slim one.
//   Default: Object.assign({}, full, slim) (keeps the fields prepare() added
//   to the slim record).
// - opts.defaultChunkSize: used when META has no chunkSize (default 20).
// Returns { loadDetail(idx), hydrate(idx, cardEl) }; hydrate is the usual
// onOpen callback for wireCardToggle / renderList.
function createChunkLoader(META, globalPrefix, opts){
  const { list, bodyHTML, merge, defaultChunkSize = 20 } = opts;
  const CH = (META && META.chunkSize) || defaultChunkSize;
  const mergeFn = merge || ((full, slim) => Object.assign({}, full, slim));
  const chunkPromises = {};
  function loadChunk(c){
    return chunkPromises[c] || (chunkPromises[c] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = META['c' + c];
      s.onload = () => res(window[globalPrefix + c]);
      s.onerror = () => { delete chunkPromises[c]; s.remove(); rej(new Error('chunk ' + c)); };
      document.head.appendChild(s);
    }));
  }
  function loadDetail(idx){
    return loadChunk(Math.floor(idx / CH)).then(arr => mergeFn(arr[idx % CH], list[idx]));
  }
  function hydrate(idx, card){
    const body = card.querySelector('.entry-body');
    if(!body || body.dataset.ready) return;
    body.innerHTML = '<div class="entry-desc">Loading…</div>';
    loadDetail(idx)
      .then(full => { body.innerHTML = bodyHTML(full); body.dataset.ready = '1'; })
      .catch(() => { body.innerHTML = '<div class="entry-desc">Could not load details.</div>'; });
  }
  return { loadDetail, hydrate };
}

// ---- Creature type and subtype bubbles (monster / NPC stat blocks) ----
// A row of collapsed bubbles under a stat block's name: one for the creature
// type, then one per subtype that Content > Game Master > Creature Subtypes
// describes ("augmented humanoid" -> Augmented). Their text comes from
// data/creature_types.js and data/creature_subtypes.js (creatureBubbleData in
// build-common.js), each loaded the first time a bubble of that kind opens.
// meta: the page's <X>_DATA_META (creatureTypes, creatureSubtypes, subtypeKeys).
// listId: the card list; clicks in a bubble never reach its copy/toggle handlers.
// Returns { bubbleLine(type, subtypes) }: a stat block line (kept out of the
// copied text, noCopy) or null when there is nothing to show.
const CREATURE_TYPE_NAMES = ['Aberration', 'Animal', 'Construct', 'Dragon', 'Fey', 'Humanoid', 'Magical Beast', 'Monstrous Humanoid', 'Ooze', 'Outsider', 'Plant', 'Undead', 'Vermin'];
function createCreatureBubbles({ meta, listId }){
  const BUBBLE_TYPES = new Set(CREATURE_TYPE_NAMES);
  const SUBTYPE_KEYS = new Set((meta && meta.subtypeKeys) || []);
  const CONTENT_URL = '../../section-content/includes/content.html';
  const slugOf = text => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const KINDS = {
    type: {
      kicker: 'Creature Type', page: 'Creature Types', metaKey: 'creatureTypes', varName: 'CREATURE_TYPES_DATA',
      href: key => `${CONTENT_URL}#game_master/creature-types/creature-types-description/${slugOf(key)}`
    },
    subtype: {
      kicker: 'Subtype', page: 'Creature Subtypes', metaKey: 'creatureSubtypes', varName: 'CREATURE_SUBTYPES_DATA',
      href: key => `${CONTENT_URL}#game_master/creature-subtypes/creature-subtypes-description/${slugOf(key)}`
    }
  };

  // The data key of a subtype, or '' when it has no description.
  function subtypeKey(subtype){
    const s = String(subtype || '').trim().toLowerCase();
    if(SUBTYPE_KEYS.has(s)) return s;
    if(s.startsWith('augmented ') && SUBTYPE_KEYS.has('augmented')) return 'augmented';
    return '';
  }

  function bubbleHtml(kind, key, label){
    return `
      <div class="type-bubble" data-kind="${kind}" data-key="${escapeHtml(key)}" data-label="${escapeHtml(label)}">
        <button class="type-bubble-header" type="button" aria-expanded="false">
          <span class="type-bubble-kicker">${escapeHtml(KINDS[kind].kicker)}</span>
          <span class="type-bubble-title">${escapeHtml(label)}</span>
        </button>
        <div class="type-bubble-body" hidden></div>
      </div>`;
  }

  function bubbleLine(type, subtypes){
    const bubbles = [];
    const typeName = formatTitleCase(String(type || '').trim());
    if(BUBBLE_TYPES.has(typeName)) bubbles.push(bubbleHtml('type', typeName, typeName));
    (subtypes || []).forEach(sub => {
      if(typeof sub !== 'string') return;
      const key = subtypeKey(sub);
      if(key) bubbles.push(bubbleHtml('subtype', key, formatTitleCase(sub.trim())));
    });
    if(!bubbles.length) return null;
    const line = [{raw: `<div class="type-bubble-row">${bubbles.join('')}</div>`}];
    line.noCopy = true;
    return line;
  }

  const loading = {};   // kind -> Promise of { key: entry }
  function loadData(kind){
    const { metaKey, varName } = KINDS[kind];
    if(window[varName]) return Promise.resolve(window[varName]);
    if(!meta || !meta[metaKey]) return Promise.reject(new Error('no data for ' + kind));
    return loading[kind] || (loading[kind] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = meta[metaKey];
      s.onload = () => res(window[varName]);
      s.onerror = () => { delete loading[kind]; s.remove(); rej(new Error(kind)); };
      document.head.appendChild(s);
    }));
  }

  // Formatted text with runs of "- item" lines shown as a bulleted list.
  function bubbleText(text){
    const out = [];
    let items = null;
    for(const line of htmlFormatDescription(text).split(/<br\s*\/?>/i)){
      const trimmed = line.trim();
      if(trimmed.startsWith('- ')){
        if(!items){ items = []; out.push(items); }
        items.push(trimmed.slice(2).trim());
      } else {
        items = null;
        out.push(line);
      }
    }
    return out.map(part => Array.isArray(part)
      ? `<ul class="type-bubble-list">${part.map(item => `<li>${item}</li>`).join('')}</ul>`
      : part)
      .join('<br>')
      .replace(/(?:<br>)+(<ul class="type-bubble-list">)/g, '$1')
      .replace(/(<\/ul>)(?:<br>)+/g, '$1');
  }

  function bubbleBody(kind, entry){
    const sectionHtml = s => `
      <div class="type-bubble-section">
        ${s.name ? `<div class="type-bubble-subtitle">${escapeHtml(s.name)}</div>` : ''}
        ${s.content ? `<div class="type-bubble-text">${bubbleText(s.content)}</div>` : ''}
        ${(s.sections || []).map(sectionHtml).join('')}
      </div>`;
    const { href, page } = KINDS[kind];
    return `
      ${entry.content ? `<div class="type-bubble-text">${bubbleText(entry.content)}</div>` : ''}
      ${(entry.sections || []).map(sectionHtml).join('')}
      <a class="content-link type-bubble-link" href="${escapeHtml(href(entry.name))}">Open ${escapeHtml(entry.name)} in ${escapeHtml(page)} ↗</a>`;
  }

  function toggle(bubble){
    const header = bubble.querySelector('.type-bubble-header');
    const body = bubble.querySelector('.type-bubble-body');
    const open = !bubble.classList.contains('type-bubble--open');
    bubble.classList.toggle('type-bubble--open', open);
    header.setAttribute('aria-expanded', String(open));
    body.hidden = !open;
    if(!open || body.dataset.ready) return;
    const { kind, key, label } = bubble.dataset;
    body.innerHTML = '<div class="type-bubble-text">Loading…</div>';
    loadData(kind)
      .then(data => {
        const entry = data && data[key];
        body.innerHTML = entry ? bubbleBody(kind, entry)
          : `<div class="type-bubble-text">No description for ${escapeHtml(label)}.</div>`;
        if(entry) body.dataset.ready = '1';
      })
      .catch(() => { body.innerHTML = '<div class="type-bubble-text">Could not load the description.</div>'; });
  }

  // Capture phase, so a click in a bubble never reaches the stat block's
  // click-to-copy handler or the card toggle. Links inside still open.
  const list = document.getElementById(listId);
  if(list) list.addEventListener('click', e => {
    const bubble = e.target.closest('.type-bubble');
    if(!bubble) return;
    e.stopPropagation();
    if(e.target.closest('.type-bubble-header')) toggle(bubble);
  }, true);

  return { bubbleLine };
}

// ---- Empty / status states ----
function emptyStateHTML(title, msg = 'Try a different search term or clear a filter.'){
  return `<div class="empty-state"><span class="big">${escapeHtml(title)}</span>${escapeHtml(msg)}</div>`;
}
// Shows a status message in place of the list (and in the list title).
function showStatus(listId, title, msg){
  document.getElementById('listTitle').textContent = title;
  document.getElementById(listId).innerHTML = emptyStateHTML(title, msg);
}

// ---- Page header text ----
// "Rune Repository · 120 Runes"
function setBrandSub(prefix, count, noun){
  document.getElementById('brandSub').textContent = `${prefix} · ${count} ${noun}`;
}
// "1 Rune Listed" / "5 Runes Listed". Pass plural for irregular nouns
// ("Armor & Shield" / "Armors & Shields").
function setListTitle(n, singular, plural = singular + 's'){
  document.getElementById('listTitle').textContent = `${n} ${n !== 1 ? plural : singular} Listed`;
}

// ---- Small value helpers ----
// Leading number of a string ("50 lbs." -> 50); -1 when there is none, so
// missing values sort first.
function parseLeadingNumber(str){
  const n = parseFloat(str);
  return Number.isNaN(n) ? -1 : n;
}

// Third-party content: its source contains "3pp" (as the monster Publishers
// filter and build-monsters.js decide it).
function isThirdPartySource(source){
  return String(source || '').toLowerCase().includes('3pp');
}

// Small dimmed "3pp" tag for a card head, placed before its quick stats.
function thirdPartyTagHTML(isThirdParty){
  return isThirdParty ? '<span class="entry-3pp-tag" title="Third-party publisher">3pp</span>' : '';
}

// Header quick-stat boxes. boxes: [[label, value, extraClass?], ...]
// (extraClass is appended to the box's class, e.g. ' type').
function quickStatsHTML(boxes){
  return `<div class="entry-qstats">${boxes.map(([l, v, cls]) =>
    `<div class="entry-qstat${cls || ''}"><div class="entry-qstat-label">${escapeHtml(l)}</div><div class="entry-qstat-value">${escapeHtml(v)}</div></div>`
  ).join('')}</div>`;
}

// ---- Chip filters ----
// Wires every .chip inside `container` (element or id) as a multi-select
// toggle against `set`, plus an optional clear button.
// - dataAttr: camelCase dataset key holding the chip's value (data-foo-bar
//   -> 'fooBar').
// - parse: optional converter for the dataset string (e.g. Number).
// Returns reset(): clears the set and the .active classes WITHOUT rendering,
// so a page's "clear all" can call it and render once at the end.
function wireChipSet({ container, set, dataAttr, clearId, render, parse }){
  const el = typeof container === 'string' ? document.getElementById(container) : container;
  el.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const raw = chip.dataset[dataAttr];
      const val = parse ? parse(raw) : raw;
      if(set.has(val)) set.delete(val);
      else set.add(val);
      chip.classList.toggle('active');
      render();
    });
  });
  function reset(){
    set.clear();
    el.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  }
  if(clearId){
    document.getElementById(clearId).addEventListener('click', () => { reset(); render(); });
  }
  return reset;
}

// Appends chips to a container: items are { value, label, color? }. A color
// makes it a dot chip (--dotc / --chipc); without one it is a plain chip.
function appendChips(container, items, dataAttr){
  items.forEach(({ value, label, color }) => {
    const chip = document.createElement('div');
    chip.className = 'chip';
    chip.dataset[dataAttr] = value;
    if(color){
      chip.style.setProperty('--dotc', color);
      chip.style.setProperty('--chipc', color);
      chip.innerHTML = `<span class="dot"></span>${escapeHtml(label)}`;
    } else {
      chip.textContent = label;
    }
    container.appendChild(chip);
  });
}

// Dynamic dot chips from a {label: color} map (see buildTypeColorMap), wired
// as a multi-select against `set`. opts: { dataAttr (default 'cat'),
// clearId, render, labelOf(key) -> display label, parse }. Returns reset().
function buildColorChips(map, set, container, opts){
  const { dataAttr = 'cat', clearId, render, labelOf, parse } = opts || {};
  const el = typeof container === 'string' ? document.getElementById(container) : container;
  appendChips(el, Object.keys(map).map(k => ({
    value: k, label: labelOf ? labelOf(k) : k, color: map[k]
  })), dataAttr);
  return wireChipSet({ container: el, set, dataAttr, clearId, render, parse });
}

// Dynamic plain chips (no dot) wired as a multi-select. values: array of
// raw values, or { value, label } objects. opts as in buildColorChips.
function buildPlainChips(values, set, container, opts){
  const { dataAttr = 'value', clearId, render, labelOf, parse } = opts || {};
  const el = typeof container === 'string' ? document.getElementById(container) : container;
  appendChips(el, values.map(v => (v !== null && typeof v === 'object')
    ? v
    : { value: v, label: labelOf ? labelOf(v) : String(v) }), dataAttr);
  return wireChipSet({ container: el, set, dataAttr, clearId, render, parse });
}

// Yes / No single-select toggle (clicking the active one turns it off).
// Stores 'yes' | 'no' | null in state[key]. Returns reset() (no render).
function wireYesNoToggle({ container, state, key, clearId, render }){
  const el = typeof container === 'string' ? document.getElementById(container) : container;
  [{ k: 'yes', label: 'Yes' }, { k: 'no', label: 'No' }].forEach(opt => {
    const chip = document.createElement('div');
    chip.className = 'chip';
    chip.dataset.yesno = opt.k;
    chip.textContent = opt.label;
    chip.addEventListener('click', () => {
      state[key] = (state[key] === opt.k) ? null : opt.k;
      el.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.yesno === state[key]));
      render();
    });
    el.appendChild(chip);
  });
  function reset(){
    state[key] = null;
    el.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  }
  if(clearId){
    document.getElementById(clearId).addEventListener('click', () => { reset(); render(); });
  }
  return reset;
}

// ---- Sort bar ----
// Wires the header #sortBar buttons to state.sort. Returns the function that
// syncs the .active class (call it at the start of render()).
function wireSortBar(state, render){
  const btns = document.querySelectorAll('#sortBar .sort-btn');
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      state.sort = btn.dataset.sort;
      render();
    });
  });
  return function syncSortButtons(){
    btns.forEach(b => b.classList.toggle('active', b.dataset.sort === state.sort));
  };
}

// ---- Search box ----
// Bundles wireSearchInput + wireSearchTooltip + initSearchScope for the
// standard #searchInput / #searchWrap / #searchClearIcon trio. Keeps
// state.query and state.searchScope up to date and calls render().
// example: the "Example: ..." text for the help tooltip.
// Returns { syncClearIcon, reset() } - reset() empties the box and state
// WITHOUT rendering (for "clear all").
function initSearch({ state, render, example }){
  const inputEl = document.getElementById('searchInput');
  const wrapEl = document.getElementById('searchWrap');
  const clearIconEl = document.getElementById('searchClearIcon');
  const syncClearIcon = wireSearchInput({
    inputEl, wrapEl, clearIconEl,
    onQuery: (q) => { state.query = q; },
    render: () => render()
  });
  wireSearchTooltip(inputEl, wrapEl, example);
  initSearchScope(wrapEl, (scope) => { state.searchScope = scope; render(); });
  return {
    syncClearIcon,
    reset(){
      state.query = '';
      inputEl.value = '';
      syncClearIcon();
    }
  };
}

// ---- Page chrome ----
// Mobile filter collapse + theme toggle (always used together).
function initPageChrome(){
  initMobileFiltersCollapse();
  initThemeToggle();
}

// ---- List rendering ----
// paginate -> cards -> wireCardToggle -> wireShowMore, plus the empty state.
// - state, results: page state and the full filtered/sorted list.
// - listId: id of the list element.
// - cardHTML(item), cardClass, nameClass: as used by wireCardToggle.
// - emptyNoun: plural noun for "No <noun> found" (as it should display).
// - labelPlural: plural noun on the "Show All ..." button.
// - rerender: what "Load more" / "Show all" call (usually render).
// - onOpen(idx, cardEl): optional; runs when a card opens AND for cards that
//   are still open after a re-render (used for lazy-loaded bodies).
function renderList({ state, results, listId, cardHTML, cardClass, nameClass, emptyNoun, labelPlural, rerender, onOpen }){
  const listEl = document.getElementById(listId);
  if(results.length === 0){
    listEl.innerHTML = emptyStateHTML(`No ${emptyNoun} found`);
    return;
  }
  const shown = paginate(state, results);
  listEl.innerHTML = shown.map(cardHTML).join('') + showMoreButtonHTML(results, state, labelPlural);
  wireCardToggle(listEl, state, cardClass, nameClass, onOpen);
  if(onOpen){
    listEl.querySelectorAll('.' + cardClass + '.open').forEach(card => onOpen(+card.dataset.idx, card));
  }
  wireShowMore(listEl, {
    onLoadMore: () => { state.visibleCount += PAGE_SIZE; rerender(); },
    onShowAll: () => { state.visibleCount = results.length; rerender(); }
  });
}

// Mobile filters collapse toggle (desktop always shows filters via CSS).
function initMobileFiltersCollapse(){
  const filtersInner = document.getElementById('filtersInner');
  const filtersSummary = document.getElementById('filtersSummary');
  function isMobile(){ return window.matchMedia('(max-width:900px)').matches; }
  if(isMobile()) filtersInner.classList.add('collapsed');
  filtersSummary.addEventListener('click', (e)=>{
    if(e.target.closest('#clearAll')) return;
    filtersInner.classList.toggle('collapsed');
    filtersSummary.classList.toggle('open');
  });
  window.addEventListener('resize', ()=>{
    if(!isMobile()){
      filtersInner.classList.remove('collapsed');
    }
  });
}

// Wires a text input + its "has-query" wrapper + clear icon to a query
// setter and a re-render. Returns the sync function so callers (e.g. a
// "clear all" button) can re-sync the clear-icon visibility manually.
function wireSearchInput({inputEl, wrapEl, clearIconEl, onQuery, render}){
  // short pause after typing stops, so fast typing doesn't lag
  const debouncedRender = debounce(render);
  function syncClearIcon(){
    wrapEl.classList.toggle('has-query', inputEl.value.length > 0);
  }
  inputEl.addEventListener('input', e=>{
    // onQuery + syncClearIcon stay immediate so the box itself feels
    // instant (clear-icon, styling); only the actual filter/render is
    // debounced, since that's the expensive part on a big list.
    onQuery(e.target.value.trim().toLowerCase());
    syncClearIcon();
    debouncedRender();
  });
  clearIconEl.addEventListener('click', ()=>{
    inputEl.value = '';
    onQuery('');
    syncClearIcon();
    inputEl.focus();
    render(); // explicit clear click -> render right away, no debounce
  });
  return syncClearIcon;
}

// Wires the single-button theme toggle (a round swatch button that opens a
// small popup of Gold/Blue/Green/Orange choices). Call once per page after
// Call once after [data-theme-toggle] exists in the DOM. onThemeChange (optional) fires after each
// theme switch, e.g. index.html uses it to also swap the hero image.
function initThemeToggle(onThemeChange){
  const wrap = document.getElementById('themeToggle');
  if(!wrap) return;
  const btn = document.getElementById('themeToggleBtn');
  const popup = document.getElementById('themeTogglePopup');
  const swatches = popup.querySelectorAll('[data-theme-choice]');

  function openPopup(){
    popup.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
  }
  function closePopup(){
    popup.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  }

  function applyTheme(theme){
    if (theme === 'gold') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
    swatches.forEach(s => s.classList.toggle('active', s.dataset.themeChoice === theme));
    if (onThemeChange) onThemeChange(theme);
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (popup.hidden) openPopup(); else closePopup();
  });

  swatches.forEach(s => {
    s.addEventListener('click', () => {
      const theme = s.dataset.themeChoice;
      localStorage.setItem('theme', theme);
      applyTheme(theme);
      closePopup();
      btn.focus();
    });
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) closePopup();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePopup();
  });

  const savedTheme = localStorage.getItem('theme') || 'gold';
  applyTheme(savedTheme);
}