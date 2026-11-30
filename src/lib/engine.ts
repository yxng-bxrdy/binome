// The scheduling brain: who is busy when, how good a slot is, and which slots to suggest.
// Pure functions, no I/O. All times are local (the browser and Claude's Mac are both in Paris).

import type { Level, SchoolBlock, Slug, Task, World } from './types.ts';

export const DAY_START = 7 * 60; // earliest time we ever suggest
/** The call guide's hours: 9h30-11h30 and 14h-16h (minutes from midnight). */
export const CALL_WINDOWS: [number, number][] = [
  [9 * 60 + 30, 11 * 60 + 30],
  [14 * 60, 16 * 60],
];
export const DAY_END = 21 * 60 + 30; // latest end time we ever suggest
const STEP = 15;
const DAY_MS = 86_400_000;

export interface Interval {
  start: number; // epoch ms
  end: number;
  member: Slug;
  label: string;
  source: 'cours' | 'occupe' | 'evenement';
  taskId?: string;
}

export interface Reason {
  text: string;
  effect: number; // points added or removed
}

export interface Rating {
  start: number;
  end: number;
  member: Slug | 'both';
  score: number;
  level: Level;
  reasons: Reason[];
  conflict: boolean;
}

export const LEVEL_WORDS: Record<Level, string> = {
  1: 'Très mauvais',
  2: 'Mauvais',
  3: 'Moyen',
  4: 'Bon',
  5: 'Très bon',
};

// ---------- dates ----------

