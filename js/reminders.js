// Reminder rules, shared by the app and the daily notification job.
// A gift, card or to-do with a due date starts reminding 7 days before it is
// due and keeps reminding every day (including after the date) until done.

import { daysBetween } from './util.js';

export const REMIND_DAYS_BEFORE = 7;

export const GIFT_STATUSES = ['idea', 'bought', 'wrapped', 'given'];
export const GIFT_STATUS_LABEL = { idea: 'To buy', bought: 'Bought', wrapped: 'Wrapped', given: 'Given' };

export function isDone(kind, d) {
  if (kind === 'gift') return (d.status || 'idea') !== 'idea';
  if (kind === 'card') return !!d.sent;
  if (kind === 'task') return !!d.done;
  return true;
}

/**
 * rows: [{ id, kind, data, deleted }]
 * Returns reminders that should be shown/sent today, most urgent first.
 */
export function activeReminders(rows, today) {
  const people = new Map();
  for (const r of rows) if (r.kind === 'person' && !r.deleted) people.set(r.id, r.data.name);
  const out = [];
  for (const r of rows) {
    if (r.deleted || !['gift', 'card', 'task'].includes(r.kind)) continue;
    const d = r.data || {};
    if (!d.dueDate || isDone(r.kind, d)) continue;
    const days = daysBetween(today, d.dueDate);
    if (days > REMIND_DAYS_BEFORE) continue;
    const who = people.get(d.personId) || 'someone';
    let title;
    if (r.kind === 'gift') title = `Buy gift for ${who}${d.idea ? ` (${d.idea})` : ''}`;
    else if (r.kind === 'card') title = `Send card to ${who}`;
    else title = d.title || 'To-do';
    out.push({ id: r.id, kind: r.kind, title, due: d.dueDate, days });
  }
  out.sort((a, b) => a.days - b.days);
  return out;
}

export function describeDays(days) {
  if (days < 0) return `overdue ${-days}d`;
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}
