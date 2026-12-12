import { html, useState } from '../vendor/preact-htm.js';
import { Page, Section, Empty, Field, Input, Check, Icon, openSheet, closeSheet, SheetHeader, toast, go, confirmAction, moneyInputValue } from '../ui.js';
import { get, update, remove, events, book, savePrice, resetPrice } from '../data.js';
import { importRecipe } from '../store.js';
import { mealCost, mealFactor, makeIngredient, scaledText, linePrice, lineSection, lookup, SECTION_NAMES } from '../ingredients.js';
import { money, fmtDate } from '../util.js';

/** Sheet to change the price / store section of an ingredient (remembered for next time). */
export function editPriceSheet(key, label, onDone) {
  openSheet(() => html`<${PriceForm} k=${key} label=${label} onDone=${onDone} />`);
}

function PriceForm({ k, label, onDone }) {
  const e = lookup(k, book());
  const [price, setPrice] = useState(e && e.price != null ? String(e.price) : '');
  const [pack, setPack] = useState((e && e.pack) || '');
  const [section, setSection] = useState((e && e.section) || 'Other');
  const save = () => {
    savePrice(k, { price: moneyInputValue(price), pack: pack.trim(), section });
    closeSheet();
    toast('Price saved — used for every recipe');
    onDone && onDone();
  };
  return html`<${SheetHeader} title="Price & aisle" onSave=${save} />
    <div class="sheet-body">
      <p><b>${label || k}</b>${label && label !== k ? html` <span class="muted">(matched as “${k}”)</span>` : null}</p>
      <div class="grid2">
        <${Field} label="Price per pack (NZD)"><${Input} value=${price} onInput=${setPrice} inputmode="decimal" placeholder="0.00" autoFocus /></${Field}>
        <${Field} label="Pack size"><${Input} value=${pack} onInput=${setPack} placeholder="e.g. 500g, each" /></${Field}>
      </div>
      <${Field} label="Supermarket section">
        <select value=${section} onChange=${(ev) => setSection(ev.target.value)}>${SECTION_NAMES.map((s) => html`<option>${s}</option>`)}</select>
      </${Field}>
      <p class="hint">Weights/volumes in recipes are converted into packs where possible (e.g. 450ml cream = 2 × 300ml).</p>
      ${e && e.custom && e.default ? html`<button class="btn ghost wide" onClick=${() => { resetPrice(k); closeSheet(); toast('Back to the starter price'); }}>Reset to starter price (${money(e.default.price)})</button>` : null}
    </div>`;
}

function EditLine({ meal, line }) {
  const [text, setText] = useState(line.text);
  const save = () => {
    const b = book();
    const fresh = makeIngredient(text, b);
    const ingredients = meal.ingredients.map((l) => (l.id === line.id ? { ...fresh, id: line.id, have: line.have } : l));
    update(meal.id, { ingredients });
    closeSheet();
  };
  return html`<${SheetHeader} title="Edit ingredient" onSave=${save} />
    <div class="sheet-body">
      <${Field} label="Ingredient"><${Input} value=${text} onInput=${setText} autoFocus /></${Field}>
      <button class="btn ghost wide" onClick=${() => { closeSheet(); setTimeout(() => editPriceSheet(line.key, line.name), 50); }}>Change price or aisle</button>
      <button class="btn danger wide" onClick=${() => { update(meal.id, { ingredients: meal.ingredients.filter((l) => l.id !== line.id) }); closeSheet(); }}>Remove ingredient</button>
    </div>`;
}

function AddLines({ meal }) {
  const [text, setText] = useState('');
  const save = () => {
    const b = book();
    const add = text.split('\n').map((t) => t.trim()).filter(Boolean).map((t) => makeIngredient(t, b));
    update(meal.id, { ingredients: [...(meal.ingredients || []), ...add] });
    closeSheet();
  };
  return html`<${SheetHeader} title="Add ingredients" onSave=${save} saveLabel="Add" />
    <div class="sheet-body">
      <${Field} label="One per line"><textarea rows="8" value=${text} onInput=${(e) => setText(e.target.value)} placeholder=${'2 cups flour\n250g butter'}></textarea></${Field}>
    </div>`;
}

function EditMeal({ meal }) {
  const [f, setF] = useState({ name: meal.name || '', sourceUrl: meal.sourceUrl || '', eventId: meal.eventId || '', notes: meal.notes || '' });
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const save = () => {
    update(meal.id, { name: f.name.trim() || meal.name, sourceUrl: f.sourceUrl.trim(), eventId: f.eventId || null, notes: f.notes });
    closeSheet();
  };
  return html`<${SheetHeader} title="Edit dish" onSave=${save} />
    <div class="sheet-body">
      <${Field} label="Name"><${Input} value=${f.name} onInput=${set('name')} /></${Field}>
      <${Field} label="For event">
        <select value=${f.eventId} onChange=${(e) => set('eventId')(e.target.value)}>
          <option value="">Not for an event</option>
          ${events().map((e) => html`<option value=${e.id}>${e.title} (${fmtDate(e.date)})</option>`)}
        </select>
      </${Field}>
      <${Field} label="Recipe link"><${Input} value=${f.sourceUrl} onInput=${set('sourceUrl')} type="url" /></${Field}>
      <${Field} label="Notes"><textarea rows="3" value=${f.notes} onInput=${(e) => set('notes')(e.target.value)}></textarea></${Field}>
      <button class="btn danger wide" onClick=${() => { if (confirmAction('Delete this dish?')) { remove(meal.id); closeSheet(); go(meal.eventId ? 'event/' + meal.eventId : 'events'); } }}>Delete dish</button>
    </div>`;
}

