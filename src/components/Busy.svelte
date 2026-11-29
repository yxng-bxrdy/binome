<script lang="ts">
  // "Je suis occupé" (one time or every week), and "un cours est annulé".
  import { weekdayOf, ymd } from '../lib/engine.ts';
  import { store } from '../lib/store.svelte.ts';
  import { fmtMin } from '../lib/engine.ts';
  import { fromTimeInput, longDate } from '../lib/format.ts';

  let { day: initialDay }: { day?: string } = $props();

  let mode = $state<'busy' | 'free'>('busy');
  let day = $state(initialDay ?? ymd(Date.now()));
  let from = $state('17:30');
  let to = $state('19:00');
  let label = $state('');
  let weekly = $state(false);

  const valid = $derived(fromTimeInput(to) > fromTimeInput(from));
  const weekdayName = $derived(longDate(day).split(' ')[0]);

  async function save(e: Event) {
    e.preventDefault();
    if (!valid || !store.me) return;
    await store.addException({
      member: store.me,
      kind: mode,
      date: mode === 'busy' && weekly ? null : day,
      weekday: mode === 'busy' && weekly ? weekdayOf(day) : null,
      from_date: mode === 'busy' && weekly ? day : null,
      start_min: fromTimeInput(from),
      end_min: fromTimeInput(to),
      label: label.trim() || (mode === 'busy' ? 'Occupé' : 'Cours annulé'),
    });
    label = '';
  }

  const mine = $derived(
    store.data.exceptions
      .filter((e) => e.member === store.me && (e.weekday || (e.date && e.date >= ymd(store.now))))
      .sort((a, b) => (a.date ?? '0').localeCompare(b.date ?? '0') || a.start_min - b.start_min),
  );
</script>

<div class="busy">
  <div class="choices" role="group" aria-label="Ce qui change">
    <button aria-pressed={mode === 'busy'} onclick={() => (mode = 'busy')}>Je suis occupé</button>
    <button aria-pressed={mode === 'free'} onclick={() => (mode = 'free')}>Un cours est annulé</button>
  </div>

  <form onsubmit={save}>
    <label class="field"><span>Jour</span><input class="input" type="date" bind:value={day} required /></label>
    <div class="row">
      <label class="field"><span>De</span><input class="input tabular" type="time" step="300" bind:value={from} required /></label>
      <label class="field"><span>À</span><input class="input tabular" type="time" step="300" bind:value={to} required /></label>
    </div>
    {#if mode === 'busy'}
      <label class="field"><span>Pour quoi (facultatif, {store.other ? store.name(store.other) : "l'autre"} le verra)</span><input class="input" bind:value={label} placeholder="Entraînement, rendez-vous…" /></label>
      <label class="check">
        <input type="checkbox" bind:checked={weekly} />
        <span>Tous les {weekdayName}s</span>
      </label>
    {/if}
    {#if !valid}<p class="problem">L'heure de fin doit être après l'heure de début.</p>{/if}
    <button class="btn btn-ink" disabled={!valid}>{mode === 'busy' ? 'Bloquer ce moment' : 'Libérer ce moment'}</button>
  </form>

  {#if mine.length}
    <h3>Déjà noté</h3>
    <ul>
      {#each mine as e (e.id)}
        <li>
          <span>
            <strong>{e.kind === 'busy' ? e.label || 'Occupé' : 'Cours annulé'}</strong>
            <span class="tabular">{e.weekday ? `chaque ${['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][e.weekday]}` : longDate(e.date!)}, {fmtMin(e.start_min)}-{fmtMin(e.end_min)}</span>
          </span>
          <button class="btn btn-quiet" onclick={() => store.removeException(e.id)} aria-label="Retirer">Retirer</button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .busy, form {
    display: grid;
    gap: 1rem;
  }
  .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 44px;
  }
  .check input {
    width: 22px;
    height: 22px;
    accent-color: var(--ink);
  }
  .problem { color: var(--bad); }
  h3 { font-size: 1.2rem; margin-top: 0.75rem; }
  ul { list-style: none; margin: 0; padding: 0; }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.6rem 0;
    border-top: 1px solid var(--rule);
  }
  li > span { display: grid; font-size: 0.92rem; color: var(--ink-2); }
  li strong { color: var(--ink); font-weight: 600; }
</style>
