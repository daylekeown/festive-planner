import { html, useState } from '../vendor/preact-htm.js';
import { Page, Section, Empty, Field, Input, Check, Badge, Icon, openSheet, closeSheet, SheetHeader, toast, go, confirmAction, moneyInputValue } from '../ui.js';
import { all, get, put, update, remove, people, personName, settings, deletePerson } from '../data.js';
import { GIFT_STATUSES, GIFT_STATUS_LABEL } from '../reminders.js';
import { dueLabel, money, fmtDate, todayStr } from '../util.js';

const OCCASIONS = ['Christmas', 'Birthday', 'Anniversary', 'Wedding', 'New baby', 'Thank you', 'Other'];

function yearOf(x) {
  return Number((x.dueDate || x.createdAt || todayStr()).slice(0, 4));
}

// ---------- shared form bits ----------

function PersonPicker({ personId, newName, onPick, onNewName }) {
  const list = people();
  const isNew = personId === '__new' || (!list.length && personId == null);
  return html`<div>
    <${Field} label="Who for">
      <select value=${isNew ? '__new' : personId || ''} onChange=${(e) => onPick(e.target.value)}>
        <option value="" disabled>Choose…</option>
        ${list.map((p) => html`<option value=${p.id}>${p.name}</option>`)}
        <option value="__new">＋ Someone new…</option>
      </select>
    </${Field}>
    ${isNew ? html`<${Field} label="Their name"><${Input} value=${newName} onInput=${onNewName} placeholder="e.g. Mum, Aunty Jo" autoFocus /></${Field}>` : null}
  </div>`;
}

function resolvePerson(f) {
  if (f.personId && f.personId !== '__new') return f.personId;
  const name = (f.newName || '').trim();
  if (!name) return null;
  const existing = people().find((p) => p.name.toLowerCase() === name.toLowerCase());
  return existing ? existing.id : put('person', { name, address: '', notes: '', createdAt: new Date().toISOString() });
}

// ---------- gift form ----------

export function editGift(gift = {}) {
  openSheet(() => html`<${GiftForm} gift=${gift} />`);
}

function GiftForm({ gift }) {
  const isNew = !gift.id;
  const [f, setF] = useState({
    personId: gift.personId ?? (people().length ? '' : '__new'),
    newName: '',
    idea: gift.idea || '',
    price: gift.price ?? '',
    dueDate: gift.dueDate || '',
    occasion: gift.occasion || 'Christmas',
    link: gift.link || '',
    status: gift.status || 'idea',
    notes: gift.notes || '',
  });
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const save = () => {
    const personId = resolvePerson(f);
    if (!personId) return toast('Choose who the gift is for');
    const data = { personId, idea: f.idea.trim(), price: moneyInputValue(f.price), dueDate: f.dueDate || null, occasion: f.occasion, link: f.link.trim(), status: f.status, notes: f.notes };
    if (isNew) put('gift', { ...data, createdAt: new Date().toISOString() });
    else update(gift.id, data);
    closeSheet();
    toast(isNew ? 'Gift added' : 'Saved');
  };
  return html`<${SheetHeader} title=${isNew ? 'Add gift' : 'Edit gift'} onSave=${save} />
    <div class="sheet-body">
      <${PersonPicker} personId=${f.personId} newName=${f.newName} onPick=${set('personId')} onNewName=${set('newName')} />
      <${Field} label="Gift (or idea)"><${Input} value=${f.idea} onInput=${set('idea')} placeholder="e.g. Book, perfume, voucher" /></${Field}>
      <div class="grid2">
        <${Field} label="Price (NZD)"><${Input} value=${f.price} onInput=${set('price')} inputmode="decimal" placeholder="0.00" /></${Field}>
        <${Field} label="Occasion">
          <select value=${f.occasion} onChange=${(e) => set('occasion')(e.target.value)}>${OCCASIONS.map((o) => html`<option>${o}</option>`)}</select>
        </${Field}>
      </div>
      <${Field} label="Buy by" hint="Reminders start a week before this date and repeat daily until it's marked bought.">
        <${Input} type="date" value=${f.dueDate} onInput=${set('dueDate')} />
      </${Field}>
      <${Field} label="Status">
        <div class="seg">${GIFT_STATUSES.map((s) => html`<button type="button" class=${f.status === s ? 'on' : ''} onClick=${() => set('status')(s)}>${GIFT_STATUS_LABEL[s]}</button>`)}</div>
      </${Field}>
      <${Field} label="Link (optional)"><${Input} value=${f.link} onInput=${set('link')} type="url" placeholder="https://…" /></${Field}>
      <${Field} label="Notes"><textarea rows="2" value=${f.notes} onInput=${(e) => set('notes')(e.target.value)} placeholder="Size, colour, where to buy…"></textarea></${Field}>
      ${!isNew ? html`<button class="btn danger wide" onClick=${() => { if (confirmAction('Delete this gift?')) { remove(gift.id); closeSheet(); toast('Gift deleted'); } }}>Delete gift</button>` : null}
    </div>`;
}