export function MealScreen({ id }) {
  const m = get(id);
  const [busy, setBusy] = useState(false);
  const [showMethod, setShowMethod] = useState(false);
  if (!m) return html`<${Page} title="Not found" backTo="events"><${Empty} text="This dish was removed." /></${Page}>`;
  const b = book();
  const cost = mealCost(m, b);
  const factor = mealFactor(m);
  const ev = m.eventId ? get(m.eventId) : null;
  const lines = m.ingredients || [];
  const setLine = (lineId, patch) => update(id, { ingredients: lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l)) });
  const allHave = lines.length && lines.every((l) => l.have);

  const reimport = async () => {
    if (!confirmAction('Replace the ingredients with a fresh copy from the recipe link?')) return;
    setBusy(true);
    try {
      const r = await importRecipe(m.sourceUrl);
      const ingredients = (r.ingredients || []).map((t) => makeIngredient(t, b));
      if (!ingredients.length) throw new Error('No ingredients found on that page.');
      update(id, { ingredients, method: r.method || m.method || [], servings: r.servings || m.servings });
      toast('Ingredients refreshed');
    } catch (e) { toast(e.message, 4000); } finally { setBusy(false); }
  };

  return html`<${Page} title=${m.name} sub=${ev ? `For ${ev.title} · ${fmtDate(ev.date)}` : 'Not linked to an event'} backTo=${m.eventId ? 'event/' + m.eventId : 'events'}
    action=${html`<button class="icon-btn" aria-label="Edit dish" onClick=${() => openSheet(() => html`<${EditMeal} meal=${m} />`)}>${Icon.edit}</button>`}>

    <div class="cost-card">
      <div><span>Estimated cost</span><b>${money(cost.total)}</b></div>
      <div class="small">${cost.have ? html`Already have ${money(cost.have)} worth. ` : null}${cost.unpriced ? html`${cost.unpriced} item${cost.unpriced > 1 ? 's' : ''} without a price — tap one to add it.` : null}</div>
    </div>

    <div class="card">
      <${Check} checked=${m.inShopping !== false} onChange=${(v) => update(id, { inShopping: v })} label="Include in shopping list" />
      <div class="grid2 tight">
        <${Field} label="Recipe serves"><${Input} value=${m.servings || ''} onInput=${(v) => update(id, { servings: Number(v) || null })} inputmode="numeric" placeholder="?" /></${Field}>
        <${Field} label="We're making for"><${Input} value=${m.makeServings || ''} onInput=${(v) => update(id, { makeServings: Number(v) || null })} inputmode="numeric" placeholder="?" /></${Field}>
      </div>
      ${factor !== 1 ? html`<p class="hint">Quantities scaled ×${Math.round(factor * 100) / 100}.</p>` : null}
      ${m.sourceUrl ? html`<div class="btn-row">
        <a class="btn ghost" href=${m.sourceUrl} target="_blank" rel="noopener">${Icon.link} Open recipe</a>
        <button class="btn ghost" disabled=${busy} onClick=${reimport}>${busy ? 'Importing…' : 'Re-import'}</button>
      </div>` : null}
    </div>

    <${Section} title="Ingredients" right=${lines.length ? html`<button class="link" onClick=${() => update(id, { ingredients: lines.map((l) => ({ ...l, have: !allHave })) })}>${allHave ? 'Untick all' : 'Have all'}</button>` : null}>
      <p class="hint">Tick anything you already have at home — it's taken off the cost and the shopping list.</p>
      <div class="list">
        ${lines.map((l) => {
          const p = linePrice(l, b, factor);
          return html`<div class=${'row ing' + (l.have ? ' have' : '')}>
            <${Check} checked=${l.have} onChange=${(v) => setLine(l.id, { have: v })} />
            <div class="row-main" onClick=${() => openSheet(() => html`<${EditLine} meal=${m} line=${l} />`)}>
              <div class="row-title">${scaledText(l, factor)}</div>
              <div class="row-sub">${lineSection(l, b)}${l.have ? ' · have it' : ''}</div>
            </div>
            <button class=${'price-btn' + (p == null ? ' missing' : '')} onClick=${() => editPriceSheet(l.key, l.name)}>${p == null ? '$ ?' : money(p)}</button>
          </div>`;
        })}
      </div>
      ${!lines.length ? html`<p class="muted">No ingredients yet.</p>` : null}
      <button class="btn ghost wide" onClick=${() => openSheet(() => html`<${AddLines} meal=${m} />`)}>＋ Add ingredients</button>
    </${Section}>

    ${(m.method || []).length ? html`<${Section} title="Method" right=${html`<button class="link" onClick=${() => setShowMethod(!showMethod)}>${showMethod ? 'Hide' : 'Show'}</button>`}>
      ${showMethod ? html`<ol class="method">${m.method.map((s) => html`<li>${s}</li>`)}</ol>` : null}
    </${Section}>` : null}

    ${m.notes ? html`<${Section} title="Notes"><div class="card pre">${m.notes}</div></${Section}>` : null}
  </${Page}>`;
}
