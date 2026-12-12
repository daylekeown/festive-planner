import { html, useState, useEffect } from '../vendor/preact-htm.js';
import { Page, Section, Empty, Icon, openSheet, closeSheet, SheetHeader, toast, go, Badge } from '../ui.js';
import { all, get, update, rawRows, upcomingEvents, personName, settings, book, mealsFor } from '../data.js';
import { activeReminders } from '../reminders.js';
import { pushState } from '../push.js';
import { EventCard, editEvent, addDish } from './events.js';
import { editGift, editCard } from './gifts.js';
import { editTask } from './more.js';
import { todayStr, toDateStr, parseDate, dueLabel, money, fmtDate } from '../util.js';
import { mealCost } from '../ingredients.js';
import { CONFIG } from '../config.js';

export function markDone(r) {
  if (r.kind === 'gift') update(r.id, { status: 'bought' });
  else if (r.kind === 'card') update(r.id, { sent: true });
  else update(r.id, { done: true });
  toast('Done ✓ — no more reminders for that one');
}

function openItem(kind, id) {
  const x = get(id);
  if (!x) return;
  if (kind === 'gift') editGift(x);
  else if (kind === 'card') editCard(x);
  else if (kind === 'task') editTask(x);
  else if (kind === 'event') go('event/' + id);
}

const KIND_ICON = { gift: '🎁', card: '✉️', task: '✅', event: '🎄' };

function AddMenu() {
  const pick = (fn) => { closeSheet(); setTimeout(fn, 60); };
  return html`<${SheetHeader} title="Add" />
    <div class="sheet-body menu">
      <button class="menu-item" onClick=${() => pick(() => editEvent())}>🎄 <span>Event<small>Something you're going to</small></span></button>
      <button class="menu-item" onClick=${() => pick(() => addDish(null))}>🍽 <span>Meal at home<small>Not tied to an event</small></span></button>
      <button class="menu-item" onClick=${() => pick(() => editGift())}>🎁 <span>Gift<small>Someone to buy for</small></span></button>
      <button class="menu-item" onClick=${() => pick(() => editCard())}>✉️ <span>Card<small>Someone to send a card to</small></span></button>
      <button class="menu-item" onClick=${() => pick(() => editTask())}>✅ <span>To-do<small>Anything else with a reminder</small></span></button>
    </div>`;
}

function Calendar({ marks, selected, onSelect }) {
  const today = todayStr();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const startOffset = (first.getDay() + 6) % 7; // Monday first
  const daysIn = new Date(y, m, 0).getDate();
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysIn; d++) cells.push(toDateStr(new Date(y, m - 1, d)));
  while (cells.length % 7) cells.push(null);
  const shift = (n) => { const d = new Date(y, m - 1 + n, 1); setMonth(toDateStr(d).slice(0, 7)); };
  const atStart = month <= today.slice(0, 7);
  return html`<div class="calendar">
    <div class="cal-head">
      <button class="icon-btn small" aria-label="Previous month" disabled=${atStart} onClick=${() => shift(-1)}>${Icon.left}</button>
      <b>${first.toLocaleDateString('en-NZ', { month: 'long', year: 'numeric' })}</b>
      <button class="icon-btn small" aria-label="Next month" onClick=${() => shift(1)}>${Icon.right}</button>
    </div>
    <div class="cal-grid">
      ${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => html`<div class="cal-dow">${d}</div>`)}
      ${cells.map((d) => {
        if (!d) return html`<div class="cal-cell empty"></div>`;
        const mk = marks.get(d) || [];
        const kinds = [...new Set(mk.map((x) => x.kind))];
        const cls = ['cal-cell', d === today ? 'today' : '', d < today ? 'past' : '', d === selected ? 'sel' : '', mk.some((x) => x.kind === 'event') ? 'has-event' : ''].join(' ');
        return html`<button class=${cls} disabled=${d < today} onClick=${() => onSelect(d === selected ? null : d)}>
          <span>${Number(d.slice(8))}</span>
          <span class="dots">${kinds.map((k) => html`<i class=${'dot k-' + k}></i>`)}</span>
        </button>`;
      })}
    </div>
    <div class="cal-legend"><span><i class="dot k-event"></i>Event</span><span><i class="dot k-gift"></i>Gift</span><span><i class="dot k-card"></i>Card</span><span><i class="dot k-task"></i>To-do</span></div>
  </div>`;
}

