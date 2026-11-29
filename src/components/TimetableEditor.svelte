<script lang="ts">
  // The school timetable, shown week by week the way you live it, and edited one class at a time.
  import { mondayOf, parityOf, ymd } from '../lib/engine.ts';
  import { store } from '../lib/store.svelte.ts';
  import { fromTimeInput, toTimeInput, uid } from '../lib/format.ts';
  import { fmtMin } from '../lib/engine.ts';
  import type { Parity, SchoolBlock, Slug } from '../lib/types.ts';

  const DAYS = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const FROM = 8 * 60;
  const TO = 18 * 60;

  let whose = $state<Slug>(store.me ?? 'raphael');

  // the week shown: this week (or the next one at the weekend)
  const weekend = [0, 6].includes(new Date().getDay());
  const thisWeek = parityOf(store.world, mondayOf(ymd(Date.now() + (weekend ? 2 * 86_400_000 : 0))));
  let week = $state<'Q1' | 'Q2'>(thisWeek);

  const mine = $derived(store.data.blocks.filter((b) => b.member === whose));
  const applies = (b: SchoolBlock) => b.parity === 'all' || b.parity === week;
  const days = $derived(
    [1, 2, 3, 4, 5, 6]
      .map((d) => ({
        d,
        shown: mine.filter((b) => b.weekday === d && applies(b)).sort((a, b) => a.start_min - b.start_min),
        other: mine.filter((b) => b.weekday === d && !applies(b)).length,
      }))
      .filter((x) => x.d <= 5 || x.shown.length || x.other),
  );

  const parityText = (p: Parity) => (p === 'all' ? 'toutes les semaines' : p === 'Q1' ? 'semaine 1 seulement' : 'semaine 2 seulement');
  const pos = (m: number) => Math.max(0, Math.min(100, ((m - FROM) / (TO - FROM)) * 100));

  // one editor open at a time: an existing class, or a new one for a day
  let editing = $state<{ id: string | null; day: number } | null>(null);
  let eFrom = $state('08:00');
  let eTo = $state('09:00');
  let eParity = $state<Parity>('all');
  let confirmDelete = $state(false);
  const valid = $derived(fromTimeInput(eTo) > fromTimeInput(eFrom));

  function openEdit(b: SchoolBlock) {
    editing = { id: b.id, day: b.weekday };
    eFrom = toTimeInput(b.start_min);
    eTo = toTimeInput(b.end_min);
    eParity = b.parity;
    confirmDelete = false;
  }
  function openNew(day: number) {
    const last = days.find((x) => x.d === day)?.shown.at(-1);
    const start = last ? last.end_min + 15 : 8 * 60;
    editing = { id: null, day };
    eFrom = toTimeInput(Math.min(start, 17 * 60));
    eTo = toTimeInput(Math.min(start + 60, 18 * 60));
    eParity = 'all';
    confirmDelete = false;
  }
  async function save() {
    if (!editing || !valid) return;
    await store.saveBlock({
      id: editing.id ?? uid(),
      member: whose,
      weekday: editing.day,
      start_min: fromTimeInput(eFrom),
      end_min: fromTimeInput(eTo),
      parity: eParity,
      label: 'Cours',
    });
    await store.tidyBlocks(whose);
    editing = null;
  }
  async function remove() {
    if (!editing?.id) return;
    await store.removeBlock(editing.id);
    editing = null;
  }
</script>

