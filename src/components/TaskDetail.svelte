<script lang="ts">
  // One event: the best moments to place it, a manual pick with a live rating,
  // and once booked, what happened.
  import { at, LEVEL_WORDS, ymd, type Rating } from '../lib/engine.ts';
  import { store } from '../lib/store.svelte.ts';
  import { duration, fromTimeInput, hour, longDate, toTimeInput, when, whoLabel } from '../lib/format.ts';
  import type { Slug, Task } from '../lib/types.ts';
  import RequestCard from './RequestCard.svelte';
  import TimeShift from './TimeShift.svelte';
  import { slide } from 'svelte/transition';
  import Signal from './Signal.svelte';

  let {
    task,
    onclose,
    onrecos,
    oncall,
    onmessage,
  }: { task: Task; onclose: () => void; onrecos: (r: Rating[]) => void; oncall: (t: Task) => void; onmessage: (t: Task) => void } = $props();

  // always read the live version (the other person may change it while it's open)
  const t = $derived(store.data.tasks.find((x) => x.id === task.id) ?? task);
  // for "either of us": the best overall, or the best for one person
  let forWho = $state<'best' | Slug>('best');
  const recos = $derived(t.status === 'pending' ? store.recos(t, 3, forWho === 'best' ? undefined : forWho) : []);
  $effect(() => onrecos(recos));

  let open = $state<number | null>(0);
  // the open suggestion, possibly moved earlier or later
  let adjusted = $state<Rating | null>(null);
  $effect(() => {
    open;
    adjusted = null;
  });
  let picking = $state(false);
  let pickDay = $state(ymd(Date.now() + 86_400_000));
  let pickTime = $state('15:00');
  let pickWho = $state<Slug | 'both' | undefined>(undefined);
  const picked = $derived(picking ? store.rate(t, at(pickDay, fromTimeInput(pickTime)), pickWho) : null);

  let later = $state(false);
  let laterDay = $state(ymd(Date.now() + 2 * 86_400_000));
  let laterTime = $state('10:00');

  let confirmDelete = $state(false);
  let stamp = $state(false);

  async function book(r: Rating) {
    stamp = !store.needsAnswer(r.member);
    await store.place(t, r);
    setTimeout(() => (stamp = false), 900);
  }
  // for yourself you book; for the other person (or both) you send a request
  const otherName = $derived(store.other ? store.name(store.other) : "l'autre");
  const actionLabel = (r: Rating) =>
    !store.needsAnswer(r.member) ? 'Réserver ce moment' : r.member === 'both' ? `Proposer à ${otherName} (pour vous deux)` : `Proposer à ${otherName}`;

  const who = $derived(t.slot_member ?? t.assignee);
  // "How did it go?" only makes sense from a few minutes before the slot.
  const started = $derived(t.slot_start ? Date.parse(t.slot_start) - 10 * 60_000 <= store.now : false);
  const current = $derived(t.status === 'booked' && t.slot_start ? store.rate(t, Date.parse(t.slot_start), (t.slot_member ?? undefined) as Slug | 'both' | undefined) : null);
</script>

