<script lang="ts">
  // One day in words: what each person has, and when you're both free.
  import { busyFor, freeGaps, sharedFree, vacationOn } from '../lib/engine.ts';
  import { store } from '../lib/store.svelte.ts';
  import { duration, hour } from '../lib/format.ts';
  import type { Slug, Task } from '../lib/types.ts';

  let { day, ontask, onbusy }: { day: string; ontask: (t: Task) => void; onbusy: () => void } = $props();
  const people: Slug[] = ['raphael', 'noan'];

  const vacation = $derived(vacationOn(store.world, day));
  const lanes = $derived(
    people.map((p) => ({
      p,
      busy: busyFor(store.world, p, day),
      free: freeGaps(store.world, [p], day, 8 * 60, 20 * 60, 30),
    })),
  );
  const together = $derived(sharedFree(store.world, day, 30));
  const openTask = (id?: string) => {
    const t = id && store.data.tasks.find((x) => x.id === id);
    if (t) ontask(t);
  };
</script>

<div class="day">
  {#if vacation}<p class="vac">{vacation} : pas de cours.</p>{/if}

  <div class="together">
    <h3>Libres tous les deux</h3>
    {#if together.length}
      <ul class="slots">
        {#each together as g}
          <li class="tabular">{hour(g.start)}-{hour(g.end)} <span>{duration(Math.round((g.end - g.start) / 60_000))}</span></li>
        {/each}
      </ul>
    {:else}
      <p class="muted">Aucun moment libre en commun entre 8h et 21h.</p>
    {/if}
  </div>

  <div class="lanes">
    {#each lanes as l (l.p)}
      <div class="lane {l.p}">
        <h3><span class="dot {l.p}"></span>{l.p === store.me ? 'Toi' : store.name(l.p)}</h3>
        <ol>
          {#each l.busy as b}
            <li class={b.source}>
              {#if b.source === 'evenement'}
                <button onclick={() => openTask(b.taskId)}><span class="tabular">{hour(b.start)}-{hour(b.end)}</span> {b.label}</button>
              {:else}
                <span class="tabular">{hour(b.start)}-{hour(b.end)}</span> {b.label}
              {/if}
            </li>
          {:else}
            <li class="muted">Rien de prévu</li>
          {/each}
        </ol>
        {#if l.free.length}
          <p class="free tabular">Libre : {l.free.map((g) => `${hour(g.start)}-${hour(g.end)}`).join(', ')}</p>
        {/if}
      </div>
    {/each}
  </div>

  <button class="btn btn-line" onclick={onbusy}>Je suis occupé ce jour-là</button>
</div>

<style>
  .day {
    display: grid;
    gap: 1.25rem;
  }
  .vac {
    font-weight: 600;
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: 1.15rem;
    margin-bottom: 0.4rem;
  }
  .together {
    padding: 0.9rem 1rem;
    border-radius: var(--r-m);
    background: color-mix(in srgb, var(--marker) 40%, transparent);
  }
  .slots {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
    font-weight: 600;
  }
  .slots span {
    font-weight: 400;
    color: var(--ink-2);
    font-size: 0.85rem;
  }
  .lanes {
    display: grid;
    gap: 1.25rem;
  }
  @media (min-width: 560px) {
    .lanes {
      grid-template-columns: 1fr 1fr;
    }
  }
  .lane {
    padding-left: 0.9rem;
    border-left: 4px solid var(--pink);
  }
  .lane.noan {
    border-color: var(--blue);
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.3rem;
    font-size: 0.95rem;
  }
  li.occupe {
    font-style: italic;
  }
  li.evenement button {
    font-weight: 600;
    text-align: left;
    text-decoration: underline;
    text-decoration-thickness: 1.5px;
    text-underline-offset: 3px;
  }
  .free {
    margin-top: 0.5rem;
    font-size: 0.88rem;
    color: var(--ink-2);
  }
  .muted {
    color: var(--muted);
  }
  .btn {
    justify-self: start;
  }
</style>
