import { describe, expect, it } from 'vitest';
import { at, busyFor, freeGaps, parityOf, rateSlot, recommend, weekdayOf, ymd } from './engine.ts';
import type { Task, World } from './types.ts';

// A small made-up timetable (not the real ones).
function world(): World {
  return {
    members: [
      { slug: 'raphael', name: 'Raphaël' },
      { slug: 'noan', name: 'Noan' },
    ],
    blocks: [
      { id: 'a', member: 'raphael', weekday: 1, start_min: 8 * 60, end_min: 12 * 60, parity: 'all', label: 'Cours' },
      { id: 'b', member: 'raphael', weekday: 1, start_min: 14 * 60, end_min: 16 * 60, parity: 'Q1', label: 'Cours' },
      { id: 'c', member: 'noan', weekday: 3, start_min: 8 * 60, end_min: 12 * 60, parity: 'all', label: 'Cours' },
    ],
    exceptions: [],
    tasks: [],
    settings: {
      parity_ref: { monday: '2026-11-30', parity: 'Q2' },
      vacations: [{ from: '2026-12-19', to: '2027-01-03', label: 'Noël' }],
      weekly_goal: 10,
    },
  };
}

function call(over: Partial<Task> = {}): Task {
  return {
    id: 't1', title: 'Appeler un organisme', kind: 'appel', duration_min: 15, deadline: null, not_before: null,
    priority: 2, assignee: 'raphael', phone: null, link: null, notes: null, status: 'pending', slot_start: null,
    slot_member: null, level: null, attempts: 0, created_by: null, booked_by: null,
    created_at: '', updated_at: '', ...over,
  };
}

const SUNDAY_NIGHT = at('2026-11-29', 20 * 60);

describe('calendar', () => {
  it('knows weekdays and alternating weeks', () => {
    expect(weekdayOf('2026-11-30')).toBe(1);
    expect(weekdayOf('2026-12-06')).toBe(7);
    expect(parityOf(world(), '2026-12-02')).toBe('Q2');
    expect(parityOf(world(), '2026-12-09')).toBe('Q1');
    expect(parityOf(world(), '2026-11-25')).toBe('Q1');
  });

  it('only counts a Q1 class on Q1 weeks', () => {
    expect(busyFor(world(), 'raphael', '2026-11-30')).toHaveLength(1); // Q2
    expect(busyFor(world(), 'raphael', '2026-12-07')).toHaveLength(2); // Q1
  });

  it('frees a cancelled hour without freeing the rest of the block', () => {
    const w = world();
    w.exceptions.push({ id: 'x', member: 'raphael', kind: 'free', date: '2026-11-30', weekday: null, from_date: null, start_min: 9 * 60, end_min: 10 * 60, label: '' });
    const busy = busyFor(w, 'raphael', '2026-11-30');
    expect(busy.map((b) => [new Date(b.start).getHours(), new Date(b.end).getHours()])).toEqual([[8, 9], [10, 12]]);
  });

  it('ignores school during holidays but keeps "je suis occupé"', () => {
    const w = world();
    w.exceptions.push({ id: 'y', member: 'raphael', kind: 'busy', date: '2026-12-21', weekday: null, from_date: null, start_min: 600, end_min: 660, label: 'Dentiste' });
    const busy = busyFor(w, 'raphael', '2026-12-21');
    expect(busy).toHaveLength(1);
    expect(busy[0].label).toBe('Dentiste');
  });

  it('counts a booked event as busy', () => {
    const w = world();
    w.tasks.push(call({ id: 'other', status: 'booked', slot_start: new Date(at('2026-11-30', 15 * 60)).toISOString(), slot_member: 'raphael' }));
    expect(busyFor(w, 'raphael', '2026-11-30').some((b) => b.source === 'evenement')).toBe(true);
  });

  it('finds free time both share', () => {
    const gaps = freeGaps(world(), ['raphael', 'noan'], '2026-11-30', 8 * 60, 18 * 60);
    expect(gaps.map((g) => new Date(g.start).getHours())).toEqual([12]);
  });
});

