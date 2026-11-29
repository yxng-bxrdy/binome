# Binôme

Une petite appli à deux pour placer les appels et les rendez-vous dans deux emplois du temps scolaires.

- La semaine s'affiche en deux encres : rose pour l'un, bleu pour l'autre, violet quand les deux sont pris.
- Chaque événement à placer reçoit les meilleurs moments, notés de « très mauvais » à « très bon », avec les raisons.
- L'autre reçoit une notification (iPhone et Mac) quand un créneau est réservé ou annulé, et quand un moment est conseillé.
- Rappel un quart d'heure avant, et abonnement Calendrier (iCal).

## Technique

- Interface : Svelte 5 + Vite, appli installable (PWA), hébergée sur GitHub Pages (`tools/deploy.sh`).
- Données : Supabase (Postgres + règles d'accès), notifications Web Push par des fonctions Supabase.
- Le moteur de créneaux est dans `src/lib/engine.ts` (tests : `npm test`).
- `tools/binome.ts` permet à Claude de lire et modifier les données (clés dans `~/.config/binome/env`, jamais dans ce dépôt).

Aucune donnée personnelle n'est dans ce dépôt : les emplois du temps sont dans la base, protégée par le code du binôme.
