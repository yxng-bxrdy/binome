<script lang="ts">
  // The timetable said simply: for each day, the morning and the afternoon (from … to …),
  // then the pauses and how long they last. One week at a time (week 1 / week 2).
  import { mondayOf, parityOf, ymd, fmtMin } from '../lib/engine.ts';
  import { store } from '../lib/store.svelte.ts';
  import { fromTimeInput, toTimeInput, uid } from '../lib/format.ts';
  import { readHalf, writeHalf, type Half, type HalfDay } from '../lib/timetable.ts';
  import { untrack } from 'svelte';
  import type { Slug } from '../lib/types.ts';

  const DAYS = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
  const HALVES: { key: Half; label: string; from: number; to: number }[] = [
    { key: 'am', label: 'Matin', from: 8 * 60, to: 12 * 60 },
    { key: 'pm', label: 'Après-midi', from: 13 * 60 + 30, to: 17 * 60 },
  ];

  let whose = $state<Slug>(store.me ?? 'raphael');
  const weekend = [0, 6].includes(new Date().getDay());
  const thisWeek = parityOf(store.world, mondayOf(ymd(Date.now() + (weekend ? 2 * 86_400_000 : 0))));
  let week = $state<'Q1' | 'Q2'>(thisWeek);

  // editable copy of each day, as text fields
  interface PauseDraft {
    at: string;
    minutes: number;
  }
  interface HalfDraft {
    on: boolean;
    start: string;
    end: string;
    pauses: PauseDraft[];
  }
  type DayDraft = Record<Half, HalfDraft>;

  const toDraft = (h: HalfDay | null, def: { from: number; to: number }): HalfDraft =>
    h
      ? { on: true, start: toTimeInput(h.start), end: toTimeInput(h.end), pauses: h.pauses.map((p) => ({ at: toTimeInput(p.at), minutes: p.minutes })) }
      : { on: false, start: toTimeInput(def.from), end: toTimeInput(def.to), pauses: [] };

  const read = (d: number): DayDraft =>
    Object.fromEntries(HALVES.map((h) => [h.key, toDraft(readHalf(store.data.blocks, whose, d, h.key, week), h)])) as DayDraft;

  let drafts = $state<Record<number, DayDraft>>({});
  let saved = $state<Record<number, string>>({});
  // reload from the data whenever the person, the week or the data change (unsaved edits are kept)
  const fresh = $derived(Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, read(d)])) as Record<number, DayDraft>);
  let lastKey = '';
  // days just saved: take the fresh data for them, even while it arrives in several steps
  const justSaved = new Set<number>();
  $effect(() => {
    const f = fresh; // depends only on the data, the person and the week
    const key = `${whose}|${week}`;
    untrack(() => {
      const switched = key !== lastKey;
      lastKey = key;
      for (const d of [1, 2, 3, 4, 5]) {
        if (switched || justSaved.has(d) || !dirty(d)) {
          drafts[d] = structuredClone($state.snapshot(f[d]));
          saved[d] = JSON.stringify(f[d]);
        }
      }
    });
  });
  function dirty(d: number) {
    return !!drafts[d] && !!saved[d] && JSON.stringify(drafts[d]) !== saved[d];
  }

  function problem(h: HalfDraft): string | null {
    if (!h.on) return null;
    const s = fromTimeInput(h.start);
    const e = fromTimeInput(h.end);
    if (e <= s) return 'La fin doit être après le début.';
    for (const p of h.pauses) {
      const at = fromTimeInput(p.at);
      if (at <= s || at >= e) return `La pause de ${fmtMin(at)} doit être entre ${fmtMin(s)} et ${fmtMin(e)}.`;
      if (!(p.minutes > 0)) return 'Donne la durée de chaque pause.';
    }
    return null;
  }

  function addPause(h: HalfDraft) {
    const s = fromTimeInput(h.start);
    const e = fromTimeInput(h.end);
    h.pauses.push({ at: toTimeInput(Math.round((s + (e - s) / 2) / 5) * 5), minutes: 15 });
  }

  let busy = $state(false);
  async function save(d: number) {
    const draft = drafts[d];
    if (HALVES.some((h) => problem(draft[h.key]))) return;
    busy = true;
    let blocks = store.data.blocks.slice();
    const upsert = new Map<string, (typeof blocks)[number]>();
    const remove = new Set<string>();
    const before = JSON.parse(saved[d] ?? '{}') as DayDraft;
    for (const h of HALVES) {
      const x = draft[h.key];
      if (JSON.stringify(x) === JSON.stringify(before[h.key])) continue; // untouched half: leave it as it is
      const value: HalfDay | null = x.on
        ? { start: fromTimeInput(x.start), end: fromTimeInput(x.end), pauses: x.pauses.map((p) => ({ at: fromTimeInput(p.at), minutes: Number(p.minutes) })) }
        : null;
      const r = writeHalf(blocks, whose, d, h.key, week, value, uid);
      for (const id of r.remove) {
        remove.add(id);
        upsert.delete(id);
      }
      for (const b of r.upsert) upsert.set(b.id, b);
      blocks = [...blocks.filter((b) => !r.remove.includes(b.id)), ...r.upsert];
    }
    justSaved.add(d);
    setTimeout(() => justSaved.delete(d), 4000);
    await store.replaceBlocks([...upsert.values()], [...remove]);
    untrack(() => {
      drafts[d] = structuredClone($state.snapshot(fresh[d]));
      saved[d] = JSON.stringify(fresh[d]);
    });
    busy = false;
  }

  const pos = (m: number) => Math.max(0, Math.min(100, ((m - 8 * 60) / (10 * 60)) * 100));
  const segs = (d: number) =>
    HALVES.flatMap((h) => {
      const x = drafts[d]?.[h.key];
      if (!x?.on) return [];
      const s = fromTimeInput(x.start);
      const e = fromTimeInput(x.end);
      if (e <= s) return [];
      const cuts = x.pauses.map((p) => [fromTimeInput(p.at), fromTimeInput(p.at) + Number(p.minutes)]).sort((a, b) => a[0] - b[0]);
      const out: [number, number][] = [];
      let c = s;
      for (const [a, b] of cuts) {
        if (a > c) out.push([c, Math.min(a, e)]);
        c = Math.max(c, b);
      }
      if (c < e) out.push([c, e]);
      return out;
    });
