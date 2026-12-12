// Ingredient parsing, price matching and shopping-list building.

import { DEFAULT_PRICES, SECTION_CODES, DEFAULT_SECTION_ORDER } from './pricebook.js';
import { uid } from './util.js';

export { DEFAULT_SECTION_ORDER };

// ---------- words ----------

function stem(w) {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && w.endsWith('oes')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

export function tokens(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(stem);
}

const FILLER = new Set(['fresh', 'chopped', 'finely', 'roughly', 'sliced', 'diced', 'large', 'small', 'medium',
  'minced', 'grated', 'crushed', 'peeled', 'to', 'taste', 'for', 'serving', 'of', 'a', 'and', 'or', 'optional',
  'about', 'approx', 'approximately', 'cut', 'into', 'pieces', 'piece', 'plus', 'extra', 'good', 'quality',
  'softened', 'melted', 'room', 'temperature', 'lightly', 'beaten', 'halved', 'quartered', 'drained', 'rinsed',
  'thinly', 'thickly', 'packed', 'heaped', 'level', 'the', 'some', 'few', 'handful', 'juiced', 'zested', 'zest', 'whole']);

/** A short, tidy name for an ingredient line, used as a key when nothing in the price list matches. */
export function cleanName(name) {
  let s = (name || '').toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[,;]/)[0];
  const words = s.replace(/[^a-z0-9 &'-]+/g, ' ').split(/\s+/).filter((w) => w && !FILLER.has(w) && !/^\d/.test(w));
  return words.join(' ').trim() || (name || '').trim().toLowerCase();
}

// ---------- quantity parsing ----------

const UNICODE_FRACTIONS = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875, '⅕': 0.2 };
const UNITS = ['cups', 'cup', 'c', 'tablespoons', 'tablespoon', 'tbsps', 'tbsp', 'tbs', 'tbl', 'T', 'teaspoons', 'teaspoon', 'tsps', 'tsp', 't',
  'grams', 'gram', 'gms', 'gm', 'g', 'kilograms', 'kilogram', 'kgs', 'kg', 'millilitres', 'milliliters', 'millilitre', 'milliliter', 'mls', 'ml',
  'litres', 'liters', 'litre', 'liter', 'l', 'L', 'ounces', 'ounce', 'oz', 'pounds', 'pound', 'lbs', 'lb', 'pinches', 'pinch', 'dashes', 'dash',
  'cloves', 'clove', 'cans', 'can', 'tins', 'tin', 'packets', 'packet', 'pkts', 'pkt', 'packs', 'pack', 'bunches', 'bunch', 'handfuls', 'handful',
  'slices', 'slice', 'sheets', 'sheet', 'sprigs', 'sprig', 'stalks', 'stalk', 'sticks', 'stick', 'jars', 'jar', 'bottles', 'bottle',
  'punnets', 'punnet', 'heads', 'head', 'fillets', 'fillet', 'rashers', 'rasher', 'knobs', 'knob', 'dozen', 'cm', 'inch', 'inches', 'leaves', 'bags', 'bag'];
const UNIT_RE = UNITS.sort((a, b) => b.length - a.length).map((u) => u.replace('.', '\\.')).join('|');
const NUM = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*[.,]?\\d+\\s*[${Object.keys(UNICODE_FRACTIONS).join('')}]?|[${Object.keys(UNICODE_FRACTIONS).join('')}])`;
const LINE_RE = new RegExp(`^\\s*(${NUM})(?:\\s*(?:-|–|to)\\s*(${NUM}))?\\s*(?:x\\s+)?(?:(${UNIT_RE})\\.?(?![a-zA-Z]))?\\s*(?:of\\s+)?(.*)$`);

function numVal(s) {
  if (!s) return null;
  s = s.trim().replace(',', '.');
  let total = 0;
  for (const [ch, v] of Object.entries(UNICODE_FRACTIONS)) {
    if (s.includes(ch)) { total += v; s = s.replace(ch, '').trim(); }
  }
  if (!s) return total;
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return total + Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) return total + Number(frac[1]) / Number(frac[2]);
  const n = parseFloat(s);
  return isNaN(n) ? null : total + n;
}

export function stripBullet(line) {
  return line.replace(/^\s*(?:[-–—•*·▪◦●○✓✔☐□►▸»]|•|▪️?)\s*/, '').trim();
}

export function parseLine(text) {
  const t = stripBullet(text);
  const m = t.match(LINE_RE);
  if (!m) return { qty: null, qtyMax: null, unit: '', name: t };
  const qty = numVal(m[1]);
  if (qty == null) return { qty: null, qtyMax: null, unit: '', name: t };
  return { qty, qtyMax: numVal(m[2]), unit: m[3] || '', name: (m[4] || '').trim() };
}

const NICE = [[0.125, '⅛'], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];
export function fmtQty(n) {
  if (n == null) return '';
  const whole = Math.floor(n + 1e-9);
  const frac = n - whole;
  if (frac < 0.04) return String(whole);
  for (const [v, s] of NICE) if (Math.abs(frac - v) < 0.04) return (whole ? whole : '') + s;
  if (n >= 10) return String(Math.round(n));
  return String(Math.round(n * 10) / 10);
}

/** Text of an ingredient line, scaled by factor. */
export function scaledText(line, factor = 1) {
  if (!factor || factor === 1 || line.qty == null) return line.text;
  const q = fmtQty(line.qty * factor) + (line.qtyMax != null ? '–' + fmtQty(line.qtyMax * factor) : '');
  return `${q}${line.unit ? (/^(g|kg|ml|l|L)$/.test(line.unit) ? '' : ' ') + line.unit : ''} ${line.name}`.trim();
}

// ---------- price book ----------

/**
 * Build the lookup used for matching. customRows are the 'price' items saved
 * in the app ({ key, aliases, section, price, pack }); they override defaults
 * with the same key.
 */
export function buildBook(customRows = []) {
  const entries = new Map();
  DEFAULT_PRICES.forEach(([names, code, price, pack], i) => {
    const list = names.split('|');
    const staple = code.endsWith('*');
    entries.set(list[0], { key: list[0], aliases: list, section: SECTION_CODES[code[0]], price, pack, staple, order: i, custom: false });
  });
  for (const c of customRows) {
    if (!c.key) continue;
    const base = entries.get(c.key);
    entries.set(c.key, {
      key: c.key,
      aliases: base ? base.aliases : [c.key, ...(c.aliases || [])],
      section: c.section || base?.section || 'Other',
      price: c.price ?? base?.price ?? null,
      pack: c.pack ?? base?.pack ?? '',
      staple: base?.staple || false,
      order: base ? base.order : -1, // custom-only entries win ties
      custom: true,
      id: c.id,
      default: base ? { price: base.price, section: base.section, pack: base.pack } : null,
    });
  }
  const matchers = [];
  for (const e of entries.values()) {
    for (const a of e.aliases) {
      const tk = tokens(a);
      if (tk.length) matchers.push({ tk, entry: e });
    }
  }
  return { entries, matchers };
}

export function matchEntry(name, book) {
  const have = new Set(tokens(cleanNameForMatch(name)));
  let best = null;
  for (const m of book.matchers) {
    if (m.tk.length > have.size) continue;
    if (!m.tk.every((t) => have.has(t))) continue;
    if (!best || m.tk.length > best.tk.length || (m.tk.length === best.tk.length && m.entry.order < best.entry.order)) best = m;
  }
  return best ? best.entry : null;
}

function cleanNameForMatch(name) {
  // drop text in brackets and anything after "for serving" style comments
  return (name || '').replace(/\([^)]*\)/g, ' ').split(/,|;| - /)[0];
}

export function lookup(key, book) {
  return book.entries.get(key) || null;
}

/** Turn a line of recipe text into an ingredient object. */
export function makeIngredient(text, book) {
  const clean = stripBullet(text);
  const p = parseLine(clean);
  const tinned = /^(cans?|tins?)$/i.test(p.unit) ? 'tinned ' : '';
  const e = matchEntry(tinned + (p.name || clean), book) || matchEntry(clean, book);
  return {
    id: uid(),
    text: clean,
    qty: p.qty,
    qtyMax: p.qtyMax,
    unit: p.unit,
    name: p.name || clean,
    key: e ? e.key : cleanName(p.name || clean),
    have: e ? !!e.staple : false,
  };
}

// ---------- how many packs a line needs ----------

const MASS = { g: 1, gm: 1, gms: 1, gram: 1, grams: 1, kg: 1000, kgs: 1000, kilogram: 1000, kilograms: 1000 };
const VOL = { ml: 1, mls: 1, millilitre: 1, millilitres: 1, milliliter: 1, milliliters: 1, l: 1000, litre: 1000, litres: 1000, liter: 1000, liters: 1000 };
const COUNT_UNITS = /^(cans?|tins?|punnets?|bunch(es)?|heads?|packets?|pkts?|packs?|bottles?|jars?|bags?|dozen)$/i;
const EACH_PACK = /^(each|cob|bulb|head|bunch|loaf|rack|half\/each|quarter\/each)/i;

function packAmount(pack) {
  const m = (pack || '').match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|l)\b/i);
  if (!m) return null;
  const u = m[2].toLowerCase();
  return { v: parseFloat(m[1]) * (u === 'kg' || u === 'l' ? 1000 : 1), dim: u === 'g' || u === 'kg' ? 'mass' : 'vol' };
}

function lineAmount(line, factor) {
  if (line.qty == null) return null;
  const u = (line.unit || '').toLowerCase();
  if (MASS[u]) return { v: line.qty * factor * MASS[u], dim: 'mass' };
  if (VOL[u]) return { v: line.qty * factor * VOL[u], dim: 'vol' };
  return null;
}

const clampPacks = (n) => Math.max(1, Math.min(24, n));

/** Rough number of packs needed: { kind: 'amount'|'count'|'one', value } */
function need(line, entry, factor) {
  if (!entry || line.qty == null) return { kind: 'one', value: 1 };
  const amt = lineAmount(line, factor);
  const pa = packAmount(entry.pack);
  if (amt && pa && amt.dim === pa.dim) return { kind: 'amount', value: amt.v / pa.v };
  const q = line.qty * factor;
  const u = line.unit || '';
  if (/^dozen$/i.test(entry.pack) && !u) return { kind: 'count', value: q / 12 };
  if (COUNT_UNITS.test(u)) return { kind: 'count', value: q };
  if (!u && EACH_PACK.test(entry.pack)) return { kind: 'count', value: q };
  return { kind: 'one', value: 1 };
}

export function linePacks(line, entry, factor = 1) {
  const n = need(line, entry, factor);
  return clampPacks(Math.ceil(n.value - 0.05));
}

export function linePrice(line, book, factor = 1) {
  const e = lookup(line.key, book);
  if (!e || e.price == null) return null;
  return e.price * linePacks(line, e, factor);
}

export function lineSection(line, book) {
  const e = lookup(line.key, book);
  return (e && e.section) || line.section || 'Other';
}

export function mealCost(meal, book) {
  let total = 0, have = 0, unpriced = 0;
  const f = mealFactor(meal);
  for (const l of meal.ingredients || []) {
    const p = linePrice(l, book, f);
    if (l.have) { have += p || 0; continue; }
    if (p == null) unpriced++;
    else total += p;
  }
  return { total, have, unpriced };
}

export function mealFactor(meal) {
  const s = Number(meal.servings), m = Number(meal.makeServings);
  return s > 0 && m > 0 ? m / s : 1;
}

// ---------- shopping list ----------

/**
 * meals: selected meals; manual: manual shopping items; ticks: Map key -> {checked, packs}
 * Returns [{ section, items: [...] }] in store order, plus totals.
 */
export function buildShoppingList(meals, manual, ticks, book, sectionOrder) {
  const groups = new Map();
  for (const meal of meals) {
    const f = mealFactor(meal);
    for (const l of meal.ingredients || []) {
      if (l.have) continue;
      const key = 'k:' + l.key;
      let g = groups.get(key);
      if (!g) {
        const e = lookup(l.key, book);
        g = { gid: key, key: l.key, label: e ? e.key : l.key, section: lineSection(l, book), unitPrice: e ? e.price : null, pack: e?.pack || '', uses: [], manual: false, entry: e, amount: 0, count: 0 };
        groups.set(key, g);
      }
      const n = need(l, g.entry, f);
      if (n.kind === 'amount') g.amount += n.value;
      else if (n.kind === 'count') g.count += n.value;
      g.uses.push({ mealId: meal.id, lineId: l.id, meal: meal.name, text: scaledText(l, f) });
    }
  }
  for (const m of manual) {
    const e = m.key ? lookup(m.key, book) : null;
    const price = m.price != null && m.price !== '' ? Number(m.price) : (e ? e.price : null);
    groups.set('m:' + m.id, { gid: 'm:' + m.id, id: m.id, key: m.key, label: m.text, section: m.section || (e && e.section) || 'Other', unitPrice: price, pack: e?.pack || '', uses: [], manual: true, checked: !!m.checked, packs: m.packs || 1 });
  }
  let total = 0, remaining = 0, unpriced = 0;
  for (const g of groups.values()) {
    if (!g.manual) {
      const t = ticks.get(g.gid);
      g.checked = !!(t && t.checked);
      g.suggested = clampPacks(Math.ceil(Math.max(g.amount, g.count, 1) - 0.05));
      g.packs = (t && t.packs) || g.suggested;
    }
    g.price = g.unitPrice == null ? null : g.unitPrice * g.packs;
    if (g.price == null) unpriced++;
    else {
      total += g.price;
      if (!g.checked) remaining += g.price;
    }
  }
  const order = [...sectionOrder];
  for (const g of groups.values()) if (!order.includes(g.section)) order.push(g.section);
  const sections = order
    .map((section) => ({ section, items: [...groups.values()].filter((g) => g.section === section).sort((a, b) => a.label.localeCompare(b.label)) }))
    .filter((s) => s.items.length);
  return { sections, total, remaining, unpriced, count: groups.size };
}

export const SECTION_NAMES = Object.values(SECTION_CODES);
