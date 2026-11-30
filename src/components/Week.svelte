<script lang="ts">
  // The week on a large screen. In each day: you on the left, the other on the right.
  // Empty paper = free; yellow = both free.
  import { addDays, at, busyFor, freeGaps, minutesOf, parityOf, vacationOn, ymd, type Rating } from '../lib/engine.ts';
  import { store } from '../lib/store.svelte.ts';
  import { dayLetter, hour, longDate } from '../lib/format.ts';
  import { stack } from '../lib/stack.ts';
  import type { Slug, Task } from '../lib/types.ts';

  let {
    monday,
    recos = [],
    showShared = false,
    onday,
    ontask,
  }: {
    monday: string;
    recos?: Rating[];
    showShared?: boolean;
    onday: (day: string) => void;
    ontask: (t: Task) => void;
  } = $props();

  const FROM = 7;
  const TO = 21;
  const hours = Array.from({ length: TO - FROM + 1 }, (_, i) => FROM + i);
  const top = (ms: number) => ((minutesOf(ms) / 60 - FROM) / (TO - FROM)) * 100;
  const height = (s: number, e: number) => ((e - s) / 3_600_000 / (TO - FROM)) * 100;

  const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  const today = $derived(ymd(store.now));
  const people: Slug[] = $derived(store.me === 'noan' ? ['noan', 'raphael'] : ['raphael', 'noan']);

  const columns = $derived(
    days.map((day) => {
      const vacation = vacationOn(store.world, day);
      const ink = people.flatMap((p) => busyFor(store.world, p, day).filter((b) => b.source !== 'evenement'));
      const dayStart = at(day, 0);
      const events = store.data.tasks
        .filter((t) => (t.status === 'booked' || t.status === 'requested') && t.slot_start && Date.parse(t.slot_start) >= dayStart && Date.parse(t.slot_start) < dayStart + 86_400_000)
        .map((t) => ({ t, s: Date.parse(t.slot_start!), e: Date.parse(t.slot_start!) + t.duration_min * 60_000 }))
        ;
      // never two calls on top of each other: push close ones down (36 px minimum on a 644 px column)
      const placed = stack(
        events.map((ev) => {
          const who = ev.t.slot_member ?? ev.t.assignee;
          return { top: top(ev.s), height: height(ev.s, ev.e), lanes: who === 'both' ? [0, 1] : [who === people[0] ? 0 : 1] };
        }),
        (36 / (14 * 46)) * 100,
        0.35,
      ).map((p, i) => ({ ...events[i], vtop: p.top, vh: p.height }));
      const marks = recos.map((r, i) => ({ r, i })).filter(({ r }) => ymd(r.start) === day);
      const weekend = new Date(dayStart).getDay() % 6 === 0;
      const shared = showShared && !weekend ? freeGaps(store.world, people, day, 8 * 60, 19 * 60, 45) : [];
      return { day, vacation, ink, events: placed, marks, shared, weekend };
    }),
  );

  const nowTop = $derived(top(store.now));
  const nowVisible = $derived(minutesOf(store.now) >= FROM * 60 && minutesOf(store.now) <= TO * 60);
</script>

