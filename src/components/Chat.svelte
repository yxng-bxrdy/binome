<script lang="ts">
  // Messages between the two, iMessage-like: a header with the other person, grouped bubbles,
  // and a composer that sits right on top of the keyboard. Text only, nothing becomes HTML.
  import { tick, type Snippet } from 'svelte';
  import { fly } from 'svelte/transition';
  import { store } from '../lib/store.svelte.ts';
  import { dayName, hour } from '../lib/format.ts';
  import { feedText, quickReplies } from '../lib/feed.ts';
  import { ios } from '../lib/motion.ts';
  import type { Activity, Message, Task } from '../lib/types.ts';
  import Avatar from './Avatar.svelte';

  let {
    context = $bindable(),
    ontask,
    fill = false,
    top,
  }: {
    context: { replyTo?: string | null; taskId?: string | null } | null;
    ontask: (t: Task) => void;
    fill?: boolean;
    top?: Snippet;
  } = $props();

  const openedAt = Date.now() - 2000; // only messages arriving now are animated
  const me = $derived(store.me);
  const other = $derived(store.other);
  const otherName = $derived(other ? store.name(other) : "l'autre");
  const msgs = $derived(store.data.messages);
  const lineOf = (id: string | null) => (id ? store.data.activity.find((a) => a.id === id) ?? null : null);
  const taskOf = (id: string | null) => (id ? store.data.tasks.find((t) => t.id === id) ?? null : null);
  const fText = (a: Activity) => feedText(a, store.me, store.me ? store.name(store.me) : '', otherName);

  const ctxLine = $derived(lineOf(context?.replyTo ?? null));
  const ctxTask = $derived(taskOf(context?.taskId ?? ctxLine?.task_id ?? null));
  const replies = $derived(quickReplies(ctxLine, !!ctxTask, ctxLine?.actor === me));

  let text = $state('');
  let sending = $state(false);
  let focused = $state(false);
  let list = $state<HTMLElement>();
  let field = $state<HTMLTextAreaElement>();
  let picked = $state<string | null>(null);

  async function send(value = text) {
    if (!value.trim() || sending) return;
    sending = true;
    // the field empties at once; the text comes back only if sending fails
    const about = { replyTo: context?.replyTo ?? null, taskId: context?.taskId ?? ctxLine?.task_id ?? null };
    const keep = { text: value === text ? text : '', context };
    if (value === text) text = '';
    context = null;
    const ok = await store.sendMessage(value, about);
    sending = false;
    if (!ok) {
      text = keep.text;
      context = keep.context;
    }
    field?.focus();
  }
  function key(e: KeyboardEvent) {
    // on a computer, Entrée sends and Maj+Entrée goes to the line
    if (e.key === 'Enter' && !e.shiftKey && matchMedia('(min-width: 900px)').matches) {
      e.preventDefault();
      send();
    }
  }

  // read, and kept scrolled to the latest message
  const toBottom = (smooth = false) => tick().then(() => list?.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }));
  // "Vu" only when the conversation is really in front of the person: screen on, app in front
  // (a Mac window left open behind another one does not count)
  const looking = () => document.visibilityState === 'visible' && document.hasFocus();
  $effect(() => {
    msgs.length;
    if (looking()) store.markMessagesRead();
    toBottom(true);
  });
  $effect(() => {
    const seen = () => looking() && store.markMessagesRead();
    addEventListener('focus', seen);
    document.addEventListener('visibilitychange', seen);
    return () => {
      removeEventListener('focus', seen);
      document.removeEventListener('visibilitychange', seen);
    };
  });
  $effect(() => {
    if (context) tick().then(() => field?.focus());
  });
  // the keyboard changes the space: stay on the last message
  $effect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const f = () => toBottom();
    vv.addEventListener('resize', f);
    return () => vv.removeEventListener('resize', f);
  });

  // bubbles of the same person within 5 minutes form a group: one tail, one time
  const sameGroup = (a: Message | undefined, b: Message | undefined) =>
    !!a && !!b && a.author === b.author && Math.abs(Date.parse(b.created_at) - Date.parse(a.created_at)) < 5 * 60_000 && a.created_at.slice(0, 10) === b.created_at.slice(0, 10);
  const lastMine = $derived([...msgs].reverse().find((m) => m.author === me));
  const newDay = (m: Message, i: number) => i === 0 || msgs[i - 1].created_at.slice(0, 10) !== m.created_at.slice(0, 10);
  const day = (iso: string) => {
    const d = dayName(Date.parse(iso), store.now);
    return d.charAt(0).toUpperCase() + d.slice(1);
  };
  const lastSeen = $derived(lastMine?.read_at ? `Vu à ${hour(Date.parse(lastMine.read_at))}` : null);
