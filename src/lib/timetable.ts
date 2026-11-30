// A school day described the way students say it: "le matin de 8h à 12h, pause à 10h de 15 min".
// Converts between that and the stored class blocks, keeping weeks 1 and 2 apart only when they differ.

import type { Parity, SchoolBlock, Slug } from './types.ts';

export type Half = 'am' | 'pm';
export interface Pause {
  at: number; // minutes from midnight
  minutes: number;
}
/** A break every school day (récré), e.g. 10h20-10h35. Counted as school time, never as free time. */
export interface DailyPause {
  start: number;
  end: number;
}

/** A half-day: from start to end, minus its free periods ("trous", stored in `pauses`). */
export interface HalfDay {
  start: number;
  end: number;
  pauses: Pause[];
}

const NOON = 12 * 60; // a class starting at noon or later is in the afternoon
export const halfOf = (b: { start_min: number }): Half => (b.start_min < NOON ? 'am' : 'pm');

type Seg = [number, number];

const inPause = (from: number, to: number, pauses: DailyPause[]) => pauses.some((p) => from >= p.start && to <= p.end);

function segmentsFor(blocks: SchoolBlock[], member: Slug, weekday: number, half: Half, week: 'Q1' | 'Q2', pauses: DailyPause[] = []): Seg[] {
  const segs = blocks
    .filter((b) => b.member === member && b.weekday === weekday && halfOf(b) === half && (b.parity === 'all' || b.parity === week))
    .map((b): Seg => [b.start_min, b.end_min])
    .sort((a, b) => a[0] - b[0]);
  // join overlapping or touching pieces
  const out: Seg[] = [];
  for (const s of segs) {
    const last = out.at(-1);
    // touching pieces, or pieces separated only by a daily break, are one stretch of school
    if (last && (s[0] <= last[1] || inPause(last[1], s[0], pauses))) last[1] = Math.max(last[1], s[1]);
    else out.push([s[0], s[1]]);
  }
  return out;
}

/** The morning or afternoon of a day, for one week, as start, end and pauses. */
export function readHalf(blocks: SchoolBlock[], member: Slug, weekday: number, half: Half, week: 'Q1' | 'Q2', pauses: DailyPause[] = []): HalfDay | null {
  const segs = segmentsFor(blocks, member, weekday, half, week, pauses);
  if (!segs.length) return null;
  const holes: Pause[] = [];
  for (let i = 1; i < segs.length; i++) holes.push({ at: segs[i - 1][1], minutes: segs[i][0] - segs[i - 1][1] });
  return { start: segs[0][0], end: segs.at(-1)![1], pauses: holes };
}

/** Pieces of class time once the pauses are cut out. Pauses outside the half-day are ignored. */
export function toSegments(h: HalfDay): Seg[] {
  const cuts = h.pauses
    .filter((p) => p.minutes > 0 && p.at > h.start && p.at < h.end)
    .sort((a, b) => a.at - b.at);
  const out: Seg[] = [];
  let cursor = h.start;
  for (const p of cuts) {
    if (p.at > cursor) out.push([cursor, p.at]);
    cursor = Math.max(cursor, Math.min(h.end, p.at + p.minutes));
  }
  if (cursor < h.end) out.push([cursor, h.end]);
  return out;
}

const same = (a: Seg[], b: Seg[]) => a.length === b.length && a.every((s, i) => s[0] === b[i][0] && s[1] === b[i][1]);

/**
 * Save the morning or afternoon of one day for one week (null = no class).
 * If the other week ends up identical, the classes are stored once for "every week".
 */
export function writeHalf(
  blocks: SchoolBlock[],
  member: Slug,
  weekday: number,
  half: Half,
  week: 'Q1' | 'Q2',
  value: HalfDay | null,
  newId: () => string,
  pauses: DailyPause[] = [],
): { upsert: SchoolBlock[]; remove: string[] } {
  const other = week === 'Q1' ? 'Q2' : 'Q1';
  const mine = value ? toSegments(value) : [];
  const theirs = segmentsFor(blocks, member, weekday, half, other, pauses);
  const remove = blocks.filter((b) => b.member === member && b.weekday === weekday && halfOf(b) === half).map((b) => b.id);
  const make = (segs: Seg[], parity: Parity) =>
    segs.map(([s, e]): SchoolBlock => ({ id: newId(), member, weekday, start_min: s, end_min: e, parity, label: 'Cours' }));
  // pieces that are the same both weeks are stored once; the rest per week
  const key = (s: Seg) => `${s[0]}-${s[1]}`;
  const shared = mine.filter((s) => theirs.some((t) => key(t) === key(s)));
  const onlyMine = mine.filter((s) => !shared.some((t) => key(t) === key(s)));
  const onlyTheirs = theirs.filter((s) => !shared.some((t) => key(t) === key(s)));
  const upsert = same(mine, theirs) ? make(mine, 'all') : [...make(shared, 'all'), ...make(onlyMine, week), ...make(onlyTheirs, other)];
  return { upsert, remove };
}

/** Rewrite all of a person's classes so daily breaks are inside the class stretches (one-off cleanup). */
export function normalizeMember(blocks: SchoolBlock[], member: Slug, pauses: DailyPause[], newId: () => string) {
  let list = blocks.slice();
  const remove = new Set<string>();
  for (let d = 1; d <= 7; d++)
    for (const half of ['am', 'pm'] as Half[]) {
      for (const week of ['Q1', 'Q2'] as const) {
        const v = readHalf(list, member, d, half, week, pauses);
        const r = writeHalf(list, member, d, half, week, v, newId, pauses);
        r.remove.forEach((id) => remove.add(id));
        list = [...list.filter((b) => !r.remove.includes(b.id)), ...r.upsert];
      }
    }
  const ids = new Set(blocks.map((b) => b.id));
  const added = list.filter((b) => b.member === member && !ids.has(b.id));
  return { upsert: added, remove: [...remove].filter((id) => ids.has(id)) };
}
