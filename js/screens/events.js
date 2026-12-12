import { html, useState } from '../vendor/preact-htm.js';
import { Page, Section, Empty, Field, Input, Check, Icon, openSheet, closeSheet, SheetHeader, toast, go, confirmAction } from '../ui.js';
import { get, put, update, events, mealsFor, eventCost, newMeal, deleteEvent, book } from '../data.js';
import { importRecipe } from '../store.js';
import { mealCost, makeIngredient } from '../ingredients.js';
import { fmtDate, fmtTime, money, todayStr, daysBetween, uid } from '../util.js';

// ---------- event form ----------

export function editEvent(ev = {}) {
  openSheet(() => html`<${EventForm} ev=${ev} />`);
}

function EventForm({ ev }) {
  const isNew = !ev.id;
  const [f, setF] = useState({
    title: ev.title || '', date: ev.date || '', time: ev.time || '', location: ev.location || '',
    host: ev.host || '', guests: ev.guests || '', dietary: ev.dietary || '', notes: ev.notes || '',
  });
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const save = () => {
    if (!f.title.trim()) return toast('Give the event a name');
    if (!f.date) return toast('Pick a date');
    const data = { ...f, title: f.title.trim() };
    if (isNew) {
      const id = put('event', { ...data, bring: [], createdAt: new Date().toISOString() });
      closeSheet();
      go('event/' + id);
    } else {
      update(ev.id, data);
      closeSheet();
    }
  };
  return html`<${SheetHeader} title=${isNew ? 'New event' : 'Edit event'} onSave=${save} />
    <div class="sheet-body">
      <${Field} label="What"><${Input} value=${f.title} onInput=${set('title')} placeholder="e.g. Christmas lunch at Mum's" autoFocus=${isNew} /></${Field}>
      <div class="grid2">
        <${Field} label="Date"><${Input} type="date" value=${f.date} onInput=${set('date')} /></${Field}>
        <${Field} label="Time"><${Input} type="time" value=${f.time} onInput=${set('time')} /></${Field}>
      </div>
      <${Field} label="Where"><${Input} value=${f.location} onInput=${set('location')} placeholder="Address or place" /></${Field}>
      <${Field} label="Host"><${Input} value=${f.host} onInput=${set('host')} /></${Field}>
      <${Field} label="Number of guests"><${Input} value=${f.guests} onInput=${set('guests')} inputmode="numeric" /></${Field}>
      <${Field} label="Dietary needs" hint="Allergies, vegetarians, etc."><${Input} value=${f.dietary} onInput=${set('dietary')} /></${Field}>
      <${Field} label="Notes" hint="What others are bringing, dress code, dish to return…"><textarea rows="3" value=${f.notes} onInput=${(e) => set('notes')(e.target.value)}></textarea></${Field}>
      ${!isNew ? html`<button class="btn danger wide" onClick=${() => { if (confirmAction('Delete this event and its dishes?')) { deleteEvent(ev.id); closeSheet(); go('events'); } }}>Delete event</button>` : null}
    </div>`;
}

// ---------- add dish ----------

export function addDish(eventId = null) {
  openSheet(() => html`<${AddDish} eventId=${eventId} />`);
}

