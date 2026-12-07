// App state and every action people can take. Each action writes to the backend, logs an
// activity line, and pushes a notification to whoever needs to know.

import { makeBackend, VAPID_PUBLIC_KEY, type Snapshot } from './backend.ts';
import { LEVEL_WORDS, mergeBlocks, rateSlot, recommend, type Rating } from './engine.ts';
import { nameOf, uid, when } from './format.ts';
import type { Activity, CallGuide, Member, Message, Report, SchoolBlock, Settings, Slug, Task, TimeException, World } from './types.ts';

export const backend = makeBackend();

type Phase = 'loading' | 'join' | 'ready' | 'error';

class Store {
  phase = $state<Phase>('loading');
  error = $state<string | null>(null);
  me = $state<Slug | null>(null);
  data = $state<Snapshot>({
    members: [],
    blocks: [],
    exceptions: [],
    tasks: [],
    settings: { parity_ref: { monday: '2026-11-30', parity: 'Q2' }, vacations: [], weekly_goal: 10 },
    activity: [],
    reports: [],
    messages: [],
  });
  toast = $state<{ text: string; id: number; kind: 'ok' | 'error' } | null>(null);
  now = $state(Date.now());

  world: World = $derived({
    members: this.data.members,
    blocks: this.data.blocks,
    exceptions: this.data.exceptions,
    tasks: this.data.tasks,
    settings: this.data.settings,
  });

  other: Slug | null = $derived(this.me === 'raphael' ? 'noan' : this.me === 'noan' ? 'raphael' : null);
  meMember: Member | undefined = $derived(this.data.members.find((m) => m.slug === this.me));

  private stop?: () => void;

  async start() {
    setInterval(() => (this.now = Date.now()), 30_000);
    try {
      this.me = (await backend.session()) ? await backend.whoAmI() : null;
      if (!this.me) return void (this.phase = 'join');
      await this.refresh();
      this.stop?.();
      this.stop = backend.onChange(() => this.refresh());
      this.phase = 'ready';
    } catch (e) {
      this.fail(e);
    }
  }

  async refresh() {
    try {
      this.data = await backend.load();
      this.now = Date.now();
    } catch (e) {
      this.fail(e);
    }
  }

  fail(e: unknown) {
    console.error(e);
    this.error = e instanceof Error ? e.message : String(e);
    if (this.phase === 'loading') this.phase = 'error';
    else this.say("Ça n'a pas été enregistré. Vérifie ta connexion et réessaie.", 'error');
  }

  say(text: string, kind: 'ok' | 'error' = 'ok') {
    const id = Date.now();
    this.toast = { text, id, kind };
    setTimeout(() => {
      if (this.toast?.id === id) this.toast = null;
    }, 3800);
  }

  name(slug: Slug | string) {
    return nameOf(this.data.members, slug);
  }

  // ------------------------------------------------------------ activity + push

  private async log(type: Activity['type'], message: string, taskId: string | null, target: Activity['target']) {
    const a: Activity = { id: uid(), type, actor: this.me ?? 'claude', task_id: taskId, message, target, created_at: new Date().toISOString() };
    await backend.upsert('activity', a);
    await backend.notify(a.id);
  }

  // ------------------------------------------------------------ tasks

  async addTask(input: Partial<Task> & { title: string }): Promise<Task | null> {
    const t: Task = {
      id: uid(),
      kind: 'appel',
      duration_min: 15,
      deadline: null,
      not_before: null,
      priority: 2,
      assignee: 'any',
      phone: null,
      link: null,
      notes: null,
      status: 'pending',
      slot_start: null,
      slot_member: null,
      level: null,
      attempts: 0,
      created_by: this.me,
      booked_by: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      ...input,
    };
    try {
      await backend.upsert('tasks', t);
      const best = recommend({ ...this.world, tasks: [...this.world.tasks, t] }, t, Date.now(), 1)[0];
      const msg = best
        ? `${this.name(this.me!)} a ajouté « ${t.title} ». Meilleur moment : ${when(best.start)}${best.member === 'both' ? '' : best.member === this.other ? ' pour toi' : ` pour ${this.name(best.member)}`} (${LEVEL_WORDS[best.level].toLowerCase()}).`
        : `${this.name(this.me!)} a ajouté « ${t.title} ». Aucun bon moment libre d'ici la date limite.`;
      if (this.other) await this.log('reco', msg, t.id, this.other);
      this.say('Ajouté. Voici les meilleurs moments.');
      return t;
    } catch (e) {
      this.fail(e);
      return null;
    }
  }

