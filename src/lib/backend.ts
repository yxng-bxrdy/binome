// Where the data lives. In production: Supabase (shared, live, with sign-in).
// In local development without Supabase keys: the browser's storage, so the app can be tried
// in two tabs (one per person) with no account at all.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Activity, Member, Message, Report, SchoolBlock, Settings, Slug, Task, TimeException } from './types.ts';

export interface Snapshot {
  members: Member[];
  blocks: SchoolBlock[];
  exceptions: TimeException[];
  tasks: Task[];
  settings: Settings;
  activity: Activity[];
  reports: Report[];
  messages: Message[];
}

export type Table = 'tasks' | 'exceptions' | 'school_blocks' | 'activity' | 'reports' | 'messages';

export interface Backend {
  mode: 'supabase' | 'local';
  /** True when this device already has a session. */
  session(): Promise<boolean>;
  /** Checks the shared code; returns the two people, or null when the code is wrong. */
  checkCode(code: string): Promise<Member[] | null>;
  join(code: string, slug: Slug): Promise<void>;
  signOut(): Promise<void>;
  whoAmI(): Promise<Slug | null>;
  load(): Promise<Snapshot>;
  onChange(cb: () => void): () => void;
  upsert<T extends { id: string }>(table: Table, row: T): Promise<void>;
  remove(table: Table, id: string): Promise<void>;
  setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
  /** Tell the other person's devices (Web Push). */
  notify(activityId: string): Promise<void>;
  /** Ring the other person's devices for a new chat message. */
  notifyMessage(messageId: string): Promise<void>;
  /** Mark the other person's messages as read. */
  markRead(ids: string[]): Promise<void>;
  savePush(member: Slug, sub: PushSubscriptionJSON): Promise<void>;
  removePush(endpoint: string): Promise<void>;
  agendaUrl(member: Member): string | null;
}

const DEFAULT_SETTINGS: Settings = {
  parity_ref: { monday: '2026-11-30', parity: 'Q2' },
  vacations: [],
  weekly_goal: 10,
};

// ---------------------------------------------------------------- Supabase

function supabaseBackend(url: string, key: string): Backend {
  const sb: SupabaseClient = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });

  const all = async <T>(table: string): Promise<T[]> => {
    const { data, error } = await sb.from(table).select('*');
    if (error) throw error;
    return (data ?? []) as T[];
  };

  return {
    mode: 'supabase',
    async session() {
      const { data } = await sb.auth.getSession();
      return !!data.session;
    },
    async checkCode(code) {
      const { data: sess } = await sb.auth.getSession();
      if (!sess.session) {
        const { error } = await sb.auth.signInAnonymously();
        if (error) throw error;
      }
      const { data, error } = await sb.rpc('check_code', { p_code: code });
      if (error) throw error;
      const list = (data ?? []) as Member[];
      return list.length ? list : null;
    },
    async join(code, slug) {
      const { error } = await sb.rpc('join_binome', { p_code: code, p_slug: slug });
      if (error) throw error;
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async whoAmI() {
      const { data } = await sb.rpc('my_slug');
      return (data as Slug | null) ?? null;
    },
    async load() {
      const [members, blocks, exceptions, tasks, settingsRows, activity] = await Promise.all([
        all<Member>('members'),
        all<SchoolBlock>('school_blocks'),
        all<TimeException>('exceptions'),
        all<Task>('tasks'),
        all<{ key: string; value: unknown }>('settings'),
        sb.from('activity').select('*').order('created_at', { ascending: false }).limit(80).then((r) => (r.data ?? []) as Activity[]),
      ]);
      const reports = await sb.from('reports').select('*').order('created_at', { ascending: false }).limit(40).then((r) => (r.data ?? []) as Report[]);
      const messages = await sb.from('messages').select('*').order('created_at', { ascending: false }).limit(300).then((r) => ((r.data ?? []) as Message[]).reverse());
      const settings = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
      for (const r of settingsRows) settings[r.key] = r.value;
      return {
        members: members.map((m) => ({ slug: m.slug, name: m.name, ics_token: m.ics_token })),
        blocks,
        exceptions,
        tasks,
        settings: settings as unknown as Settings,
        activity,
        reports,
        messages,
      };
    },
    onChange(cb) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const later = () => {
        clearTimeout(timer);
        timer = setTimeout(cb, 120);
      };
      const ch = sb.channel('binome');
      for (const t of ['tasks', 'exceptions', 'school_blocks', 'activity', 'settings', 'reports', 'messages'])
        ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, later);
      ch.subscribe();
      // Coming back to the app after a while: refresh.
      const vis = () => document.visibilityState === 'visible' && later();
      document.addEventListener('visibilitychange', vis);
      return () => {
        sb.removeChannel(ch);
        document.removeEventListener('visibilitychange', vis);
      };
    },
    async upsert(table, row) {
      // messages can be created but never changed (security rule), so they are inserted
      const q = table === 'messages' ? sb.from(table).insert(row as never) : sb.from(table).upsert(row as never);
      const { error } = await q;
      if (error) throw error;
    },
    async remove(table, id) {
      const { error } = await sb.from(table).delete().eq('id', id);
      if (error) throw error;
    },
    async setSetting(key, value) {
      const { error } = await sb.from('settings').upsert({ key, value } as never);
      if (error) throw error;
    },
    async notify(activityId) {
      // Best effort: the activity is already saved, a failed push must not block anything.
      await sb.functions.invoke('push', { body: { activity_id: activityId } }).catch(() => {});
    },
    async notifyMessage(messageId) {
      await sb.functions.invoke('push', { body: { message_id: messageId } }).catch(() => {});
    },
    async markRead(ids) {
      if (!ids.length) return;
      await sb.from('messages').update({ read_at: new Date().toISOString() } as never).in('id', ids);
    },
    async savePush(member, sub) {
      const { error } = await sb.from('push_subs').upsert({ endpoint: sub.endpoint, member, sub } as never);
      if (error) throw error;
    },
    async removePush(endpoint) {
      await sb.from('push_subs').delete().eq('endpoint', endpoint);
    },
    agendaUrl(member) {
      if (!member.ics_token) return null;
      return `${url.replace(/^https?/, 'webcal')}/functions/v1/agenda?t=${member.ics_token}`;
    },
  };
}

