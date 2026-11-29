// Calendar feed (iPhone / Mac Calendar subscription). The secret token in the link picks the person.
import { admin } from '../_shared/push.ts';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get('t') ?? '';
  const db = admin();
  const { data: m } = await db.from('members').select('slug, name').eq('ics_token', token).maybeSingle();
  if (!token || !m) return new Response('not found', { status: 404 });

  const { data: tasks } = await db
    .from('tasks')
    .select('id, title, kind, duration_min, slot_start, slot_member, assignee, phone, notes, updated_at')
    .eq('status', 'booked')
    .not('slot_start', 'is', null);

  const mine = (tasks ?? []).filter((t) => {
    const who = t.slot_member ?? t.assignee;
    return who === m.slug || who === 'both';
  });

  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Binome//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc('Binôme')}`, 'X-PUBLISHED-TTL:PT15M', 'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
  ];
  for (const t of mine) {
    const start = new Date(t.slot_start);
    const end = new Date(start.getTime() + t.duration_min * 60_000);
    const desc = [t.phone ? `Numéro : ${t.phone}` : '', t.notes ?? ''].filter(Boolean).join('\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${t.id}@binome`,
      `DTSTAMP:${stamp(new Date(t.updated_at))}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${esc(t.title)}`,
      ...(desc ? [`DESCRIPTION:${esc(desc)}`] : []),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT15M', `DESCRIPTION:${esc(t.title)}`, 'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.join('\r\n') + '\r\n', {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-cache' },
  });
});