export function ymd(d: Date | number): string {
  const x = new Date(d);
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${x.getFullYear()}-${m}-${day}`;
}

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

/** 1 = Monday … 7 = Sunday */
export function weekdayOf(s: string): number {
  const w = parseYmd(s).getDay();
  return w === 0 ? 7 : w;
}

export function mondayOf(s: string): string {
  return addDays(s, 1 - weekdayOf(s));
}

export function at(s: string, minutes: number): number {
  const d = parseYmd(s);
  d.setMinutes(minutes);
  return d.getTime();
}

export function minutesOf(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

/** "15 min", "1 h", "1 h 30" */
export function fmtGap(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

export function fmtMin(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

export function parityOf(world: World, day: string): 'Q1' | 'Q2' {
  const ref = world.settings.parity_ref;
  const weeks = Math.round((parseYmd(mondayOf(day)).getTime() - parseYmd(ref.monday).getTime()) / (7 * DAY_MS));
  const even = ((weeks % 2) + 2) % 2 === 0;
  return even ? ref.parity : ref.parity === 'Q1' ? 'Q2' : 'Q1';
}

export function vacationOn(world: World, day: string): string | null {
  for (const v of world.settings.vacations) if (day >= v.from && day <= v.to) return v.label;
  return null;
}

// ---------- who is busy ----------

export function busyFor(world: World, member: Slug, day: string, excludeTaskId?: string): Interval[] {
  const out: Interval[] = [];
  const wd = weekdayOf(day);

  if (!vacationOn(world, day)) {
    const parity = parityOf(world, day);
    const cancelled = world.exceptions.filter((e) => e.member === member && e.kind === 'free' && e.date === day);
    for (const b of world.blocks) {
      if (b.member !== member || b.weekday !== wd) continue;
      if (b.parity !== 'all' && b.parity !== parity) continue;
      // a cancelled class only frees its own minutes, not the whole block
      let pieces: [number, number][] = [[b.start_min, b.end_min]];
      for (const c of cancelled) {
        pieces = pieces.flatMap(([s, e]): [number, number][] => {
          if (c.end_min <= s || c.start_min >= e) return [[s, e]];
          const keep: [number, number][] = [];
          if (c.start_min > s) keep.push([s, c.start_min]);
          if (c.end_min < e) keep.push([c.end_min, e]);
          return keep;
        });
      }
      for (const [s, e] of pieces) {
        if (e - s >= 5) out.push({ start: at(day, s), end: at(day, e), member, label: b.label || 'Cours', source: 'cours' });
      }
    }
  }

  for (const e of world.exceptions) {
    if (e.member !== member || e.kind !== 'busy') continue;
    const hit = e.date ? e.date === day : e.weekday === wd && (!e.from_date || day >= e.from_date);
    if (hit) out.push({ start: at(day, e.start_min), end: at(day, e.end_min), member, label: e.label || 'Occupé', source: 'occupe' });
  }

  const dayStart = at(day, 0);
  const dayEnd = dayStart + DAY_MS;
  for (const t of world.tasks) {
    // a slot waiting for an answer is held, so nobody plans on top of it
    if ((t.status !== 'booked' && t.status !== 'requested') || !t.slot_start || t.id === excludeTaskId) continue;
    const who = t.slot_member ?? t.assignee;
    if (who !== member && who !== 'both') continue;
    const s = Date.parse(t.slot_start);
    const e = s + t.duration_min * 60_000;
    if (e <= dayStart || s >= dayEnd) continue;
    out.push({ start: s, end: e, member, label: t.title, source: 'evenement', taskId: t.id });
  }

  return out.sort((a, b) => a.start - b.start);
}

/** Free stretches of at least `min` minutes between from and to (minutes of the day). */
export function freeGaps(world: World, members: Slug[], day: string, from = DAY_START, to = DAY_END, min = 30) {
  const busy = members.flatMap((m) => busyFor(world, m, day)).sort((a, b) => a.start - b.start);
  const gaps: { start: number; end: number }[] = [];
  let cursor = at(day, from);
  const stop = at(day, to);
  for (const b of busy) {
    if (b.start > cursor) gaps.push({ start: cursor, end: Math.min(b.start, stop) });
    cursor = Math.max(cursor, b.end);
    if (cursor >= stop) break;
  }
  if (cursor < stop) gaps.push({ start: cursor, end: stop });
  return gaps.filter((g) => g.end - g.start >= min * 60_000);
}

// ---------- scoring ----------

function levelFor(score: number): Level {
  if (score >= 82) return 5;
  if (score >= 68) return 4;
  if (score >= 55) return 3;
  if (score >= 35) return 2;
  return 1;
}

/** Busy intervals are the same for every slot of a day: compute them once per scan. */
type BusyCache = Map<string, Interval[]>;
function busyCached(world: World, p: Slug, day: string, excludeTaskId: string, cache?: BusyCache): Interval[] {
  if (!cache) return busyFor(world, p, day, excludeTaskId);
  const k = `${p}|${day}`;
  let v = cache.get(k);
  if (!v) cache.set(k, (v = busyFor(world, p, day, excludeTaskId)));
  return v;
}

function scoreFor(world: World, task: Task, start: number, member: Slug | 'both', now: number, cache?: BusyCache): Rating {
  const end = start + task.duration_min * 60_000;
  const day = ymd(start);
  const wd = weekdayOf(day);
  const sMin = minutesOf(start);
  const eMin = sMin + task.duration_min;
  const people: Slug[] = member === 'both' ? ['raphael', 'noan'] : [member];
  const name = (s: Slug) => world.members.find((m) => m.slug === s)?.name ?? s;
  const reasons: Reason[] = [];
  // start in the middle: a slot has to earn its "très bon"
  let score = 50;
  let conflict = false;
  const add = (effect: number, text: string) => {
    if (reasons.some((r) => r.text === text)) return; // same reason for both people counts once
    score += effect;
    reasons.push({ text, effect });
  };

  // 1. Hard problems
  if (start < now) {
    conflict = true;
    add(-80, 'Ce moment est déjà passé');
  }
  for (const p of people) {
    const busy = busyCached(world, p, day, task.id, cache);
    const clash = busy.find((b) => b.start < end && b.end > start);
    if (clash) {
      conflict = true;
      const what = clash.source === 'cours' ? 'en cours' : clash.source === 'occupe' ? `occupé (${clash.label})` : `déjà pris par « ${clash.label} »`;
      add(-80, `${name(p)} est ${what} à ce moment-là`);
      continue;
    }
    // 2. Breathing room around the slot
    const before = busy.filter((b) => b.end <= start).at(-1);
    const after = busy.find((b) => b.start >= end);
    const gapBefore = before ? (start - before.end) / 60_000 : Infinity;
    const gapAfter = after ? (after.start - end) / 60_000 : Infinity;
    const tight = Math.min(gapBefore, gapAfter);
    if (tight < 5) add(-15, `${name(p)} n'a aucune marge avec ${gapBefore < gapAfter ? 'ce qui précède' : 'ce qui suit'}`);
    else if (tight < 10) add(-7, `Moins de 10 minutes de marge pour ${name(p)}`);
    else if (tight >= 15) add(5, 'Au moins 15 min de battement avant et après');

    // 2b. How long is the gap between two classes? A 15 min break at school leaves no quiet
    // place to call from; an hour or more does.
    const solid = busy.filter((b) => b.source !== 'evenement');
    const prevSolid = solid.filter((b) => b.end <= start).at(-1);
    const nextSolid = solid.find((b) => b.start >= end);
    {
      // no class before or after: the free time runs from 7h or until 22h
      const gap = Math.round(((nextSolid?.start ?? at(day, 22 * 60)) - (prevSolid?.end ?? at(day, 7 * 60))) / 60_000);
      const g = fmtGap(gap);
      const gs = prevSolid?.end ?? at(day, 7 * 60);
      const ge = nextSolid?.start ?? at(day, 22 * 60);
      if (gap < 20) add(-60, `Simple pause de ${g} entre deux cours : impossible de s'isoler pour ${task.kind === 'appel' ? 'appeler' : 'ça'}`);
      else if (task.kind === 'appel') {
        // for a call, only the part of the free time inside the calling hours counts
        const useful = Math.round(CALL_WINDOWS.reduce((n, [a, b]) => n + Math.max(0, Math.min(ge, at(day, b)) - Math.max(gs, at(day, a))), 0) / 60_000);
        const u = fmtGap(useful);
        const of = useful === gap ? `Trou de ${g}` : `Trou de ${g}, dont ${u} aux heures d'appel`;
        if (gap < 45) add(-50, `Seulement ${g} de trou : trop court pour s'installer`);
        else if (useful < 30) add(-25, `Trou de ${g}, mais seulement ${u} aux heures d'appel (9h30-11h30, 14h-16h)`);
        else if (useful < 60) add(-5, `${of} : un peu juste`);
        else add(10, `${of} : le temps d'enchaîner les appels`);
      } else if (gap < 45) add(-50, `Seulement ${g} de trou : trop court pour s'installer`);
      else if (gap < 60) add(-15, `${g} de trou : un peu juste`);
      else add(10, `Trou de ${g} : le temps de s'installer`);
    }

    // 3. Grouping calls one after the other
    if (task.kind === 'appel') {
      const nextTo = busy.some((b) => b.source === 'evenement' && b.taskId !== task.id && (Math.abs(b.end - start) <= 15 * 60_000 || Math.abs(end - b.start) <= 15 * 60_000));
      if (nextTo) add(8, 'Juste à côté d\'un autre appel déjà prévu');
    }

    // 3b. Share the calls fairly when either of us can do it
    if (task.assignee === 'any' && member !== 'both' && task.kind === 'appel') {
      const o: Slug = p === 'raphael' ? 'noan' : 'raphael';
      const n = callsThisWeek(world, day, task.id);
      const diff = n[p] - n[o];
      if (diff >= 1) add(-Math.min(12, diff * 4), `${name(p)} a déjà ${n[p]} appel${n[p] > 1 ? 's' : ''} cette semaine, ${name(o)} ${n[o]} : on équilibre`);
      else if (diff <= -1) add(Math.min(8, -diff * 3), `${name(p)} a moins d'appels cette semaine : on équilibre`);
    }

    // 4. Heavy day
    const loaded = busy.reduce((n, b) => n + (b.end - b.start), 0) / 3_600_000;
    if (loaded >= 7) add(-5, `Journée déjà chargée pour ${name(p)} (${Math.round(loaded)} h)`);
  }

  // 5. Can the other side pick up?
  if (task.kind === 'appel') {
    if (wd >= 6) add(-40, 'Le week-end, les bureaux sont fermés');
    else if (sMin < 8 * 60 + 30 || eMin > 18 * 60) add(-45, 'Bureaux fermés à cette heure-là');
    else if (sMin < 12 * 60 && eMin > 12 * 60) add(-12, "L'appel déborde sur la pause de midi");
    else if (sMin >= 12 * 60 && sMin < 14 * 60) add(-30, 'Pause de midi, souvent personne au bureau');
    else if (eMin > 17 * 60 + 30) add(-20, 'Beaucoup de bureaux ferment vers 17h30');
    else if (sMin < 9 * 60) add(-12, 'Souvent personne au bureau avant 9h');
    else {
      // the call guide: 9h30-11h30 or 14h-16h, so as not to catch them in the middle of a training
      const inGuide = (sMin >= 9 * 60 + 30 && eMin <= 11 * 60 + 30) || (sMin >= 14 * 60 && eMin <= 16 * 60);
      if (inGuide) add(15, 'Dans les heures conseillées par le guide d\'appel');
      else add(-20, 'Hors des heures du guide (9h30-11h30, 14h-16h) : risque de tomber en pleine formation');
      if (wd >= 2 && wd <= 4) add(3, 'En milieu de semaine, on décroche plus souvent');
    }
  } else {
    if (sMin < 7 * 60 + 30) add(-20, 'Très tôt');
    else if (wd <= 5 && sMin < 8 * 60 + 30) add(-15, 'Juste avant les cours');
    if (eMin > 21 * 60) add(-20, 'Tard le soir');
    else if (wd <= 5 && sMin >= 17 * 60 + 30) add(5, 'Après les cours');
    if (task.kind === 'reunion' && member === 'both' && wd >= 6) add(5, 'Le week-end, vous avez plus de temps');
  }

  // 6. Deadline and timing
  if (task.not_before && start < Date.parse(task.not_before)) add(-30, 'Plus tôt que la date de rappel prévue');
  if (task.deadline) {
    const limit = at(task.deadline, 24 * 60);
    if (end > limit) add(-60, 'Après la date limite');
    else if (limit - end < DAY_MS) add(-3, 'La veille de la date limite : pas de deuxième essai possible');
  }
  const daysAway = (start - now) / DAY_MS;
  if (!conflict && daysAway <= 2) add(5, 'Dans les deux prochains jours');
  if (task.priority === 3 && daysAway > 3) add(-10, 'Urgent, mais placé dans plus de 3 jours');
  else if (daysAway > 7) add(-5, 'Dans plus d\'une semaine');

  score = Math.max(0, Math.min(100, score));
  const level = conflict ? 1 : levelFor(score);
  reasons.sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
  return { start, end, member, score, level, reasons, conflict };
}

