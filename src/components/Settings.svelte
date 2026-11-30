<script lang="ts">
  import { backend, store } from '../lib/store.svelte.ts';
  import { releaseDate, version } from '../lib/version.svelte.ts';
  import TimetableEditor from './TimetableEditor.svelte';

  let { onreport }: { onreport: () => void } = $props();
  import { fmtMin, mondayOf, parityOf, ymd } from '../lib/engine.ts';
  import { fromTimeInput, longDate, toTimeInput, uid } from '../lib/format.ts';
  import type { Parity, SchoolBlock, Slug } from '../lib/types.ts';

  const DAYS = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

  // ---- notifications
  let pushState = $state<'off' | 'on' | 'denied' | 'install' | 'unsupported' | 'working'>(
    localStorage.getItem('binome-push') === 'on' && typeof Notification !== 'undefined' && Notification.permission === 'granted' ? 'on' : 'off',
  );
  async function togglePush() {
    if (pushState === 'on') {
      await store.disablePush();
      pushState = 'off';
      return;
    }
    pushState = 'working';
    try {
      const r = await store.enablePush();
      pushState = r === 'ok' ? 'on' : r;
    } catch {
      pushState = 'unsupported';
    }
  }

  // ---- agenda
  const agenda = $derived(store.meMember ? backend.agendaUrl(store.meMember) : null);
  let copied = $state(false);
  async function copy() {
    if (!agenda) return;
    await navigator.clipboard.writeText(agenda.replace(/^webcal/, 'https'));
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }

  // ---- weeks
  // on Saturday and Sunday, talk about the week that's coming
  const weekend = $derived([0, 6].includes(new Date(store.now).getDay()));
  const thisMonday = $derived(mondayOf(ymd(store.now + (weekend ? 2 * 86_400_000 : 0))));
  const thisParity = $derived(parityOf(store.world, thisMonday));
  function flipParity() {
    store.setSetting('parity_ref', { monday: thisMonday, parity: thisParity === 'Q1' ? 'Q2' : 'Q1' });
  }

  // ---- vacations
  let vFrom = $state('');
  let vTo = $state('');
  let vLabel = $state('');
  function addVacation(e: Event) {
    e.preventDefault();
    if (!vFrom || !vTo || vTo < vFrom) return;
    store.setSetting('vacations', [...store.data.settings.vacations, { from: vFrom, to: vTo, label: vLabel.trim() || 'Vacances' }]);
    vFrom = vTo = vLabel = '';
  }
  const removeVacation = (i: number) => store.setSetting('vacations', store.data.settings.vacations.filter((_, j) => j !== i));
</script>