describe('rating', () => {
  it('a call during class is very bad and says why', () => {
    const r = rateSlot(world(), call(), at('2026-11-30', 10 * 60), SUNDAY_NIGHT);
    expect(r.level).toBe(1);
    expect(r.conflict).toBe(true);
    expect(r.reasons[0].text).toContain('en cours');
  });

  it('a call in office hours with room around it is very good', () => {
    const r = rateSlot(world(), call(), at('2026-12-01', 10 * 60), SUNDAY_NIGHT);
    expect(r.level).toBe(5);
  });

  it('a call at lunch is worse than mid-afternoon', () => {
    const lunch = rateSlot(world(), call(), at('2026-12-01', 12 * 60 + 30), SUNDAY_NIGHT);
    const afternoon = rateSlot(world(), call(), at('2026-12-01', 15 * 60), SUNDAY_NIGHT);
    expect(lunch.score).toBeLessThan(afternoon.score);
    expect(lunch.level).toBeLessThanOrEqual(3);
  });

  it('a call on Saturday or at 19h is bad', () => {
    expect(rateSlot(world(), call(), at('2026-12-05', 10 * 60), SUNDAY_NIGHT).level).toBeLessThanOrEqual(2);
    expect(rateSlot(world(), call(), at('2026-12-01', 19 * 60), SUNDAY_NIGHT).level).toBeLessThanOrEqual(2);
  });

  it('right after class with no margin loses points', () => {
    const tight = rateSlot(world(), call(), at('2026-11-30', 12 * 60), SUNDAY_NIGHT);
    const roomy = rateSlot(world(), call(), at('2026-11-30', 12 * 60 + 20), SUNDAY_NIGHT);
    expect(tight.score).toBeLessThan(roomy.score);
  });

  it('after the deadline is bad', () => {
    const r = rateSlot(world(), call({ deadline: '2026-12-01' }), at('2026-12-02', 15 * 60), SUNDAY_NIGHT);
    expect(r.level).toBeLessThanOrEqual(2);
  });

  it('"either of us" picks whoever is free', () => {
    const r = rateSlot(world(), call({ assignee: 'any' }), at('2026-11-30', 10 * 60), SUNDAY_NIGHT);
    expect(r.member).toBe('noan');
    expect(r.conflict).toBe(false);
  });
});

describe('recommend', () => {
  it('suggests free, well-rated, spread-out slots', () => {
    const recos = recommend(world(), call({ assignee: 'noan' }), SUNDAY_NIGHT);
    expect(recos).toHaveLength(3);
    for (const r of recos) {
      expect(r.conflict).toBe(false);
      expect(r.level).toBeGreaterThanOrEqual(4);
    }
    const days = recos.map((r) => ymd(r.start));
    for (let i = 0; i < recos.length; i++)
      for (let j = i + 1; j < recos.length; j++)
        if (days[i] === days[j]) expect(Math.abs(recos[i].start - recos[j].start)).toBeGreaterThanOrEqual(2 * 3_600_000);
  });

  it('respects "rappeler à partir de"', () => {
    const notBefore = new Date(at('2026-12-03', 0)).toISOString();
    const recos = recommend(world(), call({ not_before: notBefore }), SUNDAY_NIGHT);
    for (const r of recos) expect(ymd(r.start) >= '2026-12-03').toBe(true);
  });

  it('a meeting for both only lands where both are free', () => {
    const meeting = call({ kind: 'reunion', assignee: 'both', duration_min: 60 });
    const recos = recommend(world(), meeting, SUNDAY_NIGHT);
    const w = world();
    for (const r of recos) {
      const clash = (['raphael', 'noan'] as const).some((p) => busyFor(w, p, ymd(r.start)).some((b) => b.start < r.end && b.end > r.start));
      expect(clash).toBe(false);
    }
  });
});

describe('planAll', () => {
  it('gives each call of a list its own moment', async () => {
    const { planAll } = await import('./engine.ts');
    const tasks = [1, 2, 3, 4].map((i) => call({ id: `c${i}`, assignee: 'noan' }));
    const plan = planAll(world(), tasks, SUNDAY_NIGHT);
    const starts = tasks.map((t) => plan.get(t.id)!.start);
    expect(new Set(starts).size).toBe(4);
  });
});

describe('requests', () => {
  it('a slot waiting for an answer is held like a booking', () => {
    const w = world();
    w.tasks.push(call({ id: 'asked', status: 'requested', slot_start: new Date(at('2026-12-01', 15 * 60)).toISOString(), slot_member: 'noan' }));
    const r = rateSlot(w, call({ id: 'new', assignee: 'noan' }), at('2026-12-01', 15 * 60), SUNDAY_NIGHT);
    expect(r.conflict).toBe(true);
  });
});

