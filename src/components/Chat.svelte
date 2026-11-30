<script lang="ts">
  // Messages between the two. A message can answer a line of the feed (a refusal, a request…)
  // or be about a call; it then shows what it answers. Text only, nothing is turned into HTML.
  import { tick } from 'svelte';
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  const openedAt = Date.now() - 2000; // only messages arriving now are animated
  import { store } from '../lib/store.svelte.ts';
  import { dayName, hour } from '../lib/format.ts';
  import { feedText, quickReplies } from '../lib/feed.ts';
  import type { Activity, Message, Task } from '../lib/types.ts';

  let {
    context = $bindable(),
    ontask,
    fill = false,
  }: { context: { replyTo?: string | null; taskId?: string | null } | null; ontask: (t: Task) => void; fill?: boolean } = $props();

  const me = $derived(store.me);
  const otherName = $derived(store.other ? store.name(store.other) : "l'autre");
  const msgs = $derived(store.data.messages);
  const lineOf = (id: string | null) => (id ? store.data.activity.find((a) => a.id === id) ?? null : null);
  const taskOf = (id: string | null) => (id ? store.data.tasks.find((t) => t.id === id) ?? null : null);
  const fText = (a: Activity) => feedText(a, store.me, store.me ? store.name(store.me) : '', otherName);

  const ctxLine = $derived(lineOf(context?.replyTo ?? null));
  const ctxTask = $derived(taskOf(context?.taskId ?? ctxLine?.task_id ?? null));
  const replies = $derived(quickReplies(ctxLine, !!ctxTask, ctxLine?.actor === me));

  let text = $state('');
  let sending = $state(false);
  let list = $state<HTMLElement>();
  let field = $state<HTMLTextAreaElement>();
  let pickedDelete = $state<string | null>(null);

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
  }
  function key(e: KeyboardEvent) {
    // on a computer, Entrée sends and Maj+Entrée goes to the line
    if (e.key === 'Enter' && !e.shiftKey && matchMedia('(min-width: 900px)').matches) {
      e.preventDefault();
      send();
    }
  }

  // read and scrolled down whenever new messages arrive while this screen is open
  $effect(() => {
    msgs.length;
    if (document.visibilityState === 'visible') store.markMessagesRead();
    tick().then(() => list?.scrollTo({ top: list.scrollHeight }));
  });
  $effect(() => {
    if (context) tick().then(() => field?.focus());
  });

  const lastMineRead = $derived([...msgs].reverse().find((m) => m.author === me));
  const newDay = (m: Message, i: number) => i === 0 || msgs[i - 1].created_at.slice(0, 10) !== m.created_at.slice(0, 10);
  const day = (iso: string) => {
    const d = dayName(Date.parse(iso), store.now);
    return d.charAt(0).toUpperCase() + d.slice(1);
  };
</script>

