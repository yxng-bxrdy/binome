import type { Report } from './types.ts';

/** Claude stopped sending news: computer off, or no credit left. The report is kept and resumed later. */
export const STALE_MS = 30 * 60_000;
export const isStale = (r: Report, now = Date.now()) =>
  r.status === 'en_cours' && (!r.heartbeat_at || now - Date.parse(r.heartbeat_at) > STALE_MS);

export const STATUS_TEXT: Record<Report['status'], string> = {
  recu: 'Reçu, en attente de Claude',
  en_cours: 'Claude s’en occupe',
  fait: 'Corrigé et mis en ligne',
  question: 'Claude a une question',
  impossible: 'Pas possible pour l’instant',
};
