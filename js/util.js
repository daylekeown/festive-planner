// Small shared helpers. No DOM access here so scripts can reuse them.

export function uid() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

const pad = (n) => String(n).padStart(2, '0');

/** Today's date as YYYY-MM-DD in the device's time zone (or a given zone). */
export function todayStr(timeZone) {
  if (timeZone) {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    return parts; // en-CA formats as YYYY-MM-DD
  }
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function toDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a, b) {
  const ms = parseDate(b) - parseDate(a);
  return Math.round(ms / 86400000);
}

export function fmtDate(s, opts = {}) {
  if (!s) return '';
  const d = parseDate(s);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-NZ', {
    weekday: opts.weekday === false ? undefined : 'short',
    day: 'numeric',
    month: 'short',
    year: sameYear && !opts.year ? undefined : 'numeric',
  });
}

export function fmtTime(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 || 12;
  return m ? `${h12}:${pad(m)}${ampm}` : `${h12}${ampm}`;
}

const nzd = new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD' });
export function money(n) {
  if (n == null || isNaN(n)) return '—';
  return nzd.format(n);
}

/** Describe how far away a due date is. */
export function dueLabel(due, today = todayStr()) {
  if (!due) return { days: null, text: 'No date set', level: 'none' };
  const days = daysBetween(today, due);
  if (days < 0) return { days, text: `Overdue by ${-days} day${days === -1 ? '' : 's'}`, level: 'late' };
  if (days === 0) return { days, text: 'Due today', level: 'late' };
  if (days === 1) return { days, text: 'Due tomorrow', level: 'soon' };
  if (days <= 7) return { days, text: `Due in ${days} days`, level: 'soon' };
  return { days, text: `Due ${fmtDate(due)}`, level: 'later' };
}

export function hashStr(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function byDate(field) {
  return (a, b) => (a[field] || '9999').localeCompare(b[field] || '9999');
}

export function cap(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
