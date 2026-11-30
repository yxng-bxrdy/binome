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
  let caller: string | null = null;
  if (!isClaude) {
    const { data: u } = await db.auth.getUser(token);
    const { data: m } = await db.from('devices').select('member').eq('user_id', u.user?.id ?? '').maybeSingle();
    if (!m) return new Response('forbidden', { status: 403, headers: cors });
    caller = m.member;
  }

  const body = await req.json();
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { ...cors, 'content-type': 'application/json' } });

  // a chat message: only its author can ring the other person, and only for a fresh message
  if (body.message_id) {
    const { data: msg } = await db.from('messages').select('*').eq('id', body.message_id).maybeSingle();
    if (!msg || (caller && msg.author !== caller) || Date.now() - Date.parse(msg.created_at) > 5 * 60_000) return json({ sent: 0 });
    const { data: who } = await db.from('members').select('name').eq('slug', msg.author).maybeSingle();
    const to = msg.author === 'raphael' ? 'noan' : 'raphael';
    const text = msg.text.length > 140 ? msg.text.slice(0, 139) + '…' : msg.text;
    return json({ sent: await pushTo(db, [to], { title: `Message de ${who?.name ?? msg.author}`, body: text, tag: 'messages', url: './?vue=messages' }) });
  }

  const { activity_id } = body;
  const { data: a } = await db.from('activity').select('*').eq('id', activity_id).maybeSingle();
  if (!a || a.pushed) return json({ sent: 0 });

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