describe('size of the gap between two classes', () => {
  function withBreak(): World {
    const w = world();
    // Tuesday: class 8h-10h, a 15 min break, class 10h15-12h, then a 1h30 gap, class 13h30-15h
    w.blocks.push(
      { id: 'm1', member: 'raphael', weekday: 2, start_min: 8 * 60, end_min: 10 * 60, parity: 'all', label: 'Cours' },
      { id: 'm2', member: 'raphael', weekday: 2, start_min: 10 * 60 + 15, end_min: 12 * 60, parity: 'all', label: 'Cours' },
      { id: 'm3', member: 'raphael', weekday: 2, start_min: 13 * 60 + 30, end_min: 15 * 60, parity: 'all', label: 'Cours' },
      { id: 'm4', member: 'raphael', weekday: 2, start_min: 15 * 60 + 40, end_min: 17 * 60, parity: 'all', label: 'Cours' },
    );
    return w;
  }

  it('a call squeezed into a 15 min break is very bad', () => {
    const r = rateSlot(withBreak(), call({ duration_min: 10 }), at('2026-12-01', 10 * 60 + 2), SUNDAY_NIGHT);
    expect(r.conflict).toBe(false);
    expect(r.level).toBe(1);
    expect(r.reasons.some((x) => x.text.includes('15 min'))).toBe(true);
  });

  it('a call in a 40 min gap is bad', () => {
    const r = rateSlot(withBreak(), call({ duration_min: 15 }), at('2026-12-01', 15 * 60 + 10), SUNDAY_NIGHT);
    expect(r.level).toBeLessThanOrEqual(2);
  });

  it('a gap of an hour or more is preferred', () => {
    const w = withBreak();
    const big = rateSlot(w, call(), at('2026-12-02', 10 * 60), SUNDAY_NIGHT); // free Wednesday morning
    const small = rateSlot(w, call({ duration_min: 10 }), at('2026-12-01', 10 * 60 + 2), SUNDAY_NIGHT);
    expect(big.score).toBeGreaterThan(small.score + 30);
    expect(big.reasons.some((x) => x.text.includes("aux heures d'appel"))).toBe(true);
  });

  it('suggestions never land in a short break', () => {
    const recos = recommend(withBreak(), call({ assignee: 'raphael', duration_min: 10 }), SUNDAY_NIGHT, 5);
    for (const r of recos) {
      const m = new Date(r.start).getHours() * 60 + new Date(r.start).getMinutes();
      if (ymd(r.start) === '2026-12-01') expect(m >= 10 * 60 && m < 10 * 60 + 15).toBe(false);
    }
  });
});

describe('call guide rules', () => {
  it('prefers 9h30-11h30 and 14h-16h over the edges of office hours', () => {
    const w = world();
    const inside = rateSlot(w, call(), at('2026-12-01', 10 * 60 + 30), SUNDAY_NIGHT);
    const edge = rateSlot(w, call(), at('2026-12-01', 16 * 60 + 30), SUNDAY_NIGHT);
    expect(inside.score).toBeGreaterThan(edge.score + 10);
    expect(edge.reasons.some((r) => r.text.includes('guide'))).toBe(true);
  });
});

describe('balance between the two', () => {
  it('with "either of us", the one with fewer calls this week gets the edge', () => {
    const w = world();
    // Raphaël already has 3 calls this week, Noan none
    for (let i = 0; i < 3; i++)
      w.tasks.push(call({ id: `d${i}`, status: 'done', slot_member: 'raphael', slot_start: new Date(at('2026-11-30', 17 * 60 + i * 20)).toISOString() }));
    const t = call({ id: 'new', assignee: 'any' });
    const forR = rateSlot(w, t, at('2026-12-02', 15 * 60), SUNDAY_NIGHT, 'raphael');
    const forN = rateSlot(w, t, at('2026-12-02', 15 * 60), SUNDAY_NIGHT, 'noan');
    expect(forN.score).toBeGreaterThan(forR.score);
    expect(forR.reasons.some((r) => r.text.includes('équilibre'))).toBe(true);
  });

  it('counts calls per person for the week', async () => {
    const { callsThisWeek } = await import('./engine.ts');
    const w = world();
    w.tasks.push(call({ id: 'a', status: 'done', slot_member: 'noan', slot_start: new Date(at('2026-12-01', 600)).toISOString() }));
    w.tasks.push(call({ id: 'b', status: 'booked', slot_member: 'noan', slot_start: new Date(at('2026-12-03', 600)).toISOString() }));
    w.tasks.push(call({ id: 'c', status: 'done', slot_member: 'raphael', slot_start: new Date(at('2026-12-08', 600)).toISOString() }));
    expect(callsThisWeek(w, '2026-12-02')).toEqual({ raphael: 0, noan: 2 });
  });
});

