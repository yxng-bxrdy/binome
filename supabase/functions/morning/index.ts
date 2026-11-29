// Morning summary at 7h30 (Paris): today's booked slots, requests waiting, calls left to place.
// pg_cron calls it at 5:30 and 6:30 UTC; only the run that falls at 7h in Paris sends (summer and winter time).
import { admin, pushTo } from '../_shared/push.ts';

const TZ = 'Europe/Paris';
const parts = (d: Date) => Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', weekday: 'long', hour12: false }).formatToParts(d).map((p) => [p.type, p.value]));
const hm = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).replace(':', 'h').replace('h00', 'h');

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return new Response('forbidden', { status: 403 });
  const now = new Date();
  const p = parts(now);
  const force = new URL(req.url).searchParams.get('force') === '1';
  if (!force && Number(p.hour) !== 7) return new Response(JSON.stringify({ skipped: p.hour }));
  const today = `${p.year}-${p.month}-${p.day}`;
  const weekend = p.weekday === 'samedi' || p.weekday === 'dimanche';

  const db = admin();
  const { data: tasks } = await db.from('tasks').select('id, title, kind, status, slot_start, slot_member, assignee, booked_by');
  const { data: members } = await db.from('members').select('slug');
  let sent = 0;

  for (const m of members ?? []) {
    const mine = (tasks ?? [])
      .filter((t) => t.status === 'booked' && t.slot_start && (t.slot_member === m.slug || t.slot_member === 'both'))
      .filter((t) => {
        const q = parts(new Date(t.slot_start));
        return `${q.year}-${q.month}-${q.day}` === today;
      })
      .sort((a, b) => a.slot_start.localeCompare(b.slot_start));
    const asks = (tasks ?? []).filter((t) => t.status === 'requested' && t.booked_by !== m.slug && (t.slot_member === m.slug || t.slot_member === 'both')).length;
    const left = (tasks ?? []).filter((t) => t.status === 'pending' && t.kind === 'appel' && (t.assignee === m.slug || t.assignee === 'any' || t.assignee === 'both')).length;

    if (weekend && !mine.length && !asks) continue;

    const title = mine.length ? `Aujourd'hui : ${mine.length} créneau${mine.length > 1 ? 'x' : ''}` : "Rien de réservé aujourd'hui";
    const lines = mine.map((t) => `${hm(t.slot_start)} ${t.title}`);
    if (asks) lines.push(`${asks} demande${asks > 1 ? 's' : ''} à accepter`);
    if (left) lines.push(`${left} appel${left > 1 ? 's' : ''} encore à placer`);
    sent += await pushTo(db, [m.slug], { title, body: lines.join('\n') || 'Bonne journée.', tag: `matin-${today}`, url: './' });
  }
  return new Response(JSON.stringify({ sent }));
});
