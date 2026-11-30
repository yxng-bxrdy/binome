<script lang="ts">
  // Phone view: one day at a time. You on the left, the other on the right, every block
  // written out in words. Yellow = both free.
  import { addDays, at, busyFor, freeGaps, minutesOf, vacationOn, ymd, type Rating } from '../lib/engine.ts';
  import { store } from '../lib/store.svelte.ts';
  import { dayLetter, duration, hour } from '../lib/format.ts';
  import type { Slug, Task } from '../lib/types.ts';
  import Signal from './Signal.svelte';
  import { fly } from 'svelte/transition';
  import { stack } from '../lib/stack.ts';
  import { onMount } from 'svelte';
  import { cubicOut } from 'svelte/easing';

  let {
    monday,
    day = $bindable(),
    recos = [],
    ontask,
    onweek,
  }: {
    monday: string;
    day: string;
    recos?: Rating[];
    ontask: (t: Task) => void;
    onweek: (delta: number) => void;
  } = $props();

  const FROM = 7;
  const TO = 21;
  const PX = 56; // pixels per hour
  const hours = Array.from({ length: TO - FROM + 1 }, (_, i) => FROM + i);
  const y = (ms: number) => (minutesOf(ms) / 60 - FROM) * PX;
  const h = (s: number, e: number) => ((e - s) / 3_600_000) * PX;

  // which way the day changed, so the new day slides in from that side
  let dir = $state(1);
  let lastDay = '';
  $effect.pre(() => {
    if (lastDay) dir = day > lastDay ? 1 : -1;
    lastDay = day;
  });
  const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  const today = $derived(ymd(store.now));
  const lanes = $derived<Slug[]>(store.me === 'noan' ? ['noan', 'raphael'] : ['raphael', 'noan']);
  const label = (p: Slug) => (p === store.me ? 'Toi' : store.name(p));

  const vacation = $derived(vacationOn(store.world, day));
  const busy = $derived(lanes.map((p) => busyFor(store.world, p, day)));
  // both free, during the hours that matter (8h to 19h)
  const together = $derived(freeGaps(store.world, lanes, day, 8 * 60, 19 * 60, 30));
  const marks = $derived(recos.map((r, i) => ({ r, i })).filter(({ r }) => ymd(r.start) === day));
  const counts = $derived(
    days.map((d) => store.data.tasks.filter((t) => t.status === 'booked' && t.slot_start && ymd(Date.parse(t.slot_start)) === d).length),
  );
  const nowY = $derived(day === today ? y(store.now) : -1);

  // where the "Libres tous les deux" label goes: at the top of the band, at the bottom if a
  // booked call covers the top, or nowhere if the band is too small for both
  const LABEL = 30;
  // calls drawn at least 28 px tall and never on top of each other (pushed just below)
  const placed = $derived(
    busy.map((list) => {
      const idx = list.map((b, i) => (b.source === 'evenement' ? i : -1)).filter((i) => i >= 0);
      const r = stack(idx.map((i) => ({ top: y(list[i].start), height: h(list[i].start, list[i].end), lanes: [0] })), 28, 3);
      return new Map(idx.map((i, k) => [i, r[k]]));
    }),
  );
  const eventBoxes = $derived(
    busy.flatMap((list, lane) => [...placed[lane].values()].map((v) => ({ lane, top: v.top, bottom: v.top + v.height + 4 }))),
  );
  type Place = 'top' | 'bottom' | 'left' | 'right';
  function labelPlace(g: { start: number; end: number }): Place | null {
    const top = y(g.start);
    const bottom = top + h(g.start, g.end);
    const hits = (a: number, b: number, lane?: number) => eventBoxes.some((e) => (lane === undefined || e.lane === lane) && e.top < b && e.bottom > a);
    if (bottom - top < 22) return null;
    if (!hits(top, top + LABEL)) return 'top';
    if (bottom - top >= LABEL * 2 && !hits(bottom - LABEL, bottom)) return 'bottom';
    // a call covers one column: put a shorter label in the other one
    if (!hits(top, top + LABEL, 1)) return 'right';
    if (!hits(top, top + LABEL, 0)) return 'left';
    return null;
  }

  // on opening today, scroll so the current time sits in the upper third of the screen
  let timeline = $state<HTMLElement>();
  onMount(() => {
    if (day !== today || !timeline) return;
    const target = timeline.getBoundingClientRect().top + scrollY + y(store.now) - innerHeight / 3;
    if (target > 0) requestAnimationFrame(() => scrollTo({ top: target, behavior: 'smooth' }));
  });

  const open = (id?: string) => {
    const t = id && store.data.tasks.find((x) => x.id === id);
    if (t) ontask(t);
  };

  // swipe left / right to change day
  let sx = 0;
  let sy = 0;
  const touchstart = (e: TouchEvent) => ((sx = e.touches[0].clientX), (sy = e.touches[0].clientY));
  const touchend = (e: TouchEvent) => {
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.7) return;
    const i = days.indexOf(day) + (dx < 0 ? 1 : -1);
    if (i < 0) onweek(-1);
    else if (i > 6) onweek(1);
    else day = days[i];
  };