describe('suggestions for "either of us"', () => {
  function busyRaphael(): World {
    const w = world();
    // Raphaël has classes most of the guide hours, Noan is free all week
    for (const d of [1, 2, 3, 4, 5])
      w.blocks.push(
        { id: `r${d}a`, member: 'raphael', weekday: d, start_min: 9 * 60, end_min: 11 * 60 + 15, parity: 'all', label: 'Cours' },
        { id: `r${d}b`, member: 'raphael', weekday: d, start_min: 14 * 60, end_min: 15 * 60 + 40, parity: 'all', label: 'Cours' },
      );
    return w;
  }

  it('"les meilleurs" are simply the best, whoever it is', () => {
    const recos = recommend(busyRaphael(), call({ assignee: 'any' }), SUNDAY_NIGHT, 3);
    for (let i = 1; i < recos.length; i++) expect(recos[i - 1].score).toBeGreaterThanOrEqual(recos[i].score);
  });

  it('can ask for the best moments of one person only', () => {
    const recos = recommend(busyRaphael(), call({ assignee: 'any' }), SUNDAY_NIGHT, 3, 14, 'raphael');
    expect(recos).toHaveLength(3);
    for (const r of recos) expect(r.member).toBe('raphael');
  });
});

describe('calibration: the words must mean something', () => {
  it('outside the guide hours is bad, lunch is bad, only the real best is very good', () => {
    const w = world();
    expect(rateSlot(w, call(), at('2026-12-01', 16 * 60 + 30), SUNDAY_NIGHT).level).toBeLessThanOrEqual(2);
    expect(rateSlot(w, call(), at('2026-12-01', 12 * 60 + 30), SUNDAY_NIGHT).level).toBeLessThanOrEqual(2);
    expect(rateSlot(w, call(), at('2026-12-01', 10 * 60), SUNDAY_NIGHT).level).toBe(5);
  });

  it('a perfect slot is not automatically 100', () => {
    const r = rateSlot(world(), call(), at('2026-12-01', 10 * 60), SUNDAY_NIGHT);
    expect(r.score).toBeLessThan(100);
  });
});

describe('mergeBlocks', () => {
  it('joins classes that follow each other, same day and same weeks, and keeps breaks', async () => {
    const { mergeBlocks } = await import('./engine.ts');
    const b = (id: string, weekday: number, s: number, e: number, parity: 'all' | 'Q1' | 'Q2' = 'all') =>
      ({ id, member: 'noan' as const, weekday, start_min: s, end_min: e, parity, label: 'Cours' });
    const { keep, remove } = mergeBlocks([
      b('a', 1, 600, 660), b('b', 1, 660, 715), // 10h-11h + 11h-11h55: one class
      b('c', 1, 480, 535), // 8h-8h55, then a break: stays apart
      b('d', 5, 835, 890), b('e', 5, 890, 990), b('f', 5, 990, 1045), // three in a row
      b('g', 5, 780, 835, 'Q1'), // other weeks: stays apart
    ]);
    const show = keep.map((k) => `${k.weekday}:${k.start_min}-${k.end_min}:${k.parity}`).sort();
    expect(show).toEqual(['1:480-535:all', '1:600-715:all', '5:780-835:Q1', '5:835-1045:all']);
    expect(remove.sort()).toEqual(['b', 'e', 'f']);
  });
});

describe('free time that counts for a call', () => {
  it('a long free afternoon only counts its calling hours', () => {
    const w = world();
    // Tuesday: class until 15h40, then free until the evening: 6 h of free time, only 20 min in 14h-16h
    w.blocks.push({ id: 'x', member: 'raphael', weekday: 2, start_min: 13 * 60, end_min: 15 * 60 + 40, parity: 'all', label: 'Cours' });
    const r = rateSlot(w, call(), at('2026-12-01', 15 * 60 + 40), SUNDAY_NIGHT);
    expect(r.reasons.some((x) => x.text.includes("seulement 20 min aux heures d'appel"))).toBe(true);
  });
});

describe('freeWindow', () => {
  it('gives the free stretch around a slot', async () => {
    const { freeWindow } = await import('./engine.ts');
    const w = world(); // Raphaël: Monday class 8h-12h
    const win = freeWindow(w, call(), at('2026-11-30', 12 * 60 + 30), 'raphael');
    expect(new Date(win.start).getHours()).toBe(12);
    expect(new Date(win.end).getHours() * 60 + new Date(win.end).getMinutes()).toBe(21 * 60 + 30);
  });
});
