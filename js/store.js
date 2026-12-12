// Data layer. Everything is stored as rows in one Supabase table:
//   items(id text, kind text, data jsonb, updated_at timestamptz, deleted bool)
// Changes are applied locally straight away, kept in an "outbox" until the
// server confirms them (so the app works with a patchy signal in the shops),
// and other people's changes arrive live over Supabase Realtime.
//
// If config.js has no Supabase details the app runs in local-only mode
// (data stays on this device), which is handy for trying it out.

import { CONFIG } from './config.js';
import { uid } from './util.js';

const CACHE_KEY = 'fp.items.v1';
const OUTBOX_KEY = 'fp.outbox.v1';

export const cloud = !!(CONFIG.supabaseUrl && CONFIG.supabaseKey && window.supabase);

let items = new Map();
let outbox = new Map();
let sb = null;
let channel = null;
let started = false;
let session = null;
let syncState = { state: cloud ? 'connecting' : 'local', error: '' };
const listeners = new Set();

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach((f) => f()); }

function persistNow() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify([...items.values()]));
    localStorage.setItem(OUTBOX_KEY, JSON.stringify([...outbox.values()]));
  } catch (e) { console.warn('Could not save locally', e); }
}
let persistTimer;
function persist() { clearTimeout(persistTimer); persistTimer = setTimeout(persistNow, 80); }

function loadCache() {
  try { for (const r of JSON.parse(localStorage.getItem(CACHE_KEY) || '[]')) items.set(r.id, r); } catch {}
  try { for (const r of JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]')) { outbox.set(r.id, r); items.set(r.id, r); } } catch {}
}

function setSync(state, error = '') {
  if (syncState.state !== state || syncState.error !== error) { syncState = { state, error }; emit(); }
}

export function getSync() { return { ...syncState, pending: outbox.size }; }
export function getSession() { return session; }
export function client() { return sb; }

// ---------- reading ----------

export function all(kind) {
  const out = [];
  for (const r of items.values()) if (!r.deleted && r.kind === kind) out.push({ id: r.id, ...r.data });
  return out;
}

export function get(id) {
  const r = items.get(id);
  return r && !r.deleted ? { id: r.id, ...r.data } : null;
}

export function rawRows() { return [...items.values()]; }

// ---------- writing ----------

export function put(kind, obj) {
  const { id: givenId, ...data } = obj;
  const id = givenId || uid();
  const row = { id, kind, data, updated_at: new Date().toISOString(), deleted: false };
  items.set(id, row);
  outbox.set(id, row);
  persist(); emit(); flushSoon();
  return id;
}

export function update(id, patch) {
  const r = items.get(id);
  if (!r) return null;
  return put(r.kind, { ...r.data, ...patch, id });
}

export function remove(id) {
  const r = items.get(id);
  if (!r) return;
  const row = { ...r, deleted: true, updated_at: new Date().toISOString() };
  items.set(id, row);
  outbox.set(id, row);
  persist(); emit(); flushSoon();
}

// ---------- syncing ----------

let flushing = false;
let flushTimer;
function flushSoon(delay = 250) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, delay); }

export async function flush() {
  if (!cloud || !session || flushing || !outbox.size) return;
  flushing = true;
  const rows = [...outbox.values()];
  try {
    const { error } = await sb.from('items').upsert(rows);
    if (error) throw error;
    for (const r of rows) if (outbox.get(r.id) === r) outbox.delete(r.id);
    persist();
    setSync('ok');
  } catch (e) {
    setSync('offline', e.message || String(e));
    flushSoon(15000);
  } finally {
    flushing = false;
  }
  if (outbox.size && syncState.state === 'ok') flushSoon();
}

export async function pull() {
  if (!cloud || !session) return;
  try {
    const rows = [];
    const page = 1000;
    for (let from = 0; ; from += page) {
      const { data, error } = await sb.from('items').select('*').order('id').range(from, from + page - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < page) break;
    }
    const fresh = new Map();
    for (const r of rows) fresh.set(r.id, r);
    for (const [id, r] of outbox) fresh.set(id, r); // our unsent edits win
    items = fresh;
    persist();
    setSync('ok');
    emit();
  } catch (e) {
    setSync('offline', e.message || String(e));
  }
}

function subscribeRealtime() {
  if (channel) sb.removeChannel(channel);
  channel = sb
    .channel('items-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, (p) => {
      const r = p.new;
      if (!r || !r.id || outbox.has(r.id)) return;
      const cur = items.get(r.id);
      if (cur && cur.updated_at > r.updated_at) return;
      items.set(r.id, r);
      persist(); emit();
    })
    .subscribe();
}

function start() {
  if (started) return;
  started = true;
  pull().then(flush);
  subscribeRealtime();
}

// ---------- auth & startup ----------

export async function init() {
  loadCache();
  if (!cloud) return;
  sb = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'fp.auth' },
  });
  const { data } = await sb.auth.getSession();
  session = data.session;
  sb.auth.onAuthStateChange((_event, s) => {
    session = s;
    if (s) start();
    emit();
  });
  if (session) start();

  const refresh = () => { if (session && document.visibilityState === 'visible') { pull().then(flush); } };
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('online', refresh);
  setInterval(refresh, 120000);
}

export async function signIn(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

export async function signOut() {
  if (outbox.size) await flush();
  if (sb) await sb.auth.signOut();
  started = false;
  items = new Map();
  outbox = new Map();
  localStorage.removeItem(CACHE_KEY);
  localStorage.removeItem(OUTBOX_KEY);
  emit();
}

// ---------- server helpers ----------

export async function importRecipe(url) {
  if (!cloud) throw new Error('Recipe import needs the online setup. You can paste the ingredients instead.');
  const { data, error } = await sb.functions.invoke('import-recipe', { body: { url } });
  if (error) {
    let msg = 'Could not import that link.';
    try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch {}
    if (/Failed to send|not found|FunctionsFetchError/i.test(error.message || '')) msg = 'Recipe import isn\'t available right now (check your connection). You can paste the ingredients instead.';
    throw new Error(msg);
  }
  return data;
}

export async function getVapidPublicKey() {
  const { data, error } = await sb.from('app_config').select('value').eq('key', 'vapid_public_key').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Notifications are not set up on the server yet (run the "Setup Supabase" action).');
  return data.value;
}