<div class="tt">
  <p class="intro">Les heures où {whose === store.me ? 'tu es' : `${store.name(whose)} est`} en cours. L'appli ne propose jamais rien pendant ces moments.</p>

  <div class="bar">
    <div class="choices" role="group" aria-label="Emploi du temps de">
      {#each store.data.members as m (m.slug)}
        <button aria-pressed={whose === m.slug} onclick={() => ((whose = m.slug), (editing = null))}><span class="dot {m.slug}"></span>&nbsp;{m.slug === store.me ? 'Moi' : m.name}</button>
      {/each}
    </div>
    <div class="choices" role="group" aria-label="Semaine affichée">
      {#each ['Q1', 'Q2'] as const as w}
        <button aria-pressed={week === w} onclick={() => ((week = w), (editing = null))}>Semaine {w === 'Q1' ? '1' : '2'}{w === thisWeek ? ' (en cours)' : ''}</button>
      {/each}
    </div>
  </div>

  {#each days as { d, shown, other } (d)}
    <div class="day">
      <div class="head">
        <h3>{DAYS[d]}</h3>
        <button class="btn btn-quiet add" onclick={() => openNew(d)}>+ Ajouter un cours</button>
      </div>

      <div class="strip {whose}" aria-hidden="true">
        {#each shown as b (b.id)}
          <i class:only={b.parity !== 'all'} style="left: {pos(b.start_min)}%; width: {pos(b.end_min) - pos(b.start_min)}%"></i>
        {/each}
        <span class="t8">8h</span><span class="t13">13h</span><span class="t18">18h</span>
      </div>

      {#if shown.length === 0}
        <p class="none">Pas cours{week ? ` en semaine ${week === 'Q1' ? '1' : '2'}` : ''}.</p>
      {/if}

      <ul>
        {#each shown as b (b.id)}
          <li>
            <button class="row" class:open={editing?.id === b.id} onclick={() => (editing?.id === b.id ? (editing = null) : openEdit(b))}>
              <span class="hours tabular">{fmtMin(b.start_min)} à {fmtMin(b.end_min)}</span>
              <span class="weeks" class:only={b.parity !== 'all'}>{parityText(b.parity)}</span>
              <span class="chev" aria-hidden="true">Modifier</span>
            </button>
            {#if editing?.id === b.id}{@render editor()}{/if}
          </li>
        {/each}
      </ul>
      {#if editing && editing.id === null && editing.day === d}{@render editor()}{/if}

      {#if other}
        <p class="other">+ {other} cours seulement en semaine {week === 'Q1' ? '2' : '1'}</p>
      {/if}
    </div>
  {/each}
</div>

{#snippet editor()}
  <div class="editor">
    <div class="times">
      <label class="field"><span>Début</span><input class="input tabular" type="time" step="300" bind:value={eFrom} /></label>
      <label class="field"><span>Fin</span><input class="input tabular" type="time" step="300" bind:value={eTo} /></label>
    </div>
    <div class="field">
      <span>Quelles semaines ?</span>
      <div class="choices" role="group" aria-label="Quelles semaines">
        <button aria-pressed={eParity === 'all'} onclick={() => (eParity = 'all')}>Toutes</button>
        <button aria-pressed={eParity === 'Q1'} onclick={() => (eParity = 'Q1')}>Semaine 1 seulement</button>
        <button aria-pressed={eParity === 'Q2'} onclick={() => (eParity = 'Q2')}>Semaine 2 seulement</button>
      </div>
    </div>
    {#if !valid}<p class="problem">La fin doit être après le début.</p>{/if}
    <div class="actions">
      <button class="btn btn-ink" disabled={!valid} onclick={save}>{editing?.id ? 'Enregistrer' : 'Ajouter ce cours'}</button>
      <button class="btn btn-quiet" onclick={() => (editing = null)}>Annuler</button>
      {#if editing?.id}
        {#if confirmDelete}
          <button class="btn btn-danger" onclick={remove}>Oui, supprimer</button>
        {:else}
          <button class="btn btn-quiet del" onclick={() => (confirmDelete = true)}>Supprimer ce cours</button>
        {/if}
      {/if}
    </div>
    <p class="hint">Deux cours qui se suivent sans pause sont regroupés tout seuls.</p>
  </div>
{/snippet}

<style>
  .tt {
    display: grid;
    gap: 0.75rem;
  }
  .intro {
    color: var(--ink-2);
  }
  .bar {
    display: grid;
    gap: 0.5rem;
  }
  .day {
    padding: 0.9rem 0 0.4rem;
    border-top: 1px solid var(--rule);
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h3 {
    font-size: 1.1rem;
  }
  .add {
    min-height: 36px;
    padding: 0 0.5rem;
    font-size: 0.9rem;
    color: var(--ink);
  }

  /* the day at a glance, 8h to 18h */
  .strip {
    position: relative;
    height: 14px;
    margin: 0.4rem 0 1.3rem;
    border-radius: 7px;
    background: var(--paper-2);
  }
  .strip i {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: 7px;
  }
  .strip.raphael i {
    background: var(--pink);
  }
  .strip.noan i {
    background: var(--blue);
  }
  .strip i.only {
    opacity: 0.55;
  }
  .strip span {
    position: absolute;
    top: 16px;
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
    left: auto;
    transform: none !important;
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .row {
    width: 100%;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.75rem;
    padding: 0.6rem 0.1rem;
    text-align: left;
    border-radius: var(--r-s);
  }
  .row:hover,
  .row.open {
    background: var(--paper-2);
  }
  .hours {
    font-weight: 700;
  }
  .weeks {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .weeks.only {
    color: var(--ink);
    font-weight: 600;
  }
  .chev {
    font-size: 0.8rem;
    color: var(--ink-2);
  }
  .none,
  .other {
    font-size: 0.88rem;
    color: var(--muted);
  }
  .other {
    margin-top: 0.25rem;
  }

  .editor {
    display: grid;
    gap: 0.8rem;
    padding: 0.9rem;
    margin: 0.25rem 0 0.75rem;
    border-radius: var(--r-m);
    background: var(--sheet);
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
  .times {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    align-items: center;
  }
  .del {
    margin-left: auto;
    color: var(--bad);
  }
  .problem {
    color: var(--bad);
    font-size: 0.9rem;
  }
  .hint {
    font-size: 0.8rem;
    color: var(--muted);
  }
</style>
