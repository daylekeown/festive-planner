import { html, render, useState, useEffect } from './vendor/preact-htm.js';
import { init, onChange, cloud, getSession, signIn } from './store.js';
import { SheetHost, ToastHost, Icon, go, Field, Input } from './ui.js';
import { HomeScreen } from './screens/home.js';
import { EventsScreen, EventScreen } from './screens/events.js';
import { MealScreen } from './screens/meal.js';
import { ShopScreen } from './screens/shop.js';
import { GiftsScreen, PersonScreen } from './screens/gifts.js';
import { MoreScreen, TasksScreen, SettingsScreen, PricesScreen } from './screens/more.js';
import { CONFIG } from './config.js';

function useRoute() {
  const read = () => (location.hash.replace(/^#\/?/, '') || 'home').split('/');
  const [route, setRoute] = useState(read());
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

function useStoreVersion() {
  const [, setV] = useState(0);
  useEffect(() => onChange(() => setV((v) => v + 1)), []);
}

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await signIn(email, password); } catch (x) { setErr(x.message === 'Invalid login credentials' ? 'That email or password isn\'t right.' : x.message); }
    setBusy(false);
  };
  return html`<div class="login">
    <div class="login-card">
      <img src="icons/icon-192.png" alt="" width="72" height="72" />
      <h1>${CONFIG.appName}</h1>
      <p class="muted">Sign in to see your shared plans.</p>
      <form onSubmit=${submit}>
        <${Field} label="Email"><${Input} type="email" value=${email} onInput=${setEmail} autoFocus /></${Field}>
        <${Field} label="Password"><${Input} type="password" value=${password} onInput=${setPassword} /></${Field}>
        ${err ? html`<p class="error">${err}</p>` : null}
        <button class="btn wide" type="submit" disabled=${busy || !email || !password}>${busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  </div>`;
}

const TABS = [
  ['home', 'Home', Icon.home, ['home', 'tasks']],
  ['events', 'Events', Icon.events, ['events', 'event', 'meal']],
  ['shop', 'Shopping', Icon.shop, ['shop']],
  ['gifts', 'Gifts', Icon.gift, ['gifts', 'person']],
  ['more', 'More', Icon.more, ['more', 'settings', 'prices']],
];

function Screen({ route }) {
  const [name, id] = route;
  switch (name) {
    case 'events': return html`<${EventsScreen} />`;
    case 'event': return html`<${EventScreen} id=${id} />`;
    case 'meal': return html`<${MealScreen} id=${id} />`;
    case 'shop': return html`<${ShopScreen} />`;
    case 'gifts': return html`<${GiftsScreen} tab=${id || 'gifts'} />`;
    case 'person': return html`<${PersonScreen} id=${id} />`;
    case 'more': return html`<${MoreScreen} />`;
    case 'tasks': return html`<${TasksScreen} />`;
    case 'settings': return html`<${SettingsScreen} />`;
    case 'prices': return html`<${PricesScreen} />`;
    default: return html`<${HomeScreen} />`;
  }
}

function App() {
  useStoreVersion();
  const route = useRoute();
  if (cloud && !getSession()) return html`<${Login} /><${ToastHost} />`;
  return html`
    <${Screen} route=${route} key=${route.join('/')} />
    <nav class="tabbar">
      ${TABS.map(([path, label, icon, match]) => html`<button class=${match.includes(route[0]) ? 'on' : ''} onClick=${() => go(path)}>
        ${icon}<span>${label}</span>
      </button>`)}
    </nav>
    <${SheetHost} />
    <${ToastHost} />`;
}

async function boot() {
  try { await init(); } catch (e) { console.error(e); }
  render(html`<${App} />`, document.getElementById('app'));
  if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW failed', e));
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'open' && e.data.url) location.hash = e.data.url;
    });
  }
}

boot();