function cycleStatus(g) {
  const i = GIFT_STATUSES.indexOf(g.status || 'idea');
  const next = GIFT_STATUSES[(i + 1) % GIFT_STATUSES.length];
  update(g.id, { status: next });
  toast(`Marked ${GIFT_STATUS_LABEL[next].toLowerCase()}`);
}

export function GiftRow({ g, showPerson }) {
  const st = g.status || 'idea';
  const d = dueLabel(g.dueDate);
  return html`<div class="row" onClick=${() => editGift(g)}>
    <div class="row-main">
      <div class="row-title">${showPerson ? html`<b>${personName(g.personId)}</b> · ` : null}${g.idea || html`<i class="muted">No idea yet</i>`}</div>
      <div class="row-sub">
        ${g.price != null ? money(g.price) : null}${g.occasion && g.occasion !== 'Christmas' ? ` · ${g.occasion}` : ''}
        ${st === 'idea' && g.dueDate ? html` <${Badge} level=${d.level}>${d.text}</${Badge}>` : g.dueDate ? html` <span class="muted">· ${fmtDate(g.dueDate)}</span>` : null}
        ${g.link ? html` <a class="inline-link" href=${g.link} target="_blank" rel="noopener" onClick=${(e) => e.stopPropagation()}>link ↗</a>` : null}
      </div>
    </div>
    <button class=${'status s-' + st} onClick=${(e) => { e.stopPropagation(); cycleStatus(g); }} title="Tap to change status">${GIFT_STATUS_LABEL[st]}</button>
  </div>`;
}

// ---------- card form ----------

export function editCard(card = {}) {
  openSheet(() => html`<${CardForm} card=${card} />`);
}

function CardForm({ card }) {
  const isNew = !card.id;
  const [f, setF] = useState({
    personId: card.personId ?? (people().length ? '' : '__new'),
    newName: '',
    dueDate: card.dueDate || '',
    occasion: card.occasion || 'Christmas',
    sent: !!card.sent,
    received: !!card.received,
    notes: card.notes || '',
  });
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const save = () => {
    const personId = resolvePerson(f);
    if (!personId) return toast('Choose who the card is for');
    const data = { personId, dueDate: f.dueDate || null, occasion: f.occasion, sent: f.sent, received: f.received, notes: f.notes };
    if (isNew) put('card', { ...data, createdAt: new Date().toISOString() });
    else update(card.id, data);
    closeSheet();
    toast(isNew ? 'Card added' : 'Saved');
  };
  const p = f.personId && f.personId !== '__new' ? get(f.personId) : null;
  return html`<${SheetHeader} title=${isNew ? 'Add card' : 'Edit card'} onSave=${save} />
    <div class="sheet-body">
      <${PersonPicker} personId=${f.personId} newName=${f.newName} onPick=${set('personId')} onNewName=${set('newName')} />
      ${p && p.address ? html`<div class="note">📮 ${p.address}</div>` : null}
      <div class="grid2">
        <${Field} label="Send by"><${Input} type="date" value=${f.dueDate} onInput=${set('dueDate')} /></${Field}>
        <${Field} label="Occasion"><select value=${f.occasion} onChange=${(e) => set('occasion')(e.target.value)}>${OCCASIONS.map((o) => html`<option>${o}</option>`)}</select></${Field}>
      </div>
      <p class="hint">Reminders start a week before and repeat daily until it's marked sent.</p>
      <${Check} checked=${f.sent} onChange=${set('sent')} label="Sent" />
      <${Check} checked=${f.received} onChange=${set('received')} label="We got one from them" />
      <${Field} label="Notes"><textarea rows="2" value=${f.notes} onInput=${(e) => set('notes')(e.target.value)}></textarea></${Field}>
      ${!isNew ? html`<button class="btn danger wide" onClick=${() => { if (confirmAction('Delete this card?')) { remove(card.id); closeSheet(); } }}>Delete card</button>` : null}
    </div>`;
}

