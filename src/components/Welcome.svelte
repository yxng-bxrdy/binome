<script lang="ts">
  import { backend, store } from '../lib/store.svelte.ts';
  import type { Member, Slug } from '../lib/types.ts';
  import Wordmark from './Wordmark.svelte';

  let code = $state('');
  let people = $state<Member[] | null>(null);
  let busy = $state(false);
  let problem = $state<string | null>(null);

  // Local development: no code needed.
  if (backend.mode === 'local') backend.checkCode('').then((m) => (people = m));

  async function check(e: Event) {
    e.preventDefault();
    busy = true;
    problem = null;
    try {
      people = await backend.checkCode(code);
      if (!people) problem = "Ce code ne marche pas. Vérifie-le avec ton associé (les tirets comptent, pas les majuscules).";
    } catch {
      problem = 'Pas de connexion. Vérifie le réseau et réessaie.';
    }
    busy = false;
  }

  async function join(slug: Slug) {
    busy = true;
    try {
      await backend.join(code, slug);
      await store.start();
    } catch {
      problem = "Ça n'a pas marché. Réessaie.";
    }
    busy = false;
  }
</script>

<main class="welcome">
  <div class="top">
    <Wordmark size="xl" />
    <p class="lede">Vos deux emplois du temps au même endroit, et l'appli vous dit quand caser chaque appel.</p>
  </div>

  <div class="form">
    {#if people}
      <h1>Tu es qui ?</h1>
      <p class="hint">On ne te le demande qu'une fois sur cet appareil.</p>
      <div class="who">
        {#each people as m (m.slug)}
          <button class="person {m.slug}" onclick={() => join(m.slug)} disabled={busy}>
            <span class="dot {m.slug}"></span>{m.name}
          </button>
        {/each}
      </div>
    {:else}
      <form onsubmit={check}>
        <label class="field">
          <span>Le code du binôme</span>
          <input class="input code" autocomplete="off" autocapitalize="off" spellcheck="false" required bind:value={code} placeholder="xxxx-xxxx-xxxx" />
        </label>
        <button class="btn btn-ink" disabled={busy || code.trim().length < 6}>Entrer</button>
        <p class="hint">À taper une seule fois sur chaque appareil. Pas de compte, pas de mot de passe.</p>
      </form>
    {/if}
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
  </div>
</main>

<style>
  .welcome {
    min-height: 100dvh;
    display: grid;
    grid-template-rows: 1fr auto;
    gap: 2rem;
    padding: calc(2.5rem + var(--safe-t)) 1.5rem calc(2rem + var(--safe-b));
    max-width: 520px;
    margin: 0 auto;
  }
  .top {
    align-self: center;
  }
  .lede {
    margin-top: 1.25rem;
    font-size: 1.2rem;
    max-width: 28ch;
    color: var(--ink-2);
  }
  .form,
  form {
    display: grid;
    gap: 0.9rem;
  }
  h1 {
    font-size: 2rem;
  }
  .hint {
    font-size: 0.9rem;
    color: var(--muted);
  }
  .code {
    font-size: 1.3rem;
    letter-spacing: 0.08em;
    text-align: center;
  }
  .who {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }
  .person {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    min-height: 92px;
    border-radius: var(--r-m);
    font-family: var(--font-display);
    font-size: 1.5rem;
    font-weight: 700;
    box-shadow: inset 0 0 0 1.5px var(--rule);
    transition: transform 0.15s var(--ease);
  }
  .person:active {
    transform: scale(0.97);
  }
  .person.raphael:hover {
    box-shadow: inset 0 0 0 2px var(--pink);
  }
  .person.noan:hover {
    box-shadow: inset 0 0 0 2px var(--blue);
  }
  .problem {
    color: var(--bad);
    font-weight: 500;
  }
</style>