<div class="swrap">
<div class="settings">
  <section>
    <h2>Un problème, une idée ?</h2>
    <p>Dis-le à Claude : il corrige et met l'appli à jour tout seul, et tu vois où il en est.</p>
    <button class="btn btn-ink left" onclick={onreport}>Signaler un problème</button>
  </section>

  <section>
    <h2>Toi</h2>
    <p class="me"><span class="dot {store.me}"></span>{store.me ? store.name(store.me) : ''}</p>
    <button class="btn btn-quiet left" onclick={() => backend.signOut().then(() => location.reload())}>Déconnecter cet appareil</button>
  </section>

  <section>
    <h2>Version de l'appli</h2>
    {#if version.current.build === 'dev'}
      <p>Version de développement (sur l'ordinateur de Claude).</p>
    {:else}
      <p>Cette version a été mise en ligne le <strong>{releaseDate(version.current.builtAt)}</strong>.</p>
      {#if version.outdated && version.latest}
        <p class="status old">Une version plus récente existe (mise en ligne le {releaseDate(version.latest.builtAt)}).</p>
        <button class="btn btn-ink left" onclick={() => version.update()}>Mettre à jour maintenant</button>
      {:else if version.upToDate}
        <p class="status ok">C'est la dernière version.</p>
      {:else if version.failed}
        <p class="status">Impossible de vérifier sans connexion.</p>
      {/if}
      <button class="btn btn-quiet left" onclick={() => version.check()} disabled={version.checking}>
        {version.checking ? 'Vérification…' : 'Vérifier maintenant'}
      </button>
    {/if}
  </section>

  <section>
    <h2>Notifications</h2>
    <p>Cet appareil te prévient quand {store.other ? store.name(store.other) : "l'autre"} réserve ou annule un créneau, quand l'appli conseille un moment, et un quart d'heure avant chacun de tes créneaux.</p>
    {#if pushState === 'install'}
      <p class="tip">Sur iPhone, ajoute d'abord Binôme à l'écran d'accueil : bouton Partager de Safari, puis « Sur l'écran d'accueil ». Ouvre l'app depuis l'icône et reviens ici.</p>
    {:else if pushState === 'denied'}
      <p class="tip">Les notifications sont bloquées. Autorise-les dans les réglages de l'appareil (Notifications, Binôme), puis réessaie.</p>
    {:else if pushState === 'unsupported'}
      <p class="tip">Cet appareil ou ce navigateur ne peut pas recevoir les notifications de Binôme. Sur Mac, utilise Safari ou Chrome ; sur iPhone, l'icône de l'écran d'accueil.</p>
    {/if}
    <button class="btn {pushState === 'on' ? 'btn-line' : 'btn-ink'} left" onclick={togglePush} disabled={pushState === 'working'}>
      {pushState === 'on' ? 'Couper sur cet appareil' : 'Activer sur cet appareil'}
    </button>
  </section>

  {#if agenda}
    <section>
      <h2>Dans ton agenda</h2>
      <p>Les créneaux réservés pour toi apparaissent dans Calendrier, sur l'iPhone et sur le Mac, et se mettent à jour tout seuls.</p>
      <div class="row">
        <a class="btn btn-ink" href={agenda}>Ajouter à Calendrier</a>
        <button class="btn btn-quiet" onclick={copy}>{copied ? 'Lien copié' : 'Copier le lien'}</button>
      </div>
      <p class="muted small">Ce lien est personnel : ne le partage pas.</p>
    </section>
  {/if}

  <section>
    <h2>Semaines 1 et 2</h2>
    <p>{weekend ? 'La semaine qui arrive' : 'Cette semaine'} est une <strong>semaine {thisParity === 'Q1' ? '1' : '2'}</strong>.</p>
    <button class="btn btn-quiet left" onclick={flipParity}>Non, c'est une semaine {thisParity === 'Q1' ? '2' : '1'}</button>
  </section>

  <section class="wide">
    <h2>Emplois du temps</h2>
    <TimetableEditor />
  </section>

  <section>
    <h2>Vacances</h2>
    <p>Pendant les vacances, les cours ne comptent plus.</p>
    <ul class="vac">
      {#each store.data.settings.vacations as v, i}
        <li><span><strong>{v.label}</strong> du {longDate(v.from)} au {longDate(v.to)}</span><button class="btn btn-quiet" onclick={() => removeVacation(i)}>Retirer</button></li>
      {/each}
    </ul>
    <form class="vform" onsubmit={addVacation}>
      <label class="field"><span>Du</span><input class="input" type="date" bind:value={vFrom} required /></label>
      <label class="field"><span>Au</span><input class="input" type="date" bind:value={vTo} required /></label>
      <label class="field wide"><span>Nom</span><input class="input" bind:value={vLabel} placeholder="Vacances d'hiver" /></label>
      <button class="btn btn-line wide">Ajouter ces vacances</button>
    </form>
  </section>

  <section>
    <h2>Objectif d'appels</h2>
    <div class="stepper">
      <button class="btn btn-line" onclick={() => store.setSetting('weekly_goal', Math.max(1, store.data.settings.weekly_goal - 1))} aria-label="Un de moins">−</button>
      <span class="goal tabular">{store.data.settings.weekly_goal}</span>
      <button class="btn btn-line" onclick={() => store.setSetting('weekly_goal', store.data.settings.weekly_goal + 1)} aria-label="Un de plus">+</button>
      <span class="muted">par semaine, à vous deux</span>
    </div>
  </section>
</div>
</div>

<style>
  .swrap {
    container-type: inline-size;
  }
  @container (min-width: 860px) {
    .swrap .settings {
      display: block;
      columns: 2;
      column-gap: 1.5rem;
    }
    .settings > section {
      break-inside: avoid;
      margin-bottom: 1.5rem;
      padding: 1.25rem 1.4rem;
      border: 0;
      border-radius: var(--r-l);
      background: var(--sheet);
      box-shadow: inset 0 0 0 1px var(--rule), var(--sheen), var(--shadow-1);
    }
    .settings > section.wide {
      column-span: all;
    }
  }
  .settings {
    display: grid;
    gap: 0;
  }
  /* iOS "inset grouped": every setting in its own soft card */
  section {
    display: grid;
    gap: 0.75rem;
    padding: 1.1rem 1.15rem;
    margin-bottom: 0.9rem;
    border-radius: var(--r-l);
    background: var(--sheet);
    box-shadow: inset 0 0 0 1px var(--rule), var(--sheen), var(--shadow-1);
  }

  h2 {
    font-size: 1.45rem;
    font-variation-settings: 'wdth' 85;
  }
  h3 {
    font-size: 1rem;
    font-family: var(--font-ui);
    font-weight: 600;
    letter-spacing: 0;
  }
  p {
    max-width: 60ch;
    color: var(--ink-2);
  }
  .me {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    color: var(--ink);
    font-weight: 600;
  }
  .muted {
    color: var(--muted);
    font-weight: 400;
  }
  .small {
    font-size: 0.85rem;
  }
  .status {
    font-weight: 600;
    color: var(--ink);
  }
  .status.ok {
    color: var(--l5);
  }
  .status.old {
    color: var(--l2);
  }
  .tip {
    padding: 0.8rem 1rem;
    border-radius: var(--r-m);
    background: var(--paper-2);
    color: var(--ink);
  }
  .left {
    justify-self: start;
    padding-left: 0;
  }
  .btn-ink.left,
  .btn-line.left {
    padding: 0 1.25rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .days {
    display: grid;
    gap: 1rem;
  }
  .day ul {
    list-style: none;
    margin: 0.4rem 0 0;
    padding: 0;
    display: grid;
    gap: 0.35rem;
  }
  .day li,
  .add {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .add {
    flex-wrap: wrap;
  }
  .add {
    margin-top: 0.5rem;
  }
  .time {
    width: 5.9rem;
  }
  .parity {
    width: 5.6rem;
  }
  .time,
  .parity {
    min-height: 40px;
    padding: 0.3rem 0.4rem;
    border-radius: var(--r-s);
    border: 1.5px solid var(--rule);
    background: var(--paper);
    font-size: 1rem;
  }
  .x {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    color: var(--muted);
    border-radius: 50%;
  }
  .vac {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .vac li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.4rem 0;
    color: var(--ink-2);
  }
  .vform {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }
  .wide {
    grid-column: 1 / -1;
  }
  .stepper {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .stepper .btn {
    width: 48px;
    padding: 0;
    font-size: 1.3rem;
  }
  .goal {
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 2rem;
    min-width: 2ch;
    text-align: center;
  }
</style>