export function HomeScreen() {
  const today = todayStr();
  const [selected, setSelected] = useState(null);
  const [push, setPush] = useState(null);
  useEffect(() => { pushState().then(setPush); }, []);

  const reminders = activeReminders(rawRows(), today);
  const upcoming = upcomingEvents(today).slice(0, 3);

  // calendar marks
  const marks = new Map();
  const add = (d, x) => { if (!d) return; if (!marks.has(d)) marks.set(d, []); marks.get(d).push(x); };
  for (const e of all('event')) add(e.date, { kind: 'event', id: e.id, title: e.title });
  for (const g of all('gift')) if ((g.status || 'idea') === 'idea') add(g.dueDate, { kind: 'gift', id: g.id, title: `Gift for ${personName(g.personId)}${g.idea ? ': ' + g.idea : ''}` });
  for (const c of all('card')) if (!c.sent) add(c.dueDate, { kind: 'card', id: c.id, title: `Card to ${personName(c.personId)}` });
  for (const t of all('task')) if (!t.done) add(t.dueDate, { kind: 'task', id: t.id, title: t.title });

  // spending snapshot
  const year = today.slice(0, 4);
  const b = book();
  const giftsYear = all('gift').filter((g) => (g.dueDate || g.createdAt || '').startsWith(year));
  const giftTotal = giftsYear.reduce((s, g) => s + (Number(g.price) || 0), 0);
  const foodTotal = upcomingEvents(today).reduce((s, e) => s + mealsFor(e.id).reduce((t, m) => t + mealCost(m, b).total, 0), 0)
    + mealsFor(null).reduce((t, m) => t + mealCost(m, b).total, 0);
  const budget = settings().giftBudget;

  const hello = new Date().toLocaleDateString('en-NZ', { weekday: 'long', day: 'numeric', month: 'long' });
  return html`<${Page} title=${CONFIG.appName || 'Festive Planner'} sub=${hello} action=${html`<button class="icon-btn" aria-label="Add" onClick=${() => openSheet(() => html`<${AddMenu} />`)}>${Icon.plus}</button>`}>
    ${push && push !== 'on' && push !== 'local' && push !== 'unsupported' ? html`<button class="note action" onClick=${() => go('settings')}>
      ${Icon.bell} <span>${push === 'needs-install' ? 'Add this app to your Home Screen to get reminders on your iPhone.' : push === 'denied' ? 'Notifications are blocked on this phone — tap for help.' : 'Turn on daily reminders on this phone.'}</span>
    </button>` : null}

    <${Section} title="Reminders" right=${reminders.length ? html`<span class="muted small">${reminders.length} due within a week</span>` : null}>
      ${reminders.length ? html`<div class="list">${reminders.map((r) => {
        const d = dueLabel(r.due, today);
        return html`<div class="row">
          <span class="kind-icon">${KIND_ICON[r.kind]}</span>
          <div class="row-main" onClick=${() => openItem(r.kind, r.id)}>
            <div class="row-title">${r.title}</div>
            <div class="row-sub"><${Badge} level=${d.level}>${d.text}</${Badge}></div>
          </div>
          <button class="btn small" onClick=${() => markDone(r)}>Done</button>
        </div>`;
      })}</div>` : html`<p class="muted small">Nothing due in the next week. 🎉</p>`}
    </${Section}>

    <${Section} title="Coming up" right=${html`<button class="link" onClick=${() => go('events')}>All events</button>`}>
      ${upcoming.length ? html`<div class="list cards">${upcoming.map((e) => html`<${EventCard} e=${e} />`)}</div>`
        : html`<${Empty} icon="🎄" text="No events yet."><button class="btn" onClick=${() => editEvent()}>Add an event</button></${Empty}>`}
    </${Section}>

    <${Section} title="Calendar">
      <${Calendar} marks=${marks} selected=${selected} onSelect=${setSelected} />
      ${selected ? html`<div class="day-list">
        <div class="year-label">${fmtDate(selected)}</div>
        ${(marks.get(selected) || []).length ? html`<div class="list">${marks.get(selected).map((x) => html`<div class="row" onClick=${() => openItem(x.kind, x.id)}>
          <span class="kind-icon">${KIND_ICON[x.kind]}</span><div class="row-main"><div class="row-title">${x.title}</div></div><span class="chev">${Icon.chevron}</span>
        </div>`)}</div>` : html`<p class="muted small">Nothing on this day.</p>`}
        <button class="btn ghost small" onClick=${() => editEvent({ date: selected })}>＋ Event on this day</button>
      </div>` : null}
    </${Section}>

    <div class="stats">
      <div><b>${money(giftTotal)}</b><span>gifts ${year}${budget ? ` / ${money(budget)}` : ''}</span></div>
      <div><b>${money(foodTotal)}</b><span>food planned</span></div>
      <div><b>${all('card').filter((c) => !c.sent).length}</b><span>cards to send</span></div>
    </div>
  </${Page}>`;
}