function BulkCards() {
  const [dueDate, setDue] = useState('');
  const [occasion, setOcc] = useState('Christmas');
  const open = new Set(all('card').filter((c) => !c.sent).map((c) => c.personId));
  const targets = people().filter((p) => !open.has(p.id));
  const save = () => {
    for (const p of targets) put('card', { personId: p.id, dueDate: dueDate || null, occasion, sent: false, received: false, createdAt: new Date().toISOString() });
    closeSheet();
    toast(`${targets.length} card${targets.length === 1 ? '' : 's'} added`);
  };
  return html`<${SheetHeader} title="Cards for everyone" onSave=${save} saveLabel="Add" disabled=${!targets.length} />
    <div class="sheet-body">
      <p>Adds a card for each person in your list who doesn't already have one waiting to be sent.</p>
      <p class="muted">${targets.length ? targets.map((p) => p.name).join(', ') : 'Everyone already has a card on the list.'}</p>
      <div class="grid2">
        <${Field} label="Send by"><${Input} type="date" value=${dueDate} onInput=${setDue} /></${Field}>
        <${Field} label="Occasion"><select value=${occasion} onChange=${(e) => setOcc(e.target.value)}>${OCCASIONS.map((o) => html`<option>${o}</option>`)}</select></${Field}>
      </div>
    </div>`;
}

export function CardRow({ c }) {
  const d = dueLabel(c.dueDate);
  return html`<div class="row">
    <${Check} checked=${c.sent} onChange=${(v) => { update(c.id, { sent: v }); if (v) toast('Card marked sent ✉️'); }} />
    <div class="row-main" onClick=${() => editCard(c)}>
      <div class="row-title">${personName(c.personId)}${c.occasion && c.occasion !== 'Christmas' ? html` <span class="muted">· ${c.occasion}</span>` : null}</div>
      <div class="row-sub">
        ${c.sent ? html`<span class="muted">Sent</span>` : c.dueDate ? html`<${Badge} level=${d.level}>${d.text}</${Badge}>` : html`<span class="muted">No send-by date</span>`}
      </div>
    </div>
    <button class=${'chip' + (c.received ? ' on' : '')} onClick=${() => update(c.id, { received: !c.received })} title="Did we receive one?">${c.received ? '📬 Got one' : 'Got one?'}</button>
  </div>`;
}

// ---------- person form ----------

export function editPerson(p = {}) {
  openSheet(() => html`<${PersonForm} p=${p} />`);
}

function PersonForm({ p }) {
  const isNew = !p.id;
  const [f, setF] = useState({ name: p.name || '', address: p.address || '', notes: p.notes || '', budget: p.budget ?? '' });
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const save = () => {
    if (!f.name.trim()) return toast('Add a name');
    const data = { name: f.name.trim(), address: f.address.trim(), notes: f.notes, budget: moneyInputValue(f.budget) };
    if (isNew) put('person', { ...data, createdAt: new Date().toISOString() });
    else update(p.id, data);
    closeSheet();
  };
  return html`<${SheetHeader} title=${isNew ? 'Add person' : 'Edit person'} onSave=${save} />
    <div class="sheet-body">
      <${Field} label="Name"><${Input} value=${f.name} onInput=${set('name')} autoFocus=${isNew} /></${Field}>
      <${Field} label="Postal address (for cards)"><textarea rows="3" value=${f.address} onInput=${(e) => set('address')(e.target.value)}></textarea></${Field}>
      <${Field} label="Gift budget per occasion (optional)"><${Input} value=${f.budget} onInput=${set('budget')} inputmode="decimal" placeholder="e.g. 50" /></${Field}>
      <${Field} label="Notes" hint="Likes, sizes, allergies, things they've mentioned…"><textarea rows="3" value=${f.notes} onInput=${(e) => set('notes')(e.target.value)}></textarea></${Field}>
    </div>`;
}

// ---------- screens ----------

