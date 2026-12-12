import { html, useState, useEffect } from '../vendor/preact-htm.js';
import { Page, Section, Empty, Field, Input, Check, Icon, Badge, openSheet, closeSheet, SheetHeader, toast, go, confirmAction, moneyInputValue } from '../ui.js';
import { all, update, put, remove, settings, saveSettings, book, all as allKind } from '../data.js';
import { getSync, getSession, signOut, cloud, flush, pull } from '../store.js';
import { pushState, enablePush, testNotification, isIOS } from '../push.js';
import { editPriceSheet } from './meal.js';
import { dueLabel, money } from '../util.js';
import { DEFAULT_SECTION_ORDER } from '../ingredients.js';

// ---------- to-dos ----------

export function editTask(t = {}) {
  openSheet(() => html`<${TaskForm} t=${t} />`);
}

function TaskForm({ t }) {
  const isNew = !t.id;
  const [f, setF] = useState({ title: t.title || '', dueDate: t.dueDate || '', notes: t.notes || '', done: !!t.done });
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const save = () => {
    if (!f.title.trim()) return toast('What needs doing?');
    const data = { ...f, title: f.title.trim(), dueDate: f.dueDate || null };
    if (isNew) put('task', { ...data, createdAt: new Date().toISOString() });
    else update(t.id, data);
    closeSheet();
  };
  return html`<${SheetHeader} title=${isNew ? 'New to-do' : 'Edit to-do'} onSave=${save} />
    <div class="sheet-body">
      <${Field} label="What"><${Input} value=${f.title} onInput=${set('title')} placeholder="e.g. Order the ham, book the vet" autoFocus=${isNew} /></${Field}>
      <${Field} label="Due" hint="Reminders start a week before and repeat daily until it's ticked off."><${Input} type="date" value=${f.dueDate} onInput=${set('dueDate')} /></${Field}>
      <${Field} label="Notes"><textarea rows="3" value=${f.notes} onInput=${(e) => set('notes')(e.target.value)}></textarea></${Field}>
      ${!isNew ? html`<${Check} checked=${f.done} onChange=${set('done')} label="Done" />
        <button class="btn danger wide" onClick=${() => { remove(t.id); closeSheet(); }}>Delete</button>` : null}
    </div>`;
}

export function TasksScreen() {
  const [showDone, setShowDone] = useState(false);
  const tasks = all('task').sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9'));
  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);
  const Row = ({ t }) => {
    const d = dueLabel(t.dueDate);
    return html`<div class="row">
      <${Check} checked=${t.done} onChange=${(v) => update(t.id, { done: v })} />
      <div class=${'row-main' + (t.done ? ' done' : '')} onClick=${() => editTask(t)}>
        <div class="row-title">${t.title}</div>
        <div class="row-sub">${t.dueDate && !t.done ? html`<${Badge} level=${d.level}>${d.text}</${Badge}>` : null}</div>
      </div>
    </div>`;
  };
  return html`<${Page} title="To-dos" backTo="more" action=${html`<button class="icon-btn" aria-label="Add" onClick=${() => editTask()}>${Icon.plus}</button>`}>
    ${open.length ? html`<div class="list">${open.map((t) => html`<${Row} t=${t} />`)}</div>`
      : html`<${Empty} icon="✅" text="No to-dos. Add anything with a date — ordering the ham, posting deadlines, birthdays."><button class="btn" onClick=${() => editTask()}>Add a to-do</button></${Empty}>`}
    ${done.length ? html`<button class="btn ghost wide" onClick=${() => setShowDone(!showDone)}>${showDone ? 'Hide' : 'Show'} done (${done.length})</button>` : null}
    ${showDone ? html`<div class="list">${done.map((t) => html`<${Row} t=${t} />`)}</div>` : null}
  </${Page}>`;
}

// ---------- more menu ----------

