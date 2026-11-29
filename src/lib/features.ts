// What the app can do, shown on the "Fonctions" page. Newest additions carry a date.
// `go` opens the place in the app where the feature lives.

export type Go = 'semaine' | 'placer' | 'fil' | 'reglages' | 'nouveau' | 'occupe';

export interface Feature {
  title: string;
  text: string;
  where?: string;
  go?: Go;
  added?: string; // YYYY-MM-DD, for the "Nouveau" tag
  device?: 'phone' | 'desktop'; // only shown on that kind of screen
  whereDesktop?: string; // where to find it on a large screen, when different
}

export interface FeatureGroup {
  title: string;
  items: Feature[];
}

export const FEATURES_VERSION = '2026-11-29g';

export const FEATURES: FeatureGroup[] = [
  {
    title: 'Ton emploi du temps',
    items: [
      {
        title: 'Ta journée en clair',
        device: 'phone',
        text: "Un jour à la fois : toi à gauche, l’autre à droite, chaque cours écrit avec ses heures. La bande jaune montre quand vous êtes libres tous les deux.",
        where: 'Semaine. Touche un jour en haut, ou glisse à gauche ou à droite.',
        go: 'semaine',
      },
      {
        title: 'Toute la semaine',
        device: 'desktop',
        text: 'Toute la semaine avec deux colonnes par jour (toi à gauche, l’autre à droite), et la liste « À placer » à côté. Le bouton « Libres tous les deux » ajoute les bandes jaunes. Touche un jour pour voir son détail.',
        go: 'semaine',
      },
      {
        title: 'Je suis occupé, un cours est annulé',
        text: "Bloque un moment (une fois ou chaque semaine), ou libère un cours annulé. L’autre est prévenu, et les conseils en tiennent compte tout de suite.",
        where: 'Bouton + en bas à droite.',
        whereDesktop: 'Bouton « Ajouter » dans la colonne de gauche, ou touche un jour.',
        go: 'occupe',
      },
      {
        title: 'Modifier ton emploi du temps',
        text: 'Choisis la semaine 1 ou 2 pour voir tes cours comme tu les vis, avec une barre par jour de 8h à 18h. Touche un cours pour changer ses heures ou ses semaines, ou ajoute-en un. Deux cours qui se suivent sans pause sont regroupés tout seuls.',
        where: 'Réglages, « Emplois du temps ».',
        go: 'reglages',
        added: '2026-11-29',
      },
      {
        title: 'Semaines 1 et 2, vacances',
        text: "L’appli sait si c’est une semaine 1 ou 2, et ne compte plus les cours pendant les vacances.",
        where: 'Réglages.',
        go: 'reglages',
      },
    ],
  },
  {
    title: 'Placer un appel ou un rendez-vous',
    items: [
      {
        title: 'Les meilleurs moments',
        text: "Pour chaque événement, l’appli propose les 3 meilleurs moments. Pour un appel « le premier libre », tu peux voir les meilleurs, ou seulement les tiens, ou seulement ceux de l’autre.",
        where: 'À placer, puis touche un événement.',
        whereDesktop: 'Dans la liste « À placer » à droite de la semaine, touche un événement.',
        go: 'placer',
        added: '2026-11-29',
      },
      {
        title: 'Une note sur 100, en couleur',
        text: 'Chaque moment reçoit une note, du rouge (très mauvais) au vert (très bon), avec les raisons : un cours, une pause de 15 minutes, la pause de midi, les heures conseillées par le guide, la marge avant et après, la date limite.',
        added: '2026-11-29',
      },
      {
        title: 'Choisir un autre moment',
        text: "Tape un jour et une heure : la note s’affiche tout de suite, avec ce qui ne va pas.",
        where: 'Dans un événement, « Choisir un autre moment ».',
        go: 'placer',
      },
      {
        title: 'Les grands trous avant tout',
        text: "Une récré de 15 minutes est notée très mauvais : impossible de s’isoler au lycée. Un trou d’une heure ou plus fait monter la note.",
      },
      {
        title: 'Une liste bien répartie',
        text: 'Chaque appel de la liste reçoit son propre créneau, et les appels sont regroupés quand c’est possible.',
        go: 'placer',
      },
      {
        title: 'Ajouter un événement',
        text: 'Un appel, une réunion ou autre chose, avec sa durée, qui s’en occupe, une date limite et un numéro.',
        where: 'Bouton +, « Nouvel événement ».',
        whereDesktop: 'Bouton « Ajouter » dans la colonne de gauche.',
        go: 'nouveau',
      },
    ],
  },
  {
    title: 'À deux',
    items: [
      {
        title: "Proposer un créneau à l’autre",
        text: "Pour toi, tu réserves directement. Pour l’autre (ou pour vous deux), tu lui proposes : il accepte, ou il refuse en disant pourquoi. En attendant, le créneau est gardé et s’affiche en pointillés.",
        added: '2026-11-29',
      },
      {
        title: 'Le fil',
        text: "Tout ce que l’autre fait : réservations, annulations, demandes, appels passés. Un point rose apparaît sur l’onglet quand il y a du nouveau.",
        go: 'fil',
      },
      {
        title: 'Qui a combien d’appels',
        text: "Deux barres montrent vos appels de la semaine. Les conseils donnent l’avantage à celui qui en a le moins.",
        where: 'En haut de « À placer ».',
        go: 'placer',
        added: '2026-11-29',
      },
    ],
  },
  {
    title: 'Les appels',
    items: [
      {
        title: "L’écran d’appel",
        text: "Le guide d’appel s’affiche avec ton prénom et le nom de l’organisme déjà remplis, et une case pour chaque réponse. Ce que tu tapes reste sur le téléphone, même si l’appli se ferme.",
        where: 'Dans un appel, « Appeler maintenant » ou « Ouvrir l’écran d’appel ».',
        go: 'placer',
        added: '2026-11-29',
      },
      {
        title: 'Un seul rappel, un autre jour',
        text: "Pas de réponse : l’appel revient à placer pour un autre jour. Au deuxième essai sans réponse, l’organisme passe en injoignable.",
        added: '2026-11-29',
      },
      {
        title: 'Le test qui dira oui ou non',
        text: "Personnes jointes sur 20, exemples demandés sur 5, « je paierais » sur 2. Avec les tâches de paperasse citées et la liste des exemples à envoyer.",
        where: 'En haut de « À placer ».',
        go: 'placer',
        added: '2026-11-29',
      },
    ],
  },
  {
    title: 'Notifications et agenda',
    items: [
      {
        title: 'Prévenu quand ça bouge',
        text: "Demande reçue, acceptée ou refusée, créneau annulé, moment conseillé : une notification sur l’iPhone et le Mac.",
        where: 'Réglages, « Activer sur cet appareil ». Sur iPhone, ajoute d’abord Binôme à l’écran d’accueil.',
        whereDesktop: 'Réglages, « Activer sur cet appareil ». Sur Mac, dans Safari ou Chrome.',
        go: 'reglages',
      },
      {
        title: 'Toujours la dernière version',
        text: 'Quand une nouvelle version est en ligne, un bandeau propose de mettre à jour, et une notification dit ce qui a changé. La date de ta version est dans Réglages.',
        where: 'Réglages, « Version de l’appli ».',
        go: 'reglages',
        added: '2026-11-29',
      },
      {
        title: 'Rappel un quart d’heure avant',
        text: 'Avec le numéro à appeler dans la notification.',
      },
      {
        title: 'Le résumé du matin',
        text: "À 7h30 : tes créneaux du jour, les demandes à accepter et les appels qui restent à placer. Le week-end, seulement s’il y a quelque chose.",
        added: '2026-11-29',
      },
      {
        title: 'Dans Calendrier',
        text: "Tes créneaux réservés apparaissent dans l’app Calendrier de l’iPhone et du Mac, et se mettent à jour tout seuls.",
        where: 'Réglages, « Ajouter à Calendrier ».',
        go: 'reglages',
      },
    ],
  },
  {
    title: 'Avec Claude',
    items: [
      {
        title: 'Signaler un problème ou une idée',
        text: 'Écris ce qui ne marche pas, ou ce que tu voudrais. Claude le corrige et met l’appli à jour tout seul (quand l’ordinateur de Raphaël est allumé), et une barre montre où il en est. S’il n’a plus de crédit, la mise à jour se met en pause sans rien casser et reprend plus tard.',
        where: 'Réglages, ou en haut de cette page.',
        go: 'reglages',
        added: '2026-11-29',
      },
      {
        title: 'Parle à Claude, il met l’appli à jour',
        text: "« Ajoute un appel à… », « Noan est occupé jeudi soir », « recopie les réponses des appels dans le coffre » : Claude s’en occupe.",
      },
    ],
  },
];

export const COMING: Feature[] = [
  { title: 'Suivis automatiques', text: 'Une tâche « Envoyer l’exemple à… » quand quelqu’un le demande, et « Rappeler dans 3 semaines » à la fin de l’appel.' },
  { title: 'Placer toute la semaine d’un coup', text: 'Un bouton place les meilleurs créneaux pour plusieurs appels et envoie les demandes à l’autre pour les siens.' },
];
