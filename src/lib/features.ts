// What the app can do, shown on the "Fonctions" page, grouped in menus that open.
// Every feature says where it is (`where`), and `go` opens that place.

export type Go = 'semaine' | 'placer' | 'fil' | 'reglages' | 'nouveau' | 'occupe' | 'signaler' | 'guide';

export interface Feature {
  title: string;
  text: string;
  where: string;
  whereDesktop?: string; // where to find it on a large screen, when different
  go?: Go;
  added?: string; // YYYY-MM-DD, for the "Nouveau" tag
  device?: 'phone' | 'desktop'; // only shown on that kind of screen
}

export interface FeatureGroup {
  title: string;
  items: Feature[];
}

export const FEATURES_VERSION = '2026-11-30c';

export const FEATURES: FeatureGroup[] = [
  {
    title: 'Le planning',
    items: [
      {
        title: 'Ta journée en clair',
        device: 'phone',
        text: 'Un jour à la fois : toi à gauche, l’autre à droite. La bande jaune : libres tous les deux.',
        where: 'Onglet Semaine. Touche un jour en haut, ou glisse sur le côté.',
        go: 'semaine',
      },
      {
        title: 'Toute la semaine',
        device: 'desktop',
        text: 'Deux colonnes par jour, toi à gauche, l’autre à droite. Chaque créneau réservé est dans la colonne de celui qui le fait.',
        where: 'Onglet Semaine.',
        go: 'semaine',
      },
      {
        title: 'Je suis occupé, cours annulé',
        text: 'Bloque un moment (une fois ou chaque semaine), ou libère un cours annulé.',
        where: 'Bouton + en bas à droite, « Je suis occupé ».',
        whereDesktop: 'Colonne de gauche, « Ajouter », puis « Je suis occupé ».',
        go: 'occupe',
      },
      {
        title: 'Ton emploi du temps',
        text: 'Tes pauses une seule fois (les mêmes tous les jours), puis pour chaque jour : matin de … à …, après-midi de … à …. Semaine 1 et semaine 2.',
        where: 'Onglet Réglages, « Emplois du temps ».',
        go: 'reglages',
        added: '2026-11-30',
      },
    ],
  },
  {
    title: 'Placer un appel',
    items: [
      {
        title: 'Les 3 meilleurs moments',
        text: 'Pour tout le monde, pour toi ou pour l’autre. Ouvre un moment pour voir pourquoi.',
        where: 'Onglet À placer, touche un appel.',
        go: 'placer',
      },
      {
        title: 'Changer l’heure d’un moment',
        text: 'Avance ou recule un moment conseillé de 15 en 15 minutes dans le temps libre autour. La note se met à jour.',
        where: 'Dans un appel, ouvre un moment conseillé : « − 15 min / + 15 min ».',
        go: 'placer',
        added: '2026-11-30',
      },
      {
        title: 'La note sur 100',
        text: 'Du rouge au vert, avec les raisons. Seul le temps libre aux heures d’appel (9h30-11h30, 14h-16h) compte pour un appel.',
        where: 'Partout où un moment est proposé.',
        added: '2026-11-30',
      },
      {
        title: 'Choisir un autre moment',
        text: 'Un jour et une heure au choix : la note s’affiche tout de suite.',
        where: 'Dans un appel, « Choisir un autre moment ».',
        go: 'placer',
      },
      {
        title: 'Ajouter un événement',
        text: 'Appel, réunion ou autre, avec durée, qui s’en occupe, date limite, numéro.',
        where: 'Bouton +, « Nouvel événement ».',
        whereDesktop: 'Colonne de gauche, « Ajouter ».',
        go: 'nouveau',
      },
    ],
  },
  {
    title: 'À deux',
    items: [
      {
        title: 'Proposer un créneau à l’autre',
        text: 'Pour toi, tu réserves. Pour l’autre, tu proposes : il accepte, accepte à une autre heure, ou refuse en disant pourquoi.',
        where: 'Dans un appel, « Proposer à … ». La réponse s’ouvre en grand à l’arrivée dans l’appli.',
        go: 'placer',
        added: '2026-11-30',
      },
      {
        title: 'Les messages',
        text: 'Écrivez-vous dans l’appli. Réponds à une ligne de l’activité (un refus, une demande…) ou écris à propos d’un appel ; des réponses toutes prêtes sont proposées. « Vu » quand l’autre a lu.',
        where: 'Onglet Fil, « Messages ». Ou « Répondre » sur une ligne de « Ce qui s’est passé », ou « Écrire à … » dans un appel.',
        go: 'fil',
        added: '2026-11-30',
      },
      {
        title: 'Le fil',
        text: 'Tout ce qui s’est passé, écrit de ton côté : « Tu as proposé… », « Noan te propose… ».',
        where: 'Onglet Fil (point rose quand il y a du nouveau).',
        go: 'fil',
      },
      {
        title: 'Qui a combien d’appels',
        text: 'Une barre par personne. Les conseils favorisent celui qui en a le moins.',
        where: 'Onglet À placer, en haut.',
        go: 'placer',
      },
    ],
  },
  {
    title: 'Les appels',
    items: [
      {
        title: 'L’écran d’appel',
        text: 'Le guide d’appel avec ton prénom et le nom de l’organisme, une case par réponse.',
        where: 'Dans un appel, « Appeler maintenant » ou « Ouvrir l’écran d’appel ».',
        go: 'placer',
      },
      {
        title: 'Lire le guide d’appel',
        text: 'Le guide en entier, pour le relire avant d’appeler, sans lancer d’appel.',
        where: 'Onglet À placer, bouton « Lire le guide d’appel » sous le test.',
        go: 'guide',
        added: '2026-11-30',
      },
      {
        title: 'Le test oui ou non',
        text: 'Jointes sur 20, exemples sur 5, « je paierais » sur 2, et les exemples à envoyer.',
        where: 'Onglet À placer, en haut.',
        go: 'placer',
      },
      {
        title: 'Un seul rappel',
        text: 'Pas de réponse : un autre jour. Deux fois sans réponse : injoignable.',
        where: 'À la fin de l’écran d’appel, « Pas de réponse ».',
      },
    ],
  },
  {
    title: 'Notifications et agenda',
    items: [
      {
        title: 'Notifications',
        text: 'Demandes, réponses, annulations, nouvelles versions, rappel 15 min avant, résumé à 7h30.',
        where: 'Onglet Réglages, « Activer sur cet appareil ». Sur iPhone, depuis l’icône de l’écran d’accueil.',
        go: 'reglages',
      },
      {
        title: 'Dans Calendrier',
        text: 'Tes créneaux réservés dans l’app Calendrier, mis à jour tout seuls.',
        where: 'Onglet Réglages, « Ajouter à Calendrier ».',
        go: 'reglages',
      },
      {
        title: 'Toujours la dernière version',
        text: 'Un bandeau propose de mettre à jour. Le détail des versions est dans « Mises à jour », en haut de cette page.',
        where: 'Onglet Réglages, « Version de l’appli ».',
        go: 'reglages',
      },
    ],
  },
  {
    title: 'Avec Claude',
    items: [
      {
        title: 'Signaler un problème ou une idée',
        text: 'Claude corrige et met l’appli à jour tout seul, avec une barre d’avancement. Sans crédit, ça se met en pause sans rien casser.',
        where: 'Onglet Réglages, en haut, ou bouton en haut de cette page.',
        go: 'signaler',
      },
      {
        title: 'Parler à Claude',
        text: '« Ajoute un appel à… », « Noan est occupé jeudi soir », « recopie les réponses des appels ».',
        where: 'Dans Claude, sur l’ordinateur.',
      },
    ],
  },
];

export const COMING: { title: string; text: string }[] = [
  { title: 'Suivis automatiques', text: '« Envoyer l’exemple à… » et « Rappeler dans 3 semaines » créés tout seuls.' },
  { title: 'Placer toute la semaine d’un coup', text: 'Un bouton place plusieurs appels et envoie les demandes à l’autre.' },
  { title: 'Pronote', text: 'Les cours annulés et les profs absents pris en compte tout seuls.' },
];
