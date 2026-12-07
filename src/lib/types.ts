// Shared data shapes. Plain, erasable TypeScript so Node can run it directly (tools/).

export type Slug = 'raphael' | 'noan';
export type Assignee = Slug | 'any' | 'both';
export type Parity = 'all' | 'Q1' | 'Q2';
export type TaskKind = 'appel' | 'reunion' | 'autre';
export type TaskStatus = 'pending' | 'requested' | 'booked' | 'done' | 'dropped';
export type Level = 1 | 2 | 3 | 4 | 5; // 1 = très mauvais … 5 = très bon

export interface Member {
  slug: Slug;
  name: string;
  claimed?: boolean;
  ics_token?: string | null;
}

/** A recurring school class. Minutes from midnight. weekday: 1 = Monday … 7 = Sunday. */
export interface SchoolBlock {
  id: string;
  member: Slug;
  weekday: number;
  start_min: number;
  end_min: number;
  parity: Parity;
  label: string;
}

/**
 * Exceptions to the timetable.
 * kind 'busy' + date   → busy once ("Je suis occupé")
 * kind 'busy' + weekday → busy every week from from_date
 * kind 'free' + date   → a cancelled class: that time is free that day
 */
export interface TimeException {
  id: string;
  member: Slug;
  kind: 'busy' | 'free';
  date: string | null; // YYYY-MM-DD
  weekday: number | null;
  from_date: string | null;
  start_min: number;
  end_min: number;
  label: string;
}

export interface Task {
  id: string;
  title: string;
  kind: TaskKind;
  duration_min: number;
  deadline: string | null; // YYYY-MM-DD, inclusive
  not_before: string | null; // ISO
  priority: 1 | 2 | 3; // 3 = urgent
  assignee: Assignee;
  phone: string | null;
  link: string | null;
  notes: string | null;
  status: TaskStatus;
  slot_start: string | null; // ISO
  slot_member: Assignee | null; // who does it, once booked
  level: Level | null;
  attempts: number;
  created_by: string | null;
  booked_by: Slug | null; // who booked it, or who sent the request
  outcome?: 'joint' | 'refus' | 'injoignable' | 'fait' | null;
  answers?: Record<string, string | boolean> | null;
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: string;
  type: 'booked' | 'cancelled' | 'reco' | 'done' | 'added' | 'busy' | 'retry' | 'request' | 'accepted' | 'refused' | 'update';
  actor: string; // slug or 'claude'
  task_id: string | null;
  message: string;
  target: Slug | 'both';
  created_at: string;
}

export interface Message {
  id: string;
  author: Slug;
  text: string;
  reply_to: string | null; // an event of the feed it answers
  task_id: string | null; // the call or event it is about
  read_at: string | null;
  created_at: string;
}

export interface Report {
  id: string;
  member: Slug;
  kind: 'bug' | 'idee' | 'autre';
  text: string;
  status: 'recu' | 'en_cours' | 'fait' | 'question' | 'impossible';
  progress: number;
  step: string | null;
  reply: string | null;
  heartbeat_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Vacation {
  from: string; // YYYY-MM-DD inclusive
  to: string; // YYYY-MM-DD inclusive
  label: string;
}

export interface GuideField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'choice' | 'check' | 'email';
  options?: string[];
}

export interface GuideStep {
  title: string;
  say: string; // what to say, read aloud
  tip?: string; // for the caller only
  fields: GuideField[];
}

/** Words shown for one line of the test; the defaults are those of the first test (the sample, "paieraient"). */
export interface TestWords {
  label?: string; // the meter, e.g. "Veulent leur fiche"
  phrase?: string; // inside a sentence, e.g. "veulent leur fiche"
  feed?: string; // in the feed, e.g. "veut sa fiche"
  list?: string; // heading of the e-mails to write to (sample only)
}

/** The call guide and the test that says yes or no, stored in the database (not in the public code). */
export interface CallGuide {
  steps: GuideStep[];
  test?: {
    label: string;
    since?: string; // YYYY-MM-DD: only calls finished from this day count (a new test starts at zero)
    reached: number; // people reached needed
    sample: { field: string; goal: number } & TestWords;
    pay: { field: string; values: string[]; goal: number } & TestWords;
    chores?: { field: string; goal: number; label?: string };
  };
}

export interface Settings {
  /** A Monday and the parity of that week. */
  parity_ref: { monday: string; parity: 'Q1' | 'Q2' };
  vacations: Vacation[];
  weekly_goal: number;
  call_guide?: CallGuide;
  /** Breaks every school day (récrés), per person. */
  daily_pauses?: Partial<Record<Slug, { start: number; end: number }[]>>;
}

export interface World {
  members: Member[];
  blocks: SchoolBlock[];
  exceptions: TimeException[];
  tasks: Task[];
  settings: Settings;
}
