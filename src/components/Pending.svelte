<script lang="ts">
  // "À placer" looks like a call log: ruled lines, not cards.
  import { callsThisWeek, mondayOf, planAll, ymd } from '../lib/engine.ts';
  import { store } from '../lib/store.svelte.ts';
  import { duration, longDate, when, whoLabel } from '../lib/format.ts';
  import type { Task } from '../lib/types.ts';
  import Signal from './Signal.svelte';
  import Results from './Results.svelte';

  let { ontask, onnew, onguide }: { ontask: (t: Task) => void; onnew: () => void; onguide?: () => void } = $props();

  // "mine": given to me (or to both of us), or booked / asked for me. "Le premier libre" is not anyone's yet.
  const visible = (t: Task) => t.assignee === store.me || t.assignee === 'both' || t.slot_member === store.me || t.slot_member === 'both';
  let onlyMine = $state(false);

  const pending = $derived(
    store.data.tasks
      .filter((t) => t.status === 'pending' && (!onlyMine || visible(t)))
      .sort((a, b) => b.priority - a.priority || (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.created_at.localeCompare(b.created_at)),
  );
  // The first few get a suggestion each, spread out as if the ones above were booked.
  const best = $derived(planAll(store.world, pending.slice(0, 12), store.now));

  const booked = $derived(
    store.data.tasks
      .filter((t) => (t.status === 'booked' || t.status === 'requested') && (!onlyMine || visible(t)))
      .sort((a, b) => (a.slot_start ?? '').localeCompare(b.slot_start ?? '')),
  );

  const weekStart = $derived(mondayOf(ymd(store.now)));
  const doneThisWeek = $derived(
    store.data.tasks.filter((t) => t.status === 'done' && t.kind === 'appel' && t.updated_at.slice(0, 10) >= weekStart).length,
  );
  const goal = $derived(store.data.settings.weekly_goal || 10);
  // who has how many calls this week (done, booked or asked for)
  // on Saturday and Sunday, count the week that's coming
  const shareDay = $derived(ymd(store.now + ([0, 6].includes(new Date(store.now).getDay()) ? 2 * 86_400_000 : 0)));
  const share = $derived(callsThisWeek(store.world, shareDay));
  const shareMax = $derived(Math.max(1, share.raphael, share.noan));
</script>

<div class="pwrap">
<section class="pending">
  <aside class="stats">
  <Results />
  {#if onguide && store.data.settings.call_guide}
    <button class="btn btn-line guidebtn" onclick={onguide}>Lire le guide d'appel</button>
  {/if}

  <div class="share" aria-label="Appels cette semaine : {store.name('raphael')} {share.raphael}, {store.name('noan')} {share.noan}">
    <p>Appels de la semaine, faits ou prévus</p>
    {#each ['raphael', 'noan'] as const as p}
      <div class="who">
        <span class="name"><i class="dot {p}"></i>{p === store.me ? 'Toi' : store.name(p)}</span>
        <span class="sbar"><i class={p} style="width: {(share[p] / shareMax) * 100}%"></i></span>
        <b class="tabular">{share[p]}</b>
      </div>
    {/each}
  </div>

  <div class="goal" aria-label="{doneThisWeek} appels faits sur {goal} cette semaine">
    <div class="tally" aria-hidden="true">
      {#each Array.from({ length: goal }) as _, i}
        <i class:done={i < doneThisWeek} style="--tilt: {((i * 37) % 7) - 3}deg"></i>
      {/each}
    </div>
    <p><strong class="tabular">{doneThisWeek}</strong> appel{doneThisWeek > 1 ? 's' : ''} sur {goal} cette semaine</p>
  </div>

  </aside>

  <div class="lists">
  <div class="bar">
    <h2>Pas encore placés <span class="count tabular">{pending.length}</span></h2>
    <button class="filter" aria-pressed={onlyMine} onclick={() => (onlyMine = !onlyMine)}>
      Les miens
    </button>
  </div>

  {#if pending.length === 0 && onlyMine}
    <div class="empty">
      <p>Aucun événement à placer n'est pour toi seul. Les appels « pour le premier libre » sont dans « Tout ».</p>
      <button class="btn btn-line" onclick={() => (onlyMine = false)}>Tout voir</button>
    </div>
  {:else if pending.length === 0}
    <div class="empty">
      <p>Rien à placer pour l'instant.</p>
      <button class="btn btn-line" onclick={onnew}>Ajouter un événement</button>
    </div>
  {:else}
    <ul>
      {#each pending as t (t.id)}
        {@const r = best.get(t.id)}
        <li>
          <button class="row" onclick={() => ontask(t)}>
            <span class="dot {t.assignee}" aria-hidden="true"></span>
            <span class="main">
              <span class="title">{t.title}{#if t.priority === 3}<em class="urgent">urgent</em>{/if}</span>
              <span class="meta">
                {duration(t.duration_min)}, {whoLabel(store.data.members, t.assignee, store.me)}{#if t.deadline}, avant le {longDate(t.deadline)}{/if}{#if t.attempts}, {t.attempts} essai{t.attempts > 1 ? 's' : ''}{/if}
              </span>
            </span>
            {#if r}
              <span class="best">
                <Signal level={r.level} word={false} size="s" />
                <span class="when tabular">{when(r.start, store.now)}{#if t.assignee === 'any'}, {r.member === store.me ? 'toi' : store.name(r.member)}{/if}</span>
              </span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if booked.length}
    <h2 class="sub">Réservés et demandés</h2>
    <ul>
      {#each booked as t (t.id)}
        <li>
          <button class="row" onclick={() => ontask(t)}>
            <span class="dot {t.slot_member ?? t.assignee}" aria-hidden="true"></span>
            <span class="main">
              <span class="title">{t.title}</span>
              <span class="meta tabular">{when(Date.parse(t.slot_start!), store.now)}, {whoLabel(store.data.members, t.slot_member ?? t.assignee, store.me)}{#if t.status === 'requested'}, <em class="wait">{t.booked_by === store.me ? 'en attente de réponse' : 'à accepter'}</em>{/if}</span>
            </span>
            {#if t.level}<span class="best"><Signal level={t.level as 1 | 2 | 3 | 4 | 5} word={false} size="s" /></span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  </div>
</section>
</div>

<style>
  .guidebtn {
    justify-self: start;
    min-height: 40px;
    font-size: 0.92rem;
  }
  .pwrap {
    container-type: inline-size;
  }
  .stats,
  .lists {
    display: grid;
    gap: 0.5rem;
    min-width: 0;
  }
  @container (min-width: 820px) {
    .pending {
      grid-template-columns: minmax(0, 1fr) 360px;
      column-gap: 3rem;
      align-items: start;
    }
    .stats {
      grid-column: 2;
      grid-row: 1;
      position: sticky;
      top: 1rem;
    }
    .lists {
      grid-column: 1;
      grid-row: 1;
    }
  }
  .pending {
    display: grid;
    gap: 0.5rem;
  }
  .share {
    display: grid;
    gap: 0.35rem;
    padding: 1rem 0 0.25rem;
  }
  .share p {
    font-size: 0.85rem;
    color: var(--ink-2);
  }
  .who {
    display: grid;
    grid-template-columns: 5.5rem 1fr 2ch;
    align-items: center;
    gap: 0.6rem;
  }
  .name {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-weight: 600;
    font-size: 0.92rem;
  }
  .sbar {
    height: 10px;
    border-radius: 5px;
    background: var(--rule);
    overflow: hidden;
  }
  .sbar i {
    display: block;
    height: 100%;
    border-radius: 5px;
    transition: width 0.4s var(--ease);
  }
  .sbar i.raphael {
    background: var(--pink);
  }
  .sbar i.noan {
    background: var(--blue);
  }
  .who b {
    font-family: var(--font-display);
    text-align: right;
  }
  .goal {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 0.9rem 0 1rem;
    border-bottom: 1.5px solid var(--ink);
  }
  .goal p {
    font-size: 0.95rem;
    color: var(--ink-2);
  }
  .goal strong {
    font-family: var(--font-display);
    font-size: 1.5rem;
    color: var(--ink);
  }
  .tally {
    display: flex;
    gap: 4px;
    height: 30px;
    align-items: stretch;
  }
  .tally i {
    width: 3px;
    border-radius: 2px;
    background: var(--rule);
    transform: rotate(var(--tilt));
  }
  .tally i.done {
    background: var(--ink);
  }
  .tally i:nth-child(5n) {
    margin-right: 6px;
  }

  .bar {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding-top: 0.75rem;
  }
  h2 {
    font-size: 1.4rem;
    font-variation-settings: 'wdth' 85;
  }
  .sub {
    font-size: 1.35rem;
    margin-top: 1.5rem;
  }
  .count {
    font-size: 0.55em;
    color: var(--muted);
    vertical-align: super;
  }
  .filter[aria-pressed='true'] {
    background: var(--ink);
    color: var(--paper);
    box-shadow: none;
  }
  .filter {
    font-size: 0.9rem;
    color: var(--ink-2);
    padding: 0.4rem 0.6rem;
    border-radius: 999px;
    box-shadow: inset 0 0 0 1.5px var(--rule);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li + li {
    border-top: 1px solid var(--rule);
  }
  .row {
    width: 100%;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.8rem;
    padding: 0.85rem 0.15rem;
    text-align: left;
    border-radius: var(--r-s);
    transition: background 0.15s;
  }
  .row:hover {
    background: var(--paper-2);
  }
  .main {
    display: grid;
    gap: 0.1rem;
    min-width: 0;
  }
  .title {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .urgent {
    font-style: normal;
    font-size: 0.75rem;
    font-weight: 700;
    color: var(--bad);
    margin-left: 0.5rem;
  }
  .meta {
    font-size: 0.85rem;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .wait {
    font-style: normal;
    font-weight: 600;
    color: var(--ink);
  }
  .best {
    display: grid;
    justify-items: end;
    gap: 0.15rem;
  }
  .when {
    font-size: 0.78rem;
    color: var(--ink-2);
    white-space: nowrap;
  }
  .empty {
    display: grid;
    justify-items: start;
    gap: 0.9rem;
    padding: 2rem 0;
    color: var(--ink-2);
  }
</style>
