// App-level data helpers on top of the store.
import { all, get, put, update, remove, rawRows } from './store.js';
import { buildBook, DEFAULT_SECTION_ORDER, mealCost, makeIngredient } from './ingredients.js';
import { todayStr, byDate } from './util.js';

export const SETTINGS_ID = 'settings';

export function settings() {
  const s = get(SETTINGS_ID) || {};
  return {
    reminderHour: 8,
    giftBudget: null,
    sectionOrder: DEFAULT_SECTION_ORDER,
    ...s,
  };
}

export function saveSettings(patch) {
  const cur = get(SETTINGS_ID) || {};
  put('settings', { ...cur, ...patch, id: SETTINGS_ID });
}

let bookCache = { sig: null, book: null };
export function book() {
  const custom = all('price');
  const sig = custom.map((c) => c.id + c.price + c.section + c.pack).join('|');
  if (bookCache.sig !== sig) bookCache = { sig, book: buildBook(custom) };
  return bookCache.book;
}

/** Save a price/section/pack change for an ingredient key so it's remembered everywhere. */
export function savePrice(key, patch) {
  const existing = all('price').find((p) => p.key === key);
  if (existing) update(existing.id, patch);
  else put('price', { key, ...patch });
}

export function resetPrice(key) {
  const existing = all('price').find((p) => p.key === key);
  if (existing) remove(existing.id);
}

export function people() {
  return all('person').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}

export function personName(id) {
  const p = id && get(id);
  return p ? p.name : 'Unknown';
}

export function events() {
  return all('event').sort(byDate('date'));
}

export function upcomingEvents(today = todayStr()) {
  return events().filter((e) => !e.date || e.date >= today);
}

export function mealsFor(eventId) {
  return all('meal').filter((m) => (m.eventId || null) === (eventId || null)).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
}

export function eventCost(eventId) {
  const b = book();
  let total = 0, unpriced = 0;
  for (const m of mealsFor(eventId)) {
    const c = mealCost(m, b);
    total += c.total; unpriced += c.unpriced;
  }
  const ev = get(eventId);
  for (const x of (ev && ev.bring) || []) if (x.price) total += Number(x.price) || 0;
  return { total, unpriced };
}

export function newMeal({ name, eventId = null, sourceUrl = '', servings = null, ingredientLines = [], method = [], image = '' }) {
  const b = book();
  const ingredients = ingredientLines.map((l) => l.trim()).filter(Boolean).map((l) => makeIngredient(l, b));
  return put('meal', {
    name: name || 'Untitled dish',
    eventId,
    sourceUrl,
    servings: servings || null,
    makeServings: servings || null,
    ingredients,
    method,
    image,
    notes: '',
    inShopping: true,
    createdAt: new Date().toISOString(),
  });
}

export function deleteEvent(id) {
  for (const m of mealsFor(id)) remove(m.id);
  remove(id);
}

export function deletePerson(id) {
  for (const g of all('gift')) if (g.personId === id) remove(g.id);
  for (const c of all('card')) if (c.personId === id) remove(c.id);
  remove(id);
}

export { all, get, put, update, remove, rawRows };
