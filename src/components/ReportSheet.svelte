<script lang="ts">
  // "Signaler un problème": send a bug, an idea or anything else; follow Claude's progress.
  import { store } from '../lib/store.svelte.ts';
  import { ago } from '../lib/format.ts';
  import { isStale, STATUS_TEXT } from '../lib/reports.ts';
  import type { Report } from '../lib/types.ts';

  let kind = $state<Report['kind']>('bug');
  let text = $state('');
  let busy = $state(false);

  async function send(e: Event) {
    e.preventDefault();
    if (text.trim().length < 5) return;
    busy = true;
    if (await store.report(kind, text.trim())) text = '';
    busy = false;
  }

  const list = $derived(store.data.reports);
</script>

<div class="rep">
  <form onsubmit={send}>
    <div class="choices" role="group" aria-label="Type">
      <button type="button" aria-pressed={kind === 'bug'} onclick={() => (kind = 'bug')}>Un problème</button>
      <button type="button" aria-pressed={kind === 'idee'} onclick={() => (kind = 'idee')}>Une idée</button>
      <button type="button" aria-pressed={kind === 'autre'} onclick={() => (kind = 'autre')}>Autre chose</button>
    </div>
    <label class="field">
      <span>{kind === 'bug' ? 'Qu’est-ce qui ne marche pas ? Où, et qu’as-tu fait juste avant ?' : kind === 'idee' ? 'Ton idée, avec un exemple si tu peux' : 'Ton message'}</span>
      <textarea class="input" bind:value={text} required placeholder={kind === 'bug' ? 'Dans Réglages, quand je touche « Enregistrer lundi », rien ne se passe.' : 'Pouvoir…'}></textarea>
    </label>
    <button class="btn btn-ink" disabled={busy || text.trim().length < 5}>Envoyer à Claude</button>
    <p class="hint">Claude le corrige et met l’appli à jour tout seul, en général dans l’heure, quand l’ordinateur de Raphaël est allumé. Tu suis l’avancement ici.</p>
  </form>

  {#if list.length}
    <h3>Les signalements</h3>
    <ul>
      {#each list as r (r.id)}
        {@const stale = isStale(r, store.now)}
        <li class={r.status} class:stale>
          <p class="who"><span class="dot {r.member}"></span>{r.member === store.me ? 'Toi' : store.name(r.member)}, {ago(r.created_at, store.now)}</p>
          <p class="text">{r.text}</p>
          <div class="progress" aria-label="Avancement : {r.progress} %">
            <span class="track"><i style="width: {r.status === 'fait' ? 100 : r.progress}%"></i></span>
            <b class="tabular">{r.status === 'fait' ? 100 : r.progress} %</b>
          </div>
          <p class="step">
            {#if stale}
              En pause : Claude n’a pas pu finir (ordinateur éteint ou plus de crédit). Rien n’est cassé, il reprendra tout seul.
            {:else}
              {r.step || STATUS_TEXT[r.status]}
            {/if}
          </p>
          {#if r.reply}<p class="reply">{r.reply}</p>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .rep,
  form {
    display: grid;
    gap: 0.9rem;
  }
  .hint {
    font-size: 0.85rem;
    color: var(--muted);
  }
  h3 {
    font-size: 1.15rem;
    margin-top: 0.75rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.6rem;
  }
  li {
    display: grid;
    gap: 0.4rem;
    padding: 0.85rem 0.9rem;
    border-radius: var(--r-m);
    background: var(--paper-2);
  }
  .who {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.82rem;
    color: var(--muted);
  }
  .text {
    white-space: pre-line;
  }
  .progress {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 0.6rem;
  }
  .track {
    height: 8px;
    border-radius: 4px;
    background: var(--rule);
    overflow: hidden;
  }
  .track i {
    display: block;
    height: 100%;
    border-radius: 4px;
    background: var(--ink);
    transition: width 0.5s var(--ease);
  }
  li.en_cours:not(.stale) .track i {
    background: repeating-linear-gradient(90deg, var(--ink) 0 12px, var(--ink-2) 12px 24px);
    background-size: 24px 100%;
    animation: move 0.8s linear infinite;
  }
  @keyframes move {
    to {
      background-position: 24px 0;
    }
  }
  li.fait .track i {
    background: var(--l5);
  }
  li.impossible .track i,
  li.stale .track i {
    background: var(--l2);
  }
  .progress b {
    font-size: 0.85rem;
  }
  .step {
    font-size: 0.88rem;
    color: var(--ink-2);
  }
  li.fait .step {
    color: var(--l5);
    font-weight: 600;
  }
  .reply {
    font-size: 0.9rem;
    padding-left: 0.7rem;
    border-left: 2px solid var(--rule);
  }
</style>