// ---------------------------------------------------------------- Local (development)

function localBackend(): Backend {
  const KEY = 'binome-local-v1';
  const channel = new BroadcastChannel('binome-local');
  const listeners = new Set<() => void>();
  channel.onmessage = () => listeners.forEach((l) => l());

  const read = (): Snapshot | null => {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Snapshot) : null;
  };
  const write = (s: Snapshot) => {
    localStorage.setItem(KEY, JSON.stringify(s));
    channel.postMessage('changed');
    listeners.forEach((l) => l());
  };
  const ensure = async (): Promise<Snapshot> => {
    const s = read();
    if (s) return s;
    // Dev server serves the private timetables at /__seed (never part of a build).
    let seed: Partial<Snapshot> = {};
    try {
      const r = await fetch('/__seed');
      if (r.ok) seed = await r.json();
    } catch {
      /* no seed: start empty */
    }
    const fresh: Snapshot = {
      members: seed.members ?? [
        { slug: 'raphael', name: 'Raphaël' },
        { slug: 'noan', name: 'Noan' },
      ],
      blocks: seed.blocks ?? [],
      exceptions: seed.exceptions ?? [],
      tasks: seed.tasks ?? [],
      settings: { ...DEFAULT_SETTINGS, ...(seed.settings ?? {}) },
      activity: [],
      reports: [],
      messages: [],
    };
    write(fresh);
    return fresh;
  };
  const tableKey = (t: Table) => (t === 'school_blocks' ? 'blocks' : t) as 'tasks' | 'exceptions' | 'blocks' | 'activity' | 'reports' | 'messages';

  return {
    mode: 'local',
    async session() {
      return !!sessionStorage.getItem('binome-me');
    },
    async checkCode() {
      return (await ensure()).members;
    },
    async join(_code, slug) {
      sessionStorage.setItem('binome-me', slug);
    },
    async signOut() {
      sessionStorage.removeItem('binome-me');
    },
    async whoAmI() {
      return (sessionStorage.getItem('binome-me') as Slug | null) ?? null;
    },
    async load() {
      const s = await ensure();
      return { ...s, reports: s.reports ?? [], messages: s.messages ?? [], activity: [...s.activity].sort((a, b) => b.created_at.localeCompare(a.created_at)) };
    },
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    async upsert(table, row) {
      const s = await ensure();
      s.reports ??= [];
      s.messages ??= [];
      const list = s[tableKey(table)] as unknown as { id: string }[];
      const i = list.findIndex((r) => r.id === row.id);
      if (i >= 0) list[i] = { ...list[i], ...row };
      else list.push(row);
      write(s);
    },
    async remove(table, id) {
      const s = await ensure();
      const k = tableKey(table);
      (s as unknown as Record<string, { id: string }[]>)[k] = (s[k] as unknown as { id: string }[]).filter((r) => r.id !== id);
      write(s);
    },
    async setSetting(key, value) {
      const s = await ensure();
      s.settings = { ...s.settings, [key]: value };
      write(s);
    },
    async notify() {},
    async notifyMessage() {},
    async markRead(ids) {
      const s = await ensure();
      for (const m of s.messages ?? []) if (ids.includes(m.id)) m.read_at = new Date().toISOString();
      write(s);
    },
    async savePush() {},
    async removePush() {},
    agendaUrl() {
      return null;
    },
  };
}

export function makeBackend(): Backend {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && key ? supabaseBackend(url, key) : localBackend();
}

export const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? '';