export function GiftsScreen({ tab = 'gifts' }) {
  const tabs = [['gifts', '🎁 Gifts'], ['cards', '✉️ Cards'], ['people', '👥 People']];
  const add = tab === 'cards' ? () => editCard() : tab === 'people' ? () => editPerson() : () => editGift();
  return html`<${Page} title="Gifts & cards" action=${html`<button class="icon-btn" aria-label="Add" onClick=${add}>${Icon.plus}</button>`}>
    <div class="seg big">${tabs.map(([k, l]) => html`<button class=${tab === k ? 'on' : ''} onClick=${() => go(k === 'gifts' ? 'gifts' : 'gifts/' + k)}>${l}</button>`)}</div>
    ${tab === 'gifts' ? html`<${GiftsTab} />` : tab === 'cards' ? html`<${CardsTab} />` : html`<${PeopleTab} />`}
  </${Page}>`;
}

function GiftsTab() {
  const [show, setShow] = useState('active');
  const year = Number(todayStr().slice(0, 4));
  const gifts = all('gift');
  const thisYear = gifts.filter((g) => yearOf(g) === year);
  const planned = thisYear.reduce((s, g) => s + (Number(g.price) || 0), 0);
  const spent = thisYear.filter((g) => (g.status || 'idea') !== 'idea').reduce((s, g) => s + (Number(g.price) || 0), 0);
  const budget = settings().giftBudget;
  const toBuy = gifts.filter((g) => (g.status || 'idea') === 'idea').length;

  const list = gifts.filter((g) => (show === 'active' ? (g.status || 'idea') !== 'given' : g.status === 'given'));
  const byPerson = new Map();
  for (const g of list) {
    if (!byPerson.has(g.personId)) byPerson.set(g.personId, []);
    byPerson.get(g.personId).push(g);
  }
  const groups = [...byPerson.entries()].map(([pid, gs]) => ({ pid, name: personName(pid), gs: gs.sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9')) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return html`
    <div class="stats">
      <div><b>${toBuy}</b><span>to buy</span></div>
      <div><b>${money(spent)}</b><span>bought ${year}</span></div>
      <div><b>${money(planned)}</b><span>${budget ? `of ${money(budget)} budget` : `planned ${year}`}</span></div>
    </div>
    ${budget && planned > budget ? html`<div class="note warn">You're ${money(planned - budget)} over your gift budget.</div>` : null}
    <div class="seg small">
      <button class=${show === 'active' ? 'on' : ''} onClick=${() => setShow('active')}>Current</button>
      <button class=${show === 'given' ? 'on' : ''} onClick=${() => setShow('given')}>Given (history)</button>
    </div>
    ${groups.length ? groups.map(({ pid, name, gs }) => {
      const p = get(pid);
      const tot = gs.reduce((s, g) => s + (Number(g.price) || 0), 0);
      return html`<${Section} title=${html`<a onClick=${() => go('person/' + pid)}>${name}</a>`} right=${html`<span class="muted">${money(tot)}${p && p.budget ? ` / ${money(p.budget)}` : ''}</span>`}>
        <div class="list">${gs.map((g) => html`<${GiftRow} g=${g} />`)}</div>
        ${show === 'active' ? html`<button class="btn ghost small" onClick=${() => editGift({ personId: pid })}>＋ Another for ${name}</button>` : null}
      </${Section}>`;
    }) : html`<${Empty} icon="🎁" text=${show === 'active' ? 'No gifts on the list yet.' : 'Nothing marked as given yet.'}>
      ${show === 'active' ? html`<button class="btn" onClick=${() => editGift()}>Add a gift</button>` : null}
    </${Empty}>`}
    <p class="hint center">Tap the status button to move a gift along: To buy → Bought → Wrapped → Given.</p>`;
}

function CardsTab() {
  const [show, setShow] = useState('tosend');
  const cards = all('card');
  const toSend = cards.filter((c) => !c.sent).sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9'));
  const sent = cards.filter((c) => c.sent).sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));
  const owe = cards.filter((c) => c.received && !c.sent);
  const list = show === 'tosend' ? toSend : sent;
  return html`
    <div class="stats">
      <div><b>${toSend.length}</b><span>to send</span></div>
      <div><b>${sent.length}</b><span>sent</span></div>
      <div><b>${cards.filter((c) => c.received).length}</b><span>received</span></div>
    </div>
    ${owe.length ? html`<div class="note">📬 We got a card from <b>${owe.map((c) => personName(c.personId)).join(', ')}</b> but haven't sent ours yet.</div>` : null}
    <div class="seg small">
      <button class=${show === 'tosend' ? 'on' : ''} onClick=${() => setShow('tosend')}>To send</button>
      <button class=${show === 'sent' ? 'on' : ''} onClick=${() => setShow('sent')}>Sent</button>
    </div>
    ${list.length ? html`<div class="list">${list.map((c) => html`<${CardRow} c=${c} />`)}</div>`
      : html`<${Empty} icon="✉️" text=${show === 'tosend' ? 'No cards waiting to be sent.' : 'No cards sent yet.'} />`}
    <div class="btn-row">
      <button class="btn" onClick=${() => editCard()}>＋ Add card</button>
      <button class="btn ghost" onClick=${() => openSheet(() => html`<${BulkCards} />`)}>Cards for everyone</button>
    </div>`;
}

function PeopleTab() {
  const list = people();
  const gifts = all('gift');
  const cards = all('card');
  return html`${list.length ? html`<div class="list">${list.map((p) => {
    const g = gifts.filter((x) => x.personId === p.id && (x.status || 'idea') !== 'given').length;
    const c = cards.filter((x) => x.personId === p.id && !x.sent).length;
    return html`<div class="row" onClick=${() => go('person/' + p.id)}>
      <div class="avatar">${(p.name || '?').slice(0, 1).toUpperCase()}</div>
      <div class="row-main"><div class="row-title">${p.name}</div>
        <div class="row-sub">${[g ? `${g} gift${g > 1 ? 's' : ''}` : null, c ? `${c} card${c > 1 ? 's' : ''} to send` : null, p.address ? '📮' : null].filter(Boolean).join(' · ') || html`<span class="muted">Nothing on the list</span>`}</div>
      </div>
      <span class="chev">${Icon.chevron}</span>
    </div>`;
  })}</div>` : html`<${Empty} icon="👥" text="Add the people you buy gifts for or send cards to." />`}
  <button class="btn wide" onClick=${() => editPerson()}>＋ Add person</button>`;
}

export function PersonScreen({ id }) {
  const p = get(id);
  if (!p) return html`<${Page} title="Not found" backTo="gifts/people"><${Empty} text="This person was removed." /></${Page}>`;
  const gifts = all('gift').filter((g) => g.personId === id).sort((a, b) => (b.dueDate || b.createdAt || '').localeCompare(a.dueDate || a.createdAt || ''));
  const cards = all('card').filter((c) => c.personId === id).sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));
  const byYear = new Map();
  for (const g of gifts) { const y = yearOf(g); if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(g); }
  return html`<${Page} title=${p.name} backTo="gifts/people" action=${html`<button class="icon-btn" aria-label="Edit" onClick=${() => editPerson(p)}>${Icon.edit}</button>`}>
    ${p.address || p.notes || p.budget ? html`<div class="card">
      ${p.address ? html`<div class="kv"><span>Address</span><div class="pre">${p.address}</div></div>` : null}
      ${p.budget ? html`<div class="kv"><span>Budget</span><div>${money(p.budget)}</div></div>` : null}
      ${p.notes ? html`<div class="kv"><span>Notes</span><div class="pre">${p.notes}</div></div>` : null}
    </div>` : html`<button class="btn ghost wide" onClick=${() => editPerson(p)}>Add address & notes</button>`}
    <${Section} title="Gifts" right=${html`<button class="link" onClick=${() => editGift({ personId: id })}>＋ Add</button>`}>
      ${gifts.length ? [...byYear.entries()].map(([y, gs]) => html`<div class="year-label">${y}</div><div class="list">${gs.map((g) => html`<${GiftRow} g=${g} />`)}</div>`)
        : html`<p class="muted">No gifts yet.</p>`}
    </${Section}>
    <${Section} title="Cards" right=${html`<button class="link" onClick=${() => editCard({ personId: id })}>＋ Add</button>`}>
      ${cards.length ? html`<div class="list">${cards.map((c) => html`<${CardRow} c=${c} />`)}</div>` : html`<p class="muted">No cards yet.</p>`}
    </${Section}>
    <button class="btn danger wide" onClick=${() => { if (confirmAction(`Delete ${p.name} and all their gifts and cards?`)) { deletePerson(id); go('gifts/people'); } }}>Delete person</button>
  </${Page}>`;
}