</script>

<div class="dayview">
  <div class="strip" role="tablist" aria-label="Jours de la semaine">
    {#each days as d, i (d)}
      <button role="tab" aria-selected={d === day} class:today={d === today} class:weekend={i > 4} onclick={() => (day = d)}>
        <span class="dl">{dayLetter(at(d, 600))}</span>
        <span class="dn tabular">{Number(d.slice(8))}</span>
        <span class="pips" aria-label="{counts[i]} créneau{counts[i] > 1 ? 'x' : ''} réservé{counts[i] > 1 ? 's' : ''}">
          {#each Array.from({ length: Math.min(counts[i], 3) }) as _}<i></i>{/each}
        </span>
      </button>
    {/each}
  </div>

  <div class="heads" aria-hidden="true">
    <span></span>
    {#each lanes as p (p)}
      <span class="who {p}"><i class="dot {p}"></i>{label(p)}</span>
    {/each}
  </div>

  {#if vacation}
    <p class="vac">{vacation} : pas de cours ce jour-là.</p>
  {/if}

  {#key day}
  <div class="timeline" bind:this={timeline} in:fly={{ x: dir * 24, duration: 240, easing: cubicOut, opacity: 0 }} role="region" aria-label="Journée" style="height: {(TO - FROM) * PX}px" ontouchstart={touchstart} ontouchend={touchend}>
    <div class="gutter" aria-hidden="true">
      {#each hours as hr}
        <span class="hr tabular" style="top: {(hr - FROM) * PX}px">{hr}h</span>
      {/each}
    </div>
    <div class="area">
      {#each hours.slice(1, -1) as hr}
        <i class="line" style="top: {(hr - FROM) * PX}px" aria-hidden="true"></i>
      {/each}

      {#each together as g}
        {@const place = labelPlace(g)}
        <div class="both" style="top: {y(g.start)}px; height: {h(g.start, g.end)}px">
          {#if place}
            <span class={place}>{place === 'left' || place === 'right' ? 'Libres' : 'Libres tous les deux'}, {duration(Math.round((g.end - g.start) / 60_000))}</span>
          {/if}
        </div>
      {/each}

      {#each lanes as p, li (p)}
        <div class="lane" style="left: {li === 0 ? '0' : '50%'}">
          {#each busy[li] as b, bi}
            {#if b.source === 'evenement'}
              {@const t = store.data.tasks.find((x) => x.id === b.taskId)}
              {@const v = placed[li].get(bi)!}
              <button class="event {p}" class:waiting={t?.status === 'requested'} style:--c={t?.level ? `var(--l${t.level})` : 'var(--muted)'} class:compact={h(b.start, b.end) < 34} style="top: {v.top}px; height: {v.height}px" onclick={() => open(b.taskId)}>
                <span class="emeta tabular">{hour(b.start)}{#if t?.status === 'requested'}, en attente{/if}{#if t?.level}<Signal level={t.level as 1 | 2 | 3 | 4 | 5} word={false} size="s" />{/if}</span>
                <span class="etitle">{b.label}</span>
              </button>
            {:else}
              <div class="block {p}" class:busy={b.source === 'occupe'} style="top: {y(b.start)}px; height: {h(b.start, b.end)}px">
                {#if h(b.start, b.end) >= 30}
                  <span class="btitle">{b.source === 'cours' ? 'Cours' : b.label}</span>
                  <span class="btime tabular">{hour(b.start)}-{hour(b.end)}</span>
                {:else}
                  <span class="btime tabular">{b.source === 'cours' ? 'Cours' : b.label} {hour(b.start)}</span>
                {/if}
              </div>
            {/if}
          {/each}
        </div>
      {/each}

      {#each marks as { r, i } (r.start + r.member)}
        <div
          class="mark"
          style:--c="var(--l{r.level})"
          style="top: {y(r.start)}px; height: {Math.max(h(r.start, r.end), 26)}px; left: {r.member === 'both' ? '0' : r.member === lanes[0] ? '0' : '50%'}; width: {r.member === 'both' ? '100%' : '50%'}"
        >
          Conseil {i + 1}, {hour(r.start)}
        </div>
      {/each}

      {#if nowY >= 0 && nowY <= (TO - FROM) * PX}
        <i class="now" style="top: {nowY}px" aria-hidden="true"><b>{hour(store.now)}</b></i>
      {/if}
    </div>
  </div>
  {/key}

</div>

<style>
  .strip {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 2px;
    margin: 0.5rem -0.25rem 0.75rem;
  }
  .strip button {
    display: grid;
    justify-items: center;
    gap: 0.1rem;
    padding: 0.4rem 0 0.35rem;
    border-radius: var(--r-m);
    transition: background 0.15s;
  }
  .dl {
    font-size: 0.72rem;
    color: var(--ink-2);
  }
  .dn {
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.3rem;
    line-height: 1.1;
  }
  .weekend .dl,
  .weekend .dn {
    color: var(--muted);
  }
  .today .dn {
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 4px;
  }
  .strip button[aria-selected='true'] {
    background: var(--ink);
  }
  .strip button[aria-selected='true'] .dl,
  .strip button[aria-selected='true'] .dn {
    color: var(--paper);
  }
  .pips {
    display: flex;
    gap: 2px;
    height: 5px;
  }
  .pips i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
  }
  .strip button[aria-selected='true'] .pips {
    color: var(--paper);
  }

  .heads {
    position: sticky;
    top: var(--top-bar);
    transition: top 0.3s cubic-bezier(0.32, 0.72, 0, 1);
    z-index: 6;
    display: grid;
    grid-template-columns: 38px 1fr 1fr;
    gap: 6px;
    padding: 0.45rem 0;
    background: var(--paper);
    border-bottom: 1px solid var(--rule);
  }
  .who {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-weight: 700;
    font-size: 0.95rem;
  }
  .vac {
    margin: 0.75rem 0 0;
    font-weight: 600;
    color: var(--ink-2);
  }

  .timeline {
    position: relative;
    display: grid;
    grid-template-columns: 38px 1fr;
    margin-top: 0.6rem;
    touch-action: pan-y;
  }
  .gutter {
    position: relative;
  }
  .hr {
    position: absolute;
    right: 6px;
    transform: translateY(-50%);
    font-size: 0.7rem;
    color: var(--muted);
  }
  .hr:first-child {
    transform: none;
  }
  .area {
    position: relative;
  }
  .line {
    position: absolute;
    left: 0;
    right: 0;
    border-top: 1px solid var(--rule);
  }
  .lane {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 50%;
  }

  .both {
    position: absolute;
    left: 0;
    right: 0;
    background: color-mix(in srgb, var(--marker) 22%, transparent);
    border-top: 1.5px dashed var(--marker);
    border-bottom: 1.5px dashed var(--marker);
  }
  .both span {
    position: absolute;
    left: 50%;
    top: 4px;
    transform: translateX(-50%);
    white-space: nowrap;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--ink);
    background: var(--marker);
    padding: 1px 7px;
    border-radius: 999px;
    color: #1f2440;
  }
  .both span.bottom {
    top: auto;
    bottom: 4px;
  }
  .both span.left {
    left: 25%;
  }
  .both span.right {
    left: 75%;
  }

  .block {
    position: absolute;
    left: 3px;
    right: 3px;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    gap: 1px;
    overflow: hidden;
    padding: 5px 8px;
    border-radius: 8px;
    font-size: 0.8rem;
    line-height: 1.2;
  }
  .block.raphael {
    background: color-mix(in srgb, var(--pink) 20%, var(--paper));
    border-left: 4px solid var(--pink);
  }
  .block.noan {
    background: color-mix(in srgb, var(--blue) 18%, var(--paper));
    border-left: 4px solid var(--blue);
  }
  .block.busy.raphael {
    background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--pink) 22%, var(--paper)) 0 6px, var(--paper) 6px 12px);
  }
  .block.busy.noan {
    background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--blue) 20%, var(--paper)) 0 6px, var(--paper) 6px 12px);
  }
  .btitle {
    font-weight: 700;
  }
  .btime {
    color: var(--ink-2);
    font-size: 0.74rem;
  }

  .event {
    position: absolute;
    left: 3px;
    right: 3px;
    z-index: 3;
    box-shadow: 0 0 0 2px var(--paper), inset -5px 0 0 var(--c);
    display: grid;
    align-content: start;
    gap: 2px;
    padding: 5px 8px;
    border-radius: 8px;
    background: var(--ink);
    color: var(--paper);
    text-align: left;
    overflow: hidden;
  }
  .event.raphael {
    border-left: 4px solid var(--pink);
  }
  .event.noan {
    border-left: 4px solid var(--blue);
  }
  .event.compact {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 3px 8px;
  }
  .event.compact .etitle {
    -webkit-line-clamp: 1;
    font-size: 0.75rem;
  }
  .event.waiting {
    background: var(--paper);
    color: var(--ink);
    outline: 1.5px dashed var(--ink);
    outline-offset: -1.5px;
  }
  .event.waiting .emeta :global(.signal) {
    color: var(--ink);
  }
  .etitle {
    font-weight: 600;
    font-size: 0.8rem;
    line-height: 1.2;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .emeta {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.72rem;
    opacity: 0.85;
  }
  .emeta :global(.signal) {
    color: var(--paper);
  }

  .mark {
    position: absolute;
    z-index: 4;
    display: grid;
    place-items: center;
    padding: 0 6px;
    border-radius: 6px;
    background: var(--c);
    color: #fff;
    font-weight: 700;
    font-size: 0.78rem;
    box-shadow: 0 0 0 2px var(--paper);
  }

  .now {
    position: absolute;
    left: -6px;
    right: 0;
    z-index: 5;
    border-top: 2px solid var(--bad);
  }
  .now b {
    position: absolute;
    left: -36px;
    top: -9px;
    font-size: 0.66rem;
    font-weight: 700;
    color: var(--bad);
    background: var(--paper);
    padding: 0 2px;
  }
</style>