  async updateTask(t: Task, patch: Partial<Task>) {
    try {
      await backend.upsert('tasks', { ...$state.snapshot(t), ...patch, updated_at: new Date().toISOString() });
    } catch (e) {
      this.fail(e);
    }
  }

  async book(t: Task, r: Rating) {
    const member = r.member;
    try {
      await backend.upsert('tasks', {
        ...$state.snapshot(t),
        status: 'booked',
        slot_start: new Date(r.start).toISOString(),
        slot_member: member,
        level: r.level,
        booked_by: this.me,
        updated_at: new Date().toISOString(),
      });
      // the message is read by the other person: "pour toi" when it's for them
      const forWhom = member === this.me ? '' : member === 'both' ? ' pour vous deux' : member === this.other ? ' pour toi' : ` pour ${this.name(member)}`;
      if (this.other)
        await this.log('booked', `${this.name(this.me!)} a réservé « ${t.title} »${forWhom} ${when(r.start)} (${LEVEL_WORDS[r.level].toLowerCase()}).`, t.id, this.other);
      this.say(`Réservé ${when(r.start)}.`);
    } catch (e) {
      this.fail(e);
    }
  }

  /** A slot for the other person (or for both) is a request they accept or refuse. */
  needsAnswer(member: Slug | 'both' | 'any'): boolean {
    return member !== this.me;
  }

  /** Book for yourself, or send a request when the slot is for the other person or both. */
  async place(t: Task, r: Rating) {
    if (this.needsAnswer(r.member)) return this.request(t, r);
    return this.book(t, r);
  }

  async request(t: Task, r: Rating) {
    try {
      await backend.upsert('tasks', {
        ...$state.snapshot(t),
        status: 'requested',
        slot_start: new Date(r.start).toISOString(),
        slot_member: r.member,
        level: r.level,
        booked_by: this.me,
        updated_at: new Date().toISOString(),
      });
      const forWhom = r.member === 'both' ? 'pour vous deux ' : '';
      if (this.other)
        await this.log('request', `${this.name(this.me!)} te propose « ${t.title} » ${forWhom}${when(r.start)} (${LEVEL_WORDS[r.level].toLowerCase()}). Accepte ou refuse dans l'appli.`, t.id, this.other);
      this.say(`Demande envoyée à ${this.other ? this.name(this.other) : "l'autre"}.`);
    } catch (e) {
      this.fail(e);
    }
  }

  /** Requests waiting for my answer. */
  get inbox(): Task[] {
    return this.data.tasks
      .filter((t) => t.status === 'requested' && t.booked_by !== this.me && (t.slot_member === this.me || t.slot_member === 'both'))
      .sort((a, b) => (a.slot_start ?? '').localeCompare(b.slot_start ?? ''));
  }

  /** Accept a request, at the proposed time or at another time picked in the free time around it. */
  async accept(t: Task, other?: Rating) {
    const start = other ? other.start : Date.parse(t.slot_start!);
    try {
      await backend.upsert('tasks', {
        ...$state.snapshot(t),
        status: 'booked',
        ...(other ? { slot_start: new Date(other.start).toISOString(), level: other.level } : {}),
        updated_at: new Date().toISOString(),
      });
      if (t.booked_by && t.booked_by !== this.me)
        await this.log(
          'accepted',
          other
            ? `${this.name(this.me!)} a accepté « ${t.title} », mais ${when(start)} au lieu de ${when(Date.parse(t.slot_start!))}.`
            : `${this.name(this.me!)} a accepté « ${t.title} » ${when(start)}.`,
          t.id,
          t.booked_by,
        );
      this.say(`C'est noté : ${when(start)}.`);
    } catch (e) {
      this.fail(e);
    }
  }

