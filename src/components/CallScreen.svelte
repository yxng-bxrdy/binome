<script lang="ts">
  // Full-screen call view: the number, the guide to read aloud, and a place for each answer.
  // Answers are kept on the device while typing, so nothing is lost if the app closes.
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { at, ymd } from '../lib/engine.ts';
  import { store } from '../lib/store.svelte.ts';
  import { fromTimeInput } from '../lib/format.ts';
  import type { Task } from '../lib/types.ts';

  let { task, onclose }: { task: Task; onclose: () => void } = $props();

  const guide = $derived(store.data.settings.call_guide);
  const draftKey = `binome-call-${task.id}`;
  let answers = $state<Record<string, string | boolean>>(
    JSON.parse(localStorage.getItem(draftKey) ?? 'null') ?? { ...(task.answers ?? {}) },
  );
  $effect(() => localStorage.setItem(draftKey, JSON.stringify(answers)));

  // fill the blanks of the script with the real names
  const org = task.title.replace(/^Appeler\s+/i, '');
  const fill = (text: string) =>
    text.replace(/\[nom (?:de l'organisme|du garage)\]/gi, org).replace(/\[prénom\]/gi, store.me ? store.name(store.me) : '[prénom]');

  let later = $state(false);
  let laterDay = $state(ymd(Date.now() + 2 * 86_400_000));
  let laterTime = $state('10:00');
  let busy = $state(false);

  async function finish(result: 'done' | 'noanswer' | 'later' | 'refused') {
    busy = true;
    const iso = result === 'later' ? new Date(at(laterDay, fromTimeInput(laterTime))).toISOString() : undefined;
    await store.outcome(task, result, iso, $state.snapshot(answers));
    localStorage.removeItem(draftKey);
    busy = false;
    onclose();
  }

  $effect(() => {
    document.body.style.overflow = 'hidden';
    return () => (document.body.style.overflow = '');
  });
</script>

<div class="call" role="dialog" aria-modal="true" aria-label="Appel : {task.title}" transition:fly={{ y: 40, duration: 260, easing: cubicOut }}>
  <header>
    <button class="btn btn-quiet back" onclick={onclose}>Fermer</button>
    <h2>{task.title}</h2>
    {#if task.notes}<p class="where">{task.notes.split('.')[0]}</p>{/if}
    {#if task.phone}
      <a class="dial tabular" href="tel:{task.phone.replace(/\s/g, '')}">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11.4 11.4 0 003.6.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.57a1 1 0 01-.25 1z" fill="currentColor" /></svg>
        Appeler le {task.phone}
      </a>
    {/if}
  </header>

  <div class="steps">
    {#if !guide}
      <p class="muted">Le guide d'appel n'est pas encore chargé. Note ce qui a été dit ci-dessous.</p>
      <label class="field"><span>Ce qui a été dit (mots exacts)</span><textarea class="input" bind:value={answers.notes as string}></textarea></label>
    {:else}
      {#each guide.steps as step, i}
        <section>
          <h3><span class="num">{i + 1}</span>{step.title}</h3>
          {#if step.say}<p class="say">{fill(step.say)}</p>{/if}
          {#if step.tip}<p class="tip">{step.tip}</p>{/if}
          {#each step.fields as f (f.key)}
            {#if f.type === 'textarea'}
              <label class="field"><span>{f.label}</span><textarea class="input" bind:value={answers[f.key] as string}></textarea></label>
            {:else if f.type === 'choice'}
              <div class="field">
                <span>{f.label}</span>
                <div class="choices" role="group" aria-label={f.label}>
                  {#each f.options ?? [] as o}
                    <button type="button" aria-pressed={answers[f.key] === o} onclick={() => (answers[f.key] = answers[f.key] === o ? '' : o)}>{o}</button>
                  {/each}
                </div>
              </div>
            {:else if f.type === 'check'}
              <label class="check"><input type="checkbox" bind:checked={answers[f.key] as boolean} /><span>{f.label}</span></label>
            {:else}
              <label class="field">
                <span>{f.label}</span>
                <input class="input" type={f.type === 'email' ? 'email' : 'text'} inputmode={f.type === 'email' ? 'email' : undefined} autocapitalize={f.type === 'email' ? 'off' : undefined} bind:value={answers[f.key] as string} />
              </label>
            {/if}
          {/each}
        </section>
      {/each}
    {/if}

    {#if later}
      <section class="laterbox">
        <h3>Rappeler quand ?</h3>
        <label class="field"><span>À partir du</span><input class="input" type="date" bind:value={laterDay} /></label>
        <label class="field"><span>Vers</span><input class="input" type="time" step="900" bind:value={laterTime} /></label>
        <button class="btn btn-ink" disabled={busy} onclick={() => finish('later')}>Remettre à placer</button>
      </section>
    {/if}
  </div>

  <footer>
    <button class="btn btn-ink main" disabled={busy} onclick={() => finish('done')}>J'ai parlé à quelqu'un</button>
    <div class="other">
      <button class="btn btn-line" disabled={busy} onclick={() => finish('noanswer')}>Pas de réponse</button>
      <button class="btn btn-line" disabled={busy} aria-expanded={later} onclick={() => (later = !later)}>À rappeler</button>
      <button class="btn btn-quiet" disabled={busy} onclick={() => finish('refused')}>Pas intéressé</button>
    </div>
  </footer>
</div>

<style>
  .call {
    position: fixed;
    inset: 0;
    z-index: 55;
    display: grid;
    grid-template-rows: auto 1fr auto;
    background: var(--paper);
  }
  header {
    display: grid;
    gap: 0.5rem;
    padding: calc(0.5rem + var(--safe-t)) 1.25rem 1rem;
    border-bottom: 1.5px solid var(--ink);
    max-width: 680px;
    width: 100%;
    margin: 0 auto;
  }
  .back {
    justify-self: start;
    padding-left: 0;
    min-height: 40px;
  }
  h2 {
    font-size: 1.7rem;
    font-variation-settings: 'wdth' 88;
  }
  .where {
    color: var(--ink-2);
    font-size: 0.95rem;
  }
  .dial {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    min-height: 56px;
    border-radius: 999px;
    background: var(--l5);
    color: #fff;
    font-weight: 700;
    font-size: 1.1rem;
    text-decoration: none;
  }
  .steps {
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0.5rem 1.25rem 2rem;
    max-width: 680px;
    width: 100%;
    margin: 0 auto;
  }
  section {
    display: grid;
    gap: 0.75rem;
    padding: 1.25rem 0;
    border-bottom: 1px solid var(--rule);
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 1.2rem;
  }
  .num {
    display: grid;
    place-items: center;
    width: 1.7rem;
    height: 1.7rem;
    border-radius: 50%;
    background: var(--ink);
    color: var(--paper);
    font-size: 0.9rem;
  }
  .say {
    white-space: pre-line;
    font-size: 1.08rem;
    line-height: 1.55;
    padding: 0.9rem 1rem;
    border-radius: var(--r-m);
    background: var(--sheet);
    box-shadow: inset 0 0 0 1px var(--rule);
  }
  .tip {
    font-size: 0.9rem;
    color: var(--ink-2);
    font-style: italic;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 44px;
  }
  .check input {
    width: 22px;
    height: 22px;
    accent-color: var(--ink);
  }
  .muted {
    color: var(--muted);
    padding: 1rem 0;
  }
  .laterbox {
    border-bottom: 0;
  }
  footer {
    display: grid;
    gap: 0.5rem;
    padding: 0.75rem 1.25rem calc(0.75rem + var(--safe-b));
    border-top: 1px solid var(--rule);
    background: color-mix(in srgb, var(--paper) 92%, transparent);
    max-width: 680px;
    width: 100%;
    margin: 0 auto;
  }
  .main {
    width: 100%;
  }
  .other {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    justify-content: center;
  }
  .other .btn {
    min-height: 42px;
    padding: 0 0.9rem;
    font-size: 0.92rem;
  }
</style>