<div class="detail">
  <p class="facts">
    <span class="dot {t.assignee}" aria-hidden="true"></span>
    {t.kind === 'appel' ? 'Appel' : t.kind === 'reunion' ? 'Réunion' : 'À faire'}, {duration(t.duration_min)}, pour {whoLabel(store.data.members, t.assignee, store.me)}
    {#if t.deadline}<br />Avant le {longDate(t.deadline)}{/if}
    {#if t.not_before}<br />Pas avant {when(Date.parse(t.not_before), store.now)}{/if}
    {#if t.attempts}<br />{t.attempts} essai{t.attempts > 1 ? 's' : ''} sans réponse pour l'instant{/if}
  </p>

  {#if t.phone}
    <a class="btn btn-line phone tabular" href="tel:{t.phone.replace(/\s/g, '')}">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11.4 11.4 0 003.6.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.57a1 1 0 01-.25 1z" fill="currentColor" /></svg>
      {t.phone}
    </a>
  {/if}
  {#if t.notes}<p class="notes">{t.notes}</p>{/if}
  {#if t.link && /^https:\/\//.test(t.link)}<a class="link" href={t.link} target="_blank" rel="noopener">Ouvrir la fiche</a>{/if}

  {#if t.status === 'booked' && t.slot_start}
    <div class="booked" class:stamp style={current ? `--c: var(--l${current.level})` : undefined}>
      <p class="slot">
        <span class="big tabular">{when(Date.parse(t.slot_start), store.now)}</span>
        <span>pour {whoLabel(store.data.members, who, store.me)}{#if t.booked_by && t.booked_by !== store.me}, réservé par {store.name(t.booked_by)}{/if}</span>
      </p>
      {#if current}
        <Signal level={current.level} size="l" />
        <p class="score tabular">Note : <b>{current.score}</b> sur 100</p>
        {#if current.conflict}
          <p class="warn">{current.reasons[0]?.text}. Il vaut mieux déplacer ce créneau.</p>
        {/if}
      {/if}
    </div>

    {#if !started}
      <p class="muted">Un rappel arrive un quart d'heure avant, si les notifications sont activées.</p>
    {:else if t.kind === 'appel'}
      <button class="btn btn-ink callnow" onclick={() => oncall(t)}>Ouvrir l'écran d'appel</button>
      <h3>Ou dis vite comment ça s'est passé</h3>
      <div class="outcomes">
        <button class="btn btn-line" onclick={() => (store.outcome(t, 'done'), onclose())}>C'est fait</button>
        <button class="btn btn-line" onclick={() => (store.outcome(t, 'noanswer'), onclose())}>Pas de réponse</button>
        <button class="btn btn-line" aria-expanded={later} onclick={() => (later = !later)}>À rappeler</button>
      </div>
      {#if later}
        <div class="pick">
          <label class="field"><span>Rappeler à partir du</span><input class="input" type="date" bind:value={laterDay} /></label>
          <label class="field"><span>vers</span><input class="input" type="time" step="900" bind:value={laterTime} /></label>
          <button class="btn btn-ink" onclick={() => (store.outcome(t, 'later', new Date(at(laterDay, fromTimeInput(laterTime))).toISOString()), onclose())}>
            Remettre à placer
          </button>
        </div>
      {/if}
    {:else}
      <button class="btn btn-ink" onclick={() => (store.outcome(t, 'done'), onclose())}>C'est fait</button>
    {/if}
    <button class="btn btn-quiet" onclick={() => store.unbook(t)}>Annuler ce créneau</button>
  {:else if t.status === 'pending'}
    {#if t.kind === 'appel' && t.phone}
      <button class="btn btn-line callnow" onclick={() => oncall(t)}>Appeler maintenant, sans réserver</button>
    {/if}
    <h3>Les meilleurs moments</h3>
    {#if t.assignee === 'any' && store.me && store.other}
      <div class="choices forwho" role="group" aria-label="Pour qui">
        <button aria-pressed={forWho === 'best'} onclick={() => ((forWho = 'best'), (open = 0))}>Les meilleurs</button>
        <button aria-pressed={forWho === store.me} onclick={() => ((forWho = store.me!), (open = 0))}><span class="dot {store.me}"></span>&nbsp;Pour toi</button>
        <button aria-pressed={forWho === store.other} onclick={() => ((forWho = store.other!), (open = 0))}><span class="dot {store.other}"></span>&nbsp;Pour {store.name(store.other)}</button>
      </div>
    {/if}
    {#if recos.length === 0}
      <p class="muted">Aucun moment libre{forWho !== 'best' ? ` pour ${forWho === store.me ? 'toi' : store.name(forWho)}` : ''} d'ici {t.deadline ? 'la date limite' : 'deux semaines'}. Choisis un moment toi-même, ou repousse la date limite.</p>
    {/if}
    <ol class="recos">
      {#each recos as r, i (r.start + r.member)}
        <li class:open={open === i}>
          <button class="reco" aria-expanded={open === i} onclick={() => (open = open === i ? null : i)}>
            <span class="n" style="--c: var(--l{r.level})">{i + 1}</span>
            <span class="rmain">
              <span class="rwhen tabular">{when(r.start, store.now)}</span>
              <span class="rwho">{r.member === 'both' ? 'tous les deux' : r.member === store.me ? 'toi' : store.name(r.member)}, jusqu'à {hour(r.end)}</span>
            </span>
            <Signal level={r.level} />
          </button>
          {#if open === i}
            {@const cur = adjusted ?? r}
            <div class="why" transition:slide={{ duration: 220 }}>
              <p class="score tabular">Note : <b>{cur.score}</b> sur 100</p>
              <ul>
                {#each cur.reasons.slice(0, 4) as reason}
                  <li class:minus={reason.effect < 0}>{reason.text}</li>
                {/each}
              </ul>
              <TimeShift task={t} base={r} onchange={(x) => (adjusted = x.start === r.start ? null : x)} />
              <button class="btn btn-ink" onclick={() => book(cur)}>{actionLabel(cur)}{cur.start !== r.start ? ` à ${hour(cur.start)}` : ''}</button>
              {#if store.needsAnswer(r.member)}<p class="muted small">{otherName} devra accepter.</p>{/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>

    <button class="btn btn-quiet choose" aria-expanded={picking} onclick={() => (picking = !picking)}>
      {picking ? 'Fermer' : 'Choisir un autre moment'}
    </button>
    {#if picking}
      <div class="pick">
        <label class="field"><span>Jour</span><input class="input" type="date" bind:value={pickDay} /></label>
        <label class="field"><span>Heure</span><input class="input" type="time" step="300" bind:value={pickTime} /></label>
        {#if t.assignee === 'any'}
          <div class="choices" role="group" aria-label="Qui le fait">
            <button aria-pressed={pickWho === undefined} onclick={() => (pickWho = undefined)}>Le plus libre</button>
            <button aria-pressed={pickWho === 'raphael'} onclick={() => (pickWho = 'raphael')}>{store.name('raphael')}</button>
            <button aria-pressed={pickWho === 'noan'} onclick={() => (pickWho = 'noan')}>{store.name('noan')}</button>
          </div>
        {/if}
        {#if picked}
          <div class="verdict" style="--c: var(--l{picked.level})">
            <Signal level={picked.level} size="l" />
            <p class="score tabular">Note : <b>{picked.score}</b> sur 100</p>
            <ul>
              {#each picked.reasons.slice(0, 3) as reason}
                <li class:minus={reason.effect < 0}>{reason.text}</li>
              {/each}
            </ul>
          </div>
          <button class="btn {picked.level <= 2 ? 'btn-line' : 'btn-ink'}" onclick={() => book(picked)}>
            {actionLabel(picked)}{picked.level <= 2 ? ` quand même (${LEVEL_WORDS[picked.level].toLowerCase()})` : ''}
          </button>
        {/if}
      </div>
    {/if}
  {:else if t.status === 'requested' && t.slot_start}
    {#if t.booked_by === store.me}
      <div class="booked waiting">
        <p class="slot">
          <span class="big tabular">{when(Date.parse(t.slot_start), store.now)}</span>
          <span>En attente de la réponse de {otherName}</span>
        </p>
      </div>
      <button class="btn btn-quiet choose" onclick={() => store.cancelRequest(t)}>Retirer la demande</button>
    {:else}
      <RequestCard task={t} ondone={onclose} />
    {/if}
  {:else if t.status === 'done'}
    <p class="muted">{t.outcome === 'injoignable' ? 'Injoignable après 2 essais.' : t.outcome === 'refus' ? 'Pas intéressé : ligne rayée.' : "C'est fait."}</p>
    {#if t.answers && Object.values(t.answers).some(Boolean)}
      <dl class="answers">
        {#each store.data.settings.call_guide?.steps.flatMap((s) => s.fields) ?? [] as f (f.key)}
          {#if t.answers[f.key]}
            <dt>{f.label}</dt>
            <dd>{t.answers[f.key] === true ? 'Oui' : t.answers[f.key]}</dd>
          {/if}
        {/each}
      </dl>
    {/if}
  {/if}

  <button class="btn btn-quiet choose" onclick={() => onmessage(t)}>Écrire à {otherName} à propos de cet événement</button>

  <div class="danger">
    {#if confirmDelete}
      <span>Supprimer pour vous deux ?</span>
      <button class="btn btn-danger" onclick={() => (store.deleteTask(t), onclose())}>Supprimer</button>
      <button class="btn btn-quiet" onclick={() => (confirmDelete = false)}>Garder</button>
    {:else}
      <button class="btn btn-quiet" onclick={() => (confirmDelete = true)}>Supprimer l'événement</button>
    {/if}
  </div>
</div>

<style>
  .detail {
    display: grid;
    gap: 1rem;
  }
  .facts {
    color: var(--ink-2);
    line-height: 1.6;
  }
  .phone {
    justify-self: start;
    font-weight: 600;
    color: var(--ink);
    text-decoration: none;
  }
  .notes {
    white-space: pre-line;
    padding-left: 0.9rem;
    border-left: 2px solid var(--rule);
    color: var(--ink-2);
  }
  .link {
    color: var(--blue);
    font-weight: 600;
  }
  h3 {
    font-size: 1.25rem;
    margin-top: 0.5rem;
  }
  .muted {
    color: var(--muted);
  }
  .recos {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1.5px solid var(--ink);
  }
  .recos > li {
    border-bottom: 1px solid var(--rule);
  }
  .reco {
    width: 100%;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.8rem;
    padding: 0.85rem 0;
    text-align: left;
  }
  .n {
    display: grid;
    place-items: center;
    width: 1.7rem;
    height: 1.7rem;
    border-radius: 6px;
    background: var(--c);
    color: #fff;
    font-family: var(--font-display);
    font-weight: 800;
    transform: rotate(-3deg);
  }
  .rmain {
    display: grid;
  }
  .rwhen {
    font-weight: 600;
  }
  .rwho {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .why {
    display: grid;
    gap: 0.8rem;
    padding: 0 0 1rem 2.5rem;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 0.3rem;
    font-size: 0.92rem;
  }
  ul li {
    padding-left: 1.1em;
    text-indent: -1.1em;
  }
  ul li::before {
    content: '+';
    display: inline-block;
    text-indent: 0;
    width: 1.1em;
    font-weight: 700;
    color: var(--ink);
  }
  ul li.minus::before {
    content: '−';
    color: var(--bad);
  }
  .choose {
    justify-self: start;
    padding-left: 0;
  }
  .pick {
    display: grid;
    gap: 0.75rem;
    padding: 1rem;
    border-radius: var(--r-m);
    background: var(--paper-2);
  }
  .verdict {
    display: grid;
    gap: 0.5rem;
    padding: 0.75rem 0.9rem;
    border-radius: var(--r-m);
    border-left: 4px solid var(--c);
    background: color-mix(in srgb, var(--c) 9%, transparent);
  }
  .booked {
    display: grid;
    gap: 0.75rem;
    padding: 1.1rem 1.1rem 1.2rem;
    border-radius: var(--r-m);
    box-shadow: inset 0 0 0 1.5px var(--c, var(--ink));
    background: color-mix(in srgb, var(--c, transparent) 8%, transparent);
    position: relative;
      box-shadow: inset 0 0 0 1.5px var(--c, var(--rule)), var(--sheen), var(--shadow-2);
  }
  .booked.stamp {
    animation: stamp 0.5s var(--ease);
  }
  @keyframes stamp {
    0% {
      transform: scale(1.06) rotate(-1.5deg);
      box-shadow: inset 0 0 0 3px var(--ink);
    }
    60% {
      transform: scale(0.99);
    }
    100% {
      transform: none;
    }
  }
  .slot {
    display: grid;
    gap: 0.15rem;
    color: var(--ink-2);
  }
  .big {
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.7rem;
    line-height: 1.05;
    color: var(--ink);
    font-variation-settings: 'wdth' 85;
  }
  .booked.waiting {
    box-shadow: inset 0 0 0 1.5px var(--ink);
    border: 0;
    background: repeating-linear-gradient(135deg, var(--paper-2) 0 8px, transparent 8px 16px);
  }
  .small {
    font-size: 0.85rem;
  }
  .score {
    font-size: 0.85rem;
    color: var(--ink-2);
  }
  .score b {
    font-family: var(--font-display);
    font-size: 1.1rem;
    color: var(--ink);
  }
  .forwho {
    margin-top: -0.25rem;
  }
  .callnow {
    justify-self: stretch;
  }
  .answers {
    display: grid;
    gap: 0.2rem;
    margin: 0;
  }
  .answers dt {
    font-size: 0.82rem;
    color: var(--muted);
    margin-top: 0.5rem;
  }
  .answers dd {
    margin: 0;
    white-space: pre-line;
  }
  .warn {
    color: var(--bad);
    font-weight: 500;
  }
  .outcomes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .danger {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin-top: 1rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--rule);
    color: var(--ink-2);
  }
  .danger .btn-quiet {
    padding-left: 0;
  }
</style>