  async refuse(t: Task, reason: string) {
    const was = t.slot_start ? when(Date.parse(t.slot_start)) : '';
    try {
      await backend.upsert('tasks', { ...$state.snapshot(t), status: 'pending', slot_start: null, slot_member: null, level: null, booked_by: null, updated_at: new Date().toISOString() });
      const why = reason.trim() ? ` : « ${reason.trim()} ».` : '.';
      if (t.booked_by && t.booked_by !== this.me)
        await this.log('refused', `${this.name(this.me!)} a refusé « ${t.title} » ${was}${why} C'est de nouveau à placer.`, t.id, t.booked_by);
      this.say('Refus envoyé. La tâche revient dans « À placer ».');
    } catch (e) {
      this.fail(e);
    }
  }

  async cancelRequest(t: Task) {
    try {
      await backend.upsert('tasks', { ...$state.snapshot(t), status: 'pending', slot_start: null, slot_member: null, level: null, booked_by: null, updated_at: new Date().toISOString() });
      if (this.other) await this.log('cancelled', `${this.name(this.me!)} a retiré sa demande pour « ${t.title} ».`, t.id, this.other);
      this.say('Demande retirée.');
    } catch (e) {
      this.fail(e);
    }
  }

  async unbook(t: Task) {
    const was = t.slot_start ? when(Date.parse(t.slot_start)) : '';
    try {
      await backend.upsert('tasks', { ...$state.snapshot(t), status: 'pending', slot_start: null, slot_member: null, level: null, booked_by: null, updated_at: new Date().toISOString() });
      if (this.other) await this.log('cancelled', `${this.name(this.me!)} a annulé le créneau de « ${t.title} » (${was}). C'est de nouveau à placer.`, t.id, this.other);
      this.say('Créneau annulé. La tâche revient dans « À placer ».');
    } catch (e) {
      this.fail(e);
    }
  }

  /**
   * After a call. The guide's rule: if nobody answers, try once more on another day;
   * after two tries, the organisation is marked unreachable.
   */
  async outcome(t: Task, result: 'done' | 'noanswer' | 'later' | 'refused', laterIso?: string, answers?: Record<string, string | boolean>) {
    // a call made without booking first still counts for whoever made it, now
    const base = {
      ...$state.snapshot(t),
      updated_at: new Date().toISOString(),
      answers: answers ?? t.answers ?? null,
      slot_start: t.slot_start ?? new Date().toISOString(),
      slot_member: t.slot_member ?? this.me,
    };
    const clear = { slot_start: null, slot_member: null, level: null, booked_by: null };
    const who = this.name(this.me!);
    try {
      if (result === 'done') {
        await backend.upsert('tasks', { ...base, status: 'done', outcome: t.kind === 'appel' ? 'joint' : 'fait' });
        if (this.other) await this.log('done', `${who} a fait « ${t.title} »${summary(answers, this.data.settings.call_guide)}.`, t.id, this.other);
        this.say('Noté comme fait.');
      } else if (result === 'refused') {
        await backend.upsert('tasks', { ...base, status: 'done', outcome: 'refus' });
        if (this.other) await this.log('done', `${who} a appelé « ${t.title} » : pas intéressé, on raye la ligne.`, t.id, this.other);
        this.say('Noté. On raye la ligne.');
      } else if (result === 'noanswer') {
        const tries = t.attempts + 1;
        if (tries >= 2) {
          await backend.upsert('tasks', { ...base, attempts: tries, status: 'done', outcome: 'injoignable' });
          if (this.other) await this.log('retry', `« ${t.title} » : 2 essais sans réponse, on le passe en injoignable.`, t.id, this.other);
          this.say('Deuxième essai sans réponse : injoignable.');
        } else {
          // another day, as the guide says
          const tomorrow = new Date();
          tomorrow.setHours(24, 0, 0, 0);
          await backend.upsert('tasks', { ...base, ...clear, status: 'pending', attempts: tries, not_before: tomorrow.toISOString() });
          if (this.other) await this.log('retry', `« ${t.title} » : pas de réponse. On rappelle une fois, un autre jour.`, t.id, this.other);
          this.say('Pas de réponse. Un deuxième essai est à placer, un autre jour.');
        }
      } else {
        await backend.upsert('tasks', { ...base, ...clear, status: 'pending', attempts: t.attempts, not_before: laterIso ?? null });
        const whenTxt = laterIso ? ' à partir de ' + when(Date.parse(laterIso)) : '';
        if (this.other) await this.log('retry', `« ${t.title} » : à rappeler${whenTxt}.`, t.id, this.other);
        this.say('Noté. La tâche revient dans « À placer ».');
      }
    } catch (e) {
      this.fail(e);
    }
  }