/** Calls done, booked or asked for, per person, in the week of `day`. */
export function callsThisWeek(world: World, day: string, excludeTaskId?: string): Record<Slug, number> {
  const from = at(mondayOf(day), 0);
  const to = from + 7 * DAY_MS;
  const n: Record<Slug, number> = { raphael: 0, noan: 0 };
  for (const t of world.tasks) {
    if (t.kind !== 'appel' || t.id === excludeTaskId || !t.slot_start) continue;
    if (t.status !== 'done' && t.status !== 'booked' && t.status !== 'requested') continue;
    const s = Date.parse(t.slot_start);
    if (s < from || s >= to) continue;
    if (t.slot_member === 'raphael' || t.slot_member === 'both') n.raphael++;
    if (t.slot_member === 'noan' || t.slot_member === 'both') n.noan++;
  }
  return n;
}

/**
 * Join classes that follow each other without a break (same person, same day, same weeks).
 * Returns the blocks to keep (with new end times) and the ids to delete.
 */
export function mergeBlocks(blocks: SchoolBlock[]): { keep: SchoolBlock[]; remove: string[] } {
  const keep: SchoolBlock[] = [];
  const remove: string[] = [];
  const sorted = [...blocks].sort((a, b) => a.member.localeCompare(b.member) || a.weekday - b.weekday || a.parity.localeCompare(b.parity) || a.start_min - b.start_min);
  for (const b of sorted) {
    const last = keep.at(-1);
    if (last && last.member === b.member && last.weekday === b.weekday && last.parity === b.parity && b.start_min <= last.end_min) {
      last.end_min = Math.max(last.end_min, b.end_min);
      remove.push(b.id);
    } else keep.push({ ...b });
  }
  return { keep, remove };
}

