// One-off setup, run by the "Setup Supabase" GitHub Action.
// Uses a Supabase access token to: create the tables, make the notification
// keys, turn off public sign-ups, and write the project URL + public key
// into js/config.js.
import fs from 'node:fs';
import webpush from 'web-push';

const ref = (process.env.PROJECT_REF || '').trim().replace(/^https?:\/\//, '').replace(/\.supabase\.co.*$/, '');
const token = (process.env.SUPABASE_ACCESS_TOKEN || '').trim();
if (!/^[a-z0-9]{15,30}$/.test(ref)) { console.error(`"${ref}" doesn't look like a Supabase project ID (e.g. abcdefghijklmnopqrst).`); process.exit(1); }
if (!token) { console.error('Missing the SUPABASE_ACCESS_TOKEN secret.'); process.exit(1); }
if (!token.startsWith('sbp_')) {
  const kind = token.startsWith('sb_secret_') ? 'the project secret key (that one belongs in SUPABASE_SERVICE_ROLE_KEY)'
    : token.startsWith('sb_publishable_') ? 'the publishable key'
    : token.startsWith('eyJ') ? 'an API key (anon/service_role)'
    : 'not an access token';
  console.error(`SUPABASE_ACCESS_TOKEN looks like ${kind}. It should be a personal access token starting with sbp_ — make one in Supabase under your profile picture → Account preferences → Access Tokens.`);
  process.exit(1);
}

async function api(path, opts = {}) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${path} failed (${res.status}): ${text.slice(0, 400)}`);
  try { return JSON.parse(text); } catch { return text; }
}
const sql = (query) => api('/database/query', { method: 'POST', body: JSON.stringify({ query }) });

console.log('1/4 Creating tables…');
await sql(fs.readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));

console.log('2/4 Notification keys…');
const existing = await sql(`select key from public.app_config where key = 'vapid_private_key'`);
if (Array.isArray(existing) && existing.length) {
  console.log('   already there, keeping them.');
} else {
  const k = webpush.generateVAPIDKeys();
  if (!/^[A-Za-z0-9_-]+$/.test(k.publicKey + k.privateKey)) throw new Error('unexpected key format');
  await sql(`insert into public.app_config (key, value, is_public) values
    ('vapid_public_key', '${k.publicKey}', true),
    ('vapid_private_key', '${k.privateKey}', false)
    on conflict (key) do nothing`);
  console.log('   created.');
}

console.log('3/4 Turning off public sign-ups (only accounts you add can sign in)…');
await api('/config/auth', { method: 'PATCH', body: JSON.stringify({ disable_signup: true }) });

console.log('4/4 Writing js/config.js…');
const keys = await api('/api-keys');
const list = Array.isArray(keys) ? keys : [];
const pick = list.find((k) => k.type === 'publishable' && k.api_key && !k.api_key.includes('·'))
  || list.find((k) => (k.name === 'anon' || k.id === 'anon') && k.api_key);
if (!pick) throw new Error('Could not find the project\'s publishable (anon) key. Copy it into js/config.js by hand.');
const file = new URL('../js/config.js', import.meta.url);
const cur = fs.readFileSync(file, 'utf8');
const next = cur
  .replace(/supabaseUrl: '[^']*'/, `supabaseUrl: 'https://${ref}.supabase.co'`)
  .replace(/supabaseKey: '[^']*'/, `supabaseKey: '${pick.api_key}'`);
fs.writeFileSync(file, next);
console.log(`Done. App connected to https://${ref}.supabase.co`);
