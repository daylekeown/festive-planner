// Shared UI pieces.
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';

// ---------- navigation ----------
export function go(path) { location.hash = '#/' + path.replace(/^#?\/?/, ''); }

// ---------- sheet (bottom panel) ----------
let sheetSetter = null;
export function openSheet(render) { sheetSetter && sheetSetter(() => render); }
export function closeSheet() { sheetSetter && sheetSetter(null); }

export function SheetHost() {
  const [render, setRender] = useState(null);
  sheetSetter = setRender;
  useEffect(() => {
    document.body.classList.toggle('sheet-open', !!render);
  }, [render]);
  if (!render) return null;
  return html`<div class="sheet-backdrop" onClick=${(e) => { if (e.target === e.currentTarget) closeSheet(); }}>
    <div class="sheet" role="dialog" aria-modal="true">${render()}</div>
  </div>`;
}

export function SheetHeader({ title, onSave, saveLabel = 'Save', disabled }) {
  return html`<div class="sheet-head">
    <button class="link" type="button" onClick=${closeSheet}>Cancel</button>
    <h2>${title}</h2>
    ${onSave ? html`<button class="link strong" type="button" disabled=${disabled} onClick=${onSave}>${saveLabel}</button>` : html`<span class="spacer"></span>`}
  </div>`;
}

// ---------- toast ----------
let toastSetter = null;
export function toast(msg, ms = 2600) {
  toastSetter && toastSetter(msg);
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toastSetter && toastSetter(null), ms);
}
export function ToastHost() {
  const [msg, setMsg] = useState(null);
  toastSetter = setMsg;
  return msg ? html`<div class="toast" role="status">${msg}</div>` : null;
}

export function confirmAction(text) { return window.confirm(text); }

// ---------- layout ----------
export function Page({ title, backTo, action, children, sub }) {
  return html`<div class="page">
    <header class="topbar">
      ${backTo ? html`<button class="icon-btn" aria-label="Back" onClick=${() => go(backTo)}>${Icon.back}</button>` : html`<span class="topbar-gap"></span>`}
      <div class="topbar-title"><h1>${title}</h1>${sub ? html`<div class="sub">${sub}</div>` : null}</div>
      ${action || html`<span class="topbar-gap"></span>`}
    </header>
    <main class="content">${children}</main>
  </div>`;
}

export function Section({ title, right, children, className = '' }) {
  return html`<section class=${'section ' + className}>
    ${title || right ? html`<div class="section-head"><h3>${title}</h3>${right}</div>` : null}
    ${children}
  </section>`;
}

export function Empty({ icon = '✨', text, children }) {
  return html`<div class="empty"><div class="empty-icon">${icon}</div><p>${text}</p>${children}</div>`;
}

export function Field({ label, hint, children }) {
  return html`<label class="field"><span class="field-label">${label}</span>${children}${hint ? html`<span class="hint">${hint}</span>` : null}</label>`;
}

/** Text/number/date input bound to a key of a state object */
export function Input({ value, onInput, type = 'text', placeholder, autoFocus, inputmode, step, min, list }) {
  const ref = useRef();
  useEffect(() => { if (autoFocus && ref.current) setTimeout(() => ref.current.focus(), 50); }, []);
  return html`<input ref=${ref} type=${type} value=${value ?? ''} placeholder=${placeholder} inputmode=${inputmode} step=${step} min=${min} list=${list}
    onInput=${(e) => onInput(e.target.value)} />`;
}

export function Check({ checked, onChange, label, sub }) {
  return html`<label class=${'check' + (checked ? ' on' : '')}>
    <input type="checkbox" checked=${!!checked} onChange=${(e) => onChange(e.target.checked)} />
    <span class="box" aria-hidden="true">${checked ? Icon.tick : null}</span>
    ${label != null ? html`<span class="check-label">${label}${sub ? html`<small>${sub}</small>` : null}</span>` : null}
  </label>`;
}

export function Badge({ level, children }) {
  return html`<span class=${'badge ' + (level || '')}>${children}</span>`;
}

// ---------- icons ----------
const svg = (d) => html`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const Icon = {
  home: svg(html`<path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" />`),
  events: svg(html`<rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />`),
  shop: svg(html`<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6" /><circle cx="10" cy="20" r="1.3" /><circle cx="17" cy="20" r="1.3" />`),
  gift: svg(html`<rect x="3" y="8" width="18" height="13" rx="1" /><path d="M3 12h18M12 8v13" /><path d="M12 8c-2-4-6-4-6-1.5S10 8 12 8zM12 8c2-4 6-4 6-1.5S14 8 12 8z" />`),
  more: svg(html`<circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" />`),
  back: svg(html`<path d="M15 18l-6-6 6-6" />`),
  plus: svg(html`<path d="M12 5v14M5 12h14" />`),
  tick: svg(html`<path d="M5 12.5l4.5 4.5L19 7.5" />`),
  edit: svg(html`<path d="M4 20h4L19 9l-4-4L4 16v4z" />`),
  link: svg(html`<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />`),
  trash: svg(html`<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />`),
  pin: svg(html`<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />`),
  bell: svg(html`<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2z" /><path d="M10 20a2 2 0 0 0 4 0" />`),
  cart: svg(html`<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6" />`),
  chevron: svg(html`<path d="M9 6l6 6-6 6" />`),
  left: svg(html`<path d="M15 6l-6 6 6 6" />`),
  right: svg(html`<path d="M9 6l6 6-6 6" />`),
};

export function NumberStepper({ value, onChange, min = 1, max = 24 }) {
  return html`<span class="stepper">
    <button type="button" aria-label="Fewer" disabled=${value <= min} onClick=${() => onChange(Math.max(min, value - 1))}>−</button>
    <span>${value}</span>
    <button type="button" aria-label="More" disabled=${value >= max} onClick=${() => onChange(Math.min(max, value + 1))}>+</button>
  </span>`;
}

export function moneyInputValue(v) {
  if (v === '' || v == null) return null;
  const n = parseFloat(String(v).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? null : Math.round(n * 100) / 100;
}