<div class="week" style="--rows: {TO - FROM}">
  <div class="heads">
    <span class="corner tabular">{parityOf(store.world, monday) === 'Q1' ? 'sem. 1' : 'sem. 2'}</span>
    {#each columns as c (c.day)}
      <button class="head" class:today={c.day === today} class:weekend={c.weekend} onclick={() => onday(c.day)} aria-label="Voir le détail de {longDate(c.day)}">
        <span class="dname">{dayLetter(at(c.day, 600))}</span>
        <span class="dnum tabular">{Number(c.day.slice(8))}</span>
      </button>
    {/each}
  </div>

  <div class="grid">
    <div class="gutter" aria-hidden="true">
      {#each hours as h}
        <span class="hour tabular" style="top: {((h - FROM) / (TO - FROM)) * 100}%">{h}h</span>
      {/each}
    </div>

    {#each columns as c (c.day)}
      <div class="col" class:weekend={c.weekend} class:past={c.day < today} role="button" tabindex="-1" onclick={() => onday(c.day)} onkeydown={() => {}}>
        {#each hours.slice(1, -1) as h}
          <i class="rule" style="top: {((h - FROM) / (TO - FROM)) * 100}%" aria-hidden="true"></i>
        {/each}

        {#if c.vacation}
          <span class="vacation">{c.vacation}</span>
        {/if}

        {#each c.shared as g}
          <i class="shared" style="top: {top(g.start)}%; height: {height(g.start, g.end)}%" aria-hidden="true"></i>
        {/each}

        {#each c.ink as b}
          <span
            class="ink {b.member}"
            class:right={b.member !== people[0]}
            class:busy={b.source === 'occupe'}
            style="top: {top(b.start)}%; height: {height(b.start, b.end)}%"
            title="{b.member === store.me ? 'Toi' : store.name(b.member)} : {b.source === 'cours' ? 'cours' : b.label}, {hour(b.start)}-{hour(b.end)}"
          >
            {#if b.end - b.start >= 50 * 60_000}<span class="bl">{b.source === 'cours' ? 'Cours' : b.label}</span>{/if}
          </span>
        {/each}

        {#each c.marks as { r, i } (r.start + r.member)}
          <span class="mark" style:--c="var(--l{r.level})" style="top: {top(r.start)}%; height: max(18px, {height(r.start, r.end)}%)" aria-label="Conseil {i + 1} : {hour(r.start)}">
            {i + 1}
          </span>
        {/each}

        {#each c.events as ev (ev.t.id)}
          {@const who = ev.t.slot_member ?? ev.t.assignee}
          <button
            class="event {who}"
            class:lane2={who !== 'both' && who !== people[0]}
            class:lane1={who === people[0]}
            style:--c={ev.t.level ? `var(--l${ev.t.level})` : 'var(--muted)'}
            class:waiting={ev.t.status === 'requested'}
            style="top: {ev.vtop}%; height: {ev.vh}%"
            onclick={(e) => (e.stopPropagation(), ontask(ev.t))}
            aria-label="{ev.t.title}, {hour(ev.s)}"
          >
            <span class="etime tabular">{hour(ev.s)}</span>
            <span class="etitle">{ev.t.title}</span>
          </button>
        {/each}

        {#if c.day === today && nowVisible}
          <i class="now" style="top: {nowTop}%" aria-hidden="true"></i>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .week {
    --h: 40px;
    --gutter: 34px;
    user-select: none;
  }
  .heads,
  .grid {
    display: grid;
    grid-template-columns: var(--gutter) repeat(5, minmax(0, 1fr)) repeat(2, minmax(0, 0.62fr));
    column-gap: 3px;
  }
  .heads {
    position: sticky;
    top: var(--top-bar);
    transition: top 0.3s cubic-bezier(0.32, 0.72, 0, 1);
    z-index: 6;
    background: var(--paper);
    padding: 0.4rem 0 0.5rem;
  }
  .corner {
    align-self: end;
    font-size: 0.68rem;
    color: var(--muted);
    line-height: 1.1;
    padding-bottom: 0.3rem;
  }
  .head {
    display: grid;
    justify-items: center;
    gap: 0.1rem;
    padding: 0.2rem 0;
    border-radius: var(--r-s);
  }
  .dname {
    font-size: 0.72rem;
    color: var(--ink-2);
  }
  .dnum {
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.35rem;
    line-height: 1;
    width: 2.1rem;
    height: 2.1rem;
    display: grid;
    place-items: center;
    border-radius: 50%;
    font-variation-settings: 'wdth' 80;
  }
  .today .dnum {
    background: var(--ink);
    color: var(--paper);
  }
  .weekend .dname,
  .weekend .dnum {
    color: var(--muted);
  }
  .today.weekend .dnum {
    color: var(--paper);
  }

  .grid {
    height: calc(var(--rows) * var(--h));
  }
  .gutter {
    position: relative;
  }
  .hour {
    position: absolute;
    right: 4px;
    transform: translateY(-50%);
    font-size: 0.66rem;
    color: var(--muted);
  }
  .hour:first-child {
    transform: none;
  }
  .hour:last-child {
    transform: translateY(-100%);
  }

  .col {
    position: relative;
    border-radius: 8px;
    background: var(--paper);
    box-shadow: inset 0 0 0 1px var(--rule);
    overflow: hidden;
    cursor: pointer;
    outline: none;
  }
  .col.weekend {
    background: var(--paper-2);
  }
  .col.past {
    opacity: 0.55;
  }
  .rule {
    position: absolute;
    left: 0;
    right: 0;
    height: 0;
    border-top: 1px dashed var(--rule);
  }
  .vacation {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    writing-mode: vertical-rl;
    font-size: 0.75rem;
    color: var(--muted);
    letter-spacing: 0.02em;
  }

  /* two lanes side by side: you on the left */
  .ink {
    position: absolute;
    left: 2px;
    width: calc(50% - 3px);
    overflow: hidden;
    border-radius: 4px;
    padding: 3px 0 0 5px;
    font-size: 0.66rem;
    font-weight: 600;
    color: var(--ink-2);
  }
  .ink.right {
    left: calc(50% + 1px);
  }
  .ink.raphael {
    background: color-mix(in srgb, var(--pink) 22%, var(--paper));
    border-left: 3px solid var(--pink);
  }
  .ink.noan {
    background: color-mix(in srgb, var(--blue) 20%, var(--paper));
    border-left: 3px solid var(--blue);
  }
  .ink.busy.raphael {
    background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--pink) 26%, var(--paper)) 0 5px, var(--paper) 5px 10px);
  }
  .ink.busy.noan {
    background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--blue) 24%, var(--paper)) 0 5px, var(--paper) 5px 10px);
  }
  .bl {
    display: none;
  }
  @media (min-width: 1100px) {
    .bl {
      display: block;
    }
  }

  .shared {
    position: absolute;
    left: 0;
    right: 0;
    background: color-mix(in srgb, var(--marker) 34%, transparent);
    border-top: 1.5px solid var(--marker);
    border-bottom: 1.5px solid var(--marker);
  }
  .mark {
    position: absolute;
    left: -2px;
    right: -2px;
    display: grid;
    place-items: center;
    background: var(--c);
    color: #fff;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 0.8rem;
    border-radius: 3px;
    transform: rotate(-1.2deg);
    z-index: 3;
    animation: swipe 0.45s var(--ease) both;
  }
  .mark:nth-of-type(2n) {
    transform: rotate(0.8deg);
  }
  @keyframes swipe {
    from {
      clip-path: inset(0 100% 0 0);
    }
    to {
      clip-path: inset(0 0 0 0);
    }
  }

  .event {
    position: absolute;
    left: 2px;
    right: 2px;
    z-index: 4;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    overflow: hidden;
    padding: 2px 3px;
    border-radius: 4px;
    background: var(--ink);
    color: var(--paper);
    text-align: left;
    font-size: 0.62rem;
    line-height: 1.15;
    box-shadow: 0 0 0 1.5px var(--paper), inset -4px 0 0 var(--c);
  }
  /* a booked slot sits in the column of the person who does it (both: across the day) */
  .event.lane1 {
    right: calc(50% + 1px);
  }
  .event.lane2 {
    left: calc(50% + 1px);
  }
  .event.raphael {
    border-left: 3px solid var(--pink);
  }
  .event.noan {
    border-left: 3px solid var(--blue);
  }
  .event.both {
    border-left: 3px solid var(--pink);
    border-right: 3px solid var(--blue);
  }
  .event.waiting {
    background: var(--paper);
    color: var(--ink);
    outline: 1.5px dashed var(--ink);
    outline-offset: -1.5px;
  }
  .etime {
    font-weight: 600;
  }
  .etitle {
    display: none;
  }
  .now {
    position: absolute;
    left: -3px;
    right: 0;
    height: 2px;
    background: var(--ink);
    z-index: 5;
  }
  .now::before {
    content: '';
    position: absolute;
    left: 0;
    top: -3px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ink);
  }

  @media (min-width: 900px) {
    .week {
      --h: 46px;
      --gutter: 42px;
    }
    .heads,
    .grid {
      column-gap: 6px;
    }
    .event {
      font-size: 0.72rem;
      padding: 3px 6px;
    }
    .etitle {
      display: block;
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
      max-width: 100%;
    }
    .dnum {
      font-size: 1.6rem;
      width: 2.5rem;
      height: 2.5rem;
    }
  }
</style>
