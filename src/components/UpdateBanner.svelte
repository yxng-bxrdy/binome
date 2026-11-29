<script lang="ts">
  // Shown at the top when a newer version of the app is online.
  import { fly } from 'svelte/transition';
  import { releaseDate, version } from '../lib/version.svelte.ts';
</script>

{#if version.outdated && version.latest}
  <div class="banner" role="status" transition:fly={{ y: -30, duration: 250 }}>
    <p>
      <b>Nouvelle version de Binôme</b>
      <span>Mise en ligne le {releaseDate(version.latest.builtAt) + (version.latest.note ? ` : ${version.latest.note}` : '')}.</span>
    </p>
    <button class="btn btn-ink" onclick={() => version.update()}>Mettre à jour</button>
  </div>
{/if}

<style>
  .banner {
    position: fixed;
    z-index: 45;
    left: 0.75rem;
    right: 0.75rem;
    top: calc(0.5rem + var(--safe-t));
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 0.75rem 0.75rem 1rem;
    border-radius: var(--r-m);
    background: var(--sheet);
    box-shadow: inset 0 0 0 2px var(--l5), 0 10px 30px rgb(20 22 40 / 0.18);
    max-width: 560px;
    margin: 0 auto;
  }
  p {
    display: grid;
    flex: 1;
    font-size: 0.88rem;
    color: var(--ink-2);
  }
  b {
    color: var(--ink);
    font-size: 0.95rem;
  }
  .btn {
    flex: none;
    min-height: 42px;
    padding: 0 1rem;
    font-size: 0.92rem;
  }
</style>
