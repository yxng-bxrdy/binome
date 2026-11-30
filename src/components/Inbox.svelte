<script lang="ts">
  // Full-screen page shown on arrival while requests wait for an answer.
  import { fade, fly } from 'svelte/transition';
  import { store } from '../lib/store.svelte.ts';
  import { ios } from '../lib/motion.ts';
  import RequestCard from './RequestCard.svelte';

  let { onlater }: { onlater: () => void } = $props();
  const items = $derived(store.inbox);
</script>

<div class="inbox" role="dialog" aria-modal="true" aria-labelledby="inbox-title" transition:fade={{ duration: 160 }}>
  <div class="inner">
    <header>
      <h2 id="inbox-title">{items.length > 1 ? `${items.length} demandes pour toi` : 'Une demande pour toi'}</h2>
      <p>{store.other ? store.name(store.other) : "L'autre"} a choisi un moment pour toi. Accepte-le, ou refuse en disant pourquoi.</p>
    </header>
    <div class="list">
      {#each items as t, i (t.id)}
        <div in:fly={{ y: 24, duration: 520, delay: 80 + i * 70, easing: ios }} out:fly={{ y: -12, duration: 200 }}>
          <RequestCard task={t} />
        </div>
      {/each}
    </div>
    <button class="btn btn-quiet later" onclick={onlater}>Répondre plus tard</button>
  </div>
</div>

<style>
  .inbox {
    position: fixed;
    inset: 0;
    z-index: 50;
    overflow-y: auto;
    background: var(--paper);
  }
  .inner {
    display: grid;
    gap: 1.25rem;
    max-width: 560px;
    margin: 0 auto;
    padding: calc(2rem + var(--safe-t)) 1.25rem calc(2rem + var(--safe-b));
  }
  h2 {
    font-size: clamp(2rem, 9vw, 2.8rem);
    font-weight: 800;
    font-variation-settings: 'wdth' 90;
  }
  header p {
    margin-top: 0.5rem;
    color: var(--ink-2);
    max-width: 40ch;
  }
  .list {
    display: grid;
    gap: 1rem;
  }
  .later {
    justify-self: center;
  }
</style>
