<script lang="ts">
  // The call guide, to read before calling (the call screen shows the same text during a call).
  import { store } from '../lib/store.svelte.ts';
  const guide = $derived(store.data.settings.call_guide);
  const fill = (t: string) => t.replace(/\[prénom\]/gi, store.me ? store.name(store.me) : '[prénom]');
</script>

{#if !guide}
  <p class="muted">Le guide d'appel n'est pas encore chargé. Demande à Claude de l'ajouter.</p>
{:else}
  <div class="guide">
    <p class="muted">Pendant un appel, le même guide s'affiche avec une case pour chaque réponse (« Appeler maintenant » dans un appel).</p>
    {#each guide.steps as step, i}
      <section>
        <h3><span class="num">{i + 1}</span>{step.title}</h3>
        {#if step.say}<p class="say">{fill(step.say)}</p>{/if}
        {#if step.tip}<p class="tip">{step.tip}</p>{/if}
      </section>
    {/each}
    {#if guide.test}
      <section>
        <h3>Le chiffre qui dira oui ou non</h3>
        <p class="tip">Réussi si, sur {guide.test.reached} personnes jointes, au moins {guide.test.sample.goal} {guide.test.sample.phrase ?? "demandent l'exemple"} et {guide.test.pay.goal} {guide.test.pay.phrase ?? "disent qu'elles paieraient"}.</p>
      </section>
    {/if}
  </div>
{/if}

<style>
  .guide {
    display: grid;
    gap: 1rem;
  }
  section {
    display: grid;
    gap: 0.5rem;
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    font-size: 1.1rem;
  }
  .num {
    display: grid;
    place-items: center;
    width: 1.6rem;
    height: 1.6rem;
    border-radius: 50%;
    background: var(--ink);
    color: var(--paper);
    font-size: 0.85rem;
  }
  .say {
    white-space: pre-line;
    line-height: 1.55;
    padding: 0.85rem 1rem;
    border-radius: var(--r-m);
    background: var(--paper-2);
  }
  .tip,
  .muted {
    font-size: 0.9rem;
    color: var(--ink-2);
  }
  .tip {
    font-style: italic;
  }
</style>
