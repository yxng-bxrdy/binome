<script lang="ts">
  // "Fonctions": what the app can do, in menus that open, with where to find each thing;
  // and "Mises à jour": every release, in detail.
  import { COMING, FEATURES, type Feature, type Go } from '../lib/features.ts';
  import CHANGELOG from '../lib/changelog.json';
  import { longDate } from '../lib/format.ts';
  import { releaseDate, version } from '../lib/version.svelte.ts';

  let { ongo, seenBefore, onreport }: { ongo: (g: Go) => void; seenBefore: string; onreport: () => void } = $props();
  const isNew = (added?: string) => !!added && (!seenBefore || added >= seenBefore.slice(0, 10));

  let view = $state<'fonctions' | 'maj'>('fonctions');

  // same rule as the layout: large screen (Mac) or phone
  const mq = matchMedia('(min-width: 900px)');
  let desktop = $state(mq.matches);
  mq.addEventListener('change', (e) => (desktop = e.matches));
  const groups = $derived(
    FEATURES.map((g) => ({ ...g, items: g.items.filter((f) => !f.device || f.device === (desktop ? 'desktop' : 'phone')) })).filter((g) => g.items.length),
  );

  let query = $state('');
  const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const found = $derived(
    query.trim().length < 2 ? [] : groups.flatMap((g) => g.items).filter((f) => norm(`${f.title} ${f.text} ${f.where}`).includes(norm(query.trim()))),
  );

  function go(g: Go) {
    if (g === 'signaler') onreport();
    else ongo(g);
  }
</script>

<section class="features">
  <h2>{view === 'fonctions' ? 'Ce que fait Binôme' : 'Mises à jour'}</h2>

  <div class="choices tabs" role="group" aria-label="Afficher">
    <button aria-pressed={view === 'fonctions'} onclick={() => (view = 'fonctions')}>Fonctions</button>
    <button aria-pressed={view === 'maj'} onclick={() => (view = 'maj')}>Mises à jour</button>
  </div>

  {#if view === 'fonctions'}
    <input class="input search" type="search" bind:value={query} placeholder="Chercher (ex. pause, note, appel)" aria-label="Chercher une fonction" />

    {#if query.trim().length >= 2}
      {#if found.length === 0}<p class="none">Rien trouvé. Essaie un autre mot.</p>{/if}
      <ul>
        {#each found as f}{@render item(f)}{/each}
      </ul>
    {:else}
      {#each groups as group}
        {@const fresh = group.items.filter((f) => isNew(f.added)).length}
        <details class="group">
          <summary>
            <span class="gt">{group.title}</span>
            <span class="count">{#if fresh}<span class="new">{fresh} nouveau{fresh > 1 ? 'x' : ''}</span>{/if}{group.items.length}</span>
          </summary>
          <ul>
            {#each group.items as f}{@render item(f)}{/each}
          </ul>
        </details>
      {/each}

      <details class="group">
        <summary><span class="gt">Bientôt</span><span class="count">{COMING.length}</span></summary>
        <p class="note">Proposé, pas encore fait. Dis-le à Claude si tu le veux.</p>
        <ul>
          {#each COMING as f}
            <li><span class="title">{f.title}</span><p>{f.text}</p></li>
          {/each}
        </ul>
      </details>
    {/if}

    <button class="btn btn-line report" onclick={onreport}>Signaler un problème ou une idée</button>
  {:else}
    <p class="lede">
      {#if version.current.builtAt}Ta version date du {releaseDate(version.current.builtAt)}{#if version.upToDate}, c'est la plus récente{:else if version.outdated}. Une plus récente existe : ferme et rouvre l'appli{/if}.{:else}Version de développement.{/if}
    </p>
    <ol class="log">
      {#each CHANGELOG as rel, i}
        <li>
          <details open={i === 0}>
            <summary>
              <span class="gt">{rel.title}</span>
              <span class="date">{longDate(rel.date)}</span>
            </summary>
            {#if rel.details.length}
              <ul class="det">
                {#each rel.details as d}<li>{d}</li>{/each}
              </ul>
            {/if}
          </details>
        </li>
      {/each}
    </ol>
  {/if}
</section>

{#snippet item(f: Feature)}
  {@const where = desktop && f.whereDesktop ? f.whereDesktop : f.where}
  <li>
    <div class="head">
      <span class="title">{f.title}</span>
      {#if isNew(f.added)}<span class="new">Nouveau</span>{/if}
    </div>
    <p>{f.text}</p>
    <div class="where">
      <span><b>Où :</b> {where}</span>
      {#if f.go}<button class="btn btn-quiet go" onclick={() => go(f.go!)}>Y aller</button>{/if}
    </div>
  </li>
{/snippet}

<style>
  .features {
    display: grid;
    gap: 0.6rem;
  }
  h2 {
    font-size: 1.9rem;
    font-variation-settings: 'wdth' 80;
    padding-top: 0.75rem;
  }
  .group {
    border-top: 1px solid var(--rule);
  }
  summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    min-height: 52px;
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary::after {
    content: '';
    flex: none;
    width: 9px;
    height: 9px;
    border-right: 2px solid var(--ink-2);
    border-bottom: 2px solid var(--ink-2);
    transform: rotate(45deg);
    transition: transform 0.2s var(--ease);
    margin-right: 4px;
  }
  details[open] > summary::after {
    transform: rotate(-135deg);
  }
  .gt {
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.1rem;
    flex: 1;
  }
  .count {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.85rem;
    color: var(--muted);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0 0 0.5rem;
  }
  li {
    display: grid;
    gap: 0.25rem;
    padding: 0.7rem 0;
    border-top: 1px solid var(--rule);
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
    gap: 0.5rem;
    font-size: 0.85rem;
    color: var(--ink-2);
  }
  .where b {
    color: var(--ink);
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
  .note,
  .none,
  .lede {
    font-size: 0.88rem;
    color: var(--muted);
  }
  .report {
    justify-self: start;
    margin-top: 0.75rem;
  }
  .log {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .log > li {
    padding: 0;
  }
  .log summary {
    flex-wrap: wrap;
    padding: 0.5rem 0;
  }
  .date {
    font-size: 0.82rem;
    color: var(--muted);
  }
  .det li {
    border: 0;
    padding: 0.2rem 0 0.2rem 1rem;
    position: relative;
    color: var(--ink-2);
  }
  .det li::before {
    content: '';
    position: absolute;
    left: 0.2rem;
    top: 0.75em;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--ink-2);
  }
</style>
