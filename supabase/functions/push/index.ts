// Called right after an activity row is written. Notifies the people it is meant for.
import { admin, cors, pushTo } from '../_shared/push.ts';

const TITLES: Record<string, string> = {
  booked: 'Créneau réservé',
  cancelled: 'Créneau annulé',
  reco: 'Créneau conseillé',
  added: 'Nouveaux événements',
  busy: 'Emploi du temps modifié',
  done: 'Fait',
  retry: 'À replacer',
  request: 'Nouvelle demande',
  accepted: 'Demande acceptée',
  refused: 'Demande refusée',
  update: 'Nouvelle version de Binôme',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = admin();

  // The caller must be one of the two members, or Claude (who sends the shared server secret).
  const token = (req.headers.get('authorization') ?? '').replace('Bearer ', '');
  const isClaude = !!Deno.env.get('CRON_SECRET') && req.headers.get('x-cron-secret') === Deno.env.get('CRON_SECRET');
  if (!isClaude) {
    const { data: u } = await db.auth.getUser(token);
    const { data: m } = await db.from('devices').select('member').eq('user_id', u.user?.id ?? '').maybeSingle();
    if (!m) return new Response('forbidden', { status: 403, headers: cors });
  }

  const { activity_id } = await req.json();
  const { data: a } = await db.from('activity').select('*').eq('id', activity_id).maybeSingle();
  if (!a || a.pushed) return new Response(JSON.stringify({ sent: 0 }), { headers: { ...cors, 'content-type': 'application/json' } });

  const to = a.target === 'both' ? ['raphael', 'noan'] : [a.target];
  const sent = await pushTo(db, to, {
    title: TITLES[a.type] ?? 'Binôme',
    body: a.message,
    tag: a.task_id ?? a.id,
    url: a.type === 'request' ? './' : a.task_id ? `./?tache=${a.task_id}` : './?vue=fil',
  });
  await db.from('activity').update({ pushed: true }).eq('id', a.id);
  return new Response(JSON.stringify({ sent }), { headers: { ...cors, 'content-type': 'application/json' } });
});