  async deleteTask(t: Task) {
    try {
      await backend.upsert('tasks', { ...$state.snapshot(t), status: 'dropped', updated_at: new Date().toISOString() });
      this.say('Supprimé.');
    } catch (e) {
      this.fail(e);
    }
  }

  rate(t: Task, start: number, member?: Slug | 'both') {
    return rateSlot(this.world, t, start, Date.now(), member);
  }

  recos(t: Task, count = 3, only?: Slug) {
    return recommend(this.world, t, Date.now(), count, 14, only);
  }

  // ------------------------------------------------------------ timetable

  async addException(e: Omit<TimeException, 'id'>) {
    try {
      await backend.upsert('exceptions', { ...e, id: uid() });
      const day = e.date ? when(new Date(e.date + 'T00:00').getTime() + e.start_min * 60_000) : '';
      const msg =
        e.kind === 'busy'
          ? `${this.name(e.member)} est occupé${e.weekday ? ' chaque semaine' : ''} ${day}${e.label ? ` (${e.label})` : ''}.`
          : `Un cours de ${this.name(e.member)} est annulé ${day} : du temps libre en plus.`;
      if (this.other) await this.log('busy', msg, null, this.other);
      this.say(e.kind === 'busy' ? 'C’est bloqué.' : 'Le créneau est libéré.');
      this.warnClashes(e.member);
    } catch (err) {
      this.fail(err);
    }
  }

  async removeException(id: string) {
    try {
      await backend.remove('exceptions', id);
    } catch (e) {
      this.fail(e);
    }
  }

  async saveBlock(b: SchoolBlock) {
    try {
      await backend.upsert('school_blocks', $state.snapshot(b));
    } catch (e) {
      this.fail(e);
    }
  }

  // ------------------------------------------------------------ messages

  /** Messages from the other person not read yet. */
  get unreadMessages(): number {
    return this.data.messages.filter((m) => m.author !== this.me && !m.read_at).length;
  }

  async sendMessage(text: string, about: { replyTo?: string | null; taskId?: string | null } = {}) {
    const clean = text.trim().slice(0, 1000);
    if (!clean || !this.me) return false;
    const m: Message = {
      id: uid(), author: this.me, text: clean, reply_to: about.replyTo ?? null, task_id: about.taskId ?? null,
      read_at: null, created_at: new Date().toISOString(),
    };
    // shown at once; taken back if the server refuses it
    this.data.messages = [...this.data.messages, m];
    try {
      await backend.upsert('messages', m);
      backend.notifyMessage(m.id);
      return true;
    } catch (e) {
      this.data.messages = this.data.messages.filter((x) => x.id !== m.id);
      this.fail(e);
      return false;
    }
  }

  async markMessagesRead() {
    const ids = this.data.messages.filter((m) => m.author !== this.me && !m.read_at).map((m) => m.id);
    if (ids.length) await backend.markRead(ids).catch(() => {});
  }

  async deleteMessage(id: string) {
    try {
      await backend.remove('messages', id);
    } catch (e) {
      this.fail(e);
    }
  }