/** Who can do this task. 'any' means either of the two. */
export function candidatesFor(task: Task): (Slug | 'both')[] {
  if (task.assignee === 'any') return ['raphael', 'noan'];
  return [task.assignee];
}

/** Rate one placement. With assignee 'any' and no member given, the better of the two wins. */
export function rateSlot(world: World, task: Task, start: number, now = Date.now(), member?: Slug | 'both'): Rating {
  const options = member ? [member] : candidatesFor(task);
  const rated = options.map((m) => scoreFor(world, task, start, m, now)).sort((a, b) => b.score - a.score);
  if (rated.length > 1 && rated.every((r) => r.conflict) && start >= now) {
    // nobody is free: say so instead of naming only one of the two
    const best = rated[0];
    return { ...best, reasons: [{ text: 'Vous êtes pris tous les deux à ce moment-là', effect: -80 }, ...best.reasons.filter((r) => r.effect > -80)] };
  }
  return rated[0];
}

/** The best slots for a task, spread over different moments. */
export function recommend(world: World, task: Task, now = Date.now(), count = 3, horizonDays = 14, only?: Slug): Rating[] {
  const all: Rating[] = [];
  const cache: BusyCache = new Map();
  const first = Math.ceil((now + 30 * 60_000) / (STEP * 60_000)) * STEP * 60_000;
  const notBefore = task.not_before ? Date.parse(task.not_before) : 0;
  const lastDay = task.deadline && task.deadline < addDays(ymd(now), horizonDays) ? task.deadline : addDays(ymd(now), horizonDays);
  for (let day = ymd(first); day <= lastDay; day = addDays(day, 1)) {
    for (let m = DAY_START; m + task.duration_min <= DAY_END; m += STEP) {
      const start = at(day, m);
      if (start < first || start < notBefore) continue;
      for (const who of only ? [only] : candidatesFor(task)) {
        const r = scoreFor(world, task, start, who, now, cache);
        if (!r.conflict) all.push(r);
      }
    }
  }
  all.sort((a, b) => b.score - a.score || a.start - b.start);
  const picked: Rating[] = [];
  // keep suggestions apart: never two within 2 hours of each other on the same day
  const apart = (r: Rating) => !picked.some((p) => ymd(p.start) === ymd(r.start) && Math.abs(p.start - r.start) < 2 * 3_600_000);
  for (const r of all) {
    if (!apart(r)) continue;
    picked.push(r);
    if (picked.length === count) break;
  }
  return picked;
}

