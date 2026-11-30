<script lang="ts">
  import { flushSync } from 'svelte';
  import { addDays, mondayOf, ymd, type Rating } from './lib/engine.ts';
  import { store } from './lib/store.svelte.ts';
  import { longDate, monthName, monthShort } from './lib/format.ts';
  import type { Task } from './lib/types.ts';
  import Busy from './components/Busy.svelte';
  import Day from './components/Day.svelte';
  import DayView from './components/DayView.svelte';
  import Inbox from './components/Inbox.svelte';
  import CallScreen from './components/CallScreen.svelte';
  import Features from './components/Features.svelte';
  import UpdateBanner from './components/UpdateBanner.svelte';
  import UpdateProgress from './components/UpdateProgress.svelte';
  import ReportSheet from './components/ReportSheet.svelte';
  import GuideView from './components/GuideView.svelte';
  import { version } from './lib/version.svelte.ts';
  import { FEATURES_VERSION, type Go } from './lib/features.ts';
  import Feed from './components/Feed.svelte';
  import Chat from './components/Chat.svelte';
  import Segmented from './components/Segmented.svelte';
  import NewTask from './components/NewTask.svelte';
  import Pending from './components/Pending.svelte';
  import Settings from './components/Settings.svelte';
  import Sheet from './components/Sheet.svelte';
  import TaskDetail from './components/TaskDetail.svelte';
  import Week from './components/Week.svelte';
  import Welcome from './components/Welcome.svelte';
  import Wordmark from './components/Wordmark.svelte';

  type Tab = 'semaine' | 'placer' | 'fil' | 'fonctions' | 'reglages';
  const params = new URLSearchParams(location.search);
  const vue = params.get('vue');
  let tab = $state<Tab>(vue === 'messages' ? 'fil' : ((vue as Tab) ?? 'semaine'));
  // the Fil tab has two parts: messages between the two, and what happened
  let filView = $state<'messages' | 'activite'>(vue === 'fil' ? 'activite' : 'messages');
  let chatContext = $state<{ replyTo?: string | null; taskId?: string | null } | null>(null);
  function openChat(ctx: { replyTo?: string | null; taskId?: string | null }) {
    chatContext = ctx;
    filView = 'messages';
    task = null;
    go('fil');
  }

  // On Saturday and Sunday, the week that matters is the next one.
  const currentMonday = () => {
    const d = new Date().getDay();
    return mondayOf(ymd(Date.now() + (d === 0 || d === 6 ? 2 * 86_400_000 : 0)));
  };
  let monday = $state(currentMonday());
  // phone: one day at a time (today, or Monday when it's the weekend)
  let selected = $state(new Date().getDay() % 6 === 0 ? currentMonday() : ymd(Date.now()));
  function moveWeek(delta: number) {
    const offset = Math.round((new Date(selected + 'T12:00').getTime() - new Date(monday + 'T12:00').getTime()) / 86_400_000);
    monday = addDays(monday, 7 * delta);
    selected = addDays(monday, delta > 0 ? 0 : offset >= 0 && offset < 7 ? offset : 4);
  }
  let wide = $state(matchMedia('(min-width: 900px)').matches);

  // keyboard on the phone: hide the tab bar and keep things just above the keys
  const root = document.documentElement;
  const vv = window.visualViewport;
  function keyboardSpace() {
    const kb = vv ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0;
    root.style.setProperty('--kb', `${kb}px`);
  }
  vv?.addEventListener('resize', keyboardSpace);
  vv?.addEventListener('scroll', keyboardSpace);
  const typing = (el: EventTarget | null) =>
    el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit'].includes(el.type));
  document.addEventListener('focusin', (e) => {
    if (!wide && typing(e.target)) root.classList.add('kbd');
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (!typing(document.activeElement)) root.classList.remove('kbd');
      keyboardSpace();
    }, 60);
  });
  // height of the tab bar, so full-screen views stop right above it
  let railEl = $state<HTMLElement>();
  $effect(() => {
    if (!railEl) return;
    const ro = new ResizeObserver(() => root.style.setProperty('--bar', wide ? '0px' : `${railEl!.offsetHeight}px`));
    ro.observe(railEl);
    return () => ro.disconnect();
  });
  matchMedia('(min-width: 900px)').addEventListener('change', (e) => (wide = e.matches));
  let shared = $state(false);
  let highlight = $state<Rating[]>([]);

  let task = $state<Task | null>(null);
  let day = $state<string | null>(null);
  let creating = $state(false);
  let busyDay = $state<string | null>(null);
  let menu = $state(false);
  let calling = $state<Task | null>(null);

  // iOS large titles: once scrolled, the title moves into the blurred bar at the top
  let scrolled = $state(false);
  addEventListener('scroll', () => (scrolled = scrollY > 48), { passive: true });
  const TITLES: Record<string, string> = { placer: 'À placer', fil: 'Fil', fonctions: 'Fonctions', reglages: 'Réglages' };
  const compactTitle = $derived.by(() => (tab === 'semaine' ? weekLabel : TITLES[tab]));
  let reporting = $state(false);
  let guideOpen = $state(false);

  // "Fonctions" page: a dot on the tab when features were added since the last visit
  const featuresSeenAtLoad = localStorage.getItem('binome-features') ?? '';
  let featuresSeen = $state(featuresSeenAtLoad);
  $effect(() => {
    if (tab === 'fonctions' && featuresSeen !== FEATURES_VERSION) {
      featuresSeen = FEATURES_VERSION;
      localStorage.setItem('binome-features', FEATURES_VERSION);
    }
  });
  function goFeature(g: Go) {
    if (g === 'nouveau') return void (creating = true);
    if (g === 'occupe') return void (busyDay = ymd(Date.now()));
    if (g === 'signaler') return void (reporting = true);
    if (g === 'guide') return void (guideOpen = true);
    go(g);
  }

  // Requests for me: a full page on arrival. "Plus tard" hides it until the app is opened again
  // or a new request comes in.
  let dismissed = $state<string[]>([]);
  const showInbox = $derived(store.phase === 'ready' && store.inbox.some((t) => !dismissed.includes(t.id + t.updated_at)));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') dismissed = [];
  });

  version.start();
  store.start().then(() => {
    const id = params.get('tache');
    if (id) {
      const t = store.data.tasks.find((x) => x.id === id);
      if (t) task = t;
    }
    if (params.size) history.replaceState(null, '', location.pathname);
  });

  // Seen activity: a small dot on the "Fil" tab when the other person did something.
  let seen = $state(localStorage.getItem('binome-seen') ?? '');
  const unseen = $derived(store.data.activity.filter((a) => a.actor !== store.me && a.created_at > seen).length);
  $effect(() => {
    if (tab === 'fil' && store.data.activity[0]) {
      seen = store.data.activity[0].created_at;
      localStorage.setItem('binome-seen', seen);
    }
  });

  const weekLabel = $derived.by(() => {
    const end = addDays(monday, 6);
    const a = new Date(monday + 'T12:00');
    const b = new Date(end + 'T12:00');
    return a.getMonth() === b.getMonth()
      ? `${a.getDate()}–${b.getDate()} ${monthName(+a)}`
      : `${a.getDate()} ${monthShort(+a)} – ${b.getDate()} ${monthShort(+b)}`;
  });
  const isThisWeek = $derived(monday === currentMonday());

  function openTask(t: Task) {
    day = null;
    task = t;
  }
  function closeTask() {
    task = null;
    highlight = [];
  }
  function go(t: Tab) {
    const run = () => {
      tab = t;
      menu = false;
      scrollTo({ top: 0 });
    };
    // the page fades into the next one and the tab highlight glides (when the device allows it)
    const vt = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition;
    if (vt && t !== tab && !matchMedia('(prefers-reduced-motion: reduce)').matches) vt.call(document, () => flushSync(run));
    else run();
  }
