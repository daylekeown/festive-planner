import { html, useState } from '../vendor/preact-htm.js';
import { Page, Section, Empty, Input, Check, Icon, NumberStepper, toast, go, confirmAction, openSheet } from '../ui.js';
import { all, get, put, update, remove, book, settings, events, mealsFor } from '../data.js';
import { buildShoppingList, makeIngredient, mealCost } from '../ingredients.js';
import { editPriceSheet } from './meal.js';
import { addDish } from './events.js';
import { money, fmtDate, todayStr, cap } from '../util.js';

const HIDE_KEY = 'fp.hideTicked';

function tickId(gid) { return 'tick-' + gid.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 80); }

function setTick(gid, patch) {
  const id = tickId(gid);
  const cur = get(id) || { gid };
  put('tick', { ...cur, ...patch, id, gid });
}

export function ShopScreen() {
  const [adding, setAdding] = useState('');
  const [hideTicked, setHide] = useState(localStorage.getItem(HIDE_KEY) === '1');
  const [showMeals, setShowMeals] = useState(true);
  const b = book();
  const today = todayStr();

  // Meals you can choose from: those for upcoming events, plus ones not tied to an event
  const evs = events().filter((e) => e.date >= today);
  const groups = [...evs.map((e) => ({ title: `${e.title} · ${fmtDate(e.date)}`, meals: mealsFor(e.id) })), { title: 'Not for an event', meals: mealsFor(null) }]
    .filter((g) => g.meals.length);
  const choosable = groups.flatMap((g) => g.meals);
  const selected = choosable.filter((m) => m.inShopping !== false);

  const manual = all('shopitem');
  const ticks = new Map(all('tick').map((t) => [t.gid, t]));
  const list = buildShoppingList(selected, manual, ticks, b, settings().sectionOrder);
  const ticked = list.sections.reduce((n, s) => n + s.items.filter((i) => i.checked).length, 0);

  const addManual = () => {
    const t = adding.trim();
    if (!t) return;
    const ing = makeIngredient(t, b);
    put('shopitem', { text: t, key: ing.key, checked: false, createdAt: new Date().toISOString() });
    setAdding('');
  };

  const toggle = (g, v) => {
    if (g.manual) update(g.id, { checked: v });
    else setTick(g.gid, { checked: v });
  };
  const setPacks = (g, n) => {
    if (g.manual) update(g.id, { packs: n });
    else setTick(g.gid, { packs: n });
  };
  const haveIt = (g) => {
    if (g.manual) { remove(g.id); return; }
    // mark the matching lines as "have" in every selected meal
    const byMeal = new Map();
    for (const u of g.uses) { if (!byMeal.has(u.mealId)) byMeal.set(u.mealId, new Set()); byMeal.get(u.mealId).add(u.lineId); }
    for (const [mealId, ids] of byMeal) {
      const m = get(mealId);
      if (m) update(mealId, { ingredients: m.ingredients.map((l) => (ids.has(l.id) ? { ...l, have: true } : l)) });
    }
    toast(`Marked ${g.label} as already at home`);
  };
  const clearTicked = () => {
    if (!confirmAction('Clear ticked items? Items you added by hand are removed; recipe items are unticked.')) return;
    for (const m of manual) if (m.checked) remove(m.id);
    for (const t of all('tick')) remove(t.id);
  };
  const shareList = async () => {
    const text = list.sections.map((s) => `${s.section.toUpperCase()}\n` + s.items.filter((i) => !i.checked).map((i) => `☐ ${cap(i.label)}${i.packs > 1 ? ` ×${i.packs}` : ''}`).join('\n')).join('\n\n');
    try {
      if (navigator.share) await navigator.share({ title: 'Shopping list', text });
      else { await navigator.clipboard.writeText(text); toast('List copied'); }
    } catch {}
  };

  return html`<${Page} title="Shopping" sub=${list.count ? `${list.count - ticked} to get · ${money(list.remaining)} left` : null}
    action=${list.count ? html`<button class="icon-btn" aria-label="Share list" onClick=${shareList}>⇪</button>` : null}>

    <${Section} title="Meals to shop for" right=${html`<button class="link" onClick=${() => setShowMeals(!showMeals)}>${showMeals ? 'Hide' : `Show (${selected.length}/${choosable.length})`}</button>`}>
      ${showMeals ? html`${groups.length ? groups.map((g) => html`<div class="year-label">${g.title}</div>
        <div class="list">${g.meals.map((m) => {
          const c = mealCost(m, b);
          return html`<div class="row">
            <${Check} checked=${m.inShopping !== false} onChange=${(v) => update(m.id, { inShopping: v })} />
            <div class="row-main" onClick=${() => go('meal/' + m.id)}><div class="row-title">${m.name}</div><div class="row-sub">est. ${money(c.total)}</div></div>
          </div>`;
        })}</div>`) : html`<p class="muted small">No dishes yet. Add them to an event, or add a meal at home.</p>`}
        <button class="btn ghost small" onClick=${() => addDish(null)}>＋ Meal at home</button>` : null}
    </${Section}>

    <form class="input-row sticky-add" onSubmit=${(e) => { e.preventDefault(); addManual(); }}>
      <${Input} value=${adding} onInput=${setAdding} placeholder="Add something else…" />
      <button class="btn" type="submit" disabled=${!adding.trim()}>Add</button>
    </form>

    ${list.sections.length ? list.sections.map((s) => {
      const items = hideTicked ? s.items.filter((i) => !i.checked) : [...s.items.filter((i) => !i.checked), ...s.items.filter((i) => i.checked)];
      if (!items.length) return null;
      return html`<${Section} title=${s.section} className="aisle">
        <div class="list">${items.map((g) => html`<div class=${'row shop' + (g.checked ? ' done' : '')}>
          <${Check} checked=${g.checked} onChange=${(v) => toggle(g, v)} />
          <div class="row-main" onClick=${() => toggle(g, !g.checked)}>
            <div class="row-title">${cap(g.label)}${g.pack && !g.manual ? html` <span class="muted small">(${g.pack})</span>` : null}</div>
            ${g.uses.length ? html`<div class="row-sub">${g.uses.map((u) => `${u.text} — ${u.meal}`).join(' · ')}</div>` : null}
          </div>
          <div class="right-col">
            <button class=${'price-btn' + (g.price == null ? ' missing' : '')} onClick=${() => editPriceSheet(g.key || g.label, g.label)}>${g.price == null ? '$ ?' : money(g.price)}</button>
            ${!g.checked ? html`<div class="mini-actions">
              <${NumberStepper} value=${g.packs} onChange=${(n) => setPacks(g, n)} />
              <button class="link small" onClick=${() => haveIt(g)}>${g.manual ? 'Remove' : 'Have it'}</button>
            </div>` : null}
          </div>
        </div>`)}</div>
      </${Section}>`;
    }) : html`<${Empty} icon="🛒" text="The shopping list is empty. Tick some meals above or add items." />`}

    ${list.count ? html`<div class="btn-row">
      <button class="btn ghost" onClick=${() => { const v = !hideTicked; setHide(v); localStorage.setItem(HIDE_KEY, v ? '1' : '0'); }}>${hideTicked ? 'Show ticked' : 'Hide ticked'}</button>
      <button class="btn ghost" disabled=${!ticked} onClick=${clearTicked}>Clear ticked</button>
    </div>
    <div class="total-bar">Estimated total <b>${money(list.total)}</b>
      <small>${money(list.remaining)} still to buy${list.unpriced ? ` · ${list.unpriced} without a price` : ''}. Shared items are counted once, so this can be less than the meal costs added up.</small>
    </div>` : null}
  </${Page}>`;
}