export function MoreScreen() {
  const s = getSync();
  const sess = getSession();
  const tasks = all('task').filter((t) => !t.done).length;
  return html`<${Page} title="More">
    <div class="list menu-list">
      <button class="row" onClick=${() => go('tasks')}><span class="kind-icon">✅</span><div class="row-main"><div class="row-title">To-dos</div><div class="row-sub">${tasks ? `${tasks} open` : 'Other things to remember'}</div></div><span class="chev">${Icon.chevron}</span></button>
      <button class="row" onClick=${() => go('settings')}><span class="kind-icon">🔔</span><div class="row-main"><div class="row-title">Reminders & settings</div><div class="row-sub">Notifications, budget, store layout</div></div><span class="chev">${Icon.chevron}</span></button>
      <button class="row" onClick=${() => go('prices')}><span class="kind-icon">💲</span><div class="row-main"><div class="row-title">Price list</div><div class="row-sub">Estimated prices & supermarket sections</div></div><span class="chev">${Icon.chevron}</span></button>
    </div>
    <div class="card small">
      ${cloud ? html`
        <div class="kv"><span>Signed in</span><div>${sess ? sess.user.email : '—'}</div></div>
        <div class="kv"><span>Sync</span><div>${s.state === 'ok' ? (s.pending ? `Saving ${s.pending} change${s.pending > 1 ? 's' : ''}…` : 'Up to date ✓') : s.state === 'offline' ? `Offline — ${s.pending} change${s.pending === 1 ? '' : 's'} will sync when you're back online` : 'Connecting…'}</div></div>
        <div class="btn-row">
          <button class="btn ghost small" onClick=${async () => { await flush(); await pull(); toast('Synced'); }}>Sync now</button>
          <button class="btn ghost small" onClick=${async () => { if (confirmAction('Sign out on this phone?')) await signOut(); }}>Sign out</button>
        </div>` : html`<div class="note warn">Running in local-only mode: data is saved on this device only. Finish the setup (see SETUP.md) to share with each other.</div>`}
    </div>
    <p class="hint center">Festive Planner · <a onClick=${() => location.reload()}>Check for updates</a></p>
  </${Page}>`;
}

// ---------- settings ----------

