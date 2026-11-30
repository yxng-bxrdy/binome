// Feed lines are written for the person who receives them ("Raphaël te propose…").
// When you are the one who did it, say it from your side ("Tu as proposé à Noan…").
import type { Activity } from './types.ts';

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function feedText(a: Activity, meSlug: string | null, meName: string, otherName: string): string {
  if (!meSlug || a.actor !== meSlug) return a.message;
  const me = esc(meName);
  return a.message
    .replace(new RegExp(`^${me} te propose (« .*? »)`), `Tu as proposé $1 à ${otherName}`)
    .replace(" Accepte ou refuse dans l'appli.", ' En attente de sa réponse.')
    .replace(new RegExp(`^${me} a `), 'Tu as ')
    .replace(new RegExp(`^${me} est `), 'Tu es ')
    .replace(new RegExp(`^Un cours de ${me} est`), 'Un de tes cours est')
    .replace(/ pour toi\b/g, ` pour ${otherName}`)
    .replace(' sa demande', ' ta demande');
}

/** Ready-made answers, depending on what is being answered (seen from the person answering). */
export function quickReplies(a: Activity | null, aboutTask: boolean, mine: boolean): string[] {
  if (a && !mine) {
    switch (a.type) {
      case 'refused':
        return ['Pas de souci.', 'Tu es libre quand ?', 'Je te propose un autre moment.'];
      case 'request':
        return ['Je regarde et je te dis.', 'Plutôt un peu plus tard ?', 'Ça me va.'];
      case 'accepted':
        return ['Merci !', 'Parfait.'];
      case 'cancelled':
        return ['Pas grave.', 'On le replace quand ?'];
      case 'done':
        return ['Bien joué !', "Qu'est-ce qu'ils ont dit ?"];
      case 'retry':
        return ['Je peux rappeler si tu veux.', 'OK.'];
      case 'busy':
        return ['OK, noté.', 'Merci de prévenir.'];
      case 'reco':
      case 'added':
        return ['Je m’en occupe.', 'Tu peux le faire ?'];
    }
  }
  if (aboutTask) return ['Tu peux t’en occuper ?', 'Je m’en occupe.', 'On en parle ?'];
  return ['OK', 'Merci !', 'Tu es dispo quand ?', "J'appelle maintenant."];
}
