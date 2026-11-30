<script lang="ts">
  import { store } from '../lib/store.svelte.ts';
  import { ago } from '../lib/format.ts';
  import type { Activity, Task } from '../lib/types.ts';
  import { feedText } from '../lib/feed.ts';

  let { ontask, onreply }: { ontask: (t: Task) => void; onreply: (a: Activity) => void } = $props();

  const items = $derived(store.data.activity);

  const text = (a: (typeof items)[number]) =>
    feedText(a, store.me, store.me ? store.name(store.me) : '', store.other ? store.name(store.other) : "l'autre");
  const open = (id: string | null) => {
    const t = id && store.data.tasks.find((x) => x.id === id);
    if (t && t.status !== 'dropped') ontask(t);
  };
</script>

<section>
  {#if items.length === 0}
    <p class="empty">Rien pour l'instant. Quand l'un de vous réserve, annule ou ajoute quelque chose, ça s'affiche ici.</p>
  {:else}
    <ol>
      {#each items as a (a.id)}
        <li>
          <button class="item" onclick={() => open(a.task_id)} disabled={!a.task_id}>
            <span class="dot {a.actor}" aria-hidden="true"></span>
            <span class="text">{text(a)}</span>
            <span class="time">{ago(a.created_at, store.now)}</span>
          </button>
          {#if a.actor !== store.me}
            <button class="reply" onclick={() => onreply(a)}>Répondre</button>
          {/if}
        </li>
      {/each}
    </ol>
  {/if}
</section>

<style>
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li + li {
    border-top: 1px solid var(--rule);
  }
  li {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: start;
  }
  .reply {
    margin-top: 0.7rem;
    padding: 0.3rem 0.7rem;
    border-radius: 999px;
    font-size: 0.82rem;
    color: var(--ink);
    box-shadow: inset 0 0 0 1.5px var(--rule);
  }
  .item {
    width: 100%;
    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: 0.75rem;
    padding: 0.9rem 0.1rem;
    text-align: left;
  }
  .item:disabled {
    cursor: default;
    opacity: 1;
  }
  .dot {
    margin-top: 0.45em;
  }
  .text {
    line-height: 1.4;
  }
  .time {
    grid-column: 2;
    font-size: 0.8rem;
    color: var(--muted);
    margin-top: 0.15rem;
  }
  .empty {
    padding: 2rem 0;
    color: var(--ink-2);
    max-width: 40ch;
  }
</style>