function AddDish({ eventId }) {
  const [mode, setMode] = useState('link');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState(null);
  const [name, setName] = useState('');
  const [servings, setServings] = useState('');
  const [text, setText] = useState('');

  const doImport = async (u = url) => {
    if (!u.trim()) return;
    setBusy(true); setFound(null);
    try {
      const r = await importRecipe(u.trim());
      setFound(r);
      setName(r.title || '');
      setServings(r.servings ? String(r.servings) : '');
      setText((r.ingredients || []).join('\n'));
      if (!r.ingredients || !r.ingredients.length) toast('Couldn\'t find the ingredients on that page — add them below');
    } catch (e) {
      toast(e.message, 4500);
      setFound({ title: '', ingredients: [], error: e.message });
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!name.trim()) return toast('Give the dish a name');
    const id = newMeal({
      name: name.trim(), eventId, sourceUrl: mode === 'link' ? url.trim() : '', servings: Number(servings) || null,
      ingredientLines: text.split('\n'), method: found?.method || [], image: found?.image || '',
    });
    closeSheet();
    go('meal/' + id);
  };

  const showForm = mode === 'manual' || found;
  return html`<${SheetHeader} title="Add a dish" onSave=${showForm ? save : null} />
    <div class="sheet-body">
      <div class="seg">
        <button class=${mode === 'link' ? 'on' : ''} onClick=${() => setMode('link')}>From a link</button>
        <button class=${mode === 'manual' ? 'on' : ''} onClick=${() => setMode('manual')}>Type it in</button>
      </div>
      ${mode === 'link' ? html`
        <${Field} label="Recipe or YouTube link" hint="Paste a link from a recipe website or a YouTube video.">
          <div class="input-row">
            <${Input} value=${url} onInput=${setUrl} type="url" placeholder="https://…" autoFocus />
            <button class="btn" disabled=${busy || !url.trim()} onClick=${() => doImport()}>${busy ? 'Getting…' : 'Import'}</button>
          </div>
        </${Field}>
        ${found && found.links && found.links.length && !(found.ingredients || []).length ? html`<div class="note">
          The video description links to:
          ${found.links.slice(0, 4).map((l) => html`<button class="link block" onClick=${() => { setUrl(l); doImport(l); }}>${l}</button>`)}
        </div>` : null}` : null}
      ${showForm ? html`
        <${Field} label="Dish name"><${Input} value=${name} onInput=${setName} placeholder="e.g. Pavlova" /></${Field}>
        <${Field} label="Recipe serves"><${Input} value=${servings} onInput=${setServings} inputmode="numeric" placeholder="e.g. 8" /></${Field}>
        <${Field} label="Ingredients — one per line" hint="Prices are estimated from these. You can tick what you already have afterwards.">
          <textarea rows="9" value=${text} onInput=${(e) => setText(e.target.value)} placeholder=${'4 egg whites\n1 cup caster sugar\n300ml cream\n2 punnets strawberries'}></textarea>
        </${Field}>` : null}
    </div>`;
}

// ---------- screens ----------

export function EventsScreen() {
  const [showPast, setShowPast] = useState(false);
  const today = todayStr();
  const all = events();
  const upcoming = all.filter((e) => e.date >= today);
  const past = all.filter((e) => e.date < today).reverse();
  const others = mealsFor(null);
  return html`<${Page} title="Events" action=${html`<button class="icon-btn" aria-label="New event" onClick=${() => editEvent()}>${Icon.plus}</button>`}>
    ${upcoming.length ? html`<div class="list cards">${upcoming.map((e) => html`<${EventCard} e=${e} />`)}</div>`
      : html`<${Empty} icon="🎄" text="No upcoming events yet."><button class="btn" onClick=${() => editEvent()}>Add an event</button></${Empty}>`}
    <${Section} title="Dishes not for an event" right=${html`<button class="link" onClick=${() => addDish(null)}>＋ Add</button>`}>
      ${others.length ? html`<div class="list">${others.map((m) => html`<${MealRow} m=${m} />`)}</div>`
        : html`<p class="muted small">For meals at home, e.g. Christmas Day breakfast.</p>`}
    </${Section}>
    ${past.length ? html`<button class="btn ghost wide" onClick=${() => setShowPast(!showPast)}>${showPast ? 'Hide' : 'Show'} past events (${past.length})</button>` : null}
    ${showPast ? html`<div class="list cards past">${past.map((e) => html`<${EventCard} e=${e} />`)}</div>` : null}
  </${Page}>`;
}

