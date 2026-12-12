// Runs every hour on GitHub Actions. Once a day, at the reminder time chosen
// in the app (NZ time), it sends each phone a notification listing gifts,
// cards and to-dos that are due within a week or overdue, plus a heads-up
// for events today/tomorrow.
import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';
import { activeReminders, describeDays } from '../js/reminders.js';
import { addDays, todayStr } from '../js/util.js';
import { CONFIG } from '../js/config.js';

const TZ = 'Pacific/Auckland';
const url = process.env.SUPABASE_URL || CONFIG.supabaseUrl;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const force = process.env.FORCE === 'true';

if (!url) { console.log('App is not connected to Supabase yet (js/config.js is empty). Nothing to do.'); process.exit(0); }
if (!key) { console.error('Missing the SUPABASE_SERVICE_ROLE_KEY secret.'); process.exit(1); }

const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function allRows() {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('items').select('*').eq('deleted', false).order('id').range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

const { data: cfg, error: cfgErr } = await sb.from('app_config').select('key,value');
if (cfgErr) throw cfgErr;
const conf = Object.fromEntries((cfg || []).map((r) => [r.key, r.value]));
if (!conf.vapid_public_key || !conf.vapid_private_key) { console.error('Notification keys missing — run the "Setup Supabase" action.'); process.exit(1); }
webpush.setVapidDetails(`https://github.com/${process.env.GITHUB_REPOSITORY || 'festive-planner'}`, conf.vapid_public_key, conf.vapid_private_key);

const rows = await allRows();
const today = todayStr(TZ);
const hour = Number(new Intl.DateTimeFormat('en-NZ', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
const settings = rows.find((r) => r.id === 'settings')?.data || {};
const reminderHour = Number(settings.reminderHour ?? 8);
console.log(`NZ date ${today}, hour ${hour}, reminder hour ${reminderHour}${force ? ' (test run)' : ''}`);
if (!force && hour < reminderHour) { console.log('Not reminder time yet.'); process.exit(0); }

// ---- build the message ----
const reminders = activeReminders(rows, today);
const tomorrow = addDays(today, 1);
const events = rows.filter((r) => r.kind === 'event' && (r.data.date === today || r.data.date === tomorrow));
const lines = [];
for (const ev of events.sort((a, b) => a.data.date.localeCompare(b.data.date))) {
  const meals = rows.filter((r) => r.kind === 'meal' && r.data.eventId === ev.id).map((r) => r.data.name);
  const bring = (ev.data.bring || []).filter((b) => !b.done).map((b) => b.text);
  const stuff = [...meals, ...bring];
  const when = ev.data.date === today ? 'Today' : 'Tomorrow';
  lines.push(`🎄 ${when}: ${ev.data.title}${stuff.length ? ` — bring ${stuff.join(', ')}` : ''}`);
}
const ICON = { gift: '🎁', card: '✉️', task: '✅' };
for (const r of reminders) lines.push(`${ICON[r.kind]} ${r.title} (${describeDays(r.days)})`);

if (!lines.length && !force) { console.log('Nothing due today.'); process.exit(0); }
const shown = lines.slice(0, 6);
if (lines.length > 6) shown.push(`…and ${lines.length - 6} more`);
const overdue = reminders.filter((r) => r.days < 0).length;
const payload = JSON.stringify({
  title: reminders.length
    ? `${reminders.length} thing${reminders.length > 1 ? 's' : ''} to do${overdue ? ` (${overdue} overdue)` : ''}`
    : events.length ? 'Coming up' : 'Festive Planner',
  body: shown.length ? shown.join('\n') : 'Test: nothing is due right now 🎉',
  url: '#/home',
  tag: 'daily-' + today,
  count: reminders.length,
});

console.log('Message:\n' + JSON.parse(payload).title + '\n' + JSON.parse(payload).body);

// ---- send to every phone that hasn't had today's reminder ----
const subs = rows.filter((r) => r.kind === 'pushsub');
let sent = 0;
for (const s of subs) {
  if (!force && s.data.lastSent === today) continue;
  try {
    await webpush.sendNotification({ endpoint: s.data.endpoint, keys: s.data.keys }, payload, { TTL: 60 * 60 * 12, urgency: 'normal' });
    sent++;
    await sb.from('items').update({ data: { ...s.data, lastSent: today }, updated_at: new Date().toISOString() }).eq('id', s.id);
    console.log(`Sent to ${s.data.label || s.id}`);
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) {
      console.log(`${s.data.label || s.id} has unsubscribed; removing.`);
      await sb.from('items').update({ deleted: true, updated_at: new Date().toISOString() }).eq('id', s.id);
    } else {
      console.error(`Failed for ${s.data.label || s.id}:`, e.statusCode, e.body || e.message);
    }
  }
}
console.log(`Done: ${sent} notification(s) sent, ${lines.length} line(s).`);