</script>

{#if store.phase === 'loading'}
  <div class="splash"><Wordmark size="m" /></div>
{:else if store.phase === 'error'}
  <div class="splash">
    <Wordmark size="m" />
    <p>Impossible de charger les données. Vérifie ta connexion, puis recharge la page.</p>
    <button class="btn btn-ink" onclick={() => location.reload()}>Recharger</button>
  </div>
{:else if store.phase === 'join'}
  <Welcome />
{:else}
  <div class="app">
    <nav class="rail" aria-label="Sections" bind:this={railEl}>
      <span class="brand"><Wordmark size="s" /></span>
      <button aria-current={tab === 'semaine' ? 'page' : undefined} onclick={() => go('semaine')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8.5 3v4M15.5 3v4" /></svg>
        <span>Semaine</span>
      </button>
      <button aria-current={tab === 'placer' ? 'page' : undefined} onclick={() => go('placer')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h9" /></svg>
        <span>À placer</span>
      </button>
      <button aria-current={tab === 'fil' ? 'page' : undefined} onclick={() => go('fil')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14v10H9l-4 4z" /></svg>
        <span>Fil</span>
        {#if store.unreadMessages}<i class="badge count" aria-label="{store.unreadMessages} message{store.unreadMessages > 1 ? 's' : ''} non lu{store.unreadMessages > 1 ? 's' : ''}">{store.unreadMessages}</i>
        {:else if unseen}<i class="badge" aria-label="{unseen} nouveau{unseen > 1 ? 'x' : ''}"></i>{/if}
      </button>
      <button aria-current={tab === 'fonctions' ? 'page' : undefined} onclick={() => go('fonctions')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.2 5.6L20 9.3l-4.4 3.8 1.4 5.9L12 16l-5 3 1.4-5.9L4 9.3l5.8-.7z" /></svg>
        <span>Fonctions</span>
        {#if featuresSeen !== FEATURES_VERSION}<i class="badge" aria-label="Nouveautés"></i>{/if}
      </button>
      <button aria-current={tab === 'reglages' ? 'page' : undefined} onclick={() => go('reglages')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" /></svg>
        <span>Réglages</span>
      </button>
      <button class="new" onclick={() => (creating = true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        <span>Ajouter</span>
      </button>
    </nav>

    <main class="main {tab}">
      {#if tab === 'placer' || tab === 'reglages' || (tab === 'fil' && (wide || filView === 'activite'))}
        <h1 class="large">{TITLES[tab]}</h1>
      {/if}
      {#if tab === 'semaine'}
        <header class="top">
          <div class="title">
            <h1>{weekLabel}</h1>
            {#if !isThisWeek}<button class="btn btn-quiet today" onclick={() => ((monday = currentMonday()), (selected = new Date().getDay() % 6 === 0 ? currentMonday() : ymd(Date.now())))}>Revenir à cette semaine</button>{/if}
          </div>
          <div class="tools">
            <button class="round" onclick={() => moveWeek(-1)} aria-label="Semaine précédente">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <button class="round" onclick={() => moveWeek(1)} aria-label="Semaine suivante">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
            </button>
          </div>
        </header>
        {#if wide}
          <div class="legend">
            <span>Dans chaque jour :</span>
            <span><i class="sw raphael"></i>{store.me === 'raphael' ? 'toi' : store.name('raphael')} à gauche</span>
            <span><i class="sw noan"></i>{store.me === 'noan' ? 'toi' : store.name('noan')} à droite</span>
            <button class="sharedtoggle" aria-pressed={shared} onclick={() => (shared = !shared)}><i class="sw marker"></i>Libres tous les deux</button>
          </div>
          <div class="weekwrap">
            <Week {monday} recos={highlight} showShared={shared} onday={(d) => (day = d)} ontask={openTask} />
          </div>
        {:else}
          <DayView {monday} bind:day={selected} recos={highlight} ontask={openTask} onweek={moveWeek} />
        {/if}
        <aside class="side">
          <Pending ontask={openTask} onnew={() => (creating = true)} onguide={() => (guideOpen = true)} />
        </aside>
      {:else if tab === 'placer'}
        <Pending ontask={openTask} onnew={() => (creating = true)} onguide={() => (guideOpen = true)} />
      {:else if tab === 'fil' && wide}
        <!-- large screen: the conversation and the activity side by side -->
        <div class="filgrid">
          <section class="chatcard" aria-label="Messages">
            <Chat bind:context={chatContext} ontask={openTask} fill />
          </section>
          <aside class="activity">
            <h2>Ce qui s'est passé</h2>
            <Feed ontask={openTask} onreply={(a) => openChat({ replyTo: a.id })} />
          </aside>
        </div>
      {:else if tab === 'fil'}
        {#snippet filSwitch()}
          <Segmented
            label="Afficher"
            bind:value={filView}
            options={[
              { value: 'messages', label: 'Messages', badge: store.unreadMessages },
              { value: 'activite', label: "Ce qui s'est passé" },
            ]}
          />
        {/snippet}
        {#if filView === 'messages'}
          <Chat bind:context={chatContext} ontask={openTask} top={filSwitch} />
        {:else}
          <div class="filtabs">{@render filSwitch()}</div>
          <Feed ontask={openTask} onreply={(a) => openChat({ replyTo: a.id })} />
        {/if}
      {:else if tab === 'fonctions'}
        <Features ongo={goFeature} seenBefore={featuresSeenAtLoad} onreport={() => (reporting = true)} />
      {:else}
        <Settings onreport={() => (reporting = true)} />
      {/if}
    </main>

    <div class="fabwrap" hidden={tab === 'reglages' || (tab === 'fil' && filView === 'messages')}>
      {#if menu}
        <div class="fabmenu">
          <button class="btn btn-ink" onclick={() => ((menu = false), (creating = true))}>Nouvel événement</button>
          <button class="btn btn-ink" onclick={() => ((menu = false), (busyDay = ymd(Date.now())))}>Je suis occupé</button>
        </div>
      {/if}
      <button class="fab" class:open={menu} onclick={() => (menu = !menu)} aria-expanded={menu} aria-label="Ajouter">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </button>
    </div>
  </div>

  <Sheet open={!!task} onclose={closeTask} title={task?.title ?? ''}>
    {#if task}
      {#key task.id}
        <TaskDetail {task} onclose={closeTask} onrecos={(r) => (highlight = r)} oncall={(t) => ((calling = t), closeTask())} onmessage={(t) => openChat({ taskId: t.id })} />
      {/key}
    {/if}
  </Sheet>

  <Sheet open={!!day} onclose={() => (day = null)} title={day ? longDate(day) : ''}>
    {#if day}
      <Day {day} ontask={openTask} onbusy={() => ((busyDay = day), (day = null))} />
    {/if}
  </Sheet>

  <Sheet open={creating} onclose={() => (creating = false)} title="Nouvel événement">
    <NewTask oncreated={(t) => ((creating = false), setTimeout(() => openTask(t), 250))} />
  </Sheet>

  <Sheet open={guideOpen} onclose={() => (guideOpen = false)} title="Guide d'appel">
    <GuideView />
  </Sheet>

  <Sheet open={reporting} onclose={() => (reporting = false)} title="Signaler un problème">
    <ReportSheet />
  </Sheet>

  <UpdateProgress onopen={() => (reporting = true)} />

  <Sheet open={!!busyDay} onclose={() => (busyDay = null)} title="Mon emploi du temps change">
    {#if busyDay}<Busy day={busyDay} />{/if}
  </Sheet>
{/if}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="safe-top" class:scrolled={scrolled && store.phase === 'ready' && !(tab === 'fil' && filView === 'messages')} aria-hidden="true" onclick={() => scrollTo({ top: 0, behavior: 'smooth' })}>
  <span>{compactTitle}</span>
</div>
<UpdateBanner />

{#if calling}
  <CallScreen task={calling} onclose={() => (calling = null)} />
{/if}

{#if showInbox}
  <Inbox onlater={() => (dismissed = store.inbox.map((t) => t.id + t.updated_at))} />
{/if}

{#if store.toast}
  {#key store.toast.id}
    <div class="toast {store.toast.kind}" role="status">
      {#if store.toast.kind === 'ok'}
        <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path class="check" d="M7.5 12.5l3 3 6-6.5" /></svg>
      {:else}
        <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 7v6M12 16.5v.5" /></svg>
      {/if}
      <span>{store.toast.text}</span>
    </div>
  {/key}
{/if}

<style>
  .splash {
    min-height: 100dvh;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1.25rem;
    padding: 2rem;
    text-align: center;
  }
  .splash p {
    max-width: 32ch;
    color: var(--ink-2);
  }

  .app {
    min-height: 100dvh;
  }
  .main {
    padding: calc(0.75rem + var(--safe-t)) 1rem calc(96px + var(--safe-b));
    max-width: 760px;
    margin: 0 auto;
  }
  .side {
    display: none;
  }

  /* bottom tab bar on phones */
  .rail {
    transition: transform 0.3s cubic-bezier(0.32, 0.72, 0, 1);
    position: fixed;
    z-index: 20;
    left: 0;
    right: 0;
    bottom: 0;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    padding: 0.35rem 0.5rem calc(0.35rem + var(--safe-b));
    background: var(--glass);
    backdrop-filter: blur(24px) saturate(1.6);
    -webkit-backdrop-filter: blur(24px) saturate(1.6);
    border-top: 1px solid var(--rule);
  }
  .rail::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: -1px;
    height: 1px;
    background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--pink) 45%, transparent) 30%, color-mix(in srgb, var(--blue) 45%, transparent) 70%, transparent);
  }
  .brand,
  .rail .new {
    display: none;
  }
  .rail button {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 0.15rem;
    padding: 0.35rem 0;
    font-size: 0.72rem;
    color: var(--muted);
    border-radius: var(--r-s);
  }
  .rail button {
    isolation: isolate;
  }
  .rail button[aria-current='page']::before {
    content: '';
    position: absolute;
    inset: 1px 14%;
    z-index: -1;
    border-radius: 12px;
    background: color-mix(in srgb, var(--ink) 9%, transparent);
    view-transition-name: tab-pill;
  }
  .rail button svg {
    transition: transform 0.25s var(--ease);
  }
  .rail button[aria-current='page'] svg {
    transform: translateY(-1px) scale(1.06);
  }
  .rail button[aria-current='page'] {
    color: var(--ink);
    font-weight: 600;
  }
  .rail svg,
  .round svg,
  .fab svg {
    width: 24px;
    height: 24px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .filtabs {
    margin: 0.25rem 0 0.75rem;
  }
  :global(html.kbd) .rail,
  :global(html.kbd) .fabwrap {
    transform: translateY(130%);
    pointer-events: none;
  }
  :global(html.kbd) {
    --bar: 0px !important;
  }
  .badge.count {
    width: auto;
    height: auto;
    min-width: 17px;
    padding: 0 4px;
    top: 0;
    font-size: 0.66rem;
    font-weight: 700;
    line-height: 17px;
    font-style: normal;
    text-align: center;
    color: #fff;
    border-radius: 9px;
  }
  .badge {
    position: absolute;
    top: 4px;
    left: calc(50% + 8px);
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--pink);
    box-shadow: 0 0 0 2px var(--paper);
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }
  .title {
    display: flex;
    align-items: baseline;
    gap: 0.25rem;
    flex-wrap: wrap;
  }
  h1 {
    font-size: clamp(1.9rem, 8vw, 3.2rem);
    font-weight: 800;
    letter-spacing: -0.025em;
    font-variation-settings: 'wdth' 92;
  }
  .today {
    min-height: 36px;
    font-size: 0.9rem;
  }
  .tools {
    display: flex;
    gap: 0.25rem;
  }
  .round {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1.5px var(--rule);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem 1rem;
    margin: 0.6rem 0 0.4rem;
    font-size: 0.8rem;
    color: var(--ink-2);
  }
  .legend span,
  .sharedtoggle {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .sharedtoggle {
    padding: 0.25rem 0.6rem;
    margin-left: auto;
    border-radius: 999px;
    box-shadow: inset 0 0 0 1.5px var(--rule);
    font-size: 0.8rem;
    color: var(--ink-2);
  }
  .sharedtoggle[aria-pressed='true'] {
    box-shadow: inset 0 0 0 1.5px var(--ink);
    color: var(--ink);
    font-weight: 600;
  }
  .sw {
    display: inline-block;
    width: 14px;
    height: 10px;
    border-radius: 2px;
  }
  .sw.raphael {
    background: var(--pink);
  }
  .sw.noan {
    background: var(--blue);
  }
  .sw.marker {
    background: var(--marker);
  }

  .fabwrap {
    position: fixed;
    z-index: 25;
    right: 1rem;
    bottom: calc(76px + var(--safe-b));
    display: grid;
    justify-items: end;
    gap: 0.6rem;
  }
  .fabwrap[hidden] {
    display: none;
  }
  .fab {
    display: grid;
    place-items: center;
    width: 60px;
    height: 60px;
    border-radius: 50%;
    background: var(--ink);
    color: var(--paper);
    box-shadow: 4px 4px 0 var(--pink), 7px 7px 0 var(--blue);
    transition: transform 0.25s var(--ease), box-shadow 0.25s var(--ease);
  }
  .fab:active {
    box-shadow: 2px 2px 0 var(--pink), 3px 3px 0 var(--blue);
    transform: translate(2px, 2px);
  }
  .fab.open svg {
    transform: rotate(45deg);
  }
  .fab svg {
    transition: transform 0.25s var(--ease);
    stroke-width: 2.2;
  }
  .fabmenu {
    display: grid;
    justify-items: end;
    gap: 0.5rem;
  }
  .fabmenu > * {
    animation: rise 0.34s cubic-bezier(0.34, 1.36, 0.64, 1) both;
    transform-origin: bottom right;
  }
  .fabmenu > :nth-child(1) {
    animation-delay: 0.04s;
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(12px) scale(0.9);
    }
  }

  .large {
    font-size: 2.15rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    font-variation-settings: 'wdth' 88;
    margin: 0.35rem 0 0.6rem;
  }
  .safe-top {
    position: fixed;
    z-index: 35;
    top: 0;
    left: 0;
    right: 0;
    height: var(--safe-t);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    transition: height 0.3s cubic-bezier(0.32, 0.72, 0, 1), box-shadow 0.3s;
    /* frosted glass: strong blur, and enough colour that nothing stays readable behind it,
       even where the blur is not drawn */
    /* same recipe as the tab bar, which Safari blurs correctly: no pointer-events:none
       (Safari can skip the blur of a layer that ignores touches), no forced 3D layer */
    background: color-mix(in srgb, var(--paper) 72%, transparent);
    -webkit-backdrop-filter: blur(20px) saturate(1.8);
    backdrop-filter: blur(20px) saturate(1.8);
  }
  /* a soft edge under the bar, so content fades into it instead of being cut */
  .safe-top::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 100%;
    height: 14px;
    background: linear-gradient(180deg, color-mix(in srgb, var(--paper) 55%, transparent), transparent);
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.3s;
  }
  .safe-top.scrolled::after {
    opacity: 1;
  }
  .safe-top span {
    padding-bottom: 0.65rem;
    font-weight: 650;
    font-size: 1rem;
    opacity: 0;
    transform: translateY(6px);
    transition: opacity 0.25s, transform 0.3s cubic-bezier(0.32, 0.72, 0, 1);
  }
  .safe-top.scrolled {
    height: calc(var(--safe-t) + 44px);
    box-shadow: 0 1px 0 var(--rule);
  }
  .safe-top.scrolled span {
    opacity: 1;
    transform: none;
  }
  .toast {
    position: fixed;
    z-index: 60;
    left: 50%;
    top: calc(12px + var(--safe-t));
    transform: translateX(-50%);
    max-width: min(92vw, 420px);
    padding: 0.8rem 1.1rem;
    border-radius: var(--r-m);
    background: var(--ink);
    color: var(--paper);
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    text-align: left;
    box-shadow: 0 12px 36px rgb(12 14 28 / 0.25);
    animation: toast 0.5s cubic-bezier(0.34, 1.36, 0.64, 1);
  }
  .toast.error {
    background: var(--bad);
    color: #fff;
  }
  .toast .ic {
    flex: none;
    width: 22px;
    height: 22px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .toast.ok .ic circle {
    stroke: var(--l5);
  }
  .toast .check {
    stroke-dasharray: 16;
    stroke-dashoffset: 16;
    animation: draw 0.35s 0.2s var(--ease) forwards;
  }
  @keyframes draw {
    to {
      stroke-dashoffset: 0;
    }
  }
  @keyframes toast {
    from {
      opacity: 0;
      transform: translate(-50%, -18px) scale(0.92);
    }
  }

  /* ---------- large screens: side rail + week with the list beside it ---------- */
  @media (min-width: 900px) {
    .safe-top {
      display: none;
    }
    .large {
      font-size: 2.6rem;
      margin: 0 0 1rem;
    }
    .rail {
      top: 0;
      right: auto;
      width: 104px;
      grid-template-columns: 1fr;
      grid-auto-rows: min-content;
      align-content: start;
      gap: 0.4rem;
      padding: 1.5rem 0.5rem;
      border-top: 0;
      border-right: 1px solid var(--rule);
    }
    .brand {
      display: block;
      justify-self: center;
      margin-bottom: 1.5rem;
    }
    .rail .new {
      display: grid;
      margin-top: 1rem;
      color: var(--ink);
    }
    .rail button {
      padding: 0.6rem 0;
      font-size: 0.78rem;
    }
    .rail button:hover {
      background: var(--paper-2);
    }
    .fabwrap {
      display: none;
    }
    .main {
      margin: 0 0 0 104px;
      max-width: none;
      padding: 1.5rem 2rem 3rem;
    }
    /* pages other than the week: centred in the space next to the rail */
    .main.placer,
    .main.fil,
    .main.reglages {
      max-width: calc(1180px + 104px + 6rem);
      padding: 2rem 3rem 3rem;
      margin: 0 auto;
      padding-left: calc(104px + 3rem);
    }
    .main.fonctions {
      max-width: calc(780px + 104px + 6rem);
      margin: 0 auto;
      padding: 1rem 3rem 3rem calc(104px + 3rem);
    }
    .filgrid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 380px;
      gap: 2rem;
      height: calc(100dvh - 8rem);
    }
    .chatcard {
      display: grid;
      grid-template-rows: minmax(0, 1fr);
      min-height: 0;
      padding: 0 1.25rem 1rem;
      border-radius: var(--r-l);
      background: var(--sheet);
      box-shadow: inset 0 0 0 1px var(--rule), var(--sheen), var(--shadow-2);
    }
    .cardhead {
      display: flex;
      align-items: baseline;
      gap: 0.75rem;
      padding: 1rem 0 0.75rem;
      border-bottom: 1px solid var(--rule);
    }
    .cardhead .who {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      font-family: var(--font-display);
      font-weight: 700;
      font-size: 1.35rem;
    }
    .cardhead .sub {
      font-size: 0.85rem;
      color: var(--muted);
    }
    .activity {
      min-height: 0;
      overflow-y: auto;
      padding-right: 0.25rem;
    }
    .activity h2 {
      position: sticky;
      top: 0;
      z-index: 1;
      font-size: 1.35rem;
      padding: 1rem 0 0.75rem;
      background: var(--paper);
      border-bottom: 1.5px solid var(--ink);
    }
    .main.semaine {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 340px;
      grid-template-rows: auto auto 1fr;
      column-gap: 2.5rem;
    }
    .main.semaine .top,
    .main.semaine .legend,
    .main.semaine .weekwrap {
      grid-column: 1;
    }
    .side {
      display: block;
      grid-column: 2;
      grid-row: 1 / span 3;
      align-self: start;
      position: sticky;
      top: 1rem;
      max-height: calc(100dvh - 2rem);
      overflow-y: auto;
    }
    .toast {
      top: auto;
      bottom: 2rem;
    }
  }
</style>
