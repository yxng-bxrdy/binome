import { describe, expect, it } from 'vitest';
import { readHalf, toSegments, writeHalf } from './timetable.ts';
import type { SchoolBlock } from './types.ts';

const b = (id: string, weekday: number, s: number, e: number, parity: 'all' | 'Q1' | 'Q2' = 'all'): SchoolBlock =>
  ({ id, member: 'noan', weekday, start_min: s, end_min: e, parity, label: 'Cours' });
let n = 0;
const id = () => `n${++n}`;

describe('reading a day', () => {
  it('turns classes into "morning from … to …, pause at … for …"', () => {
    const blocks = [b('a', 1, 535, 590), b('b', 1, 605, 715), b('c', 1, 780, 890), b('d', 1, 960, 1015)];
    expect(readHalf(blocks, 'noan', 1, 'am', 'Q2')).toEqual({ start: 535, end: 715, pauses: [{ at: 590, minutes: 15 }] });
    expect(readHalf(blocks, 'noan', 1, 'pm', 'Q2')).toEqual({ start: 780, end: 1015, pauses: [{ at: 890, minutes: 70 }] });
    expect(readHalf(blocks, 'noan', 3, 'pm', 'Q2')).toBeNull();
  });

  it('only counts the classes of the chosen week', () => {
    const blocks = [b('a', 5, 480, 535, 'Q2'), b('b', 5, 535, 590)];
    expect(readHalf(blocks, 'noan', 5, 'am', 'Q1')?.start).toBe(535);
    expect(readHalf(blocks, 'noan', 5, 'am', 'Q2')?.start).toBe(480);
  });
});

describe('writing a day', () => {
  it('cuts the pauses out', () => {
    expect(toSegments({ start: 480, end: 720, pauses: [{ at: 600, minutes: 15 }] })).toEqual([[480, 600], [615, 720]]);
  });

  it('stores once for every week when both weeks are the same', () => {
    const blocks = [b('a', 2, 480, 600)];
    const r = writeHalf(blocks, 'noan', 2, 'am', 'Q1', { start: 480, end: 720, pauses: [{ at: 600, minutes: 15 }] }, id);
    // week 2 still has 480-600 only, so they differ: week 1 gets its own classes, week 2 keeps its own
    expect(r.remove).toEqual(['a']);
    expect(r.upsert.map((x) => `${x.start_min}-${x.end_min}:${x.parity}`)).toEqual(['480-600:all', '615-720:Q1']);
    const again = writeHalf(r.upsert, 'noan', 2, 'am', 'Q2', { start: 480, end: 720, pauses: [{ at: 600, minutes: 15 }] }, id);
    expect(again.upsert.map((x) => `${x.start_min}-${x.end_min}:${x.parity}`)).toEqual(['480-600:all', '615-720:all']);
  });

  it('"pas cours" removes that half for the chosen week only', () => {
    const blocks = [b('a', 3, 800, 1000)];
    const r = writeHalf(blocks, 'noan', 3, 'pm', 'Q1', null, id);
    expect(r.upsert.map((x) => `${x.start_min}-${x.end_min}:${x.parity}`)).toEqual(['800-1000:Q2']);
  });

  it('leaves the other half of the day alone', () => {
    const blocks = [b('a', 1, 480, 600), b('p', 1, 800, 900)];
    const r = writeHalf(blocks, 'noan', 1, 'am', 'Q1', { start: 480, end: 660, pauses: [] }, id);
    expect(r.remove).toEqual(['a']);
  });
});

describe('daily breaks', () => {
  it('a break between two classes is school time, not a free period', async () => {
    const { normalizeMember } = await import('./timetable.ts');
    const pauses = [{ start: 620, end: 635 }]; // 10h20-10h35
    const blocks = [b('a', 4, 815, 925, 'Q2'), b('b', 4, 940, 1050, 'Q2'), b('c', 4, 815, 1050, 'Q1')]; // jeudi: 13h35-15h25 + 15h40-17h30 (S2), 13h35-17h30 (S1)
    expect(readHalf(blocks, 'noan', 4, 'pm', 'Q2', [{ start: 925, end: 940 }])).toEqual({ start: 815, end: 1050, pauses: [] });
    const r = normalizeMember(blocks, 'noan', [{ start: 925, end: 940 }, ...pauses], id);
    expect(r.remove.sort()).toEqual(['a', 'b', 'c']);
    expect(r.upsert.map((x) => `${x.weekday}:${x.start_min}-${x.end_min}:${x.parity}`)).toEqual(['4:815-1050:all']);
  });
});