</script>

<div class="tt">
  <p class="intro">
    Pour chaque jour : les heures de cours du matin et de l'après-midi, puis les pauses. L'appli ne propose jamais rien pendant les cours.
  </p>

  <div class="bar">
    <div class="choices" role="group" aria-label="Emploi du temps de">
      {#each store.data.members as m (m.slug)}
        <button aria-pressed={whose === m.slug} onclick={() => (whose = m.slug)}><span class="dot {m.slug}"></span>&nbsp;{m.slug === store.me ? 'Moi' : m.name}</button>
      {/each}
    </div>
    <div class="choices" role="group" aria-label="Semaine">
      {#each ['Q1', 'Q2'] as const as w}
        <button aria-pressed={week === w} onclick={() => (week = w)}>Semaine {w === 'Q1' ? '1' : '2'}{w === thisWeek ? ' (en cours)' : ''}</button>
      {/each}
    </div>
    <p class="hint">Si la semaine 1 et la semaine 2 sont pareilles, remplis-en une seule : l'autre suit.</p>
  </div>

  {#each [1, 2, 3, 4, 5] as d (d)}
    {@const draft = drafts[d]}
    {#if draft}
      <div class="day">
        <h3>{DAYS[d]}</h3>
        <div class="strip {whose}" aria-hidden="true">
          {#each segs(d) as [s, e]}<i style="left: {pos(s)}%; width: {pos(e) - pos(s)}%"></i>{/each}
          <span class="t8">8h</span><span class="t13">13h</span><span class="t18">18h</span>
        </div>

        {#each HALVES as h (h.key)}
          {@const x = draft[h.key]}
          <div class="half">
            <label class="toggle">
              <input type="checkbox" bind:checked={x.on} />
              <span>{h.label}</span>
            </label>
            {#if x.on}
              <div class="hours">
                <span>de</span>
                <input class="input time tabular" type="time" step="300" bind:value={x.start} aria-label="{h.label} : début" />
                <span>à</span>
                <input class="input time tabular" type="time" step="300" bind:value={x.end} aria-label="{h.label} : fin" />
              </div>
              {#each x.pauses as p, i}
                <div class="pause">
                  <span>Pause à</span>
                  <input class="input time tabular" type="time" step="300" bind:value={p.at} aria-label="Heure de la pause" />
                  <span>de</span>
                  <input class="input mins tabular" type="number" inputmode="numeric" min="5" step="5" bind:value={p.minutes} aria-label="Durée de la pause en minutes" />
                  <span>min</span>
                  <button class="x" onclick={() => x.pauses.splice(i, 1)} aria-label="Retirer cette pause">
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
                  </button>
                </div>
              {/each}
              <button class="btn btn-quiet addp" onclick={() => addPause(x)}>+ {x.pauses.length ? 'Une autre pause' : 'Ajouter une pause'}</button>
              {#if problem(x)}<p class="problem">{problem(x)}</p>{/if}
            {:else}
              <span class="off">Pas cours</span>
            {/if}
          </div>
        {/each}

        {#if dirty(d)}
          <div class="save">
            <button class="btn btn-ink" disabled={busy || HALVES.some((h) => problem(draft[h.key]))} onclick={() => save(d)}>Enregistrer {DAYS[d].toLowerCase()}</button>
            <button class="btn btn-quiet" onclick={() => (drafts[d] = read(d))}>Annuler</button>
          </div>
        {/if}
      </div>
    {/if}
  {/each}
</div>

<style>
  .tt {
    display: grid;
    gap: 0.75rem;
    min-width: 0;
  }
  .intro {
    color: var(--ink-2);
  }
  .bar {
    display: grid;
    gap: 0.5rem;
  }
  .hint {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .day {
    display: grid;
    gap: 0.5rem;
    padding: 1rem 0 0.75rem;
    border-top: 1px solid var(--rule);
    min-width: 0;
  }
  h3 {
    font-size: 1.15rem;
  }
  .strip {
    position: relative;
    height: 12px;
    margin: 0 0 1.2rem;
    border-radius: 6px;
    background: var(--paper-2);
  }
  .strip i {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: 6px;
  }
  .strip.raphael i {
    background: var(--pink);
  }
  .strip.noan i {
    background: var(--blue);
  }
  .strip span {
    position: absolute;
    top: 14px;
    font-size: 0.66rem;
    color: var(--muted);
    transform: translateX(-50%);
  }
  .t8 {
    left: 0;
    transform: none !important;
  }
  .t13 {
    left: 50%;
  }
  .t18 {
    right: 0;
    transform: none !important;
  }
  .half {
    display: grid;
    gap: 0.45rem;
    padding: 0.65rem 0.75rem;
    border-radius: var(--r-m);
    background: var(--paper-2);
    min-width: 0;
  }
  .toggle {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    font-weight: 700;
  }
  .toggle input {
    width: 22px;
    height: 22px;
    accent-color: var(--ink);
  }
  .hours,
  .pause {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.95rem;
    color: var(--ink-2);
  }
  .time {
    width: 5.7rem;
    min-height: 42px;
    padding: 0.35rem 0.6rem;
  }
  .time::-webkit-calendar-picker-indicator {
    display: none;
  }
  .mins {
    width: 3.6rem;
    min-height: 42px;
    padding: 0.35rem 0.6rem;
  }
  .x {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    color: var(--muted);
  }
  .addp {
    justify-self: start;
    min-height: 36px;
    padding: 0;
    font-size: 0.9rem;
  }
  .off {
    font-size: 0.9rem;
    color: var(--muted);
  }
  .problem {
    color: var(--bad);
    font-size: 0.9rem;
  }
  .save {
    display: flex;
    gap: 0.25rem;
    flex-wrap: wrap;
  }
</style>