function PushCard() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState(localStorage.getItem('fp.deviceLabel') || '');
  const refresh = () => pushState().then(setState);
  useEffect(() => { refresh(); }, []);
  const enable = async () => {
    setBusy(true);
    try {
      localStorage.setItem('fp.deviceLabel', label);
      await enablePush(label || (isIOS() ? 'iPhone' : 'Android'));
      toast('Reminders are on for this phone 🔔');
    } catch (e) { toast(e.message, 5000); }
    setBusy(false);
    refresh();
  };
  return html`<div class="card">
    <h3 class="card-title">${Icon.bell} Reminders on this phone</h3>
    ${state === null ? html`<p class="muted">Checking…</p>` : null}
    ${state === 'local' ? html`<p class="muted">Phone reminders need the online setup (see SETUP.md).</p>` : null}
    ${state === 'needs-install' ? html`<div>
      <p>To get reminders on iPhone, add the app to your Home Screen first:</p>
      <ol class="steps"><li>Tap the <b>Share</b> button in Safari (square with an arrow).</li><li>Choose <b>Add to Home Screen</b>.</li><li>Open the app from the new icon and come back here.</li></ol>
      <p class="hint">Needs iOS 16.4 or newer.</p></div>` : null}
    ${state === 'unsupported' ? html`<p>This browser can't do notifications. On Android use Chrome; on iPhone add the app to your Home Screen from Safari.</p>` : null}
    ${state === 'denied' ? html`<p>Notifications are blocked for this app. Turn them on in your phone's settings (Settings → Notifications → Festive Planner on iPhone; long-press the app icon → App info → Notifications on Android), then come back.</p>` : null}
    ${state === 'off' ? html`<div>
      <${Field} label="Name this phone" hint="So you can tell the phones apart."><${Input} value=${label} onInput=${setLabel} placeholder=${isIOS() ? 'e.g. Her iPhone' : 'e.g. My Android'} /></${Field}>
      <button class="btn wide" disabled=${busy} onClick=${enable}>${busy ? 'Turning on…' : 'Turn on reminders'}</button></div>` : null}
    ${state === 'on' ? html`<div>
      <p>✅ Reminders are on for this phone.</p>
      <div class="btn-row"><button class="btn ghost small" onClick=${() => testNotification().catch((e) => toast(e.message))}>Send a test</button>
      <button class="btn ghost small" onClick=${enable}>Re-connect</button></div></div>` : null}
  </div>`;
}

export function SettingsScreen() {
  const s = settings();
  const [budget, setBudget] = useState(s.giftBudget ?? '');
  const order = s.sectionOrder || DEFAULT_SECTION_ORDER;
  const move = (i, d) => {
    const o = [...order];
    const j = i + d;
    if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    saveSettings({ sectionOrder: o });
  };
  const subs = allKind('pushsub');
  return html`<${Page} title="Reminders & settings" backTo="more">
    <${PushCard} />
    <div class="card">
      <${Field} label="Daily reminder time" hint="Reminders for gifts, cards and to-dos start a week before their date and come every day at this time until marked done. You'll also get a heads-up the day before each event.">
        <select value=${s.reminderHour} onChange=${(e) => saveSettings({ reminderHour: Number(e.target.value) })}>
          ${Array.from({ length: 17 }, (_, i) => i + 6).map((h) => html`<option value=${h}>${h === 12 ? '12 noon' : h < 12 ? `${h}am` : `${h - 12}pm`}</option>`)}
        </select>
      </${Field}>
      ${subs.length ? html`<div class="kv"><span>Phones</span><div>${subs.map((p) => html`<div class="sub-row">${p.label || 'Phone'}<button class="link small" onClick=${() => { if (confirmAction(`Stop reminders on ${p.label || 'this phone'}?`)) remove(p.id); }}>remove</button></div>`)}</div></div>` : null}
    </div>
    <div class="card">
      <${Field} label="Gift budget for the year (NZD)">
        <div class="input-row"><${Input} value=${budget} onInput=${setBudget} inputmode="decimal" placeholder="e.g. 800" />
        <button class="btn" onClick=${() => { saveSettings({ giftBudget: moneyInputValue(budget) }); toast('Budget saved'); }}>Save</button></div>
      </${Field}>
    </div>
    <${Section} title="Supermarket layout" right=${html`<button class="link" onClick=${() => saveSettings({ sectionOrder: DEFAULT_SECTION_ORDER })}>Reset</button>`}>
      <p class="hint">The shopping list follows this order. Move sections to match the store you go to.</p>
      <div class="list">${order.map((sec, i) => html`<div class="row">
        <span class="order-num">${i + 1}</span><div class="row-main"><div class="row-title">${sec}</div></div>
        <button class="icon-btn small" aria-label="Move up" disabled=${i === 0} onClick=${() => move(i, -1)}>↑</button>
        <button class="icon-btn small" aria-label="Move down" disabled=${i === order.length - 1} onClick=${() => move(i, 1)}>↓</button>
      </div>`)}</div>
    </${Section}>
  </${Page}>`;
}

// ---------- price list ----------

export function PricesScreen() {
  const [q, setQ] = useState('');
  const b = book();
  const entries = [...b.entries.values()];
  const needle = q.trim().toLowerCase();
  const shown = entries
    .filter((e) => !needle || e.aliases.some((a) => a.includes(needle)))
    .sort((a, b2) => (b2.custom - a.custom) || a.section.localeCompare(b2.section) || a.key.localeCompare(b2.key));
  const [adding, setAdding] = useState('');
  return html`<${Page} title="Price list" backTo="more">
    <p class="hint">Rough NZ supermarket prices for one pack. Change any price and it's used for both of you from then on. Your changes are marked ★.</p>
    <input type="search" class="search" placeholder="Search…" value=${q} onInput=${(e) => setQ(e.target.value)} />
    <form class="input-row" onSubmit=${(e) => { e.preventDefault(); const k = adding.trim().toLowerCase(); if (k) { editPriceSheet(k, k); setAdding(''); } }}>
      <${Input} value=${adding} onInput=${setAdding} placeholder="Add an item that's missing…" />
      <button class="btn" type="submit" disabled=${!adding.trim()}>Add</button>
    </form>
    <div class="list">${shown.slice(0, 250).map((e) => html`<div class="row" onClick=${() => editPriceSheet(e.key, e.key)}>
      <div class="row-main"><div class="row-title">${e.custom ? '★ ' : ''}${e.key}</div><div class="row-sub">${e.section}${e.pack ? ' · ' + e.pack : ''}</div></div>
      <b>${e.price == null ? '—' : money(e.price)}</b>
    </div>`)}</div>
  </${Page}>`;
}
