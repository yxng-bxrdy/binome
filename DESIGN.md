# Binôme — notes de design

## Sujet
Deux lycéens qui montent une entreprise. Ils doivent caser des appels à des organismes
(ouverts 9 h-12 h / 14 h-17 h 30) dans des emplois du temps scolaires déjà pleins.
Matière de départ : la grille Pronote colorée et la feuille d'emploi du temps pliée.

## Idée forte
Deux encres : Raphaël en rose, Noan en bleu (logo imprimé légèrement décalé, icône à deux cercles).

Essai abandonné le 2026-11-29 : superposer les deux emplois du temps dans la même colonne
(`multiply`, violet quand les deux sont pris). Raphaël n'y comprenait rien. Règle retenue :
**jamais de couleurs mélangées, tout est écrit**. Sur iPhone, un jour à la fois, « Toi » à gauche,
l'autre à droite, chaque bloc écrit (« Cours 8h30-11h30 »), et une bande jaune
« Libres tous les deux, 1 h 30 ». Sur Mac, la semaine garde deux colonnes côte à côte par jour.

La note d'un créneau s'affiche comme les **barres de réseau d'un téléphone** (1 à 5),
puisque la plupart des événements sont des appels.

## Jetons
| Nom | Hex | Rôle |
|---|---|---|
| papier | #EEF0E8 | fond, gris-vert froid (pas de crème) |
| encre | #1F2440 | texte, traits |
| rose | #FF4FA3 | Raphaël |
| bleu | #1F7AE0 | Noan |
| surligneur | #FFE14D | créneau conseillé, libre à deux |
| gris | #8A8FA3 | texte secondaire |

Typo : Bricolage Grotesque (titres, gros numéros de jour, largeur variable),
Instrument Sans (interface). Chiffres tabulaires pour les heures.

## Règles
- Pas de cartes identiques : la liste « À placer » ressemble à un journal d'appels (lignes réglées).
- Pas de capitales espacées, pas de numéros décoratifs, pas de flèches dans les boutons.
- Un seul moment animé non demandé : rien. L'animation répond aux gestes (feuille qui monte,
  tampon quand on réserve). `prefers-reduced-motion` respecté.
- Mobile d'abord (iPhone, écran d'accueil), puis Mac.