  /** "Signaler un problème": Claude picks it up, fixes it and publishes a new version. */
  async report(kind: Report['kind'], text: string) {
    const r: Report = {
      id: uid(), member: this.me!, kind, text, status: 'recu', progress: 0, step: 'Reçu, en attente de Claude',
      reply: null, heartbeat_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    };
    try {
      await backend.upsert('reports', r);
      if (this.other) await this.log('added', `${this.name(this.me!)} a signalé : « ${text.slice(0, 80)}${text.length > 80 ? '…' : ''} »`, null, this.other);
      this.say('Envoyé. Claude va s\u2019en occuper.');
      return true;
    } catch (e) {
      this.fail(e);
      return false;
    }
  }

  /** Replace classes in one go (timetable editor). */
  async replaceBlocks(upsert: SchoolBlock[], remove: string[]) {
    try {
      for (const id of remove) await backend.remove('school_blocks', id);
      for (const b of upsert) await backend.upsert('school_blocks', b);
      this.say('Emploi du temps enregistré.');
    } catch (e) {
      this.fail(e);
    }
  }

  /** Join a person's classes that follow each other without a break. */
  async tidyBlocks(member: Slug) {
    try {
      const { keep, remove } = mergeBlocks(this.data.blocks.filter((b) => b.member === member));
      const changed = keep.filter((k) => this.data.blocks.find((b) => b.id === k.id)?.end_min !== k.end_min);
      for (const b of changed) await backend.upsert('school_blocks', b);
      for (const id of remove) await backend.remove('school_blocks', id);
    } catch (e) {
      this.fail(e);
    }
  }

  async removeBlock(id: string) {
    try {
      await backend.remove('school_blocks', id);
    } catch (e) {
      this.fail(e);
    }
  }

  async setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
    try {
      await backend.setSetting(key, $state.snapshot(value) as Settings[K]);
    } catch (e) {
      this.fail(e);
    }
  }

  /** A booked event that now overlaps someone's new busy time. */
  private warnClashes(member: Slug) {
    setTimeout(() => {
      const bad = this.data.tasks.filter((t) => {
        if (t.status !== 'booked' || !t.slot_start) return false;
        const who = t.slot_member ?? t.assignee;
        if (who !== member && who !== 'both') return false;
        return rateSlot(this.world, t, Date.parse(t.slot_start), Date.now(), who === 'both' ? 'both' : member).conflict;
      });
      if (bad.length) this.say(`Attention : « ${bad[0].title} » tombe maintenant sur ce moment occupé.`);
    }, 600);
  }

  // ------------------------------------------------------------ notifications on this device

  async enablePush(): Promise<'ok' | 'denied' | 'unsupported' | 'install'> {
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
    if (ios && !standalone) return 'install';
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !VAPID_PUBLIC_KEY) return 'unsupported';
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return 'denied';
    const reg = await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((VAPID_PUBLIC_KEY.length + 3) % 4)), (c) => c.charCodeAt(0));
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    await backend.savePush(this.me!, sub.toJSON());
    localStorage.setItem('binome-push', 'on');
    return 'ok';
  }

  async disablePush() {
    const reg = await navigator.serviceWorker?.ready;
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await backend.removePush(sub.endpoint);
      await sub.unsubscribe();
    }
    localStorage.removeItem('binome-push');
  }
}

/** A short line for the feed: did they want the sample, would they pay? */
function summary(a?: Record<string, string | boolean>, guide?: CallGuide): string {
  const test = guide?.test;
  if (!a || !test) return '';
  const bits: string[] = [];
  if (a[test.sample.field] === true) bits.push(test.sample.feed ?? "veut l'exemple");
  const pay = a[test.pay.field];
  if (typeof pay === 'string' && pay) bits.push(`${test.pay.feed ?? 'paierait'} : ${pay.toLowerCase()}`);
  return bits.length ? ` (${bits.join(', ')})` : '';
}

export const store = new Store();
