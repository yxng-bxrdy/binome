// Runs every 5 minutes (pg_cron). Sends "dans 15 minutes" reminders.
import { admin, pushTo } from '../_shared/push.ts';

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return new Response('forbidden', { status: 403 });
  const db = admin();
  const now = Date.now();
  const { data: tasks } = await db
    .from('tasks')
    .select('id, title, slot_start, slot_member, assignee, phone')
    .eq('status', 'booked')
    .is('reminded_at', null)
    .gte('slot_start', new Date(now).toISOString())
    .lte('slot_start', new Date(now + 16 * 60_000).toISOString());

  for (const t of tasks ?? []) {
    const who = t.slot_member ?? t.assignee;
    const to = who === 'both' || who === 'any' ? ['raphael', 'noan'] : [who];
    const time = new Date(t.slot_start).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
    await pushTo(db, to, {
      title: `À ${time} : ${t.title}`,
      body: t.phone ? `Dans un quart d'heure. Le numéro : ${t.phone}` : "Dans un quart d'heure.",
      tag: `rappel-${t.id}`,
      url: `./?tache=${t.id}`,
    });
    await db.from('tasks').update({ reminded_at: new Date().toISOString() }).eq('id', t.id);
  }
  return new Response(JSON.stringify({ reminded: tasks?.length ?? 0 }));
});
