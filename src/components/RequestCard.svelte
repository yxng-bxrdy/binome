<script lang="ts">
  // One request waiting for an answer: accept, or refuse with an optional reason.
  import { store } from '../lib/store.svelte.ts';
  import { duration, hour, when } from '../lib/format.ts';
  import type { Slug, Task } from '../lib/types.ts';
  import Signal from './Signal.svelte';
  import TimeShift from './TimeShift.svelte';
  import type { Rating } from '../lib/engine.ts';

  let { task, ondone }: { task: Task; ondone?: () => void } = $props();

  let refusing = $state(false);
  let reason = $state('');
  let busy = $state(false);

  const start = $derived(Date.parse(task.slot_start!));
  // re-rate now: the timetable may have changed since the request was sent
  const rating = $derived(store.rate(task, start, (task.slot_member ?? undefined) as Slug | 'both' | undefined));

  // accept at another time: the free time around the proposed slot
  let moving = $state(false);
  let moved = $state<Rating | null>(null);

  async function accept() {
    busy = true;
    await store.accept(task, moved && moved.start !== start ? moved : undefined);
    busy = false;
    ondone?.();
  }
  async function refuse(e: Event) {
    e.preventDefault();
    busy = true;
    await store.refuse(task, reason);
    busy = false;
    ondone?.();
  }
</script>

<article class="req">
  <p class="from"><span class="dot {task.booked_by}"></span>{task.booked_by ? store.name(task.booked_by) : 'Claude'} te propose</p>
  <h3>{task.title}</h3>
  <p class="when tabular">{when(start, store.now)}<span>, jusqu'à {hour(start + task.duration_min * 60_000)} ({duration(task.duration_min)}){#if task.slot_member === 'both'}, pour vous deux{/if}</span></p>

  <div class="rating">
    <Signal level={rating.level} /> <span class="sc tabular">{rating.score} sur 100</span>
    <ul>
      {#each rating.reasons.slice(0, 3) as r}
        <li class:minus={r.effect < 0}>{r.text}</li>
      {/each}
    </ul>
  </div>
  {#if task.notes}<p class="notes">{task.notes}</p>{/if}

  {#if refusing}
    <form onsubmit={refuse}>
      <label class="field">
        <span>Pourquoi ? (facultatif, {task.booked_by ? store.name(task.booked_by) : "l'autre"} le verra)</span>
        <!-- svelte-ignore a11y_autofocus -->
        <textarea class="input" bind:value={reason} autofocus placeholder="J'ai entraînement à cette heure-là"></textarea>
      </label>
      <div class="row">
        <button class="btn btn-ink" disabled={busy}>Envoyer le refus</button>
        <button type="button" class="btn btn-quiet" onclick={() => (refusing = false)}>Retour</button>
      </div>
    </form>
  {:else}
    <div class="row">
      <button class="btn btn-ink grow" onclick={() => ((moved = null), accept())} disabled={busy}>Accepter</button>
      <button class="btn btn-line grow" onclick={() => (refusing = true)} disabled={busy}>Refuser</button>
    </div>
    <button class="btn btn-quiet other" aria-expanded={moving} onclick={() => ((moving = !moving), (moved = null))}>
      {moving ? 'Garder l’heure proposée' : 'Accepter à une autre heure'}
    </button>
    {#if moving}
      <TimeShift task={task} base={rating} onchange={(x) => (moved = x)} />
      <div class="row">
        <button class="btn btn-ink grow" onclick={accept} disabled={busy || !moved || moved.start === start}>
          {moved && moved.start !== start ? `Accepter à ${hour(moved.start)}` : 'Choisis une autre heure'}
        </button>
      </div>
    {/if}
  {/if}
</article>

<style>
  .req {
    display: grid;
    gap: 0.75rem;
    padding: 1.25rem;
    border-radius: var(--r-l);
    background: var(--sheet);
    box-shadow: inset 0 0 0 1.5px var(--ink);
      box-shadow: inset 0 0 0 1px var(--rule), var(--sheen), var(--shadow-2);
  }
  .from {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.9rem;
    color: var(--ink-2);
  }
  h3 {
    font-size: 1.5rem;
    font-variation-settings: 'wdth' 90;
  }
  .when {
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.25rem;
  }
  .when span {
    font-family: var(--font-ui);
    font-weight: 400;
    font-size: 0.95rem;
    color: var(--ink-2);
  }
  .rating {
    display: grid;
    gap: 0.4rem;
  }
  .sc {
    font-size: 0.85rem;
    color: var(--ink-2);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 0.25rem;
    font-size: 0.9rem;
    color: var(--ink-2);
  }
  li::before {
    content: '+';
    display: inline-block;
    width: 1.1em;
    font-weight: 700;
    color: var(--ink);
  }
  li.minus::before {
    content: '−';
    color: var(--bad);
  }
  .notes {
    font-size: 0.9rem;
    color: var(--ink-2);
    padding-left: 0.8rem;
    border-left: 2px solid var(--rule);
  }
  form {
    display: grid;
    gap: 0.75rem;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .other {
    justify-self: start;
    padding-left: 0;
  }
  .grow {
    flex: 1;
  }
</style>
