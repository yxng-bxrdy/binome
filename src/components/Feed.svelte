<script lang="ts">
  import { store } from '../lib/store.svelte.ts';
  import { ago } from '../lib/format.ts';
  import type { Task } from '../lib/types.ts';

  let { ontask }: { ontask: (t: Task) => void } = $props();

  const items = $derived(store.data.activity);

  // Messages are written for the person who receives them ("Raphaël te propose…").
  // When you are the one who did it, say it from your side ("Tu as proposé à Noan…").
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function text(a: (typeof items)[number]): string {
    if (!store.me || a.actor !== store.me) return a.message;
    const me = esc(store.name(store.me));
    const other = store.other ? store.name(store.other) : "l'autre";
    return a.message
      .replace(new RegExp(`^${me} te propose (« .*? »)`), `Tu as proposé $1 à ${other}`)
      .replace(" Accepte ou refuse dans l'appli.", ' En attente de sa réponse.')
      .replace(new RegExp(`^${me} a `), 'Tu as ')
      .replace(new RegExp(`^${me} est `), 'Tu es ')
      .replace(new RegExp(`^Un cours de ${me} est`), 'Un de tes cours est')
      .replace(/ pour toi\b/g, ` pour ${other}`)
      .replace(' sa demande', ' ta demande');
  }
  const open = (id: string | null) => {
    const t = id && store.data.tasks.find((x) => x.id === id);
    if (t && t.status !== 'dropped') ontask(t);
  };
</script>

<section>
  <h2>Ce qui s'est passé</h2>
  {#if items.length === 0}
    <p class="empty">Rien pour l'instant. Quand l'un de vous réserve, annule ou ajoute quelque chose, ça s'affiche ici.</p>
  {:else}
    <ol>
      {#each items as a (a.id)}
        <li>
          <button onclick={() => open(a.task_id)} disabled={!a.task_id}>
            <span class="dot {a.actor}" aria-hidden="true"></span>
            <span class="text">{text(a)}</span>
            <span class="time">{ago(a.created_at, store.now)}</span>
          </button>
        </li>
      {/each}
    </ol>
  {/if}
</section>

<style>
  h2 {
    font-size: 1.9rem;
    font-variation-settings: 'wdth' 80;
    padding: 0.75rem 0 0.9rem;
    border-bottom: 1.5px solid var(--ink);
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li + li {
    border-top: 1px solid var(--rule);
  }
  button {
    width: 100%;
    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: 0.75rem;
    padding: 0.9rem 0.1rem;
    text-align: left;
  }
  button:disabled {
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
