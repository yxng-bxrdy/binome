// Claude's door into Binôme. Run with Node 24+ (TypeScript runs directly):
//   node tools/binome.ts etat
//   node tools/binome.ts ajouter '{"title":"Appeler X","phone":"03…","assignee":"any"}'
//   node tools/binome.ts importer fichier.json      (a JSON array of tasks)
//   node tools/binome.ts modifier <id> '{"deadline":"2026-12-12"}'
//   node tools/binome.ts occupe '{"member":"noan","date":"2026-12-03","start":"17:00","end":"19:00","label":"Sport"}'
//   node tools/binome.ts annule-cours '{"member":"noan","date":"2026-12-03","start":"13:55","end":"14:50"}'
//   node tools/binome.ts seed private/seed.json     (first setup only)
//   node tools/binome.ts guide private/guide.json   (the call guide)
//   node tools/binome.ts reponses                   (answers of finished calls, for the vault)
//   node tools/binome.ts signalements               (reports waiting for Claude)
//   node tools/binome.ts avancement <id> 50 "Correction en cours" [en_cours|fait|question|impossible] ["réponse"]
//
// Keys come from ~/.config/binome/env (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY). Never commit them.

import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { LEVEL_WORDS, mergeBlocks, recommend } from '../src/lib/engine.ts';
import { normalizeMember } from '../src/lib/timetable.ts';
import type { Activity, Task, World } from '../src/lib/types.ts';

const env: Record<string, string> = {};
try {
  for (const line of readFileSync(join(homedir(), '.config/binome/env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {
  console.error('Fichier ~/.config/binome/env introuvable (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).');
  process.exit(1);
}
const URL_ = env.SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const headers = { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' };

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } });
  const text = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${text}`);
  return text ? JSON.parse(text) : null;
}
const get = (path: string) => rest(path);
const upsert = (table: string, rows: unknown) =>
  rest(table, { method: 'POST', headers: { prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) });
const patch = (table: string, id: string, body: unknown) =>
  rest(`${table}?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { prefer: 'return=minimal' }, body: JSON.stringify(body) });

async function world(): Promise<World & { activity: Activity[] }> {
  const [members, blocks, exceptions, tasks, settingsRows, activity] = await Promise.all([
    get('members?select=slug,name'),
    get('school_blocks?select=*'),
    get('exceptions?select=*'),
    get('tasks?select=*'),
    get('settings?select=*'),
    get('activity?select=*&order=created_at.desc&limit=20'),
  ]);
  const settings: Record<string, unknown> = { parity_ref: { monday: '2026-11-30', parity: 'Q2' }, vacations: [], weekly_goal: 10 };
  for (const r of settingsRows) settings[r.key] = r.value;
  return { members, blocks, exceptions, tasks, settings: settings as unknown as World['settings'], activity };
}

async function log(type: Activity['type'], message: string, task_id: string | null, target: Activity['target'] = 'both') {
  const a = { id: randomUUID(), type, actor: 'claude', task_id, message, target, created_at: new Date().toISOString() };
  await upsert('activity', a);
  // the push function recognises Claude by the server secret
  const r = await fetch(`${URL_}/functions/v1/push`, {
    method: 'POST',
    headers: { ...headers, 'x-cron-secret': env.CRON_SECRET ?? '' },
    body: JSON.stringify({ activity_id: a.id }),
  }).catch(() => null);
  if (!r?.ok) console.error(`Notification non envoyée (${r?.status ?? 'réseau'}). Le message est quand même dans le fil.`);
}

function toTask(input: Partial<Task> & { title: string }): Task {
  const now = new Date().toISOString();
  return {
    id: randomUUID(), kind: 'appel', duration_min: 15, deadline: null, not_before: null, priority: 2, assignee: 'any',
    phone: null, link: null, notes: null, status: 'pending', slot_start: null, slot_member: null, level: null, attempts: 0,
    created_by: 'claude', booked_by: null, created_at: now, updated_at: now, ...input,
  };
}