</script>

<div class="chat {me}" class:fill class:phone={!fill} class:hastop={!!top}>
  {#if top}<div class="top">{@render top()}</div>{/if}
  <header class="head">
    <Avatar slug={other} size={36} />
    <div class="who">
      <b>{otherName}</b>
      <span>{lastSeen ?? 'Messages entre vous deux'}</span>
    </div>
  </header>

  <div class="list" bind:this={list}>
    {#if msgs.length === 0}
      <div class="empty">
        <Avatar slug={other} size={64} />
        <p><b>Écris à {otherName}</b></p>
        <p>Ou touche « Répondre » sur une ligne de « Ce qui s'est passé », par exemple un refus.</p>
      </div>
    {/if}
    {#each msgs as m, i (m.id)}
      {@const line = lineOf(m.reply_to)}
      {@const task = taskOf(m.task_id)}
      {@const first = !sameGroup(msgs[i - 1], m) || newDay(m, i)}
      {@const last = !sameGroup(m, msgs[i + 1])}
      {#if newDay(m, i)}<p class="day"><span>{day(m.created_at)}</span></p>{/if}
      <div
        class="msg"
        class:mine={m.author === me}
        class:first
        class:last
        in:fly={{ x: m.author === me ? 18 : -18, y: 8, duration: Date.parse(m.created_at) > openedAt ? 420 : 0, easing: ios }}
      >
        <button class="bubble" onclick={() => (m.author === me ? (picked = picked === m.id ? null : m.id) : null)}>
          {#if line}<span class="quote">{fText(line)}</span>{/if}
          {#if task && !line}<span class="quote">À propos de : {task.title}</span>{/if}
          <span class="body">{m.text}</span>
        </button>
        {#if last}
          <span class="meta tabular">{hour(Date.parse(m.created_at))}{#if m.id === lastMine?.id && m.read_at} · Vu{/if}</span>
        {/if}
        {#if task}
          <button class="link" onclick={() => ontask(task)}>Ouvrir « {task.title.replace(/^Appeler\s+/, '')} »</button>
        {/if}
        {#if picked === m.id}
          <button class="del" onclick={() => (store.deleteMessage(m.id), (picked = null))}>Supprimer ce message</button>
        {/if}
      </div>
    {/each}
  </div>

  <div class="composer">
    {#if context && (ctxLine || ctxTask)}
      <div class="ctx">
        <span class="bar" aria-hidden="true"></span>
        <span class="txt">{ctxLine ? `En réponse à : ${fText(ctxLine)}` : `À propos de : ${ctxTask?.title}`}</span>
        <button class="x" onclick={() => (context = null)} aria-label="Ne plus répondre à ce message">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
        </button>
      </div>
      {#if ctxLine?.type === 'refused' && ctxTask}
        <button class="act" onclick={() => ontask(ctxTask)}>Proposer un autre moment pour cet appel</button>
      {:else if ctxLine?.type === 'request' && ctxTask}
        <button class="act" onclick={() => ontask(ctxTask)}>Voir la demande</button>
      {/if}
    {/if}
    {#if !text}
      <div class="quick" role="group" aria-label="Réponses rapides">
        {#each replies as r}
          <button onclick={() => send(r)} disabled={sending}>{r}</button>
        {/each}
      </div>
    {/if}
    <div class="field" class:focused>
      <textarea
        rows="1"
        maxlength="1000"
        bind:this={field}
        bind:value={text}
        onkeydown={key}
        onfocus={() => (focused = true)}
        onblur={() => (focused = false)}
        placeholder="Message à {otherName}"
        aria-label="Message"
      ></textarea>
      <button class="send" class:ready={!!text.trim()} onclick={() => send()} disabled={sending || !text.trim()} aria-label="Envoyer">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
      </button>
    </div>
  </div>
</div>

<style>
  /* your own bubbles are in your colour */
  .chat {
    --mine: var(--blue);
  }
  .chat.raphael {
    --mine: #e0338a;
  }
  .chat {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    min-height: 0;
  }
  .chat.hastop {
    grid-template-rows: auto auto minmax(0, 1fr) auto;
  }
  .chat.fill {
    height: 100%;
  }
  /* on the phone the conversation takes the whole screen between the top and the keyboard */
  .chat.phone {
    position: fixed;
    z-index: 15;
    left: 0;
    right: 0;
    top: 0;
    bottom: calc(var(--kb, 0px) + var(--bar, 0px));
    padding-top: var(--safe-t);
    background: var(--paper);
    transition: bottom 0.25s cubic-bezier(0.32, 0.72, 0, 1);
  }

  .top {
    padding: 0.6rem 1rem 0.2rem;
    background: color-mix(in srgb, var(--paper) 78%, transparent);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.7rem 1rem 0.6rem;
    border-bottom: 1px solid var(--rule);
  }
  .phone .head {
    background: color-mix(in srgb, var(--paper) 78%, transparent);
    backdrop-filter: blur(20px) saturate(1.5);
    -webkit-backdrop-filter: blur(20px) saturate(1.5);
  }
  .fill .head {
    padding: 1rem 0 0.75rem;
  }
  .who {
    display: grid;
    line-height: 1.2;
  }
  .who b {
    font-family: var(--font-display);
    font-size: 1.15rem;
  }
  .who span {
    font-size: 0.78rem;
    color: var(--muted);
  }

  .list {
    overflow-y: auto;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    padding: 0.75rem 1rem;
    -webkit-overflow-scrolling: touch;
  }
  .fill .list {
    padding: 0.75rem 0;
  }
  .empty {
    margin: auto;
    display: grid;
    justify-items: center;
    gap: 0.4rem;
    max-width: 30ch;
    text-align: center;
    color: var(--ink-2);
    font-size: 0.92rem;
  }
  .empty b {
    color: var(--ink);
    font-size: 1.05rem;
  }
  .day {
    align-self: center;
    margin: 0.9rem 0 0.5rem;
  }
  .day span {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--muted);
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ink) 6%, transparent);
  }
  .msg {
    display: grid;
    justify-items: start;
    max-width: min(78%, 520px);
    margin-top: 2px;
  }
  .msg.first {
    margin-top: 0.55rem;
  }
  .msg.mine {
    align-self: flex-end;
    justify-items: end;
  }
  .bubble {
    display: grid;
    gap: 0.25rem;
    padding: 0.5rem 0.85rem;
    border-radius: 20px;
    background: var(--sheet);
    box-shadow: inset 0 0 0 1px var(--rule);
    text-align: left;
    line-height: 1.35;
    cursor: default;
  }
  .msg:not(.last) .bubble {
    border-bottom-left-radius: 8px;
  }
  .msg:not(.first) .bubble {
    border-top-left-radius: 8px;
  }
  .msg.last .bubble {
    border-bottom-left-radius: 5px;
  }
  .mine .bubble {
    background: linear-gradient(160deg, color-mix(in srgb, var(--mine) 80%, white), var(--mine));
    color: #fff;
    box-shadow: 0 1px 1px rgb(0 0 0 / 0.08), 0 6px 14px -8px color-mix(in srgb, var(--mine) 70%, transparent);
    cursor: pointer;
    border-radius: 20px;
  }
  .mine:not(.last) .bubble {
    border-bottom-right-radius: 8px;
  }
  .mine:not(.first) .bubble {
    border-top-right-radius: 8px;
  }
  .mine.last .bubble {
    border-bottom-right-radius: 5px;
  }
  .quote {
    font-size: 0.78rem;
    padding-left: 0.55rem;
    border-left: 2px solid currentColor;
    opacity: 0.78;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .body {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .meta {
    margin: 0.2rem 0.4rem 0;
    font-size: 0.68rem;
    color: var(--muted);
  }
  .link {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .link,
  .del {
    margin: 0.15rem 0.4rem 0;
    font-size: 0.78rem;
    color: var(--ink-2);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .del {
    color: var(--bad);
  }

  .composer {
    display: grid;
    gap: 0.5rem;
    padding: 0.55rem 1rem 0.65rem;
    border-top: 1px solid var(--rule);
    background: color-mix(in srgb, var(--paper) 80%, transparent);
    backdrop-filter: blur(20px) saturate(1.5);
    -webkit-backdrop-filter: blur(20px) saturate(1.5);
  }
  .fill .composer {
    padding: 0.6rem 0 0.25rem;
    background: transparent;
    backdrop-filter: none;
  }
  .ctx {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.8rem;
    color: var(--ink-2);
  }
  .ctx .bar {
    align-self: stretch;
    width: 3px;
    border-radius: 2px;
    background: var(--blue);
  }
  .ctx .txt {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .x {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    color: var(--ink-2);
    background: color-mix(in srgb, var(--ink) 8%, transparent);
  }
  .act {
    justify-self: start;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--blue);
  }
  .quick {
    display: flex;
    gap: 0.4rem;
    overflow-x: auto;
    scrollbar-width: none;
    margin: 0 -1rem;
    padding: 0 1rem 2px;
    mask-image: linear-gradient(90deg, transparent, #000 1rem, #000 calc(100% - 1.5rem), transparent);
  }
  .fill .quick {
    margin: 0;
    padding: 0 0 2px;
    mask-image: none;
  }
  .quick::-webkit-scrollbar {
    display: none;
  }
  .quick button {
    flex: none;
    padding: 0.38rem 0.85rem;
    border-radius: 999px;
    font-size: 0.85rem;
    background: var(--sheet);
    box-shadow: inset 0 0 0 1px var(--rule);
  }
  .field {
    display: flex;
    align-items: flex-end;
    gap: 0.4rem;
    padding: 4px 4px 4px 14px;
    border-radius: 22px;
    background: var(--sheet);
    box-shadow: inset 0 0 0 1px var(--rule);
    transition: box-shadow 0.2s;
  }
  .field.focused {
    box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--blue) 60%, transparent), 0 0 0 4px color-mix(in srgb, var(--blue) 14%, transparent);
  }
  textarea {
    flex: 1;
    min-height: 36px;
    max-height: 132px;
    padding: 7px 0;
    border: 0;
    outline: none;
    resize: none;
    background: transparent;
    font-size: 1rem; /* 16px: no zoom on iPhone */
    line-height: 1.35;
    field-sizing: content;
  }
  .send {
    flex: none;
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--ink) 12%, transparent);
    color: var(--paper);
    transition: background 0.2s, transform 0.2s cubic-bezier(0.34, 1.36, 0.64, 1);
    transform: scale(0.9);
  }
  .send.ready {
    background: linear-gradient(160deg, color-mix(in srgb, var(--mine) 80%, white), var(--mine));
    color: #fff;
    transform: scale(1);
  }
  .send svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