/**
 * Suggest a slot for each task in order, as if the earlier ones were already booked,
 * so a list of calls gets spread out (and grouped) instead of all landing on the same moment.
 */
export function planAll(world: World, tasks: Task[], now = Date.now()): Map<string, Rating | undefined> {
  const out = new Map<string, Rating | undefined>();
  const planned: Task[] = [];
  for (const t of tasks) {
    const r = recommend({ ...world, tasks: [...world.tasks, ...planned] }, t, now, 1)[0];
    out.set(t.id, r);
    if (r) planned.push({ ...t, status: 'booked', slot_start: new Date(r.start).toISOString(), slot_member: r.member });
  }
  return out;
}

/**
 * The free stretch around a slot for one person (or both), ignoring the task itself:
 * the range in which the slot can be moved earlier or later.
 */
export function freeWindow(world: World, task: Task, start: number, member: Slug | 'both'): { start: number; end: number } {
  const day = ymd(start);
  const people: Slug[] = member === 'both' ? ['raphael', 'noan'] : [member];
  const busy = people.flatMap((p) => busyFor(world, p, day, task.id));
  const end = start + task.duration_min * 60_000;
  let from = at(day, DAY_START);
  let to = at(day, DAY_END);
  for (const b of busy) {
    if (b.end <= start) from = Math.max(from, b.end);
    if (b.start >= end) to = Math.min(to, b.start);
  }
  return { start: from, end: to };
}

/** Free time both have together (for meetings). */
export function sharedFree(world: World, day: string, min = 30) {
  return freeGaps(world, ['raphael', 'noan'], day, 8 * 60, 21 * 60, min);
}
