<script lang="ts">
  // "Fonctions": everything the app can do, where to find it, and what's new.
  import { COMING, FEATURES, type Go } from '../lib/features.ts';
  import { releaseDate, version } from '../lib/version.svelte.ts';

  let { ongo, seenBefore, onreport }: { ongo: (g: Go) => void; seenBefore: string; onreport: () => void } = $props();
  const isNew = (added?: string) => !!added && (!seenBefore || added >= seenBefore.slice(0, 10));

  // same rule as the layout: large screen (Mac) or phone
  const mq = matchMedia('(min-width: 900px)');
  let desktop = $state(mq.matches);
  mq.addEventListener('change', (e) => (desktop = e.matches));
  const groups = $derived(
    FEATURES.map((g) => ({ ...g, items: g.items.filter((f) => !f.device || f.device === (desktop ? 'desktop' : 'phone')) })).filter((g) => g.items.length),
  );
</script>

<section class="features">
  <h2>Ce que fait Binôme</h2>
  <p class="lede">
    Toutes les fonctions {desktop ? 'sur ordinateur' : 'sur téléphone'}, et où les trouver.
    {#if version.current.builtAt}<br /><span class="ver">Dernière mise à jour : {releaseDate(version.current.builtAt)}{#if version.upToDate}, c'est la version la plus récente{/if}.</span>{/if}
  </p>

  <button class="btn btn-line report" onclick={onreport}>Signaler un problème ou une idée</button>

  {#each groups as group}
    <div class="group">
      <h3>{group.title}</h3>
      <ul>
        {#each group.items as f}
          <li>
            <div class="head">
              <span class="title">{f.title}</span>
              {#if isNew(f.added)}<span class="new">Nouveau</span>{/if}
            </div>
            <p>{f.text}</p>
            {#if f.where || f.go}
              {@const where = desktop && f.whereDesktop ? f.whereDesktop : f.where}
              <div class="where">
                {#if where}<span>{where}</span>{/if}
                {#if f.go}<button class="btn btn-quiet go" onclick={() => ongo(f.go!)}>Y aller</button>{/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/each}

  <div class="group coming">
    <h3>Bientôt</h3>
    <p class="note">Proposé, pas encore fait. Dis-le à Claude si tu le veux.</p>
    <ul>
      {#each COMING as f}
        <li>
          <span class="title">{f.title}</span>
          <p>{f.text}</p>
        </li>
      {/each}
    </ul>
  </div>
</section>

<style>
  .features {
    display: grid;
    gap: 0.25rem;
  }
  h2 {
    font-size: 1.9rem;
    font-variation-settings: 'wdth' 80;
    padding-top: 0.75rem;
  }
  .lede {
    color: var(--ink-2);
    padding-bottom: 0.9rem;
    border-bottom: 1.5px solid var(--ink);
  }
  .report {
    justify-self: start;
    margin-top: 1rem;
  }
  .ver {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .group {
    padding: 1.25rem 0 0.5rem;
  }
  h3 {
    font-size: 1.2rem;
    margin-bottom: 0.25rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: grid;
    gap: 0.3rem;
    padding: 0.85rem 0;
    border-bottom: 1px solid var(--rule);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .title {
    font-weight: 700;
  }
  .new {
    font-size: 0.72rem;
    font-weight: 700;
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    background: var(--l5);
    color: #fff;
  }
  li p {
    color: var(--ink-2);
    max-width: 60ch;
  }
  .where {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .go {
    min-height: 36px;
    padding: 0 0.75rem;
    font-size: 0.88rem;
    color: var(--ink);
    box-shadow: inset 0 0 0 1.5px var(--rule);
    border-radius: 999px;
    flex: none;
    margin-left: auto;
  }
  .coming .note {
    font-size: 0.88rem;
    color: var(--muted);
  }
  .coming .title {
    color: var(--ink-2);
  }
</style>