const when = (ms: number) =>
  new Date(ms).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

const hm = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + (m || 0);
};

const [cmd, a1, a2] = process.argv.slice(2);

switch (cmd) {
  case 'etat': {
    const w = await world();
    const name = (s: string) => w.members.find((m) => m.slug === s)?.name ?? s;
    const pending = w.tasks.filter((t) => t.status === 'pending');
    const booked = w.tasks.filter((t) => t.status === 'booked').sort((a, b) => a.slot_start!.localeCompare(b.slot_start!));
    console.log(JSON.stringify({
      a_placer: pending.map((t) => ({ id: t.id, titre: t.title, pour: t.assignee, limite: t.deadline, essais: t.attempts })),
      reserves: booked.map((t) => ({ id: t.id, titre: t.title, quand: when(Date.parse(t.slot_start!)), pour: name(t.slot_member ?? t.assignee), note: t.level ? LEVEL_WORDS[t.level as 1] : null })),
      faits: w.tasks.filter((t) => t.status === 'done').map((t) => ({ titre: t.title, le: t.updated_at.slice(0, 10) })),
      fil: w.activity.slice(0, 10).map((a) => `${a.created_at.slice(0, 16)} ${a.message}`),
    }, null, 2));
    break;
  }
  case 'ajouter':
  case 'importer': {
    const list: (Partial<Task> & { title: string })[] = cmd === 'ajouter' ? [JSON.parse(a1)] : JSON.parse(readFileSync(a1, 'utf8'));
    const tasks = list.map(toTask);
    await upsert('tasks', tasks);
    const w = await world();
    const best = recommend(w, tasks[0], Date.now(), 1)[0];
    const name = (s: string) => w.members.find((m) => m.slug === s)?.name ?? s;
    const reco = best ? ` Premier bon moment : ${when(best.start)}${best.member === 'both' ? '' : ` pour ${name(best.member)}`} (${LEVEL_WORDS[best.level].toLowerCase()}).` : '';
    const msg = tasks.length === 1 ? `Claude a ajouté « ${tasks[0].title} ».${reco}` : `Claude a ajouté ${tasks.length} événements à placer.${reco}`;
    await log(tasks.length === 1 ? 'reco' : 'added', msg, tasks.length === 1 ? tasks[0].id : null);
    console.log(`${tasks.length} ajouté(s). ${msg}`);
    break;
  }
  case 'modifier': {
    await patch('tasks', a1, { ...JSON.parse(a2), updated_at: new Date().toISOString() });
    console.log('Modifié.');
    break;
  }
  case 'occupe':
  case 'annule-cours': {
    const x = JSON.parse(a1);
    await upsert('exceptions', {
      id: randomUUID(), member: x.member, kind: cmd === 'occupe' ? 'busy' : 'free', date: x.weekday ? null : x.date,
      weekday: x.weekday ?? null, from_date: x.weekday ? x.date ?? null : null, start_min: hm(x.start), end_min: hm(x.end),
      label: x.label ?? (cmd === 'occupe' ? 'Occupé' : 'Cours annulé'),
    });
    console.log('Noté.');
    break;
  }
  case 'maj': {
    // a new version is online: tell both, with what changed
    await log('update', `Binôme est à jour : ${a1}. Ferme et rouvre l'appli pour avoir la nouvelle version.`, null, 'both');
    console.log('Prévenus.');
    break;
  }
  case 'simplifier': {
    // join classes that follow each other (after someone typed them one by one); a backup is saved first
    const w = await world();
    writeFileSync(`private/backup-cours-${Date.now()}.json`, JSON.stringify(w.blocks, null, 1));
    const { keep, remove } = mergeBlocks(w.blocks);
    const changed = keep.filter((k) => w.blocks.find((b) => b.id === k.id)?.end_min !== k.end_min);
    if (changed.length) await upsert('school_blocks', changed);
    for (const id of remove) await rest(`school_blocks?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    console.log(`${w.blocks.length} cours avant, ${keep.length} après (${remove.length} regroupés).`);
    break;
  }
  case 'signalements': {
    // reports waiting for Claude, oldest first (stuck "en_cours" ones included, to resume them)
    const all = await get('reports?select=*&order=created_at.asc');
    const todo = all.filter((r: { status: string }) => r.status === 'recu' || r.status === 'en_cours');
    console.log(JSON.stringify(todo, null, 2));
    break;
  }
  case 'avancement': {
    // node tools/binome.ts avancement <id> <pourcent> "<étape>" [statut] ["réponse"]
    const [id, pct, step, status, reply] = process.argv.slice(3);
    const body: Record<string, unknown> = { progress: Math.max(0, Math.min(100, Number(pct))), step, heartbeat_at: new Date().toISOString() };
    body.status = status ?? 'en_cours';
    if (reply) body.reply = reply;
    await patch('reports', id, body);
    if (status === 'question' || status === 'impossible') {
      const r = (await get(`reports?select=member&id=eq.${encodeURIComponent(id)}`))[0];
      if (r) await log('retry', `Claude a une réponse sur ton signalement : ${reply ?? step}`, null, r.member);
    }
    console.log(`Signalement ${id.slice(0, 8)} : ${body.progress} %, ${step}`);
    break;
  }
  case 'pauses': {
    // node tools/binome.ts pauses noan '[["9:50","10:05"],["14:50","15:05"]]'
    const member = a1 as 'raphael' | 'noan';
    const list = (JSON.parse(a2) as [string, string][]).map(([x, y]) => ({ start: hm(x), end: hm(y) }));
    const w = await world();
    const cur = (w.settings as unknown as { daily_pauses?: Record<string, unknown> }).daily_pauses ?? {};
    await upsert('settings', [{ key: 'daily_pauses', value: { ...cur, [member]: list } }]);
    writeFileSync(`private/backup-cours-${Date.now()}.json`, JSON.stringify(w.blocks, null, 1));
    const r = normalizeMember(w.blocks, member, list, () => randomUUID());
    for (const id of r.remove) await rest(`school_blocks?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (r.upsert.length) await upsert('school_blocks', r.upsert);
    console.log(`Pauses de ${member} notées ; ${r.remove.length} cours remplacés par ${r.upsert.length}.`);
    break;
  }
  case 'guide': {
    // the call guide + the yes/no test, kept in the database rather than in the public code
    const g = JSON.parse(readFileSync(a1, 'utf8'));
    await upsert('settings', [{ key: 'call_guide', value: g }]);
    console.log(`Guide chargé : ${g.steps.length} étapes.`);
    break;
  }
  case 'reponses': {
    // answers of finished calls, to copy into the vault's call list
    const w = await world();
    const done = w.tasks.filter((t) => t.kind === 'appel' && t.status === 'done');
    console.log(JSON.stringify(done.map((t) => ({ titre: t.title, notes: t.notes, resultat: t.outcome, par: t.slot_member, le: t.updated_at.slice(0, 10), reponses: t.answers })), null, 2));
    break;
  }
  case 'seed': {
    const s = JSON.parse(readFileSync(a1, 'utf8'));
    await upsert('members', s.members.map((m: { slug: string; name: string }) => ({ slug: m.slug, name: m.name })));
    await upsert('school_blocks', s.blocks);
    await upsert('exceptions', s.exceptions);
    await upsert('settings', Object.entries(s.settings).map(([key, value]) => ({ key, value })));
    console.log(`Chargé : ${s.blocks.length} cours, ${s.exceptions.length} exceptions.`);
    break;
  }
  default:
    console.log('Commandes : etat, ajouter, importer, modifier, occupe, annule-cours, guide, reponses, signalements, avancement, maj, simplifier, seed');
}