<div class="chat" class:fill>
  <div class="list" bind:this={list}>
    {#if msgs.length === 0}
      <p class="empty">Pas encore de message. Écris à {otherName} ici, ou touche « Répondre » sur une ligne de l'activité, par exemple un refus.</p>
    {/if}
    {#each msgs as m, i (m.id)}
      {@const line = lineOf(m.reply_to)}
      {@const task = taskOf(m.task_id)}
      {#if newDay(m, i)}<p class="day">{day(m.created_at)}</p>{/if}
      <div class="msg" class:mine={m.author === me} in:fly={{ x: m.author === me ? 16 : -16, y: 6, duration: Date.parse(m.created_at) > openedAt ? 260 : 0, easing: cubicOut }}>
        <button class="bubble" onclick={() => (m.author === me ? (pickedDelete = pickedDelete === m.id ? null : m.id) : null)}>
          {#if line}<span class="quote">{fText(line)}</span>{/if}
          {#if task && !line}<span class="quote">À propos de : {task.title}</span>{/if}
          <span class="body">{m.text}</span>
          <span class="meta tabular">{hour(Date.parse(m.created_at))}{#if m.id === lastMineRead?.id && m.read_at}, vu{/if}</span>
        </button>
        {#if task}
          <button class="link" onclick={() => ontask(task)}>Ouvrir « {task.title.replace(/^Appeler\s+/, '')} »</button>
        {/if}
        {#if pickedDelete === m.id}
          <button class="del" onclick={() => (store.deleteMessage(m.id), (pickedDelete = null))}>Supprimer ce message</button>
        {/if}
      </div>
    {/each}
  </div>

  <div class="composer">
    {#if context && (ctxLine || ctxTask)}
      <div class="ctx">
        <span>{ctxLine ? `En réponse à : ${fText(ctxLine)}` : `À propos de : ${ctxTask?.title}`}</span>
        <button class="x" onclick={() => (context = null)} aria-label="Ne plus répondre à ce message">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
        </button>
      </div>
      {#if ctxLine?.type === 'refused' && ctxTask}
        <button class="btn btn-line act" onclick={() => ontask(ctxTask)}>Proposer un autre moment pour cet appel</button>
      {:else if ctxLine?.type === 'request' && ctxTask}
        <button class="btn btn-line act" onclick={() => ontask(ctxTask)}>Voir la demande</button>
      {/if}
    {/if}
    <div class="quick" role="group" aria-label="Réponses rapides">
      {#each replies as r}
        <button onclick={() => send(r)} disabled={sending}>{r}</button>
      {/each}
    </div>
    <div class="row">
      <textarea
        class="input"
        rows="1"
        maxlength="1000"
        bind:this={field}
        bind:value={text}
        onkeydown={key}
        placeholder="Écrire à {otherName}"
        aria-label="Message"
      ></textarea>
      <button class="btn btn-ink send" onclick={() => send()} disabled={sending || !text.trim()}>Envoyer</button>
    </div>
  </div>
</div>

<style>
  .chat {
    display: grid;
    grid-template-rows: 1fr auto;
    height: calc(100dvh - 190px - var(--safe-b) - var(--safe-t));
    min-height: 320px;
  }
  .chat.fill {
    height: 100%;
    min-height: 0;
  }
  .list {
    overflow-y: auto;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.5rem 0;
  }
  .empty {
    margin: auto;
    color: var(--ink-2);
    max-width: 36ch;
    text-align: center;
  }
  .day {
    align-self: center;
    margin: 0.75rem 0 0.25rem;
    font-size: 0.78rem;
    color: var(--muted);
  }
  .msg {
    display: grid;
    justify-items: start;
    gap: 0.2rem;
    max-width: min(82%, 560px);
  }
  .msg.mine {
    align-self: flex-end;
    justify-items: end;
  }
  .bubble {
    display: grid;
    gap: 0.25rem;
    padding: 0.55rem 0.8rem;
    border-radius: 16px 16px 16px 4px;
    background: var(--sheet);
    box-shadow: inset 0 0 0 1px var(--rule);
    text-align: left;
    cursor: default;
  }
  .mine .bubble {
    border-radius: 16px 16px 4px 16px;
    background: var(--ink);
    color: var(--paper);
    box-shadow: none;
    cursor: pointer;
  }
  .quote {
    font-size: 0.8rem;
    padding-left: 0.55rem;
    border-left: 2px solid currentColor;
    opacity: 0.75;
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
    font-size: 0.7rem;
    opacity: 0.65;
    justify-self: end;
  }
  .link,
  .del {
    font-size: 0.8rem;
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
    padding: 0.6rem 0 0.25rem;
    border-top: 1px solid var(--rule);
    background: var(--paper);
  }
  .fill .composer {
    background: transparent;
  }
  .ctx {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.6rem;
    border-radius: var(--r-s);
    background: var(--paper-2);
    font-size: 0.82rem;
    color: var(--ink-2);
  }
  .ctx span {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .x {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    color: var(--muted);
  }
  .act {
    min-height: 40px;
    font-size: 0.9rem;
  }
  .quick {
    display: flex;
    gap: 0.4rem;
    overflow-x: auto;
    padding-bottom: 2px;
  }
  .quick button {
    flex: none;
    padding: 0.35rem 0.8rem;
    border-radius: 999px;
    font-size: 0.85rem;
    box-shadow: inset 0 0 0 1.5px var(--rule);
  }
  .row {
    display: flex;
    gap: 0.5rem;
    align-items: flex-end;
  }
  textarea {
    flex: 1;
    min-height: 44px;
    max-height: 140px;
    resize: none;
    field-sizing: content;
  }
  .send {
    min-height: 44px;
    padding: 0 1rem;
  }
</style>