export function EventCard({ e }) {
  const meals = mealsFor(e.id);
  const cost = eventCost(e.id);
  const days = daysBetween(todayStr(), e.date);
  const d = new Date(e.date + 'T00:00');
  return html`<div class="event-card" onClick=${() => go('event/' + e.id)}>
    <div class="date-badge"><span>${d.toLocaleDateString('en-NZ', { month: 'short' })}</span><b>${d.getDate()}</b><span>${d.toLocaleDateString('en-NZ', { weekday: 'short' })}</span></div>
    <div class="row-main">
      <div class="row-title">${e.title}</div>
      <div class="row-sub">${[e.time && fmtTime(e.time), e.location].filter(Boolean).join(' · ')}</div>
      ${meals.length || (e.bring || []).length ? html`<div class="row-sub">🍽 ${[...meals.map((m) => m.name), ...(e.bring || []).map((b) => b.text)].join(', ')}</div>` : html`<div class="row-sub muted">Nothing planned to bring yet</div>`}
    </div>
    <div class="right-col">
      ${days >= 0 ? html`<span class="muted small">${days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days} days`}</span>` : null}
      ${cost.total ? html`<b class="small">${money(cost.total)}</b>` : null}
    </div>
  </div>`;
}

export function MealRow({ m }) {
  const c = mealCost(m, book());
  return html`<div class="row" onClick=${() => go('meal/' + m.id)}>
    <div class="row-main">
      <div class="row-title">${m.name}</div>
      <div class="row-sub">${(m.ingredients || []).length} ingredients · est. ${money(c.total)}${c.unpriced ? ` + ${c.unpriced} unpriced` : ''}</div>
    </div>
    ${m.sourceUrl ? html`<a class="icon-btn small" href=${m.sourceUrl} target="_blank" rel="noopener" onClick=${(e) => e.stopPropagation()} aria-label="Open recipe">${Icon.link}</a>` : null}
    <span class="chev">${Icon.chevron}</span>
  </div>`;
}

export function EventScreen({ id }) {
  const e = get(id);
  const [newItem, setNewItem] = useState('');
  if (!e) return html`<${Page} title="Not found" backTo="events"><${Empty} text="This event was removed." /></${Page}>`;
  const meals = mealsFor(id);
  const cost = eventCost(id);
  const bring = e.bring || [];
  const setBring = (list) => update(id, { bring: list });
  const addItem = () => {
    const t = newItem.trim();
    if (!t) return;
    setBring([...bring, { id: uid(), text: t, done: false }]);
    setNewItem('');
  };
  const toShop = (b) => {
    const ing = makeIngredient(b.text, book());
    put('shopitem', { text: b.text, key: ing.key, checked: false, createdAt: new Date().toISOString() });
    toast(`Added “${b.text}” to the shopping list 🛒`);
  };
  const days = daysBetween(todayStr(), e.date);
  return html`<${Page} title=${e.title} sub=${`${fmtDate(e.date)}${e.time ? ' · ' + fmtTime(e.time) : ''}${days >= 0 ? ` · ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}` : ''}`} backTo="events"
    action=${html`<button class="icon-btn" aria-label="Edit event" onClick=${() => editEvent(e)}>${Icon.edit}</button>`}>
    ${e.location || e.host || e.guests || e.dietary || e.notes ? html`<div class="card">
      ${e.location ? html`<div class="kv"><span>Where</span><a href=${'https://maps.google.com/?q=' + encodeURIComponent(e.location)} target="_blank" rel="noopener">${e.location} ↗</a></div>` : null}
      ${e.host ? html`<div class="kv"><span>Host</span><div>${e.host}</div></div>` : null}
      ${e.guests ? html`<div class="kv"><span>Guests</span><div>${e.guests}</div></div>` : null}
      ${e.dietary ? html`<div class="kv"><span>Dietary</span><div>${e.dietary}</div></div>` : null}
      ${e.notes ? html`<div class="kv"><span>Notes</span><div class="pre">${e.notes}</div></div>` : null}
    </div>` : null}

    <${Section} title="What we're making" right=${html`<button class="link" onClick=${() => addDish(id)}>＋ Add dish</button>`}>
      ${meals.length ? html`<div class="list">${meals.map((m) => html`<${MealRow} m=${m} />`)}</div>`
        : html`<button class="btn ghost wide" onClick=${() => addDish(id)}>＋ Add a dish (paste a recipe link)</button>`}
    </${Section}>

    <${Section} title="Also bringing">
      <div class="list">
        ${bring.map((b) => html`<div class="row">
          <${Check} checked=${b.done} onChange=${(v) => setBring(bring.map((x) => (x.id === b.id ? { ...x, done: v } : x)))} />
          <div class=${'row-main' + (b.done ? ' done' : '')}><div class="row-title">${b.text}</div></div>
          <button class="icon-btn small" aria-label="Add to shopping list" title="Add to shopping list" onClick=${() => toShop(b)}>${Icon.cart}</button>
          <button class="icon-btn small" aria-label="Remove" onClick=${() => setBring(bring.filter((x) => x.id !== b.id))}>${Icon.trash}</button>
        </div>`)}
      </div>
      <form class="input-row" onSubmit=${(ev) => { ev.preventDefault(); addItem(); }}>
        <${Input} value=${newItem} onInput=${setNewItem} placeholder="e.g. Bottle of bubbles, chilly bin, dish to return" />
        <button class="btn" type="submit" disabled=${!newItem.trim()}>Add</button>
      </form>
      <p class="hint">Tick items off as you pack them. 🛒 adds an item to the shopping list.</p>
    </${Section}>

    <div class="total-bar">Estimated cost for this event <b>${money(cost.total)}</b>${cost.unpriced ? html`<small>${cost.unpriced} item${cost.unpriced > 1 ? 's' : ''} without a price</small>` : null}</div>
  </${Page}>`;
}

