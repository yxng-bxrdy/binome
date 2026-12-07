<script lang="ts">
  import { store } from '../lib/store.svelte.ts';
  import type { Assignee, Task, TaskKind } from '../lib/types.ts';

  let { oncreated }: { oncreated: (t: Task) => void } = $props();

  let title = $state('');
  let kind = $state<TaskKind>('appel');
  let minutes = $state(15);
  let who = $state<Assignee>('any');
  let deadline = $state('');
  let priority = $state<1 | 2 | 3>(2);
  let phone = $state('');
  let notes = $state('');
  let busy = $state(false);

  const lengths = [10, 15, 30, 45, 60, 90];
  $effect(() => {
    // sensible default length per kind, until the person picks one
    if (kind === 'reunion' && minutes === 15) minutes = 45;
  });

  async function create(e: Event) {
    e.preventDefault();
    if (!title.trim()) return;
    busy = true;
    const t = await store.addTask({
      title: title.trim(),
      kind,
      duration_min: minutes,
      assignee: who,
      deadline: deadline || null,
      priority,
      phone: phone.trim() || null,
      notes: notes.trim() || null,
    });
    busy = false;
    if (t) oncreated(t);
  }

  const other = $derived(store.other ? store.name(store.other) : '');
</script>

<form onsubmit={create}>
  <label class="field">
    <span>Quoi</span>
    <!-- svelte-ignore a11y_autofocus -->
    <input class="input" bind:value={title} required autofocus placeholder={kind === 'appel' ? 'Appeler le centre de formation…' : 'Point sur les appels'} />
  </label>

  <div class="field">
    <span>Type</span>
    <div class="choices" role="group" aria-label="Type">
      <button type="button" aria-pressed={kind === 'appel'} onclick={() => (kind = 'appel')}>Appel</button>
      <button type="button" aria-pressed={kind === 'reunion'} onclick={() => (kind = 'reunion')}>Réunion</button>
      <button type="button" aria-pressed={kind === 'autre'} onclick={() => (kind = 'autre')}>Autre</button>
    </div>
  </div>

  <div class="field">
    <span>Durée</span>
    <div class="choices" role="group" aria-label="Durée">
      {#each lengths as l}
        <button type="button" class="tabular" aria-pressed={minutes === l} onclick={() => (minutes = l)}>{l < 60 ? `${l} min` : l === 60 ? '1 h' : '1 h 30'}</button>
      {/each}
    </div>
  </div>

  <div class="field">
    <span>Qui s'en occupe</span>
    <div class="choices" role="group" aria-label="Qui s'en occupe">
      <button type="button" aria-pressed={who === store.me} onclick={() => (who = store.me!)}>Moi</button>
      <button type="button" aria-pressed={who === store.other} onclick={() => (who = store.other!)}>{other}</button>
      <button type="button" aria-pressed={who === 'any'} onclick={() => (who = 'any')}>Le premier libre</button>
      <button type="button" aria-pressed={who === 'both'} onclick={() => (who = 'both')}>Tous les deux</button>
    </div>
  </div>

  <div class="two">
    <label class="field">
      <span>À faire avant le (facultatif)</span>
      <input class="input" type="date" bind:value={deadline} />
    </label>
    <div class="field">
      <span>Importance</span>
      <div class="choices" role="group" aria-label="Importance">
        <button type="button" aria-pressed={priority === 1} onclick={() => (priority = 1)}>Quand on peut</button>
        <button type="button" aria-pressed={priority === 2} onclick={() => (priority = 2)}>Normal</button>
        <button type="button" aria-pressed={priority === 3} onclick={() => (priority = 3)}>Urgent</button>
      </div>
    </div>
  </div>

  {#if kind === 'appel'}
    <label class="field">
      <span>Numéro (facultatif)</span>
      <input class="input tabular" type="tel" inputmode="tel" autocomplete="off" bind:value={phone} placeholder="03 24 00 00 00" />
    </label>
  {/if}

  <label class="field">
    <span>Notes (facultatif)</span>
    <textarea class="input" bind:value={notes} placeholder="Par exemple : demander le patron, plutôt tôt le matin"></textarea>
  </label>

  <button class="btn btn-ink" disabled={busy || !title.trim()}>Ajouter et voir les meilleurs moments</button>
</form>

<style>
  form {
    display: grid;
    gap: 1.1rem;
  }
  .two {
    display: grid;
    gap: 1.1rem;
  }
</style>
