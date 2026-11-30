<script lang="ts">
  // Move a suggested slot earlier or later inside the free time around it, with the rating updated live.
  import { freeWindow, type Rating } from '../lib/engine.ts';
  import { store } from '../lib/store.svelte.ts';
  import { hour } from '../lib/format.ts';
  import type { Task } from '../lib/types.ts';
  import Signal from './Signal.svelte';

  let { task, base, onchange }: { task: Task; base: Rating; onchange: (r: Rating) => void } = $props();

  const STEP = 15 * 60_000;
  const dur = $derived(task.duration_min * 60_000);
  const win = $derived(freeWindow(store.world, task, base.start, base.member));
  let start = $state(0);
  $effect.pre(() => {
    start = base.start;
  });
  const current = $derived(store.rate(task, start, base.member));
  $effect(() => onchange(current));

  const canEarlier = $derived(start - STEP >= win.start);
  const canLater = $derived(start + STEP + dur <= win.end);
</script>

<div class="shift">
  <p class="free tabular">Libre de {hour(win.start)} à {hour(win.end)}{base.member === 'both' ? ' pour vous deux' : ''} : choisis l'heure.</p>
  <div class="row">
    <button class="btn btn-line step" disabled={!canEarlier} onclick={() => (start -= STEP)} aria-label="15 minutes plus tôt">− 15 min</button>
    <span class="time tabular">{hour(start)}</span>
    <button class="btn btn-line step" disabled={!canLater} onclick={() => (start += STEP)} aria-label="15 minutes plus tard">+ 15 min</button>
  </div>
  {#if start !== base.start}
    <div class="now"><Signal level={current.level} /> <span class="tabular">{current.score} sur 100</span></div>
  {/if}
</div>

<style>
  .shift {
    display: grid;
    gap: 0.5rem;
    padding: 0.75rem 0.85rem;
    border-radius: var(--r-m);
    background: var(--paper-2);
  }
  .free {
    font-size: 0.88rem;
    color: var(--ink-2);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .step {
    min-height: 40px;
    padding: 0 0.85rem;
    font-size: 0.9rem;
  }
  .time {
    min-width: 4.5ch;
    text-align: center;
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.3rem;
  }
  .now {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.88rem;
    color: var(--ink-2);
  }
</style>
