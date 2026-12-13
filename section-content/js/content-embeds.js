// Resolves content embeds: { page, path } references to a section of another
// template-structured page. Shared by the browser (window.ContentEmbeds) and
// the build (require), so a broken reference fails the build with the same
// rules the page uses to display it.
//
//   { "page": "combat", "path": ["Combat Actions", "Counterspell"] }
//
// path[0] is a top-level page_name, then any number of sub_page_name steps,
// then section names (nested "sections") down to the embedded one. A path
// that ends on a page or sub-page embeds that whole entry.
(function(root){
  function resolveEmbed(pageData, ref){
    if (!ref || typeof ref.page !== 'string' || !Array.isArray(ref.path) || !ref.path.length) {
      throw new Error('An embed needs a "page" id and a non-empty "path" array.');
    }
    const label = `${ref.page} › ${ref.path.join(' › ')}`;
    const data = pageData[ref.page];
    if (!data || !Array.isArray(data.pages)) {
      throw new Error(`Embed "${label}": page "${ref.page}" has no template data.`);
    }

    let pageNode = data.pages.find(page => page.page_name === ref.path[0]);
    if (!pageNode) throw new Error(`Embed "${label}": no page named "${ref.path[0]}".`);
    let step = 1;
    while (step < ref.path.length) {
      const subPage = (pageNode.sub_pages || []).find(sub => sub.sub_page_name === ref.path[step]);
      if (!subPage) break;
      pageNode = subPage;
      step++;
    }

    let node = pageNode;
    while (step < ref.path.length) {
      const section = (node.sections || []).find(item => item.name === ref.path[step]);
      if (!section) throw new Error(`Embed "${label}": no section or sub-page named "${ref.path[step]}".`);
      node = section;
      step++;
    }
    return { node, pageNode };
  }

  // Every embed reference found anywhere in a page's data, with where it sits.
  function collectEmbeds(value, where = ''){
    const found = [];
    (function walk(item, at){
      if (Array.isArray(item)) return item.forEach((child, i) => walk(child, `${at}[${i}]`));
      if (!item || typeof item !== 'object') return;
      if (Array.isArray(item.embeds)) {
        const name = item.name || item.page_name || item.sub_page_name || at;
        item.embeds.forEach(ref => found.push({ ref, where: name }));
      }
      Object.entries(item).forEach(([key, child]) => { if (key !== 'embeds') walk(child, `${at}.${key}`); });
    })(value, where);
    return found;
  }

  const api = { resolveEmbed, collectEmbeds };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ContentEmbeds = api;
})(this);
