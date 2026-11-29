import { fmtMin, minutesOf, ymd } from './engine.ts';
import type { Assignee, Member, Slug } from './types.ts';

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DAYS_SHORT = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export const hour = (ms: number) => fmtMin(minutesOf(ms));

/** "aujourd'hui", "demain", "jeudi 3", "lundi 14 décembre" */
export function dayName(ms: number, now = Date.now()): string {
  const d = new Date(ms);
  const today = ymd(now);
  const tomorrow = ymd(now + 86_400_000);
  const key = ymd(ms);
  if (key === today) return "aujourd'hui";
  if (key === tomorrow) return 'demain';
  const sameMonth = d.getMonth() === new Date(now).getMonth();
  const inWeek = Math.abs(ms - now) < 6 * 86_400_000;
  if (inWeek) return `${DAYS[d.getDay()]} ${d.getDate()}`;
  return `${DAYS[d.getDay()]} ${d.getDate()}${sameMonth ? '' : ' ' + MONTHS[d.getMonth()]}`;
}

export const when = (ms: number, now = Date.now()) => `${dayName(ms, now)} à ${hour(ms)}`;
export const shortDay = (ms: number) => `${DAYS_SHORT[new Date(ms).getDay()]} ${new Date(ms).getDate()}`;
export const dayLetter = (ms: number) => DAYS[new Date(ms).getDay()].slice(0, 3);
export const monthName = (ms: number) => MONTHS[new Date(ms).getMonth()];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const monthShort = (ms: number) => MONTHS_SHORT[new Date(ms).getMonth()];
export const longDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  const x = new Date(y, m - 1, d);
  return `${DAYS[x.getDay()]} ${d} ${MONTHS[m - 1]}`;
};

export function nameOf(members: Member[], slug: Slug | string): string {
  return members.find((m) => m.slug === slug)?.name ?? (slug === 'claude' ? 'Claude' : slug);
}

export function whoLabel(members: Member[], a: Assignee | null | undefined, me: Slug | null): string {
  if (!a) return '';
  if (a === 'both') return 'tous les deux';
  if (a === 'any') return "l'un ou l'autre";
  return a === me ? 'toi' : nameOf(members, a);
}

export function duration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m}` : `${h} h`;
}

export function ago(iso: string, now = Date.now()): string {
  const s = Math.round((now - Date.parse(iso)) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86_400) return `il y a ${Math.round(s / 3600)} h`;
  return dayName(Date.parse(iso), now);
}

export const toTimeInput = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const fromTimeInput = (v: string) => {
  const [h, m] = v.split(':').map(Number);
  return h * 60 + (m || 0);
};

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
