// Pulls a recipe (title, servings, ingredients, method) out of a web page.
// Most recipe sites publish schema.org "Recipe" data for Google, which is
// what we read first. Plain JavaScript so it can be tested with Node.

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', frac13: '⅓', frac23: '⅔',
  deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', eacute: 'é', egrave: 'è',
  times: '×', frasl: '/', reg: '®', trade: '™', copy: '©', iacute: 'í', ntilde: 'ñ', uuml: 'ü', ouml: 'ö', auml: 'ä',
};

export function decode(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z0-9]+);/gi, (m, n) => (ENTITIES[n.toLowerCase()] ?? m));
}

export function clean(s) {
  return decode(decode(String(s || '')).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function types(node) {
  const t = node && node['@type'];
  return Array.isArray(t) ? t : t ? [t] : [];
}

function findRecipe(node, depth = 0) {
  if (!node || depth > 8) return null;
  if (Array.isArray(node)) {
    for (const n of node) { const r = findRecipe(n, depth + 1); if (r) return r; }
    return null;
  }
  if (typeof node !== 'object') return null;
  if (types(node).some((t) => String(t).toLowerCase() === 'recipe')) return node;
  for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item', 'hasPart']) {
    if (node[key]) { const r = findRecipe(node[key], depth + 1); if (r) return r; }
  }
  return null;
}

function parseJsonLoose(text) {
  const t = text.trim().replace(/^<!--/, '').replace(/-->$/, '').replace(/^\s*\/\/<!\[CDATA\[|\/\/\]\]>\s*$/g, '');
  try { return JSON.parse(t); } catch {}
  try { return JSON.parse(t.replace(/[\u0000-\u001f]+/g, ' ')); } catch {}
  return null;
}

export function servingsFrom(y) {
  if (y == null) return null;
  const list = Array.isArray(y) ? y : [y];
  for (const v of list) {
    const m = String(v).match(/\d+/);
    if (m) return Number(m[0]);
  }
  return null;
}

function flattenSteps(ins, out = []) {
  if (!ins) return out;
  if (typeof ins === 'string') {
    clean(ins).split(/(?<=\.)\s+(?=[A-Z])|\n+/).map((s) => s.trim()).filter(Boolean).forEach((s) => out.push(s));
    return out;
  }
  if (Array.isArray(ins)) { ins.forEach((i) => flattenSteps(i, out)); return out; }
  if (typeof ins === 'object') {
    if (ins.itemListElement) return flattenSteps(ins.itemListElement, out);
    if (ins.text) out.push(clean(ins.text));
    else if (ins.name) out.push(clean(ins.name));
  }
  return out;
}

function meta(html, prop) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*>`, 'i');
  const tag = html.match(re);
  if (!tag) return '';
  const c = tag[0].match(/content=["']([^"']*)["']/i);
  return c ? clean(c[1]) : '';
}

function imageUrl(img) {
  if (!img) return '';
  if (typeof img === 'string') return img;
  if (Array.isArray(img)) return imageUrl(img[0]);
  return img.url || '';
}

export function extractRecipe(html, url) {
  // 1. schema.org JSON-LD
  const blocks = [...html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)];
  for (const b of blocks) {
    const data = parseJsonLoose(b[1]);
    const r = data && findRecipe(data);
    if (r) {
      const ingredients = (r.recipeIngredient || r.ingredients || []);
      const list = (Array.isArray(ingredients) ? ingredients : [ingredients]).map(clean).filter(Boolean);
      return {
        title: clean(r.name) || meta(html, 'og:title'),
        servings: servingsFrom(r.recipeYield),
        ingredients: list,
        method: flattenSteps(r.recipeInstructions).slice(0, 60),
        image: imageUrl(r.image),
        source: url,
        found: list.length > 0,
      };
    }
  }
  // 2. microdata
  const micro = [...html.matchAll(/itemprop=["'](?:recipeIngredient|ingredients)["'][^>]*>([\s\S]*?)<\/(?:li|span|p|div)>/gi)].map((m) => clean(m[1])).filter(Boolean);
  // 3. common recipe plugin markup
  const plugin = micro.length ? micro : [...html.matchAll(/<li[^>]*class=["'][^"']*(?:wprm-recipe-ingredient|ingredient)[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi)].map((m) => clean(m[1])).filter(Boolean);
  const title = meta(html, 'og:title') || clean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]);
  return { title, servings: null, ingredients: plugin.slice(0, 80), method: [], image: meta(html, 'og:image'), source: url, found: plugin.length > 0 };
}

// ---------- YouTube ----------

export function youtubeId(u) {
  try {
    const url = new URL(u);
    const host = url.hostname.replace(/^www\.|^m\./, '');
    if (host === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null;
    if (host.endsWith('youtube.com')) {
      if (url.searchParams.get('v')) return url.searchParams.get('v');
      const m = url.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{6,})/);
      if (m) return m[1];
    }
  } catch {}
  return null;
}

const UNIT_HINT = /\b(\d|½|¼|¾|cups?|tbsp|tsp|tablespoons?|teaspoons?|grams?|g|kg|ml|l|litres?|oz|lb|pinch|cloves?|cans?|tins?)\b/i;

/** Find ingredient lines in a video description. */
export function ingredientsFromText(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim());
  const out = [];
  let start = lines.findIndex((l) => /^[^a-z0-9]*ingredients?\b/i.test(l));
  if (start >= 0) {
    let blanks = 0;
    for (let i = start + 1; i < lines.length; i++) {
      const l = lines[i];
      if (/^[^a-z0-9]*(method|instructions?|directions|steps|how to|preparation|recipe|equipment|music|follow|subscribe|shop|links?)\b/i.test(l) && out.length) break;
      if (!l) { if (++blanks >= 2 && out.length) break; continue; }
      blanks = 0;
      if (/^https?:\/\//.test(l)) continue;
      if (/:$/.test(l) && l.length < 40) continue; // sub-heading like "For the base:"
      out.push(l.replace(/^[-–•*·▪◦●○]\s*/, ''));
      if (out.length >= 60) break;
    }
  }
  if (!out.length) {
    for (const l of lines) {
      if (/^[-–•*·▪◦●○]\s*/.test(l) && UNIT_HINT.test(l)) out.push(l.replace(/^[-–•*·▪◦●○]\s*/, ''));
    }
  }
  return out;
}

export function linksFromText(text) {
  const urls = String(text || '').match(/https?:\/\/[^\s)]+/g) || [];
  return [...new Set(urls)].filter((u) => !/youtube\.com|youtu\.be|instagram|facebook|tiktok|twitter|x\.com|patreon|amzn|amazon|bit\.ly\/subscribe/i.test(u)).slice(0, 6);
}

export function parseYouTubePage(html) {
  let description = '';
  const m = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
  if (m) { try { description = JSON.parse('"' + m[1] + '"'); } catch {} }
  if (!description) description = meta(html, 'og:description') || meta(html, 'description');
  const title = meta(html, 'og:title') || meta(html, 'title') || clean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]).replace(/ - YouTube$/, '');
  return { title, description };
}
