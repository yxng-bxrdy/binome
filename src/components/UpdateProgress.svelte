<script lang="ts">
  // A thin bar at the top while Claude is updating the app after a report.
  import { store } from '../lib/store.svelte.ts';
  import { isStale } from '../lib/reports.ts';

  let { onopen }: { onopen: () => void } = $props();
  const active = $derived(store.data.reports.find((r) => r.status === 'en_cours'));
  const stale = $derived(active ? isStale(active, store.now) : false);
</script>

{#if active}
  <button class="up" class:stale onclick={onopen} aria-label="Mise à jour en cours : {active.progress} %">
    <span class="track"><i style="width: {active.progress}%"></i></span>
    <span class="label">
      {#if stale}Mise à jour en pause, Claude reprendra plus tard{:else}Claude met l’appli à jour : {active.progress} %{#if active.step}, {active.step.toLowerCase()}{/if}{/if}
    </span>
  </button>
{/if}

<style>
  .up {
    position: fixed;
    z-index: 30;
    top: 0;
    left: 0;
    right: 0;
    display: grid;
    gap: 2px;
    padding: calc(var(--safe-t) + 2px) 0.75rem 4px;
    background: color-mix(in srgb, var(--paper) 92%, transparent);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    text-align: left;
  }
  .track {
    height: 4px;
    border-radius: 2px;
    background: var(--rule);
    overflow: hidden;
  }
  .track i {
    display: block;
    height: 100%;
    background: var(--l5);
    transition: width 0.6s var(--ease);
  }
  .stale .track i {
    background: var(--l2);
  }
  .label {
    font-size: 0.72rem;
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  @media (min-width: 900px) {
    .up {
      left: 104px;
    }
  }
</style>
